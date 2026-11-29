# Fetches the official full text of each instrument in instruments-2026-11.json, cleans it to plain text (blank line
# between paragraphs, headings on their own line) and writes bodies.json + fulltext-report-2026-11.json.
# Politely: one request at a time, a pause between sites, everything cached in cache/.
import json, re, sys, time, warnings, logging
warnings.filterwarnings("ignore"); logging.disable(logging.WARNING)
import requests
from bs4 import BeautifulSoup
import ext

DATA = __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "../../data/international/")
D = "https://documents.un.org/api/symbol/access?l=en&t=pdf&s="
T = "https://treaties.un.org/doc/db/Terrorism/"
L = "https://legal.un.org/ilc/texts/instruments/english/conventions/"
U = lambda v, r, k="I": f"https://treaties.un.org/doc/Publication/UNTS/Volume%20{v}/volume-{v}-{k}-{r}-English.pdf"
W = "https://www.wipo.int/wipolex/en/text/"
WTO = "https://www.wto.org/english/docs_e/legal_e/"
OOSA = "https://www.unoosa.org/oosa/en/ourwork/spacelaw/treaties/"

# number → (kind, url-or-path, options). Kinds: icrc (ICRC IHL database), pdf, html. Options: annex (start at the
# annex heading of a UN resolution: True or the heading's text), start/end (regexes), unts (a United Nations Treaty
# Series volume: drop the French text, footnotes and running heads).
spec = {
    1: ("pdf", D + "A/RES/63/117", {"annex": True}),
    3: ("pdf", D + "A/RES/57/199", {"annex": True}),
    4: ("pdf", D + "A/RES/54/4", {"annex": True}),
    5: ("pdf", D + "A/RES/61/106", {"annex": "Annex II"}),
    6: ("pdf", D + "A/RES/54/263", {"annex": "Annex II"}),
    7: ("icrc", "crc-opac-2000", {}),
    8: ("pdf", D + "A/RES/66/138", {"annex": True}),
    10: ("icrc", "cped-2006", {}),
    11: ("icrc", "hague-conv-ii-1899", {}),
    12: ("icrc", "hague-conv-iv-1907", {}),
    13: ("icrc", "hague-conv-v-1907", {}),
    14: ("icrc", "hague-conv-xiii-1907", {}),
    15: ("icrc", "apiii-2005", {}),
    16: ("icrc", "ccw-1980", {}),
    17: ("icrc", "ccw-protocol-i-1980", {}),
    18: ("icrc", "ccw-amended-protocol-ii-1996", {}),
    19: ("icrc", "ccw-protocol-iii-1980", {}),
    20: ("icrc", "ccw-protocol-iv", {}),
    21: ("icrc", "ccw-protocol-v", {}),
    22: ("icrc", "att-2013", {}),
    23: ("icrc", "enmod-1976", {}),
    24: ("icrc", "genocide-conv-1948", {}),
    25: ("pdf", D + "A/RES/55/25", {"annex": "Annex I", "end": r"^\s*Annex II\s*$"}),
    26: ("pdf", D + "A/RES/55/25", {"annex": "Annex II", "end": r"^\s*Annex III\s*$"}),
    27: ("pdf", D + "A/RES/55/25", {"annex": "Annex III"}),
    28: ("pdf", D + "A/RES/55/255", {"annex": True}),
    29: ("pdf", D + "A/RES/58/4", {"annex": True}),
    30: ("pdf", T + "english-18-9.pdf", {}),
    31: ("pdf", T + "english-18-11.pdf", {}),
    32: ("pdf", T + "english-18-15.pdf", {}),
    33: ("pdf", "https://www.unodc.org/pdf/convention_1988_en.pdf", {"start": r"UNITED NATIONS CONVENTION AGAINST ILLICIT TRAFFIC|The Parties to this Convention"}),
    34: ("pdf", U(1465, 24841), {"unts": True}),
    35: ("pdf", "https://unfccc.int/resource/docs/convkp/conveng.pdf", {}),
    36: ("pdf", "https://unfccc.int/resource/docs/convkp/kpeng.pdf", {}),
    37: ("pdf", D + "FCCC/CP/2015/10/Add.1", {"start": r"^\s*Paris Agreement\s*$", "last": True}),
    38: ("pdf", "https://www.cbd.int/doc/legal/cbd-en.pdf", {}),
    39: ("pdf", "https://www.cbd.int/doc/legal/cartagena-protocol-en.pdf", {}),
    40: ("pdf", "https://www.cbd.int/abs/doc/protocol/nagoya-protocol-en.pdf", {}),
    41: ("pdf", U(993, 14537), {"unts": True}),
    42: ("pdf", U(996, 14583), {"unts": True}),
    44: ("ozone", "https://ozone.unep.org/treaties/vienna-convention/vienna-convention-protection-ozone-layer", {"prefix": "/treaties/vienna-convention/articles/"}),
    45: ("ozone", "https://ozone.unep.org/treaties/montreal-protocol/montreal-protocol-substances-deplete-ozone-layer", {"prefix": "/treaties/montreal-protocol/articles/"}),
    46: ("pdf", "https://www.basel.int/Portals/4/Basel%20Convention/docs/text/BaselConventionText-e.pdf", {}),
    47: ("pdf", "https://www.pic.int/Portals/5/download.aspx?e=UNEP-FAO-RC-CONVTEXT-2025.English.pdf", {}),
    48: ("pdf", "https://www.pops.int/Portals/0/download.aspx?e=UNEP-POPS-COP-CONVTEXT-2025.English.pdf", {}),
    49: ("pdf", "https://minamataconvention.org/en/download/file/8db7f19b-597a-45cc-af46-08a9c2961be5%3Ffilename%3DMinamata-Convention-booklet-Oct2024-EN.pdf", {}),
    50: ("pdf", L + "8_1_1958_territorial_sea.pdf", {}),
    51: ("pdf", L + "8_1_1958_high_seas.pdf", {}),
    52: ("pdf", L + "8_1_1958_fishing.pdf", {}),
    53: ("pdf", L + "8_1_1958_continental_shelf.pdf", {}),
    54: ("html", "https://www.un.org/depts/los/convention_agreements/texts/agreement_part_xi/agreement_part_xi.htm", {}),
    55: ("html", "https://www.un.org/depts/los/convention_agreements/texts/fish_stocks_agreement/CONF164_37.htm", {}),
    56: ("pdf", U(1340, 22484), {"unts": True}),
    57: ("pdf", U(1184, 18961), {"unts": True}),
    58: ("pdf", U(1050, 15824), {"unts": True}),
    60: ("pdf", L + "9_1_1961.pdf", {}),
    61: ("pdf", L + "9_2_1963.pdf", {}),
    62: ("pdf", L + "9_3_1969.pdf", {}),
    63: ("pdf", L + "5_1_1975.pdf", {}),
    64: ("pdf", L + "9_4_1973.pdf", {}),
    65: ("pdf", WTO + "04-wto.pdf", {}),
    66: ("pdf", WTO + "06-gatt.pdf", {}),
    67: ("pdf", WTO + "26-gats.pdf", {}),
    68: ("pdf", WTO + "27-trips.pdf", {}),
    69: ("pdf", WTO + "15-sps.pdf", {}),
    70: ("pdf", WTO + "17-tbt.pdf", {}),
    71: ("pdf", "https://icsid.worldbank.org/sites/default/files/documents/ICSID_Convention.pdf", {"start": r"CONVENTION ON THE SETTLEMENT OF INVESTMENT DISPUTES", "end": r"ADMINISTRATIVE AND FINANCIAL REGULATIONS"}),
    72: ("pdf", "https://uncitral.un.org/sites/uncitral.un.org/files/media-documents/uncitral/en/new-york-convention-e.pdf", {}),
    73: ("pdf", "https://uncitral.un.org/sites/default/files/media-documents/uncitral/en/19-09955_e_ebook.pdf", {}),
    74: ("pdf", "https://uncitral.un.org/sites/default/files/media-documents/uncitral/en/19-09951_e_ebook.pdf", {}),
    75: ("pdf", U(189, 2545), {"unts": True, "start": r"CONVENTION RELATING TO THE STATUS OF REFUGEES", "nth": 2}),
    76: ("pdf", U(606, 8791), {"unts": True}),
    77: ("pdf", U(360, 5158), {"unts": True}),
    78: ("pdf", U(989, 14458), {"unts": True}),
    81: ("pdf", D + "A/RES/73/195", {"annex": True}),
    82: ("pdf", D + "A/73/12(PARTII)", {"start": r"Global compact on refugees"}),
    83: ("html", OOSA + "outerspacetreaty.html", {}),
    84: ("html", OOSA + "rescueagreement.html", {}),
    85: ("html", OOSA + "liability-convention.html", {}),
    86: ("html", OOSA + "registration-convention.html", {}),
    87: ("html", OOSA + "moon-agreement.html", {}),
    90: ("pdf", T + "Conv2-english.pdf", {}),
    91: ("pdf", T + "Conv3-english.pdf", {}),
    92: ("pdf", T + "Conv7-english.pdf", {}),
    94: ("html", W + "288514", {"wipo": True}),
    95: ("html", W + "283698", {"wipo": True}),
    96: ("html", W + "283530", {"wipo": True}),
    97: ("html", W + "288637", {"wipo": True}),
    99: ("html", W + "295157", {"wipo": True}),
    100: ("html", W + "295477", {"wipo": True}),
    101: ("html", W + "295837", {"wipo": True}),
    102: ("html", W + "301016", {"wipo": True}),
    104: ("pdf", U(39, 612), {"unts": True}),
    105: ("pdf", U(68, 881), {"unts": True}),
    106: ("pdf", U(96, 1341), {"unts": True}),
    107: ("pdf", U(165, 2181), {"unts": True}),
    108: ("pdf", U(320, 4648), {"unts": True}),
    109: ("pdf", U(362, 5181), {"unts": True}),
    110: ("pdf", U(1015, 14862), {"unts": True}),
    114: ("pdf", U(1, 4), {"unts": True}),
    116: ("pdf", D + "A/RES/49/59", {"annex": True}),
    118: ("pdf", U(212, 2861), {"unts": True}),
    119: ("pdf", U(266, 3822), {"unts": True}),
    120: ("pdf", U(660, 9464), {"unts": True}),
    122: ("pdf", U(1037, 15511), {"unts": True}),
    123: ("pdf", U(823, 11806), {"unts": True}),
}
# Extra entries found later are merged in from spec_extra.json ({"n": [kind, url, opts]})
try:
    for k, v in json.load(open("spec_extra.json")).items(): spec[int(k)] = tuple(v)
