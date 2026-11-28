import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The free plan's reading allowance, against the live database: a free reader opens up to the month's sections,
// then is asked to upgrade; a second free account on the same device starts from that device's count; the whole
// act is for paid plans. Skipped until the reading_access migration is applied. Fixtures: "apitest" readers and a
// test device id, deleted after.

vi.setConfig({ testTimeout: 90_000 });
import request from "supertest";
import type { Express } from "express";
import { app, reader, sweep } from "./billing.helpers.js";

let server: Express;
let ready = false;
const device = `apitest-${Date.now().toString(36)}-device`;
const people: Awaited<ReturnType<typeof reader>>[] = [];
const extraDevices: string[] = [];
const extraIps = ["203.0.113.7"];
const fresh = (tag: string, n: number) => {
  const d = `apitest-${Date.now().toString(36)}-${tag}-device`;
  extraDevices.push(d);
  extraIps.push(`203.0.113.${n}`);
  return { device: d, ip: `203.0.113.${n}` };
};
const ask = (body: object, token?: string, who: { device: string; ip: string } = { device, ip: "203.0.113.7" }) =>
  request(server)
    .post("/catalogue/access")
    .set({ "x-viewer-device": who.device, "x-viewer-ip": who.ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) })
    .send(body);

beforeAll(async () => {
  server = await app();
  const { db } = await import("../src/lib/supabase.js");
  ready = !(await db.from("reading_access").select("id").limit(1)).error;
  if (!ready) return;
  await sweep();
  people.push(await reader(server, "quota-a"), await reader(server, "quota-b"));
}, 60_000);

afterAll(async () => {
  const { db } = await import("../src/lib/supabase.js");
  if (ready) {
    await db.from("reading_access").delete().or([device, ...extraDevices].map((d) => `device.eq.${d}`).concat(extraIps.map((i) => `ip.eq.${i}`)).join(","));
    for (const p of people) await db.from("reading_access").delete().eq("user_id", p.id);
  }
  for (const p of people) await p.cleanup();
});

describe("free reading allowance", () => {
  it("stops a free reader at the month's sections, and a second account on that device too", async (ctx) => {
    if (!ready) ctx.skip();
    const [a, b] = people;
    const limit = (await import("../src/modules/catalogue/access.service.js")).ALLOWANCE.free.section;
    for (let i = 1; i <= limit; i++) expect((await ask({ kind: "section", slug: "apitest-law", n: String(i) }, a!.token)).body.allowed).toBe(true);
    // Something already read opens again; a new one doesn't
    expect((await ask({ kind: "section", slug: "apitest-law", n: "1" }, a!.token)).body.allowed).toBe(true);
    expect((await ask({ kind: "section", slug: "apitest-law", n: "999" }, a!.token)).body).toMatchObject({ allowed: false, reason: "upgrade", viewer: "free" });
    expect((await ask({ kind: "section", slug: "apitest-law", n: "998" }, b!.token)).body).toMatchObject({ allowed: false, reason: "upgrade" });
  });

  it("keeps the whole act for paid plans", async (ctx) => {
    if (!ready) ctx.skip();
    expect((await ask({ kind: "text", slug: "apitest-law" }, people[0]!.token)).body).toMatchObject({ allowed: false, reason: "paid_only" });
  });
});

describe("case teaser, students and international cases", () => {
  const judgment = (slug: string) => ({ kind: "judgment", slug });

  it("refuses a free reader's 4th distinct case this month with upgrade, 3/3", async (ctx) => {
    if (!ready) ctx.skip();
    const a = await reader(server, "teaser-free");
    people.push(a);
    const who = fresh("tf", 11);
    for (const n of [1, 2, 3]) expect((await ask(judgment(`apitest-case-${n}`), a.token, who)).body.allowed).toBe(true);
    expect((await ask(judgment("apitest-case-1"), a.token, who)).body.allowed).toBe(true);
    expect((await ask(judgment("apitest-case-4"), a.token, who)).body).toMatchObject({ allowed: false, reason: "upgrade", used: 3, limit: 3 });
  });

  it("refuses a visitor's 2nd case with signin", async (ctx) => {
    if (!ready) ctx.skip();
    const who = fresh("tv", 12);
    expect((await ask(judgment("apitest-case-1"), undefined, who)).body).toMatchObject({ allowed: true, viewer: "visitor", limit: 1 });
    expect((await ask(judgment("apitest-case-2"), undefined, who)).body).toMatchObject({ allowed: false, reason: "signin" });
  });

  it("counts an international case in the free reader's same bucket", async (ctx) => {
    if (!ready) ctx.skip();
    const a = await reader(server, "teaser-intl");
    people.push(a);
    const who = fresh("ti", 13);
    expect((await ask(judgment("apitest-case-1"), a.token, who)).body.allowed).toBe(true);
    expect((await ask(judgment("apitest-case-2"), a.token, who)).body.allowed).toBe(true);
    expect((await ask({ kind: "intl", slug: "apitest-icj" }, a.token, who)).body).toMatchObject({ allowed: true, used: 3, limit: 3 });
    expect((await ask(judgment("apitest-case-3"), a.token, who)).body).toMatchObject({ allowed: false, reason: "upgrade" });
  });

  it("lets a student read international cases without touching the 100, and refuses the 101st national case", async (ctx) => {
    if (!ready) ctx.skip();
    const { db } = await import("../src/lib/supabase.js");
    const st = await reader(server, "student", "students");
    people.push(st);
    const who = fresh("ts", 14);
    for (const n of [1, 2, 3]) expect((await ask({ kind: "intl", slug: `apitest-icj-${n}` }, st.token, who)).body).toMatchObject({ allowed: true, viewer: "student" });
    const { count } = await db.from("reading_access").select("id", { count: "exact", head: true }).eq("user_id", st.id);
    expect(count).toBe(0);
    await db.from("reading_access").insert(Array.from({ length: 100 }, (_, i) => ({ kind: "judgment", item: `apitest-case-${i}`, user_id: st.id, device: null, ip: null })));
    expect((await ask(judgment("apitest-case-0"), st.token, who)).body.allowed).toBe(true);
    expect((await ask(judgment("apitest-case-new"), st.token, who)).body).toMatchObject({ allowed: false, reason: "upgrade", used: 100, limit: 100 });
    expect((await ask({ kind: "intl", slug: "apitest-icj-9" }, st.token, who)).body.allowed).toBe(true);
  });

  it("opens the whole-act text for students and paid plans", async (ctx) => {
    if (!ready) ctx.skip();
    const st = await reader(server, "student-text", "students");
    const pro = await reader(server, "pro-text", "pro");
    people.push(st, pro);
    expect((await ask({ kind: "text", slug: "apitest-law" }, st.token)).body).toMatchObject({ allowed: true, viewer: "student" });
    expect((await ask({ kind: "text", slug: "apitest-law" }, pro.token)).body).toMatchObject({ allowed: true, viewer: "paid" });
  });

  it("refuses without crashing when a free reader already has more rows than the allowance (5 seeded, limit 3)", async (ctx) => {
    if (!ready) ctx.skip();
    const { db } = await import("../src/lib/supabase.js");
    const a = await reader(server, "teaser-over");
    people.push(a);
    const who = fresh("to", 15);
    await db.from("reading_access").insert(Array.from({ length: 5 }, (_, i) => ({ kind: "judgment", item: `apitest-old-${i}`, user_id: a.id, device: null, ip: null })));
    const res = await ask(judgment("apitest-case-new"), a.token, who);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ allowed: false, reason: "upgrade", used: 5, limit: 3 });
  });
});
