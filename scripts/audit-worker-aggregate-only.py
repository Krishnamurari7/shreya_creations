"""Read-only Cloudflare check; emit only sanitized 24-hour aggregates.

Raw events, paths, timestamps, request headers, and exception text remain in
runner memory and are never written to files, artifacts, or workflow logs.
"""
import json
import os
from collections import Counter
from datetime import datetime, timedelta, timezone
from statistics import mean
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ACCOUNT = os.environ["CLOUDFLARE_ACCOUNT_ID"]
TOKEN = os.environ["CLOUDFLARE_API_TOKEN"]
ROOT = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}"
HEADERS = {"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"}
EXPECTED_PR10_VERSION = "ba466412-14ac-4d07-820a-2883f7d98c59"
END = datetime.now(timezone.utc)
START = END - timedelta(hours=24)

def read_json(url, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    request = Request(url, data=data, headers=HEADERS, method="POST" if data else "GET")
    try:
        with urlopen(request, timeout=60) as response:
            if response.status != 200:
                raise RuntimeError("Cloudflare read returned non-200 status")
            body = json.load(response)
    except HTTPError as error:
        raise RuntimeError(f"Cloudflare read HTTP {error.code}") from None
    except URLError:
        raise RuntimeError("Cloudflare read failed") from None
    if not body.get("success", True):
        raise RuntimeError("Cloudflare read was unsuccessful")
    return body

def telemetry(status=None, limit=1):
    filters = [{"key": "$metadata.service", "operation": "eq", "type": "string", "value": "shreyacreations"}]
    if status is not None:
        filters.append({"key": "$metadata.statusCode", "operation": "eq", "type": "number", "value": status})
    payload = {
        "queryId": "draft-pr9-sanitized-aggregate",
        "view": "events",
        "dry": True,
        "timeframe": {"from": int(START.timestamp() * 1000), "to": int(END.timestamp() * 1000)},
        "limit": limit,
        "parameters": {"datasets": ["cloudflare-workers"], "filters": filters, "limit": limit},
    }
    return (read_json(ROOT + "/workers/observability/telemetry/query", payload).get("result") or {}).get("events") or {}

deployment = read_json(ROOT + "/workers/scripts/shreyacreations/deployments")
versions = ((deployment.get("result") or {}).get("deployments") or [{}])[0].get("versions") or []
active = versions[0].get("version_id") if versions else None
hotfix_active = active == EXPECTED_PR10_VERSION
print("PRODUCTION_VERSION_CHECK", json.dumps({"pr10HotfixActive": hotfix_active}))
if not hotfix_active:
    raise RuntimeError("Active production Worker differs from the verified PR #10 version")

statuses = {}
for status in (400, 404, 500, 503):
    result = telemetry(status)
    statuses[str(status)] = int(result.get("count") or 0)

result = telemetry(limit=2000)
events = result.get("events") or []
cpu = []
outcomes = Counter()
for event in events:
    worker = event.get("$workers") or {}
    value = worker.get("cpuTimeMs")
    if isinstance(value, (int, float)):
        cpu.append(float(value))
    outcome = worker.get("outcome")
    outcomes[outcome if outcome in ("ok", "exception", "exceededCpu", "canceled") else "other"] += 1
cpu.sort()
p95 = cpu[min(len(cpu) - 1, round((len(cpu) - 1) * 0.95))] if cpu else None
print("SANITIZED_WORKER_AGGREGATE", json.dumps({
    "windowHours": 24,
    "statusCounts": statuses,
    "sampledEvents": len(events),
    "sampleTruncated": len(events) < int(result.get("count") or 0),
    "cpuMeanMs": round(mean(cpu), 1) if cpu else None,
    "cpuP95Ms": p95,
    "outcomeCountsInSample": dict(outcomes),
}))
