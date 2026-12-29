import { HttpError, unwrap } from "../../lib/errors.js";
import { dayStart, entitlementsOf } from "../../lib/entitlements.js";
import { db } from "../../lib/supabase.js";
import { nextMonth, orgUsage } from "../orgs/service.js";
import { summariesOf } from "../catalogue/cases.service.js";
import { searchLaws } from "../catalogue/search.service.js";
import { searchIntl } from "./intl.js";
import { clip, courtLabel, latinDigits, normalize, orderLabel, parseQuery, ruleLabel, sectionLabel, text, toTsQuery, type Text, oneLetter, sourceLawName } from "../catalogue/shared.js";

// The assistant's retrieval: the provisions and judgments that best match the question, found by Postgres full-text
// search over everything the catalogue holds. answer.ts turns them into a written answer with the language model.

export type Scope = "all" | "laws" | "cases";
export type Lang = "en" | "bn";

export interface SourceHit {
  /** "intl": an instrument or case of the international law collection; "web": a page from the web search. */
  kind: "law" | "case" | "intl" | "web";
  id: string;
  title: Text;
  /** "Section 151" / "Order XXXIX, Rule 1" / "19 SCOB [2024] AD 1". */
  label: Text;
  /** The law's title / the court. */
  context: Text;
  snippet: Text;
  /** A language-neutral site path. */
  href: string;
  /** The official text's address (international items only). */
  url?: string;
}

export interface Answer {
  query: string;
  scope: Scope;
  laws: SourceHit[];
  cases: SourceHit[];
  /** Matching items of the international law collection. */
  intl: SourceHit[];
  /** Pages from the web search, only when the library had nothing (or the question is about something recent). */
  web?: SourceHit[];
}

/** Where a source's full text lives, so the answer can be written from more than its snippet. */
export type SourceRef =
  | { kind: "section"; lawSlug: string; n: string }
  | { kind: "rule"; lawSlug: string; orderN: string; n: string }
  /** A judgment: the whole opening, or the paragraph ranges the semantic search found (indexes, end exclusive). */
  | { kind: "case"; slug: string; paragraphs?: [number, number][] }
  /** An international item: its metadata line (`text`), and the character spans of its text to read, if any. */
  | { kind: "intl"; id: string; text: string; spans?: [number, number][] }
  /** A web page's extract, as the search returned it. */
  | { kind: "web"; text: string };

export interface Retrieved {
  answer: Answer;
  /** One per hit, laws first, then cases, then international items, then web pages, in the same order. */
  refs: SourceRef[];
}

const STOP = new Set(
  oneLetter(
    "a an the of in on to for and or is are was be by with what which who how when where why does do can under " +
    "about any as at from it its this that there their my me i please explain law laws bangladesh case cases get " +
    "must should may shall into than then them they he she his her has have had not no yes also been being such " +
    "কি কী কে কোন কিভাবে কীভাবে কেন এবং বা ও এর এই সে যে হয় হবে আছে করে করা জন্য সম্পর্কে বাংলাদেশে বাংলাদেশের আইন আইনে " +
    "করতে পেতে যায় যাবে"
  ).split(" "),
);

/** The words worth searching for: no stop words, no single letters. */
export function questionWords(question: string) {
  const { words } = parseQuery(question);
  return [...new Set(words.filter((w) => !STOP.has(w)))];
}

/** The sentence sharing the most words with the question, trimmed. */
export function bestSentence(source: string, words: string[]) {
  const sentences = source.split(/(?<=[.।;:])\s+/);
  let best = sentences[0] ?? "";
  let bestHits = -1;
  for (const s of sentences) {
    const lower = normalize(s);
    const hits = words.reduce((n, w) => n + (lower.includes(w) ? 1 : 0), 0);
    if (hits > bestHits) {
      best = s;
      bestHits = hits;
    }
  }
  return clip(best, 240);
}

