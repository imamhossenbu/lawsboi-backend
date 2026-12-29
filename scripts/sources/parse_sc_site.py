"""Parse the judgment PDFs the Supreme Court publishes one by one (supremecourt.gov.bd → Judgments) into records.

Usage: pip install pymupdf && python scripts/sources/parse_sc_site.py <list.json> <pdf dir> <out dir> [AD|HCD]
list.json: the court's own list, [{ url, file, case, parties, desc, up }] — the PDF's address and file name, the
"Case Number", "Parties" and "Short Description" columns and the upload date.

Writes  <out>/sc-site-index.json     — one metadata record per judgment (no judgment text)
        <out>/judgments/<slug>.json  — the judgment text as paragraphs
        <out>/sc-site-report.json    — what was left out and why, and what a person should look at before publishing
Reads   <out>/sc-site-fixes.json     — parties and dates read by hand, by slug, where the PDF's heading defeats the parser
These judgments have no SCOB citation: they are cited by their case number. Left out: judgments the bulletin already
gave us (scob-index.json in <out>), second uploads of the same judgment, and PDFs whose text can't be read."""
import collections, glob, json, os, re, sys, unicodedata
from multiprocessing import Pool

import pymupdf

from bangla_fonts import tidy
from judgment_text import case_type, clean, extract_citations, extract_laws, to_iso
from pdf_lines import keyboards, page_lines, to_paragraphs

LIST, PDFS, OUT = sys.argv[1:4]
COURT = sys.argv[4] if len(sys.argv) > 4 else "AD"

KINDS = [  # (pattern in the heading, name, slug)
    (r"CIVIL\s+REVIEW\s+PETITIONS?|C\.?\s?R\.?\s?P\.?(?=\s*NO)", "Civil Review Petition"),
    (r"CRIMINAL\s+REVIEW\s+PETITIONS?|CRL\.?\s*R\.?\s*P\.?", "Criminal Review Petition"),
    (r"CIVIL\s+PETITIONS?(?:\s+FOR\s+LEAVE\s+TO\s+APPEAL)?|C\.?\s?P\.?(?:L\.?A\.?)?(?=\s*NO)", "Civil Petition for Leave to Appeal"),
    (r"CRIMINAL\s+PETITIONS?(?:\s+FOR\s+LEAVE\s+TO\s+APPEAL)?", "Criminal Petition for Leave to Appeal"),
    (r"CIVIL\s+APPEALS?", "Civil Appeal"),
    (r"CRIMINAL\s+APPEALS?", "Criminal Appeal"),
    (r"JAIL\s+APPEALS?", "Jail Appeal"),
    (r"JAIL\s+PETITIONS?", "Jail Petition"),
    (r"CONTEMPT\s+PETITIONS?", "Contempt Petition"),
    (r"CRIMINAL\s+MISC\w*\.?\s+PETITIONS?", "Criminal Miscellaneous Petition"),
    (r"CIVIL\s+MISC\w*\.?\s+PETITIONS?", "Civil Miscellaneous Petition"),
]
NOS = r"\s*(?:\(\s*A\s*\)\s*)?,?\s*N[O0]S?\s*[.:]*\s*(\d[\d\s,&–\-]*(?:\s*(?:and|to|AND|TO)\s*\d+[\d\s,&–\-]*)*)\s*(?:ALL\s+)?(?:OF|/)\s*((?:19|20)\s?\d\s?\d)"
HEADING = re.compile(r"^\W*(?:J\s*U\s*D\s*G\s*E?\s*M\s*E\s*N\s*T|O\s*R\s*D\s*E\s*R|J\s*U\s*D\s*G\s*E?\s*M\s*E\s*N\s*T\s*(?:AND|&)\s*O\s*R\s*D\s*E\s*R)\W*$", re.I)
AUTHOR = re.compile(r"^\W*((?:Md\.|Mr\.|Ms\.|Madam|[A-Z])[A-Za-z.\s'’\-]{3,60}?)\s*,?\s*(C\.?\s?J|J)\s*\.?\s*[:;.\-–]+\s*")
# Marks a font without Unicode leaves behind
JUNK = re.compile(r"[¡-¦¨¬®±²³µ¶¸¹º»¿Æ×ØÞßæðøþœŒŸƒˆ˜†‡‰‹›\ue000-\uf8ff\ufffd]|্(?=[\s।,]|$)(?<!ৎ্)")
SENSITIVE = re.compile(r"\brape[ds]?\b|\braping\b|sexual(?:ly)?\s+(?:assault|abuse|harass)|Nari[\s\-]*O[\s\-]*Shishu|minor\s+girl|victim\s+girl|ধর্ষণ", re.I)


