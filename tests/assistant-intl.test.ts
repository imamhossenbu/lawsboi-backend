import { describe, expect, it } from "vitest";

// The assistant's search over the live international collection. It only reads; the model stays off under test. The
// old link-only collection was removed on 29 Nov 2026, so the searches that need the Montreal Protocol wait for the
// new import (skipped while it isn't there).

let live = true;
try {
  process.loadEnvFile(new URL("../.env", import.meta.url).pathname);
} catch {
  live = false;
}
process.env.NODE_ENV = "test";
const { retrieve } = await import("../src/modules/assistant/service.js");
const { searchIntl } = await import("../src/modules/assistant/intl.js");
const describeLive = live ? describe : describe.skip;
const { db } = await import("../src/lib/supabase.js");
const montreal = live ? ((await db.from("intl_instruments").select("id", { count: "exact", head: true }).ilike("name", "Montreal Protocol%")).count ?? 0) > 0 : false;
const itMontreal = montreal ? it : it.skip;

describeLive("international sources", () => {
  itMontreal("finds the Montreal Protocol by name", async () => {
    const found = await searchIntl(["montreal", "protocol"], { instruments: true, cases: true });
    expect(found[0]?.hit).toMatchObject({ kind: "intl", href: expect.stringMatching(/^\/international\/INS-\d+$/) });
    expect(found[0]?.ref.kind).toBe("intl");
  }, 30_000);

  itMontreal("joins the assistant's retrieval after laws and cases, with its ref last", async () => {
    const r = await retrieve("What does the Montreal Protocol say?", "all");
    expect(r.answer.intl.some((h) => h.title.en.startsWith("Montreal Protocol"))).toBe(true);
    expect(r.refs).toHaveLength(r.answer.laws.length + r.answer.cases.length + r.answer.intl.length);
    expect(r.refs.at(-1)?.kind).toBe("intl");
  }, 60_000);

  it("keeps international instruments out of a judgments-only search", async () => {
    const r = await retrieve("Montreal Protocol", "cases");
    expect(r.answer.intl.every((h) => h.href.startsWith("/international/ICS-"))).toBe(true);
  }, 60_000);

  it("adds nothing for a plain Bangladeshi law question", async () => {
    const r = await retrieve("What is the punishment for theft?", "all");
    expect(r.answer.intl).toEqual([]);
  }, 60_000);
});
