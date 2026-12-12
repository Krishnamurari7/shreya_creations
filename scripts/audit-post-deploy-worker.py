import json
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

with open("audit-artifacts/post-deploy/deployment.json", encoding="utf-8") as handle:
    deployment = json.load(handle)
start = datetime.fromisoformat(deployment["verifiedAt"].replace("Z", "+00:00")) - timedelta(minutes=2)
end = datetime.now(timezone.utc)
account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
token = os.environ["CLOUDFLARE_API_TOKEN"]
endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"

def query(status=None):
    filters = [{"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"}]
    if status is not None:
        filters.append({"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status})
    payload = {
        "queryId": "urgent-post-deploy-" + (str(status) if status is not None else "cpu"),
        "view": "events", "dry": True,
        "timeframe": {"from": int(start.timestamp() * 1000), "to": int(end.timestamp() * 1000)},
        "limit": 2000,
        "parameters": {"datasets": ["cloudflare-workers"], "filters": filters, "limit": 2000},
    }
    request = Request(endpoint, data=json.dumps(payload).encode(), headers={
        "Authorization": "Bearer " + token, "Content-Type": "application/json"
    }, method="POST")
    try:
        with urlopen(request, timeout=60) as response:
            code, body = response.status, json.load(response)
    except HTTPError as error:
        code, body = error.code, json.load(error)
    if code != 200:
        raise SystemExit(f"Cloudflare Observability HTTP {code}; codes {[e.get('code') for e in body.get('errors', [])]}")
    result = (body.get("result") or {}).get("events") or {}
    return {"reported": result.get("count") or 0, "events": result.get("events") or []}

def group(path, url):
    if path.startswith("/r2-media/"): return "r2-media"
    if path == "/_next/image": return "next-image"
    if path.startswith("/_next/static/"): return "next-static"
    if path.startswith("/api/"): return "api"
    if "_rsc" in parse_qs(urlsplit(url).query): return "rsc"
    return "page-or-other"

def percentile(values, fraction):
    values = sorted(values)
    return values[min(len(values) - 1, round((len(values) - 1) * fraction))] if values else None

status_summary = {}
for status in (400, 404, 500, 503):
    result = query(status)
    paths = Counter()
    examples = []
    for event in result["events"]:
        worker = event.get("$workers") or {}
        request = (worker.get("event") or {}).get("request") or {}
        url = request.get("url") or ""
        path = urlsplit(url).path or request.get("path") or "/"
        paths[path] += 1
        if len(examples) < 20:
            examples.append({"utc": datetime.fromtimestamp(event.get("timestamp", 0) / 1000, timezone.utc).isoformat(),
                             "method": request.get("method"), "path": path,
                             "group": group(path, url), "outcome": worker.get("outcome")})
    status_summary[str(status)] = {"reported": result["reported"], "returned": len(result["events"]),
                                   "top_paths": paths.most_common(20), "examples": examples}
    print("POST_DEPLOY_STATUS", json.dumps({"status": status, "reported": result["reported"],
                                           "returned": len(result["events"]), "top_paths": paths.most_common(10)}))

all_events = query()
cpu = defaultdict(list)
outcomes = Counter()
for event in all_events["events"]:
    worker = event.get("$workers") or {}
    request = (worker.get("event") or {}).get("request") or {}
    url = request.get("url") or ""
    path = urlsplit(url).path or request.get("path") or "/"
    name = group(path, url)
    time = worker.get("cpuTimeMs")
    if isinstance(time, (int, float)): cpu[name].append(time)
    outcomes[worker.get("outcome") or "unknown"] += 1
cpu_summary = {name: {"count": len(values), "mean_ms": round(mean(values), 1),
                      "p95_ms": percentile(values, .95), "max_ms": max(values)}
               for name, values in cpu.items() if values}
result = {"from": start.isoformat(), "to": end.isoformat(), "deployment": deployment,
          "statuses": status_summary, "cpu": cpu_summary,
          "observability_event_count": all_events["reported"], "observability_returned": len(all_events["events"]),
          "outcomes": dict(outcomes)}
os.makedirs("audit-artifacts/post-deploy", exist_ok=True)
with open("audit-artifacts/post-deploy/telemetry.json", "w", encoding="utf-8") as handle:
    json.dump(result, handle, indent=2)
print("POST_DEPLOY_CPU", json.dumps(cpu_summary))
print("POST_DEPLOY_OUTCOMES", json.dumps(dict(outcomes)))
