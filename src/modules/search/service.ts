import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { listCases } from "../catalogue/cases.service.js";
import { editDistance, findIntlAlias, findLawAlias, findSubject, LAW_ALIASES, TOPICS, typosAllowed } from "../catalogue/aliases.js";
import { SUBJECTS } from "../catalogue/laws.service.js";
import { misspeltWords, searchLaws, subjectActs } from "../catalogue/search.service.js";
import { bnDigits, normalize, parseQuery, type Text, oneLetter } from "../catalogue/shared.js";

// The reader site's global search: one query, the best few of each kind — laws, provisions (sections, Orders,
// Rules), judgments and help articles — for the dropdown under the top bar. Each kind is searched the way its own
// page searches it, so a hit here is also a hit there.

export interface SearchHit {
  id: string;
  /** Language-neutral dashboard path. */
  href: string;
  title: Text;
  meta: Text;
}

export type SearchGroup = "provisions" | "laws" | "international" | "cases" | "articles";

export interface GlobalSearch {
  q: string;
  laws: SearchHit[];
  provisions: SearchHit[];
  international: SearchHit[];
  cases: SearchHit[];
  articles: SearchHit[];
  /** The order to show the groups in, the likeliest first: Enter opens the first row. */
  order: SearchGroup[];
  /** Nothing held every word, so these hold most of them ("murder case 2019"). */
  loose?: boolean;
  /** When nothing matched what was typed and a spelling fix did ("pennal cod 302" → "penal code 302"): the results
   * are for this query. */
  correctedTo?: string;
  /** The one page the query clearly names, for the reader to go straight to: a provision by number and law ("299
   * penal code"), a law by its name ("crpc", "the penal code, 1860") or a treaty by its short name ("udhr"). Absent
   * when the query could mean more than one thing, and never set on a corrected or loose result. A whole subject
   * ("land law", "ভূমি আইন") names the list of every law of it: `/dashboard/laws?subject=land`. */
  direct?: SearchHit;
}

// Every word a reader might misspell: the laws' titles (both languages), the common names and the subjects
let vocabulary: { words: string[]; at: number } | null = null;
async function words(): Promise<string[]> {
  if (vocabulary && Date.now() - vocabulary.at < 3_600_000) return vocabulary.words;
  const rows = unwrap(await db.from("laws").select("title,title_bn").eq("published", true).limit(5000));
  const all = new Set<string>();
  const add = (text: string | null) => {
    for (const w of oneLetter(text ?? "").toLowerCase().split(/[^\p{L}\p{M}]+/u)) if (w.length >= 4) all.add(w);
  };
  rows.forEach((r) => (add(r.title), add(r.title_bn)));
  LAW_ALIASES.forEach((a) => a.names.forEach(add));
  TOPICS.forEach((t) => t.names.forEach(add));
  vocabulary = { words: [...all], at: Date.now() };
  return vocabulary.words;
}

/** The query with each unknown word swapped for the nearest known one, or null when nothing changes. */
async function spellFix(q: string): Promise<string | null> {
  const known = await words();
  const set = new Set(known);
  let changed = false;
  const fixed = q.split(" ").map((w) => {
    const allowed = typosAllowed(w);
    if (!allowed || set.has(w) || !/^\p{L}+$/u.test(w)) return w;
    let best: string | null = null;
    let bestD = allowed + 1;
    for (const k of known) {
      const d = editDistance(w, k, allowed);
      if (d < bestD) [best, bestD] = [k, d];
      if (d === 1) break;
    }
    if (!best) return w;
    changed = true;
    return best;
  });
  return changed ? fixed.join(" ") : null;
}

const same = (s: string): Text => ({ en: s, bn: s });

/** Strips what PostgREST's or() filter can't take inside a value. */
const safeLike = (q: string) => `%${q.replace(/[,()%*\\]/g, " ").trim()}%`;

async function articles(q: string, limit: number): Promise<SearchHit[]> {
  const like = safeLike(q);
  const rows = unwrap(
    await db
      .from("help_articles")
      .select("slug,title,title_bn,summary,summary_bn")
      .eq("status", "published")
      .or(`title.ilike.${like},title_bn.ilike.${like},summary.ilike.${like},summary_bn.ilike.${like}`)
      .order("reads", { ascending: false })
      .limit(limit),
  );
  return rows.map((a) => ({
    id: `article-${a.slug}`,
    href: `/dashboard/help/articles/${a.slug}`,
    title: { en: a.title, bn: a.title_bn || a.title },
    meta: { en: a.summary, bn: a.summary_bn || a.summary },
  }));
}

