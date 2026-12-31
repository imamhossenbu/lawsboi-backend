import { beforeEach, describe, expect, it, vi } from "vitest";

// The daily embedding in slices, against an in-memory database and a fake model: each tick embeds at most one batch
// inside its deadline, saves a cursor, and the next tick goes on from it — nothing is left running after a tick.

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const embedCalls: number[] = [];
let embedDelayMs = 0;
let embedFails: Error | null = null;

/** Just enough of supabase-js's query builder for the indexer: filters, order, range/limit, writes. */
function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let action: "select" | "update" | "insert" | "upsert" | "delete" = "select";
  let payload: Row | Row[] | null = null;
  let conflict: string[] = [];
  let from = 0;
  let to = Infinity;
  let single = false;
  const get = (r: Row, path: string) => {
    const [col, key] = path.split("->>") as [string, string | undefined];
    const v = r[col];
    return key ? ((v as Row | null)?.[key] ?? null) : v;
  };
  const builder = {
    select: () => builder,
    eq: (c: string, v: unknown) => (filters.push((r) => get(r, c) === v), builder),
    neq: (c: string, v: unknown) => (filters.push((r) => get(r, c) !== v), builder),
    in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(get(r, c))), builder),
    or: (expr: string) => {
      const m = expr.match(/^(.+?)\.(is|eq)\.(.+)$/)!;
      filters.push((r) => (m[2] === "is" ? get(r, m[1]!) === null : get(r, m[1]!) === m[3]));
      return builder;
    },
    order: () => builder,
    range: (a: number, b: number) => ((from = a), (to = b), builder),
    limit: (n: number) => ((to = n - 1), builder),
    maybeSingle: () => ((single = true), builder),
    single: () => ((single = true), builder),
    update: (v: Row) => ((action = "update"), (payload = v), builder),
    insert: (v: Row | Row[]) => ((action = "insert"), (payload = v), builder),
    upsert: (v: Row[], o: { onConflict: string }) => ((action = "upsert"), (payload = v), (conflict = o.onConflict.split(",")), builder),
    delete: () => ((action = "delete"), builder),
    then: (resolve: (r: { data: unknown; error: { message: string } | null }) => unknown) => {
      const rows = (tables[table] ??= []);
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      let data: unknown;
      // site_settings.key is the primary key: a second insert of the same key fails, as in Postgres
      if (action === "insert" && table === "site_settings") {
        const add = Array.isArray(payload) ? payload : [payload!];
        if (add.some((r) => rows.some((x) => x.key === r.key))) return Promise.resolve({ data: null, error: { message: "duplicate key" } }).then(resolve);
      }
      if (action === "select") data = single ? (hit[0] ?? null) : hit.slice(from, to + 1);
      else if (action === "update") {
        hit.forEach((r) => Object.assign(r, payload));
        data = hit;
      } else if (action === "insert") {
        const add = Array.isArray(payload) ? payload : [payload!];
        rows.push(...add.map((r) => ({ ...r })));
        data = add;
      } else if (action === "upsert") {
        for (const r of payload as Row[]) {
          const same = rows.find((x) => conflict.every((c) => x[c] === r[c]));
          if (same) Object.assign(same, r);
          else rows.push({ ...r });
        }
        data = payload;
      } else {
        tables[table] = rows.filter((r) => !hit.includes(r));
        data = hit;
      }
      return Promise.resolve({ data, error: null }).then(resolve);
    },
  };
  return builder;
}

vi.mock("../src/lib/supabase.js", () => ({ db: { from: (t: string) => query(t) } }));
vi.mock("../src/lib/ai/embed.js", async (load) => ({
  ...((await load()) as object),
  embedTexts: async (texts: string[]) => {
    embedCalls.push(texts.length);
    if (embedDelayMs) await new Promise((r) => setTimeout(r, embedDelayMs));
    if (embedFails) throw embedFails;
    return texts.map(() => [0]);
  },
  vectorLiteral: () => "[0]",
}));
vi.mock("../src/config/env.js", async (load) => {
  const real = (await load()) as { env: Record<string, unknown> };
  return { env: { ...real.env, NODE_ENV: "development", GEMINI_API_KEY: "test", EMBED_DAILY_LIMIT: 250 } };
});

const { MinuteLimit, isMinuteLimit, tokensOf } = await import("../src/lib/ai/embed.js");
const { dailyEmbedding, TOKENS_PER_TICK } = await import("../src/modules/assistant/indexer.js");

const body = (n: number) => [{ text: `Text of section ${n}, long enough to be a passage of its own.` }];
const state = () => tables.site_settings!.find((r) => r.key === "embedding_daily")!.value as Record<string, unknown>;
const chunks = () => tables.ai_chunks!.length;

beforeEach(() => {
  embedCalls.length = 0;
  embedDelayMs = 0;
  embedFails = null;
  // The core acts with 120 sections each (720 in all), nothing else
  const core = ["penal-code-1860", "crpc-1898", "cpc-1908", "evidence-act-1872", "contract-act-1872", "constitution-1972"];
  tables.laws = core.map((slug, i) => ({ slug, title: slug, views: 100 - i, published: true }));
  tables.law_sections = core.flatMap((slug) => Array.from({ length: 120 }, (_, n) => ({ law_slug: slug, n: String(n + 1), title: "", body: body(n + 1), sort_order: n })));
  tables.law_orders = [];
  tables.law_rules = [];
  tables.judgments = [];
  tables.intl_instruments = [];
  tables.intl_cases = [];
  tables.ai_chunks = [];
  tables.site_settings = [];
});