except FileNotFoundError:
    pass

# Why there is no source, for the ones with none that could be fetched (filled in for the report)
blocked = json.load(open("blocked.json")) if __import__("os").path.exists("blocked.json") else {}

HEAD = re.compile(r"^(article|art\.|part|chapter|section|annex|appendix|schedule|protocol|preamble|title|rule|regulation)\b", re.I)

def unclutter(text):
    """Running heads, page numbers, document job numbers and footnotes of UN documents and secretariat booklets."""
    text = text.replace("\u0391", "\u201c").replace("\u2245", "\u201d").replace("\u220b", "\u2019")
    # Common OCR misreadings of the word "Article" in old UN documents ("A rticfe 1")
    text = re.sub(r"\bA\s?rtic[lf1]e\b", "Article", text)
        # Footnote anchors as some UN documents export them: "Rights 1F\n\n2 proclaims", "Rights 1F proclaims"
    text = re.sub(r"[ \t]\d{1,2}F[ \t]*\n\s*\n\s*\d{1,2}[ \t]+", " ", text)
    text = re.sub(r"(\w)[ \t]\d{1,2}F\d{0,2}\b", r"\1", text)
    keep = []
    for line in text.split("\n"):
        l = line.strip()
        if re.fullmatch(r"(A|E|S|FCCC|CTOC|UNEP)/[\w./()\-]+( \(Part \w+\))?|Page \d+|-?\s*\d{1,4}\s*-?|/\.\.\.|\d{2}[- ]\d{5}( \(E\))?.*|\*\d{7}\*|[ivxl]{1,5}", l, re.I): continue
        if re.match(r"^\d{1,3}\s+(United Nations|Resolution|Official Records|See |Ibid|A/|E/|General Assembly|Treaty Series|Report of|Adopted|In force)", l): continue
        if re.fullmatch(r"ICSID CONVENTION(, REGULATIONS AND RULES\s+\d+)?", l): continue
        # Footnote separators and the notes under them, and stray reference marks ("1F")
        if re.match(r"^_{3,}", l) or re.fullmatch(r"\d{1,2}F?", l) or re.match(r"^(chap|sect|para|vol)\.\s", l): continue
        keep.append(line)
    return "\n".join(keep)

