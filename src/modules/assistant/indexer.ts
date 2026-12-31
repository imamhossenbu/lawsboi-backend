import { createHash } from "node:crypto";
import { env } from "../../config/env.js";
import { embedTexts, MinuteLimit, tokensOf, vectorLiteral } from "../../lib/ai/embed.js";
import { logger } from "../../lib/logger.js";
import { db } from "../../lib/supabase.js";
import { chunkParagraphs, chunkText, embeddedText, provisionText, ruleRef, sectionRef, INTL_CASE_CHARS, type Chunk, type ChunkKind } from "./chunking.js";

// Builds Lexi's semantic index (public.ai_chunks) a day's worth at a time. The model's free tier embeds about a
// thousand texts a day (and a hundred a minute; Lexi's own question searches come out of the same quota), so the
// day's budget is spent in priority order — the core acts, then the Supreme Court judgments, then every other act,
// then international instruments and cases — a small slice per cron tick (every minute): each tick embeds at
// most one batch, finishes inside the request (a serverless function stops once it has answered, so nothing may run
// after it), and leaves a cursor saying where the next tick goes on. A chunk whose text hasn't changed (same hash) is
// skipped, so an edit to a source is re-embedded when the walk next reaches it. scripts/embed-library.ts runs the
// same walk by hand, without the slices.

const md5 = (s: string) => createHash("md5").update(s).digest("hex");

/** The acts Lexi is asked about most; their sections are embedded first. */
export const CORE_LAWS = ["penal-code-1860", "crpc-1898", "cpc-1908", "evidence-act-1872", "contract-act-1872", "constitution-1972"];

export interface Source {
  kind: ChunkKind;
  ref: string;
  title: string;
  chunks: Chunk[];
}

/** Every row of a query, a thousand at a time. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

/** One step of the order: which sources it covers. */
export type Phase = "core-sections" | "rules" | "judgments" | "other-sections" | "intl-instruments" | "intl-cases";
export const PHASES: Phase[] = ["core-sections", "rules", "judgments", "other-sections", "intl-instruments", "intl-cases"];

const kindOf: Record<Phase, ChunkKind> = {
  "core-sections": "section",
  rules: "rule",
  judgments: "judgment",
  "other-sections": "section",
  "intl-instruments": "intl_instrument",
  "intl-cases": "intl_case",
};

/** Where a walk stopped: the phase and the batch in it (a law's slug for sections, an offset for judgments
 * and international texts; rules are one batch). */
export interface Cursor {
  phase: Phase;
  key: string;
}

/** A phase's sources, a batch at a time, each with the key a walk can resume from. `onlyLaws` narrows the sections to
 * those acts (the script's option); `from` starts at that batch. */
