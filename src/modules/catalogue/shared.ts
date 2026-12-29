import type { Tables } from "../../types/database.js";
import { REPEALED_BY } from "./repealed-by.js";

// Pieces every catalogue route shares: the bilingual shapes the reader site renders, the mapping from database
// rows to those shapes, query helpers the Postgres-side search needs, and labels for provisions.

export type Text = { en: string; bn: string };
export type Lang = "en" | "bn";
/** `head`: a heading inside a schedule. `row`: one row of a schedule's table, with its cells (`head: true` on the row of
 * column names); `text` is the row as plain text, for search and Lexi. */
export type Block = { kind: "para" | "clause" | "tail" | "head" | "row"; mark?: string; text: string; cells?: string[]; head?: boolean; notes?: number[] };

export type LawRowDb = Tables<"laws">;
export type LawPartDb = Tables<"law_parts">;
export type LawSectionDb = Tables<"law_sections">;
export type LawOrderDb = Tables<"law_orders">;
export type LawRuleDb = Tables<"law_rules">;
export type JudgmentDb = Tables<"judgments">;
export type JudgmentLawDb = Tables<"judgment_laws">;

/** Both languages of an editorial string; the enacted language stands in where no translation exists. */
export const text = (en: string, bn: string | null | undefined): Text => ({ en, bn: bn ?? en });

/** The database keeps `in_force`; the apps say `in-force`. */
export const statusOut = (s: string) => (s === "repealed" ? "repealed" : "in-force");
export const statusIn = (s: string) => (s === "repealed" ? "repealed" : "in_force");

export type LawType = "constitution" | "act" | "ordinance" | "po";
export type LawStatus = "in-force" | "repealed";

/** A law as the catalogue lists it: the reader's LawRecord, with both languages. */
export interface LawRecord {
  slug: string;
  bdlawsId: number | null;
  title: Text;
  /** The name people search by ("Speedy Trial Act, 2002" / "দ্রুত বিচার আইন, ২০০২"); absent when none is set. */
  shortName?: Text;
  description: Text;
  actNo: Text;
  year: number;
  type: LawType;
  status: LawStatus;
  subject: string;
  /** Number of sections (or articles); 0 when the text isn't imported. */
  sections: number;
  unit: "sections" | "articles";
  /** Orders in its First Schedule (the CPC); absent otherwise. */
  orders?: number;
  /** Enacted in Bangla: its text is the Bangla as published. */
  language?: "bn";
  /** Hand-written on the reader site: featured, with Bangla titles. */
  curated: boolean;
  views: number;
  published: boolean;
  longTitle: string;
  preamble: string;
  date: string;
  updatedAt: string;
}

export function lawRecordOf(l: LawRowDb, orders?: number): LawRecord {
  return {
    slug: l.slug,
    bdlawsId: l.bdlaws_id,
    title: text(l.title, l.title_bn),
    ...(l.short_name || l.short_name_bn ? { shortName: text(l.short_name || l.short_name_bn!, l.short_name_bn || l.short_name) } : {}),
    description: text(l.description, l.description_bn),
    actNo: text(l.act_no, l.act_no_bn),
    year: l.year,
    type: l.type as LawType,
    status: statusOut(l.status),
    subject: l.subject,
    sections: l.section_count,
    unit: l.unit as "sections" | "articles",
    ...(orders ? { orders } : {}),
    ...(l.language === "bn" ? { language: "bn" as const } : {}),
    curated: l.curated,
    views: Number(l.views),
    published: l.published,
    longTitle: l.long_title,
    preamble: l.preamble,
    date: l.enacted_on,
    updatedAt: l.updated_at,
  };
}

export const blocksOf = (value: unknown): Block[] => (Array.isArray(value) ? (value as Block[]) : []);
export const stringsOf = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);

/** A section's translation as stored: { t?, b?, f? } — heading, one string per block, one per footnote. */
export interface StoredTranslation {
  t?: string;
  b?: string[];
  f?: string[];
  explanation?: string;
}
export const translationOf = (value: unknown): StoredTranslation | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as StoredTranslation) : null;

/* ----------------------------------------------------------------- search */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
/** Bangla numerals become ASCII so "ধারা ১৫১" and "section 151" meet. */
export const latinDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** য়, ড় and ঢ় as one character each, so a word is one word however it was typed: many keyboards write the letter and its dot apart. */
export const oneLetter = (s: string) => s.replace(/\u09AF\u09BC/g, "\u09DF").replace(/\u09A1\u09BC/g, "\u09DC").replace(/\u09A2\u09BC/g, "\u09DD");

