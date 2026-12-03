// What readers call the laws they look up most: abbreviations ("CrPC", "PC", "MFLO"), Bangla names and their
// common spellings ("দণ্ডবিধি" / "দন্ডবিধি"), and Bangla written in English letters ("dondobidhi"). A query that
// names one ("302 pc", "ফৌজদারি কার্যবিধি ৪৯৮", "nari o shishu 9") goes to that law and, with a number, to that
// provision. Names are matched as whole words after `prepareForAliases` (lower case, ASCII digits, the dots of
// "Cr.P.C." taken out); a Bangla word may carry a possessive ending ("সংবিধানের", "দণ্ডবিধির").

export interface LawAlias {
  slug: string;
  names: string[];
}

export const LAW_ALIASES: LawAlias[] = [
  {
    slug: "penal-code-1860",
    names: ["pc", "ipc", "bpc", "penal code", "penal", "dondobidhi", "dondo bidhi", "dandabidhi", "dondobiddhi", "দণ্ডবিধি", "দন্ডবিধি", "দণ্ড বিধি", "দন্ড বিধি"],
  },
  {
    slug: "crpc-1898",
    names: [
      "crpc", "cr pc", "crpc 1898", "code of criminal procedure", "criminal procedure", "criminal procedure code",
      "fouzdari karjobidhi", "fowjdari karjobidhi", "foujdari karjobidhi", "fouzdari kargobidhi", "fojdari karjobidhi",
      "ফৌজদারী কার্যবিধি", "ফৌজদারি কার্যবিধি", "ফৌজদারী কার্য্যবিধি", "ফৌজদারি কার্য্যবিধি",
    ],
  },
  {
    slug: "cpc-1908",
    names: [
      "cpc", "code of civil procedure", "civil procedure", "civil procedure code", "dewani karjobidhi", "deoani karjobidhi",
      "dewani karjobiddhi", "দেওয়ানী কার্যবিধি", "দেওয়ানি কার্যবিধি", "দেওয়ানী কার্য্যবিধি", "দেওয়ানি কার্য্যবিধি",
    ],
  },
  {
    slug: "constitution-1972",
    names: ["constitution", "bangladesh constitution", "constitution of bangladesh", "sangbidhan", "songbidhan", "shongbidhan", "সংবিধান", "বাংলাদেশের সংবিধান"],
  },
  { slug: "evidence-act-1872", names: ["evidence act", "evidence", "ea", "sakkho ain", "shakkho ain", "sakhho ain", "সাক্ষ্য আইন", "সাক্ষ্য"] },
  { slug: "specific-relief-act-1877", names: ["specific relief act", "specific relief", "sra", "sunirdishto protikar ain", "সুনির্দিষ্ট প্রতিকার আইন", "সুনির্দিষ্ট প্রতিকার"] },
  { slug: "labour-act-2006", names: ["labour act", "labor act", "bangladesh labour act", "bla", "srom ain", "shrom ain", "sromo ain", "শ্রম আইন"] },
  { slug: "contract-act-1872", names: ["contract act", "chukti ain", "চুক্তি আইন"] },
  { slug: "muslim-family-laws-ordinance-1961", names: ["mflo", "muslim family laws ordinance", "muslim family law ordinance", "muslim family law", "muslim family laws", "মুসলিম পারিবারিক আইন অধ্যাদেশ", "মুসলিম পারিবারিক আইন"] },
  { slug: "transfer-of-property-act-1882", names: ["tp act", "tpa", "transfer of property act", "transfer of property", "sompotti hostantor ain", "সম্পত্তি হস্তান্তর আইন"] },
  { slug: "digital-security-act-2018", names: ["dsa", "digital security act", "digital nirapotta ain", "ডিজিটাল নিরাপত্তা আইন"] },
  { slug: "limitation-act-1908", names: ["limitation act", "limitation", "tamadi ain", "tamadi", "তামাদি আইন", "তামাদি"] },
  { slug: "registration-act-1908", names: ["registration act", "registration ain", "রেজিস্ট্রেশন আইন", "নিবন্ধন আইন"] },
  { slug: "family-courts-ordinance-1985", names: ["family courts ordinance", "family court ordinance", "fco", "paribarik adalot", "পারিবারিক আদালত অধ্যাদেশ", "পারিবারিক আদালত আইন"] },
  { slug: "bangladesh-bank-order-1972", names: ["bangladesh bank order", "bb order"] },
  { slug: "negotiable-instruments-act-1881", names: ["ni act", "nia", "negotiable instruments act", "negotiable instrument act", "হস্তান্তরযোগ্য দলিল আইন"] },
  { slug: "special-powers-act-1974", names: ["special powers act", "spa", "বিশেষ ক্ষমতা আইন"] },
  { slug: "state-acquisition-and-tenancy-act-1950", names: ["sat act", "state acquisition and tenancy act", "state acquisition act", "প্রজাস্বত্ব আইন", "রাষ্ট্রীয় অধিগ্রহণ ও প্রজাস্বত্ব আইন"] },
  { slug: "arms-act-1878", names: ["arms act", "অস্ত্র আইন"] },
  { slug: "succession-act-1925", names: ["succession act", "উত্তরাধিকার আইন"] },
  { slug: "partition-act-1893", names: ["partition act", "বাটোয়ারা আইন"] },
  { slug: "guardians-and-wards-act-1890", names: ["guardians and wards act", "guardian and wards act", "gwa", "অভিভাবক ও প্রতিপাল্য আইন"] },
  { slug: "general-clauses-act-1897", names: ["general clauses act", "gca", "সাধারণ পরিভাষা আইন"] },
  { slug: "court-fees-act-1870", names: ["court fees act", "court fee act", "কোর্ট ফি আইন"] },
  { slug: "stamp-act-1899", names: ["stamp act", "স্ট্যাম্প আইন"] },
  { slug: "sale-of-goods-act-1930", names: ["sale of goods act", "soga", "পণ্য বিক্রয় আইন"] },
  { slug: "partnership-act-1932", names: ["partnership act", "অংশীদারি আইন", "অংশীদারী আইন"] },
  { slug: "trusts-act-1882", names: ["trusts act", "trust act", "ট্রাস্ট আইন"] },
  { slug: "prevention-of-corruption-act-1947", names: ["prevention of corruption act", "দুর্নীতি প্রতিরোধ আইন"] },
  { slug: "law-2000-835", names: ["nari o shishu", "nari o shishu nirjatan", "nari o shishu nirjatan daman ain", "nari o shishu nirjaton domon ain", "nari shishu", "nari-o-shishu", "women and children repression prevention act", "নারী ও শিশু নির্যাতন দমন আইন", "নারী ও শিশু নির্যাতন", "নারী ও শিশু", "নারী শিশু"] },
  { slug: "law-2018-1276", names: ["madok ain", "madokdrobbo niyontron ain", "narcotics control act", "narcotics act", "মাদকদ্রব্য নিয়ন্ত্রণ আইন", "মাদক আইন", "মাদকদ্রব্য আইন"] },
  { slug: "law-2018-1256", names: ["joutuk ain", "joutuk nirodh ain", "dowry prohibition act", "dowry act", "যৌতুক নিরোধ আইন", "যৌতুক আইন"] },
  { slug: "law-2013-1119", names: ["children act", "shishu ain", "শিশু আইন"] },
  { slug: "law-2006-950", names: ["ict act", "information and communication technology act", "তথ্য ও যোগাযোগ প্রযুক্তি আইন", "আইসিটি আইন"] },
  { slug: "law-2009-1025", names: ["mobile court act", "mobile court ain", "মোবাইল কোর্ট আইন"] },
  { slug: "law-2010-1063", names: ["domestic violence act", "paribarik sohingsota ain", "পারিবারিক সহিংসতা আইন", "পারিবারিক সহিংসতা"] },
  { slug: "law-2001-850", names: ["arbitration act", "salish ain", "salis ain", "সালিস আইন", "সালিশ আইন"] },
  { slug: "law-2026-1710", names: ["cyber security act", "cyber act", "cyber suraksha ain", "cyber surokkha ain", "সাইবার সুরক্ষা আইন", "সাইবার নিরাপত্তা আইন"] },
  { slug: "law-2003-901", names: ["artha rin adalat ain", "artho rin adalot ain", "money loan court act", "অর্থ ঋণ আদালত আইন", "অর্থঋণ আদালত আইন"] },
  { slug: "law-2009-1009", names: ["anti terrorism act", "ata", "sontrash birodhi ain", "সন্ত্রাস বিরোধী আইন", "সন্ত্রাসবিরোধী আইন"] },
  { slug: "law-2012-1088", names: ["money laundering prevention act", "money laundering act", "mlpa", "মানিলন্ডারিং প্রতিরোধ আইন", "মানি লন্ডারিং প্রতিরোধ আইন"] },
  { slug: "law-2006-938", names: ["village courts act", "village court act", "gram adalot ain", "gram adalat ain", "গ্রাম আদালত আইন"] },
  { slug: "law-2002-896", names: ["speedy trial tribunal act", "druto bichar ain", "দ্রুত বিচার ট্রাইব্যুনাল আইন", "দ্রুত বিচার আইন"] },
  { slug: "law-2026-1684", names: ["human trafficking act", "manob pachar ain", "মানব পাচার আইন"] },
  { slug: "law-2012-1091", names: ["pornography control act", "pornography act", "পর্নোগ্রাফি নিয়ন্ত্রণ আইন", "পর্নোগ্রাফি আইন"] },
  { slug: "law-2009-1014", names: ["consumer rights protection act", "consumer rights act", "vokta odhikar ain", "ভোক্তা অধিকার সংরক্ষণ আইন", "ভোক্তা অধিকার আইন"] },
  { slug: "law-2012-1106", names: ["vat act", "vat and supplementary duty act", "মূসক আইন", "ভ্যাট আইন", "মূল্য সংযোজন কর আইন"] },
  { slug: "law-1995-791", names: ["environment conservation act", "environment act", "পরিবেশ সংরক্ষণ আইন"] },
  { slug: "law-2004-914", names: ["acc act", "anti corruption commission act", "দুদক আইন", "দুর্নীতি দমন কমিশন আইন"] },
  { slug: "law-2002-882", names: ["acid control act", "এসিড নিয়ন্ত্রণ আইন"] },
  { slug: "law-1994-788", names: ["companies act", "company act", "কোম্পানি আইন", "কোম্পানী আইন"] },
];