/** The matching sources only, as the assistant answered before it could write. */
export async function answer(question: string, scope: Scope): Promise<Answer> {
  return (await retrieve(question, scope)).answer;
}

/** Any of the words, for a model-written list of search terms where no source holds them all; ranking still puts
 * the sources holding the most of them first. */
export const anyWordsQuery = (words: string[]) => toTsQuery(words)?.replace(/ & /g, " | ") ?? null;

export async function retrieve(question: string, scope: Scope, options: { anyWords?: boolean } = {}): Promise<Retrieved> {
  const words = questionWords(question);
  // Section numbers only count when the reader typed them, not in a model's list of terms
  const numbers = options.anyWords ? [] : parseQuery(question).numbers;
  const tsq = options.anyWords ? anyWordsQuery(words) : toTsQuery(words);
  const out: Answer = { query: question, scope, laws: [], cases: [], intl: [] };
  const lawRefs: SourceRef[] = [];
  const caseRefs: SourceRef[] = [];
  if (!tsq && !numbers.length) return { answer: out, refs: [] };
  // The international collection alongside: instruments with the laws, international cases with the judgments
  const intlFound = searchIntl(words, { instruments: scope !== "cases", cases: scope !== "laws" }).catch(() => []);

  if (scope !== "cases") {
    // The same search and ranking as the dashboard's law search, so the assistant cites what a reader would find
    const isProvision = (h: { kind: string }) => h.kind === "section" || h.kind === "rule";
    let hits = await searchLaws(question, 40, { anyWords: options.anyWords, words });
    // A question carries words the statute doesn't ("inherent powers of a *civil* court"). When no provision holds
    // them all, search again leaving out one word at a time and keep what most of those searches agree on; only
    // then any of the words (Postgres ranks those without regard to how rare a word is, so that comes last)
    if (!options.anyWords && words.length > 2 && !hits.some(isProvision)) hits = await leaveOneOut(question, words.slice(0, 6));
    if (!options.anyWords && words.length > 1 && !hits.some(isProvision)) hits = await searchLaws(question, 40, { anyWords: true, words });
    out.laws = hits
      .filter((h) => h.kind === "section" || h.kind === "rule")
      .slice(0, 4)
      .map((h) => {
        lawRefs.push(h.kind === "rule" ? { kind: "rule", lawSlug: h.slug, orderN: h.orderN!, n: h.n! } : { kind: "section", lawSlug: h.slug, n: h.n! });
        const unit = h.heading.en.startsWith("Article") ? "articles" : "sections";
        const label = h.kind === "rule" ? joinLabel(orderLabel(h.roman!, h.orderN!), ruleLabel(h.n!)) : sectionLabel(h.n!, unit);
        return {
          kind: "law" as const,
          id: h.kind === "rule" ? `${h.slug}-o-${h.orderN}-${h.n}` : `${h.slug}-s-${h.n}`,
          title: h.title,
          label,
          context: sourceLawName({ title: h.lawTitle.en, title_bn: h.lawTitle.bn, status: h.status }),
          snippet: { en: bestSentence(h.snippet.en, words), bn: bestSentence(h.snippet.bn, words) },
          href: h.kind === "rule" ? `/bd/laws/${h.slug}/order-${h.orderN}#rule-${h.n}` : `/bd/laws/${h.slug}/section-${h.n}`,
        };
      });
  }

  if (scope !== "laws" && tsq) {
    const found = unwrap(await db.rpc("search_judgments", { tsq, max_rows: 8 }));
    if (found.length) {
      const rows = unwrap(await db.from("judgments").select("slug,title,title_tr,citation,case_no,court,decided_on,date_known,judges,author,type,keywords,excerpt,language,published,paragraph_count,updated_at,paragraphs").in("slug", found.map((f) => f.slug)));
      const rank = new Map(found.map((f) => [f.slug, f.rank]));
      const top = Math.max(...found.map((f) => f.rank));
      const summaries = await summariesOf(rows);
      out.cases = rows
        .filter((j) => (rank.get(j.slug) ?? 0) >= top * 0.35)
        .sort((a, b) => (rank.get(b.slug) ?? 0) - (rank.get(a.slug) ?? 0))
        .slice(0, 4)
        .map((j) => {
          caseRefs.push({ kind: "case", slug: j.slug });
          const s = summaries.find((x) => x.slug === j.slug)!;
          const opening = (Array.isArray(j.paragraphs) ? (j.paragraphs as string[]).join(" ") : "").slice(0, 3500) || s.excerpt;
          return {
            kind: "case" as const,
            id: j.slug,
            title: text(j.title || j.case_no || j.citation, j.title_tr),
            label: { en: j.citation, bn: latinDigits(j.citation) },
            context: courtLabel(j.court),
            snippet: { en: bestSentence(opening, words), bn: bestSentence(opening, words) },
            href: `/bd/cases/${j.slug}`,
          };
        });
    }
  }
  const intl = await intlFound;
  out.intl = intl.map((x) => x.hit);
  return { answer: out, refs: [...lawRefs, ...caseRefs, ...intl.map((x) => x.ref)] };
}

