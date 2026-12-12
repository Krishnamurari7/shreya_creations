"""Read-only 24-hour production Worker status and CPU sample for draft PR #9."""
import json
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
token = os.environ["CLOUDFLARE_API_TOKEN"]
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"
end = datetime.now(timezone.utc)
start = end - timedelta(hours=24)

def query(status=None):
    filters = [{"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"}]
    if status is not None:
        filters.append({"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status})
    payload = {
        "queryId": f"draft-pr9-readonly-{status or 'cpu'}",
        "view": "events", "dry": True,
        "timeframe": {"from": int(start.timestamp() * 1000), "to": int(end.timestamp() * 1000)},
        "limit": 2000,
        "parameters": {"datasets": ["cloudflare-workers"], "filters": filters, "limit": 2000},
    }
    request = Request(endpoint, data=json.dumps(payload).encode(), headers={
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
    }, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            code, body = response.status, json.load(response)
    except HTTPError as error:
        code, body = error.code, json.load(error)
    if code != 200:
        raise SystemExit(f"Cloudflare Observability HTTP {code}; error codes {[e.get('code') for e in body.get('errors', [])]}")
    result = (body.get("result") or {}).get("events") or {}
    return result.get("count") or 0, result.get("events") or []

def event_path(event):
    worker = event.get("$workers") or {}
    request = (worker.get("event") or {}).get("request") or {}
    return urlsplit(request.get("url") or "").path or request.get("path") or "/"

def event_time(event):
    value = event.get("timestamp")
    return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat() if isinstance(value, (int, float)) else None

def percentile(values, fraction):
    sorted_values = sorted(values)
    return sorted_values[min(len(sorted_values) - 1, round((len(sorted_values) - 1) * fraction))] if sorted_values else None

print("WORKER_WINDOW", json.dumps({"from": start.isoformat(), "to": end.isoformat()}))
for status in (400, 404, 500, 503):
    count, events = query(status)
    paths = Counter(event_path(event) for event in events)
    outcomes = Counter((event.get("$workers") or {}).get("outcome") for event in events)
    print("WORKER_STATUS", json.dumps({
        "status": status, "reported": count, "returned": len(events),
        "truncated": len(events) < count, "outcomes": dict(outcomes),
        "topPaths": paths.most_common(15),
    }))
    if status in (500, 503):
        for event in events[:30]:
            worker = event.get("$workers") or {}
            print("WORKER_SERVER_ERROR", json.dumps({
                "status": status, "utc": event_time(event),
                "path": event_path(event), "outcome": worker.get("outcome"),
                "cpuMs": worker.get("cpuTimeMs"),
                "errorTemplate": (event.get("$metadata") or {}).get("errorTemplate"),
            }))
count, events = query()
cpu = defaultdict(list)
for event in events:
    worker = event.get("$workers") or {}
    path = event_path(event)
    group = "r2-media" if path.startswith("/r2-media/") else (
        "next-image" if path == "/_next/image" else (
        "rsc" if "_rsc" in ((worker.get("event") or {}).get("request") or {}).get("url", "") else (
        "api" if path.startswith("/api/") else "page-or-other")))
    value = worker.get("cpuTimeMs")
    if isinstance(value, (int, float)):
        cpu[group].append(value)
print("WORKER_CPU_SAMPLE", json.dumps({
    "reported": count, "returned": len(events), "truncated": len(events) < count,
    "groups": {name: {"count": len(values), "meanMs": round(mean(values), 1),
                      "p95Ms": percentile(values, .95), "maxMs": max(values)}
               for name, values in cpu.items()},
}))
