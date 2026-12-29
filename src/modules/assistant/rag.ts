import { z } from "zod";
import { aiConfigured, generateJson } from "../../lib/ai/gemini.js";
import { embedQueries, vectorLiteral } from "../../lib/ai/embed.js";
import { tracked, type Caller } from "../../lib/ai/usage.js";
import { logger } from "../../lib/logger.js";
import { webSearch } from "../../lib/ai/web.js";
import { db } from "../../lib/supabase.js";
import { clip, courtLabel, latinDigits, orderLabel, ruleLabel, sectionLabel, text, sourceLawName, oneLetter, presentLaws, schedulesNamed } from "../catalogue/shared.js";
import { intlHitOf, type IntlRow } from "./intl.js";
import { provisionText, ruleRef, sectionRef, type ChunkKind } from "./chunking.js";
import { scheduleExtract } from "./schedule-text.js";
import { retrieve, type Lang, type Retrieved, type Scope, type SourceHit, type SourceRef } from "./service.js";

// Lexi's retrieval: what the library holds that answers the question. The model first turns the question into a
// search plan (two to four queries in the law's own English terms, and the provisions it thinks apply); those run as
// semantic searches over the embedded chunks (ai_chunks) and as keyword searches; the candidates are read back from
// their sources and a quick model pass keeps the ten that actually help, in the order they help. Each kept source
// then reaches the answer with the passages the search found (not just its opening), so the written answer can
// quote the section, the exception and the holding.

export type Turn = { question: string; answer: string | null };

/* ------------------------------------------------------------------ plan */

/** A provision as a model names it; `targetsOf` finds it in the catalogue. */
export const provisionSchema = z.object({
  act: z.string().max(120),
  actBn: z.string().max(160).optional(),
  kind: z.enum(["section", "article", "order", "rule"]),
  number: z.string().max(12),
  rule: z.string().max(12).optional(),
});

const planSchema = z.object({
  // Which law the question is about: Bangladeshi law, international law, or both (a treaty and its Bangladeshi use)
  jurisdiction: z.enum(["bangladesh", "international", "both"]).optional(),
  // Retrieval queries in the statute's own English words, each a different angle on the question
  queries: z.array(z.string().max(300)).max(4),
  // The parts of the statute book that answer it, as the model understood the question: a section (or a
  // Constitution article), a whole Order of the Code of Civil Procedure, or one rule of an Order
  provisions: z
    .array(
      z.object({
        act: z.string().max(120),
        // The act's Bangla title as enacted: laws passed since 1987 are in Bangla and the catalogue knows them by it
        actBn: z.string().max(160).optional(),
        kind: z.enum(["section", "article", "order", "rule"]),
        // The section, article or Order number as written in the act ("299", "102", "21"); Roman numerals allowed for an Order
        number: z.string().max(12),
        // For a rule: its number within the Order
        rule: z.string().max(12).optional(),
      }),
    )
    .max(8)
    .optional(),
});
export type Plan = z.infer<typeof planSchema>;

const PLAN_INSTRUCTION = [
  "You plan a search of a library of Bangladeshi law (acts and their sections, the Constitution's articles, the Code of Civil Procedure's Orders and Rules, Supreme Court judgments) and international law (treaties and the judgments of international courts).",
  "Read the reader's question the way a Bangladeshi lawyer would, whatever its language or spelling: English, Bangla, Bangla in Latin letters (\"jamin na pele ki korbo\"), shorthand (\"o. 21\", \"s.302 PC\", \"CrPC 497\", \"art 102\"), typos, or everyday words with no legal terms at all (\"my landlord is throwing me out\"). Work out what they actually want before planning.",
  "Write 2 to 4 short English search queries that together cover what a complete answer needs: the definition, the rule, the exceptions, the punishment or remedy, the procedure, the leading cases. Use the words a statute or judgment would use (\"culpable homicide\", \"grave and sudden provocation\", \"execution of decrees\", \"anticipatory bail\"), not the reader's everyday words. No section numbers in the queries.",
  "In \"provisions\", list up to eight parts of Bangladeshi statutes that most directly answer it, each with its kind: \"section\" (a section of an act: Penal Code 299), \"article\" (an article of the Constitution: 102), \"order\" (a whole Order of the Code of Civil Procedure: \"order 21\", \"Order XXI\", \"execution of a decree\" → order 21), or \"rule\" (one rule of an Order: Order 39 rule 1 → kind rule, number 39, rule 1). Mind the difference: \"order 21 of the CPC\" is Order XXI (execution), not section 21; \"section 21 CPC\" is the section. Name the provisions the reader asked for first, then the ones a complete answer needs. Give \"act\" as the act's usual English short name and, for an act passed in Bangla (most acts since 1987: যৌতুক নিরোধ আইন, ২০১৮; নারী ও শিশু নির্যাতন দমন আইন, ২০০০; শ্রম আইন, ২০০৬), also \"actBn\": its Bangla title without the year. Leave it empty when unsure.",
  "In \"jurisdiction\", say what the question is about: \"bangladesh\" (Bangladeshi law: its acts, courts and procedure; most questions), \"international\" (treaties, international courts, the law between states), or \"both\" (e.g. how a treaty applies in Bangladesh, refugees, human rights in Bangladesh).",
  "For a follow-up, read it in the light of the earlier turns: the queries and provisions must be about what the follow-up asks.",
].join("\n");

