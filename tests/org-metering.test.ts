import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// Pooled campus meters against the live database: a tiny pool (1 question, 2 PDFs a month) on a TEST-NET range, so it
// runs out within the file. The model is off under test, so asking only retrieves. Everything created is deleted.
const DAY = 86_400_000;
const CAMPUS = "203.0.113.41";
let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
let checkPdfAllowance: typeof import("../src/modules/catalogue/pdf-allowance.js").checkPdfAllowance;
let orgUsage: typeof import("../src/modules/orgs/service.js").orgUsage;
let free: Awaited<ReturnType<typeof reader>>;
let pro: Awaited<ReturnType<typeof reader>>;
let orgId = "";

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ checkPdfAllowance } = await import("../src/modules/catalogue/pdf-allowance.js"));
  ({ orgUsage } = await import("../src/modules/orgs/service.js"));
  free = await reader(server, "orgmeter-free");
  pro = await reader(server, "orgmeter-pro", "pro");
  const org = await db
    .from("organizations")
    .insert({ name: "apitest campus meter", name_bn: "পরীক্ষা মিটার", ip_ranges: ["203.0.113.32/28"], monthly_questions: 1, monthly_pdfs: 2, active_until: new Date(Date.now() + DAY).toISOString() })
    .select("id")
    .single();
  if (org.error) throw org.error;
  orgId = org.data.id;
}, 60_000);

afterAll(async () => {
  try {
    for (const p of [free, pro]) {
      if (!p) continue;
      await db.from("assistant_questions").delete().eq("user_id", p.id);
      await db.from("pdf_downloads").delete().eq("user_id", p.id);
      await db.from("reading_access").delete().eq("user_id", p.id);
    }
    if (orgId) {
      await db.from("assistant_questions").delete().eq("org_id", orgId);
      await db.from("pdf_downloads").delete().eq("org_id", orgId);
      await db.from("organizations").delete().eq("id", orgId);
    }
  } finally {
    await db.from("organizations").delete().like("name", "apitest campus meter%");
    for (const p of [free, pro]) await p?.cleanup();
  }
}, 60_000);