/** Provisions found by the most leave-one-word-out searches, best first; ties keep the better search position. */
async function leaveOneOut(question: string, words: string[]) {
  const runs = await Promise.all(words.map((_, i) => searchLaws(question, 20, { words: words.filter((__, j) => j !== i) })));
  const tally = new Map<string, { hit: Awaited<ReturnType<typeof searchLaws>>[number]; votes: number; best: number }>();
  for (const run of runs) {
    run.filter((h) => h.kind === "section" || h.kind === "rule").forEach((hit, position) => {
      const t = tally.get(hit.id) ?? { hit, votes: 0, best: position };
      t.votes++;
      t.best = Math.min(t.best, position);
      tally.set(hit.id, t);
    });
  }
  return [...tally.values()].sort((a, b) => b.votes - a.votes || a.best - b.best).map((t) => t.hit);
}

const joinLabel = (a: Text, b: Text): Text => ({ en: `${a.en}, ${b.en}`, bn: `${a.bn}, ${b.bn}` });

/* -------------------------------------------------------------- allowance */

/** Months run on Bangladesh time (UTC+6, no daylight saving). */
export function monthStart(now = new Date()) {
  const dhaka = new Date(now.getTime() + 6 * 3_600_000);
  return new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), 1) - 6 * 3_600_000);
}

export interface Pool {
  orgId: string;
  used: number;
  limit: number;
  resetsAt: string;
}

export interface Usage {
  used: number;
  limit: number | null;
  resetsAt: string;
  /** The campus's monthly question pool, when the reader is on a licensed network; null otherwise */
  pool: Pool | null;
}

/** Today's own questions against the plan's daily allowance (resets at the next Dhaka midnight), plus the campus pool
 * when the address is on one. Own use counts only questions the pool didn't pay for. */
export async function usage(userId: string, ip?: string | null): Promise<Usage> {
  const start = dayStart();
  const [{ dailyQuestions, org }, used] = await Promise.all([
    entitlementsOf(userId, ip),
    // A file of the last answer ("word file a dao") isn't a question
    db.from("assistant_questions").select("id", { count: "exact", head: true }).eq("user_id", userId).is("org_id", null).gte("created_at", start.toISOString()).or("answer->>kind.is.null,answer->>kind.neq.file"),
  ]);
  const pool = org
    ? { orgId: org.id, used: (await orgUsage(org.id)).questions, limit: org.monthlyQuestions, resetsAt: nextMonth(monthStart()).toISOString() }
    : null;
  return { used: used.count ?? 0, limit: dailyQuestions, resetsAt: new Date(start.getTime() + 86_400_000).toISOString(), pool };
}