def norm(text):
    """Join wrapped lines into paragraphs; keep headings ("Article 5", "PART II") on their own line."""
    text = unclutter(text)
    text = text.replace("­", "").replace("\x0c", "\n\n").replace("\r", "")
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    out = []
    for para in re.split(r"\n\s*\n", text):
        lines = [l.strip() for l in para.split("\n") if l.strip()]
        if not lines: continue
        buf = []
        for l in lines:
            if HEAD.match(l) and len(l) < 90 and buf:
                out.append(" ".join(buf)); buf = []
            buf.append(l)
            if HEAD.match(l) and len(l) < 90 and len(buf) == 1:
                out.append(l); buf = []
        if buf: out.append(" ".join(buf))
    return "\n\n".join(rejoin([p.strip() for p in out if p.strip()]))

def rejoin(paras):
    """A line break inside a sentence: the paragraph stops without closing punctuation and the next goes on in lower
    case; a lone "(a)" or "2." label goes with the text after it."""
    out = []
    for p in paras:
        if out and not HEAD.match(out[-1]) and (re.fullmatch(r"\(?[a-z0-9ivx]{1,4}[.)]", out[-1]) or
                (not re.search(r"[.:;!?)\]”\"]$", out[-1]) and re.match(r"^[a-z(“\"]", p) and not HEAD.match(p))):
            out[-1] = out[-1] + " " + p
        else:
            out.append(p)
    return out

