// What readers call the laws they look up most: abbreviations ("CrPC", "PC", "MFLO"), Bangla names and their
// common spellings ("দণ্ডবিধি" / "দন্ডবিধি"), and Bangla written in English letters ("dondobidhi"). A query that
// names one ("302 pc", "ফৌজদারি কার্যবিধি ৪৯৮", "nari o shishu 9") goes to that law and, with a number, to that
// provision. Names are matched as whole words after `prepareForAliases` (lower case, ASCII digits, the dots of
// "Cr.P.C." taken out); a Bangla word may carry a possessive ending ("সংবিধানের", "দণ্ডবিধির").

import { oneLetter } from "./shared.js";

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
  { slug: "police-act-1861", names: ["police act", "police ain", "পুলিশ আইন"] },
  { slug: "dhaka-metropolitan-police-ordinance-1976", names: ["dmp", "dmp ordinance", "dmpo", "dmp act", "dhaka metropolitan police ordinance", "dhaka metropolitan police", "ডিএমপি", "ডিএমপি অধ্যাদেশ", "ডিএমপি আইন", "ঢাকা মহানগরী পুলিশ অধ্যাদেশ", "ঢাকা মহানগর পুলিশ", "ঢাকা মেট্রোপলিটন পুলিশ", "ঢাকা মেট্রোপলিটন পুলিশ অধ্যাদেশ"] },
  { slug: "chittagong-metropolitan-police-ordinance-1978", names: ["cmp", "cmp ordinance", "chittagong metropolitan police ordinance", "chattogram metropolitan police", "সিএমপি", "সিএমপি অধ্যাদেশ"] },
  { slug: "khulna-metropolitan-police-ordinance-1985", names: ["kmp", "kmp ordinance", "khulna metropolitan police ordinance", "কেএমপি", "কেএমপি অধ্যাদেশ"] },
  { slug: "village-courts-act-2006", names: ["village court act", "village courts act", "gram adalat", "gram adalat ain", "gramadalat", "গ্রাম আদালত", "গ্রাম আদালত আইন"] },
  { slug: "local-government-union-parishad-act-2009", names: ["union parishad act", "union porishod", "union porishod ain", "up act", "ইউনিয়ন পরিষদ আইন"] },
  { slug: "local-government-pourashava-act-2009", names: ["pourashava act", "paurashava act", "pouroshova ain", "municipality act", "পৌরসভা আইন"] },
  { slug: "local-government-city-corporation-act-2009", names: ["city corporation act", "city corporation ain", "সিটি কর্পোরেশন আইন", "সিটি করপোরেশন আইন"] },
  { slug: "upazila-parishad-act-1998", names: ["upazila parishad act", "upojela porishod ain", "উপজেলা পরিষদ আইন"] },
  { slug: "zila-parishad-act-2000", names: ["zila parishad act", "jela porishod ain", "জেলা পরিষদ আইন"] },
  { slug: "limitation-act-1908", names: ["limitation act", "limitation", "tamadi ain", "tamadi", "তামাদি আইন", "তামাদি"] },
  { slug: "registration-act-1908", names: ["registration act", "registration ain", "রেজিস্ট্রেশন আইন", "নিবন্ধন আইন"] },
  { slug: "family-courts-ordinance-1985", names: ["family courts ordinance", "family court ordinance", "fco", "পারিবারিক আদালত অধ্যাদেশ"] },
  { slug: "family-courts-act-2023", names: ["family courts act", "family court act", "paribarik adalot", "paribarik adalot ain", "পারিবারিক আদালত আইন"] },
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
  { slug: "women-and-children-repression-prevention-act-2000", names: ["nari o shishu", "nari o shishu nirjatan", "nari o shishu nirjatan daman ain", "nari o shishu nirjaton domon ain", "nari shishu", "nari-o-shishu", "women and children repression prevention act", "নারী ও শিশু নির্যাতন দমন আইন", "নারী ও শিশু নির্যাতন", "নারী ও শিশু", "নারী শিশু"] },
  { slug: "narcotics-control-act-2018", names: ["madok ain", "madokdrobbo niyontron ain", "narcotics control act", "narcotics act", "মাদকদ্রব্য নিয়ন্ত্রণ আইন", "মাদক আইন", "মাদকদ্রব্য আইন"] },
  { slug: "dowry-prohibition-act-2018", names: ["joutuk ain", "joutuk nirodh ain", "dowry prohibition act", "dowry act", "যৌতুক নিরোধ আইন", "যৌতুক আইন"] },
  { slug: "children-act-2013", names: ["children act", "shishu ain", "শিশু আইন"] },
  { slug: "information-and-communication-technology-act-2006", names: ["ict act", "information and communication technology act", "তথ্য ও যোগাযোগ প্রযুক্তি আইন", "আইসিটি আইন"] },
  { slug: "mobile-court-act-2009", names: ["mobile court act", "mobile court ain", "মোবাইল কোর্ট আইন"] },
  { slug: "domestic-violence-prevention-and-protection-act-2010", names: ["domestic violence act", "paribarik sohingsota ain", "পারিবারিক সহিংসতা আইন", "পারিবারিক সহিংসতা"] },
  { slug: "arbitration-act-2001", names: ["arbitration", "arbitration act", "salish ain", "salis ain", "সালিস আইন", "সালিশ আইন"] },
  { slug: "cyber-protection-act-2026", names: ["cyber security act", "cyber act", "cyber suraksha ain", "cyber surokkha ain", "সাইবার সুরক্ষা আইন", "সাইবার নিরাপত্তা আইন"] },
  { slug: "money-loan-court-act-2003", names: ["artha rin adalat ain", "artho rin adalot ain", "money loan court act", "অর্থ ঋণ আদালত আইন", "অর্থঋণ আদালত আইন"] },
  { slug: "anti-terrorism-act-2009", names: ["anti terrorism act", "ata", "sontrash birodhi ain", "সন্ত্রাস বিরোধী আইন", "সন্ত্রাসবিরোধী আইন"] },
  { slug: "money-laundering-prevention-act-2012", names: ["money laundering prevention act", "money laundering act", "mlpa", "মানিলন্ডারিং প্রতিরোধ আইন", "মানি লন্ডারিং প্রতিরোধ আইন"] },
  { slug: "village-courts-act-2006", names: ["village courts act", "village court act", "gram adalot ain", "gram adalat ain", "গ্রাম আদালত আইন"] },
  { slug: "speedy-trial-tribunal-act-2002", names: ["speedy trial tribunal act", "druto bichar ain", "দ্রুত বিচার ট্রাইব্যুনাল আইন", "দ্রুত বিচার আইন"] },
  { slug: "prevention-and-suppression-of-human-trafficking-and-migrant-smuggling-2026", names: ["human trafficking act", "manob pachar ain", "মানব পাচার আইন"] },
  { slug: "pornography-control-act-2012", names: ["pornography control act", "pornography act", "পর্নোগ্রাফি নিয়ন্ত্রণ আইন", "পর্নোগ্রাফি আইন"] },
  { slug: "consumer-rights-protection-act-2009", names: ["consumer rights protection act", "consumer rights act", "vokta odhikar ain", "ভোক্তা অধিকার সংরক্ষণ আইন", "ভোক্তা অধিকার আইন"] },
  { slug: "value-added-tax-and-supplementary-duty-act-2012", names: ["vat act", "vat and supplementary duty act", "মূসক আইন", "ভ্যাট আইন", "মূল্য সংযোজন কর আইন"] },
  { slug: "bangladesh-environment-conservation-act-1995", names: ["environment conservation act", "environment act", "পরিবেশ সংরক্ষণ আইন"] },
  { slug: "anti-corruption-commission-act-2004", names: ["acc act", "anti corruption commission act", "দুদক আইন", "দুর্নীতি দমন কমিশন আইন"] },
  { slug: "acid-control-act-2002", names: ["acid control act", "এসিড নিয়ন্ত্রণ আইন"] },
  { slug: "companies-act-1994", names: ["companies act", "company act", "company law", "company", "companies", "কোম্পানি আইন", "কোম্পানী আইন"] },
];

