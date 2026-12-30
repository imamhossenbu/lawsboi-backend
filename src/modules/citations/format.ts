import type { Lang, Text } from "../catalogue/shared.js";

// How a judgment or a law is cited, in three forms: as it is written in a plaint or petition ("court"), as a paper or
// thesis cites it after OSCOLA ("academic", always in English), and with every detail on record ("full"). Pure text;
// the academic form marks a case's name with *asterisks* for the files, which plain() takes off.

export const STYLES = ["court", "academic", "full"] as const;
export type Style = (typeof STYLES)[number];

export interface CaseSource {
  kind: "case";
  /** Empty for the few reports that give no parties. */
  title: string;
  citation: string;
  caseNo: string;
  court: "AD" | "HCD";
  /** The judgment's date (YYYY-MM-DD); null when only its year is known. */
  date: string | null;
  author: string | null;
  path: string;
}

export interface LawSource {
  kind: "law";
  title: Text;
  actNo: Text;
  provision: { kind: "section" | "article" | "order" | "schedule"; n: string; label: Text; title: Text } | null;
  path: string;
}

export type Source = CaseSource | LawSource;

const COURT: Record<CaseSource["court"], Text> = {
  AD: { en: "Appellate Division", bn: "আপিল বিভাগ" },
  HCD: { en: "High Court Division", bn: "হাইকোর্ট বিভাগ" },
};

const bnDigits = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!);
const flat = (s: string) => s.replace(/[*\r\n]+/g, " ").replace(/\s+/g, " ").trim();
const lines = (parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

/** 2024-06-10 → 10.06.2024 (১০.০৬.২০২৪), as orders and petitions write dates. */
function dotted(date: string, lang: Lang) {
  const [y, m, d] = date.split("-");
  const out = `${d}.${m}.${y}`;
  return lang === "bn" ? bnDigits(out) : out;
}

/** 10 June 2024, ১০ জুন ২০২৪ (without the comma Bangla dates get by default, which would read as one more part). */
const longDate = (date: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)).replace(",", "");

/** OSCOLA drops the full stops of abbreviations: "Md. A.B. Karim v. The State" → "Md AB Karim v The State". */
export const unstopped = (s: string) =>
  s
    .replace(/(?<![\p{L}])(\p{Lu})\.(?=\p{Lu}(?:\.|(?!\p{L})))/gu, "$1")
    .replace(/\.(?=[\p{L}\p{N}])/gu, " ")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Only the Supreme Court's own bulletin (SCOB) gives a reported citation here; the rest are cited by case number. */
const reported = (c: CaseSource) => /\bSCOB\b/.test(c.citation);

function caseCitation(c: CaseSource, style: Style, lang: Lang, site: string) {
  const title = flat(c.title);
  const caseNo = flat(c.caseNo);
  const court = COURT[c.court];
  // "Md. Rezaul Hasan,, J" and "Syed Refaat Ahmed, J." as some reports print them
  const author = c.author && flat(c.author).replace(/,(\s*,)+/g, ",").replace(/\.$/, "");
  if (style === "academic") {
    const name = title && `*${unstopped(title)}*`;
    if (reported(c)) return name ? `${name} ${flat(c.citation)}` : lines([unstopped(caseNo), flat(c.citation)]);
    return `${lines([name, unstopped(caseNo)])} (${lines([court.en, c.date && longDate(c.date, "en")])})`;
  }
  if (style === "court") {
    if (reported(c)) return lines([title || caseNo, flat(c.citation)]);
    const dated = c.date && (lang === "bn" ? `রায়ের তারিখ ${dotted(c.date, lang)}` : `judgment dated ${dotted(c.date, lang)}`);
    return lines([title, `${caseNo} (${court[lang]})`, dated]);
  }
  return `${lines([
    title,
    reported(c) && flat(c.citation),
    caseNo,
    lang === "bn" ? `বাংলাদেশ সুপ্রীম কোর্ট, ${court.bn}` : `Supreme Court of Bangladesh, ${court.en}`,
    c.date && (lang === "bn" ? `রায়ের তারিখ ${longDate(c.date, lang)}` : `judgment dated ${longDate(c.date, lang)}`),
    author && (lang === "bn" ? `রায় লিখেছেন ${author}` : `per ${author}`),
  ])}. ${link(c.path, lang, site)}`;
}

/** OSCOLA's short words for a part of a law. */
const PINPOINT = { section: "s", article: "art", order: "Order", schedule: "" } as const;

function lawCitation(l: LawSource, style: Style, lang: Lang, site: string) {
  const p = l.provision;
  if (style === "academic") {
    // "The Penal Code, 1860" → "Penal Code 1860"
    const name = flat(l.title.en).replace(/^The\s+/i, "").replace(/,\s*(?=[\d০-৯]{4}\b|[\d০-৯]{4})/, " ");
    if (!p) return name;
    return `${name}, ${p.kind === "schedule" ? p.label.en : `${PINPOINT[p.kind]} ${p.kind === "order" ? p.label.en.replace(/^Order\s+/, "") : p.n}`}`;
  }
  const name = flat(l.title[lang]);
  const label = p && (lang === "bn" ? p.label.bn : p.kind === "section" || p.kind === "article" ? p.label.en.toLowerCase() : p.label.en);
  if (style === "court") return lines([name, label]);
  const actNo = flat(l.actNo[lang]);
  const heading = p && flat(p.title[lang]);
  return `${lines([actNo ? `${name} (${actNo})` : name, label && (heading ? `${label} (${heading})` : label)])}. ${link(l.path, lang, site)}`;
}

const link = (path: string, lang: Lang, site: string) => `${site.replace(/\/$/, "")}${lang === "bn" ? "/bn" : ""}${path}`;

/** One source's citation in a form; `site` is the reader site's address, for the full form's link. */
export const cite = (s: Source, style: Style, lang: Lang, site: string) => (s.kind === "case" ? caseCitation(s, style, lang, site) : lawCitation(s, style, lang, site));

/** The citation without the marks for italics, for the screen and the clipboard. */
export const plain = (citation: string) => citation.replace(/\*/g, "");

/** A numbered list for the file, judgments and laws under their own headings when it holds both. */
export function listMarkdown(sources: Source[], style: Style, lang: Lang, site: string) {
  const groups = [
    { head: lang === "bn" ? "মামলার রায়" : "Cases", items: sources.filter((s) => s.kind === "case") },
    { head: lang === "bn" ? "আইন" : "Legislation", items: sources.filter((s) => s.kind === "law") },
  ].filter((g) => g.items.length);
  const n = (i: number) => (lang === "bn" ? bnDigits(String(i)) : String(i));
  const body = groups.map((g) => [...(groups.length > 1 ? [`## ${g.head}`, ""] : []), ...g.items.map((s, i) => `${n(i + 1)}. ${cite(s, style, lang, site)}`)].join("\n"));
  return [`# ${lang === "bn" ? "উদ্ধৃতি তালিকা" : "Table of citations"}`, ...body].join("\n\n");
}
