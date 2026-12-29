"""Bangla typed in fonts from before Unicode, as Unicode. Two keyboards cover the court's PDFs: Bijoy (SutonnyMJ and
its kin) and AdarshaLipi. Both draw a letter with whatever Latin character sits at its place, write ি ে ৈ before the
consonant they follow, and the reph after it; the converters map the characters, then put the signs in order."""
import re
import unicodedata

I, E, OI, REPH = "\ue001", "\ue002", "\ue003", "\ue010"

BIJOY = {
    "A": "অ", "B": "ই", "C": "ঈ", "D": "উ", "E": "ঊ", "F": "ঋ", "G": "এ", "H": "ঐ", "I": "ও", "J": "ঔ",
    "K": "ক", "L": "খ", "M": "গ", "N": "ঘ", "O": "ঙ", "P": "চ", "Q": "ছ", "R": "জ", "S": "ঝ", "T": "ঞ", "U": "ট",
    "V": "ঠ", "W": "ড", "X": "ঢ", "Y": "ণ", "Z": "ত", "_": "থ", "`": "দ", "a": "ধ", "b": "ন", "c": "প", "d": "ফ",
    "e": "ব", "f": "ভ", "g": "ম", "h": "য", "i": "র", "j": "ল", "k": "শ", "l": "ষ", "m": "স", "n": "হ", "o": "ড়",
    "p": "ঢ়", "q": "য়", "r": "ৎ", "s": "ং", "t": "ঃ", "u": "ঁ", "v": "া", "w": I, "x": "ী", "y": "ু", "z": "ু",
    "~": "ূ", "‚": "ূ", "ƒ": "ূ", "„": "ৃ", "…": "ৃ", "†": E, "‡": E, "ˆ": OI, "‰": OI, "Š": "ৗ", "|": "।", "&": "্",
    "Ö": "্র", "ª": "্র", "«": "্র", "¨": "্য", "©": REPH, "^": "্ব", "¡": "্ব", "¦": "্ব", "Ÿ": "্ব", "¢": "্ভ", "£": "্ভ্র",
    "¥": "্ম", "§": "্ম", "¤": "ম্", "¬": "্ল", "\u00ad": "্ল", "ø": "্ল", "¯": "স্", "®": "ষ্", "°": "ক্ক", "±": "ক্ট", "²": "ক্ষ্ণ",
    "³": "ক্ত", "´": "ক্ম", "µ": "ক্র", "¶": "ক্ষ", "ÿ": "ক্ষ", "·": "ক্স", "¸": "গু", "¹": "ঙ্", "º": "গ্দ", "»": "গ্ধ", "¼": "ঙ্ক",
    "½": "ঙ্গ", "¾": "জ্জ", "¿": "্ত্র", "À": "জ্ঝ", "Á": "জ্ঞ", "Â": "ঞ্চ", "Ã": "ঞ্ছ", "Ä": "ঞ্জ", "Å": "ঞ্ঝ", "Æ": "ট্ট", "Ç": "ড্ড",
    "È": "ণ্ট", "É": "ণ্ঠ", "Ê": "ণ্ড", "Ë": "ত্ত", "Ì": "ত্থ", "Í": "ত্ম", "Î": "ত্র", "Ï": "দ্দ", "Ð": "-", "Ñ": "-", "Ò": "“", "Ó": "”",
    "Ô": "‘", "Õ": "’", "×": "দ্ধ", "Ø": "দ্ব", "Ù": "দ্ম", "Ú": "ন্ঠ", "Û": "ন্ড", "Ü": "ন্ধ", "Ý": "ন্স", "Þ": "প্ট", "ß": "প্ত",
    "à": "প্প", "á": "প্স", "â": "ব্জ", "ã": "ব্দ", "ä": "ব্ধ", "å": "ভ্র", "æ": "ু", "ç": "ফ্ল", "è": "্ন", "é": "ল্ক", "ê": "ল্গ",
    "ë": "ল্ট", "ì": "ল্ড", "í": "ল্প", "î": "ল্ফ", "ï": "শু", "ð": "শ্চ", "ñ": "শ্ছ", "ò": "ষ্ণ", "ó": "ষ্ট", "ô": "ষ্ঠ", "õ": "ষ্ফ",
    "ö": "স্খ", "÷": "স্ট", "ù": "স্ফ", "ú": "্প", "û": "হু", "ü": "হৃ", "ý": "হ্ন", "þ": "হ্ম", "Œ": "্ক", "‹": "্ক", "•": "ঙ্",
    "š": "ন্", "›": "ন্", "−": "্ল", "jÐ": "ল্ল", "¯•": "স্প", "¤•": "ম্প", "i•": "রু", "Î“": "ক্র", "Ë“": "ক্ত", "EË": "উত্ত", "E‡j": "উ" + E + "ল",
    "¯Í": "স্ত", "šÍ": "ন্ত", "¯@": "স্ত", "š@": "ন্ত", "¯Ž": "স্ত", "šŽ": "ন্ত", "wbæ": "নিম্ন", "wb‡æ": "নি" + E + "ম্ন", "wfwI": "ভিত্তি", "Ž": "", "‣": OI,
    "œ": "্ন", "˜": "দ্", "™": "দ্", "—": "্ত", "–": "ু", "’": "্থ", "‘": "্তু", "“": "ু", "”": "চ্",
}
ADARSHA = {
    "A": "অ", "B": "আ", "C": "ই", "D": "ঈ", "E": "উ", "F": "ঊ", "G": "ঋ", "H": "এ", "I": "ঐ", "J": "ও", "K": "ঔ",
    "L": "ক", "M": "খ", "N": "গ", "O": "ঘ", "P": "ঙ", "Q": "চ", "R": "ছ", "S": "জ", "T": "ঝ", "U": "ঞ", "V": "ট",
    "W": "ঠ", "X": "ড", "Y": "ঢ", "Z": "ণ", "a": "ত", "b": "থ", "c": "দ", "d": "ধ", "e": "ন", "f": "প", "g": "ফ",
    "h": "ব", "i": "ভ", "j": "ম", "k": "য", "l": "র", "m": "ল", "n": "শ", "o": "ষ", "p": "স", "q": "হ", "r": "ক্ষ",
    "s": "ড়", "t": "ঢ়", "u": "য়", "v": "ৎ", "w": "ং", "x": "ঃ", "y": "ঁ", "z": "।",
    "¡": "া", "¢": I, "£": "ী", "¤": "ু", "¥": "ু", "¦": "ু", "§": "ূ", "¨": "ূ", "©": "ূ", "ª": "ৃ", "«": "ৃ", "®": E, "−": E, "\u00ad": E,
    "¯": OI, "°": OI, "±": "ৗ", "Ñ": REPH, "É": "্য", "Ë": "্র", "Ð": "্র", "Ê": "্র", "Ì": "্র", "Ó": "্ল", "Ô": "্ল", "Ä": "্ব", "Å": "্ব", "À": "্ন", "Á": "্ম",
    "®~": OI, "Øq": "স্থ", "‹": "জ্জ", "Ò": "ল্", "à": "দ্ব", "õ": "ল্ল", "Ù": "স্", "Ø": "স্", "¿": "ন্", "¾": "ন্", "Ç": "ম্", "¹": "্ত", "º": "্তু", "Û": "্থ", "š²": "ক্ত", "œ²": "ক্র", "²": "ক্র", "š": "ত্ত", "œ": "ত্র",
    "Ÿ": "দ্দ", "ø": "ষ্ট", "ù": "ষ্ঠ", "ç": "প্ত", "‰": "ঙ্গ", "ˆ": "ঙ্ক", "å": "ন্ধ", "ä": "ন্ড", "â": "ন্দ", "ã": "ন্দ", "ü": "স্ব", "·": "্ঞ", "ö": "শু", "…": "গু",
    "Ü": "দ্ধ", "æ": "ন্ন", "µ": "চ্", "Î": "ট্ট", "ý": "হু", "“": "ঞ্জ", "‘": "জ্ঞ", "S·": "জ্ঞ", "»": "্ত্র", "Æ": "্ব", "”": "ঞ্জ", "È": "্ম", "›": "ত্থ",
    "Ã": "প্", "Ö": "ষ্", "ñ": "ম্ভ", "î": "ব্ব", "Õ": "শ্", "ð": "ম্ব", "ë": "ব্দ", "ô": "ল্ড", "Ú": "্", "´": "ঙ্", "J²": "ক্ত", "ú": "স্ক", "„": "ক্স", "ƒ": "ক্ট", "ì": "ব্ধ", "é": "ব্ল", "á": "দ্ভ",
}
CONS = "ক-হড়ঢ়য়ৎ"
CLUSTER = rf"[{CONS}]়?(?:্[{CONS}]়?)*"