def case_of(text, listed):
    """'CIVIL APPEAL NOS. 21-24 OF 2011 …' → ('Civil Appeal', '21-24', 2011), the first proceeding named."""
    best = None
    for pattern, name in KINDS:
        m = re.search(rf"(?:{pattern}){NOS}", text, re.I)
        if m and (best is None or m.start() < best[0]):
            best = (m.start(), name, clean(m.group(1)), int(re.sub(r"\s", "", m.group(2))))
    if best:
        numbers = re.sub(r"\s*[–-]\s*", "-", best[2]).strip(" ,&-")
        return best[1], re.sub(r"\s*,\s*", ", ", numbers), best[3]
    # The court's own list: "Civil Appeal 454/2017 (…)"
    m = re.match(r"([A-Za-z ]+?)\s*(?:\(A\))?\s*(\d+)\s*/\s*(\d{4})", listed)
    if m:
        kind = {"Civil Petition": "Civil Petition for Leave to Appeal", "Criminal Petition": "Criminal Petition for Leave to Appeal"}.get(m.group(1).strip(), m.group(1).strip())
        return kind, m.group(2), int(m.group(3))
    return None


def bench_of(lines):
    judges, on = [], False
    for l in lines:
        t = clean(l)
        if re.match(r"^\W*P\s*R\s*E\s*S\s*E\s*N\s*T\b", t, re.I):
            on = True
            continue
        if judges and re.fullmatch(r"\W*(?:Hon'?ble\s+)?Chief\s+Justice\W*", t, re.I):
            if "Chief Justice" not in judges[-1]:
                judges[-1] += ", Chief Justice"
            continue
        m = re.match(r"^\W*(?:(?:Mr|Mrs|Ms|Madam|Madame|Miss)\b\.?\s*)?(?:Mr\.?\s*)?Justice\s*[:.]?\s*(.+)$", t, re.I)
        if m and (on or len(judges)):
            name = re.sub(r"^Justice\s+", "", clean(m.group(1))).strip(" .,;:-–")
            chief = re.search(r",?\s*(?:\(?\s*Chief\s+Justice\s*\)?|C\.?\s?J\.?)$", name, re.I)
            if chief:
                name = name[: chief.start()].strip(" ,")
            judges.append(f"Justice {name}" + (", Chief Justice" if chief else ""))
        elif judges and not re.fullmatch(r"\W*(?:and|&)?\W*", t):
            break
    return judges


def field(lines, label):
    """The words after 'Date of hearing' / 'Date of judgment', which may run on to the next line."""
    for i, l in enumerate(lines):
        m = re.search(label, l, re.I)
        if m:
            rest = clean(l[m.end():]).strip(" .:;-–")
            if not re.search(r"\d{4}", rest) and i + 1 < len(lines) and not re.search(r"Date\s+of", lines[i + 1], re.I):
                rest = clean(f"{rest} {lines[i + 1]}").strip(" .:;")
            return rest
    return ""


def last_date(text):
    """The last full date in '25th & 27th February, 2024' or '07.11.2018 & 20.11.2018'."""
    t = re.sub(r"(\d)\s+(st|nd|rd|th)\b", r"\1\2", text)
    t = re.sub(r"(\d(?:st|nd|rd|th))\.\s*(?=[A-Z])", r"\1 ", t)
    t = re.sub(r"\b(\d{1,2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{4})", r"\1.\2.\3", t)
    found = re.findall(r"\d{1,2}(?:st|nd|rd|th)?\s*,?\s*(?:day\s+of\s+)?[A-Za-z]+\s*,?\s*\d{4}|\d{1,2}\.\d{1,2}\.\d{4}", t)
    for f in reversed(found):
        iso = to_iso(re.sub(r"(\d(?:st|nd|rd|th)?)\s*,\s*", r"\1 ", f))
        if iso and "1972" <= iso[:4] <= "2027" and 1 <= int(iso[8:]) <= 31:
            return iso
    return None