/** The search plan for a question, or null without a model (or when it fails): the keyword search still runs. */
export async function searchPlan(question: string, earlier: Turn[], caller: Caller): Promise<Plan | null> {
  if (!aiConfigured()) return null;
  const chat = earlier.length ? `${earlier.slice(-3).map((t) => `Earlier question: ${t.question.slice(0, 300)}`).join("\n")}\n` : "";
  // Understanding the question is the step everything else rests on: the quick model, and if its reply fails or
  // doesn't fit the shape, the quick model once more (the main model's free quota is a few dozen calls a day, kept
  // for writing answers)
  for (const fast of [true, true]) {
    try {
      const out = await tracked("assistant.plan", caller, () =>
        generateJson({ purpose: "assistant.plan", fast, system: PLAN_INSTRUCTION, input: `${chat}Question: ${question}`, maxOutputTokens: 1_000, thinking: "minimal", budgetMs: fast ? 7_000 : 9_000 }, planSchema),
      );
      return out.value;
    } catch (err) {
      logger.warn({ err: (err as Error).message, fast }, "search plan failed");
    }
  }
  return null;
}

/* ------------------------------------------------------------ candidates */

interface Candidate {
  kind: ChunkKind;
  ref: string;
  score: number;
  /** Named by the reader or the plan (a section number with its act): always kept, ahead of the ranking. */
  pinned?: boolean;
  /** The chunk spans the semantic search found (judgments: paragraph indexes; others: characters). */
  spans: [number, number][];
  /** A keyword hit already built by the catalogue search, so it needn't be read again. */
  hit?: SourceHit;
  sourceRef?: SourceRef;
}

const kindsFor = (scope: Scope): ChunkKind[] =>
  scope === "laws" ? ["section", "rule", "intl_instrument"] : scope === "cases" ? ["judgment", "intl_case"] : ["section", "rule", "judgment", "intl_instrument", "intl_case"];

const key = (kind: ChunkKind, ref: string) => `${kind}:${ref}`;

/** The chunk kind and reference a keyword search's source points at. */
function keyOf(ref: SourceRef): { kind: ChunkKind; ref: string } | null {
  if (ref.kind === "section") return { kind: "section", ref: `${ref.lawSlug}|${ref.n}` };
  if (ref.kind === "rule") return { kind: "rule", ref: `${ref.lawSlug}|${ref.orderN}|${ref.n}` };
  if (ref.kind === "case") return { kind: "judgment", ref: ref.slug };
  if (ref.kind === "web") return null;
  return { kind: ref.id.startsWith("INS-") ? "intl_instrument" : "intl_case", ref: ref.id };
}

const PER_QUERY = 24;
/** Below this cosine similarity a semantic hit is noise (the nearest chunk of an unrelated act). */
const MIN_SIMILARITY = 0.55;
const CANDIDATES = 36;
const KEEP = 10;
const SPANS_PER_SOURCE = 3;

/** Semantic hits for the queries, merged by source: the best similarity, a little more for each query that found it. */
async function semanticCandidates(queries: string[], scope: Scope): Promise<Map<string, Candidate>> {
  const out = new Map<string, Candidate>();
  const vectors = await embedQueries(queries);
  if (!vectors.length) return out;
  const kinds = kindsFor(scope);
  const results = await Promise.all(vectors.map((v) => db.rpc("match_chunks", { query: vectorLiteral(v), kinds, max_rows: PER_QUERY })));
  for (const r of results) {
    if (r.error) {
      logger.warn({ err: r.error.message }, "semantic search failed");
      continue;
    }
    for (const row of r.data) {
      if (row.similarity < MIN_SIMILARITY) continue;
      const k = key(row.kind as ChunkKind, row.ref);
      const c = out.get(k) ?? { kind: row.kind as ChunkKind, ref: row.ref, score: 0, spans: [] };
      c.score = Math.max(c.score, row.similarity) + (out.has(k) ? 0.03 : 0);
      if (!c.spans.some(([a, b]) => a === row.span_from && b === row.span_to) && c.spans.length < SPANS_PER_SOURCE) c.spans.push([row.span_from, row.span_to]);
      out.set(k, c);
    }
  }
  return out;
}

/** Keyword hits (the catalogue's own search) and the plan's named provisions, as candidates with a fixed score. */
function addKnown(into: Map<string, Candidate>, found: { hit: SourceHit; ref: SourceRef }[], score: number, pinned = false) {
  found.forEach(({ hit, ref }, i) => {
    const k0 = keyOf(ref);
    if (!k0) return;
    const k = key(k0.kind, k0.ref);
    const c = into.get(k) ?? { kind: k0.kind, ref: k0.ref, score: 0, spans: [] };
    c.score = Math.max(c.score, score - i * 0.01) + (into.has(k) ? 0.05 : 0);
    c.pinned ||= pinned;
    c.hit ??= hit;
    c.sourceRef ??= ref;
    into.set(k, c);
  });
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const fromRoman = (r: string) => [...r.toLowerCase()].reduce((n, ch, i, a) => (ROMAN[ch]! < (ROMAN[a[i + 1]!] ?? 0) ? n - ROMAN[ch]! : n + ROMAN[ch]!), 0);
const toRoman = (n: number) =>
  [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]].reduce<[number, string]>(([left, out], [v, s]) => {
    let l = left as number;
    let o = out;
    while (l >= (v as number)) {
      o += s as string;
      l -= v as number;
    }
    return [l, o];
  }, [n, ""])[1];

/** The CPC Orders the reader named ("order 21", "Order XXI", "আদেশ ২১"), as Roman numerals. */
export const ordersIn = (question: string) =>
  [...new Set([...latinDigits(question).matchAll(/(?:\border|আদেশ)\s*(\d{1,2}|[ivxlc]{1,7})\b/gi)].map((m) => (/^\d+$/.test(m[1]!) ? toRoman(Number(m[1])) : toRoman(fromRoman(m[1]!)))))];