FR = set("le la les des du de et à au aux est une un sur par qui dans que pour ne pas présente partie parties état états toute tout ou sont être cette ces leur leurs il elle el los las del y con para presente estado estados articulo artículo convenio der die das und zu den von mit sich auf für fur ist im dem nicht ein eine als auch werden aus hat daß dab dass sie nach bei zum zur oder durch vertragsparteien artikel".split())
EN = set("the of and to shall any or which be by with in this that for not is are such its their party parties state states each all may as".split())

def english_only(text):
    """UNTS volumes print the authentic texts side by side: keep the English paragraphs and drop the rest, the
    running heads, the footnotes about ratifications and the dotted lists of States. A bare heading ("Article 5")
    reads the same in English and French, so it goes with the language of the paragraph after it."""
    paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    tagged = []
    for p in paras:
        flat = " ".join(p.split())
        if re.search(r"Treaty\s+Series|Recueil\s+des\s+Trait|^Vol\.\s*\d+|^No\.?\s*\d+\s*$|^N[o°]\s*\d+\s*$|Nations\s+Unies", flat): continue
        if re.fullmatch(r"[\d\s,.\-–—*]+", flat): continue
        if "...." in flat or ". . ." in flat: continue
        if re.match(r"^\d{1,2}\s+(Came into force|United Nations, Official Records|See|Entr[ée]|Ibid|Registered|Vol\.)", flat): continue
        words = re.findall(r"[a-zàâçéèêëîïôûùüÿœ]+", flat.lower())
        fr = sum(w in FR for w in words); en = sum(w in EN for w in words)
        if len(words) <= 4 and fr == en: tagged.append([p, None]); continue
        foreign = (words and fr > en) or (re.search(r"[éèàçêû]", flat) and fr >= en)
        tagged.append([p, not foreign])
    nxt = True
    for t in reversed(tagged):
        if t[1] is None: t[1] = nxt
        else: nxt = t[1]
    return "\n\n".join(p for p, keep in tagged if keep)

MONTHS = r"(January|February|March|April|May|June|July|August|September|October|November|December)"