def header_parties(lines):
    """The parties as the judgment's own heading names them, for the entries where the court's list gives a subject."""
    text, on = [], False
    for l in lines:
        t = clean(l["text"])
        if re.match(r"^\W*For\s+(?:the\s+)?[A-Z]", t) or re.match(r"^\W*Dates?\s+of\b|^\W*Heard\b", t):
            break
        if on:
            text.append(t)
        elif re.search(r"\b(?:19|20)\d\d\W*\)?\W*$", t) or t.endswith((")", ").")):
            on = True
    t = re.sub(r"\((?:From|Arising|Against|In)\b[^()]*(?:\([^()]*\)[^()]*)*\)", " ", " ".join(text), flags=re.I)
    t = re.sub(r"^.*?\b(?:Court|Division|Tribunal)\b[^()]*(?:19|20)\d\d\W*\)\W*", "", t)
    sides = re.split(r"\W*\bV\s*e\s*r\s*s\s*u\s*s\b\W*|\W+Vs\b\W*", t, maxsplit=1, flags=re.I)
    if len(sides) < 2:
        return None
    label = r"[:.…\s]*\b(?:Leave[- ])?(?:Appellants?|Respondents?|Petitioners?|Contemnors?|Opposite\s+part(?:y|ies))\b[-\s.]*(?:petitioners?|respondents?)?[.:\s]*(?:\((?:In|all)\b[^)]*\))?"
    found = [clean(re.sub(r"[.…]{2,}|\s:\s", " ", re.sub(label, " ", x, flags=re.I))).strip(" .:;,") for x in sides]
    return " v. ".join(found) if all(3 < len(x) for x in found) else None


def counsel_of(lines):
    """'For the Appellant : Mr. X, Senior Advocate …' and its wrapped lines, from the header's two columns."""
    out, cur, col = [], None, None
    for l in lines:
        t = clean(l["text"])
        if re.match(r"^\W*(?:Date|Heard|Judgment)\b", t, re.I) or HEADING.match(t):
            cur = None
            continue
        m = re.match(r"^\W*For\s+(?:the\s+)?((?:Caveator[- ])?[A-Za-z][A-Za-z\-]*(?:\s+(?:No|Nos)\b\.?\s*[\d,\-–&\s]*\d)?(?:s|\(s\))?)\s*[.:]*\s*(?::|\s)\s*(.*)$", t)
        if m and not re.match(r"(?i)that|leave", m.group(1)):
            cur = {"side": m.group(1)[0].upper() + m.group(1)[1:], "names": m.group(2).strip(" :")}
            out.append(cur)
            col = next((x for x, w in l["words"] if re.match(r":?\s*(?:Mr|Ms|Mrs|Miss|Dr|None|No\b|Not|Barrister|Md)", w)), None)
        elif cur:
            # the left column of a wrapped line: "(In C.A. No. 21 of 2011)"
            right = " ".join(w for x, w in l["words"] if col is None or x >= col - 12)
            cur["names"] = clean(f"{cur['names']} {right}") if right else cur["names"]
    kept = []
    for a in out:
        names = re.sub(r"(\w)- (\w)", r"\1-\2", clean(a["names"])).strip(" .:;,")
        if 3 < len(names) < 1500 and not JUNK.search(names):
            kept.append({"side": a["side"], "names": names})
    return kept[:8]


def parties_of(listed):
    """The court's 'Parties' column → (appellant, respondent), each cut to the name."""
    t = re.sub(r"\((?:In|in)\s[^)]*\)", " ", clean(listed.replace("\u2013", "-")))
    sides = re.split(r"\s*[=\-(]*\s*\b(?:versus|vs|v)\b\s*[.:]?\s*[=\-)]*\s*", t, maxsplit=1, flags=re.I)

    def name(s):
        s = s.strip(" .,;:-=")
        tail = re.search(r"\b(?:and|&)\s+(another|others|ors|anr|anor)\b\.?\s*$", s, re.I)
        s = re.split(r",?\s+(?:being\s+)?(?:represented\s+by|son\s+of|daughter\s+of|wife\s+of|S/O|D/O|W/O|being\s+dead|having\s+its|proprietor\s+of|a\s+proprietary|(?:Senior\s+)?Advocate,?\s+instructed)\b", s, maxsplit=1, flags=re.I)[0]
        s = re.sub(r",?\s*\b(?:and|&)\s+(?:another|others|ors|anr|anor)\b\.?\s*$", "", s, flags=re.I).strip(" .,;:-")
        if len(s) > 110:
            s = s[:110].rsplit(",", 1)[0].strip(" ,") if "," in s[:110] else s[:110].rsplit(" ", 1)[0]
        s = re.sub(r"^the state$", "The State", s, flags=re.I)
        if s.isupper():
            s = s.title()
        more = "" if not tail else " and another" if tail.group(1).lower() in ("another", "anr", "anor") else " and others"
        return (s[:1].upper() + s[1:]) + more

    return name(sides[0]), name(sides[1]) if len(sides) > 1 else ""


