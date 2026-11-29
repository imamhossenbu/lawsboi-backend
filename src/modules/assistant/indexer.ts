import { createHash } from "node:crypto";
import { env } from "../../config/env.js";
import { embedTexts, vectorLiteral } from "../../lib/ai/embed.js";
import { logger } from "../../lib/logger.js";
import { db } from "../../lib/supabase.js";
import { chunkParagraphs, chunkText, embeddedText, provisionText, ruleRef, sectionRef, INTL_CASE_CHARS, type Chunk, type ChunkKind } from "./chunking.js";

// Builds Lexi's semantic index (public.ai_chunks) a day's worth at a time. The model's free tier embeds about a
// thousand texts a day (and a hundred a minute; Lexi's own question searches come out of the same quota), so the cron
// tick runs one batch a day, in priority order: the core
// acts, then the Supreme Court judgments, then every other act, then international instruments and cases. A chunk
// whose text hasn't changed (same hash) is skipped, so each day picks up where the last one stopped, and an edit
// to a source is re-embedded the next day. scripts/embed-library.ts runs the same thing by hand.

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

/** A phase's sources, a batch at a time. `onlyLaws` narrows the sections to those acts (the script's option). */
export async function* sourcesOf(phase: Phase, onlyLaws?: Set<string>): AsyncGenerator<Source[]> {
  const kind = kindOf[phase];
  if (kind === "section") {
    const laws = await all<{ slug: string; title: string; views: number | null }>((a, z) => db.from("laws").select("slug,title,views").eq("published", true).order("views", { ascending: false }).range(a, z));
    const core = new Set(CORE_LAWS);
    const picked =
      phase === "core-sections" ? CORE_LAWS.map((s) => laws.find((l) => l.slug === s)).filter((l): l is NonNullable<typeof l> => !!l) : laws.filter((l) => !core.has(l.slug));
    for (const law of picked) {
      if (onlyLaws?.size && !onlyLaws.has(law.slug)) continue;
      const rows = await all<{ n: string; title: string; body: unknown }>((a, z) => db.from("law_sections").select("n,title,body").eq("law_slug", law.slug).order("sort_order").range(a, z));
      yield rows.map((s) => ({ kind, ref: sectionRef(law.slug, s.n), title: `${law.title} — Section ${s.n}${s.title ? `: ${s.title}` : ""}`, chunks: chunkText(provisionText(s.body)) }));
    }
  } else if (kind === "rule") {
    const laws = new Map((await all<{ slug: string; title: string }>((a, z) => db.from("laws").select("slug,title").eq("published", true).range(a, z))).map((l) => [l.slug, l.title]));
    const orders = await all<{ id: string; law_slug: string; n: string; title: string }>((a, z) => db.from("law_orders").select("id,law_slug,n,title").range(a, z));
    const rules = await all<{ order_id: string; law_slug: string; n: string; title: string; body: unknown }>((a, z) => db.from("law_rules").select("order_id,law_slug,n,title,body").range(a, z));
    const byId = new Map(orders.map((o) => [o.id, o]));
    yield rules.flatMap((r) => {
      const o = byId.get(r.order_id);
      const law = laws.get(r.law_slug);
      if (!o || !law) return [];
      return [{ kind, ref: ruleRef(r.law_slug, o.n, r.n), title: `${law} — Order ${o.n}${o.title ? ` (${o.title})` : ""}, Rule ${r.n}${r.title ? `: ${r.title}` : ""}`, chunks: chunkText(provisionText(r.body)) }];
    });
  } else if (kind === "judgment") {
    const rows = await all<{ slug: string; title: string; citation: string; paragraphs: unknown }>((a, z) => db.from("judgments").select("slug,title,citation,paragraphs").eq("published", true).order("slug").range(a, z));
    yield rows.map((j) => ({ kind, ref: j.slug, title: `${j.title} (${j.citation})`, chunks: chunkParagraphs(Array.isArray(j.paragraphs) ? (j.paragraphs as string[]) : []) }));
  } else {
    const table = kind === "intl_instrument" ? "intl_instruments" : "intl_cases";
    const ids = await all<{ public_id: string }>((a, z) => db.from(table).select("public_id").eq("published", true).eq("has_text", true).order("sort").order("number").range(a, z));
    // Texts are large: read a few at a time
    for (let i = 0; i < ids.length; i += 25) {
      const { data, error } = await db.from(table).select("public_id,name,year,body").in("public_id", ids.slice(i, i + 25).map((r) => r.public_id));
      if (error) throw new Error(error.message);
      yield (data ?? []).map((r) => ({
        kind,
        ref: r.public_id,
        title: `${r.name}${r.year ? ` (${r.year})` : ""}`,
        chunks: chunkText(kind === "intl_case" ? r.body.slice(0, INTL_CASE_CHARS) : r.body),
      }));
    }
  }
}

async function existingHashes(kind: ChunkKind) {
  const rows = await all<{ ref: string; part: number; hash: string }>((a, z) => db.from("ai_chunks").select("ref,part,hash").eq("kind", kind).range(a, z));
  return new Map(rows.map((r) => [`${r.ref}#${r.part}`, r.hash]));
}