// Bangla possessive / locative endings a law's name takes in a sentence: "দণ্ডবিধির", "সংবিধানের", "আইনে"
const BN_ENDINGS = ["", "র", "ের", "এর", "ে", "য়"];

/** Lower case, ASCII digits, the dots of "Cr.P.C." / "c.p.c." taken out (but not of "s.302" or "o.39"). */
export function prepareForAliases(query: string): string {
  return oneLetter(query)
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

/** Edit distance between two words, two swapped letters counting as one mistake ("contrcat"), stopping early past
 * `max` (enough for "did they mean"). */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j]!, before[j - 2]! + 1);
      best = Math.min(best, cur[j]!);
    }
    if (best > max) return max + 1;
    before = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

/** How many typing mistakes a word of this length may carry and still be taken for the name: none in short words
 * (abbreviations, "act"), one from five letters ("pennal", "evidance"), two from nine ("dondobidi" is one). */
export const typosAllowed = (word: string) => (word.length >= 9 ? 2 : word.length >= 5 ? 1 : 0);

const exactWord = (word: string, alias: string, last: boolean) =>
  word === alias || (last && /[\u0980-\u09ff]/.test(alias) && BN_ENDINGS.some((e) => e && word === alias + e));
// A four-letter name ("udhr", "crpc") takes one slip when the word typed is longer ("udhrr", "crpcc")
const slipsFor = (word: string, alias: string) => typosAllowed(alias) || (alias.length >= 4 && word.length > alias.length ? 1 : 0);
const nearWord = (word: string, alias: string, last: boolean) =>
  exactWord(word, alias, last) || (slipsFor(word, alias) > 0 && /^\p{L}+$/u.test(word) && editDistance(word, alias, slipsFor(word, alias)) <= slipsFor(word, alias));