/** The same letters with their dot apart. The laws are stored the first way and the judgments mostly this one, so a
 * search asks for both. */
const twoLetters = (s: string) => s.replace(/\u09DF/g, "\u09AF\u09BC").replace(/\u09DC/g, "\u09A1\u09BC").replace(/\u09DD/g, "\u09A2\u09BC");

/** Lower-case, ASCII digits, one spelling of each Bangla letter, collapsed spaces. */
export const normalize = (s: string) => latinDigits(oneLetter(s)).toLowerCase().replace(/\s+/g, " ").trim();

const SECTION = /(?:section|sec\.?|s\.|ধারা|article|art\.|অনুচ্ছেদ)\s*(\d+[a-z]?)/i;
// "order 39 rule 1", "O.XXXIX r.1", "o 39 r 1", "o39r1", "আদেশ ৩৯ বিধি ১"
const ORDER_RULE = /(?<![\p{L}\p{N}])(?:order|o\.?|আদেশ)\s*([ivxl]+a?|\d{1,3}a?)\s*,?\s*(?:rule|r\.?|বিধি)\s*(\d+[a-z]?)/iu;
const ORDER = /(?<![\p{L}\p{N}])(?:order|o\.?|আদেশ)\s*([ivxl]+a?|\d{1,3}a?)(?![\p{L}\p{N}])/iu;
const BARE_NUMBER = /^\d+[a-z]?$/i;
/** A section / Article number inside a longer query: up to three digits, maybe a letter ("299", "54a"). */
const PROVISION_NUMBER = /^\d{1,3}[a-z]?$/i;

export interface NamedProvisions {
  /** "151", "39.1" (order.rule), "o:39" (an Order) — lower-case, as hits list their numbers. */
  numbers: string[];
  /** The query with the provision phrases taken out: what's left to match as words. */
  words: string[];
}

/** Which provisions a query names ("section 151", "o.39 r.1", a bare "420") and the words around them. */
export function parseQuery(query: string): NamedProvisions {
  const q = normalize(query);
  const numbers: string[] = [];
  const rule = q.match(ORDER_RULE);
  if (rule) numbers.push(`${rule[1]}.${rule[2]}`.toLowerCase());
  else {
    // An Order on its own is "o:39" (or "o:xxxix"), so it isn't taken for Section 39
    const order = q.match(ORDER);
    if (order) numbers.push(`o:${order[1]!.toLowerCase()}`);
  }
  const section = q.match(SECTION);
  if (section) numbers.push(section[1]!.toLowerCase());
  // A bare number names a provision; it isn't a word to search texts for
  if (BARE_NUMBER.test(q)) return { numbers: [q], words: [] };
  let words = q
    .replace(ORDER_RULE, " ")
    .replace(ORDER, " ")
    .replace(SECTION, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 || /^\d$/.test(w));
  // "299 penal code", "penal code 302": a short number beside a law's name is a section, not a word to find in
  // texts (which turned up whatever section cites "section 299 of the Penal Code"). Four digits stay a year.
  if (!numbers.length) {
    const bare = words.filter((w) => PROVISION_NUMBER.test(w));
    if (bare.length === 1) {
      numbers.push(bare[0]!);
      words = words.filter((w) => w !== bare[0]);
    }
  }
  return { numbers, words: words.filter((w) => w.length > 1) };
}

/** Words → a tsquery for the 'simple' configuration: every word must appear, longer ones as prefixes. */
export function toTsQuery(words: string[]) {
  const terms = words
    .map((w) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, ""))
    .filter((w) => w.length > 1)
    .map((w) => {
      const part = w.length >= 4 ? ":*" : "";
      const one = oneLetter(w);
      const apart = twoLetters(one);
      return one === apart ? `${w}${part}` : `(${one}${part} | ${apart}${part})`;
    });
  return terms.length ? terms.join(" & ") : null;
}

/* ----------------------------------------------------------------- labels */

export const bnDigits = (s: string) => s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]!);