/** The section numbers the reader typed ("section 375 of the crpc", "ধারা ৩০২", "s. 21"), with Latin digits; a number
 * that names an Order or a Rule ("order 21", "rule 5") isn't a section. */
export const numbersIn = (question: string) => {
  const plain = latinDigits(question).replace(/(?:\border|\brule|আদেশ|বিধি)\s*(?:\d{1,3}|[ivxlc]{1,7})\b/gi, " ");
  return [...new Set([...plain.matchAll(/\b(\d{1,4}[A-Za-z]{0,2})\b/g)].map((m) => m[1]!.toLowerCase()))];
};

/** The act the reader named, as the catalogue titles it ("crpc" → Code of Criminal Procedure), or null. */
function actIn(question: string): string | null {
  const q = question.toLowerCase();
  const names = Object.keys(ACT_ALIASES).sort((a, b) => b.length - a.length);
  const hit = names.find((a) => new RegExp(`(?:^|[^a-z])${a.replace(/[.]/g, "\\.")}(?:$|[^a-z])`).test(q));
  return hit ? ACT_ALIASES[hit]! : null;
}

const pairs = (r: Retrieved) => {
  const hits = [...r.answer.laws, ...r.answer.cases, ...(r.answer.intl ?? [])];
  return hits.map((hit, i) => ({ hit, ref: r.refs[i]! }));
};

/* --------------------------------------------------------------- sources */

/** A candidate read back from its source: how the reader sees it, where its text lives, and the text for ranking. */
interface Loaded {
  hit: SourceHit;
  ref: SourceRef;
  excerpt: string;
}

const lawKey = (slug: string, n: string) => `${slug}|${n}`;

async function loadSections(cands: Candidate[]): Promise<Map<string, Loaded>> {
  const out = new Map<string, Loaded>();
  if (!cands.length) return out;
  const bySlug = new Map<string, string[]>();
  for (const c of cands) {
    const [slug, n] = c.ref.split("|") as [string, string];
    bySlug.set(slug, [...(bySlug.get(slug) ?? []), n]);
  }
  const { data: laws } = await db.from("laws").select("slug,title,title_bn,unit,status").in("slug", [...bySlug.keys()]).eq("published", true);
  const heads = new Map((laws ?? []).map((l) => [l.slug, l]));
  await Promise.all(
    [...bySlug].map(async ([slug, ns]) => {
      const law = heads.get(slug);
      if (!law) return;
      const { data } = await db.from("law_sections").select("n,title,title_tr,body").eq("law_slug", slug).in("n", ns);
      for (const s of data ?? []) {
        const unit = law.unit === "articles" ? "articles" : "sections";
        const body = provisionText(s.body);
        out.set(key("section", lawKey(slug, s.n)), {
          hit: {
            kind: "law",
            id: `${slug}-s-${s.n}`,
            title: text(s.title, s.title_tr),
            label: sectionLabel(s.n, unit),
            context: sourceLawName(law),
            snippet: { en: clip(body, 240), bn: clip(body, 240) },
            href: `/bd/laws/${slug}/section-${s.n}`,
          },
          ref: { kind: "section", lawSlug: slug, n: s.n },
          excerpt: `${s.title}\n${body}`,
        });
      }
    }),
  );
  return out;
}

async function loadRules(cands: Candidate[]): Promise<Map<string, Loaded>> {
  const out = new Map<string, Loaded>();
  if (!cands.length) return out;
  const slugs = [...new Set(cands.map((c) => c.ref.split("|")[0]!))];
  const [{ data: laws }, { data: orders }] = await Promise.all([
    db.from("laws").select("slug,title,title_bn,status").in("slug", slugs).eq("published", true),
    db.from("law_orders").select("id,law_slug,n,roman").in("law_slug", slugs),
  ]);
  const heads = new Map((laws ?? []).map((l) => [l.slug, l]));
  const orderOf = new Map((orders ?? []).map((o) => [`${o.law_slug}|${o.n}`, o]));
  await Promise.all(
    cands.map(async (c) => {
      const [slug, orderN, n] = c.ref.split("|") as [string, string, string];
      const law = heads.get(slug);
      const order = orderOf.get(`${slug}|${orderN}`);
      if (!law || !order) return;
      const { data: r } = await db.from("law_rules").select("n,title,body,translation").eq("order_id", order.id).eq("n", n).maybeSingle();
      if (!r) return;
      const body = provisionText(r.body);
      out.set(key("rule", c.ref), {
        hit: {
          kind: "law",
          id: `${slug}-o-${orderN}-${n}`,
          title: text(r.title, (r.translation as { t?: string } | null)?.t ?? null),
          label: { en: `${orderLabel(order.roman, order.n).en}, ${ruleLabel(n).en}`, bn: `${orderLabel(order.roman, order.n).bn}, ${ruleLabel(n).bn}` },
          context: sourceLawName(law),
          snippet: { en: clip(body, 240), bn: clip(body, 240) },
          href: `/bd/laws/${slug}/order-${orderN}#rule-${n}`,
        },
        ref: { kind: "rule", lawSlug: slug, orderN, n },
        excerpt: `${r.title}\n${body}`,
      });
    }),
  );
  return out;
}

