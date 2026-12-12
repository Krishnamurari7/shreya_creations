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
    metadata = event.get("$metadata") or {}
    raw_url = request.get("url") or metadata.get("url") or ""
    path = request.get("path") or urlsplit(raw_url).path or ""
    path = path.rstrip("/") or "/"
    query = parse_qs(urlsplit(raw_url).query)
    headers = request.get("headers") or {}
    if "_rsc" in query or str(headers.get("rsc", "")).lower() == "1": return "RSC"
    if path.startswith("/api/"): return "API"
    if path.startswith("/r2-media/"): return "R2 media"
    if path.startswith("/_next/static/"): return "Next static"
    if path == "/_next/image": return "Next image optimizer"
    if path.startswith("/hi/"): path = path[3:]
    if path == "/hi": path = "/"
    if path.startswith("/admin/student-store"): return "Admin student store"
    if path.startswith("/admin/courses"): return "Admin courses"
    if path.startswith("/admin/pages"): return "Admin CMS"
    if path.startswith("/admin/employer-staff-requests"): return "Admin hiring"
    if path == "/admin": return "Admin dashboard"
    if path.startswith("/admin/"):
        section = path.split("/", 3)[2]
        if section in ("media", "registrations", "products", "portfolio", "settings",
                       "inquiries", "enquiries", "content", "lookbook", "home-popup",
                       "testimonials", "trust", "faqs", "policies", "career-applications"):
            return "Admin " + section
        return "Admin other"
    if path == "/": return "Home"
    if path == "/register": return "Registration page"
    if path == "/blog": return "Blog index"
    if path.startswith("/blog/"): return "Blog detail"
    if path == "/courses": return "Courses index"
    if path.startswith("/courses/"): return "Course detail"
    if path == "/shop": return "Shop index"
    if path.startswith("/shop/"): return "Shop detail"
    if path == "/portfolio": return "Portfolio index"
    if path.startswith("/portfolio/"): return "Portfolio detail"
    if path.startswith("/pages/"): return "Custom page"
    if path == "/student-store": return "Student store home"
    if path.startswith("/student-store/"):
        section = path.split("/", 3)[2]
        if section in ("products", "kits", "categories", "cart", "checkout", "orders"):
            return "Student store " + section
        return "Student store other"
    if path == "/hire-trained-professionals": return "Hiring page"
    if path == "/boutique-boring-road": return "Boutique location page"
    if path == "/ladies-tailor-patna": return "Ladies tailor page"
    if path == "/nri-clients": return "NRI page"
    if path in ("/about", "/contact", "/faq"): return "Other known public page"
    if path.startswith("/boutique/"): return "Boutique service page"
    if path.startswith("/policies/"): return "Policy page"
    if path in ("/sitemap.xml", "/robots.txt"): return "Search infrastructure"
    if path.startswith("/_next/"): return "Next internal other"
    if path.startswith("/cdn-cgi/"): return "Cloudflare internal"
    if path.endswith((".php", ".asp", ".aspx")) or path.startswith("/wp-"):
        return "Automated legacy probe"
    if path.endswith((".ico", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".css", ".js")):
        return "Other static asset"
    if path.endswith(".json"): return "Other JSON request"
    if path.endswith(".xml"): return "Other XML request"
    if path.startswith("/"):
        return "Other one-segment route" if path.count("/") == 1 else "Other nested route"
    return "Unknown"

for status in (500, 503):
    count, events = fetch_events(status)
    categories = Counter(category(event) for event in events)
    outcomes = Counter((event.get("$workers") or {}).get("outcome") or "unknown" for event in events)
    category_outcomes = Counter(category(event) + " | " + ((event.get("$workers") or {}).get("outcome") or "unknown") for event in events)
    methods = Counter(str((((event.get("$workers") or {}).get("event") or {}).get("request") or {}).get("method") or "unknown").upper() for event in events)
    cpu = sorted(float(value) for event in events
                 if isinstance((value := (event.get("$workers") or {}).get("cpuTimeMs")), (int, float)))
    p95 = cpu[min(len(cpu) - 1, round((len(cpu) - 1) * .95))] if cpu else None
    print("PRIVATE_SANITIZED_AGGREGATE", json.dumps({
        "status": status, "windowHours": 24, "reported": count, "returned": len(events),
        "incomplete": len(events) < count, "categories": dict(categories),
        "outcomes": dict(outcomes), "categoryOutcomes": dict(category_outcomes),
        "methods": dict(methods), "cpuP95Ms": p95,
    }))
