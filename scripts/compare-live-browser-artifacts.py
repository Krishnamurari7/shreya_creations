import json
from pathlib import Path
from statistics import median

def load(folder):
    paths = list(Path(folder).rglob("results.json"))
    choices = []
    for path in paths:
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        if isinstance(value, dict) and "summary" in value and "results" in value:
            choices.append((path, value))
    if len(choices) != 1:
        raise SystemExit(f"Expected one browser results.json in {folder}; found {[str(x[0]) for x in choices]}")
    return choices[0][1]

def pct(values, fraction):
    values = sorted(x for x in values if isinstance(x, (int, float)))
    return values[min(len(values) - 1, round((len(values) - 1) * fraction))] if values else None

def summarize(rows):
    return {
        "pages": len(rows),
        "visible_images": sum(x.get("visibleImages", 0) for x in rows),
        "decoded_images": sum(x.get("loadedImages", 0) for x in rows),
        "failed_or_undecoded": sum(x.get("visibleImages", 0) - x.get("loadedImages", 0) for x in rows),
        "pages_with_image_network_failures": sum(bool(x.get("networkFailures")) for x in rows),
        "pages_with_undecoded_images": sum(x.get("visibleImages", 0) > x.get("loadedImages", 0) for x in rows),
        "pages_with_static_asset_failures": sum(bool(x.get("staticFailures")) for x in rows),
        "median_page_check_ms": pct([x.get("elapsedMs") for x in rows], .5),
        "p95_page_check_ms": pct([x.get("elapsedMs") for x in rows], .95),
        "median_html_response_ms": pct([x.get("navResponseEndMs") for x in rows], .5),
        "p95_html_response_ms": pct([x.get("navResponseEndMs") for x in rows], .95),
        "median_lcp_ms": pct([x.get("lcpMs") for x in rows], .5),
        "p95_lcp_ms": pct([x.get("lcpMs") for x in rows], .95),
        "rsc_responses": sum(x.get("rscCount", 0) for x in rows),
        "measured_same_origin_media_transfer_bytes": sum(x.get("mediaTransferBytes") or 0 for x in rows),
    }

before = load("audit-before")
after = load("audit-after")
for mode in ("mobile", "desktop"):
    left = [x for x in before["results"] if x.get("mode") == mode]
    right = [x for x in after["results"] if x.get("mode") == mode]
    print("BROWSER_COMPARISON", json.dumps({"mode": mode, "before": summarize(left), "after": summarize(right)}))
    if mode == "mobile":
        old_paths = {x["path"] for x in left}
        new_paths = {x["path"] for x in right}
        print("MOBILE_PATH_SET", json.dumps({"same": old_paths == new_paths, "before": len(old_paths), "after": len(new_paths)}))
        if old_paths != new_paths:
            raise SystemExit("Mobile page sets differ; cannot compare like-for-like")
print("AFTER_UNDECODED_PAGES", json.dumps([
    {"mode": x["mode"], "path": x["path"], "undecoded": x["visibleImages"] - x["loadedImages"],
     "image_errors": len(x.get("networkFailures") or [])}
    for x in after["results"] if x["visibleImages"] > x["loadedImages"]
]))
