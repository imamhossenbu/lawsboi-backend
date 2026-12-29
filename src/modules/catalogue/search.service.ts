import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { findLawAlias, findSubject, findTopic, slipCandidates, type TopicTarget } from "./aliases.js";
import { clip, latinDigits, orderLabel, parseQuery, ruleLabel, sectionLabel, text, toTsQuery, type Text } from "./shared.js";

// The dashboard's law search: every section, Order and Rule we hold text for, ranked in Postgres, with a query
// that names a provision ("section 151", "o.39 r.1", "১৪৪") going straight to it.

export type HitKind = "act" | "section" | "order" | "rule";

export interface LawHit {
  id: string;
  kind: HitKind;
  slug: string;
  lawTitle: Text;
  /** "Section 151 — Saving of inherent powers of Court"; for a law, its Act number. */
  heading: Text;
  title: Text;
  n: string | null;
  orderN: string | null;
  roman: string | null;
  snippet: Text;
  /** Section / Order / Rule numbers a query can name directly ("151", "39", "39.1"). */
  numbers: string[];
  year: number;
  status: string;
  lawType: string;
  subject: string;
  /** Language-neutral dashboard path. */
  href: string;
  views: number;
  /** The very provision the query names: its number, in the law the query names ("299 penal code"). */
  exact?: boolean;
}

type LawHead = { slug: string; title: string; title_bn: string | null; year: number; status: string; type: string; subject: string; unit: string; views: number; act_no: string; act_no_bn: string | null; description: string; description_bn: string | null };

const HEAD = "slug,title,title_bn,year,status,type,subject,unit,views,act_no,act_no_bn,description,description_bn";

async function lawHeads(slugs: string[]) {
  if (!slugs.length) return new Map<string, LawHead>();
  const rows = unwrap(await db.from("laws").select(HEAD).in("slug", slugs).eq("published", true));
  return new Map(rows.map((l) => [l.slug, l as LawHead]));
}

const joinHeading = (label: Text, title: Text): Text => ({ en: `${label.en} — ${title.en}`, bn: `${label.bn} — ${title.bn}` });

type ProvisionRow = { kind: string; law_slug: string; n: string; order_n: string | null; roman: string | null; title: string; title_tr: string | null; snippet: string; snippet_tr: string | null; rank: number; sort_order: number };

function hitOf(r: ProvisionRow, law: LawHead): LawHit {
  const unit = law.unit as "sections" | "articles";
  const title = text(r.title, r.title_tr);
  const snippet: Text = { en: clip(r.snippet), bn: clip(r.snippet_tr || r.snippet) };
  const base = { slug: law.slug, lawTitle: text(law.title, law.title_bn), title, snippet, year: law.year, status: law.status === "repealed" ? "repealed" : "in-force", lawType: law.type, subject: law.subject };
  if (r.kind === "order") {
    return {
      ...base,
      id: `order-${law.slug}-${r.n}`,
      kind: "order",
      heading: joinHeading(orderLabel(r.roman!, r.n), title),
      n: r.n,
      orderN: r.n,
      roman: r.roman,
      numbers: [`o:${r.n}`.toLowerCase(), `o:${r.roman}`.toLowerCase()],
      href: `/dashboard/laws/${law.slug}/order-${r.n}`,
      views: Number(law.views) + 3000 - r.sort_order,
    };
  }
  if (r.kind === "rule") {
    const order = orderLabel(r.roman!, r.order_n!);
    const rule = ruleLabel(r.n);
    return {
      ...base,
      id: `rule-${law.slug}-${r.order_n}-${r.n}`,
      kind: "rule",
      heading: joinHeading({ en: `${order.en}, ${rule.en}`, bn: `${order.bn}, ${rule.bn}` }, title),
      n: r.n,
      orderN: r.order_n,
      roman: r.roman,
      numbers: [`${r.order_n}.${r.n}`.toLowerCase(), `${r.roman}.${r.n}`.toLowerCase()],
      href: `/dashboard/laws/${law.slug}/order-${r.order_n}#rule-${r.n}`,
      views: Number(law.views) + 1000 - r.sort_order,
    };
  }
  return {
    ...base,
    id: `section-${law.slug}-${r.n}`,
    kind: "section",
    heading: joinHeading(sectionLabel(r.n, unit), title),
    n: r.n,
    orderN: null,
    roman: null,
    numbers: [r.n.toLowerCase()],
    href: `/dashboard/laws/${law.slug}/section-${r.n}`,
    views: Number(law.views) + 5000 - r.sort_order,
  };
}