const auth = (p: { token: string }) => ({ authorization: `Bearer ${p.token}` });
const ask = (p: { token: string }, question: string, ip?: string) => {
  const r = request(server).post("/assistant/ask").set(auth(p));
  if (ip) r.set("X-Viewer-IP", ip);
  return r.send({ question });
};
const lastRow = async (userId: string) =>
  (await db.from("assistant_questions").select("org_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).single()).data;

describe("pooled questions", () => {
  it("a free reader on campus asks from the pool: the row carries org_id, own daily used stays 0", async () => {
    const res = await ask(free, "What is theft?", CAMPUS).expect(201);
    expect((await lastRow(free.id))?.org_id).toBe(orgId);
    expect(res.body.usage).toMatchObject({ used: 0, limit: 5, pool: { orgId, used: 1, limit: 1 } });
    const u = await request(server).get("/assistant/usage").set(auth(free)).set("X-Viewer-IP", CAMPUS).expect(200);
    expect(u.body.usage).toMatchObject({ used: 0, limit: 5, pool: { orgId, used: 1, limit: 1 } });
    expect(new Date(u.body.usage.pool.resetsAt).getTime()).toBeGreaterThan(Date.now());
    expect((await orgUsage(orgId)).questions).toBe(1);
  });

  it("with the pool spent the question falls back to the reader's own plan (free 5/day), org_id null", async () => {
    const res = await ask(free, "What is murder?", CAMPUS).expect(201);
    expect((await lastRow(free.id))?.org_id).toBeNull();
    expect(res.body.usage).toMatchObject({ used: 1, limit: 5, pool: { used: 1, limit: 1 } });
  });

  it("off campus the reader's usage has no pool", async () => {
    const u = await request(server).get("/assistant/usage").set(auth(free)).expect(200);
    expect(u.body.usage).toMatchObject({ used: 1, limit: 5, pool: null });
  });

  it("a Pro subscriber on campus asks on their own plan, org_id null", async () => {
    await ask(pro, "What is bail?", CAMPUS).expect(201);
    expect((await lastRow(pro.id))?.org_id).toBeNull();
  });
});

describe("pooled PDFs", () => {
  it("with the question pool spent but PDFs left, a free reader's PDF is allowed on the pool", async () => {
    expect(await checkPdfAllowance(free.id, "law", "apitest-om-a", CAMPUS)).toEqual({ allowed: true, used: 1, limit: 2, orgId });
    const { data } = await db.from("pdf_downloads").select("org_id").eq("user_id", free.id).eq("slug", "apitest-om-a");
    expect(data).toEqual([{ org_id: orgId }]);
  });

  it("re-downloading the same document today stays free on the pool", async () => {
    expect(await checkPdfAllowance(free.id, "law", "apitest-om-a", CAMPUS)).toEqual({ allowed: true, used: 1, limit: 2, orgId });
    const { count } = await db.from("pdf_downloads").select("id", { count: "exact", head: true }).eq("user_id", free.id).eq("slug", "apitest-om-a");
    expect(count).toBe(1);
  });

  it("serves the PDF route on the pool and falls back to the own plan (free: none) when it runs out", async () => {
    const ok = await request(server).get("/catalogue/laws/cpc-1908/pdf?sections=1").set(auth(free)).set("X-Viewer-IP", CAMPUS);
    expect(ok.status).toBe(200);
    expect((await orgUsage(orgId)).pdfs).toBe(2);
    expect(await checkPdfAllowance(free.id, "law", "apitest-om-b", CAMPUS)).toEqual({ allowed: false, used: 0, limit: 0, orgId: null });
    const off = await request(server).get("/catalogue/laws/cpc-1908/pdf?sections=1").set(auth(free));
    expect(off.status).toBe(200); // already downloaded today: free on the meter that counted it
  });

  it("a Pro subscriber on campus downloads on their own plan", async () => {
    expect(await checkPdfAllowance(pro.id, "law", "apitest-om-c", CAMPUS)).toMatchObject({ allowed: true, used: 1, orgId: null });
  });
});

describe("GET /me/limits campus", () => {
  it("shows the campus meters on a campus ip", async () => {
    const res = await request(server).get("/me/limits").set(auth(free)).set("X-Viewer-IP", CAMPUS).expect(200);
    expect(res.body.campus).toMatchObject({
      org: { en: "apitest campus meter", bn: "পরীক্ষা মিটার" },
      questions: { used: 1, limit: 1 },
      pdfs: { used: 2, limit: 2 },
    });
    for (const k of ["questions", "pdfs"]) expect(new Date(res.body.campus[k].resetsAt).getTime()).toBeGreaterThan(Date.now());
    expect(res.body.questions).toMatchObject({ used: 1, limit: 5 });
    expect(res.body.pdfs).toMatchObject({ used: 0, limit: 0 });
  });

  it("has campus null without a campus ip", async () => {
    const res = await request(server).get("/me/limits").set(auth(free)).expect(200);
    expect(res.body.campus).toBeNull();
  });
});

describe("pool PDFs count per reader", () => {
  const CAMPUS2 = "192.0.2.41";
  let org2 = "";
  let a: Awaited<ReturnType<typeof reader>>;
  let b: Awaited<ReturnType<typeof reader>>;
  beforeAll(async () => {
    a = await reader(server, "orgmeter-a");
    b = await reader(server, "orgmeter-b");
    const o = await db
      .from("organizations")
      .insert({ name: "apitest campus meter two", name_bn: "পরীক্ষা ২", ip_ranges: ["192.0.2.32/28"], monthly_questions: 5, monthly_pdfs: 10, active_until: new Date(Date.now() + DAY).toISOString() })
      .select("id")
      .single();
    if (o.error) throw o.error;
    org2 = o.data.id;
  }, 60_000);
  afterAll(async () => {
    try {
      for (const p of [a, b]) if (p) await db.from("pdf_downloads").delete().eq("user_id", p.id);
      if (org2) {
        await db.from("pdf_downloads").delete().eq("org_id", org2);
        await db.from("organizations").delete().eq("id", org2);
      }
    } finally {
      for (const p of [a, b]) await p?.cleanup();
    }
  }, 60_000);

  it("the same reader twice is 1; two readers taking the same act the same day are 2", async () => {
    expect(await checkPdfAllowance(a.id, "law", "apitest-om-shared", CAMPUS2)).toMatchObject({ allowed: true, used: 1, orgId: org2 });
    expect(await checkPdfAllowance(a.id, "law", "apitest-om-shared", CAMPUS2)).toMatchObject({ allowed: true, used: 1, orgId: org2 });
    expect((await orgUsage(org2)).pdfs).toBe(1);
    expect(await checkPdfAllowance(b.id, "law", "apitest-om-shared", CAMPUS2)).toMatchObject({ allowed: true, used: 2, orgId: org2 });
    expect((await orgUsage(org2)).pdfs).toBe(2);
  });
});
