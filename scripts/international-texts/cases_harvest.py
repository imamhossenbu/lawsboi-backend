# Lists international cases from the courts' own sites and the documents to read for each (judgments, advisory
# opinions, orders), into cases-harvest.json. cases_text.py then downloads and cleans the texts.
# One request at a time, with each site's own pause (its robots.txt Crawl-delay where it sets one).
import json, re, sys, time, warnings, logging, os
warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)
import requests
from bs4 import BeautifulSoup
import ext

DELAY = {"www.icj-cij.org": 1.5, "www.itlos.org": 1.5, "www.icty.org": 10, "unictr.irmct.org": 10, "www.irmct.org": 10,
         "hudoc.echr.coe.int": 1.0, "publications.europa.eu": 1.0, "ucr.irmct.org": 3}
_last = {}

def page(url, cache=True):
    host = url.split("/")[2]
    wait = DELAY.get(host, 2) - (time.time() - _last.get(host, 0))
    import hashlib
    p = "cache/" + hashlib.md5(url.encode()).hexdigest()
    if cache and os.path.exists(p): return open(p, "rb").read()
    if wait > 0: time.sleep(wait)
    _last[host] = time.time()
    r = requests.get(url, headers=ext.UA, timeout=120)
    if r.status_code != 200: raise Exception(f"HTTP {r.status_code}")
    open(p, "wb").write(r.content); open(p + ".ct", "w").write(r.headers.get("content-type", ""))
    return r.content

soup = lambda b: BeautifulSoup(b, "html.parser")
year_in = lambda s: (lambda m: int(m.group(0)) if m else None)(re.search(r"\b(19[0-9]{2}|20[0-4][0-9])\b", s or ""))

def icj():
    out = []
    lst = soup(page("https://www.icj-cij.org/list-of-all-cases"))
    nums = sorted({int(m) for m in re.findall(r'href="/?case/(\d+)"', str(lst))})
    for n in nums:
        try:
            docs, kind, name = [], "contentious", None
            for tab in ("judgments", "advisory-opinions"):
                try:
                    s = soup(page(f"https://www.icj-cij.org/case/{n}/{tab}"))
                except Exception:
                    continue
                if name is None:
                    h = s.find("h1") or s.find("title")
                    name = h.get_text(" ", strip=True).split("|")[0].strip() if h else None
                for a in s.select('a[href$="-00-EN.pdf"]'):
                    href = a["href"]
                    if not re.search(r"-(JUD|ADV)-\d\d-00-EN\.pdf$", href): continue
                    if any(d["url"].endswith(href.split("/")[-1]) for d in docs): continue
                    blk = a.find_parent(["div", "li", "tr"])
                    label = (blk.get_text(" ", strip=True) if blk else "").replace("English French Bilingual", "").strip() or ("Advisory Opinion" if "ADV" in href else "Judgment")
                    docs.append({"label": label[:160], "url": href if href.startswith("http") else "https://www.icj-cij.org" + href})
                    if "-ADV-" in href: kind = "advisory"
            out.append({"court": "icj", "ref": f"ICJ General List No. {n}", "name": name or f"ICJ case {n}", "kind": kind,
                        "year": year_in(docs[0]["url"].split("/")[-1][4:8]) if docs else None, "url": f"https://www.icj-cij.org/case/{n}", "docs": docs})
            print("icj", n, len(docs), flush=True)
        except Exception as e:
            print("icj", n, "ERR", e, flush=True)
    return out

def itlos():
    out = []
    lst = soup(page("https://www.itlos.org/en/main/cases/list-of-cases/"))
    links = list(dict.fromkeys(re.findall(r'href="(/en/main/cases/list-of-cases/case-no-[^"]+)"', str(lst))))
    for href in links:
        try:
            s = soup(page("https://www.itlos.org" + href))
            name = s.find("h1").get_text(" ", strip=True) if s.find("h1") else href
            m = re.search(r"case-no-([0-9a-z.-]+?)/?$", href)
            no = m.group(1).replace("-", ".").rstrip(".") if m else href
            docs, orders = [], []
            for a in s.select('a[href$=".pdf"]'):
                label = a.get_text(" ", strip=True)
                url = a["href"] if a["href"].startswith("http") else "https://www.itlos.org" + a["href"]
                if re.match(r"^(Judgment|Advisory Opinion) of\b", label, re.I) and not any(d["url"] == url for d in docs): docs.append({"label": label, "url": url})
                elif re.match(r"^Order of\b", label, re.I) and not any(d["url"] == url for d in orders): orders.append({"label": label, "url": url})
            docs = docs or orders[:2]
            kind = "advisory" if any("Advisory" in d["label"] for d in docs) or "advisory" in name.lower() or "request for an advisory" in name.lower() else "contentious"
            out.append({"court": "itlos", "ref": f"ITLOS Case No. {no}", "name": name, "kind": kind, "year": year_in(docs[0]["label"]) if docs else None,
                        "url": "https://www.itlos.org" + href, "docs": docs})
            print("itlos", no, len(docs), flush=True)
        except Exception as e:
            print("itlos", href, "ERR", e, flush=True)
    return out

