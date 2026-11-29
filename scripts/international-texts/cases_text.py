# Downloads the documents listed in cases-harvest-<court>.json, turns each into clean plain text, checks it is the
# decision itself, and writes case-texts/<court>/<key>.txt plus case-texts/report-<court>.json. The texts are large
# (whole judgments) and stay out of git; the import reads them from here.
#   ./venv/bin/python cases_text.py icj itlos ...
import json, os, re, sys, hashlib, warnings, logging
warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)
import ext
import fetch_fulltext as f
from cases_harvest import page

def key_of(c):
    return re.sub(r"[^A-Za-z0-9]+", "_", f"{c['court']}_{c['ref']}").strip("_")[:120]

def pdf_text(url):
    """A judgment's PDF as text, with pdfium (fast enough for the tribunals' thousand-page judgements)."""
    import pypdfium2 as pdfium
    tp = "cache/" + hashlib.md5(url.encode()).hexdigest() + ".pdfium.txt"
    if os.path.exists(tp): return open(tp).read()
    b = page(url)
    if b[:4] != b"%PDF": raise Exception("not a PDF")
    doc = pdfium.PdfDocument(b)
    t = "\n\n".join(doc[i].get_textpage().get_text_range() for i in range(len(doc)))
    open(tp, "w").write(t)
    return t

STOP = set("the and of for v case commission council court european union republic kingdom state states others other minister ministry secretary criminal proceedings against".split())

def keyword(name):
    # The party after "v" names the case best ("Secretary of State for the Home Department v Akrich" → Akrich)
    side = name.split(" v ", 1)[1] if " v " in name else name
    words = [w for w in re.findall(r"[A-Za-zÀ-ÿ'-]{4,}", side) if w.lower() not in STOP] or [w for w in re.findall(r"[A-Za-zÀ-ÿ'-]{4,}", name) if w.lower() not in STOP]
    return words[0] if words else None

def verify(c, text):
    if len(text) < 2000: return "too short to be the decision (%d characters)" % len(text)
    if re.search(r"(?i)enable javascript|access denied|just a moment|loading site please wait", text[:3000]): return "a landing or check page, not the text"
    if not re.search(r"(?i)\b(judg(e)?ment|advisory opinion|order|opinion of the court|the court|the tribunal|chamber|for these reasons)\b", text[:20000]):
        return "does not read as a judgment or opinion"
    if c["court"] == "cjeu":
        # Some word of the case's name must be there (names are often given in the language of the case)
        words = [w for w in re.findall(r"[A-Za-zÀ-ÿ'-]{4,}", c["name"]) if w.lower() not in STOP]
        head = text[:15000].lower()
        if words and not any(w.lower()[:6] in head for w in words): return f"the document is not this case (no mention of {', '.join(words[:3])})"
    return None

def drop(url):
    """Once a document's text is out, its download goes: the judgments run to gigabytes, the extracts to megabytes."""
    p = "cache/" + hashlib.md5(url.encode()).hexdigest()
    for f in (p, p + ".ct"):
        if os.path.exists(f): os.remove(f)

def text_of(c):
    parts, failed = [], []
    # The main judgements (appeal first, then the trial volumes); a long tail of decisions is left out
    for d in c["docs"][:6]:
        url = d["url"]
        try:
            if re.search(r"\.tif$", url, re.I): raise Exception("only a scanned image (TIFF) of the judgment is published")
            if c["court"] in ("ecthr", "cjeu"):
                b = page(url) if c["court"] == "ecthr" else cellar(url)
                t = f.norm(f.html_text(b, {}))
            else:
                t = f.norm(pdf_text(url))
            if len(t) < 500: raise Exception("no text in the file (a scan)")
            parts.append((d["label"], t))
            drop(url)
        except Exception as e:
            failed.append(f"{d['label']}: {e}")
            drop(url)
    return parts, failed

def cellar(url):
    """The EU Publications Office serves the judgment's HTML by content negotiation."""
    import requests, time
    p = "cache/" + hashlib.md5(url.encode()).hexdigest()
    if os.path.exists(p): return open(p, "rb").read()
    # Older judgments are served as HTML, newer ones as XHTML
    for accept in ("text/html", "application/xhtml+xml"):
        time.sleep(1)
        r = requests.get(url, headers={**ext.UA, "Accept": accept, "Accept-Language": "eng"}, timeout=120, allow_redirects=True)
        if r.status_code == 200: break
    if r.status_code != 200: raise Exception(f"HTTP {r.status_code}")
    open(p, "wb").write(r.content)
    return r.content

def run(court):
    cases = json.load(open(f"cases-harvest-{court}.json"))
    os.makedirs(f"case-texts/{court}", exist_ok=True)
    report = []
    for c in cases:
        k = key_of(c)
        if not c["docs"]:
            report.append({"court": court, "ref": c["ref"], "name": c["name"], "status": "failed", "reason": "the court's page lists no judgment or opinion document"})
            continue
        done = f"case-texts/{court}/{k}.txt"
        # A text already written by an earlier run is kept, not fetched again
        if os.path.exists(done) and os.path.getsize(done) > 2000:
            report.append({"court": court, "ref": c["ref"], "name": c["name"], "status": "fetched", "file": f"{k}.txt", "characters": os.path.getsize(done)})
            continue
        parts, failed = text_of(c)
        body = "\n\n".join((f"{label}\n\n{t}" if len(parts) > 1 else t) for label, t in parts).strip()
        bad = verify(c, body) if parts else ("; ".join(failed) or "nothing could be read")
        if bad:
            report.append({"court": court, "ref": c["ref"], "name": c["name"], "status": "failed", "reason": bad[:300]})
            print(court, c["ref"], "FAILED", bad[:120], flush=True)
            continue
        open(f"case-texts/{court}/{k}.txt", "w").write(body + "\n")
        report.append({"court": court, "ref": c["ref"], "name": c["name"], "status": "fetched", "file": f"{k}.txt", "characters": len(body),
                       "documents": [l for l, _ in parts], **({"missing": failed} if failed else {})})
        print(court, c["ref"], "ok", len(body), flush=True)
    json.dump(report, open(f"case-texts/report-{court}.json", "w"), indent=1, ensure_ascii=False)
    print(court, "fetched", sum(r["status"] == "fetched" for r in report), "of", len(report), flush=True)

if __name__ == "__main__":
    for court in sys.argv[1:]: run(court)
