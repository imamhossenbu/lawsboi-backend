import { Router } from "express";
import { z } from "zod";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { notFound, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import { env } from "../../../config/env.js";
import { logAudit } from "../../audit/service.js";
import { costOf, groupBy } from "../../../lib/ai/cost.js";
import { fetchAll, fetchAllIn } from "../../catalogue/shared.js";
import { dayStart } from "../../../lib/entitlements.js";
import { monthStart } from "../../assistant/service.js";

// Team: what readers asked the assistant, and the questions flagged for the
// content team.

export const adminAssistantRouter = Router();
adminAssistantRouter.use(requireTeam, requirePermission("assistant.view"));

type Coverage = "both" | "laws" | "cases" | "none";
const coverageOf = (answer: unknown): Coverage => {
  const a = (answer ?? {}) as { laws?: unknown[]; cases?: unknown[] };
  const laws = a.laws?.length ?? 0;
  const cases = a.cases?.length ?? 0;
  return laws && cases ? "both" : laws ? "laws" : cases ? "cases" : "none";
};

const listQuery = z.object({
  q: z.string().trim().max(200).optional(),
  plan: z.enum(["free", "researcher", "professional"]).optional(),
  lang: z.enum(["en", "bn"]).optional(),
  coverage: z.enum(["both", "laws", "cases", "none"]).optional(),
  flagged: z.enum(["true", "false"]).optional(),
  /** "2026-10": Bangladesh-time month. */
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  user: z.string().regex(/^USR-\d+$/).optional(),
  scope: z.enum(["all", "laws", "cases"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(25),
});

const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(y, m - 1, 1) - 6 * 3_600_000);
  const end = new Date(Date.UTC(y, m, 1) - 6 * 3_600_000);
  return { start: start.toISOString(), end: end.toISOString() };
};

const QUESTION = "id,question,lang,scope,answer,flagged,created_at,user_id,profiles!inner(public_id,name,name_bn,email,plan_id)";

function questionOf(q: { id: string; question: string; lang: string; scope: string; answer: unknown; flagged: boolean; created_at: string; profiles: { public_id: string; name: string; name_bn: string | null; email: string; plan_id: string } | null }) {
  const a = (q.answer ?? {}) as { laws?: unknown[]; cases?: unknown[]; text?: string | null; citations?: unknown[]; model?: string | null; reason?: string | null };
  return {
    id: q.id,
    question: q.question,
    lang: q.lang,
    scope: q.scope,
    coverage: coverageOf(q.answer),
    laws: a.laws ?? [],
    cases: a.cases ?? [],
    // The written answer (null on questions asked before the model was connected, or when writing failed)
    text: a.text ?? null,
    citations: a.citations ?? [],
    model: a.model ?? null,
    reason: a.reason ?? null,
    flagged: q.flagged,
    at: q.created_at,
    user: q.profiles ? { id: q.profiles.public_id, name: { en: q.profiles.name, bn: q.profiles.name_bn ?? q.profiles.name }, email: q.profiles.email, plan: q.profiles.plan_id } : null,
  };
}

/** The questions with what each one's model calls cost; null for one asked before calls were counted. */
async function withCost<T extends { id: string }>(questions: T[]) {
  const rows = await fetchAllIn(
    questions.map((q) => q.id),
    (ids, from, to) => db.from("ai_usage").select("question_id,at,model,input_tokens,output_tokens,total_tokens").in("question_id", ids).order("at").range(from, to),
  );
  const by = groupBy(rows, (r) => r.question_id);
  return questions.map((q) => ({ ...q, cost: by.has(q.id) ? costOf(by.get(q.id)!) : null }));
}

adminAssistantRouter.get("/questions", validate("query", listQuery), async (req, res) => {
  const q = parsed<z.infer<typeof listQuery>>(req, "query");
  // Questions a reader deleted keep their row (the allowance counts it) but nothing to read
  let query = db.from("assistant_questions").select(QUESTION, { count: "exact" }).is("deleted_at", null).order("created_at", { ascending: false });
  if (q.plan) query = query.eq("profiles.plan_id", q.plan);
  if (q.user) query = query.eq("profiles.public_id", q.user);
  if (q.lang) query = query.eq("lang", q.lang);
  if (q.flagged) query = query.eq("flagged", q.flagged === "true");
  if (q.scope) query = query.eq("scope", q.scope);
  if (q.month) {
    const { start, end } = monthRange(q.month);
    query = query.gte("created_at", start).lt("created_at", end);
  }
  if (q.q) query = query.ilike("question", `%${q.q.replace(/[%_,()]/g, " ").trim()}%`);
  // Coverage lives inside the answer, so it is filtered after the fetch (over the latest 1,000 at most)
  if (q.coverage) {
    const { data, error } = await query.limit(1000);
    if (error) throw new Error(`Database: ${error.message}`);
    const all = (data ?? []).map(questionOf).filter((x) => x.coverage === q.coverage);
    const from = (q.page - 1) * q.perPage;
    res.json({ questions: await withCost(all.slice(from, from + q.perPage)), total: all.length, page: q.page, perPage: q.perPage });
    return;
  }
  const from = (q.page - 1) * q.perPage;
  const { data, count, error } = await query.range(from, from + q.perPage - 1);
  if (error) throw new Error(`Database: ${error.message}`);
  res.json({ questions: await withCost((data ?? []).map(questionOf)), total: count ?? 0, page: q.page, perPage: q.perPage });
});

/** One question with its whole answer (the "Most asked" tab opens one through its latestId). */
adminAssistantRouter.get("/questions/:id", validate("params", z.object({ id: z.uuid() })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const { data, error } = await db.from("assistant_questions").select(QUESTION.replace("profiles!inner", "profiles")).eq("id", id).maybeSingle();
  if (error) throw new Error(`Database: ${error.message}`);
  if (!data) throw notFound("That question");
  res.json({ question: (await withCost([questionOf(data as never)]))[0] });
});

/** Everything the Assistant page's figures need, in one call: twelve months by plan, the last eight weeks, this
 * month's coverage and readers, the same days of last month, the most asked questions and who hit the limit.
 * Months and weeks run on Bangladesh time; weeks start on Monday. */
adminAssistantRouter.get("/stats", async (_req, res) => {
  const DHAKA = 6 * 3_600_000;
  const start = monthStart();
  start.setUTCMonth(start.getUTCMonth() - 11);
  type Row = {
    id: string;
    created_at: string;
    question: string;
    lang: string;
    user_id: string | null;
    laws: unknown[] | null;
    cases: unknown[] | null;
    profiles: { public_id: string; name: string; name_bn: string | null; email: string; plan_id: string } | null;
  };
  const plans = unwrap(await db.from("plans").select("id,daily_questions,active"));
  // Every plan on sale gets a key; a retired plan appears once it has questions
  const zeroes = () => Object.fromEntries(plans.filter((p) => p.active).map((p) => [p.id, 0])) as Record<string, number>;
  const rows = await fetchAll<Row>((a, b) =>
    db
      .from("assistant_questions")
      .select("id,created_at,question,lang,user_id,laws:answer->laws,cases:answer->cases,profiles(public_id,name,name_bn,email,plan_id)")
      .gte("created_at", start.toISOString())
      .order("created_at")
      .range(a, b) as never,
  );
  const now = new Date();
  const today = dayStart(now).getTime();
  const local = (iso: string | Date) => new Date((typeof iso === "string" ? Date.parse(iso) : iso.getTime()) + DHAKA);
  const monthOf = (iso: string) => local(iso).toISOString().slice(0, 7);
  const thisMonth = monthOf(now.toISOString());
  const [y0, m0] = thisMonth.split("-").map(Number) as [number, number];
  const months = new Map<string, { month: string; total: number; byPlan: Record<string, number> }>();
  for (let i = 11; i >= 0; i--) {
    const index = y0 * 12 + (m0 - 1) - i;
    const key = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
    months.set(key, { month: key, total: 0, byPlan: zeroes() });
  }
  const lastMonth = [...months.keys()].at(-2)!;
  // "The same days of last month": up to this moment's day and time, a month back
  const nowLocal = local(now);
  const sameMomentLastMonth = Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth() - 1, nowLocal.getUTCDate(), nowLocal.getUTCHours(), nowLocal.getUTCMinutes()) - DHAKA;

  // Eight Monday-start weeks, the current one last
  const monday = new Date(Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() - ((nowLocal.getUTCDay() + 6) % 7)) - DHAKA);
  const weeks = Array.from({ length: 8 }, (_, i) => ({ start: new Date(monday.getTime() - (7 - i) * 7 * 86_400_000).toISOString(), byPlan: zeroes() }));
  const weekOf = (iso: string) => {
    const t = Date.parse(iso);
    for (let i = weeks.length - 1; i >= 0; i--) if (t >= Date.parse(weeks[i]!.start)) return weeks[i];
    return undefined;
  };

  const coverage = { both: 0, laws: 0, cases: 0, none: 0 };
  let bangla = 0;
  let banglaNoCases = 0;
  let withCases = 0;
  let withLaws = 0;
  let lastMonthToDate = 0;
  const readers = new Map<string, { user: NonNullable<Row["profiles"]>; used: number; today: number; last: string }>();
  const top = new Map<string, { question: string; lang: string; count: number; latestId: string }>();

  for (const r of rows) {
    const month = monthOf(r.created_at);
    const plan = r.profiles?.plan_id ?? "free";
    const m = months.get(month);
    if (m) {
      m.total++;
      m.byPlan[plan] = (m.byPlan[plan] ?? 0) + 1;
    }
    const w = weekOf(r.created_at);
    if (w) w.byPlan[plan] = (w.byPlan[plan] ?? 0) + 1;
    if (month === lastMonth && Date.parse(r.created_at) <= sameMomentLastMonth) lastMonthToDate++;
    if (month !== thisMonth) continue;

    const laws = (r.laws?.length ?? 0) > 0;
    const cases = (r.cases?.length ?? 0) > 0;
    coverage[laws && cases ? "both" : laws ? "laws" : cases ? "cases" : "none"]++;
    if (cases) withCases++;
    if (laws) withLaws++;
    if (r.lang === "bn") bangla++;
    if (r.lang === "bn" && !cases) banglaNoCases++;
    if (r.user_id && r.profiles) {
      const seen = readers.get(r.user_id) ?? { user: r.profiles, used: 0, today: 0, last: r.created_at };
      seen.used++;
      if (Date.parse(r.created_at) >= today) seen.today++;
      seen.last = r.created_at;
      readers.set(r.user_id, seen);
    }
    const key = r.question.trim().toLowerCase();
    // Deleted by the reader: still counted above, but there's no question to list
    if (!key) continue;
    const t = top.get(key) ?? { question: r.question, lang: r.lang, count: 0, latestId: r.id };
    t.count++;
    // Rows come oldest first, so the last one seen is the latest
    t.latestId = r.id;
    top.set(key, t);
  }

  // Readers who used up today's allowance on their plan
  const limitOf = (plan: string) => plans.find((p) => p.id === plan)?.daily_questions ?? null;
  const atLimit = [...readers.values()]
    .filter((x) => {
      const limit = limitOf(x.user.plan_id);
      return limit !== null && x.today >= limit;
    })
    .sort((a, b) => b.last.localeCompare(a.last))
    .map((x) => ({ user: { id: x.user.public_id, name: { en: x.user.name, bn: x.user.name_bn ?? x.user.name }, email: x.user.email, plan: x.user.plan_id }, used: x.today, last: x.last }));

  res.json({
    months: [...months.values()],
    weeks,
    thisMonth: {
      month: thisMonth,
      questions: months.get(thisMonth)?.total ?? 0,
      readers: readers.size,
      paidReaders: [...readers.values()].filter((x) => x.user.plan_id !== "free").length,
      coverage,
      withCases,
      withLaws,
      bangla,
      banglaNoCases,
    },
    lastMonthToDate,
    topQuestions: [...top.values()].sort((a, b) => b.count - a.count).slice(0, 10),
    atLimit,
  });
});