def unts_tidy(text, o):
    """After english_only: start after the volume's cover summary, stop at the treaty's last words (or before the
    States' declarations when the treaty has annexes), drop stray footnote fragments, rejoin page-broken sentences."""
    paras = [p for p in text.split("\n\n") if p.strip()]
    start = 0
    for i, p in enumerate(paras[:40]):
        if re.search(r"Registered ex officio|Registered by|Authentic texts?:|Official texts?:", p): start = i + 1
    paras = paras[start:]
    def junk(flat):
        words = flat.split()
        if re.search(r"Date of deposit|instrument of ratification or accession \(a\)|^\*+\s|^p\.\s*\d+|See p\.\s*\d+ of this volume|^Vol[.,]\s*\d|^MULTILATERAL$", flat): return True
        if len(words) < 9 and re.search(MONTHS, flat) and not re.search(r"(?i)\b(done|signed|adopted|opened|day of)\b", flat): return True
        if re.fullmatch(r"(\d{4}\s*a?\s*)+", flat): return True
        if len(words) < 6 and re.search(r"\b(Republic|Union|Kingdom|Socialist)\b", flat) and not HEAD.match(flat): return True
        return False
    clean = []
    for p in paras:
        flat = " ".join(p.split())
        if re.match(r"^(DECLARATIONS?|RESERVATIONS?|OBJECTIONS?)\b.*\b(MADE|UPON|RECOGNIZING)\b", flat): break
        if re.match(r"^(Article premier|ARTICLE PREMIER)\b", flat): continue
        if re.match(r"^(In the name of|For the Government of|Pour le Gouvernement)\b", flat):
            if o.get("annexes"): continue
            break
        if junk(flat): continue
        clean.append(flat if not HEAD.match(flat) else p.strip())
    out = []
    i = 0
    while i < len(clean):
        p = clean[i]
        unfinished = not HEAD.match(p) and (p.endswith("-") or not re.search(r"[.:;)\]”\"]$", p))
        if unfinished:
            # A page break: the sentence goes on in the next paragraph that starts in lower case, past short scraps
            for j in range(i + 1, min(i + 8, len(clean))):
                if re.match(r"^[a-z(]", clean[j]):
                    between = clean[i + 1:j]
                    if all(len(x.split()) < 16 and not re.match(r"^(Article|ARTICLE)\b", x) for x in between):
                        clean[j] = (p[:-1] if p.endswith("-") else p + " ") + clean[j]
                        p = None
                        i = j
                    break
            if p is None: continue
        if not o.get("annexes"):
            if re.match(r"^\[For the signatures?", p): break
            # After "IN WITNESS WHEREOF" only the place and date ("DONE at …") belong to the text
            if out and re.match(r"^IN (WITNESS|FAITH) WHEREOF", out[-1], re.I) and not re.match(r"^(DONE|Done)\b", p): break
            if o.get("volume") and len(out) > 20 and re.match(r"^(No\.\s*\d{3,6}\b|MULTILATERAL$)", p): break
        out.append(p)
        if not o.get("annexes") and re.match(r"^(DONE|Done) (at|in)\b", p) and any(re.match(r"^IN (WITNESS|FAITH) WHEREOF", x, re.I) for x in out[-4:]): break
        i += 1
    # Another language's copy follows the English when the article numbers start again from the top: stop there
    top, seen = 0, 0
    for k, p in enumerate(out):
        # Only a heading on its own ("Article 2", "Article 2. Definitions"), not a sentence that begins "Article 2 of…"
        m = re.match(r"^(?:Article|ARTICLE)\s+(\d{1,3})\b\.?\s*([A-Z][^.]{0,60})?$", p) if len(p) < 80 else None
        if not m: continue
        v = int(m.group(1))
        # A real second copy starts again at 1 (or 2, its "Article premier" being dropped) after a run of articles
        if seen >= 4 and top >= 4 and v <= 2:
            out = out[:k]
            break
        top, seen = max(top, v), seen + 1
    # Words broken at the end of a printed line ("irreplace- able")
    return re.sub(r"([a-z])- ([a-z])", r"\1\2", "\n\n".join(out))