def clip(text, size=600):
    if len(text) <= size:
        return text
    cut = text[:size]
    stop = max(cut.rfind(". "), cut.rfind("। "))
    return cut[: stop + 1] if stop > size * 0.5 else cut.rsplit(" ", 1)[0] + "…"


def key_of(case_no):
    m = re.search(r"(\d+).*?((?:19|20)\d\d)", case_no)
    kind = next((name for pattern, name in KINDS if re.search(pattern.replace(r"(?=\s*NO)", r"\b"), case_no, re.I)), "")
    return (kind, str(int(m.group(1))), m.group(2)) if m and kind else None


def bangla_words():
    """Words of the Bangla acts in the catalogue, to tell a right conversion from a wrong one."""
    seen = collections.Counter()
    for f in glob.glob(os.path.join(os.path.dirname(__file__), "../../data/catalogue/laws/**/*.json"), recursive=True):
        seen.update(re.findall(r"[\u0980-\u09e5]+", unicodedata.normalize("NFC", json.dumps(json.load(open(f)), ensure_ascii=False))))
    return {w for w, n in seen.items() if n > 1}


KNOWN = set()


def start(known):
    KNOWN.update(known)


def read(e):
    doc = pymupdf.open(os.path.join(PDFS, os.path.basename(e["file"])))
    fonts = keyboards(doc, KNOWN)
    return e, [page_lines(p, fonts) for p in doc], bool(fonts)


LOWER_ORDER = re.compile(r"\W*(?:\d+\.\s*)?(?:(?:CIVIL|CRIMINAL|JAIL)\s[A-Z .]*\bNOS?\b.{0,80}?\(\s*)?(?:From|Arising|Against)\s+(?:out\s+of\s+)?the\s+(?:judge?ment|order)", re.I)  # "(From the judgment and order dated…": which case, not what it decided


def cite(case_no, kind, first, year):
    """The case number is the citation; dozens of numbers heard together are cited by the first."""
    full = f"{case_no} ({COURT})"
    return full if len(full) <= 110 else f"{kind} No. {first} of {year} and others ({COURT})"