/** "Section 151" / "ধারা ১৫১", as the reader's dictionary words them. */
/** A schedule at the end of an act is kept beside its sections, numbered "s1", "s2"…: 1 for "s1", null for a section. */
export const scheduleNumber = (n: string) => (/^s\d{1,2}$/.test(n) ? Number(n.slice(1)) : null);
const ORDINALS: [string, string][] = [["First", "প্রথম"], ["Second", "দ্বিতীয়"], ["Third", "তৃতীয়"], ["Fourth", "চতুর্থ"], ["Fifth", "পঞ্চম"], ["Sixth", "ষষ্ঠ"], ["Seventh", "সপ্তম"], ["Eighth", "অষ্টম"], ["Ninth", "নবম"], ["Tenth", "দশম"]];
const scheduleLabel = (i: number): Text => {
  const [en, bn] = ORDINALS[i - 1] ?? [];
  return en ? { en: `${en} Schedule`, bn: `${bn} তপশিল` } : { en: `Schedule ${i}`, bn: `তপশিল ${bnDigits(String(i))}` };
};

/** Which of an act's schedules a provision speaks of ("প্রথম তপশিলের…" → s1); every one when it doesn't say which. */
export function schedulesNamed(body: string, held: string[]) {
  const t = oneLetter(body);
  if (!/ত[পফ][শস][িী]ল|\bschedule/i.test(t)) return [];
  const named = held.filter((n) => {
    const [en, bn] = ORDINALS[scheduleNumber(n)! - 1] ?? [];
    return en && new RegExp(`${en}\\s+Schedule|${oneLetter(bn!)}\\s+ত[পফ][শস][িী]ল`, "i").test(t);
  });
  return named.length ? named : held;
}

export const sectionLabel = (n: string, unit: "sections" | "articles" = "sections"): Text =>
  scheduleNumber(n) ? scheduleLabel(scheduleNumber(n)!) : unit === "articles" ? { en: `Article ${n}`, bn: `অনুচ্ছেদ ${bnDigits(n)}` } : { en: `Section ${n}`, bn: `ধারা ${bnDigits(n)}` };
export const orderLabel = (roman: string, n: string): Text => ({ en: `Order ${roman}`, bn: `আদেশ ${bnDigits(n)}` });
export const ruleLabel = (n: string): Text => ({ en: `Rule ${n}`, bn: `বিধি ${bnDigits(n)}` });
export const courtLabel = (court: string): Text =>
  court === "AD" ? { en: "Appellate Division", bn: "আপিল বিভাগ" } : { en: "High Court Division", bn: "হাইকোর্ট বিভাগ" };

// Acts so new that a model may still know only the one before
const NEW_ACTS = new Set(Object.values(REPEALED_BY).filter((slug) => Number(slug.slice(-4)) >= 2023));

/** The acts to read for today's law when these are named (two at most): the one in a repealed act's place, and an
 * act that itself replaced another lately. */
export const presentLaws = (slugs: string[]) => [...new Set(slugs.flatMap((s) => REPEALED_BY[s] ?? (NEW_ACTS.has(s) ? s : [])))].slice(0, 2);

/** A law's name as a source is shown to Lexi and under its answers: one that is no longer in force says so. */
export const sourceLawName = (law: { title: string; title_bn: string | null; status: string }): Text => {
  const name = text(law.title, law.title_bn);
  return law.status === "repealed" ? { en: `${name.en} (repealed)`, bn: `${name.bn} (রহিত)` } : name;
};

/** The first SNIPPET characters on a word boundary. */
export function clip(value: string, max = 220) {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max).replace(/\s+\S*$/, "")}…` : flat;
}

export const blockText = (blocks: Block[]) => blocks.map((b) => b.text).join(" ");

/* ------------------------------------------------------------------ pages */

/** PostgREST answers at most 1,000 rows per request; long laws need several. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const size = 1000;
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(`Database: ${error.message}`);
    all.push(...(data ?? []));
    if (!data || data.length < size) return all;
  }
}

/**
 * fetchAll for a filter on a long list of values (`.in(column, values)`), asked in batches. supabase-js puts the list
 * in the URL, and PostgREST refuses a URL past its header limit: section 2 alone is in hundreds of laws.
 */
export async function fetchAllIn<T>(values: string[], page: (batch: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, batch = 150): Promise<T[]> {
  const all: T[] = [];
  for (let i = 0; i < values.length; i += batch) {
    const part = values.slice(i, i + batch);
    all.push(...(await fetchAll<T>((from, to) => page(part, from, to))));
  }
  return all;
}
