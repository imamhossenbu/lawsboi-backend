"""What each glyph of a Bangla Unicode font stands for, read from the font itself.

Word and Ghostscript often write a PDF whose conjuncts have no Unicode value (they come out as U+FFFD) and whose ে ি sit
where they are drawn, before their consonant. A font that still has its GSUB table says which letters make each conjunct;
a font cut down to the glyphs it uses doesn't, but its outlines are the same, so what one PDF's font says of a shape
reads that shape in the others (`learn`, kept in bangla-glyphs.json). `mend` puts those values into a document."""
import collections, hashlib, json, os, re, struct

import pymupdf

from bangla_fonts import E as PRE_E, I as PRE_I, OI as PRE_OI, REPH, score

HASANTA = "্"
BANGLA = re.compile(r"[\u0980-\u09ff]")
PRE = {"ি": PRE_I, "ে": PRE_E, "ৈ": PRE_OI}
u16 = lambda b, o: struct.unpack_from(">H", b, o)[0]
i16 = lambda b, o: struct.unpack_from(">h", b, o)[0]
u32 = lambda b, o: struct.unpack_from(">I", b, o)[0]


with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "bangla-glyphs.json")) as f:
    SHAPES = json.load(f)
# A vowel sign with no consonant before it: the text is in the order it was drawn
LOOSE = re.compile(r"(?<![\u0980-\u09ff\ufffd])[িেৈ](?=[\u0980-\u09ff\ufffd])")
SIGN = re.compile(rf"[\u09c1-\u09c4\u0981{HASANTA}{REPH}]")