export interface RunOptions {
  /** Stop after embedding this many chunks (the day's budget). */
  limit?: number;
  /** Wait this long before each batch of 100 (the free tier allows 100 a minute). */
  paceMs?: number;
  onlyLaws?: Set<string>;
  /** Delete chunks whose source is gone (only when a phase is walked to its end). */
  prune?: boolean;
}

export interface RunResult {
  embedded: number;
  kept: number;
  removed: number;
  /** The phase it stopped in, or null when everything is indexed. */
  stoppedIn: Phase | null;
  /** Why it stopped early: the budget, or the model's quota. */
  reason?: "limit" | "quota";
}

/** Walks the phases in order, embedding what is new or changed, until the budget or the quota runs out. */
export async function runIndex(phases: Phase[] = PHASES, options: RunOptions = {}): Promise<RunResult> {
  const limit = options.limit ?? Infinity;
  const out: RunResult = { embedded: 0, kept: 0, removed: 0, stoppedIn: null };
  for (const phase of phases) {
    const kind = kindOf[phase];
    const have = await existingHashes(kind);
    const seen = new Set<string>();
    type Pending = { ref: string; part: number; span_from: number; span_to: number; title: string; hash: string; text: string };
    let pending: Pending[] = [];
    const flush = async () => {
      if (!pending.length) return;
      if (options.paceMs) await new Promise((r) => setTimeout(r, options.paceMs));
      const vectors = await embedTexts(pending.map((p) => p.text));
      const rows = pending.map((p, i) => ({ kind, ref: p.ref, part: p.part, span_from: p.span_from, span_to: p.span_to, title: p.title, hash: p.hash, embedding: vectorLiteral(vectors[i]!), updated_at: new Date().toISOString() }));
      const { error } = await db.from("ai_chunks").upsert(rows as never, { onConflict: "kind,ref,part" });
      if (error) throw new Error(error.message);
      out.embedded += rows.length;
      pending = [];
    };
    try {
      for await (const batch of sourcesOf(phase, options.onlyLaws)) {
        for (const s of batch) {
          for (const c of s.chunks) {
            const key = `${s.ref}#${c.part}`;
            seen.add(key);
            const text = embeddedText(s.title, c.text);
            const hash = md5(text);
            if (have.get(key) === hash) {
              out.kept++;
              continue;
            }
            if (out.embedded + pending.length >= limit) {
              await flush();
              return { ...out, stoppedIn: phase, reason: "limit" };
            }
            pending.push({ ref: s.ref, part: c.part, span_from: c.from, span_to: c.to, title: s.title.slice(0, 300), hash, text });
            if (pending.length >= 100) await flush();
          }
        }
      }
      await flush();
    } catch (err) {
      // The model's quota: today is done, tomorrow continues from here
      if (/quota|exceeded|429|rate/i.test((err as Error).message)) return { ...out, stoppedIn: phase, reason: "quota" };
      throw err;
    }
    // A phase walked to its end: chunks whose source is gone or shrank can go (the two section phases share a kind,
    // so only the whole-catalogue pass prunes sections)
    if (options.prune && phase !== "core-sections" && !options.onlyLaws?.size) {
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
/** The model's daily quota resets at midnight Pacific time: the "day" is counted there, so each run gets a fresh quota. */
const quotaDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
let running = false;

/** Once a quota day, from the cron tick: claims the day (so two API processes never both run it), then embeds up to
 * the day's budget in the background. Returns whether it started a run. */
export async function dailyEmbedding(): Promise<boolean> {
  if (running || !env.GEMINI_API_KEY || env.NODE_ENV === "test" || env.EMBED_DAILY_LIMIT <= 0) return false;
  const today = quotaDay();
  const { data: row } = await db.from("site_settings").select("value").eq("key", SETTING).maybeSingle();
  const value = (row?.value ?? {}) as { day?: string; done?: boolean };
  if (value.day === today || value.done) return false;
  // The claim: only the process whose update finds yesterday's (or no) day goes on
  const claimed = row
    ? await db.from("site_settings").update({ value: { ...value, day: today, startedAt: new Date().toISOString() } as never }).eq("key", SETTING).neq("value->>day", today).select("key")
    : await db.from("site_settings").insert({ key: SETTING, value: { day: today, startedAt: new Date().toISOString() } as never }).select("key");
  if (claimed.error || !claimed.data?.length) return false;
  running = true;
  void runIndex(PHASES, { limit: env.EMBED_DAILY_LIMIT, paceMs: 61_000, prune: true })
    .then(async (r) => {
      logger.info(r, "daily embedding");
      await db.from("site_settings").update({ value: { day: today, finishedAt: new Date().toISOString(), ...r, done: r.stoppedIn === null } as never }).eq("key", SETTING);
    })
    .catch((err: unknown) => logger.warn({ err: err instanceof Error ? err.message : String(err) }, "daily embedding failed"))
    .finally(() => {
      running = false;
    });
  return true;
}