def _convert(text, table):
    # য়, ড়, ঢ় as letter + dot, the way Unicode normalises them
    return unicodedata.normalize("NFC", _signs(text, table))


def _signs(text, table):
    keys = sorted(table, key=len, reverse=True)
    out = re.sub("|".join(map(re.escape, keys)), lambda m: table[m.group(0)], text)
    return _order(out.translate({ord("0") + i: chr(0x09E6 + i) for i in range(10)}))


def in_order(text):
    """Unicode text whose ি ে ৈ and reph (as the marks above) are where they are drawn, put in reading order."""
    text = re.sub(rf"\s+(?=[ািীুূৃ{REPH}])", "", unicodedata.normalize("NFC", text))  # no word starts with one
    text = re.sub(r"্\s+্", "্", text)
    return unicodedata.normalize("NFC", _order(text))


def _order(out):
    out = re.sub("্+", "্", out)
    # signs typed before the last half of a conjunct belong after it: ব + ু + ্য → ব্যু
    out = re.sub(rf"([ািীুূৃ])((?:্[{CONS}])+)", r"\2\1", out)
    out = re.sub(rf"({CLUSTER})([ািীুূৃ]*){REPH}", r"র্\1\2", out)
    for mark, sign in ((I, "ি"), (E, "ে"), (OI, "ৈ")):
        out = re.sub(rf"{mark}({CLUSTER})", rf"\1{sign}", out)
    out = re.sub(rf"([িে])((?:্[{CONS}])+)", r"\2\1", out)
    out = out.replace("অা", "আ").replace("ো", "ো").replace("ৌ", "ৌ")
    out = re.sub(rf"({CLUSTER})ে([ুূৃ]?)া", r"\1ো", out)
    out = re.sub(r"ঁ([া-ৌ]+)", r"\1ঁ", out)
    return out.replace(I, "ি").replace(E, "ে").replace(OI, "ৈ").replace(REPH, "র্")


