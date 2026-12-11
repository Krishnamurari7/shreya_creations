import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
token = os.environ["CLOUDFLARE_API_TOKEN"]
script = "shreyacreations"
rollback = "5791dacf-5235-4abb-9847-a8c649f10509"
base = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{script}"

def read(path):
    request = Request(base + path, headers={"Authorization": "Bearer " + token})
    try:
        with urlopen(request, timeout=30) as response:
            return response.status, json.load(response)
    except HTTPError as error:
        try:
            body = json.load(error)
        except Exception:
            body = {}
        return error.code, body

status, data = read("/deployments")
if status != 200:
    raise SystemExit(f"Deployment metadata HTTP {status}; Cloudflare codes {[e.get('code') for e in data.get('errors', [])]}")
result = data.get("result") or {}
deployments = result.get("deployments") if isinstance(result, dict) else result
if not isinstance(deployments, list) or not deployments:
    raise SystemExit("No Worker deployments returned")
latest = deployments[0]
active = [v.get("version_id") or v.get("id") for v in latest.get("versions", [])]
status, version = read("/versions/" + rollback)
if status != 200:
    raise SystemExit(f"Rollback version lookup HTTP {status}; Cloudflare codes {[e.get('code') for e in version.get('errors', [])]}")
print("ROLLBACK_READY", json.dumps({
    "script": script,
    "active_version_ids": active,
    "rollback_version_id": rollback,
    "rollback_version_exists": True,
    "deployment_count": len(deployments),
}))
