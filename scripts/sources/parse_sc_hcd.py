"""Parse the High Court Division's judgment PDFs from the Supreme Court's own site into records.

Usage: python scripts/sources/parse_sc_hcd.py <list.json> <pdf dir> <out dir> HCD
Same list and output shape as parse_sc_site.py (the Appellate Division), in <out>/sc-hcd-index.json,
<out>/sc-hcd-texts.json.gz ({slug: paragraphs}: thousands of texts, so one file) and <out>/sc-hcd-report.json. What differs: the kinds of case, counsel named before the side
they appear for, the bench often after the dates, the author's name in place of a JUDGMENT heading, and judgments
written wholly in Bangla (record language "bn"; their case number and parties come from the court's list)."""
import collections, datetime, glob, gzip, json, os, re, sys
from multiprocessing import Pool

import pymupdf

import parse_sc_site as site
from judgment_text import case_type, clean, extract_citations, extract_laws, to_iso
from pdf_lines import keyboards, page_lines, to_paragraphs

LIST, PDFS, OUT = sys.argv[1:4]
KINDS = [  # (pattern, name); the longer names first
    (r"CRIMINAL\s+MISC\w*\.?\s*(?:CASES?|PETITIONS?)?|CR(?:IMINA)?L?\.?\s*MISC\w*\.?\s*(?:CASES?)?", "Criminal Miscellaneous Case"),
    (r"CRIMINAL\s+REVISION(?:AL)?(?:\s+CASES?)?|CRL?\.?\s*REV\w*\.?", "Criminal Revision"),
    (r"JAIL\s+APPEALS?", "Jail Appeal"),
    (r"CRIMINAL\s+APPEALS?", "Criminal Appeal"),
    (r"CRIMINAL\s+RULE", "Criminal Rule"),
    (r"DEATH\s+REFERENCES?", "Death Reference"),
    (r"CIVIL\s+REVISION(?:AL)?(?:\s+CASES?)?|C\.\s?R\.", "Civil Revision"),
    (r"CIVIL\s+REFERENCE(?:\s+CASE)?", "Civil Reference"),
    (r"CIVIL\s+MISC\w*\.?\s*(?:CASES?)?", "Civil Miscellaneous Case"),
    (r"CIVIL\s+RULE", "Civil Rule"),
    (r"WRIT\s+PETITIONS?|W\.\s?P\.", "Writ Petition"),
    (r"FIRST\s+MISC\w*\.?\s*APPEALS?(?:\s+TENDER)?|F\.?\s?M\.?\s?A\.?", "First Miscellaneous Appeal"),
    (r"SECOND\s+MISC\w*\.?\s*APPEALS?", "Second Miscellaneous Appeal"),
    (r"FIRST\s+APPEALS?", "First Appeal"),
    (r"SECOND\s+APPEALS?", "Second Appeal"),
    (r"CUSTOMS?\s+APPEALS?", "Customs Appeal"),
    (r"(?:VAT|VALUE\s+ADDED\s+TAX)\s+APPEALS?", "VAT Appeal"),
    (r"TRADE\s*MARKS?\s+APPEALS?", "Trademark Appeal"),
    (r"INCOME\s+TAX\s+REF\w*[:.]?(?:\s+APPLICATIONS?|\s+CASES?)?|I\.?\s?T\.?\s?R(?:EF\w*)?\.?(?:\s*[:.]?\s*APPLICATIONS?)?|I\.\s?T\.\s+REF\w*[:.]?\s*APPLICATIONS?", "Income Tax Reference"),
    (r"COMPANY\s+MATTERS?|MATTER(?=\s+NO)", "Company Matter"),
    (r"ADMIRALTY\s+SUITS?", "Admiralty Suit"),
    (r"ARBITRATION\s+(?:APPLICATION|APPEAL|REVISION)S?", "Arbitration Application"),
    (r"CONTEMPT\s+PETITIONS?", "Contempt Petition"),
    (r"REVIEW\s+PETITIONS?", "Review Petition"),
    (r"SUO[\s-]*MO?U?TO?U?(?:\s+RULE)?", "Suo Motu Rule"),
    (r"DEATH\s+REF\w*\.?", "Death Reference"),
]
NOS = r"\s*(?:\((?:H|TN|FM|F\.?M\.?)\)\s*)?,?\s*(?:N[O0]S?\b\s*[.:]*)?\s*(\d[\d\s,&–\-]*(?:\s*(?:and|to)\s*\d+[\d\s,&–\-]*)*)\s*(?:\([A-Z. ]{1,8}\)\s*)?(?:ALL\s+)?(?:OF|/)\s*((?:19|20)\s?\d\s?\d)"
BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
BN_MONTHS = {m: i for i, names in enumerate(
    ["জানুয়ারি জানুয়ারী", "ফেব্রুয়ারি ফেব্রুয়ারী", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট আগষ্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"], 1) for m in names.split()}
ROLE = r"(?:Leave[- ])?(?:(?:Plaintiff|Defendant|Accused|Convict|Informant|Complainant|Pre-?emptee?o?r?|Judge?ment|Decree|Appellant|Respondent|Petitioner|Opposite|Added|Condemned|Third|Claimant|Bank|Auction)[\w()]*[\s-]*)*(?:Appellants?|Respondents?|Petitioners?|Opposite[- ]*part(?:y|ies)|Part(?:y|ies)|Applicants?|Prisoners?|Contemnors?|Defendants?|Plaintiffs?)(?:\(s\))?"
TITLE = r"(?:Mr|Mrs|Ms|Miss|Md|Dr|Barrister|None|No\s+one|Syed|Sk|Kazi|Mst)\b"
FOR = re.compile(rf"^\W*For\s+(?:the\s+)?((?:[A-Za-z().\-]+[\s-]*){{1,6}}?(?:\s*Nos?\b\.?\s*[\d,\-–&\s()a-z]*)?)\W*$", re.I)
BANGLA = re.compile(r"[\u0980-\u09ff]")
AUTHOR = re.compile(r"^\W*((?:Md\.|[A-Z])[A-Za-z.\s'’\-]{4,45}?(?:\([A-Za-z. ]+\))?)\s*[,.;]\s*[Jj]\s*\.?\W*$")  # "Jahangir Hossain, J" alone on its line
SIGNED = re.compile(r"^\W*(?:Md\.|[A-Z])[A-Za-z.\s'’\-]{4,45}?\s*[,.]?\s*\bJ\s*\.?\W*$")
PAGE = re.compile(r"\W*Page\s*[#|:]?\s*(?:No\.?\s*)?\d+(?:\s*of\s*\d+)?\W*", re.I)
# An order on the way to a judgment: records called for, a Rule issued, bail until the hearing
INTERIM = re.compile(r"records?\s+be\s+called\s+for|calls?\s+for\s+the\s+(?:lower\s+court\s+)?records?|will\s+be\s+heard|let\s+a\s+rule|rule\s+be\s+issued|usual\s+notices?|pending\s+(?:disposal|hearing)|detailed\s+judge?ment\s+(?:shall|will)\s+follow", re.I)
DECIDED = re.compile(r"\b(?:rules?|appeals?|applications?|petitions?|revisions?|references?|suit|case)\b[^.]{0,120}\b(?:is|are|be|being|stands?)\b[^.]{0,80}\b(?:discharged|absolute|dismissed|allowed|disposed|rejected|accepted|answered|quashed|abated)|খারিজ|মঞ্জুর|নিষ্পত্তি|চূড়ান্ত", re.I)
TODAY = datetime.date.today().isoformat()
WORDS, KNOWN = set(), set()


def start(known, words):
    KNOWN.update(known)
    WORDS.update(words)


def numbers_of(text):
    """'21-24, 30 and 31' → {21, 22, 23, 24, 30, 31}."""
    out = set()
    for a, b in re.findall(r"(\d+)(?:\s*(?:[-–]|to)\s*(\d+))?", text):
        a, b = int(a), int(b or a)
        out.update(range(a, b + 1) if a <= b < a + 400 else {a})
    return out


def listed_case(text):
    m = re.match(r"\s*([A-Za-z.\- ]+?)\s*(?:\([^)]*\)\s*)*(\d+)\s*/\s*(\d{4})", text)
    if not m:
        return None
    kind = next((name for p, name in KINDS if re.fullmatch(rf"(?:{p})\s*", m.group(1).strip(), re.I)), None)
    return (kind or clean(m.group(1)), m.group(2), int(m.group(3)))


def heading_cases(text):
    """Every proceeding the heading names, in order: [(kind, numbers, year)]."""
    out, taken = [], []
    for p, name in KINDS:
        for m in re.finditer(rf"(?<![A-Za-z])(?:{p}){NOS}", text, re.I):
            if any(a < m.end() and m.start() < b for a, b in taken):
                continue
            taken.append(m.span())
            numbers = re.sub(r"\s*[–-]\s*", "-", clean(m.group(1))).strip(" ,&-")
            out.append((m.start(), name, re.sub(r"\s*,\s*", ", ", numbers), int(re.sub(r"\s", "", m.group(2)))))
    return [x[1:] for x in sorted(out)]


def case_of(head, listed):
    own, found = listed_case(listed), heading_cases(head)
    if own:
        for f in found:
            if f[2] == own[2] and int(own[1]) in numbers_of(f[1]):
                return f, False
        # another number of the same kind in the heading: the court attached the wrong row, the PDF is right
        if found and found[0][0] == own[0]:
            return found[0], True
        return (own, bool(found) and found[0][2] != own[2])
    return (found[0], False) if found else (None, False)


def bench_of(lines):
    """The judges, wherever in the opening lines they are named."""
    judges = []
    for t in map(clean, lines):
        t = re.sub(r"^\W*P\s*R\s*E\s*S\s*E\s*N\s*T\b\W*", "", t, flags=re.I)
        for part in re.split(r"\s+(?:and|&)\s+(?=(?:Mr|Mrs|Ms|Madam)\b)", t, flags=re.I):
            m = re.match(rf"^\W*(?:The\s+)?(?:Hon'?ble\s+)?(?:(?:Mr|Mrs|Ms|Madam|Madame|Miss)s?\b\.?\s*)?Justice\s*[:.]?\s*([A-Z][A-Za-z.\s'\-]+?)\s*(?:[,;:].*|\bAnd\W*|\W*)$", part, re.I)
            if m and 4 < len(m.group(1)) < 60 and not re.search(r"\b(?:of|the|that|court|is|was|shall|affairs|ministry|division|secretary)\b", m.group(1), re.I):
                name = re.sub(r"\s+(?:Mr|Mrs|Ms|Dr|Barrister|Advocates?|With|Dilkusha)\b.*$|\s*\.{2,}.*$", "", clean(m.group(1))).strip(" .,;:-–")
                name = name.title() if name.isupper() else name
                if f"Justice {name}" not in judges:
                    judges.append(f"Justice {name}")
    return judges[:5]


def counsel_of(lines):
    """Names first, then the side: 'Mr. X, Advocate / … For the petitioner.'; or the side first, as the Appellate Division has it."""
    out, names = [], []
    for l in lines:
        t = clean(l["text"])
        m = FOR.match(t)
        if m and names:
            side = re.sub(r"\s*\((?:s)\)", "s", clean(m.group(1))).strip(" -.…,")
            who = clean(" ".join(names)).strip(" .:;,-…")
            if 3 < len(who) < 1500 and len(side) < 110 and not site.JUNK.search(who):
                out.append({"side": side[:1].upper() + side[1:], "names": who})
            names = []
        elif re.match(rf"^\W*(?:With\s+)?{TITLE}", t) and not re.search(r"Justice", t) and (names or re.search(r"Advocate|A\.?\s?G|Attorney|Barrister|with|and|appear|None|No one", t, re.I)):
            names.append(t)
        elif names and re.search(r"Advocate|Attorney|A\.\s?[AD]?\.?\s?G|^\W*(?:with|and)\b|Mr\.|Ms\.|appear", t, re.I) and not re.search(r"Heard|Judge?ment|Present|Versus", t, re.I):
            names.append(t)
        elif re.search(r"Heard|Judge?ment|Present|Versus|Vs", t, re.I) or re.fullmatch(rf"\W*{ROLE}\W*", t, re.I):
            names = []
    return out[:8] or [c for c in site.counsel_of(lines) if len(c["side"]) < 110]


def header_parties(lines):
    """'X … Petitioner / -Versus- / Y … Opposite party' from the heading."""
    t = [clean(l["text"]) for l in lines]
    v = next((i for i, x in enumerate(t) if re.fullmatch(r"\W*(?:V\s*E\s*R\s*S\s*U\s*S|V\s*s)\W*", x, re.I)), None)
    if v is None:
        return None
    stop = re.compile(r"^\W*(?:In\s+the\s+matter\s+of|And|Present|With|An\s+application.*|.*\b(?:Constitution|Procedure|Act|Jurisdiction)\b.*|.*\b(?:19|20)\d\d\W*|.*Justice.*)\W*$", re.I)
    label = rf"[-:.…\s]*\b{ROLE}\b[-:.…\s]*(?:\(\s*in\b[^)]*\))?[\s.]*$"
    up = []
    for x in reversed(t[max(0, v - 9) : v]):
        if stop.match(x):
            break
        up.insert(0, re.sub(label, "", x, flags=re.I))
    down = []
    for x in t[v + 1 : v + 9]:
        if stop.match(x) or re.match(rf"^\W*(?:{TITLE}.*(?:Advocate|A\.?G)|For\s+the|Heard|None)", x):
            break
        down.append(re.sub(label, "", x, flags=re.I))
        if re.search(label, x, re.I):
            break
    a, b = clean(" ".join(up)).strip(" .:;,-"), clean(" ".join(down)).strip(" .:;,-")
    return (a, b) if len(a) > 3 and len(b) > 3 and len(a) < 400 and len(b) < 400 else None


def parties_of(listed):
    t = re.sub(r"\bothers[A-Z]\w*$", "others", clean(listed.replace("…", "...")))
    t = re.sub(r"\s*\bবনাম\b\s*", " versus ", t)
    t = re.sub(r"(?:Versus|VERSUS|versus|Vs\.?|VS\.?)(?=[A-Z][a-z])", "Versus ", t)
    t = re.sub(r"(?<=[a-z.)])[-\s=]*(?:Versus|VERSUS)\b", " Versus", t)
    t = re.sub(rf"\s*[-.…,]{{2,}}\s*{ROLE}\b[-.…]*", " ", t, flags=re.I)
    t = re.sub(rf"\s+(?:Plaintiff|Defendant|Accused|Convict|Informant|Complainant)s?-(?:\w+[- ]*)*?(?:Appellant|Respondent|Petitioner|Opposite\s+part(?:y|ie))s?\b\.?", " ", t, flags=re.I)
    t = re.sub(r",?\s*\b(?:being\s+dead|on\s+his\s+death|deceased)\b.*?(?=\s*[-=(]*\s*\b(?:versus|vs)\b|$)", " and others", t, flags=re.I)
    t = re.sub(r"\s-?\s*(?:Virsus|Verses|Verus)\s*-?\s", " Versus ", t, flags=re.I)
    t = re.sub(r"\s-\s(?=The\s+State\W*$)", " Versus ", t, flags=re.I)
    t = re.sub(r"\s(?:vs|versus)(?=[A-Z])", " Versus ", t)
    t = re.sub(r"\bV(?:s|ersus)\W+V(?:s|ersus)\b", "Versus", t, flags=re.I)
    a, b = site.parties_of(t)

    def tidy(s):
        heirs = re.sub(r"^.*?\b(?:died|dead|deceased|death)\b.*?\bheirs?\b[\s:,\-]*(?:are\s+)?(?:\d+\s*(?:\(\w+\))?[\s.:]*)?", "", s, flags=re.I)
        s = heirs if re.match(r"[A-Z]\w+.{4,}", heirs) else s
        s = re.sub(r"(?<=[\w.]{3})(?:,|\s+of)\s*\(?(?:Head\s+Office|\d+[,/\-]|\d+\s*(?:st|nd|rd|th)\s+floor|Plot|House\s+No|Holding|Police\s+Station|Post\s+Office|P\.?\s?[SO]\b\.?|Factory\s+Address|Nagar\s+Bhaban|Sher-E-Bangla\s+Nagar|LEADS\s+Tower|\w+\s+Centre\s+Point|Rajashya\s+Bhaban).*$", "", s, flags=re.I)
        s = re.sub(rf"\W*\bNo\.?\s*\d+\s*-\s*{ROLE}\b.*$|\s+in\s+Writ\s+Petition\s+No.*?(?=\s+and\s+others$|$)", "", s, flags=re.I)
        s = re.sub(rf"^\W*{ROLE}\s*No?s?\W*[\d,\s\-]*(?=[A-Z])", "", s, flags=re.I)
        others = bool(re.search(r"\band (?:others|another)$", s))
        end = "" if not others else re.search(r" and (?:others|another)$", s).group(0)
        s = re.sub(rf"(?<=\w{{3}})\W*[-.\s{{(]*\b(?:Proforma\W+)?{ROLE}\b.*$|\s*\{{.*$|\s*\((?:died|O\.?\s*P|being)\b.*$|\s*\b1\s*\(\w\).*$|\s*\.{{2,}}.*$|\s{{2,}}.*$", "", s, flags=re.I)
        s = re.sub(r"\bPresent:\s*", "", s).strip(" .,;:-=({")
        return s if not end or s.endswith(end) or re.search(r"\band (?:others|another)$", s) else s + end

    return tidy(a), tidy(b)


ODD = re.compile(rf"\.\.|\d{{4}}|:|_|Advocate|\b(?:Petitioner|Appellant|Respondent|Opposite|Versus|Appeal No|Petition No)", re.I)


def bn_date(text):
    t = text.translate(BN_DIGITS)
    found = [(m.start(), f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}") for m in re.finditer(r"(\d{1,2})\s*[./\-ঃ]\s*(\d{1,2})\s*[./\-ঃ]\s*((?:19|20)\d\d)", t) if 1 <= int(m[2]) <= 12 and 1 <= int(m[1]) <= 31]
    found += [(m.start(), f"{m[3]}-{BN_MONTHS[m[2]]:02d}-{int(m[1]):02d}") for m in re.finditer(rf"(\d{{1,2}})\s*(?:ই|লা|রা|ঠা|শে|এ)?\s*({'|'.join(BN_MONTHS)})\s*,?\s*((?:19|20)\d\d)", t) if 1 <= int(m[1]) <= 31]
    found += [(m.start(), f"{m[3]}-{BN_MONTHS[m[1]]:02d}-{int(m[2]):02d}") for m in re.finditer(rf"({'|'.join(BN_MONTHS)})\s*(\d{{1,2}})\s*,\s*((?:19|20)\d\d)", t) if 1 <= int(m[2]) <= 31]
    return max(found)[1] if found else None


def valid(iso, year):
    return bool(iso) and max(year, 1972) <= int(iso[:4]) and iso <= TODAY and int(iso[8:]) <= 31


def undouble(lines):
    """Bold faked by printing the same words two to four times a hair apart: said once."""
    for l in lines:
        t = l["text"]
        for size in range(min(len(t) // 2, 90), 5, -1):
            m = re.match(rf"^(.{{{size}}})\s*\1", t)
            if m:
                l["text"] = m.group(1).strip()
                l["doubled"] = True
                break
    return lines


def author_of(t):
    """The match for "Md. Toufiq Inam, J:" — but not for a judge of the bench or counsel ("Mr. J.R. Khan Robin, DAG")."""
    return None if re.match(r"^\W*(?:Mr|Mrs|Ms|Dr|Miss|Justice|Madam)\b", t, re.I) else site.AUTHOR.match(t) or AUTHOR.match(t)


def one_name(records):
    """One spelling for each judge: the commonest of those that differ in dots, spaces and capitals alone."""
    key = lambda n: re.sub(r"[^a-z\u0980-\u09ff]", "", n.lower().replace("mohammad", "md").replace("chowdhury", "choudhury"))
    seen = collections.Counter(j[8:] for r in records for j in r["judges"] if j.startswith("Justice "))
    best = {}
    for name, _ in seen.most_common():
        best.setdefault(key(name), name)
    common = sorted((n for n, c in seen.items() if c >= 5), key=len, reverse=True)

    def own(n):  # "Mamnoon Rahman Jamuna Builders": the next column of the heading, read into the name
        n = re.sub(r"^(?:Mr|Mrs|Ms)\.?\s+|\s+(?:-?Vs|with|th|Heard\s+on|appears.*|No\s+one.*)$", "", n)
        return next((c for c in common if n.startswith(c + " ")), n)

    for r in records:
        r["judges"] = [f"Justice {own(j[8:])}" if j.startswith("Justice ") else j for j in r["judges"]]
        if r.get("author", "").endswith(", J"):
            r["author"] = f"{own(r['author'][:-3])}, J"
        r["judges"] = list(dict.fromkeys(f"Justice {best[key(j[8:])]}" if j.startswith("Justice ") else j for j in r["judges"]))
        a = r.get("author", "")
        if a.endswith(", J"):
            r["author"] = f"{best.get(key(a[:-3]), a[:-3])}, J"


def read(e):
    try:
        return parse(e)
    except Exception as err:  # one damaged PDF doesn't stop the rest
        return e, None, None, f"could not be read: {type(err).__name__}", None


def parse(e):
    doc = pymupdf.open(os.path.join(PDFS, os.path.basename(e["file"])))
    fonts = keyboards(doc, KNOWN)
    pages = [[l for l in undouble(page_lines(p, fonts)) if not PAGE.fullmatch(l["text"])] for p in doc]
    lines = [l for p in pages for l in p]
    raw = " ".join(l["text"] for l in lines)
    if len(raw) < 200 * max(1, len(pages)):
        return e, None, None, "scan: no text in the PDF", None
    bangla = len(BANGLA.findall(raw)) > 0.55 * len(re.findall(r"\w", raw))
    top = [l for p in pages[:4] for l in p][:150]
    texts = [l["text"].replace("জনা ব ", "জনাব ") for l in top]

    # where the judgment itself begins: under its heading, at the author's name, or after the last of the dates
    at = next((i for i, t in enumerate(texts) if i > 4 and site.HEADING.match(t)), None)
    by = next((i for i, t in enumerate(texts) if i > 4 and author_of(clean(t))), None)
    in_bangla = bangla or len(BANGLA.findall(" ".join(texts[:25]))) > 0.55 * len(re.findall(r"\w", " ".join(texts[:25])))  # the heading, at least
    if in_bangla:
        by = next((i for i, t in enumerate(texts) if i > 6 and re.match(r"^\W*বিচারপতি\s.{4,60}(?<!মো)[:ঃ]\W*$", t)), None)
        at = next((i for i, t in enumerate(texts) if i > 4 and re.fullmatch(r"\W*(?:রা\s*য়|আ\s*দে\s*শ|রায় ও আদেশ)\W*", t)), None)
        if at is not None and by is not None and by < at:
            by = None
    # the same name signs the last page: a beginning has most of the text after it
    size = [len(l["text"]) for l in lines]
    after = lambda i: sum(size[i:]) > 0.5 * sum(size)
    if by is not None and not after(by):
        by = None
    if at is not None and not after(at):
        at = None
    marks = [i for i, t in enumerate(texts[:75]) if re.search(r"Date\s+of\s+(?:hearing|judge?ment|order)|Judge?ment\s+(?:delivered\s+)?on|^\W*Heard\b.{0,40}\d|^\W*Heard\s+(?:on|and\s+judge?ment)\b|^\W*The\s+\d+\w*\s+(?:day\s+of\s+)?\w+,?\s*(?:19|20)\d\d\W*$|(?:শুনানি|শুনানী|রায়|আদেশ).{0,30}(?:তারিখ|তাং)|^\W*তারিখ", t, re.I)]
    choices = [x for x in (at + 1 if at is not None else None, by) if x is not None]
    if choices:
        end = min(choices)
    else:
        end = marks[-1] + 1 if marks else 0
        while end and end < len(texts) and re.match(r"^\W*(?:Present|And|(?:Mr|Mrs|Ms|Madam)s?\.?\s*Justice|Justice|বিচারপতি|এবং|উপস্থিত|\d[\d./ ]+\W*$)", texts[end], re.I):
            end += 1
        # a line of the judgment itself taken for a date: keep it all, heading included
        if end >= len(texts) or not after(end) or not re.match(r"^\W*(?:[A-Z\d]|[\u0980-\u09ff])", texts[end]) or end and not re.search(r"[\d.:;,)…\-।/]\W*$|(?:19|20)\d\d|Justice|And\W*$", texts[end - 1], re.I):
            end = 0
    head, head_text = top[:end], texts[:end] or texts[:40]
    flat = clean(" ".join(head_text))
    found, differs = case_of(flat[:900], e["case"])
    if not found:
        return e, None, None, "no case number", None
    kind, numbers, year = found
    case_no = f"{kind} {'Nos.' if re.search(r'[,&-]|and', numbers) else 'No.'} {numbers} of {year}"
    first = str(int(re.match(r"\d+", numbers).group(0)))

    count, body = end, []
    for p in pages:
        body.append(p[count:] if count < len(p) else [])
        count = max(0, count - len(p))
    paras = to_paragraphs(body, WORDS)
    author = None
    for i, p in enumerate(paras[:3]):
        m = author_of(p) or in_bangla and re.match(r"^\W*(বিচারপতি\s.{4,60}?)\s*(?<!মো)(?<!মু)(?<!ডা)[:ঃ](?=\W|$)\W*", p)
        if m:
            name = re.sub(r"^(?:(?:Mr|Ms|Mrs|Madam)\.?\s+)?Justice\s+", "", clean(m.group(1)).replace("জনা ব ", "জনাব ")).strip(" .,")
            author = name if BANGLA.search(name) else f"{name.title() if name.isupper() else name}, J"
            paras[i] = p[m.end():].strip()
            paras = [q for q in paras[: i + 1] if q and not site.HEADING.match(q)] + paras[i + 1 :]
            break
    tail = r"\W*(?:I\s+agree\.?|(?:C\.?\s?J|J)\b\.?|আমি একমত)?\W*"
    while len(paras) > 1 and (re.fullmatch(tail, paras[-1], re.I) or SIGNED.match(paras[-1]) or re.fullmatch(r"\W*(?:Next\s+)?Page\b[\s\d\W]*(?:of[\s\d]*)?", paras[-1], re.I) or len(paras[-1]) < 90 and re.search(r"words?[-\s]*\d+|B\.?\s?O\.?\b|Bench\s+Officer|^\W*(?:Mr\.|Md\.)?[\w. ]{3,30}[/,-]\s*(?:B\.?O|A\.?B\.?O)?\W*$|^\(?\W*(?:Mr\.?\s*)?Justice\b", paras[-1], re.I)):
        paras.pop()
    paras = [re.sub(r"\s*\b[A-Z]:\\[^\n]{3,160}?\.(?:docx?|rtf)\b|\s*[^.]{0,80}\.docx? Directory:.*$", "", p) for p in paras if re.search(r"\w", p)]
    if in_bangla and len(paras) > 1 and re.fullmatch(r"(?:বিচারপতি\s+)?[\u0980-\u09ff.() ]{5,45}[:ঃ]", paras[0]):
        author = re.sub(r"^(?:বিচারপতি\s+)?", "বিচারপতি ", paras.pop(0).strip(" :ঃ"))
    full = " ".join(paras)
    if not paras or len(full) < 400:
        return e, None, None, "too little text", None

    if len(full) < 1200:
        return e, None, None, "a few lines only: no reasons to read", None
    if len(full) < 3200 and INTERIM.search(full) and not DECIDED.search(re.sub(r"(?:till|until|pending)\b[^.]{0,60}", " ", full)):
        return e, None, None, "an order on the way, not a judgment", None

    searched = head_text if len(head_text) > 12 else texts[:45]
    if in_bangla:
        judges = []
        for t in texts[: max(end, 40)]:
            m = re.match(r"^\W*(?:মাননীয়\s+)?(?:বিচারপতি|বিচারক)\s*[:ঃ]?\s*((?:জনাব|মিসেস|মিস|বেগম|মোঃ|মো:|এস|কে|সৈয়দ|শেখ|[\u0980-\u09ff]).{3,50}?)\W*(?:এবং|ও)?\W*$", clean(t))
            if m and not re.search(r"[:ঃ]\W*$", t) and f"বিচারপতি {m[1]}" not in judges:
                judges.append(f"বিচারপতি {m[1]}")
        judges = judges[:4]
        # the heading alone: the judgment opens with the date of the lower court's
        dated = [i for i, t in enumerate(texts[: end or 40]) if len(t) < 70 and re.search(r"(?:রায়|আদেশ|শুনানি|শুনানী).{0,25}(?:তারিখ|তাং|[:ঃ])|^\W*তারিখ|প্রদান\s*[:ঃ]", t) and not re.search(r"কর্তৃক|বিরুদ্ধ|নিম্ন|মোকদ্দমা|মামলা", t)]
        judged = next((d for d in (bn_date(" ".join(texts[i : min(i + 3, end or 40)])) for i in reversed(dated)) if valid(d, year)), None)
        heard, signed, advocates = "", None, []
    else:
        judges = bench_of(searched)
        label = r"Dates?\s+of\s+(?:hearing\s*(?:and|&)\s*)?(?:pronouncement|delivery\s+of\s+)?\s*(?:judge?ment|order|delivery)|Judge?ment\s*(?:and\s+order\s*)?(?:is\s+|was\s+)?(?:delivered\s*|passed\s*|pronounced\s*)?(?:on\b|dated|:)|^\W*(?:Heard\s+(?:and|&)\s+)?(?:Judge?ment|Order)\b"
        judged = site.last_date(site.field([t for t in searched if not re.search(r"passed\s+by|against", t, re.I)], label))
        if not valid(judged, year):
            alone = [site.last_date(t) for t in searched if re.fullmatch(r"\W*(?:Dated?\W*)?(?:The\s+)?\d{1,2}\W?(?:st|nd|rd|th)?\W+(?:day\s+of\s+)?(?:[A-Z][a-z]+|\d{1,2})\W+(?:19|20)\d\d\W*", clean(t), re.I)]
            judged = next((d for d in reversed(alone) if valid(d, year)), None)
        heard = re.sub(r"^\W*(?:(?:and|&)?\s*judge?ment|and|on)?\W*", "", site.field(searched, r"Dates?\s+of\s+hearing|^\W*Heard\b(?:\s+on)?"), flags=re.I)
        signed = site.last_date(re.sub(r"\b(?:dated|on)\s+(?:the\s+)?\d.{0,22}?\d{4}", " ", " ".join(l["text"] for l in lines[-6:]), flags=re.I))
        advocates = counsel_of(head)
    if not judges and author:
        judges = [author] if BANGLA.search(author) else [f"Justice {author[:-3]}"]
    date = next((d for d in (judged, signed, site.last_date(heard)) if valid(d, year)), None)

    appellant, respondent = parties_of(e["parties"])
    from_heading = not respondent or not appellant or differs or bool(re.search(r"instructed\s+by", e["parties"], re.I))
    if from_heading and not in_bangla:
        own = header_parties(top[: max(end, 45)])
        if own:
            appellant, respondent = parties_of(f"{own[0]} Versus {own[1]}")
    if re.search(r"^\W*[A-Za-z. ()]+\d+\s*/\s*\d{4}\W*$", appellant):  # the list repeats the case number
        appellant = ""
    appellant, respondent = (x if len(re.findall(r"\w", x)) > 2 else "" for x in (appellant, respondent))
    desc = re.sub(r"^(?:[o•·*-]\s+)+(?=\S)", "", clean(re.sub(r"[\uf000-\uf8ff]", " ", e["desc"])))
    broken = [i for i, p in enumerate(paras) if len(site.JUNK.findall(p)) > max(2, 0.02 * len(p))]
    junk = bool(broken) and sum(len(paras[i]) for i in broken) > 0.25 * len(full)
    if junk:
        return e, None, None, "Bangla typed in a font that can't be read", None
    kept = len(full) / max(1, sum(size))
    order = re.compile(r"\s*(?:Rule\s+)?(?:Absolute|Discharged|Dismissed|Allowed|Disposed|Rejected|Accepted)\b", re.I)
    record = {
        "slug": f"{re.sub(r'[^a-z]+', '-', kind.lower()).strip('-')}-{first}-{year}-hcd",
        "title": f"{appellant} {'বনাম' if BANGLA.search(appellant) and BANGLA.search(respondent) else 'v.'} {respondent}" if appellant and respondent else appellant or respondent or case_no,
        "citation": site.cite(case_no, kind, first, year), "caseNo": case_no, "origin": "", "court": "HCD", "date": date, "dateKnown": bool(date),
        **({"hearing": clean(heard)[:80].strip(" ,&")} if judged and re.search(r"\d{4}", heard) else {}),
        "judges": judges, **({"author": author} if author else {"author": f"{judges[0][8:]}, J"} if len(judges) == 1 and not in_bangla else {"author": judges[0]} if len(judges) == 1 else {}),
        "type": case_type(case_no, ""), "keywords": [], "parties": {"appellant": appellant, "respondent": respondent},
        "petition": bool(re.search("Petition|Revision|Case|Rule", kind)), "advocates": advocates, "laws": extract_laws(full), "citationsReferred": extract_citations(full, case_no),
        "excerpt": site.clip(desc) if len(desc) > 60 and not site.JUNK.search(desc) and not order.match(desc) else site.clip(next((p for p in paras if len(p) > 120), paras[0]), 420),
        "paragraphs": len(paras), "related": [], "language": "bn" if bangla else "en",
        "source": {"volume": "supremecourt.gov.bd", "page": 1, "url": e["url"].replace(" ", "%20")},
    }
    notes = [n for n, bad in {
        "sensitive": site.SENSITIVE.search(full + desc) or re.search(r"নারী\s*ও\s*শিশু\s*নির্যাতন|যৌন", full), "brokenBangla": broken, "bangla": bangla, "convertedBangla": bool(fonts),
        "hearingDateOnly": date and date not in (judged, signed), "datesDiffer": valid(judged, year) and valid(signed, year) and judged != signed, "noDate": not date, "noBench": not judges,
        "noAuthor": "author" not in record, "partiesUnsure": not (appellant and respondent) or ODD.search(f"{appellant} {respondent}") or min(len(appellant), len(respondent)) < 4 or max(len(appellant), len(respondent)) > 130, "caseNoDiffers": differs, "noHeading": not choices, "muchCut": kept < 0.6,
    }.items() if bad]
    return e, record, paras, notes, {(kind, n, year) for n in numbers_of(numbers)}


def main():
    entries = [e for e in json.load(open(LIST)) if e.get("ok", True)]
    words = collections.Counter()
    for f in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../data/catalogue/cases/judgments/*.json")):
        words.update(w.lower() for w in re.findall(r"(?<![\w-])[A-Za-z]{4,}(?![\w-])", open(f).read()))
    known = site.bangla_words()
    scob = {}
    for r in json.load(open(f"{OUT}/scob-index.json")):
        if r["court"] == "HCD":
            for kind, numbers, year in heading_cases(r["caseNo"]):
                for n in numbers_of(numbers):
                    scob[(kind, n, year)] = r["slug"]
    records, texts, bodies, left_out, look, keys = {}, {}, {}, [], [], {}
    with Pool(initializer=start, initargs=(known, {w for w, n in words.items() if n > 1})) as pool:
        for e, r, paras, notes, own in pool.imap(read, entries, chunksize=4):
            skip = lambda why, **more: left_out.append({"url": e["url"], "case": e["case"], "parties": e["parties"], "why": why, **more})
            if r is None:
                skip(notes)
                continue
            already = next((scob[k] for k in own if k in scob), None)
            if already:
                skip("already in the catalogue from the bulletin", slug=already)
                continue
            full = set(" ".join(paras).split())
            # heard together, uploaded once per case: the same text again adds nothing
            twin = next((s for s in {keys[k] for k in own if k in keys} if len(full & texts[s]) / max(1, min(len(full), len(texts[s]))) > 0.85), None)
            if twin:
                skip("same judgment uploaded twice", slug=twin)
                continue
            slug, n = r["slug"], 2
            if slug in records and r["date"]:
                slug = f"{r['slug']}-{r['date']}"
            while slug in records:
                slug, n = f"{r['slug']}-{n}", n + 1
            r["slug"] = slug
            records[slug], texts[slug] = r, full
            for k in own:
                keys.setdefault(k, slug)
            bodies[slug] = paras
            if notes:
                look.append({"slug": slug, "title": r["title"], "notes": notes})
    one_name(records.values())
    # one text filed under several case numbers of the same day: the first stands for all
    days = collections.defaultdict(list)
    for slug, x in list(records.items()):
        same = next((s for s in days[x["date"]] if x["date"] and len(texts[slug] & texts[s]) > 0.985 * max(len(texts[slug]), len(texts[s]))), None)
        if same:
            left_out.append({"url": x["source"]["url"], "case": x["caseNo"], "parties": x["title"], "why": "same judgment under another case number", "slug": same})
            del records[slug], bodies[slug]
        else:
            days[x["date"]].append(slug)
    # thousands of pages (the BDR mutiny's three volumes) don't fit one web page; the other volumes go with them
    huge = {re.sub(r"-hcd.*$", "", slug) for slug, paras in bodies.items() if sum(map(len, paras)) > 3_000_000}
    for slug in [s for s in records if re.sub(r"-hcd.*$", "", s) in huge]:
        left_out.append({"url": records[slug]["source"]["url"], "case": records[slug]["caseNo"], "parties": records[slug]["title"], "why": "too long for one page"})
        del records[slug], bodies[slug]
    look = [x for x in look if x["slug"] in records]
    with open(f"{OUT}/sc-hcd-texts.json.gz", "wb") as f:  # no clock in the file: the same input gives the same bytes
        f.write(gzip.compress(json.dumps(bodies, ensure_ascii=False, separators=(",", ":")).replace("\\u0000", "").encode(), 9, mtime=0))
    json.dump(list(records.values()), open(f"{OUT}/sc-hcd-index.json", "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump({"leftOut": left_out, "look": look}, open(f"{OUT}/sc-hcd-report.json", "w"), ensure_ascii=False, indent=1)
    R = list(records.values())
    print(f"{len(entries)} PDFs → {len(R)} judgments; left out", dict(collections.Counter(x["why"] for x in left_out)))
    print({k: sum(bool(r.get(k)) for r in R) for k in ("date", "judges", "author", "advocates", "laws", "citationsReferred")}, "Bangla", sum(r["language"] == "bn" for r in R))
    print("to look at", dict(collections.Counter(n for x in look for n in x["notes"])))


if __name__ == "__main__":
    main()
