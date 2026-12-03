import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { listCases } from "../catalogue/cases.service.js";
import { findIntlAlias } from "../catalogue/aliases.js";
import { searchLaws } from "../catalogue/search.service.js";
import { normalize, parseQuery, type Text } from "../catalogue/shared.js";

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
  const alias = findIntlAlias(q);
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
  const q = normalize(query);
  const order: SearchGroup[] = ["laws", "provisions", "international", "cases", "articles"];
  if (q.length < 2) return { q, laws: [], provisions: [], international: [], cases: [], articles: [], order };
  const [lawHits, caseHits, articleHits, intl] = await Promise.all([
    searchLaws(q, limit * 4, { candidates: 40 }),
    cases(q, limit),
    articles(q, limit),
    international(q, limit).catch(() => ({ hits: [] as SearchHit[], byAlias: false })),
  ]);
  const toHit = (h: (typeof lawHits)[number]): SearchHit => ({
    id: h.id,
    href: h.href,
    title: h.kind === "act" ? h.lawTitle : h.heading,
    meta: h.kind === "act" ? h.heading : h.lawTitle,
  });
  const laws = lawHits.filter((h) => h.kind === "act").slice(0, limit).map(toHit);
  const provisions = lawHits.filter((h) => h.kind !== "act").slice(0, limit).map(toHit);
  // What the reader most likely wants on top: a short name of a treaty ("udhr", "iccpr article 14") → the treaty; a
  // number ("299 penal code", "o 39 r 1") → the provision; a name → the law, else a treaty or case named so
  const front: SearchGroup[] = intl.byAlias
    ? ["international"]
    : // searchLaws puts a named law's own provision before the law; a named law without it (no text held) comes first
      parseQuery(q).numbers.length && provisions.length && lawHits[0]?.kind !== "act"
      ? ["provisions", "laws"]
      : laws.length
        ? ["laws"]
        : intl.hits.length
          ? ["international"]
          : [];
  return {
    q,
    laws,
    provisions,
    international: intl.hits,
    cases: caseHits,
    articles: articleHits,
    order: [...front, ...order.filter((g) => !front.includes(g))],
  };
}
