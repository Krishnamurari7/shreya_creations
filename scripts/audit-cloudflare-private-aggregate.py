"""Run locally only. Print sanitized Cloudflare 500/503 aggregates; never upload raw events.

Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in the local environment.
Requires a token with Workers Observability Read. No third-party or paid service.
Do not add this script to public GitHub Actions.
"""
import json
import os
from collections import Counter
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

account = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
token = os.environ.get("CLOUDFLARE_API_TOKEN")
if not account or not token:
    raise SystemExit("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN locally; do not paste them into chat")
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"
now = datetime.now(timezone.utc)
start = now - timedelta(hours=24)

def fetch_events(status):
    payload = {
        "queryId": f"private-release-audit-{status}",
        "view": "events", "dry": True,
        "timeframe": {"from": int(start.timestamp() * 1000), "to": int(now.timestamp() * 1000)},
        "limit": 2000,
        "parameters": {
            "datasets": ["cloudflare-workers"],
            "filters": [
                {"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"},
                {"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status},
            ],
            "limit": 2000,
        },
    }
    request = Request(endpoint, data=json.dumps(payload).encode(), headers={
        "Authorization": "Bearer " + token, "Content-Type": "application/json",
    }, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            if response.status != 200:
                raise RuntimeError(f"Cloudflare read HTTP {response.status}")
            body = json.load(response)
    except HTTPError as error:
        raise SystemExit(f"Cloudflare read HTTP {error.code}") from None
    except URLError:
        raise SystemExit("Cloudflare read failed") from None
    result = (body.get("result") or {}).get("events") or {}
    return result.get("count") or 0, result.get("events") or []

def category(event):
    worker = event.get("$workers") or {}
    request = (worker.get("event") or {}).get("request") or {}
    raw_url = request.get("url") or ""
    path = urlsplit(raw_url).path or request.get("path") or ""
    query = parse_qs(urlsplit(raw_url).query)
    headers = request.get("headers") or {}
    if "_rsc" in query or str(headers.get("rsc", "")).lower() == "1": return "RSC"
    if path.startswith("/api/"): return "API"
    if path.startswith("/r2-media/"): return "R2 media"
    if path.startswith("/_next/static/"): return "Next static"
    if path == "/_next/image": return "Next image optimizer"
    if path.startswith("/admin"): return "Admin"
    if path.startswith("/"): return "Public page or other route"
    return "Unknown"

for status in (500, 503):
    count, events = fetch_events(status)
    categories = Counter(category(event) for event in events)
    outcomes = Counter((event.get("$workers") or {}).get("outcome") or "unknown" for event in events)
    cpu = sorted(float(value) for event in events
                 if isinstance((value := (event.get("$workers") or {}).get("cpuTimeMs")), (int, float)))
    p95 = cpu[min(len(cpu) - 1, round((len(cpu) - 1) * .95))] if cpu else None
    print("PRIVATE_SANITIZED_AGGREGATE", json.dumps({
        "status": status, "windowHours": 24, "reported": count, "returned": len(events),
        "incomplete": len(events) < count, "categories": dict(categories),
        "outcomes": dict(outcomes), "cpuP95Ms": p95,
    }))