def bijoy(text):
    return _convert(text, BIJOY)


def adarsha(text, dash_is_e=False):
    if dash_is_e:  # some copies of the font write ে with a plain hyphen
        text = re.sub(r"-(?=[A-Za-z])", "®", text)
    out = _convert(text, ADARSHA)
    return re.sub(r"(?<![\u0980-\u09ff])–(?=গ্রাম)", "চট্ট", re.sub(r"চ–(?=গ্রাম)", "চট্ট", out)).replace("þ", "হ্ম")


def score(text, known):
    """The share of Bangla words (three letters or more) that are in `known`."""
    words = [w for w in re.findall(r"[\u0980-\u09e5]+", text) if len(w) > 2]
    return (sum(w in known for w in words) / len(words), len(words)) if words else (0.0, 0)


# Letters neither keyboard shares with English text
MARKS = re.compile(r"[¡-¿Æ×ØÞßæðøþœŸƒˆ†‡‰‹›]")


def keyboard_of(text, font, known):
    """How a font's text in one document is to be read: a converter, or None when it is ordinary text. Named fonts and
    fonts full of odd marks are tried on every keyboard; the reading with the most real words wins."""
    named = re.search(r"sutonny(?!omj)|sulekha|adarsha|moina", font, re.I)
    if not named and len(MARKS.findall(text)) < max(3, 0.04 * len(text)):
        return None
    options = [bijoy, adarsha, lambda t: adarsha(t, True)]
    best = max(options, key=lambda f: score(f(text), known)[0])
    share, words = score(best(text), known)
    if words >= 6 and share >= 0.35:
        return best
    # too few words to tell: go by the font's name
    if named and words < 6 and MARKS.search(text):
        return adarsha if re.search("adarsha|moina", font, re.I) else bijoy
    return None


# One conjunct drawn from an old font inside a Unicode word ("প’াশ", "নিিûয়তা", "দ™াদেশ")
STRAY = {"×": "ষ্", "ó": "ল্ক", "‚": "ক্ক", "™": "ন্ড", "ï": "ভ্র", "è": "প্প", "‡": "গ্ধ", "\u00ad": "্ল", "¸": "ণ্", "û": "ষ্ক্র", "˜": "ণ্ঠ", "•": "ঞ্চ", "’": "ঞ্চ", "Ä": "ঞ্জ", "Â": "ঞ্চ"}
_STRAY = "".join(STRAY)
_WORD = re.compile(rf"[\u0980-\u09e3]+(?:(?:\u00ad ?|[{_STRAY}])[\u0980-\u09e3]*)+")
# What only an old keyboard types in the middle of a court's English
ODD_SIGN = re.compile(r"[¡-¦¨-®¯²-´µ¶¸-»¿ÆØßæðøþàáâãäåçèéêëìíîïñòóôõöùúûüýœƒˆ†‡‰‹›−]")