def main():
    entries = json.load(open(LIST))
    with Pool(initializer=start, initargs=(bangla_words(),)) as pool:
        docs = pool.map(read, entries, chunksize=4)
    vocab = collections.Counter()
    for _, pages, _ in docs:
        for l in (l for p in pages for l in p):
            vocab.update(w.lower() for w in re.findall(r"(?<![\w-])[A-Za-z]{4,}(?![\w-])", l["text"]))
    words, real = {w for w, n in vocab.items() if n > 1}, frozenset(bangla_words())

    scob = {key_of(r["caseNo"]): r["slug"] for r in json.load(open(f"{OUT}/scob-index.json")) if r["court"] == COURT and key_of(r["caseNo"])} if os.path.exists(f"{OUT}/scob-index.json") else {}
    fixes = json.load(open(f"{OUT}/sc-site-fixes.json")) if os.path.exists(f"{OUT}/sc-site-fixes.json") else {}
    records, texts, left_out, look = {}, {}, [], []
    for e, pages, converted in docs:
        skip = lambda why, **more: left_out.append({"url": e["url"], "case": e["case"], "parties": e["parties"], "why": why, **more})
        lines = [l for p in pages for l in p]
        raw = " ".join(l["text"] for l in lines)
        if len(raw) < 400 * max(1, len(pages)) * 0.5:
            skip("scan: no text in the PDF")
            continue
        # the header runs to the JUDGMENT / ORDER heading, or to the author's name where there is none
        top = [l for p in pages[:14] for l in p]
        at = next((i for i, l in enumerate(top) if i > 4 and HEADING.match(l["text"])), None)
        by = next((i for i, l in enumerate(top) if i > 4 and AUTHOR.match(l["text"])), None)
        end = at + 1 if at is not None else by if by is not None else None
        if end is None:
            after = [i for i, l in enumerate(top[:120]) if re.search(r"Date\s+of\s+(?:hearing|judgment|order)|Judgment\s+on", l["text"], re.I)]
            end = after[-1] + 1 if after else 0
        head = top[:end]
        head_text = [l["text"] for l in head]
        flat = clean(" ".join(head_text))
        found = case_of(flat, "") or case_of(clean(" ".join(l["text"] for l in top[:45])), e["case"])
        if not found:
            skip("no case number")
            continue
        kind, numbers, year = found
        case_no = f"{kind} {'Nos.' if re.search(r'[,&-]|and', numbers) else 'No.'} {numbers} of {year}"
        first = str(int(re.match(r"\d+", numbers).group(0)))

        # body: from the heading on, page by page
        count, body = end, []
        for p in pages:
            body.append(p[count:] if count < len(p) else [])
            count = max(0, count - len(p))
        paras = to_paragraphs(body, words)
        author = None
        for i, p in enumerate(paras[:4]):
            p = re.sub(r"^\W*(?:J\s*U\s*D\s*G\s*E?\s*M\s*E\s*N\s*T|O\s*R\s*D\s*E\s*R)\W+(?=[A-Z])", "", p)
            m = AUTHOR.match(p)
            if m:
                by_name = re.sub(r"^(?:(?:Mr|Ms|Mrs|Madam)\.?\s+)?Justice\s+", "", clean(m.group(1))).strip(" .,")
                author = f"{by_name.title() if by_name.isupper() else by_name}, {'CJ' if 'C' in m.group(2) else 'J'}"
                paras[i] = p[m.end():].strip()
                paras = [q for q in paras[: i + 1] if q and not HEADING.match(q)] + paras[i + 1:]
                break
        # signatures and the clerk's marks after the judgment
        while paras and (re.fullmatch(r"\W*(?:C\.?\s?J|J)?\W*", paras[-1]) or re.fullmatch(r"(?:\W*\b(?:C\.?\s?J|J)\b\W*)*The\s+\d+\s?\w*\s+(?:day\s+of\s+)?\w+\W*\d{4}.{0,40}", paras[-1]) or re.fullmatch(r"(?:\W*\b(?:C\.?\s?J|J)\b\W*)+", paras[-1]) or re.search(r"words?[-\s]*\d+|^/?[A-Z][\w. ]{0,25}/?\*?\s*[\d,]*\W*$|^The\s+\d+\S*\s+\w+,?\s*\d{4}", paras[-1], re.I) and len(paras[-1]) < 90):
            paras.pop()
        paras = [p for p in paras if re.search(r"\w", p)]
        full = " ".join(paras)
        if len(paras) < 2 or len(full) < 600:
            skip("too little text")
            continue
        if len(re.findall("[\u0980-\u09ff]", full)) > 0.6 * len(re.findall(r"\w", full)):
            skip("judgment in Bangla: its heading has to be read by hand")
            continue
        paras = [tidy(p, real, words) for p in paras]
        full = " ".join(paras)
        junk = len(JUNK.findall(full)) / len(full)
        if junk > 0.04:
            skip("Bangla in a font without Unicode", share=round(junk, 3))
            continue
        broken = [i for i, p in enumerate(paras) if len(JUNK.findall(p)) > 5]

        judged = last_date(field(head_text, r"Dates?\s+of\s+(?:hearing\s*(?:and|&)\s*)?(?:pronouncement|delivery\s+of\s+)?\s*(?:judge?ment|order|delivery)|^\W*Judge?ment\s+(?:delivered\s+)?on\b"))
        heard = re.sub(r"^\W*(?:(?:and|&)?\s*judge?ment|and|on)?\W*", "", field(head_text, r"Dates?\s+of\s+hearing|^\W*Heard\s+on"), flags=re.I)
        signed = last_date(re.sub(r"\b(?:dated|on)\s+(?:the\s+)?\d.{0,22}?\d{4}", " ", " ".join(l["text"] for l in lines[-6:]), flags=re.I))
        # a judgment can't be older than its case: a date like that is the lower court's
        date = next((d for d in (judged, signed, last_date(heard)) if d and int(d[:4]) >= year), None)
        judges = bench_of(head_text)
        appellant, respondent = parties_of(e["parties"])
        from_heading = not respondent or re.search(r"instructed\s+by", e["parties"], re.I)
        if from_heading:
            own = header_parties(head)
            if own:
                appellant, respondent = parties_of(own)
        origin = re.search(r"\(\s*((?:From|Arising|Against)\b.{20,600}?)\)\s*(?=[A-Z.:]|$)", flat)
        slug = f"{re.sub(r'[^a-z]+', '-', kind.lower().replace(' for leave to appeal', ''))}-{first}-{year}-{COURT.lower()}"
        already = scob.get((kind, first, str(year)))
        if already:
            skip("already in the catalogue from the bulletin", slug=already)
            continue
        if slug in records:
            same = texts[slug]
            a, b = set(" ".join(same).split()), set(full.split())
            if len(a & b) / max(1, min(len(a), len(b))) > 0.8:
                skip("same judgment uploaded twice", slug=slug)
                continue
            slug = f"{slug}-{date or len(records)}"
        fix = fixes.get(slug, {})
        appellant, respondent = fix.get("parties", (appellant, respondent))
        date = fix.get("date", date)
        desc = re.sub(r"^(?:[o•·*-]\s+)+(?=\S)", "", clean(re.sub(r"[\uf000-\uf8ff]", " ", e["desc"])))
        laws = extract_laws(full)
        records[slug] = {
            "slug": slug, "title": f"{appellant} v. {respondent}" if respondent else appellant or case_no,
            "citation": cite(case_no, kind, first, year), "caseNo": case_no, "origin": clean(origin.group(1)) if origin else "",
            "court": COURT, "date": date, "dateKnown": bool(date),
            **({"hearing": clean(heard)[:80].strip(" ,&")} if judged and re.search(r"\d{4}", heard) else {}),
            "judges": judges, **({"author": author} if author else {}),
            "type": case_type(case_no, origin.group(1) if origin else ""), "keywords": [],
            "parties": {"appellant": appellant, "respondent": respondent}, "petition": "Petition" in kind,
            "advocates": counsel_of(head), "laws": laws, "citationsReferred": extract_citations(full, case_no),
            "excerpt": clip(desc) if len(desc) > 60 and not JUNK.search(desc) and not LOWER_ORDER.match(desc) else clip(next((p for p in paras if len(p) > 120 and not LOWER_ORDER.match(p)), paras[0]), 420),
            "paragraphs": len(paras), "related": [],
            "source": {"volume": "supremecourt.gov.bd", "page": 1, "url": e["url"].replace(" ", "%20")},
        }
        texts[slug] = paras
        notes = [n for n, bad in {
            "sensitive": SENSITIVE.search(full + desc), "convertedBangla": converted, "brokenBangla": broken, "hearingDateOnly": date and date not in (judged, signed), "datesDiffer": judged and signed and judged != signed and signed, "noDate": not date, "noBench": not judges,
            "noAuthor": not author, "noParties": not respondent, "partiesFromHeading": from_heading and respondent, "noHeading": at is None and by is None,
            "caseNoDiffers": re.search(r"\d+/\d{4}", e["case"]) and not re.search(rf"\b{first}/{year}\b", e["case"]),
        }.items() if bad]
        if notes:
            look.append({"slug": slug, "title": records[slug]["title"], "notes": notes, **({"paragraphs": broken} if broken else {})})

    os.makedirs(f"{OUT}/judgments", exist_ok=True)
    for slug, paras in texts.items():
        json.dump(paras, open(f"{OUT}/judgments/{slug}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump(list(records.values()), open(f"{OUT}/sc-site-index.json", "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump({"leftOut": left_out, "look": look}, open(f"{OUT}/sc-site-report.json", "w"), ensure_ascii=False, indent=1)
    R = list(records.values())
    print(f"{len(entries)} PDFs → {len(R)} judgments; left out", dict(collections.Counter(x["why"] for x in left_out)))
    print("with date", sum(r["dateKnown"] for r in R), "bench", sum(bool(r["judges"]) for r in R), "author", sum("author" in r for r in R),
          "counsel", sum(bool(r["advocates"]) for r in R), "provisions", sum(bool(r["laws"]) for r in R), "origin", sum(bool(r["origin"]) for r in R))
    print("to look at", dict(collections.Counter(n for x in look for n in x["notes"])))


if __name__ == "__main__":
    main()