/** Sections (and Rules) carrying exactly a named number, across every law — "151" on its own. */
async function provisionsNumbered(numbers: string[], limit: number, inLaws?: string[]): Promise<ProvisionRow[]> {
  if (inLaws && !inLaws.length) return [];
  const plain = numbers.filter((n) => !n.includes(".") && !n.startsWith("o:"));
  const rows: ProvisionRow[] = [];
  if (plain.length) {
    // Numbers are stored as enacted ("561A"); the query's are lower case
    const variants = [...new Set(plain.flatMap((n) => [n, n.toUpperCase()]))];
    let sectionQuery = db.from("law_sections").select("law_slug,n,title,title_tr,body,translation,sort_order").in("n", variants);
    if (inLaws) sectionQuery = sectionQuery.in("law_slug", inLaws);
    const sections = unwrap(await sectionQuery.limit(limit));
    for (const s of sections) {
      const body = Array.isArray(s.body) ? (s.body as { text: string }[]).map((b) => b.text).join(" ") : "";
      const tr = s.translation && typeof s.translation === "object" && Array.isArray((s.translation as { b?: string[] }).b) ? (s.translation as { b: string[] }).b.join(" ") : null;
      rows.push({ kind: "section", law_slug: s.law_slug, n: s.n, order_n: null, roman: null, title: s.title, title_tr: s.title_tr, snippet: body.slice(0, 400), snippet_tr: tr?.slice(0, 400) ?? null, rank: 0, sort_order: s.sort_order });
    }
  }
  for (const o of numbers.filter((n) => n.startsWith("o:"))) {
    const order = o.slice(2);
    let orderQuery = db.from("law_orders").select("n,roman,law_slug,title,title_tr,sort_order").or(`n.ilike.${order},roman.ilike.${order}`);
    if (inLaws) orderQuery = orderQuery.in("law_slug", inLaws);
    for (const r of unwrap(await orderQuery.limit(limit))) {
      rows.push({ kind: "order", law_slug: r.law_slug, n: r.n, order_n: r.n, roman: r.roman, title: r.title, title_tr: r.title_tr, snippet: r.title, snippet_tr: r.title_tr, rank: 0, sort_order: r.sort_order });
    }
  }
  const dotted = numbers.filter((n) => n.includes("."));
  for (const d of dotted) {
    const [order, rule] = d.split(".") as [string, string];
    let orderQuery = db.from("law_orders").select("id,n,roman,law_slug").or(`n.ilike.${order},roman.ilike.${order}`);
    if (inLaws) orderQuery = orderQuery.in("law_slug", inLaws);
    const orders = unwrap(await orderQuery);
    for (const o of orders) {
      const rules = unwrap(await db.from("law_rules").select("n,title,translation,body,sort_order").eq("order_id", o.id).ilike("n", rule));
      for (const r of rules) {
        const tr = r.translation as { t?: string; b?: string[] } | null;
        const body = Array.isArray(r.body) ? (r.body as { text: string }[]).map((b) => b.text).join(" ") : "";
        rows.push({ kind: "rule", law_slug: o.law_slug, n: r.n, order_n: o.n, roman: o.roman, title: r.title, title_tr: tr?.t ?? null, snippet: body.slice(0, 400), snippet_tr: tr?.b?.join(" ").slice(0, 400) ?? null, rank: 0, sort_order: r.sort_order });
      }
    }
  }
  return rows;
}

function actHitOf(law: LawHead): LawHit {
  const title = text(law.title, law.title_bn);
  return {
    id: `act-${law.slug}`,
    kind: "act",
    slug: law.slug,
    lawTitle: title,
    heading: text(law.act_no, law.act_no_bn),
    title,
    n: null,
    orderN: null,
    roman: null,
    snippet: text(law.description, law.description_bn),
    numbers: [],
    year: law.year,
    status: law.status === "repealed" ? "repealed" : "in-force",
    lawType: law.type,
    subject: law.subject,
    href: `/dashboard/laws/${law.slug}`,
    views: Number(law.views),
  };
}

/** Laws matching the words, as "act" hits at the top of the list: those whose title holds every word first (so
 * "evidence act" is the Evidence Act, not an Act that amends it or mentions it in its description), then the most
 * read. */
