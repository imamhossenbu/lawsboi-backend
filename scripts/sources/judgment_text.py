"""Reading a judgment's particulars out of its text: dates, case numbers, the kind of case, the provisions and
reports it cites. Shared by parse_scob.py (the bulletin) and parse_sc_site.py (the court's own judgment PDFs)."""
import re, collections

MONTHS = {m: i for i, m in enumerate(
    ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
     "november", "december"], 1)}


def clean(s):
    s = s.replace(" ", " ").replace("…", "...").replace("’", "'").replace("‘", "'")
    s = s.replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", s).strip()


def to_iso(text):
    """'The 6th day of December, 2023' / '06.12.2023' / '6 December 2023' → '2023-12-06'."""
    if not text:
        return None
    m = re.search(r"(\d{1,2})(?:st|nd|rd|th)?\s*(?:day\s+of\s+)?([A-Za-z]+),?\s*(\d{4})", text)
    if m and m.group(2).lower() in MONTHS:
        return f"{m.group(3)}-{MONTHS[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"
    m = re.search(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})", text)
    if m and 1 <= int(m.group(2)) <= 12:
        return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    return None


def title_case_no(s):
    s = clean(s).rstrip(".")
    s = re.sub(r"\bNO\b\.?\s*", "No. ", s, flags=re.I)
    s = re.sub(r"\bNOS\b\.?\s*", "Nos. ", s, flags=re.I)
    words = []
    for w in s.split(" "):
        if w.upper() in {"OF", "AND", "WITH", "IN", "FOR", "TO"}:
            words.append(w.lower())
        elif w in {"No.", "Nos."} or any(ch.isdigit() for ch in w) or re.fullmatch(r"(?:[A-Z]\.){1,3}[A-Z]?\.?:?", w):
            words.append(w)
        else:
            words.append(w.capitalize())
    out = " ".join(words)
    return out[0].upper() + out[1:] if out else out


def case_type(case_no, origin):
    s = f"{case_no} {origin}".lower()
    head = case_no.lower()
    if re.search(r"criminal|jail|death reference|crl", head):
        return "criminal"
    if re.search(r"company|matter", head):
        return "company"
    if re.search(r"income tax|vat|customs|tax|i\.?\s?t\.?\s?ref", s):
        return "tax"
    if re.search(r"labour", s):
        return "labour"
    if re.search(r"family", s):
        return "family"
    if re.search(r"writ", s):
        return "writ"
    if re.search(r"civil|first appeal|second appeal|revision|appeal|suit|review", head):
        return "civil"
    return "others"


# --- laws the judgment relies on -----------------------------------------------------------------------
LAWS = [  # (catalogue slug, pattern matching the Act's name)
    ("cpc-1908", r"Code of Civil Procedure|C\.?\s?P\.?\s?C\.?\b"),
    ("crpc-1898", r"Code of Criminal Procedure|Cr\.?\s?P\.?\s?C\.?\b"),
    ("penal-code-1860", r"Penal Code"),
    ("evidence-act-1872", r"Evidence Act"),
    ("contract-act-1872", r"Contract Act"),
    ("specific-relief-act-1877", r"Specific Relief Act"),
    ("transfer-of-property-act-1882", r"Transfer of Property Act"),
    ("limitation-act-1908", r"Limitation Act"),
    ("registration-act-1908", r"Registration Act"),
    ("labour-act-2006", r"Labour Act"),
    ("digital-security-act-2018", r"Digital Security Act"),
    ("muslim-family-laws-ordinance-1961", r"Muslim Family Laws Ordinance"),
    ("family-courts-ordinance-1985", r"Family Courts Ordinance"),
    ("bangladesh-bank-order-1972", r"Bangladesh Bank Order"),
]
ROMAN = {"I": 1, "V": 5, "X": 10, "L": 50}


def roman_to_int(r):
    total = 0
    for i, ch in enumerate(r):
        v = ROMAN[ch]
        total += -v if i + 1 < len(r) and v < ROMAN[r[i + 1]] else v
    return total


def extract_laws(text):
    found = collections.Counter()
    for slug, name in LAWS:
        for m in re.finditer(rf"[Ss]ections?\s+(\d+[A-Z]?)(?:\s*\(\d+\))?(?:\s*\([a-z]\))?\s+of\s+the\s+(?:{name})", text):
            found[(slug, "section", m.group(1), 0)] += 1
        if slug == "cpc-1908":
            for m in re.finditer(r"Order\s+([IVXL]+)\s*,?\s*[Rr]ules?\s+(\d+)[^.]{0,40}?(?:Code of Civil Procedure|CPC|C\.P\.C)", text):
                found[(slug, "order", str(roman_to_int(m.group(1))), int(m.group(2)))] += 1
    for m in re.finditer(r"[Aa]rticles?\s+(\d+[A-Z]?)(?:\s*\(\d+\))?\s+of\s+the\s+Constitution", text):
        found[("constitution-1972", "article", m.group(1), 0)] += 1
    refs = []
    for (slug, kind, n, rule), _ in found.most_common(8):
        ref = {"law": slug, "kind": kind, "n": n}
        if rule:
            ref["rule"] = rule
        refs.append(ref)
    return refs


CITATION = re.compile(
    r"\b(?:\(\d{4}\)\s*)?\d{1,3}\s*(?:DLR|BLD|BLC|MLR|ADC|ALR|BLT|LNJ|CLR|BCR|SCOB)\s*(?:\[\d{4}\]\s*)?"
    r"(?:\((?:AD|HCD|HC|SC)\)\s*)?(?:\(\d{4}\)\s*)?(?:AD|HCD)?\s*\d{1,4}\b"
)


def extract_citations(text, own):
    out, seen = [], set()
    for m in CITATION.finditer(text):
        c = clean(m.group(0))
        key = re.sub(r"\W", "", c)
        if key in seen or key == re.sub(r"\W", "", own):
            continue
        seen.add(key)
        out.append(c)
    return out[:20]
