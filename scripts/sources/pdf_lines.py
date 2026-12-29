"""Text of a typed PDF by position: words are put back on their lines and lines into paragraphs from where they sit
on the page. The court's PDFs are justified with wide gaps, which plain text extraction breaks into loose words."""
import re, statistics
import pymupdf

from bangla_fonts import in_order, keyboard_of
from glyph_names import base, broken_fonts, mend


class Fonts(dict):
    """{font: converter}, with the files of the fonts whose letters are read from their glyphs."""

    def __init__(self, converters, files):
        super().__init__(converters)
        self.files = files


def keyboards(doc, known):
    """The fonts of a document whose text is Bangla from before Unicode, each with its converter."""
    texts = {}
    for page in doc:
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                for s in line["spans"]:
                    texts.setdefault(s["font"], []).append(s["text"])
    found = {font: keyboard_of(" ".join(t), font, known) for font, t in texts.items()}
    found = {font: k for font, k in found.items() if k}
    files = {name: fonts for name, fonts in broken_fonts(doc, known).items() if name not in found}
    return Fonts(found | {name: in_order for name in files}, files)


def once(page, files={}):
    """The page's blocks; where bold is faked by printing the same letters again a hair apart, each letter once."""
    blocks = page.get_text("dict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE)["blocks"]
    seen = {}
    for block in blocks:
        for line in block.get("lines", []):
            for s in line["spans"]:
                if len(s["text"].strip()) > 2:
                    seen.setdefault(s["text"].strip()[:3], []).append(s["origin"])
    doubled = any(abs(a[0] - b[0]) < 0.8 and abs(a[1] - b[1]) < 0.8 for at in seen.values() for a, b in zip(sorted(at, key=lambda o: (round(o[1]), o[0])), sorted(at, key=lambda o: (round(o[1]), o[0]))[1:]))
    if not doubled:
        return mend(page, blocks, files) if files else blocks
    blocks, letters = page.get_text("rawdict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE)["blocks"], {}
    for block in blocks:
        for line in block.get("lines", []):
            for s in line["spans"]:
                kept = []
                for c in s["chars"]:
                    x, y = c["origin"]
                    if not c["c"].isspace() and any(abs(x - a) < 0.8 and abs(y - b) < 0.8 for a, b in letters.get(c["c"], ())):
                        continue
                    letters.setdefault(c["c"], []).append((x, y))
                    kept.append(c)
                s["text"] = "".join(c["c"] for c in kept)
                if s["text"].strip():
                    first = next(c for c in kept if not c["c"].isspace())
                    s["origin"], s["bbox"] = first["origin"], (first["bbox"][0], s["bbox"][1], kept[-1]["bbox"][2], s["bbox"][3])
    return mend(page, blocks, files) if files else blocks


def page_lines(page, fonts={}):
    """The page's lines, top to bottom: {x0, x1, y, size, text, legacy, words: [(x0, text)]}."""
    spans = []
    for block in once(page, getattr(fonts, "files", {})):
        for line in block.get("lines", []):
            if abs(line["dir"][0]) < 0.9:
                continue
            for s in line["spans"]:
                if s["text"].strip():
                    spans.append((s["origin"][1], s["bbox"][0], s["bbox"][2], s["size"], s["text"], fonts.get(s["font"])))
    spans.sort(key=lambda s: (s[0], s[1]))
    rows = []
    for s in spans:
        # superscripts and slightly shifted runs belong to the line they sit on
        if rows and abs(rows[-1]["y"] - s[0]) <= max(2.5, 0.35 * min(s[3], rows[-1]["size"])):
            rows[-1]["spans"].append(s)
            rows[-1]["size"] = max(rows[-1]["size"], s[3])
        else:
            rows.append({"y": s[0], "size": s[3], "spans": [s]})
    # "11th", a lone quote mark: a scrap set a little higher or lower joins the line it belongs to
    for i, r in enumerate(rows):
        if sum(len(s[4].strip()) for s in r["spans"]) > 8:
            continue
        near = [o for o in rows[max(0, i - 1) : i + 2] if o is not r and o.get("spans") and len(o["spans"]) and abs(o["y"] - r["y"]) <= 0.62 * o["size"]]
        if near and all(any(s[1] < o["spans"][-1][2] + 40 for s in r["spans"]) for o in near[:1]):
            host = max(near, key=lambda o: (o["size"], -abs(o["y"] - r["y"])))
            host["spans"].extend(r["spans"])
            r["spans"] = []
    out = []
    for r in rows:
        if not r["spans"]:
            continue
        r["spans"].sort(key=lambda s: s[1])
        words, end, runs = [], None, []  # runs of one keyboard are converted whole: ে may be a span of its own
        for _, x0, x1, size, t, legacy in r["spans"]:
            if end is not None and x0 - end > 0.12 * size and runs and not runs[-1][1].endswith(" ") and not t.startswith(" "):
                runs[-1][1] += " "
            words.append((x0, t.strip()))
            if runs and runs[-1][0] is legacy:
                runs[-1][1] += t
            else:
                runs.append([legacy, t])
            end = max(x1, end or x1)
        text = "".join(keyboard(t) if keyboard else t for keyboard, t in runs)
        text = re.sub(r"\s+", " ", text.replace("\u00a0", " ")).strip()
        text = text.replace('""', "“")
        # the typist's file path, printed at the foot of some pages
        if text and not re.match(r"^\W*[A-Za-z]:\\", text):
            out.append({"x0": r["spans"][0][1], "x1": max(s[2] for s in r["spans"]), "y": r["y"], "size": r["size"], "text": text,
                        "legacy": sum(len(s[4]) for s in r["spans"] if s[5]), "words": words, "h": page.rect.height})
    # the page number, alone at the top or bottom
    while out and re.fullmatch(r"[-–=\s\[(]*(?:page\s*)?\d{1,3}(?:\s*of\s*\d+)?[-–=\s\])]*", out[0]["text"], re.I) and out[0]["y"] < 0.16 * out[0]["h"]:
        out.pop(0)
    while out and re.fullmatch(r"[-–=\s\[(]*(?:page\s*)?\d{1,3}(?:\s*of\s*\d+)?[-–=\s\])]*", out[-1]["text"], re.I) and out[-1]["y"] > 0.85 * out[-1]["h"]:
        out.pop()
    return out


def join_hyphen(a, b, vocab):
    """A word split at a line end: joined when the whole word is used elsewhere, else the hyphen is its own."""
    first, rest = re.search(r"([A-Za-z]+)-$", a), re.match(r"([a-z]+)(-?)", b)
    if first and rest and not rest.group(2) and (first.group(1) + rest.group(1)).lower() in vocab:
        return a[:-1] + b
    return a + b


def to_paragraphs(pages, vocab=frozenset()):
    """Lines (a list per page) as paragraphs: a new one starts at an indent, a wider gap, a number, or after a short last line."""
    lines = [l for p in pages for l in p]
    if not lines:
        return []
    left = statistics.mode(round(l["x0"] / 4) for l in lines) * 4
    right = statistics.quantiles([l["x1"] for l in lines], n=10)[7] if len(lines) > 10 else max(l["x1"] for l in lines)
    gaps = [b["y"] - a["y"] for p in pages for a, b in zip(p, p[1:]) if b["y"] > a["y"]]
    step = statistics.median(gaps) if gaps else 14
    paras, prev = [], None
    for page in pages:
        for i, l in enumerate(page):
            t = l["text"]
            if prev is None:
                new = True
            else:
                short = prev["x1"] < right - 0.12 * (right - left)
                ended = bool(re.search(r"[.:;?!\"”’)\]।]$", prev["text"]))
                indent = l["x0"] - prev["x0"] > 14
                gap = i > 0 and l["y"] - prev["y"] > 1.45 * step
                number = bool(re.match(r"^(?:\d{1,3}\.|\(?[ivx]{1,5}\)|\([a-z]\)|\d{1,3}\))\s*\S", t))
                new = (indent and (ended or short or l["x0"] > left + 14)) or gap and (ended or short) or short and ended or number and (ended or short)
                # a hanging indent: the second line of a numbered clause sits right of its number
                if new and indent and not ended and not short and not gap:
                    new = False
            if new:
                paras.append(t)
            else:
                joined = paras[-1]
                if re.search(r"[a-z]-$", joined) and re.match(r"[a-z]", t):
                    paras[-1] = join_hyphen(joined, t, vocab)
                else:
                    paras[-1] = f"{joined} {t}"
            prev = l
    return [re.sub(r"\s+", " ", p).strip() for p in paras]