class Font:
    def __init__(self, data):
        self.t = {}
        if len(data) < 12 or data[:4] not in (b"\0\1\0\0", b"true"):
            return
        for i in range(u16(data, 4)):
            tag, _, off, size = struct.unpack_from(">4sIII", data, 12 + 16 * i)
            self.t[tag.decode("latin1")] = data[off : off + size]
        self.long = "head" in self.t and u16(self.t["head"], 50) == 1
        self.count = u16(self.t["maxp"], 4) if "maxp" in self.t else 0
        self._shape = {}

    def glyph(self, g):
        loca, step = self.t.get("loca", b""), 4 if self.long else 2
        if (g + 2) * step > len(loca):
            return b""
        a, b = (u32(loca, g * 4), u32(loca, g * 4 + 4)) if self.long else (u16(loca, g * 2) * 2, u16(loca, g * 2 + 2) * 2)
        return self.t["glyf"][a:b]

    def shape(self, g, depth=0):
        """The outline as a short key, without the hinting that some writers drop."""
        if g in self._shape:
            return self._shape[g]
        b, key = self.glyph(g), None
        try:
            if len(b) >= 10:
                n = i16(b, 0)
                if n >= 0:
                    ends = b[10 : 10 + 2 * n]
                    hint = u16(b, 10 + 2 * n)
                    rest = b[12 + 2 * n + hint :]
                    key = hashlib.sha1(b[:10] + ends + self._outline(rest, u16(ends, 2 * n - 2) + 1 if n else 0)).hexdigest()[:16]
                elif depth < 5:
                    o, parts = 10, []
                    while True:
                        flags, child = u16(b, o), u16(b, o + 2)
                        size = (4 if flags & 1 else 2) + (2 if flags & 8 else 4 if flags & 0x40 else 8 if flags & 0x80 else 0)
                        parts.append(f"{self.shape(child, depth + 1)}:{b[o + 4 : o + 4 + size].hex()}")
                        o += 4 + size
                        if not flags & 0x20:
                            break
                    key = hashlib.sha1("|".join(parts).encode()).hexdigest()[:16]
        except (struct.error, IndexError):
            key = None
        self._shape[g] = key
        return key

    @staticmethod
    def _outline(b, points):
        """Flags and coordinates only: what follows them is padding."""
        o, seen, size = 0, 0, 0
        while seen < points:
            f = b[o]
            o += 1
            times = 1
            if f & 8:
                times += b[o]
                o += 1
            seen += times
            size += times * ((1 if f & 2 else 0 if f & 16 else 2) + (1 if f & 4 else 0 if f & 32 else 2))
        return b[: o + size]

    def cmap(self, symbol=False):
        """{character: glyph}; `symbol` for the codes of a cut-down font with an encoding of its own."""
        b, out = self.t.get("cmap", b""), {}
        if len(b) < 4:
            return out
        subs = [struct.unpack_from(">HHI", b, 4 + 8 * i) for i in range(u16(b, 2))]
        for plat, enc, off in subs:
            if symbol != ((plat, enc) in ((3, 0), (1, 0))):
                continue
            s, form = b[off:], u16(b, off)
            if form == 0:
                for c in range(256):
                    if s[6 + c]:
                        out.setdefault(c, s[6 + c])
            elif form == 6:
                for i in range(u16(s, 8)):
                    out.setdefault(u16(s, 6) + i, u16(s, 10 + 2 * i))
            elif form == 4:
                n = u16(s, 6) // 2
                for i in range(n):
                    end, start, delta, ro = u16(s, 14 + 2 * i), u16(s, 16 + 2 * n + 2 * i), u16(s, 16 + 4 * n + 2 * i), u16(s, 16 + 6 * n + 2 * i)
                    for c in range(start, min(end, 0xFFFE) + 1):
                        at = 16 + 6 * n + 2 * i + ro + 2 * (c - start)
                        g = (c + delta) & 0xFFFF if not ro else (u16(s, at) + delta) & 0xFFFF if at + 2 <= len(s) and u16(s, at) else 0
                        if g:
                            out.setdefault(c & 0xFF if symbol and c >= 0xF000 else c, g)
            elif form == 12:
                for i in range(u32(s, 12)):
                    a, z, g = struct.unpack_from(">III", s, 16 + 12 * i)
                    for c in range(a, min(z, a + 70000) + 1):
                        out.setdefault(c, g + c - a)
        return out

    def names(self):
        """{glyph: its letters}, following the substitutions from the letters up."""
        name = {}
        for c, g in sorted(self.cmap().items()):
            if c not in (0x200C, 0x200D, 0x25CC):
                name.setdefault(g, chr(c))
        b = self.t.get("GSUB", b"")
        if len(b) < 10 or not any(BANGLA.match(v) for v in name.values()):
            return {}
        feats, lookups = u16(b, 6), u16(b, 8)
        tags = {}
        for i in range(u16(b, feats)):
            tag, off = b[feats + 2 + 6 * i : feats + 6 + 6 * i].decode("latin1"), feats + u16(b, feats + 6 + 6 * i)
            for j in range(u16(b, off + 2)):
                tags.setdefault(u16(b, off + 4 + 2 * j), set()).add(tag)
        rules = []  # (tags, glyphs in, glyph out)
        for i in range(u16(b, lookups)):
            lk = lookups + u16(b, lookups + 2 + 2 * i)
            for j in range(u16(b, lk + 4)):
                kind, s = u16(b, lk), lk + u16(b, lk + 6 + 2 * j)
                if kind == 7:
                    kind, s = u16(b, s + 2), s + u32(b, s + 4)
                if kind not in (1, 3, 4):
                    continue
                cover = self._coverage(b, s + u16(b, s + 2))
                for k, g in enumerate(cover):
                    if kind == 1:
                        rules.append((tags.get(i, set()), [g], (g + i16(b, s + 4)) & 0xFFFF if u16(b, s) == 1 else u16(b, s + 6 + 2 * k)))
                    elif kind == 3:
                        a = s + u16(b, s + 6 + 2 * k)
                        rules += [(tags.get(i, set()), [g], u16(b, a + 2 + 2 * m)) for m in range(u16(b, a))]
                    else:
                        a = s + u16(b, s + 6 + 2 * k)
                        for m in range(u16(b, a)):
                            l = a + u16(b, a + 2 + 2 * m)
                            rules.append((tags.get(i, set()), [g] + [u16(b, l + 4 + 2 * x) for x in range(u16(b, l + 2) - 1)], u16(b, l)))
        skip = {g for c, g in self.cmap().items() if c in (0x200C, 0x200D)}
        for _ in range(8):
            grew = False
            for tag, parts, g in rules:
                if g in name or any(p not in name and p not in skip for p in parts):
                    continue
                v = "".join(name.get(p, "") for p in parts if p not in skip)
                if "rphf" in tag and v in ("র্", "ৰ্"):
                    v = REPH
                elif tag & {"blwf", "pstf", "vatu"} and re.fullmatch(rf".{HASANTA}", v):
                    v = v[::-1]
                name[g] = v
                grew = True
            if not grew:
                break
        return name

    @staticmethod
    def _coverage(b, o):
        if u16(b, o) == 1:
            return [u16(b, o + 4 + 2 * i) for i in range(u16(b, o + 2))]
        return [g for i in range(u16(b, o + 2)) for g in range(u16(b, o + 4 + 6 * i), u16(b, o + 6 + 6 * i) + 1)]