adminAssistantRouter.post("/questions/:id/flag", requirePermission("assistant.manage"), validate("params", z.object({ id: z.uuid() })), validate("body", z.object({ flagged: z.boolean() })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const { flagged } = req.body as { flagged: boolean };
  const row = unwrap(await db.from("assistant_questions").update({ flagged }).eq("id", id).select(QUESTION).maybeSingle(), "That question");
  await logAudit(req, { action: flagged ? "assistant.flag" : "assistant.unflag", target: { type: "question", id, label: { en: row.question, bn: row.question } } });
  res.json({ question: (await withCost([questionOf(row as never)]))[0] });
});

/** What the AI cost: twelve months, and this month by job, by model and by reader. Months run on Bangladesh time. */
adminAssistantRouter.get("/cost", async (_req, res) => {
  const start = monthStart();
  start.setUTCMonth(start.getUTCMonth() - 11);
  const rows = await fetchAll((from, to) =>
    db.from("ai_usage").select("at,purpose,model,user_id,question_id,input_tokens,output_tokens,total_tokens").gte("at", start.toISOString()).order("at").order("id").range(from, to),
  );
  const monthOf = (at: string | number) => new Date(new Date(at).getTime() + 6 * 3_600_000).toISOString().slice(0, 7);
  const byMonth = groupBy(rows, (r) => monthOf(r.at));
  const [y, m] = monthOf(Date.now()).split("-").map(Number) as [number, number];
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 7);
    return { month, ...costOf(byMonth.get(month) ?? []) };
  });
  const current = byMonth.get(months[11]!.month) ?? [];
  const ranked = (key: (r: (typeof rows)[number]) => string | null) =>
    [...groupBy(current, key)].map(([k, list]) => ({ key: k, ...costOf(list) })).sort((a, b) => b.taka - a.taka);
  const readers = ranked((r) => r.user_id).slice(0, 10);
  const profiles = readers.length ? unwrap(await db.from("profiles").select("id,public_id,name,name_bn,email,plan_id").in("id", readers.map((r) => r.key))) : [];
  // One answer: the calls that name a question, over how many questions they name
  const answered = groupBy(rows, (r) => r.question_id);
  const answers = costOf([...answered.values()].flat());
  res.json({
    rate: env.USD_BDT_RATE,
    total: costOf(rows),
    months,
    thisMonth: months[11],
    lastMonth: months[10],
    perQuestion: answered.size ? answers.taka / answered.size : null,
    byPurpose: ranked((r) => r.purpose),
    byModel: ranked((r) => r.model),
    byReader: readers.flatMap(({ key, ...cost }) => {
      const p = profiles.find((x) => x.id === key);
      return p ? [{ user: { id: p.public_id, name: { en: p.name, bn: p.name_bn ?? p.name }, email: p.email, plan: p.plan_id }, ...cost }] : [];
    }),
  });
});