def icty():
    out = {}
    s = soup(page("https://www.icty.org/en/cases/judgement-list"))
    date, case = None, None
    # The list is split into several tables down the page
    for tr in [tr for table in s.select("table.judgements-list") for tr in table.select("tr")]:
        tds = tr.find_all("td")
        if not tds or "judgements-list-year" in (tds[0].get("class") or []) or "judgements-list-header" in (tr.get("class") or []): continue
        if tds[0].get("rowspan") or len(tds) >= 3:
            date, case = tds[0].get_text(" ", strip=True), tds[1].get_text(" ", strip=True)
            cell = tds[2]
        else:
            cell = tds[0]
        label = cell.get_text(" ", strip=True).split("|")[0]
        label = re.sub(r"\s*\d+\s*$", "", label).strip()
        # The judgement files (PDF, or for older judgements a TIFF scan); not the summaries
        pdfs = [a["href"] if a["href"].startswith("http") else "https://www.icty.org" + a["href"] for a in cell.find_all("a", href=True)
                if re.search(r"\.(pdf|tif)$", a["href"], re.I) and "summar" not in a["href"].lower() and ("ucr.irmct.org" in a["href"] or a["href"].startswith("/x/"))]
        if not pdfs: continue
        m = re.search(r"/(IT-[0-9A-Za-z/%-]+?)/JUD", " ".join(pdfs))
        ref = re.sub(r"-(A|T|AR\w*|R\w*|bis|S)$", "", m.group(1).replace("%23", "/").rstrip("/")) if m else case
        c = out.setdefault(ref, {"court": "irmct", "ref": ref, "name": f"Prosecutor v. {case}", "kind": "criminal", "year": None, "url": "https://www.icty.org/en/cases/judgement-list", "docs": []})
        yr = year_in("20" + date[-2:] if re.search(r"\d\d$", date or "") and int(date[-2:]) < 50 else "19" + (date or "")[-2:])
        c["year"] = c["year"] or yr
        for i, p in enumerate(pdfs):
            c["docs"].append({"label": f"{label} ({date})" + (f", volume {i + 1}" if len(pdfs) > 1 else ""), "url": p})
    for c in out.values():
        if c["ref"].startswith("IT-") and all(re.search(r"\.tif$", d["url"], re.I) for d in c["docs"]):
            try:
                pdfs = [d for d in ucr_judgements(c["ref"]) if d["url"].lower().endswith(".pdf")]
                if pdfs: c["docs"] = pdfs
            except Exception:
                pass
    return list(out.values())

def ucr_judgements(case_no):
    """The tribunals' court records (UCR) list a case's documents through an open API: the English judgements and
    sentencing judgements (trial and appeal), without corrigenda."""
    r = json.loads(page(f"https://ucr.irmct.org/api/Summary/ByCaseRelatedDocs?CaseNumber={case_no}"))
    docs = []
    for x in json.loads(r["data"]):
        t = (x.get("DocumentTitle") or "").strip()
        if (x.get("DocumentType") or "").strip().upper() != "JDG" or x.get("Lang") != "ENG": continue
        if re.search(r"(?i)corrigend|summary|annex|errat|dissent|separate|opinion|declaration", t): continue
        if not re.search(r"(?i)judge?ment|sentenc", t): continue
        url = (x.get("DocumentPath") or "").replace("http://icr.icty.org/", "https://ucr.irmct.org/").replace("#", "%23")
        if url and not any(d["url"] == url for d in docs):
            docs.append({"label": ("Appeal: " if (x.get("DocumentSource") or "").upper() == "APC" else "Trial: ") + t.title(), "url": url})
    # Appeal first: the final word in the case
    return sorted(docs, key=lambda d: not d["label"].startswith("Appeal"))