export async function* sourcesOf(phase: Phase, onlyLaws?: Set<string>, from?: string): AsyncGenerator<{ key: string; sources: Source[] }> {
  const kind = kindOf[phase];
  if (kind === "section") {
    const laws = await all<{ slug: string; title: string; views: number | null }>((a, z) => db.from("laws").select("slug,title,views").eq("published", true).order("views", { ascending: false }).range(a, z));
    const core = new Set(CORE_LAWS);
    const picked =
      phase === "core-sections" ? CORE_LAWS.map((s) => laws.find((l) => l.slug === s)).filter((l): l is NonNullable<typeof l> => !!l) : laws.filter((l) => !core.has(l.slug));
    let started = !from || !picked.some((l) => l.slug === from);
    for (const law of picked) {
      if (!started && law.slug !== from) continue;
      started = true;
      if (onlyLaws?.size && !onlyLaws.has(law.slug)) continue;
      const rows = await all<{ n: string; title: string; body: unknown }>((a, z) => db.from("law_sections").select("n,title,body").eq("law_slug", law.slug).order("sort_order").range(a, z));
      yield { key: law.slug, sources: rows.map((s) => ({ kind, ref: sectionRef(law.slug, s.n), title: `${law.title} — Section ${s.n}${s.title ? `: ${s.title}` : ""}`, chunks: chunkText(provisionText(s.body)) })) };
    }
  } else if (kind === "rule") {
    const laws = new Map((await all<{ slug: string; title: string }>((a, z) => db.from("laws").select("slug,title").eq("published", true).range(a, z))).map((l) => [l.slug, l.title]));
    const orders = await all<{ id: string; law_slug: string; n: string; title: string }>((a, z) => db.from("law_orders").select("id,law_slug,n,title").range(a, z));
    const rules = await all<{ order_id: string; law_slug: string; n: string; title: string; body: unknown }>((a, z) => db.from("law_rules").select("order_id,law_slug,n,title,body").range(a, z));
    const byId = new Map(orders.map((o) => [o.id, o]));
    yield {
      key: "all",
      sources: rules.flatMap((r) => {
        const o = byId.get(r.order_id);
        const law = laws.get(r.law_slug);
        if (!o || !law) return [];
        return [{ kind, ref: ruleRef(r.law_slug, o.n, r.n), title: `${law} — Order ${o.n}${o.title ? ` (${o.title})` : ""}, Rule ${r.n}${r.title ? `: ${r.title}` : ""}`, chunks: chunkText(provisionText(r.body)) }];
      }),
    };
  } else if (kind === "judgment") {
    const slugs = (await all<{ slug: string }>((a, z) => db.from("judgments").select("slug").eq("published", true).order("slug").range(a, z))).map((j) => j.slug);
    // Thousands of whole judgments: read a few at a time, resumed by offset
    for (let i = Math.min(Number(from) || 0, slugs.length); i < slugs.length; i += 25) {
      const { data, error } = await db.from("judgments").select("slug,title,citation,paragraphs").in("slug", slugs.slice(i, i + 25)).order("slug");
      if (error) throw new Error(error.message);
      yield {
        key: String(i),
        sources: (data ?? []).map((j) => ({ kind, ref: j.slug, title: `${j.title} (${j.citation})`, chunks: chunkParagraphs(Array.isArray(j.paragraphs) ? (j.paragraphs as string[]) : []) })),
      };
    }
  } else {
    const table = kind === "intl_instrument" ? "intl_instruments" : "intl_cases";
    const ids = await all<{ public_id: string }>((a, z) => db.from(table).select("public_id").eq("published", true).eq("has_text", true).order("sort").order("number").range(a, z));
    // Texts are large: read a few at a time
    for (let i = Math.min(Number(from) || 0, ids.length); i < ids.length; i += 25) {
      const { data, error } = await db.from(table).select("public_id,name,year,body").in("public_id", ids.slice(i, i + 25).map((r) => r.public_id));
      if (error) throw new Error(error.message);
      yield {
        key: String(i),
        sources: (data ?? []).map((r) => ({
          kind,
          ref: r.public_id,
          title: `${r.name}${r.year ? ` (${r.year})` : ""}`,
          chunks: chunkText(kind === "intl_case" ? r.body.slice(0, INTL_CASE_CHARS) : r.body),
        })),
      };
    }
  }
}

/** The stored hashes of these sources' chunks (asked a hundred sources at a time). */
async function hashesOf(kind: ChunkKind, refs: string[]) {
  const out = new Map<string, string>();
  for (let i = 0; i < refs.length; i += 100) {
    const rows = await all<{ ref: string; part: number; hash: string }>((a, z) => db.from("ai_chunks").select("ref,part,hash").eq("kind", kind).in("ref", refs.slice(i, i + 100)).order("ref").order("part").range(a, z));
    for (const r of rows) out.set(`${r.ref}#${r.part}`, r.hash);
  }
  return out;
}

async function existingHashes(kind: ChunkKind) {
  const rows = await all<{ ref: string; part: number; hash: string }>((a, z) => db.from("ai_chunks").select("ref,part,hash").eq("kind", kind).range(a, z));
  return new Map(rows.map((r) => [`${r.ref}#${r.part}`, r.hash]));
}

/** The free tier's 30,000 tokens a minute, with room for the estimate being off. */
const MINUTE_TOKENS = 25_000;

export interface RunOptions {
  /** Stop after embedding this many chunks (the day's budget). */
  limit?: number;
  /** Stop after one batch of about this many tokens: what a cron tick may send in its minute. Without it the walk
   * sends batches the minute allows and waits out the limit. */
  maxTokens?: number;
  /** Wait this long before each batch of 100 (the free tier allows 100 a minute). */
  paceMs?: number;
  onlyLaws?: Set<string>;
  /** Delete chunks whose source is gone (only when a phase is walked to its end from its start). */
  prune?: boolean;
  /** Start where an earlier walk stopped. */
  from?: Cursor | null;
  /** Stop before starting a batch after this time (ms since the epoch): a cron tick has to answer in time. */
  deadline?: number;
}

export interface RunResult {
  embedded: number;
  kept: number;
  removed: number;
  /** The phase it stopped in, or null when everything is indexed. */
  stoppedIn: Phase | null;
  /** Why it stopped early: the budget, the model's quota, the time a tick has, or its share of the minute. */
  reason?: "limit" | "quota" | "time" | "minute";
  /** Where to go on from, when it stopped early. */
  cursor: Cursor | null;
}