async function actHits(tsq: string, limit: number, words: string[]): Promise<LawHit[]> {
  const found = unwrap(await db.rpc("search_laws", { tsq, max_rows: Math.max(limit, 40) }));
  if (!found.length) return [];
  const heads = await lawHeads(found.map((f) => f.slug));
  const rank = new Map(found.map((f) => [f.slug, f.rank]));
  const inTitle = (l: LawHead) => {
    const title = latinDigits(`${l.title} ${l.title_bn ?? ""} ${l.slug.replace(/-/g, " ")}`).toLowerCase();
    return words.every((w) => title.includes(w.toLowerCase()));
  };
  return [...heads.values()]
    .map((l) => ({ l, score: (inTitle(l) ? 1_000_000_000 : 0) - (l.status === "repealed" ? 500_000_000 : 0) + Number(l.views) * 10 + (rank.get(l.slug) ?? 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ l }) => actHitOf(l));
}

/** Every published law of a subject ("land"), in force first, then the most read: what "land law" asks for. */
export async function subjectActs(subject: string): Promise<LawHit[]> {
  const rows = unwrap(await db.from("laws").select(HEAD).eq("subject", subject).eq("published", true).limit(1000)) as LawHead[];
  return rows
    .sort((a, b) => Number(a.status === "repealed") - Number(b.status === "repealed") || Number(b.views) - Number(a.views) || b.year - a.year)
    .map(actHitOf);
}

// Words found in the laws' names or texts, so a real word ("power", "panel") is never taken for a misspelt name
const realWordCache = new Map<string, boolean>();
async function isRealWord(word: string): Promise<boolean> {
  const known = realWordCache.get(word);
  if (known !== undefined) return known;
  const [sections, laws] = await Promise.all([
    db.from("law_sections").select("id").textSearch("search", word, { config: "simple" }).limit(3),
    db.from("laws").select("slug").textSearch("search", word, { config: "simple" }).limit(1),
  ]);
  // Old statutes carry the odd misprint ("evidance"): a word counts when it's in a law's name or several sections
  const real = (sections.data?.length ?? 0) >= 3 || !!laws.data?.length;
  if (realWordCache.size > 5000) realWordCache.clear();
  realWordCache.set(word, real);
  return real;
}

/** The words of a query that aren't in any law's text: the only ones a law's or subject's name may be read into. */
export async function misspeltWords(query: string): Promise<Set<string>> {
  const candidates = slipCandidates(query).slice(0, 6);
  const real = await Promise.all(candidates.map((w) => isRealWord(w).catch(() => true)));
  return new Set(candidates.filter((_, i) => !real[i]));
}

/** The provisions a subject names ("murder" → Penal Code 302, 300, 299, 304), in the order given. */
export async function topicHits(targets: TopicTarget[]): Promise<LawHit[]> {
  const found = await Promise.all(targets.map((t) => provisionsNumbered([t.n.toLowerCase()], 5, [t.slug])));
  const rows = found.flatMap((r, i) => r.filter((x) => (targets[i]!.n.startsWith("o:") ? x.kind === "order" : true)).slice(0, 1));
  const heads = await lawHeads([...new Set(rows.map((r) => r.law_slug))]);
  return rows.flatMap((r) => {
    const law = heads.get(r.law_slug);
    return law ? [hitOf(r, law)] : [];
  });
}

// Words that only say what kind of provision a number is ("section 144"): searching for them as text would match
// nearly every section and push the numbered ones out
const PROVISION_WORDS = new Set(["section", "sections", "sec", "s", "article", "art", "order", "rule", "o", "r", "of", "the", "under", "ধারা", "অনুচ্ছেদ", "আদেশ", "বিধি"]);
/** A query that asks for an Article ("article 102", "অনুচ্ছেদ ২৭") prefers laws numbered in Articles (the Constitution). */
const ASKS_ARTICLE = /(?<![\p{L}])(?:article|art\.?|অনুচ্ছেদ)\s*\d/iu;

// The text search fetches at least this many rows before the final sort, so a short `limit` can't drop the best
// match before the number boost and popularity have been applied
const MIN_CANDIDATES = 200;
/** More than any score a provision can reach. */
const REPEALED_LAST = 1_000;

/** The best-matching laws and provisions for one query, best first. A query naming a law by a common name ("302
 * pc", "ফৌজদারি কার্যবিধি ৪৯৮", see aliases.ts) or by words of its title ("299 penal code") puts that law's provision
 * first. `anyWords` matches any of the words (for a model-written list of search terms) instead of all of them, and
 * ignores numbers; `words` replaces the query's own words (the assistant passes a question's words without "what",
 * "how"…). */
export async function searchLaws(query: string, limit = 300, options: { anyWords?: boolean; words?: string[]; candidates?: number } = {}): Promise<LawHit[]> {
  if (query.trim().length < 2) return [];
  const misspelt = options.anyWords ? new Set<string>() : await misspeltWords(query);
  const alias = options.anyWords ? null : findLawAlias(query, misspelt);
  const parsedQuery = parseQuery(alias ? alias.rest : query);
  const numbers = options.anyWords ? [] : parsedQuery.numbers;
  // A named law with nothing else ("crpc", "evidence") still searches texts for the words typed
  const ownWords = alias && !numbers.length && !parsedQuery.words.length ? parseQuery(query).words : parsedQuery.words;
  const queryWords = options.words ?? ownWords;
  const words = numbers.length ? queryWords.filter((w) => !PROVISION_WORDS.has(w)) : queryWords;
  const all_ = toTsQuery(words);
  const tsq = options.anyWords ? (all_?.replace(/ & /g, " | ") ?? null) : all_;
  // The global search's dropdown asks for fewer candidates: it shows a handful and has to answer while typing
  const candidates = Math.max(limit, options.candidates ?? MIN_CANDIDATES);
  // With a law named by alias, the other words aren't a law's title; without one, they may be ("penal code")
  const titleWords = alias ? [] : words;
  const titleTsq = alias ? null : tsq;
  // A subject with no number ("murder", "আগাম জামিন"): the provisions a lawyer would open first lead the list
  const topic = !options.anyWords && !options.words && !numbers.length ? findTopic(query, misspelt) : null;
  const topicP = topic ? topicHits(topic) : Promise.resolve([] as LawHit[]);
  // A whole subject on its own ("land law", "ভূমি আইন"): every law of it, before the provisions mentioning the word
  const subject = !options.anyWords && !options.words && !numbers.length && !alias ? findSubject(query) : null;
  const subjectP = subject ? subjectActs(subject) : Promise.resolve([] as LawHit[]);
  const actsP: Promise<LawHit[]> = Promise.all([
    alias ? lawHeads([alias.slug]).then((h) => [...h.values()].map(actHitOf)) : Promise.resolve([] as LawHit[]),
    titleTsq ? actHits(titleTsq, 10, titleWords) : Promise.resolve([] as LawHit[]),
  ]).then(([a, b]) => [...a, ...b]);
  // The text search, the numbered provisions and the matching laws don't depend on each other: one round trip
  const [rows, numbered, inNamedLaws, acts, topical, ofSubject] = await Promise.all([
    tsq ? db.rpc("search_provisions", { tsq, max_rows: candidates }).then((r) => unwrap(r) as ProvisionRow[]) : Promise.resolve([] as ProvisionRow[]),
    // A named number: the provisions carrying that number, not every text mentioning it
    numbers.length ? provisionsNumbered(numbers, candidates) : Promise.resolve([] as ProvisionRow[]),
    // A number beside a law's name ("299 penal code"): that law's provision, which the cross-law lookup above may
    // not reach within its limit
    numbers.length ? actsP.then((a) => provisionsNumbered(numbers, candidates, a.slice(0, 5).map((x) => x.slug))) : Promise.resolve([] as ProvisionRow[]),
    actsP,
    topicP,
    subjectP,
  ]);
  // The law the query names: its alias, or else the laws whose title holds every word
  const namedLaws = new Set(alias ? [alias.slug] : acts.slice(0, 5).map((a) => a.slug));
  const all = [...inNamedLaws, ...numbered, ...rows];
  const heads = await lawHeads([...new Set(all.map((r) => r.law_slug))]);
  const hits = all.flatMap((r) => {
    const law = heads.get(r.law_slug);
    return law ? [{ hit: hitOf(r, law), rank: r.rank }] : [];
  });
  const wantsArticle = ASKS_ARTICLE.test(latinDigits(query));
  const named = (h: LawHit) => numbers.some((n) => h.numbers.includes(n));
  const scored = hits.map(({ hit, rank }) => {
    let score = rank * 10;
    if (named(hit)) {
      score += 100;
      if (namedLaws.has(hit.slug)) score += 200;
      if (wantsArticle && heads.get(hit.slug)?.unit === "articles") score += 50;
    } else if (alias && hit.slug === alias.slug) score += 20;
    // A repealed law is kept for reference: unless it was asked for by name, its sections follow those in force
    if (hit.status === "repealed" && alias?.slug !== hit.slug && !(titleTsq && namedLaws.has(hit.slug) && named(hit))) score -= REPEALED_LAST;
    return { hit, score };
  });
  scored.sort((a, b) => b.score - a.score || b.hit.views - a.hit.views);
  // The exact provision of a named law comes before the law itself: "299 penal code" opens Section 299
  const exact = scored.filter((s) => named(s.hit) && namedLaws.has(s.hit.slug)).map((s) => ({ ...s.hit, exact: true }));
  const seen = new Set<string>();
  return [...topical, ...exact, ...ofSubject, ...acts, ...scored.map((s) => s.hit)].filter((h) => !seen.has(h.id) && seen.add(h.id)).slice(0, limit);
}