def slice_text(t, o):
    if o.get("annex"):
        heading = o["annex"] if isinstance(o["annex"], str) else r"Annex(?: I)?"
        m = re.search(rf"^\s*{heading}\s*$", t, re.M | re.I)
        if m: t = t[m.end():]
        else: raise Exception("annex heading not found")
    if o.get("start"):
        # A title in a UNTS volume can carry footnote marks between its words ("PROTOCOL' TO THE")
        pattern = r"[\W\d]{0,4}\s+".join(o["start"].split(" ")) if o.get("cs") else o["start"]
        ms = list(re.finditer(pattern, t, re.M if o.get("cs") else re.M | re.I))
        if not ms: raise Exception("start not found")
        m = ms[-1] if o.get("last") else ms[min(o.get("nth", 1), len(ms)) - 1]
        t = t[m.start():]
    if o.get("en"):
        # Past the other languages' texts, to the English one (its title in capitals)
        m = re.search(r"[\W\d]{0,4}\s+".join(o["en"].split(" ")), t)
        if not m: raise Exception("the English text was not found in the volume")
        t = t[m.start():]
    if o.get("end"):
        m = re.search(o["end"], t, re.M | re.I)
        if m: t = t[:m.start()]
    return t

def icrc(path):
    tid = next(i for i, p, _ in json.load(open("icrc_treaties.json")) if p == f"/ihl-treaties/{path}")
    r = requests.get(f"https://ihl-databases.icrc.org/en/jsonapi/node/treaty/{tid}?include=field_treaty_content", headers=ext.UA, timeout=90).json()
    order = [x["id"] for x in r["data"]["relationships"]["field_treaty_content"]["data"]]
    inc = {x["id"]: x["attributes"] for x in r.get("included", [])}
    parts = []
    for i in order:
        a = inc.get(i)
        if not a or a.get("field_treaty_content_unid") == "introduction": continue
        title = (a.get("field_treaty_content_title") or "").strip()
        html = a.get("field_treaty_content_content") or ""
        body = BeautifulSoup(html, "html.parser")
        for x in body.find_all("a"):
            if x.get_text(strip=True) in ("[ Link ]", "[Link]"): x.decompose()
        text = "\n\n".join(p.get_text(" ", strip=True) for p in body.find_all(["p", "li", "h3", "h4"]) if p.get_text(strip=True)) or body.get_text("\n", strip=True)
        if title and title.lower() not in ("title", "title of the protocol", "title of the convention"): parts.append(title)
        if text: parts.append(text)
    return "\n\n".join(parts)

def ozone(index, prefix):
    """The Ozone Secretariat shows a treaty one article per page: walk them in the order the index lists them."""
    b, _ = ext.get(index)
    links = list(dict.fromkeys(re.findall(rf'href="({re.escape(prefix)}[^"#?]+)"', b.decode("utf-8", "ignore"))))
    parts = []
    for href in links:
        time.sleep(0.8)
        page, _ = ext.get("https://ozone.unep.org" + href)
        s = BeautifulSoup(page, "html.parser")
        h = s.find("h1")
        body = s.select_one(".field--name-body") or s.select_one("article")
        if not body: continue
        for nav in body.select("nav, .book-navigation, ul.pager"): nav.decompose()
        text = "\n\n".join(x.get_text(" ", strip=True) for x in body.find_all(["p", "li", "h2", "h3", "h4", "td"]) if x.get_text(strip=True) and not x.find(["p", "li", "td"]))
        if h: parts.append(h.get_text(" ", strip=True))
        if text: parts.append(text)
    return "\n\n".join(parts)

def icrc_rules():
    """The ICRC study's rules of customary IHL, from its database: each rule's number, title and the rule itself
    (the first paragraph of its page; the commentary and practice are left out)."""
    rules, off = {}, 0
    while True:
        r = requests.get(f"https://ihl-databases.icrc.org/en/jsonapi/index/cihl_rule_search?page[limit]=50&page[offset]={off}", headers=ext.UA, timeout=90).json()
        if not r["data"]: break
        for x in r["data"]:
            a = x["attributes"]
            intro = BeautifulSoup(a.get("body") or "", "html.parser").find(class_="Intro")
            if a.get("field_rule_number") and intro: rules[a["field_rule_number"]] = (a["title"], intro.get_text(" ", strip=True))
        off += len(r["data"])
        time.sleep(1)
    parts = []
    for n in sorted(rules):
        title, text = rules[n]
        parts.append(f"Rule {n}. {title}")
        parts.append(re.sub(rf"^Rule {n}\.\s*", "", text))
    return "\n\n".join(parts)

