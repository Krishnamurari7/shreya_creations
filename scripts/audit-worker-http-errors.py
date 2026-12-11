import json
import os
from collections import Counter
from datetime import datetime, timezone
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

ACCOUNT = os.environ["CLOUDFLARE_ACCOUNT_ID"]
TOKEN = os.environ["CLOUDFLARE_API_TOKEN"]
ENDPOINT = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/observability/telemetry/query"
START = int(datetime(2026, 12, 10, 1, 5, tzinfo=timezone.utc).timestamp() * 1000)
END = int(datetime(2026, 12, 11, 1, 5, tzinfo=timezone.utc).timestamp() * 1000)
CUTOVER = int(datetime(2026, 12, 10, 13, 21, 13, tzinfo=timezone.utc).timestamp() * 1000)


def query(status):
    payload = {
        "queryId": f"urgent-r2-http-{status}-audit",
        "view": "events",
        "dry": True,
        "timeframe": {"from": START, "to": END},
        "limit": 1000,
        "parameters": {
            "datasets": ["cloudflare-workers"],
            "filters": [
                {"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"},
                {"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status},
            ],
            "limit": 1000,
        },
    }
    request = Request(ENDPOINT, data=json.dumps(payload).encode(), headers={
        "Authorization": "Bearer " + TOKEN,
        "Content-Type": "application/json",
    }, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            http_status, body = response.status, json.load(response)
    except HTTPError as error:
        http_status, body = error.code, json.load(error)
    if http_status != 200:
        raise SystemExit(f"Cloudflare 404/400 audit API HTTP {http_status}, codes {[e.get('code') for e in body.get('errors', [])]}")
    result = (body.get("result") or {}).get("events") or {}
    return result.get("count"), result.get("events") or []


def safe_url(raw, path):
    if not raw:
        return "https://shreyacreation.com" + (path or "/"), []
    parsed = urlsplit(raw)
    query = parse_qs(parsed.query, keep_blank_values=True)
    path = parsed.path or path or "/"
    host = parsed.netloc or "shreyacreation.com"
    if path == "/_next/image":
        allowed = {}
        source = query.get("url", [""])[0]
        if source.startswith(("/r2-media/", "/optimized-media/")) or source.startswith("https://shreyacreation.com/r2-media/"):
            allowed["url"] = source
        for key in ("w", "q"):
            value = query.get(key, [""])[0]
            if value.isdigit():
                allowed[key] = value
        return f"https://{host}{path}" + ("?" + urlencode(allowed) if allowed else ""), list(query)
    return f"https://{host}{path}", list(query)


records = []
for status in (404, 400):
    count, events = query(status)
    print(f"HTTP {status}: reported={count}, returned={len(events)}")
    if len(events) < (count or 0):
        print(f"WARNING: HTTP {status} event list is truncated")
    for event in events:
        worker = event.get("$workers") or {}
        request = (worker.get("event") or {}).get("request") or {}
        metadata = event.get("$metadata") or {}
        stamp = event.get("timestamp")
        url, query_keys = safe_url(request.get("url"), request.get("path"))
        records.append({
            "utc": datetime.fromtimestamp(stamp / 1000, timezone.utc).isoformat() if isinstance(stamp, (int, float)) else None,
            "epoch_ms": stamp,
            "period": "pre-cutover" if isinstance(stamp, (int, float)) and stamp < CUTOVER else "post-cutover",
            "status": status,
            "url": url,
            "query_keys": query_keys,
            "method": request.get("method"),
            "outcome": worker.get("outcome"),
            "cpu_ms": worker.get("cpuTimeMs"),
            "error_template": metadata.get("errorTemplate"),
        })

os.makedirs("audit-artifacts", exist_ok=True)
with open("audit-artifacts/cloudflare-404-400-events.json", "w", encoding="utf-8") as output:
    json.dump(records, output, ensure_ascii=False, indent=2)
print("Safe event records:", len(records))
print("By status and cutover:", dict(Counter((r["status"], r["period"]) for r in records)))
for (status, period, url), count in Counter((r["status"], r["period"], r["url"]) for r in records).most_common(80):
    print(json.dumps({"status": status, "period": period, "url": url, "count": count}))
if records:
    print("First safe event record:", json.dumps(records[0]))

for record in records:
    if record["status"] == 400:
        print("HTTP_400_EVENT", json.dumps(record))
image_errors = [r for r in records if r["status"] == 404 and "/_next/image" in r["url"]]
print("Next image optimizer 404 count:", len(image_errors))
for record in sorted(image_errors, key=lambda r: r["epoch_ms"] or 0)[:5] + sorted(image_errors, key=lambda r: r["epoch_ms"] or 0)[-5:]:
    print("IMAGE_404_SAMPLE", json.dumps(record))
