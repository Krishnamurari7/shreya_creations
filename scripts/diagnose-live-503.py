import json
import os
from collections import Counter, defaultdict
from statistics import mean
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
token = os.environ["CLOUDFLARE_API_TOKEN"]
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"
windows = {
    "before": ("2026-12-11T02:08:00+00:00", "2026-12-11T02:24:00+00:00"),
    "after_crawl": ("2026-12-11T02:24:00+00:00", "2026-12-11T02:40:00+00:00"),
    "after_crawl_quiet": ("2026-12-11T02:40:00+00:00", datetime.now(timezone.utc).isoformat()),
}

def query(name, start, end, status=None):
    filters = [{"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"}]
    if status is not None:
        filters.append({"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status})
    body = {
        "queryId": f"urgent-503-compare-{name}-{status or 'all'}",
        "view": "events", "dry": True,
        "timeframe": {"from": int(datetime.fromisoformat(start).timestamp() * 1000),
                      "to": int(datetime.fromisoformat(end).timestamp() * 1000)},
        "limit": 2000,
        "parameters": {"datasets": ["cloudflare-workers"], "filters": filters, "limit": 2000},
    }
    request = Request(endpoint, data=json.dumps(body).encode(), headers={
        "Authorization": "Bearer " + token, "Content-Type": "application/json"
    }, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            code, value = response.status, json.load(response)
    except HTTPError as error:
        code, value = error.code, json.load(error)
    if code != 200:
        raise SystemExit(f"Observability HTTP {code} codes {[e.get('code') for e in value.get('errors', [])]}")
    result = (value.get("result") or {}).get("events") or {}
    return result.get("count") or 0, result.get("events") or []

for name, (start, end) in windows.items():
    total, all_events = query(name, start, end)
    print("WINDOW", json.dumps({"window": name, "from": start, "to": end, "total_worker_events": total, "returned": len(all_events)}))
    cpu = defaultdict(list)
    for event in all_events:
        worker = event.get("$workers") or {}
        request = (worker.get("event") or {}).get("request") or {}
        url = request.get("url") or ""
        path = urlsplit(url).path or request.get("path") or "/"
        category = ("r2-media" if path.startswith("/r2-media/") else
                    "next-image" if path == "/_next/image" else
                    "rsc" if "_rsc" in parse_qs(urlsplit(url).query) else
                    "api" if path.startswith("/api/") else "page-or-other")
        value = worker.get("cpuTimeMs")
        if isinstance(value, (int, float)):
            cpu[category].append(value)
    print("CPU_WINDOW", json.dumps({"window": name, "truncated": total > len(all_events),
          "groups": {key: {"count": len(values), "mean_ms": round(mean(values), 1),
                            "p95_ms": sorted(values)[min(len(values) - 1, round((len(values) - 1) * .95))]}
                     for key, values in cpu.items() if values}}))
    for status in (400, 404, 500, 503):
        count, events = query(name, start, end, status)
        print("STATUS", json.dumps({"window": name, "status": status, "count": count, "returned": len(events)}))
        if status == 400:
            paths400 = Counter()
            for event in events:
                request = ((event.get("$workers") or {}).get("event") or {}).get("request") or {}
                paths400[urlsplit(request.get("url") or "").path or request.get("path") or "/"] += 1
            print("HTTP_400_PATHS", json.dumps({"window": name, "paths": paths400.most_common(20)}))
        if status == 503:
            for event in events[:40]:
                worker = event.get("$workers") or {}
                request = (worker.get("event") or {}).get("request") or {}
                url = request.get("url") or ""
                metadata = event.get("$metadata") or {}
                print("HTTP_503", json.dumps({
                    "window": name,
                    "utc": datetime.fromtimestamp(event.get("timestamp", 0) / 1000, timezone.utc).isoformat(),
                    "path": urlsplit(url).path or request.get("path"),
                    "method": request.get("method"),
                    "outcome": worker.get("outcome"),
                    "cpu_ms": worker.get("cpuTimeMs"),
                    "error_template": metadata.get("errorTemplate"),
                    "exceptions": worker.get("exceptions"),
                }))
        if status == 404:
            kinds = Counter()
            for event in events:
                request = ((event.get("$workers") or {}).get("event") or {}).get("request") or {}
                parsed = urlsplit(request.get("url") or "")
                source = parse_qs(parsed.query).get("url", [""])[0] if parsed.path == "/_next/image" else ""
                if source.startswith(("/r2-media/", "/optimized-media/")):
                    kinds[source] += 1
            paths = Counter()
            for event in events:
                request = ((event.get("$workers") or {}).get("event") or {}).get("request") or {}
                paths[urlsplit(request.get("url") or "").path or request.get("path") or "/"] += 1
            categories = {"next_image": paths.get("/_next/image", 0),
                          "next_static": sum(n for p, n in paths.items() if p.startswith("/_next/static/")),
                          "r2_media": sum(n for p, n in paths.items() if p.startswith("/r2-media/")),
                          "optimized_media": sum(n for p, n in paths.items() if p.startswith("/optimized-media/"))}
            print("HTTP_404_CATEGORIES", json.dumps({"window": name, **categories}))
            print("HTTP_404_PATHS", json.dumps({"window": name, "paths": paths.most_common(30)}))
            print("IMAGE_404_SOURCES", json.dumps({"window": name, "sources": kinds.most_common(20)}))