async function loadJudgments(cands: Candidate[]): Promise<Map<string, Loaded>> {
  const out = new Map<string, Loaded>();
  if (!cands.length) return out;
  const { data } = await db.from("judgments").select("slug,title,title_tr,citation,case_no,court,excerpt,paragraphs,published").in("slug", cands.map((c) => c.ref)).eq("published", true);
  for (const j of data ?? []) {
    const c = cands.find((x) => x.ref === j.slug)!;
    const paras = Array.isArray(j.paragraphs) ? (j.paragraphs as string[]) : [];
    const passages = c.spans.length ? c.spans.map(([a, b]) => paras.slice(a, b).join("\n\n")) : [paras.slice(0, 3).join("\n\n")];
    out.set(key("judgment", j.slug), {
      hit: {
        kind: "case",
        id: j.slug,
        title: text(j.title || j.case_no || j.citation, j.title_tr),
        label: { en: j.citation, bn: latinDigits(j.citation) },
        context: courtLabel(j.court),
        snippet: { en: clip(passages[0] ?? j.excerpt ?? "", 240), bn: clip(passages[0] ?? j.excerpt ?? "", 240) },
        href: `/bd/cases/${j.slug}`,
      },
      ref: { kind: "case", slug: j.slug, ...(c.spans.length && { paragraphs: c.spans }) },
      excerpt: `${j.title} (${j.citation})\n${passages.join("\n…\n")}`,
    });
  }
  return out;
}

async function loadIntl(cands: Candidate[]): Promise<Map<string, Loaded>> {
  const out = new Map<string, Loaded>();
  if (!cands.length) return out;
  const instruments = cands.filter((c) => c.kind === "intl_instrument");
  const cases = cands.filter((c) => c.kind === "intl_case");
  const [a, b] = await Promise.all([
    instruments.length ? db.from("intl_instruments").select("public_id,name,name_bn,year,url,notes,notes_bn,category,publisher").in("public_id", instruments.map((c) => c.ref)).eq("published", true) : null,
    cases.length ? db.from("intl_cases").select("public_id,name,name_bn,year,url,notes,notes_bn,court,kind,case_ref").in("public_id", cases.map((c) => c.ref)).eq("published", true) : null,
  ]);
  const rows: IntlRow[] = [
    ...(a?.data ?? []).map((r) => ({ ...r, kind: "instrument" as const })),
    ...(b?.data ?? []).map(({ kind, ...r }) => ({ ...r, kind: "case" as const, case_kind: kind })),
  ];
  await Promise.all(
    rows.map(async (row) => {
      const c = cands.find((x) => x.ref === row.public_id)!;
      const { hit, ref } = intlHitOf(row);
      const spans = c.spans.length ? c.spans : ([[0, 1_800]] as [number, number][]);
      const slices = await Promise.all(spans.map(([from, to]) => db.rpc("intl_body_slice", { kind: c.kind, item: row.public_id, from_at: from, to_at: to })));
      const passages = slices.map((s) => (typeof s.data === "string" ? s.data : "")).filter(Boolean);
      out.set(key(c.kind, row.public_id), {
        hit: { ...hit, snippet: { en: clip(passages[0] ?? row.notes, 240), bn: clip(passages[0] ?? row.notes_bn ?? row.notes, 240) } },
        ref: ref.kind === "intl" ? { ...ref, spans } : ref,
        excerpt: `${row.name}\n${passages.join("\n…\n")}`,
      });
    }),
  );
  return out;
}

async function loadAll(cands: Candidate[]): Promise<Map<string, Loaded>> {
  const by = (kind: ChunkKind) => cands.filter((c) => c.kind === kind);
  const maps = await Promise.all([loadSections(by("section")), loadRules(by("rule")), loadJudgments(by("judgment")), loadIntl([...by("intl_instrument"), ...by("intl_case")])]);
  return new Map(maps.flatMap((m) => [...m]));
}

/* ---------------------------------------------------------------- rerank */

// One grade per passage: 0 unrelated, 1 loosely related, 2 relevant, 3 answers the question directly
const rerankSchema = z.object({ grades: z.array(z.number().int().min(0).max(3)) });

/** The candidates that actually help, best first: a quick model pass grades every passage (0 unrelated … 3 answers
 * it directly) and those graded 2 or more are kept; the score order when the model can't be reached. Grading each
 * passage is steadier than asking which to drop. */
async function rerank(question: string, earlier: Turn[], items: { excerpt: string }[], caller: Caller): Promise<number[]> {
  const byScore = items.map((_, i) => i);
  if (!aiConfigured() || items.length <= 2) return byScore;
  const list = items.map((it, i) => `[${i + 1}] ${it.excerpt.replace(/\s+/g, " ").slice(0, 700)}`).join("\n\n");
  const chat = earlier.length ? `Earlier questions in this chat: ${earlier.slice(-3).map((t) => t.question.slice(0, 200)).join(" | ")}\n` : "";
  try {
    const out = await tracked("assistant.rerank", caller, () =>
      generateJson(
        {
          purpose: "assistant.rerank",
          fast: true,
          system: [
            "Grade how much each numbered library passage helps answer the question, in \"grades\": one integer per passage, in order, exactly as many as there are passages.",
            "3 = it answers the question directly (the provision that defines, governs, punishes or excepts what is asked; a judgment or treaty passage on the very point). 2 = it covers a necessary part of the answer (an exception, the punishment, the procedure, the other side of a comparison). 1 = it is loosely related, the same area of law but not what was asked. 0 = it merely shares words with the question or is about something else.",
            "Be strict: a passage from a different act or a different subject is 0 even if it mentions a word of the question.",
          ].join("\n"),
          input: `${chat}Question: ${question}\n\nPassages:\n\n${list}`,
          maxOutputTokens: 400,
          thinking: "minimal",
          budgetMs: 10_000,
        },
        rerankSchema,
      ),
    );
    const grades = out.value.grades;
    if (grades.length !== items.length) throw new Error(`graded ${grades.length} of ${items.length}`);
    const ranked = byScore.map((i) => ({ i, g: grades[i]! })).sort((a, b) => b.g - a.g || a.i - b.i);
    const good = ranked.filter((x) => x.g >= 2).map((x) => x.i);
    // Nothing really fits: the few loosely related ones still give the model something of the library to lean on
    return good.length ? good : ranked.filter((x) => x.g >= 1).slice(0, 3).map((x) => x.i);
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "rerank failed");
    return byScore;
  }
}