/** Words of a query that may be misspellings: letters only, long enough to carry a slip, not already a name. The
 * caller checks which of them are real words (found in the laws' texts) — "power" is, so it isn't taken for "dower"
 * — and passes the rest as `misspelt`. */
export function slipCandidates(query: string): string[] {
  const names = new Set([...ALIAS_TOKENS, ...TOPIC_TOKENS, ...INTL_TOKENS.map((t) => ({ words: t.alias }))].flatMap((a) => a.words));
  return [...new Set(tokens(prepareForAliases(query)).filter((w) => w.length >= 4 && /^\p{L}+$/u.test(w) && !names.has(w)))];
}

const nearIf = (misspelt: Set<string>) => (word: string, alias: string, last: boolean) => exactWord(word, alias, last) || (misspelt.has(word) && nearWord(word, alias, last));

function findIn<T extends { words: string[] }>(list: T[], words: string[], match: (w: string, a: string, last: boolean) => boolean) {
  for (const alias of list) {
    const n = alias.words.length;
    for (let i = 0; i + n <= words.length; i++) {
      if (alias.words.every((w, k) => match(words[i + k]!, w, k === n - 1))) return { alias, i, n };
    }
  }
  return null;
}

/** The law a query names by one of its common names, and the query without that name. The longest name wins, so
 * "evidence act" beats "evidence"; short abbreviations only count as whole words; a longer name may carry a typing
 * mistake ("pennal code", "evidance act") when nothing matches exactly. */
export function findLawAlias(query: string, misspelt: Set<string> = new Set()): { slug: string; rest: string; corrected: boolean } | null {
  const words = tokens(prepareForAliases(query));
  const exact = findIn(ALIAS_TOKENS, words, exactWord);
  const found = exact ?? (misspelt.size ? findIn(ALIAS_TOKENS, words, nearIf(misspelt)) : null);
  if (!found) return null;
  const { alias, i, n } = found;
  return { slug: alias.slug, rest: [...words.slice(0, i), ...words.slice(i + n)].join(" "), corrected: !exact };
}

