# Puts the case harvests and text runs together into data/international/cases-fulltext-report-2026-11.json: per
# court, what was listed and which cases have their text, and why the others have none.
import json, os, re, glob

def key_of(c):
    return re.sub(r"[^A-Za-z0-9]+", "_", f"{c['court']}_{c['ref']}").strip("_")[:120]

blocked = {
    "icc": "The ICC's court records (where its judgments are) answer automated requests with a 'Loading site please wait' check page; the cases keep their link to the court.",
    "pca": "The PCA's case repository turns automated requests away (Cloudflare 403); the cases keep their link to the court.",
    "iacthr": "The Inter-American Court's robots.txt disallows automated access to the whole site; the cases keep their link to the court.",
}
slow = "Not reached in this run: the tribunals' court records server (ucr.irmct.org) serves its large judgement files slowly. Rerun cases_text.py for this court, then the import, to add them."

courts = {}
for path in sorted(glob.glob("cases-harvest-*.json")):
    name = path[len("cases-harvest-"):-5]
    harvested = json.load(open(path))
    rp = f"case-texts/report-{name}.json"
    report = {r["ref"]: r for r in json.load(open(rp))} if os.path.exists(rp) else {}
    items = []
    for c in harvested:
        f = f"case-texts/{name}/{key_of(c)}.txt"
        if os.path.exists(f):
            items.append({"ref": c["ref"], "name": c["name"], "status": "fetched", "characters": os.path.getsize(f)})
        else:
            r = report.get(c["ref"])
            reason = r["reason"] if r and r.get("reason") else ("the court's page lists no judgment or opinion document" if not c["docs"] else slow)
            items.append({"ref": c["ref"], "name": c["name"], "status": "failed", "reason": reason})
    courts[name] = {"listed": len(items), "fetched": sum(i["status"] == "fetched" for i in items), "items": items}

out = {
    "generated": __import__("time").strftime("%Y-%m-%d"),
    "scope": {
        "icj": "Every case in the ICJ's list of all cases (links only: its PDFs refuse automated downloads).",
        "itlos": "Every case in ITLOS's list of cases: its judgments and advisory opinions, or its orders where there is no judgment.",
        "icty": "Every ICTY judgement in its judgement list (trial and appeal; older ones are only published as TIFF scans).",
        "ictr": "Every ICTR case in its case list, with its English judgements from the court records.",
        "irmct": "The Mechanism's own cases (MICT-…), with their judgements from the court records.",
        "ecthr": "HUDOC: every Grand Chamber judgment in English, and every judgment in English marked a key case (importance 1).",
        "cjeu": "A list of leading judgments of the Court of Justice (and one of the General Court), texts from the EU Publications Office.",
    },
    # Only the courts nobody could list (the others are under "courts")
    "notTaken": {k: v for k, v in blocked.items() if k not in courts},
    "courts": courts,
}
json.dump(out, open("../../data/international/cases-fulltext-report-2026-11.json", "w"), indent=1, ensure_ascii=False)
for k, v in courts.items(): print(k, v["listed"], "listed,", v["fetched"], "with text")