/* ------------------------------------------------------------- retrieval */

/** The sources for a question: semantic and keyword searches merged, read back and reranked. */
export async function retrieveWithRag(question: string, scope: Scope, lang: Lang, caller: Caller, earlier: Turn[] = []): Promise<Retrieved> {
  const plan = await searchPlan(question, earlier, caller);
  // The model's reading of what the question is about keeps the other side's sources out
  const allow = (k: ChunkKind) =>
    plan?.jurisdiction === "bangladesh" ? !k.startsWith("intl_") : plan?.jurisdiction === "international" ? k.startsWith("intl_") || k === "section" : true;
  logger.debug({ queries: plan?.queries, provisions: plan?.provisions }, "rag plan");
  const queries = [...new Set([question, ...(plan?.queries ?? [])].map((q) => q.trim()).filter(Boolean))].slice(0, 5);
  const [semantic, keyword, understood] = await Promise.all([
    semanticCandidates(queries, scope),
    // The catalogue's own keyword search, on the question and on each of the plan's queries
    Promise.all([retrieve(question, scope), ...(plan?.queries ?? []).slice(0, 4).map((q) => retrieve(q, scope, { anyWords: true }))]).catch(() => [] as Retrieved[]),
    scope === "cases" ? Promise.resolve([] as Candidate[]) : plan ? namedProvisions(plan.provisions ?? []) : guessedProvisions(question),
  ]);
  // A repealed act named from memory: the act in its place leads, the old one stays behind it. The sections read from
  // the new act's contents also replace numbers the model gave for it, which may be the old act's
  const acts = [...understood.map(actOf), ...(scope === "cases" ? [] : await (plan ? actsNamed(plan.provisions ?? []) : actsInQuestion(question)))];
  const present = await presentProvisions(question, acts, caller);
  const read = new Set(present.map(actOf));
  const named = [...present, ...understood.filter((c) => !read.has(actOf(c)))];
  const cands = semantic;
  // The question's own keyword hits count more than the plan's (an any-word search is noisier); an international
  // item found by its name is a strong match either way
  keyword.forEach((r, i) => {
    const found = pairs(r);
    addKnown(cands, found.filter((x) => x.hit.kind !== "intl"), i === 0 ? 0.6 : 0.45);
    addKnown(cands, found.filter((x) => x.hit.kind === "intl"), 0.65);
  });
  // The provisions the model understood the reader to be asking about stay, whatever the ranking says
  for (const n of named) {
    const k = key(n.kind, n.ref);
    const c = cands.get(k);
    cands.set(k, { ...(c ?? n), score: Math.max(c?.score ?? 0, n.score), spans: c?.spans ?? [], pinned: true });
  }
  // The best candidates, with room kept for each kind (one law's chunks mustn't crowd out the judgments and treaties)
  const sorted = [...cands.values()].filter((c) => c.pinned || allow(c.kind)).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.score - a.score);
  const room: Record<ChunkKind, number> = { section: 18, rule: 8, judgment: 8, intl_instrument: 6, intl_case: 6 };
  const top: Candidate[] = [];
  for (const c of sorted) {
    if (top.length >= CANDIDATES) break;
    if (c.pinned || room[c.kind] > 0) {
      top.push(c);
      room[c.kind]--;
    }
  }
  const loaded = await loadAll(top);
  const items = top.map((c) => ({ c, l: loaded.get(key(c.kind, c.ref)) })).filter((x): x is { c: Candidate; l: Loaded } => !!x.l);
  const pinnedItems = items.filter((x) => x.c.pinned);
  const rest = items.filter((x) => !x.c.pinned);
  const order = await rerank(question, earlier, rest.map((x) => x.l), caller);
  const chosen = [...pinnedItems, ...order.map((i) => rest[i]!)].slice(0, KEEP);
  const kept = [...chosen, ...(await schedulesOf(chosen))];
  logger.debug({ kept: kept.map((x) => `${x.l.hit.label.en} · ${x.l.hit.context.en}`.slice(0, 60)) }, "rag kept");
  // The answer lists laws, then cases, then international items; the refs follow the same order. The rules of an
  // Order the reader named come first, by rule number
  // The named provisions come first, in the order the model named them
  const rank = new Map(named.map((n, i) => [key(n.kind, n.ref), i]));
  const laws = kept
    .filter((x) => x.l.hit.kind === "law")
    .map((x, i) => ({ x, i, r: rank.get(key(x.c.kind, x.c.ref)) ?? 1_000 + i }))
    .sort((a, b) => a.r - b.r)
    .map((y) => y.x);
  const cases = kept.filter((x) => x.l.hit.kind === "case");
  const intl = kept.filter((x) => x.l.hit.kind === "intl");
  const ordered = [...laws, ...cases, ...intl];
  // The web, as a last resort: the library had nothing that helps, or the question is about something recent
  const web = ordered.length === 0 || RECENT.test(question) ? await webSources(plan?.queries[0] ?? question) : [];
  logger.info({ question: question.slice(0, 80), queries: queries.length, candidates: cands.size, kept: ordered.length, web: web.length, lang }, "rag retrieval");
  return {
    answer: { query: question, scope, laws: laws.map((x) => x.l.hit), cases: cases.map((x) => x.l.hit), intl: intl.map((x) => x.l.hit), ...(web.length && { web: web.map((w) => w.hit) }) },
    refs: [...ordered.map((x) => x.l.ref), ...web.map((w) => w.ref)],
  };
}