/** How far Lexi's semantic index has got: each phase's sources and how many are embedded, in the order the daily
 * run takes them, and what the last daily run did (site_settings.embedding_daily, written by indexer.ts). Counting
 * reads every provision, so the phases are kept for ten minutes (they change once a day) and the last count is
 * served if a new one times out. */
const PHASE_ORDER = ["core-sections", "rules", "judgments", "other-sections", "intl-instruments", "intl-cases"];
let phaseCache: { at: number; phases: { phase: string; total: number; done: number; chunks: number }[] } | null = null;

async function embeddingPhases() {
  if (phaseCache && Date.now() - phaseCache.at < 10 * 60_000) return phaseCache.phases;
  const { data, error } = await db.rpc("embedding_progress");
  if (error) {
    if (phaseCache) return phaseCache.phases;
    throw error;
  }
  const phases = [...data].sort((a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase)).map((p) => ({ phase: p.phase, total: Number(p.total), done: Number(p.done), chunks: Number(p.chunks) }));
  phaseCache = { at: Date.now(), phases };
  return phases;
}

adminAssistantRouter.get("/embedding", async (_req, res) => {
  const [phases, daily] = await Promise.all([embeddingPhases(), db.from("site_settings").select("value").eq("key", "embedding_daily").maybeSingle()]);
  res.json({ phases, daily: daily.data?.value ?? null, dailyLimit: env.EMBED_DAILY_LIMIT });
});