describe("daily embedding in slices", () => {
  it("embeds one batch per tick, inside the tick, and goes on from where it stopped", async () => {
    expect(await dailyEmbedding(Date.now() + 20_000)).toBe(true);
    expect(chunks()).toBe(80);
    expect(state()).toMatchObject({ embedded: 80, ticks: 1, cursor: { phase: "core-sections", key: "penal-code-1860" }, lockUntil: null });
    expect(state().finishedAt).toBeUndefined();

    // The next tick picks up mid-law: the first 80 are skipped by their hashes, not embedded again
    await dailyEmbedding(Date.now() + 20_000);
    expect(chunks()).toBe(160);
    expect(state()).toMatchObject({ embedded: 160, ticks: 2, cursor: { phase: "core-sections", key: "crpc-1898" } });
    expect(embedCalls).toEqual([80, 80]);
  });

  it("stops at the day's budget and says so; the next day goes on from the cursor", async () => {
    for (let i = 0; i < 4; i++) await dailyEmbedding(Date.now() + 20_000);
    // 250 a day: 80 + 80 + 80 + 10, then nothing more today
    expect(chunks()).toBe(250);
    expect(state()).toMatchObject({ embedded: 250, reason: "limit" });
    expect(state().finishedAt).toBeTruthy();
    expect(await dailyEmbedding(Date.now() + 20_000)).toBe(false);

    // Tomorrow: a fresh budget from yesterday's cursor
    state().day = "2000-01-01";
    await dailyEmbedding(Date.now() + 20_000);
    expect(chunks()).toBe(330);
    expect(state()).toMatchObject({ embedded: 80, ticks: 1 });
  });

  it("stops at the deadline rather than run past the tick", async () => {
    embedDelayMs = 30;
    // Already past the deadline when the first batch is reached: nothing is embedded, the cursor stays put
    expect(await dailyEmbedding(Date.now() - 1)).toBe(false);
    expect(chunks()).toBe(0);
    expect(state()).toMatchObject({ ticks: 1, cursor: { phase: "core-sections", key: "penal-code-1860" }, lockUntil: null });
  });

  it("never runs two slices at once", async () => {
    embedDelayMs = 50;
    // The first tick of all (no row yet) and a later one (the lock on the row)
    const [a, b] = await Promise.all([dailyEmbedding(Date.now() + 20_000), dailyEmbedding(Date.now() + 20_000)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    const [c, d] = await Promise.all([dailyEmbedding(Date.now() + 20_000), dailyEmbedding(Date.now() + 20_000)]);
    expect([c, d].filter(Boolean)).toHaveLength(1);
    expect(chunks()).toBe(160);
    expect(state()).toMatchObject({ ticks: 2, lockUntil: null });
  });

  it("keeps a batch of long texts inside the minute's tokens", async () => {
    tables.law_sections = tables.law_sections!.map((s, i) => ({ ...s, body: [{ text: `${i} ${"Whoever commits theft shall be punished. ".repeat(35)}` }] }));
    await dailyEmbedding(Date.now() + 20_000);
    expect(embedCalls[0]).toBeGreaterThan(20);
    expect(embedCalls[0]! * 1_450 / 3.5).toBeLessThan(TOKENS_PER_TICK);
    expect(state().finishedAt).toBeUndefined();
    await dailyEmbedding(Date.now() + 20_000);
    expect(chunks()).toBe(embedCalls[0]! + embedCalls[1]!);
  });

  it("tries again next tick after a minute's limit, but ends the day on the day's quota", async () => {
    embedFails = new MinuteLimit("unavailable", "embedding: this minute's limit is used up");
    expect(await dailyEmbedding(Date.now() + 20_000)).toBe(false);
    expect(state().finishedAt).toBeUndefined();
    embedFails = null;
    expect(await dailyEmbedding(Date.now() + 20_000)).toBe(true);
    embedFails = new Error("embedding: You exceeded your current quota");
    await dailyEmbedding(Date.now() + 20_000);
    expect(state()).toMatchObject({ reason: "quota" });
    expect(state().finishedAt).toBeTruthy();
  });

  it("tells the minute's limit from the day's, and counts Bangla letters as more tokens", () => {
    expect(isMinuteLimit({ details: [{ violations: [{ quotaId: "EmbedContentTokensPerMinutePerProjectPerModel-FreeTier" }] }] })).toBe(true);
    expect(isMinuteLimit({ details: [{ violations: [{ quotaId: "EmbedContentRequestsPerDayPerProjectPerModel-FreeTier" }] }] })).toBe(false);
    expect(tokensOf("চুরির শাস্তি")).toBeGreaterThan(tokensOf("theft penalty"));
  });

  it("takes over a lock left by a tick that died", async () => {
    await dailyEmbedding(Date.now() + 20_000);
    state().lockUntil = new Date(Date.now() - 1000).toISOString();
    expect(await dailyEmbedding(Date.now() + 20_000)).toBe(true);
    expect(chunks()).toBe(160);
  });

  it("finishes the day when everything is indexed, and starts the walk over the next day", async () => {
    tables.law_sections = tables.law_sections!.slice(0, 150);
    await dailyEmbedding(Date.now() + 20_000);
    await dailyEmbedding(Date.now() + 20_000);
    expect(chunks()).toBe(150);
    expect(state()).toMatchObject({ done: true, cursor: null, stoppedIn: null });
    expect(state().finishedAt).toBeTruthy();
  });
});