/* ------------------------------------------------------------------ topics */

export interface TopicTarget {
  slug: string;
  /** A section ("302"), an Order ("o:39") or a Rule ("39.1"), as parseQuery names them. */
  n: string;
}

// What readers type when they know the subject, not the number: the provisions a lawyer would open first. Phrases
// are matched as whole words (with the same typing allowance as law names); the first target leads.
export const TOPICS: { names: string[]; targets: TopicTarget[] }[] = [
  { names: ["murder", "punishment for murder", "khun", "hottya", "হত্যা", "খুন", "হত্যার শাস্তি"], targets: [{ slug: "penal-code-1860", n: "302" }, { slug: "penal-code-1860", n: "300" }, { slug: "penal-code-1860", n: "299" }, { slug: "penal-code-1860", n: "304" }] },
  { names: ["culpable homicide"], targets: [{ slug: "penal-code-1860", n: "299" }, { slug: "penal-code-1860", n: "304" }, { slug: "penal-code-1860", n: "300" }] },
  { names: ["common intention"], targets: [{ slug: "penal-code-1860", n: "34" }, { slug: "penal-code-1860", n: "149" }] },
  { names: ["theft", "churi", "চুরি"], targets: [{ slug: "penal-code-1860", n: "378" }, { slug: "penal-code-1860", n: "379" }, { slug: "penal-code-1860", n: "380" }] },
  { names: ["robbery", "dacoity", "dakati", "ডাকাতি", "দস্যুতা"], targets: [{ slug: "penal-code-1860", n: "390" }, { slug: "penal-code-1860", n: "391" }, { slug: "penal-code-1860", n: "392" }, { slug: "penal-code-1860", n: "395" }] },
  { names: ["cheating", "fraud", "protarona", "প্রতারণা"], targets: [{ slug: "penal-code-1860", n: "415" }, { slug: "penal-code-1860", n: "420" }, { slug: "penal-code-1860", n: "417" }] },
  { names: ["criminal breach of trust", "breach of trust", "অপরাধমূলক বিশ্বাসভঙ্গ"], targets: [{ slug: "penal-code-1860", n: "405" }, { slug: "penal-code-1860", n: "406" }, { slug: "penal-code-1860", n: "409" }] },
  { names: ["defamation", "manohani", "মানহানি"], targets: [{ slug: "penal-code-1860", n: "499" }, { slug: "penal-code-1860", n: "500" }] },
  { names: ["hurt", "grievous hurt", "assault", "আঘাত", "গুরুতর আঘাত"], targets: [{ slug: "penal-code-1860", n: "319" }, { slug: "penal-code-1860", n: "320" }, { slug: "penal-code-1860", n: "323" }, { slug: "penal-code-1860", n: "325" }, { slug: "penal-code-1860", n: "351" }] },
  { names: ["criminal intimidation", "threat", "humki", "হুমকি", "ভয়ভীতি"], targets: [{ slug: "penal-code-1860", n: "503" }, { slug: "penal-code-1860", n: "506" }] },
  { names: ["kidnapping", "abduction", "opohoron", "অপহরণ"], targets: [{ slug: "penal-code-1860", n: "359" }, { slug: "penal-code-1860", n: "362" }, { slug: "penal-code-1860", n: "364" }, { slug: "women-and-children-repression-prevention-act-2000", n: "7" }] },
  { names: ["rape", "dhorshon", "ধর্ষণ"], targets: [{ slug: "women-and-children-repression-prevention-act-2000", n: "9" }, { slug: "penal-code-1860", n: "375" }, { slug: "penal-code-1860", n: "376" }] },
  { names: ["sexual harassment", "jouno hoyrani", "যৌন হয়রানি", "যৌন নিপীড়ন"], targets: [{ slug: "women-and-children-repression-prevention-act-2000", n: "10" }, { slug: "penal-code-1860", n: "509" }] },
  { names: ["dowry", "joutuk", "যৌতুক"], targets: [{ slug: "dowry-prohibition-act-2018", n: "3" }, { slug: "women-and-children-repression-prevention-act-2000", n: "11" }] },
  { names: ["self defence", "self defense", "private defence", "atmorokkha", "আত্মরক্ষা"], targets: [{ slug: "penal-code-1860", n: "96" }, { slug: "penal-code-1860", n: "97" }, { slug: "penal-code-1860", n: "100" }] },
  { names: ["bail", "jamin", "জামিন"], targets: [{ slug: "crpc-1898", n: "496" }, { slug: "crpc-1898", n: "497" }, { slug: "crpc-1898", n: "498" }] },
  { names: ["anticipatory bail", "agam jamin", "আগাম জামিন"], targets: [{ slug: "crpc-1898", n: "498" }, { slug: "crpc-1898", n: "497" }] },
  { names: ["non bailable", "non bailable offence", "জামিন অযোগ্য"], targets: [{ slug: "crpc-1898", n: "497" }] },
  { names: ["fir", "first information report", "ejahar", "এজাহার"], targets: [{ slug: "crpc-1898", n: "154" }, { slug: "crpc-1898", n: "155" }, { slug: "crpc-1898", n: "156" }] },
  { names: ["remand", "rimand", "রিমান্ড"], targets: [{ slug: "crpc-1898", n: "167" }] },
  { names: ["arrest without warrant", "warrant chara grephtar", "পরোয়ানা ছাড়া গ্রেফতার"], targets: [{ slug: "crpc-1898", n: "54" }] },
  { names: ["confession", "confessional statement", "sikarokti", "স্বীকারোক্তি"], targets: [{ slug: "crpc-1898", n: "164" }, { slug: "crpc-1898", n: "364" }, { slug: "evidence-act-1872", n: "24" }, { slug: "evidence-act-1872", n: "25" }, { slug: "evidence-act-1872", n: "26" }] },
  { names: ["charge sheet", "police report", "চার্জশিট", "অভিযোগপত্র"], targets: [{ slug: "crpc-1898", n: "173" }] },
  { names: ["cognizance", "আমলে গ্রহণ"], targets: [{ slug: "crpc-1898", n: "190" }, { slug: "crpc-1898", n: "200" }] },
  { names: ["quashing", "quash", "inherent power high court", "বাতিল"], targets: [{ slug: "crpc-1898", n: "561A" }] },
  { names: ["criminal revision"], targets: [{ slug: "crpc-1898", n: "435" }, { slug: "crpc-1898", n: "439" }, { slug: "crpc-1898", n: "439A" }] },
  { names: ["section 144", "public nuisance order"], targets: [{ slug: "crpc-1898", n: "144" }] },
  { names: ["inherent power", "inherent powers", "সহজাত ক্ষমতা", "অন্তর্নিহিত ক্ষমতা"], targets: [{ slug: "cpc-1908", n: "151" }, { slug: "crpc-1898", n: "561A" }] },
  { names: ["temporary injunction", "interim injunction", "অস্থায়ী নিষেধাজ্ঞা", "অস্থায়ী নিষেধাজ্ঞা"], targets: [{ slug: "cpc-1908", n: "39.1" }, { slug: "cpc-1908", n: "39.2" }, { slug: "cpc-1908", n: "94" }] },
  { names: ["injunction", "nishedhaggya", "নিষেধাজ্ঞা"], targets: [{ slug: "cpc-1908", n: "39.1" }, { slug: "specific-relief-act-1877", n: "54" }, { slug: "specific-relief-act-1877", n: "52" }] },
  { names: ["permanent injunction", "perpetual injunction", "চিরস্থায়ী নিষেধাজ্ঞা"], targets: [{ slug: "specific-relief-act-1877", n: "54" }, { slug: "specific-relief-act-1877", n: "53" }] },
  { names: ["specific performance", "chukti probolon", "চুক্তি প্রবলন", "সুনির্দিষ্ট কার্যসম্পাদন"], targets: [{ slug: "specific-relief-act-1877", n: "12" }, { slug: "specific-relief-act-1877", n: "21" }] },
  { names: ["declaratory suit", "declaration of title", "ঘোষণামূলক মোকদ্দমা", "স্বত্ব ঘোষণা"], targets: [{ slug: "specific-relief-act-1877", n: "42" }] },
  { names: ["recovery of possession", "দখল পুনরুদ্ধার"], targets: [{ slug: "specific-relief-act-1877", n: "8" }, { slug: "specific-relief-act-1877", n: "9" }] },
  { names: ["res judicata", "রেস জুডিকাটা", "পূর্ব বিচারিত"], targets: [{ slug: "cpc-1908", n: "11" }] },
  { names: ["res sub judice", "stay of suit"], targets: [{ slug: "cpc-1908", n: "10" }] },
  { names: ["rejection of plaint", "plaint rejection", "আরজি খারিজ"], targets: [{ slug: "cpc-1908", n: "7.11" }] },
  { names: ["plaint", "আরজি"], targets: [{ slug: "cpc-1908", n: "o:7" }] },
  { names: ["written statement", "লিখিত জবাব"], targets: [{ slug: "cpc-1908", n: "o:8" }] },
  { names: ["amendment of pleadings", "amendment of plaint", "আরজি সংশোধন"], targets: [{ slug: "cpc-1908", n: "6.17" }] },
  { names: ["ex parte", "একতরফা"], targets: [{ slug: "cpc-1908", n: "9.13" }, { slug: "cpc-1908", n: "9.6" }] },
  { names: ["restoration of suit", "dismissal for default", "মোকদ্দমা পুনরুজ্জীবন"], targets: [{ slug: "cpc-1908", n: "9.9" }, { slug: "cpc-1908", n: "9.8" }] },
  { names: ["withdrawal of suit", "মোকদ্দমা প্রত্যাহার"], targets: [{ slug: "cpc-1908", n: "23.1" }] },
  { names: ["execution of decree", "execution", "ডিক্রি জারি", "জারি মামলা"], targets: [{ slug: "cpc-1908", n: "o:21" }, { slug: "cpc-1908", n: "38" }, { slug: "cpc-1908", n: "47" }] },
  { names: ["civil appeal", "first appeal", "আপিল"], targets: [{ slug: "cpc-1908", n: "96" }, { slug: "cpc-1908", n: "o:41" }] },
  { names: ["review", "রিভিউ", "পুনর্বিবেচনা"], targets: [{ slug: "cpc-1908", n: "114" }, { slug: "cpc-1908", n: "o:47" }] },
  { names: ["civil revision", "revision", "রিভিশন"], targets: [{ slug: "cpc-1908", n: "115" }, { slug: "crpc-1898", n: "439" }] },
  { names: ["notice to government", "section 80 notice"], targets: [{ slug: "cpc-1908", n: "80" }] },
  { names: ["restitution", "প্রত্যর্পণ"], targets: [{ slug: "cpc-1908", n: "144" }] },
  { names: ["jurisdiction of civil court", "civil court jurisdiction", "দেওয়ানী আদালতের এখতিয়ার"], targets: [{ slug: "cpc-1908", n: "9" }] },
  { names: ["condonation of delay", "delay condonation", "বিলম্ব মওকুফ"], targets: [{ slug: "limitation-act-1908", n: "5" }] },
  { names: ["adverse possession", "বিরুদ্ধ দখল"], targets: [{ slug: "limitation-act-1908", n: "28" }] },
  { names: ["burden of proof", "প্রমাণের দায়"], targets: [{ slug: "evidence-act-1872", n: "101" }, { slug: "evidence-act-1872", n: "102" }, { slug: "evidence-act-1872", n: "103" }] },
  { names: ["expert opinion", "expert evidence", "বিশেষজ্ঞের মতামত"], targets: [{ slug: "evidence-act-1872", n: "45" }] },
  { names: ["dying declaration", "মৃত্যুকালীন জবানবন্দি"], targets: [{ slug: "evidence-act-1872", n: "32" }] },
  { names: ["presumption", "অনুমান"], targets: [{ slug: "evidence-act-1872", n: "114" }] },
  { names: ["cheque dishonour", "cheque dishonor", "dishonour of cheque", "check dishonor", "cheque bounce", "চেক ডিজঅনার", "চেক প্রত্যাখ্যান"], targets: [{ slug: "negotiable-instruments-act-1881", n: "138" }, { slug: "negotiable-instruments-act-1881", n: "141" }] },
  { names: ["divorce", "talaq", "talak", "তালাক"], targets: [{ slug: "muslim-family-laws-ordinance-1961", n: "7" }] },
  { names: ["polygamy", "second marriage", "dwitio biye", "দ্বিতীয় বিবাহ", "বহুবিবাহ"], targets: [{ slug: "muslim-family-laws-ordinance-1961", n: "6" }] },
  { names: ["maintenance", "khorposh", "খোরপোষ", "ভরণপোষণ"], targets: [{ slug: "muslim-family-laws-ordinance-1961", n: "9" }] },
  { names: ["dower", "denmohor", "mohor", "দেনমোহর", "মোহরানা"], targets: [{ slug: "muslim-family-laws-ordinance-1961", n: "10" }] },
  { names: ["writ", "writ petition", "রিট"], targets: [{ slug: "constitution-1972", n: "102" }] },
  { names: ["fundamental rights", "moulik odhikar", "মৌলিক অধিকার"], targets: [{ slug: "constitution-1972", n: "26" }, { slug: "constitution-1972", n: "27" }, { slug: "constitution-1972", n: "31" }, { slug: "constitution-1972", n: "32" }, { slug: "constitution-1972", n: "44" }] },
  { names: ["equality before law", "আইনের দৃষ্টিতে সমতা"], targets: [{ slug: "constitution-1972", n: "27" }] },
  { names: ["right to life", "জীবনের অধিকার"], targets: [{ slug: "constitution-1972", n: "32" }] },
  { names: ["freedom of speech", "freedom of expression", "বাকস্বাধীনতা", "চিন্তা ও বাক্‌স্বাধীনতা"], targets: [{ slug: "constitution-1972", n: "39" }] },
  { names: ["termination", "dismissal from service", "চাকরি থেকে অপসারণ", "ছাঁটাই"], targets: [{ slug: "labour-act-2006", n: "26" }, { slug: "labour-act-2006", n: "20" }, { slug: "labour-act-2006", n: "23" }] },
  { names: ["consideration", "free consent", "valid contract", "বৈধ চুক্তি"], targets: [{ slug: "contract-act-1872", n: "10" }, { slug: "contract-act-1872", n: "2" }] },
  { names: ["part performance", "আংশিক সম্পাদন"], targets: [{ slug: "transfer-of-property-act-1882", n: "53A" }] },
  { names: ["sale of immovable property", "স্থাবর সম্পত্তি বিক্রয়"], targets: [{ slug: "transfer-of-property-act-1882", n: "54" }] },
  { names: ["mortgage", "বন্ধক"], targets: [{ slug: "transfer-of-property-act-1882", n: "58" }] },
  { names: ["lease", "ইজারা"], targets: [{ slug: "transfer-of-property-act-1882", n: "105" }] },
  { names: ["gift", "heba", "hiba", "হেবা", "দান"], targets: [{ slug: "transfer-of-property-act-1882", n: "122" }] },
  { names: ["pre emption", "preemption", "ogrokroy", "অগ্রক্রয়"], targets: [{ slug: "state-acquisition-and-tenancy-act-1950", n: "96" }] },
  { names: ["compulsory registration", "documents to be registered", "বাধ্যতামূলক রেজিস্ট্রেশন"], targets: [{ slug: "registration-act-1908", n: "17" }] },
];