/** The schedules the chosen sections speak of: a table that punishes "any drug in serial 5 of class A of the First
 * Schedule" can't be read without it. Two at most. */
async function schedulesOf(chosen: { c: Candidate; l: Loaded }[]) {
  const sections = chosen.filter((x) => x.c.kind === "section");
  const slugs = [...new Set(sections.map((x) => x.c.ref.split("|")[0]!))];
  if (!slugs.length) return [];
  const { data } = await db.from("law_sections").select("law_slug,n").in("law_slug", slugs).like("n", "s%").order("n");
  if (!data?.length) return [];
  const have = new Set(sections.map((x) => x.c.ref));
  const refs = sections.flatMap((x) => {
    const slug = x.c.ref.split("|")[0]!;
    return schedulesNamed(x.l.excerpt, data.filter((d) => d.law_slug === slug).map((d) => d.n)).map((n) => sectionRef(slug, n));
  });
  const cands: Candidate[] = [...new Set(refs)].filter((r) => !have.has(r)).slice(0, 2).map((ref) => ({ kind: "section", ref, score: 0.5, spans: [] }));
  const loaded = await loadSections(cands);
  return cands.flatMap((c) => (loaded.get(key(c.kind, c.ref)) ? [{ c, l: loaded.get(key(c.kind, c.ref))! }] : []));
}

/** A question about something the library can't hold yet: the latest, this year's, a new amendment or law. */
const RECENT = /\b(?:latest|recent|recently|new|newly|current|currently|this year|today|202[4-9]|amend(?:ed|ment)s?\s+in\s+20\d\d)\b|সাম্প্রতিক|সর্বশেষ|নতুন\s*আইন|চলতি|এ\s*বছর/i;

/** Web extracts as sources: a title, the page's address as its link, and the extract as its text. */
async function webSources(query: string): Promise<{ hit: SourceHit; ref: SourceRef }[]> {
  const results = await webSearch(query);
  return results.map((r) => {
    const host = (() => {
      try {
        return new URL(r.url).hostname.replace(/^www\./, "");
      } catch {
        return r.url;
      }
    })();
    return {
      hit: { kind: "web" as const, id: r.url, title: { en: r.title, bn: r.title }, label: { en: host, bn: host }, context: { en: "Web", bn: "ওয়েব" }, snippet: { en: r.content.slice(0, 240), bn: r.content.slice(0, 240) }, href: r.url },
      ref: { kind: "web" as const, text: `${r.title}\n${r.content}` },
    };
  });
}

/** The usual short names of the acts readers and the model name, as the catalogue titles them. */
const ACT_ALIASES: Record<string, string> = {
  crpc: "Code of Criminal Procedure",
  "cr.p.c": "Code of Criminal Procedure",
  "code of criminal procedure": "Code of Criminal Procedure",
  cpc: "Code of Civil Procedure",
  "c.p.c": "Code of Civil Procedure",
  "code of civil procedure": "Code of Civil Procedure",
  "penal code": "Penal Code",
  pc: "Penal Code",
  ipc: "Penal Code",
  bpc: "Penal Code",
  "evidence act": "Evidence Act",
  "contract act": "Contract Act",
  constitution: "Constitution of the People",
  "ni act": "Negotiable Instruments Act",
  "negotiable instruments act": "Negotiable Instruments Act",
  "specific relief act": "Specific Relief Act",
  "limitation act": "Limitation Act",
  "transfer of property act": "Transfer of Property Act",
  "companies act": "Companies Act",
  "family courts ordinance": "Family Courts Ordinance",
  "muslim family laws ordinance": "Muslim Family Laws Ordinance",
  "arbitration act": "Arbitration Act",
  "digital security act": "Digital Security Act",
  "cyber security act": "Cyber Security Act",
  "nari o shishu nirjatan daman ain": "Nari-O-Shishu Nirjatan Daman Ain",
  "dowry prohibition act": "Dowry Prohibition Act",
  "labour act": "Labour Act",
  "income tax act": "Income Tax Act",
};

/** The catalogue's law for an act's name as the plan (or the reader) wrote it: an alias, else the title; the
 * principal act over its amendment acts, the most read first. */
/** The words of an act's name that tell it from other acts. */
export const tellingWords = (name: string) =>
  oneLetter(name).split(/[^\p{L}\p{M}]+/u).filter((w) => w.length > 2 && !/^(?:the|and|for|act|ordinance|code|law|bangladesh|আইন|অধ্যাদেশ|এবং|বাংলাদেশ)$/i.test(w)).slice(0, 6);