def _stray(m, known):
    found, tail = m[0], ""
    # a closing quote is no ঞ্চ, nor is May ("৩ মে’র")
    if re.fullmatch(r"[^’]*’", found) and not re.fullmatch(r"ইি’|বেে’|ব্রা’|মে’", found) or re.match(r"মে’", found) and re.search(r"[\d০-৯‘“]\W*$", m.string[: m.start()]):
        return found
    for word in (found, found.split(" ")[0]):
        tail = found[len(word):]
        w = word.replace(" ", "")
        for sign, letters in STRAY.items():
            # ি ে typed before the consonants they follow
            w = re.sub(rf"(?<=[\u0980-\u09e3])([িেৈ]){sign}((?:্?[{CONS}]়?(?:্[{CONS}])*)?)", lambda k: letters + (k[2] if letters.endswith("্") else "") + k[1] + ("" if letters.endswith("্") else k[2]), w)
            w = w.replace(sign, letters)
        w = unicodedata.normalize("NFC", w).replace("পুরষ্কার", "পুরস্কার")
        core = re.sub(r"(?:কে|তে|ের|র|ে|য়|ই|ও|টি)$", "", w)
        if w in known or len(core) > 3 and core in known:
            return w + tail
    return found


def tidy(text, known, english=frozenset()):
    """What the fonts left behind in a paragraph: conjuncts of an old font inside Unicode words, and Bangla typed on an
    old keyboard in the middle of English. Changed only where the result reads as Bangla."""
    text = _WORD.sub(lambda m: _stray(m, known), text) if re.search(rf"[\u0980-\u09ff][{_STRAY}]", text) else text
    if not ODD_SIGN.search(text) or "\ufffd" in text:
        return text
    parts = re.split(r"(\s+)", text)
    odd = [bool(ODD_SIGN.search(p)) and not re.match(r"\W*(?:[A-Za-z]+\.\d|No\.)", p) and not re.search(r"[\u0980-\u09ff]", p) for p in parts]
    out, i = [], 0
    while i < len(parts):
        if not odd[i]:
            out.append(parts[i])
            i += 1
            continue
        end = i
        while end + 2 < len(parts) and (odd[end + 2] or end + 4 < len(parts) and odd[end + 4] and not english_word(parts[end + 2], english)):
            end += 2
        run = "".join(parts[i : end + 1])
        head, run, foot = re.fullmatch(r"([‘’“”]*)(.*?)([‘’“”]*)", run, re.S).groups()
        read = max((bijoy(run), adarsha(run), adarsha(run, True)), key=lambda t: (-len(re.findall(r"[A-Za-z]|(?<![\u0980-\u09ff])[ািীুূৃেৈোৌ্]", t)) - len(ODD_SIGN.findall(t)), score(t, known)[0]))
        share, n = score(read, known)
        clean = len(re.sub(r"\W", "", run)) + len(ODD_SIGN.findall(run)) > 2 and not re.search(r"্[অ-ঔ]", read) and not ODD_SIGN.search(read) and not re.search(r"[A-Za-z]|(?<![\u0980-\u09ff])[ািীুূৃেৈোৌ্]|্(?![\u0980-\u09ff])", read)
        if clean and (n and share >= 0.5):
            # the word after it, typed without any odd sign ("BCe")
            while end + 2 < len(parts) and not english_word(parts[end + 2], english):
                nxt = max((bijoy(parts[end + 2]), adarsha(parts[end + 2])), key=lambda t: score(t, known)[0])
                if score(nxt, known) < (1.0, 1):
                    break
                read, foot = read + foot + parts[end + 1] + nxt, ""
                end += 2
            out.append(head + read.replace("ওা", "ত্তা") + foot)
        else:
            out.append(head + run + foot)
        i = end + 1
    return "".join(out)


SHORT = frozenset("a an and are as at be but by do for had has he her him his if in is it its me my nil no nor not of on or our she so the to up us was we who you act art sub sec dag ors etc".split())


def english_word(token, english):
    w = re.sub(r"\W", "", token).lower()
    return not w or w.isdigit() or w in english or w in SHORT or bool(re.search(r"[\u0980-\u09ff]", w))