// Small words a subject is typed with or without ("rejection of plaint", "law of evidence")
const TOPIC_FILLER = new Set(["of", "the", "a", "an", "for", "law", "section", "ধারা", "আইন"]);
const TOPIC_TOKENS = TOPICS.flatMap((t) => t.names.map((n) => ({ targets: t.targets, words: tokens(prepareForAliases(n)).filter((w) => !TOPIC_FILLER.has(w)) }))).sort(
  (a, b) => b.words.length - a.words.length,
);

/** The provisions a query names by subject ("murder", "আগাম জামিন", "cheque dishonour"): only when the subject is
 * most of what was typed, so "murder case 2019" or a sentence about it searches as usual. */
export function findTopic(query: string, misspelt: Set<string> = new Set()): TopicTarget[] | null {
  const words = tokens(prepareForAliases(query)).filter((w) => !TOPIC_FILLER.has(w));
  if (!words.length || words.length > 4) return null;
  const found = findIn(TOPIC_TOKENS, words, exactWord) ?? (misspelt.size ? findIn(TOPIC_TOKENS, words, nearIf(misspelt)) : null);
  if (!found || found.n < words.length - 1) return null;
  return found.alias.targets;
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
export function findIntlAlias(query: string, misspelt: Set<string> = new Set()): string[] | null {
  const words = tokens(prepareForAliases(query));
  for (const a of INTL_TOKENS) {
    const n = a.alias.length;
    for (let i = 0; i + n <= words.length; i++) if (a.alias.every((w, k) => words[i + k] === w)) return a.words;
  }
  for (const a of INTL_TOKENS) {
    const n = a.alias.length;
    for (let i = 0; i + n <= words.length; i++) if (a.alias.every((w, k) => nearIf(misspelt)(words[i + k]!, w, false))) return a.words;
  }
  return null;
}

// A whole subject typed on its own ("land law", "ভূমি আইন", "jomir ain"): the reader wants every law of that
// subject, not the few whose title happens to hold the word
const SUBJECT_NAMES: { subject: string; names: string[] }[] = [
  {
    subject: "land",
    names: ["land", "lands", "land law", "land laws", "land related", "land related laws", "bhumi", "bhumi ain", "vumi", "vumi ain", "bhoomi", "jomi", "jomir", "jomi ain", "jomir ain", "ভূমি", "ভূমির", "ভুমি", "জমি", "জমির", "ভূমি আইন", "ভূমি সংক্রান্ত", "ভূমি বিষয়ক", "জমি সংক্রান্ত", "জমির আইন", "ভূমি আইনসমূহ"],
  },
];
// Words a subject is asked for with or without: "all land laws", "bangladesh er jomir ain", "ভূমি সংক্রান্ত সকল আইন"
const SUBJECT_FILLER = new Set(["the", "all", "every", "of", "in", "bangladesh", "bd", "law", "laws", "act", "acts", "ain", "aine", "related", "list", "er", "সব", "সকল", "সমস্ত", "আইন", "আইনসমূহ", "আইনগুলো", "সমূহ", "বাংলাদেশের", "সংক্রান্ত", "বিষয়ক", "তালিকা"].map(oneLetter));
const SUBJECT_WORDS = new Map(SUBJECT_NAMES.flatMap((s) => s.names.flatMap((n) => tokens(prepareForAliases(n)).filter((w) => !SUBJECT_FILLER.has(w)).map((w) => [w, s.subject] as const))));

/** The subject a query names and nothing else ("land law", "ভূমি আইন", "all land laws" → "land"), or null. */
export function findSubject(query: string): string | null {
  const words = tokens(prepareForAliases(query)).filter((w) => !SUBJECT_FILLER.has(w));
  if (!words.length || words.length > 2) return null;
  const subjects = new Set(words.map((w) => SUBJECT_WORDS.get(w) ?? null));
  return subjects.size === 1 && !subjects.has(null) ? [...subjects][0]! : null;
}