def ictr():
    out = []
    lst = soup(page("https://unictr.irmct.org/en/cases"))
    seen = set()
    for a in lst.find_all("a", href=True):
        m = re.match(r"^/en/cases/(ictr-[0-9a-z-]+)$", a["href"])
        if not m or m.group(1) in seen: continue
        seen.add(m.group(1))
        ref = m.group(1).upper()
        name = a.get_text(" ", strip=True) or ref
        try:
            docs = ucr_judgements(ref)
        except Exception as e:
            docs = []
            print("ictr", ref, "ERR", e, flush=True)
        out.append({"court": "irmct", "ref": ref, "name": name if name.lower().startswith("prosecutor") else f"Prosecutor v. {name}", "kind": "criminal",
                    "year": None, "url": "https://unictr.irmct.org" + a["href"], "docs": docs})
        print("ictr", ref, len(docs), flush=True)
    return out

def irmct():
    """The Mechanism's own cases (MICT-…), from its case list; the judgements through the court records API."""
    out = {}
    lst = soup(page("https://www.irmct.org/en/cases"))
    for a in lst.find_all("a", href=True):
        m = re.match(r"^/en/cases/([a-z0-9-]*?)(mict-\d+-\d+)", a["href"])
        if not m: continue
        ref = m.group(2).upper()
        name = a.get_text(" ", strip=True)
        if ref in out or not name: continue
        out[ref] = {"court": "irmct", "ref": ref, "name": name if name.lower().startswith("prosecutor") else f"Prosecutor v. {name}", "kind": "criminal",
                    "year": None, "url": "https://www.irmct.org" + a["href"], "docs": []}
    for c in out.values():
        try:
            c["docs"] = ucr_judgements(c["ref"])
        except Exception as e:
            print("irmct", c["ref"], "ERR", e, flush=True)
        print("irmct", c["ref"], len(c["docs"]), flush=True)
    return list(out.values())

def ecthr():
    base = "https://hudoc.echr.coe.int/app/query/results?select=itemid,docname,appno,kpdate,importance,doctypebranch&sort=&rankingModelId=11111111-0000-0000-0000-000000000000"
    import urllib.parse
    found = {}
    for q in ['contentsitename:ECHR AND languageisocode:"ENG" AND documentcollectionid2:"GRANDCHAMBER" AND documentcollectionid2:"JUDGMENTS"',
              'contentsitename:ECHR AND languageisocode:"ENG" AND documentcollectionid2:"JUDGMENTS" AND importance:"1"']:
        start = 0
        while True:
            r = json.loads(page(f"{base}&start={start}&length=500&query={urllib.parse.quote(q)}", cache=False))
            for x in r["results"]:
                c = x["columns"]; found.setdefault(c["itemid"], c)
            start += 500
            if start >= r["resultcount"]: break
    out = []
    for itemid, c in found.items():
        name = re.sub(r"^CASE OF\s+", "", c.get("docname") or "", flags=re.I).strip()
        name = " ".join(w if w.lower() in ("v.",) else w.capitalize() if w.isupper() and len(w) > 2 else w for w in name.split())
        appno = (c.get("appno") or "").split(";")[0]
        out.append({"court": "ecthr", "ref": f"Application no. {appno}" if appno else itemid, "name": name, "kind": "judgment",
                    "year": year_in(c.get("kpdate")), "url": f"https://hudoc.echr.coe.int/eng?i={itemid}",
                    "chamber": "Grand Chamber" if c.get("doctypebranch") == "GRANDCHAMBER" else "Chamber",
                    "docs": [{"label": "Judgment", "url": f"https://hudoc.echr.coe.int/app/conversion/docx/html/body?library=ECHR&id={itemid}"}]})
    return out

def cjeu():
    out = []
    for line in open("cjeu_landmarks.tsv"):
        if not line.strip() or line.startswith("#"): continue
        ref, name, year, celex = line.rstrip("\n").split("\t")
        out.append({"court": "cjeu", "ref": ref, "name": name, "kind": "judgment" if "CV" not in celex else "advisory", "year": int(year),
                    "url": f"https://curia.europa.eu/juris/liste.jsf?num={ref.replace('Case ', '').replace('Opinion ', '').split(' ')[0]}",
                    "celex": celex, "docs": [{"label": "Judgment" if "CV" not in celex else "Opinion", "url": f"http://publications.europa.eu/resource/celex/{celex}"}]})
    return out

if __name__ == "__main__":
    # One file per court, so the courts can be listed side by side (they are different sites)
    for w in sys.argv[1:] or ["icj", "itlos", "icty", "ictr", "ecthr", "cjeu"]:
        rows = globals()[w]()
        json.dump(rows, open(f"cases-harvest-{w}.json", "w"), indent=1, ensure_ascii=False)
        print(w, len(rows), "cases", flush=True)