def html_text(b, o):
    s = BeautifulSoup(b, "html.parser")
    for t in s(["script", "style", "nav", "header", "footer", "noscript", "form"]): t.decompose()
    def blocks_of(main):
        blocks = []
        for el in main.find_all(["h1", "h2", "h3", "h4", "h5", "p", "li", "td", "blockquote", "pre"]):
            if el.find(["p", "li", "td"]): continue
            tx = el.get_text(" ", strip=True)
            if tx: blocks.append(tx)
        return "\n\n".join(blocks)
    # The page's own text block, else its main part, else the whole page: the first that holds real text
    for main in [s.select_one(".field-name-body"), s.find("main"), s.find("article"), s.find(id=re.compile("content|main", re.I)), s.body or s]:
        if main is not None:
            text = blocks_of(main)
            if len(text) > 1500: return text
    return blocks_of(s.body or s)

def verify(text, item, o={}):
    # CCW Protocols I and IV are a sentence or two; everything else runs to pages
    if len(text) < {17: 150, 20: 800}.get(item["number"], 2500): return "too short to be the text (%d characters)" % len(text)
    if not re.search(r"\b(Article|ARTICLE|Art\.)\s*(1|I|one|premier)\b|\bArticle\s+1\b|\b(Regulation|Rule|Section|Principle|Conclusion|Guideline|paragraph)\s+1\b|^\s*1\.1\b|^\s*1\.\s", text, re.M) and item["number"] not in (17, 66, 80, 81, 82):
        return "no Article 1 in what was downloaded"
    if re.search(r"(?i)enable javascript|access denied|just a moment|cookies? (policy|settings)", text[:2000]): return "a landing or consent page, not the text"
    # Clean enough to read: the articles come in order, and little of the other languages is left
    nums = [int(x) for x in re.findall(r"(?m)^(?:Article|ARTICLE)\s+(\d{1,3})\b", text)]
    if len(nums) >= 5 and o.get("unts"):
        # An annex may number its own articles from 1 again; any other step back means the columns got mixed
        rising = sum(b >= a or b == 1 for a, b in zip(nums, nums[1:])) / (len(nums) - 1)
        if rising < 0.85: return "only a scanned two-column UN Treaty Series copy is openly available, and its text comes out jumbled (articles out of order)"
    words = re.findall(r"[a-záéíóúàâçèêëîïôûùüñ]+", text.lower())
    foreign = sum(w in FR and w not in EN for w in words) / max(1, len(words))
    if foreign > 0.03: return "only a scanned multilingual UN Treaty Series copy is openly available, and its English could not be separated cleanly (%.0f%% other-language words)" % (foreign * 100)
    return None