/** Walks the phases in order (from a cursor, if given), embedding what is new or changed, until the budget, the
 * quota or the deadline runs out. */
export async function runIndex(phases: Phase[] = PHASES, options: RunOptions = {}): Promise<RunResult> {
  const limit = options.limit ?? Infinity;
  const out: RunResult = { embedded: 0, kept: 0, removed: 0, stoppedIn: null, cursor: null };
  const startAt = options.from ? Math.max(0, phases.indexOf(options.from.phase)) : 0;
  for (const phase of phases.slice(startAt)) {
    const kind = kindOf[phase];
    const resumeKey = options.from && phase === options.from.phase ? options.from.key : undefined;
    const seen = new Set<string>();
    type Pending = { ref: string; part: number; span_from: number; span_to: number; title: string; hash: string; text: string };
    let pending: Pending[] = [];
    let tokens = 0;
    let at: Cursor = { phase, key: resumeKey ?? "" };
    const stop = (reason: RunResult["reason"]) => ({ ...out, stoppedIn: phase, reason, cursor: at });
    const flush = async () => {
      if (!pending.length) return;
      if (options.paceMs) await new Promise((r) => setTimeout(r, options.paceMs));
      let vectors: number[][] | null = null;
      for (let tries = 0; !vectors; tries++) {
        try {
          vectors = await embedTexts(pending.map((p) => p.text));
        } catch (err) {
          if (!(err instanceof MinuteLimit) || options.maxTokens || tries >= 5) throw err;
          await new Promise((r) => setTimeout(r, 61_000));
        }
      }
      const rows = pending.map((p, i) => ({ kind, ref: p.ref, part: p.part, span_from: p.span_from, span_to: p.span_to, title: p.title, hash: p.hash, embedding: vectorLiteral(vectors[i]!), updated_at: new Date().toISOString() }));
      const { error } = await db.from("ai_chunks").upsert(rows as never, { onConflict: "kind,ref,part" });
      if (error) throw new Error(error.message);
      out.embedded += rows.length;
      pending = [];
      tokens = 0;
    };
    const late = () => options.deadline !== undefined && Date.now() > options.deadline;
    try {
      for await (const batch of sourcesOf(phase, options.onlyLaws, resumeKey)) {
        at = { phase, key: batch.key };
        if (late()) return stop("time");
        const have = await hashesOf(kind, batch.sources.map((s) => s.ref));
        for (const s of batch.sources) {
          for (const c of s.chunks) {
            const key = `${s.ref}#${c.part}`;
            seen.add(key);
            const text = embeddedText(s.title, c.text);
            const hash = md5(text);
            if (have.get(key) === hash) {
              out.kept++;
              continue;
            }
            // Out of budget (or time) mid-batch: what's pending is saved, and the next walk redoes this batch, whose
            // finished chunks it then skips by their hashes
            if (out.embedded + pending.length >= limit) {
              await flush();
              return stop("limit");
            }
            const size = tokensOf(text);
            if (pending.length && tokens + size > (options.maxTokens ?? MINUTE_TOKENS)) {
              await flush();
              if (options.maxTokens) return stop("minute");
            }
            tokens += size;
            pending.push({ ref: s.ref, part: c.part, span_from: c.from, span_to: c.to, title: s.title.slice(0, 300), hash, text });
            if (pending.length >= 100) {
              await flush();
              if (late()) return stop("time");
            }
          }
        }
      }
      await flush();
    } catch (err) {
      // This minute's share is used up (readers' searches come out of it too): the next tick tries again
      if (err instanceof MinuteLimit) return stop("minute");
      // The model's quota: today is done, tomorrow continues from here
      if (/quota|exceeded|429|rate/i.test((err as Error).message)) return stop("quota");
      throw err;
    }
    // A phase walked to its end from its start: chunks whose source is gone or shrank can go (the two section phases
    // share a kind, so only the whole-catalogue pass prunes sections)
    if (options.prune && !resumeKey && phase !== "core-sections" && !options.onlyLaws?.size) {
      const have = await existingHashes(kind);
      const coreKeys = phase === "other-sections" ? new Set([...have.keys()].filter((k) => CORE_LAWS.some((l) => k.startsWith(`${l}|`)))) : new Set<string>();
      for (const k of [...have.keys()].filter((k) => !seen.has(k) && !coreKeys.has(k))) {
        const [ref, part] = k.split("#");
        await db.from("ai_chunks").delete().eq("kind", kind).eq("ref", ref!).eq("part", Number(part));
        out.removed++;
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------- the daily run */

const SETTING = "embedding_daily";
/** The model's daily quota resets at midnight Pacific time: the "day" is counted there, so each day gets a fresh quota. */
const quotaDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
/** One batch per tick, and a tick is a minute: the free tier takes a hundred texts and 30,000 tokens a minute, and
 * readers' searches need some of both. Too much in one batch is refused whole, every time. */
export const PER_TICK = 80;
export const TOKENS_PER_TICK = 15_000;
/** A tick that died mid-slice (a deploy, a crash) holds the lock this long at most. */
const LOCK_MS = 90_000;

/** What the admin's AI Assistant page reads (site_settings.embedding_daily). */
export interface DailyState {
  day: string;
  startedAt: string;
  /** Embedded today, over all of today's ticks. */
  embedded: number;
  ticks: number;
  lastTickAt?: string;
  /** Set when today's share is done: the budget or the quota is spent, or everything is indexed. */
  finishedAt?: string;
  reason?: "limit" | "quota";
  stoppedIn?: Phase | null;
  /** Everything was indexed the last time the walk reached the end. */
  done?: boolean;
  /** Where the next tick goes on (kept across days, so each day continues the last). */
  cursor: Cursor | null;
  lockUntil?: string | null;
}

/** One slice of the day's embedding, from the cron tick, finished before `deadline` (it must not run after the tick
 * answers: the serverless function is stopped then). Claims a lock so two ticks never embed at once, embeds at most
 * one batch, and saves the cursor. Returns whether it embedded anything. */
export async function dailyEmbedding(deadline = Date.now() + 20_000): Promise<boolean> {
  if (!env.GEMINI_API_KEY || env.NODE_ENV === "test" || env.EMBED_DAILY_LIMIT <= 0) return false;
  const today = quotaDay();
  const now = new Date();
  const { data: row } = await db.from("site_settings").select("value").eq("key", SETTING).maybeSingle();
  const before = (row?.value ?? {}) as Partial<DailyState>;
  // A new day starts from yesterday's cursor (from the top once the walk has reached the end)
  const state: DailyState =
    before.day === today
      ? { embedded: 0, ticks: 0, cursor: null, ...before, day: today, startedAt: before.startedAt ?? now.toISOString() }
      : { day: today, startedAt: now.toISOString(), embedded: 0, ticks: 0, cursor: before.cursor ?? null, done: before.done };
  if (state.finishedAt) return false;
  if (state.lockUntil && new Date(state.lockUntil) > now) return false;

  // The claim: only the tick whose write finds the lock as it read it goes on
  const claimedValue = { ...state, lockUntil: new Date(now.getTime() + LOCK_MS).toISOString() };
  const claimed = row
    ? await db
        .from("site_settings")
        .update({ value: claimedValue as never })
        .eq("key", SETTING)
        .or(before.lockUntil ? `value->>lockUntil.eq.${before.lockUntil}` : "value->>lockUntil.is.null")
        .select("key")
    : await db.from("site_settings").insert({ key: SETTING, value: claimedValue as never }).select("key");
  if (claimed.error || !claimed.data?.length) return false;

  const save = (value: DailyState) => db.from("site_settings").update({ value: { ...value, lockUntil: null } as never }).eq("key", SETTING);
  try {
    const budget = Math.min(PER_TICK, env.EMBED_DAILY_LIMIT - state.embedded);
    const r = await runIndex(PHASES, { limit: Math.max(budget, 0), maxTokens: TOKENS_PER_TICK, from: state.cursor, deadline });
    const embedded = state.embedded + r.embedded;
    const walkedToEnd = r.stoppedIn === null;
    const dayDone = walkedToEnd || r.reason === "quota" || embedded >= env.EMBED_DAILY_LIMIT;
    const next: DailyState = {
      ...state,
      embedded,
      ticks: state.ticks + 1,
      lastTickAt: new Date().toISOString(),
      cursor: walkedToEnd ? null : r.cursor,
      stoppedIn: r.stoppedIn,
      done: walkedToEnd ? true : state.done,
      ...(dayDone
        ? { finishedAt: new Date().toISOString(), reason: walkedToEnd ? undefined : r.reason === "quota" ? "quota" : "limit" }
        : {}),
    };
    await save(next);
    logger.info({ embedded: r.embedded, today: embedded, cursor: next.cursor, reason: r.reason }, "embedding slice");
    return r.embedded > 0;
  } catch (err) {
    await save({ ...state, ticks: state.ticks + 1, lastTickAt: new Date().toISOString() });
    throw err;
  }
}