/** Whether this question is paid for by the campus pool (it has questions left this month). */
export const onPool = (u: Usage): u is Usage & { pool: Pool } => !!u.pool && u.pool.used < u.pool.limit;

/** Throws when the reader's plan has no questions left today. */
export function assertAllowance(u: { used: number; limit: number | null }) {
  if (u.limit !== null && u.used >= u.limit) {
    throw new HttpError("forbidden", "You've used today's questions. Upgrade your plan or come back tomorrow.", { allowance: "exhausted" });
  }
}

/* ---------------------------------------------------------------- pinned */

/** What the reader asked from: a law, one of its sections, or a judgment. */
export type AskContext = { kind: "law"; slug: string; n?: string } | { kind: "case"; slug: string };

/** The page the reader asked from, as a source that leads the answer's list; null when it can't be found. A law
 * without a section stands for its first sections' worth of text through its long title. */
export async function pinnedSource(ctx: AskContext): Promise<{ hit: SourceHit; ref: SourceRef } | null> {
  if (ctx.kind === "case") {
    const { data: j } = await db.from("judgments").select("slug,title,title_tr,citation,case_no,court,excerpt,published").eq("slug", ctx.slug).maybeSingle();
    if (!j?.published) return null;
    return {
      hit: {
        kind: "case",
        id: j.slug,
        title: text(j.title || j.case_no || j.citation, j.title_tr),
        label: { en: j.citation, bn: latinDigits(j.citation) },
        context: courtLabel(j.court),
        snippet: { en: clip(j.excerpt ?? "", 240), bn: clip(j.excerpt ?? "", 240) },
        href: `/bd/cases/${j.slug}`,
      },
      ref: { kind: "case", slug: j.slug },
    };
  }
  const { data: law } = await db.from("laws").select("slug,title,title_bn,unit,status,published").eq("slug", ctx.slug).maybeSingle();
  if (!law?.published) return null;
  const first = ctx.n
    ? await db.from("law_sections").select("n,title,title_tr").eq("law_slug", law.slug).eq("n", ctx.n).maybeSingle()
    : await db.from("law_sections").select("n,title,title_tr").eq("law_slug", law.slug).order("sort_order").limit(1).maybeSingle();
  const s = first.data;
  if (!s) return null;
  const unit = law.unit === "articles" ? "articles" : "sections";
  return {
    hit: {
      kind: "law",
      id: `${law.slug}-s-${s.n}`,
      title: text(s.title, s.title_tr),
      label: sectionLabel(s.n, unit),
      context: sourceLawName(law),
      snippet: { en: s.title, bn: s.title_tr ?? s.title },
      href: `/bd/laws/${law.slug}/section-${s.n}`,
    },
    ref: { kind: "section", lawSlug: law.slug, n: s.n },
  };
}

/** Puts the pinned source first (dropping its repeat), keeping the lists' sizes. */
export function withPinned(r: Retrieved, pinned: { hit: SourceHit; ref: SourceRef } | null): Retrieved {
  if (!pinned) return r;
  const lawCount = r.answer.laws.length;
  const caseCount = r.answer.cases.length;
  const laws = r.answer.laws.map((hit, i) => ({ hit, ref: r.refs[i]! })).filter((x) => x.hit.id !== pinned.hit.id);
  const cases = r.answer.cases.map((hit, i) => ({ hit, ref: r.refs[lawCount + i]! })).filter((x) => x.hit.id !== pinned.hit.id);
  if (pinned.hit.kind === "law") laws.unshift(pinned);
  else cases.unshift(pinned);
  const l = laws.slice(0, 5);
  const c = cases.slice(0, 4);
  const intlRefs = r.refs.slice(lawCount + caseCount);
  return { answer: { ...r.answer, laws: l.map((x) => x.hit), cases: c.map((x) => x.hit) }, refs: [...l.map((x) => x.ref), ...c.map((x) => x.ref), ...intlRefs] };
}