async function cases(q: string, limit: number): Promise<SearchHit[]> {
  const { cases } = await listCases({ query: q, page: 1, perPage: limit });
  return cases.map((c) => ({
    id: `case-${c.slug}`,
    href: `/dashboard/cases/${c.slug}`,
    title: { en: c.title, bn: c.titleTr || c.title },
    meta: same([c.citation, c.year].filter(Boolean).join(" · ")),
  }));
}

// Words that don't tell international entries apart, or say which part of one ("article 14")
const INTL_SKIP = new Set(["the", "of", "on", "and", "for", "in", "to", "v", "vs", "versus", "article", "art", "section", "case", "law", "international"]);

/** International instruments and cases whose name holds every word (or the words a short name like "UDHR" stands
 * for); with a short name, those come first. */
async function international(q: string, limit: number): Promise<{ hits: SearchHit[]; byAlias: boolean }> {
  const alias = findIntlAlias(q, await misspeltWords(q));
  const words = (alias ?? q.split(/[^\p{L}\p{M}\p{N}]+/u))
    .map((w) => w.toLowerCase())
    .filter((w) => w.length > 1 && !INTL_SKIP.has(w) && /^[\p{L}\p{M}]+$/u.test(w))
    .slice(0, 6);
  if (!words.length) return { hits: [], byAlias: false };
  const named = <T extends { ilike: (c: string, p: string) => T }>(query: T) => words.reduce((qq, w) => qq.ilike("name", `%${w}%`), query);
  const [instruments, intlCases] = await Promise.all([
    named(db.from("intl_instruments").select("public_id,name,name_bn,year,category").eq("published", true)).order("sort").limit(limit),
    named(db.from("intl_cases").select("public_id,name,name_bn,year,court,case_ref").eq("published", true)).order("sort").limit(limit),
  ]);
  const hit = (r: { public_id: string; name: string; name_bn: string; year: number | null }, meta: string): SearchHit => ({
    id: `intl-${r.public_id}`,
    href: `/dashboard/international/${r.public_id}`,
    title: { en: r.name, bn: r.name_bn || r.name },
    meta: same(meta),
  });
  const hits = [
    ...unwrap(instruments).map((r) => hit(r, [r.year, r.category.replace(/-/g, " ")].filter(Boolean).join(" · "))),
    ...unwrap(intlCases).map((r) => hit(r, [r.court.toUpperCase(), r.case_ref, r.year].filter(Boolean).join(" · "))),
  ];
  return { hits: hits.slice(0, limit), byAlias: !!alias };
}

export async function globalSearch(query: string, limit = 5): Promise<GlobalSearch> {
  const result = await searchOnce(normalize(query), limit);
  const empty = !result.laws.length && !result.provisions.length && !result.international.length && !result.cases.length;
  if (!empty || result.q.length < 4) return result;
  // Nothing at all: try again with the spelling fixed, and say so, rather than leave the reader with nothing
  const fixed = await spellFix(result.q).catch(() => null);
  if (fixed) {
    const again = await searchOnce(fixed, limit);
    // A guess at the spelling isn't sure enough to leave the page on: no `direct`
    const { direct: _guess, ...rest } = again;
    if (again.laws.length || again.provisions.length || again.international.length || again.cases.length) return { ...rest, q: result.q, correctedTo: fixed };
  }
  // Still nothing: what holds most of the words, marked as such, rather than an empty list
  const loose = (await searchLaws(result.q, limit, { anyWords: true, candidates: 120 })).filter((h) => h.kind !== "act").slice(0, limit);
  return loose.length ? { ...result, provisions: loose.map(toHit), order: ["provisions", ...result.order.filter((g) => g !== "provisions")], loose: true } : result;
}

const toHit = (h: Awaited<ReturnType<typeof searchLaws>>[number]): SearchHit => ({
  id: h.id,
  href: h.href,
  title: h.kind === "act" ? h.lawTitle : h.heading,
  meta: h.kind === "act" ? h.heading : h.lawTitle,
});

