import json
import os
from collections import defaultdict
from datetime import datetime, timezone
from statistics import mean
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
token = os.environ["CLOUDFLARE_API_TOKEN"]
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"
start = int(datetime(2026, 12, 10, 13, 26, tzinfo=timezone.utc).timestamp() * 1000)
end = int(datetime(2026, 12, 10, 17, 26, tzinfo=timezone.utc).timestamp() * 1000)
payload = {
    "queryId": "urgent-r2-navigation-cpu-audit",
    "view": "events",
    "dry": True,
    "timeframe": {"from": start, "to": end},
    "limit": 2000,
    "parameters": {
        "datasets": ["cloudflare-workers"],
        "filters": [{"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"}],
        "limit": 2000,
    },
}
request = Request(endpoint, data=json.dumps(payload).encode(), headers={
    "Authorization": "Bearer " + token, "Content-Type": "application/json",
}, method="POST")
try:
    with urlopen(request, timeout=60) as response:
        status, body = response.status, json.load(response)
except HTTPError as error:
    status, body = error.code, json.load(error)
if status != 200:
    raise SystemExit(f"Cloudflare CPU query HTTP {status}; codes {[e.get('code') for e in body.get('errors', [])]}")
result = (body.get("result") or {}).get("events") or {}
events = result.get("events") or []
print("Worker events reported:", result.get("count"), "returned:", len(events))
if len(events) < (result.get("count") or 0):
    print("WARNING: CPU event list truncated; statistics are sample-only")

def percentile(values, fraction):
    ordered = sorted(values)
    if not ordered:
        return None
    return ordered[min(len(ordered) - 1, round((len(ordered) - 1) * fraction))]

groups = defaultdict(list)
paths = defaultdict(list)
statuses = defaultdict(int)
for event in events:
    worker = event.get("$workers") or {}
    req = (worker.get("event") or {}).get("request") or {}
    parsed = urlsplit(req.get("url") or "")
    path = parsed.path or req.get("path") or "/"
    params = parse_qs(parsed.query)
    if path.startswith("/r2-media/"):
        group = "r2-media"
    elif path == "/_next/image":
        group = "next-image"
    elif path.startswith("/_next/static/"):
        group = "next-static"
    elif path.startswith("/api/"):
        group = "api"
    elif "_rsc" in params or (req.get("headers") or {}).get("rsc") == "1":
        group = "rsc"
    else:
        group = "page-or-other"
    cpu = worker.get("cpuTimeMs")
    if isinstance(cpu, (int, float)):
        groups[group].append(cpu)
        paths[(group, path)].append(cpu)
    status_code = (event.get("$metadata") or {}).get("statusCode")
    statuses[(group, status_code)] += 1
for group, values in sorted(groups.items()):
    print("CPU_GROUP", json.dumps({
        "group": group, "count": len(values), "mean_ms": round(mean(values), 1),
        "p50_ms": percentile(values, .5), "p95_ms": percentile(values, .95),
        "max_ms": max(values), "total_cpu_ms": round(sum(values)),
    }))
for (group, path), values in sorted(paths.items(), key=lambda item: -sum(item[1]))[:15]:
    print("CPU_PATH", json.dumps({
        "group": group, "path": path, "count": len(values),
        "mean_ms": round(mean(values), 1), "p95_ms": percentile(values, .95),
        "total_cpu_ms": round(sum(values)),
    }))
print("STATUS_COUNTS", json.dumps([{"group": k[0], "status": k[1], "count": v} for k,v in sorted(statuses.items(), key=lambda item: -item[1])]))