def run(only=None):
    # The November list, then the core instruments (numbers 201+)
    data = json.load(open(DATA + "instruments-2026-11.json"))["instruments"] + json.load(open(DATA + "instruments-core-2026-11.json"))["instruments"]
    bodies = json.load(open("bodies.json")) if __import__("os").path.exists("bodies.json") else {}
    report = []
    last_host = None
    # Earlier reasons, so a partial rerun keeps them for the items it doesn't touch
    try:
        prev_reason = {r["number"]: r.get("reason") for r in json.load(open(DATA + "fulltext-report-2026-11.json"))["items"]}
    except Exception:
        prev_reason = {}
    for it in data:
        n = it["number"]
        if only and n not in only:
            prev = bodies.get(str(n))
            ocr = bool(spec.get(n, ("", "", {}))[2].get("unts") or spec.get(n, ("", "", {}))[2].get("ocr"))
            q = "ocr: read from the scanned UN Treaty Series volume; worth a look for misplaced headings or stray characters" if ocr else "clean"
            report.append({"number": n, "name": it["name"], **({"status": "fetched", "url": prev["url"], "characters": len(prev["body"]), "quality": q} if prev else {"status": "failed", "reason": prev_reason.get(n) or blocked.get(str(n), "no openly downloadable official text found")})})
            continue
        if n not in spec:
            bodies.pop(str(n), None)
            report.append({"number": n, "name": it["name"], "status": "failed", "reason": blocked.get(str(n), "no openly downloadable official text found")})
            continue
        kind, url, o = spec[n]
        host = url.split("/")[2] if kind != "icrc" else "icrc"
        if host == last_host: time.sleep(1.5)
        last_host = host
        try:
            if kind == "icrc":
                raw = icrc(url); src = f"https://ihl-databases.icrc.org/en/ihl-treaties/{url}"
                text = raw
            elif kind == "icrc_rules":
                text = icrc_rules(); src = url
            elif kind == "ozone":
                text = ozone(url, o["prefix"]); src = url
            else:
                b, ct = ext.get(url); src = url
                if b[:4] == b"%PDF":
                    import hashlib, os
                    tp = "cache/" + hashlib.md5(url.encode()).hexdigest() + ".txt"
                    if os.path.exists(tp): raw = open(tp).read()
                    else:
                        raw = ext.pdftext(b); open(tp, "w").write(raw)
                    if o.get("unts"):
                        # A whole volume: cut the treaty out first, then keep its English
                        t = norm(english_only(slice_text(raw, o) if o.get("start") or o.get("end") else raw))
                        text = norm(unts_tidy(t, {**o, "volume": bool(o.get("start"))}))
                    else:
                        text = norm(slice_text(raw, o))
                else:
                    if b"<html" not in b[:3000].lower() and b"<!doctype" not in b[:3000].lower(): raise Exception("not a PDF or HTML page")
                    raw = html_text(b, o)
                    if o.get("wipo") and not re.search(r"(?m)^Article 1\b", raw):
                        # Some WIPO Lex pages show the treaty as the official PDF in a frame instead of as text
                        import html as htmllib
                        # The frame's address is signed and expires: read it from a fresh copy of the page
                        fresh = requests.get(url, headers=ext.UA, timeout=90).text
                        m = re.search(r'src="(https://wipolex-res\.wipo\.int/[^"]+\.pdf[^"]*)"', fresh)
                        if not m: raise Exception("the WIPO Lex page has neither the text nor its PDF")
                        pdf = requests.get(htmllib.unescape(m.group(1)), headers={**ext.UA, "Referer": "https://www.wipo.int/"}, timeout=90).content
                        if pdf[:4] != b"%PDF": raise Exception("the WIPO Lex PDF could not be downloaded")
                        raw = ext.pdftext(pdf)
                        src = url
                    if o.get("wipo"):
                        # The page lists the contents first: start at the second "Article 1"
                        ms = list(re.finditer(r"^Article 1\b", raw, re.M))
                        if len(ms) > 1: raw = raw[ms[1].start():]
                    text = norm(slice_text(raw, o))
            text = re.sub(r"\n{3,}", "\n\n", text).strip()
            bad = verify(text, it, o)
            if bad: raise Exception(bad)
            bodies[str(n)] = {"url": src, "body": text}
            ocr = bool(o.get("unts") or o.get("ocr"))
            report.append({"number": n, "name": it["name"], "status": "fetched", "url": src, "characters": len(text),
                           "quality": ("ocr: read from a scanned " + ("UN Treaty Series volume" if o.get("unts") else "UN document") + "; worth a look for misplaced headings or stray characters") if ocr else "clean"})
            print(n, "ok", len(text), flush=True)
            json.dump(bodies, open("bodies.json", "w"), ensure_ascii=False)
        except Exception as e:
            bodies.pop(str(n), None)
            report.append({"number": n, "name": it["name"], "status": "failed", "url": src if kind != "icrc" else url, "reason": str(e)[:200]})
            print(n, "FAILED", e, flush=True)
    json.dump(bodies, open("bodies.json", "w"), ensure_ascii=False)
    json.dump({"generated": time.strftime("%Y-%m-%d"), "fetched": sum(r["status"] == "fetched" for r in report), "failed": sum(r["status"] == "failed" for r in report), "items": report},
              open(DATA + "fulltext-report-2026-11.json", "w"), indent=1, ensure_ascii=False)

if __name__ == "__main__":
    run(set(map(int, sys.argv[1:])) or None)