async function searchOnce(q: string, limit: number): Promise<GlobalSearch> {
  const order: SearchGroup[] = ["laws", "provisions", "international", "cases", "articles"];
  if (q.length < 2) return { q, laws: [], provisions: [], international: [], cases: [], articles: [], order };
  const subject = findSubject(q);
  const [lawHits, caseHits, articleHits, intl, ofSubject] = await Promise.all([
    searchLaws(q, limit * 4, { candidates: 120 }),
    cases(q, limit),
    articles(q, limit),
    international(q, limit).catch(() => ({ hits: [] as SearchHit[], byAlias: false })),
    subject ? subjectActs(subject).catch(() => []) : Promise.resolve([]),
  ]);
  const laws = lawHits.filter((h) => h.kind === "act").slice(0, limit).map(toHit);
  const provisions = lawHits.filter((h) => h.kind !== "act").slice(0, limit).map(toHit);
  // What the reader most likely wants on top: a short name of a treaty ("udhr", "iccpr article 14") → the treaty; a
  // number ("299 penal code", "o 39 r 1") → the provision; a name → the law, else a treaty or case named so
  const front: SearchGroup[] = intl.byAlias
    ? ["international"]
    : lawHits.length && provisions.length && provisions[0]!.id === toHit(lawHits[0]!).id
      ? ["provisions", "laws"]
    : // searchLaws puts a named law's own provision before the law; a named law without it (no text held) comes first
      parseQuery(q).numbers.length && provisions.length && lawHits[0]?.kind !== "act"
      ? ["provisions", "laws"]
      : laws.length
        ? ["laws"]
        : provisions.length
          ? ["provisions"]
          : intl.hits.length
            ? ["international"]
            : [];
  const direct = ofSubject.length && subject ? subjectHit(subject, ofSubject) : directHit(q, lawHits, laws, intl);
  return {
    q,
    laws,
    provisions,
    international: intl.hits,
    cases: caseHits,
    articles: articleHits,
    order: [...front, ...order.filter((g) => !front.includes(g))],
    ...(direct ? { direct } : {}),
  };
}

/** The row that opens every law of a subject: "All land laws (79)" → the law search filtered to it. */
function subjectHit(subject: string, laws: { status: string }[]): SearchHit {
  const label = SUBJECTS[subject] ?? { en: subject, bn: subject };
  const total = String(laws.length);
  const repealed = String(laws.filter((l) => l.status === "repealed").length);
  return {
    id: `subject-${subject}`,
    href: `/dashboard/laws?subject=${subject}`,
    title: { en: `All ${label.en.toLowerCase()}s (${total})`, bn: `সব ${label.bn} (${bnDigits(total)}টি)` },
    meta: {
      en: Number(repealed) ? `Every Act, Ordinance and Order — ${repealed} of them repealed, kept for reference` : "Every Act, Ordinance and Order",
      bn: Number(repealed) ? `সব আইন, অধ্যাদেশ ও আদেশ — এর মধ্যে ${bnDigits(repealed)}টি রহিত, রেফারেন্সের জন্য রাখা` : "সব আইন, অধ্যাদেশ ও আদেশ",
    },
  };
}

/** A title or query reduced to its words, for "is this exactly that law's name": "The Penal Code, 1860" → "penal code 1860". */
const titleKey = (s: string) =>
  normalize(s)
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w && w !== "the")
    .join(" ");

/** The single page a query leaves no doubt about, if there is one (see GlobalSearch.direct). */
function directHit(q: string, lawHits: Awaited<ReturnType<typeof searchLaws>>, laws: SearchHit[], intl: { hits: SearchHit[]; byAlias: boolean }): SearchHit | undefined {
  // A treaty's short name: "udhr", "iccpr"
  if (intl.byAlias && intl.hits.length) return intl.hits[0];
  // A law's full title, in either language: "penal code 1860", "দণ্ডবিধি, ১৮৬০"
  const key = titleKey(q);
  const titled = laws.filter((l) => titleKey(l.title.en) === key || titleKey(l.title.bn) === key);
  if (titled.length === 1) return titled[0];
  // One provision carrying the number in the law named: "299 penal code", "302 pc", "o 39 r 1 cpc"
  const exact = [...new Map(lawHits.filter((h) => h.exact && h.kind !== "act").map((h) => [h.id, h])).values()];
  if (exact.length === 1) return toHit(exact[0]!);
  if (exact.length) return undefined;
  // A law's common name and nothing else: "crpc", "evidence act"
  const alias = findLawAlias(q);
  if (alias && !alias.rest.trim()) return laws.find((l) => l.href === `/dashboard/laws/${alias.slug}`);
  return undefined;
}