def bangla_fonts_of(doc):
    """(xref, name, kind, font file) of the fonts in a document that may draw Bangla."""
    seen = set()
    for page in doc:
        for xref, _, kind, base, _, enc, *_ in page.get_fonts(full=True):
            if xref in seen or kind not in ("Type0", "TrueType"):
                continue
            seen.add(xref)
            data = doc.extract_font(xref)[3]
            if data:
                yield xref, base, kind, Font(data)


def base(name):
    return re.sub(r"^[A-Z]{6}\+", "", name)


def broken_fonts(doc, known=frozenset()):
    """{font name: its files} for the Unicode Bangla fonts whose text came out with lost or misplaced letters."""
    texts = collections.defaultdict(list)
    for page in doc:
        for block in page.get_text("dict", flags=pymupdf.TEXT_PRESERVE_WHITESPACE)["blocks"]:
            for line in block.get("lines", []):
                for s in line["spans"]:
                    texts[base(s["font"])].append(s["text"])
    bad = set()
    for name, t in texts.items():
        t = " ".join(t)
        if BANGLA.search(t) and "\ufffd" in t or len(LOOSE.findall(t)) > max(1, 0.01 * len(BANGLA.findall(t))) or t.count("\ufffd") > 5:
            bad.add(name)
        elif known and score(t, known)[1] >= 6 and score(t, known)[0] < 0.7:
            bad.add(name)
    files = collections.defaultdict(list)
    for _, name, _, font in bangla_fonts_of(doc) if bad else ():
        if base(name) in bad and "glyf" in font.t:
            files[base(name)].append(font)
    return dict(files)


def mend(page, blocks, files):
    """The page's blocks with the text of those fonts read glyph by glyph as it was drawn (the usual extraction drops a
    sign that has no width); ি ে ৈ and reph come as marks for `in_order`."""
    for block in blocks:
        for line in block.get("lines", []):
            line["spans"] = [s for s in line["spans"] if base(s["font"]) not in files]
    drawn = set()
    for s in page.get_texttrace():
        name = base(s["font"])
        if name not in files:
            continue
        text, first, end, known = [], None, None, True
        for u, g, (x, y), box in s["chars"]:
            if g < 0 or g == 0xFFFF:  # the rest of what the PDF says the last glyph means
                text.append("" if known else chr(u))
                continue
            if (g, round(x), round(y)) in drawn and u != 32:  # printed twice for bold
                continue
            drawn.add((g, round(x), round(y)))
            v = next((SHAPES[k] for k in (f.shape(g) for f in files[name]) if k in SHAPES), None)
            known = v is not None
            if end is not None and x - end > 0.18 * s["size"]:
                text.append(" ")
            text.append("".join(PRE.get(ch, ch) for ch in v or chr(u)))
            first, end = first or (x, y), max(box[2], x, end or x)
        if first:
            if SIGN.match("".join(text)):  # drawn by itself, where the next letter starts too: it comes first
                first = (first[0] - (0.32 if text[0] == REPH else 0.08) * s["size"], first[1])
            blocks.append({"lines": [{"dir": s["dir"], "spans": [{"font": s["font"], "size": s["size"], "origin": first, "bbox": (first[0], first[1] - s["size"], end, first[1]), "text": "".join(text)}]}]})
    return blocks


def learn(path):
    """{shape: letters} from the fonts of a PDF that kept their tables."""
    out = {}
    with pymupdf.open(path) as doc:
        for _, _, _, font in bangla_fonts_of(doc):
            if "GSUB" in font.t and "glyf" in font.t:
                for g, v in font.names().items():
                    if BANGLA.search(v) or REPH in v:
                        k = font.shape(g)
                        if k:
                            out.setdefault(k, v)
    return out