async function lawFor(act: string): Promise<string[]> {
  const raw = act.replace(/^the\s+/i, "").replace(/,?\s*[\d০-৯]{4}$/, "").replace(/\s+/g, " ").trim();
  const name = ACT_ALIASES[raw.toLowerCase().replace(/\.$/, "")] ?? raw;
  if (name.length < 2) return [];
  const search = () => db.from("laws").select("slug,title,views,status").eq("published", true).order("views", { ascending: false }).limit(6);
  const bangla = /[ঀ-৿]/.test(name);
  let { data } = await search().ilike(bangla ? "title_bn" : "title", `%${oneLetter(name)}%`);
  // The model's name for an act is often not its title word for word ("Human Trafficking Prevention Act"): every
  // word that tells acts apart, in any order
  if (!data?.length) {
    const words = tellingWords(name);
    if (words.length >= 2) ({ data } = await words.reduce((q, w) => q.ilike(bangla ? "title_bn" : "title", `%${w}%`), search()));
  }
  return (data ?? [])
    .sort((a, b) => Number(a.status === "repealed") - Number(b.status === "repealed") || Number(/amendment|সংশোধন/i.test(a.title)) - Number(/amendment|সংশোধন/i.test(b.title)) || (b.views ?? 0) - (a.views ?? 0))
    .map((l) => l.slug);
}

/** The rules of an Order a whole Order stands for: its first ones, which say what the Order is about. */
const RULES_PER_ORDER = 6;

/** An Order's number as the catalogue stores it ("21"), from "21", "XXI" or "Order XXI". */
function orderNumber(raw: string) {
  const t = raw.replace(/^(?:o(?:rder)?\.?\s*)/i, "").trim();
  if (/^\d{1,3}$/.test(t)) return t;
  if (/^[ivxlc]{1,8}$/i.test(t)) return String(fromRoman(t));
  return null;
}

/** The provisions the model named, found in the catalogue as candidates: a section or article by its act and
 * number; a whole Order as its first rules; one rule of an Order. Unknown acts or numbers are skipped. */
async function namedProvisions(provisions: NonNullable<Plan["provisions"]>): Promise<Candidate[]> {
  const found = await Promise.all(
    provisions.map(async (p, i): Promise<Candidate[]> => {
      const score = 0.98 - i * 0.01;
      const slugs = p.kind === "article" ? (await lawFor("constitution")).slice(0, 3) : [...new Set([...(await lawFor(p.act)), ...(p.actBn ? await lawFor(p.actBn) : [])])].slice(0, 4);
      if (p.kind === "section" || p.kind === "article") {
        const n = p.number.replace(/^(?:s(?:ection)?|art(?:icle)?)\.?\s*/i, "").trim().toLowerCase();
        for (const slug of slugs) {
          const { data } = await db.from("law_sections").select("n").eq("law_slug", slug).eq("n", n).maybeSingle();
          if (data) return [{ kind: "section", ref: sectionRef(slug, data.n), score, spans: [] }];
        }
        return [];
      }
      const order = orderNumber(p.number);
      if (!order) return [];
      for (const slug of slugs) {
        const { data: o } = await db.from("law_orders").select("id,n").eq("law_slug", slug).eq("n", order).maybeSingle();
        if (!o) continue;
        const rules = p.kind === "rule" && p.rule
          ? await db.from("law_rules").select("n").eq("order_id", o.id).eq("n", p.rule.trim().toLowerCase())
          : await db.from("law_rules").select("n").eq("order_id", o.id).order("sort_order").limit(RULES_PER_ORDER);
        return (rules.data ?? []).map((r, j) => ({ kind: "rule" as const, ref: ruleRef(slug, o.n, r.n), score: score - j * 0.001, spans: [] }));
      }
      return [];
    }),
  );
  return found.flat();
}

const actOf = (c: { ref: string }) => c.ref.split("|")[0]!;

/** The acts the model named, found or not by the section number it gave. */
async function actsNamed(provisions: NonNullable<Plan["provisions"]>): Promise<string[]> {
  const names = [...new Set(provisions.filter((p) => p.kind === "section").map((p) => p.act))].slice(0, 4);
  return (await Promise.all(names.map(lawFor))).flatMap((slugs) => slugs.slice(0, 1));
}

/** Two words that stand together in a question, without Bangla case endings ("মানব পাচারের" → মানব পাচার). */
export const wordPairs = (question: string) => {
  const words = oneLetter(question).split(/[^\p{L}\p{M}]+/u).filter(Boolean).map((w) => (/[ঀ-৿]{5,}/.test(w) ? w.replace(/(?:ের|ে|কে)$/, "") : w));
  return words.slice(1).map((w, i) => [words[i]!, w] as const).filter((p) => p.every((w) => w.length > 2)).slice(0, 5);
};

/** Without a model plan: the acts whose names hold two neighbouring words of the question. */
export async function actsInQuestion(question: string): Promise<string[]> {
  return (await Promise.all(wordPairs(question).map((p) => lawFor(p.join(" "))))).flatMap((slugs) => slugs.slice(0, 1));
}

const presentSchema = z.object({ sections: z.array(z.object({ law: z.number().int(), n: z.string().max(12) })).max(8) });

/** The sections of the law in force that answer a question the model took to a repealed one: what it learned may be
 * older than the law ("family court" → the 1985 Ordinance, replaced in 2023), and the new act is often in Bangla
 * where the old was in English, so its own table of contents is read for the right sections. */