// Bangla possessive / locative endings a law's name takes in a sentence: "দণ্ডবিধির", "সংবিধানের", "আইনে"
const BN_ENDINGS = ["", "র", "ের", "এর", "ে", "য়"];

/** Lower case, ASCII digits, the dots of "Cr.P.C." / "c.p.c." taken out (but not of "s.302" or "o.39"). */
export function prepareForAliases(query: string): string {
  return query
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))
    .replace(/\b([a-z]{1,2})\.(?=[a-z]\b|[a-z]\.)/g, "$1")
    .replace(/\b([a-z])\.(?=\s|$)/g, "$1")
    .replace(/[-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const tokens = (s: string) => s.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

const ALIAS_TOKENS = LAW_ALIASES.flatMap((a) => a.names.map((n) => ({ slug: a.slug, words: tokens(prepareForAliases(n)) }))).sort(
  (a, b) => b.words.length - a.words.length,
);

const wordMatches = (word: string, alias: string, last: boolean) =>
  word === alias || (last && /[ঀ-৿]/.test(alias) && BN_ENDINGS.some((e) => e && word === alias + e));

/** The law a query names by one of its common names, and the query without that name. The longest name wins, so
 * "evidence act" beats "evidence"; short abbreviations only count as whole words. */
export function findLawAlias(query: string): { slug: string; rest: string } | null {
  const words = tokens(prepareForAliases(query));
  for (const alias of ALIAS_TOKENS) {
    const n = alias.words.length;
    for (let i = 0; i + n <= words.length; i++) {
      if (alias.words.every((w, k) => wordMatches(words[i + k]!, w, k === n - 1))) {
        return { slug: alias.slug, rest: [...words.slice(0, i), ...words.slice(i + n)].join(" ") };
      }
    }
  }
  return null;
}

// International instruments by the short names readers use: each points at words of the instrument's name
export const INTL_ALIASES: { names: string[]; words: string[] }[] = [
  { names: ["udhr", "universal declaration", "manobadhikar ghoshona", "সার্বজনীন মানবাধিকার ঘোষণা", "মানবাধিকার ঘোষণা"], words: ["universal", "declaration", "human", "rights"] },
  { names: ["iccpr", "civil and political rights", "civil political rights"], words: ["international", "covenant", "civil", "political"] },
  { names: ["icescr", "economic social and cultural rights"], words: ["international", "covenant", "economic", "social"] },
  { names: ["cedaw"], words: ["elimination", "discrimination", "women"] },
  { names: ["crc", "uncrc", "child rights convention", "শিশু অধিকার সনদ"], words: ["convention", "rights", "child"] },
  { names: ["crpd", "disability convention"], words: ["rights", "persons", "disabilities"] },
  { names: ["unclos", "law of the sea", "সমুদ্র আইন"], words: ["united", "nations", "convention", "law", "sea"] },
  { names: ["vclt", "vienna convention", "law of treaties"], words: ["vienna", "convention", "law", "treaties"] },
  { names: ["un charter", "uno charter", "charter of the united nations", "জাতিসংঘ সনদ"], words: ["charter", "united", "nations"] },
  { names: ["icj statute", "statute of the icj"], words: ["statute", "international", "court", "justice"] },
  { names: ["rome statute", "icc statute"], words: ["rome", "statute"] },
  { names: ["genocide convention", "গণহত্যা কনভেনশন"], words: ["prevention", "punishment", "crime", "genocide"] },
  { names: ["echr", "european convention on human rights", "european convention"], words: ["european", "convention", "human", "rights"] },
  { names: ["geneva convention", "geneva conventions", "জেনেভা কনভেনশন"], words: ["geneva", "convention"] },
  { names: ["refugee convention", "শরণার্থী কনভেনশন"], words: ["status", "refugees"] },
  { names: ["torture convention", "cat"], words: ["against", "torture"] },
  { names: ["npt"], words: ["non", "proliferation", "nuclear"] },
  { names: ["arsiwa", "state responsibility"], words: ["responsibility", "states", "internationally", "wrongful"] },
  { names: ["rohingya case", "rohingya genocide", "gambia v myanmar", "gambia vs myanmar", "রোহিঙ্গা"], words: ["gambia", "myanmar"] },
];

const INTL_TOKENS = INTL_ALIASES.flatMap((a) => a.names.map((n) => ({ words: a.words, alias: tokens(prepareForAliases(n)) }))).sort((a, b) => b.alias.length - a.alias.length);

/** The international instrument (or well-known case) a query names by a short name: words to find in its name. */
export function findIntlAlias(query: string): string[] | null {
  const words = tokens(prepareForAliases(query));
  for (const a of INTL_TOKENS) {
    const n = a.alias.length;
    for (let i = 0; i + n <= words.length; i++) if (a.alias.every((w, k) => words[i + k] === w)) return a.words;
  }
  return null;
}
