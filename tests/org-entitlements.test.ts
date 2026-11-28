import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import { app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// Runs against the live database; only TEST-NET ranges are used and everything created is deleted afterwards.
const DAY = 86_400_000;
const CAMPUS = "203.0.113.7";
const OUTSIDE = "198.51.100.7";
let db: typeof import("../src/lib/supabase.js").db;
let entitlementsOf: typeof import("../src/lib/entitlements.js").entitlementsOf;
let orgForIp: typeof import("../src/modules/orgs/service.js").orgForIp;
let viewerIp: typeof import("../src/lib/viewer-ip.js").viewerIp;
let checkAccess: typeof import("../src/modules/catalogue/access.service.js").checkAccess;
let free: Awaited<ReturnType<typeof reader>>;
let pro: Awaited<ReturnType<typeof reader>>;
let teamer: Awaited<ReturnType<typeof reader>>;
let orgId = "";
let groupId = "";
let subId = "";

beforeAll(async () => {
  await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ entitlementsOf } = await import("../src/lib/entitlements.js"));
  ({ orgForIp } = await import("../src/modules/orgs/service.js"));
  ({ viewerIp } = await import("../src/lib/viewer-ip.js"));
  ({ checkAccess } = await import("../src/modules/catalogue/access.service.js"));
  free = await reader(await app(), "orgent-free");
  pro = await reader(await app(), "orgent-pro", "pro");
  teamer = await reader(await app(), "orgent-team");
  const org = await db
    .from("organizations")
    .insert({ name: "apitest campus ent", name_bn: "পরীক্ষা", ip_ranges: ["203.0.113.0/24"], monthly_questions: 77, monthly_pdfs: 33, active_until: new Date(Date.now() + DAY).toISOString() })
    .select("id")
    .single();
  if (org.error) throw org.error;
  orgId = org.data.id;
  const sub = await db.from("subscriptions").insert({ user_id: teamer.id, plan_id: "team", cycle: "monthly", amount: 249, status: "active", seats: 3 }).select("id").single();
  if (sub.error) throw sub.error;
  subId = sub.data.id;
  const g = await db.from("team_groups").insert({ owner_id: teamer.id, seats: 3, subscription_id: subId }).select("id").single();
  if (g.error) throw g.error;
  groupId = g.data.id;
}, 60_000);

afterAll(async () => {
  try {
    if (groupId) await db.from("team_group_members").delete().eq("group_id", groupId);
    if (groupId) await db.from("team_groups").delete().eq("id", groupId);
    if (subId) await db.from("subscriptions").delete().eq("id", subId);
    if (orgId) await db.from("organizations").delete().eq("id", orgId);
  } finally {
    await db.from("reading_access").delete().in("ip", [CAMPUS, OUTSIDE]);
    await db.from("reading_access").delete().like("item", "apitest-campus-%");
    await db.from("organizations").delete().like("name", "apitest campus ent%");
    for (const p of [free, pro, teamer]) await p?.cleanup();
  }
});

const fakeReq = (headers: Record<string, string>, ip = "10.0.0.1") => ({ headers, ip }) as unknown as Request;

describe("viewerIp", () => {
  it("uses x-viewer-ip when the request is from the site", () => {
    expect(viewerIp(fakeReq({ "x-viewer-ip": "203.0.113.9" }), () => true)).toBe("203.0.113.9");
  });
  it("ignores x-viewer-ip without the site key", () => {
    expect(viewerIp(fakeReq({ "x-viewer-ip": "203.0.113.9" }), () => false)).toBe("10.0.0.1");
  });
  it("rejects a malformed header and falls back to req.ip", () => {
    expect(viewerIp(fakeReq({ "x-viewer-ip": "1.2.3.4; drop" }), () => true)).toBe("10.0.0.1");
  });
  it("is null with nothing to go on", () => {
    expect(viewerIp({ headers: {} } as unknown as Request, () => true)).toBeNull();
  });
});

describe("orgForIp", () => {
  it("returns the shape for a campus address", async () => {
    expect(await orgForIp(CAMPUS)).toEqual({ id: orgId, name: { en: "apitest campus ent", bn: "পরীক্ষা" }, monthlyQuestions: 77, monthlyPdfs: 33 });
  });
  it("is null for an outside address, a null ip and garbage", async () => {
    expect(await orgForIp(OUTSIDE)).toBeNull();
    expect(await orgForIp(null)).toBeNull();
    expect(await orgForIp("not-an-ip")).toBeNull();
  });
});

describe("entitlements on campus", () => {
  it("a free reader on campus gets the university shape", async () => {
    const e = await entitlementsOf(free.id, CAMPUS);
    expect(e).toMatchObject({ planId: "free", kind: "university", paid: true, dailyQuestions: 5, monthlyCaseAllowance: null });
    expect(e.org).toMatchObject({ id: orgId, monthlyQuestions: 77 });
    const own = await entitlementsOf(free.id);
    expect(e.dailyQuestions).toBe(own.dailyQuestions);
    expect(e.dailyPdfs).toBe(own.dailyPdfs);
  });
  it("off campus or without an ip there is no org", async () => {
    expect(await entitlementsOf(free.id, OUTSIDE)).toMatchObject({ planId: "free", paid: false, org: null });
    expect(await entitlementsOf(free.id)).toMatchObject({ paid: false, org: null });
  });
  it("a suspended or expired org gives nothing", async () => {
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() + DAY).toISOString() }).eq("id", orgId);
    await db.from("organizations").update({ status: "suspended" }).eq("id", orgId);
    expect((await entitlementsOf(free.id, CAMPUS)).org).toBeNull();
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() - DAY).toISOString() }).eq("id", orgId);
    expect((await entitlementsOf(free.id, CAMPUS)).org).toBeNull();
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() + DAY).toISOString() }).eq("id", orgId);
  });
  it("a Pro subscriber on campus keeps the pro shape", async () => {
    expect(await entitlementsOf(pro.id, CAMPUS)).toMatchObject({ planId: "pro", kind: "personal", paid: true, org: null });
  });
  it("an active team member on campus keeps the team shape", async () => {
    await db.from("team_group_members").insert({ group_id: groupId, user_id: free.id, invited_email: free.email, token: `tok-orgent-${Date.now()}`, status: "active" });
    expect(await entitlementsOf(free.id, CAMPUS)).toMatchObject({ planId: "team", kind: "team", paid: true, org: null });
    await db.from("team_group_members").delete().eq("group_id", groupId);
  });
});

describe("campus reading", () => {
  beforeAll(async () => {
    await db.from("team_group_members").delete().eq("group_id", groupId);
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() + DAY).toISOString() }).eq("id", orgId);
  });
  const ask = (user: string | null, ip: string | null) => checkAccess({ kind: "judgment", slug: "apitest-campus-j", user, device: null, ip });
  it("a signed-in campus reader reads as paid", async () => {
    expect(await ask(free.id, CAMPUS)).toMatchObject({ allowed: true, viewer: "paid" });
  });
  it("signed out on the same ip is still a visitor", async () => {
    expect(await ask(null, CAMPUS)).toMatchObject({ allowed: true, viewer: "visitor" });
  });
  it("the same reader off campus is free", async () => {
    expect(await ask(free.id, OUTSIDE)).toMatchObject({ viewer: "free" });
  });
});