export async function presentProvisions(question: string, acts: string[], caller: Caller): Promise<Candidate[]> {
  const slugs = presentLaws(acts);
  if (!slugs.length || !aiConfigured()) return [];
  try {
    const [{ data: laws }, ...contents] = await Promise.all([
      db.from("laws").select("slug,title,title_bn").in("slug", slugs).eq("published", true),
      ...slugs.map((slug) => db.from("law_sections").select("n,title").eq("law_slug", slug).order("sort_order").limit(400)),
    ]);
    const list = slugs.map((slug, i) => {
      const law = laws?.find((l) => l.slug === slug);
      return `[${i + 1}] ${law?.title ?? slug}${law?.title_bn ? ` (${law.title_bn})` : ""}\n${(contents[i]!.data ?? []).map((s) => `${s.n}. ${s.title}`).join("\n")}`;
    });
    const out = await tracked("assistant.present", caller, () =>
      generateJson(
        {
          purpose: "assistant.present",
          fast: true,
          system:
            "You are given the tables of contents of Bangladeshi acts in force and a reader's question. In \"sections\", list up to six sections that most directly answer it, best first: \"law\" is the act's number in square brackets, \"n\" the section's number exactly as listed. Leave it empty when none does.",
          input: `Question: ${question}\n\n${list.join("\n\n")}`,
          maxOutputTokens: 400,
          thinking: "minimal",
          budgetMs: 7_000,
        },
        presentSchema,
      ),
    );
    return out.value.sections.flatMap(({ law, n }, i) => {
      const slug = slugs[law - 1];
      return slug && contents[law - 1]!.data?.some((s) => s.n === n) ? [{ kind: "section" as const, ref: sectionRef(slug, n), score: 0.99 - i * 0.001, spans: [] }] : [];
    });
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "present law not read");
    return [];
  }
}

/** The provisions a model named, as the catalogue's own numbers ("302", "39.1", "o:21"): only those that exist. */
export async function targetsOf(provisions: NonNullable<Plan["provisions"]>): Promise<{ slug: string; n: string }[]> {
  const found = await Promise.all(
    provisions.map(async (p) => {
      const [first] = await namedProvisions([p]);
      if (!first) return [];
      const [slug, a, b] = first.ref.split("|") as [string, string, string | undefined];
      return [{ slug, n: first.kind === "section" ? a : p.kind === "order" ? `o:${a}` : `${a}.${b}` }];
    }),
  );
  return found.flat();
}

/** Without a model plan (it failed twice): a section, Order or rule the reader plainly wrote ("section 375 of the
 * crpc", "order 21 cpc"), so a named provision still leads. Only a fallback: the model's reading comes first. */
async function guessedProvisions(question: string): Promise<Candidate[]> {
  const act = actIn(question);
  if (!act) return [];
  const orders = ordersIn(question).map((o) => ({ act, kind: "order" as const, number: o }));
  const sections = numbersIn(question).slice(0, 3).map((n) => ({ act, kind: "section" as const, number: n }));
  return namedProvisions([...orders, ...sections]);
}

/* ------------------------------------------------------------- grounding */

/** How much of one source the answer's model sees. */
export const MAX_SOURCE_CHARS = 6_000;
/** A provision is given nearly always whole: the row of a punishment table that answers may be its last. */
export const MAX_LAW_CHARS = 24_000;

/** A source's text for the answer: the whole provision; a judgment's found passages (its first paragraph for
 * context) or opening; an international item's found passages under its metadata line. */
export async function sourceText(ref: SourceRef, fallback: string, question = ""): Promise<string> {
  if (ref.kind === "web") return ref.text;
  if (ref.kind === "section") {
    const { data } = await db.from("law_sections").select("title,body,translation,explanation").eq("law_slug", ref.lawSlug).eq("n", ref.n).maybeSingle();
    if (!data) return fallback;
    const tr = (data.translation as { b?: string[] } | null)?.b?.join("\n");
    const extract = scheduleExtract(data.body, question, MAX_LAW_CHARS);
    if (extract) return `${data.title}\n(only the rows closest to the question are shown)\n${extract}`;
    return [data.title, provisionText(data.body), tr ? `(Translation)\n${tr}` : "", data.explanation ? `(Explanation, not part of the act)\n${data.explanation}` : ""].filter(Boolean).join("\n");
  }
  if (ref.kind === "rule") {
    const { data: order } = await db.from("law_orders").select("id").eq("law_slug", ref.lawSlug).eq("n", ref.orderN).maybeSingle();
    const { data } = order ? await db.from("law_rules").select("title,body,translation").eq("order_id", order.id).eq("n", ref.n).maybeSingle() : { data: null };
    if (!data) return fallback;
    const tr = (data.translation as { b?: string[] } | null)?.b?.join("\n");
    return [data.title, provisionText(data.body), tr ? `(Translation)\n${tr}` : ""].filter(Boolean).join("\n");
  }
  if (ref.kind === "intl") {
    if (!ref.spans?.length) return ref.text;
    const slices = await Promise.all(ref.spans.map(([from, to]) => db.rpc("intl_body_slice", { kind: ref.id.startsWith("INS-") ? "intl_instrument" : "intl_case", item: ref.id, from_at: from, to_at: to })));
    const passages = slices.map((s) => (typeof s.data === "string" ? s.data.trim() : "")).filter(Boolean);
    return passages.length ? `${ref.text}\n\nPassages:\n${passages.join("\n[…]\n")}` : ref.text;
  }
  const { data } = await db.from("judgments").select("excerpt,paragraphs").eq("slug", ref.slug).maybeSingle();
  const paras = Array.isArray(data?.paragraphs) ? (data!.paragraphs as string[]) : [];
  if (ref.paragraphs?.length) {
    const first = ref.paragraphs.some(([a]) => a === 0) ? "" : paras[0] ?? "";
    const passages = ref.paragraphs.map(([a, b]) => paras.slice(a, b).join("\n\n"));
    return [first, ...passages].filter(Boolean).join("\n[…]\n");
  }
  return [data?.excerpt, paras.join("\n")].filter(Boolean).join("\n") || fallback;
}
