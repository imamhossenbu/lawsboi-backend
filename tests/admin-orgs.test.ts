import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { adminToken, app, reader } from "./billing.helpers.js";
import { areaOf } from "../src/modules/admin/audit/areas.js";

vi.setConfig({ testTimeout: 90_000 });

let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
let cidrProblem: typeof import("../src/modules/admin/orgs/router.js").cidrProblem;
type Reader = Awaited<ReturnType<typeof reader>>;
let admin: string;
let contact: Reader;
let stranger: Reader;
let owner: Reader;
let orgId = ""; // public id
let orgUuid = "";
const as = (t: string) => ({ Authorization: `Bearer ${t}` });
const body = (over: Record<string, unknown> = {}) => ({
  name: "Test University",
  nameBn: "টেস্ট",
  contactEmail: contact.email,
  ipRanges: ["203.0.113.48/28", "2001:db8:48::/48"],
  monthlyQuestions: 500,
  monthlyPdfs: 100,
  activeUntil: "2030-01-01T00:00:00Z",
  status: "active",
  notes: "",
  ...over,
});

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ cidrProblem } = await import("../src/modules/admin/orgs/router.js"));
  admin = await adminToken(server);
  contact = await reader(server, "org-contact");
  stranger = await reader(server, "org-stranger");
  owner = await reader(server, "org-owner");
}, 90_000);

afterAll(async () => {
  try {
    if (orgUuid) {
      await db.from("assistant_questions").delete().eq("org_id", orgUuid);
      await db.from("pdf_downloads").delete().eq("org_id", orgUuid);
      await db.from("org_invoices").delete().eq("org_id", orgUuid);
      await db.from("organizations").delete().eq("id", orgUuid);
    }
    if (orgId) await db.from("audit_logs").delete().eq("target_type", "organization").eq("target_id", orgId);
    if (owner) {
      const ids = ((await db.from("team_groups").select("id").eq("owner_id", owner.id)).data ?? []).map((g) => g.id);
      if (ids.length) await db.from("team_group_members").delete().in("group_id", ids);
      await db.from("team_groups").delete().eq("owner_id", owner.id);
      await db.from("payments").delete().in("user_id", [owner.id, stranger?.id ?? ""]);
      await db.from("subscriptions").delete().eq("user_id", owner.id);
    }
  } finally {
    for (const p of [contact, stranger, owner]) await p?.cleanup();
  }
}, 90_000);

describe("admin organizations", () => {
  it("rejects invalid and host-bit ranges with details.ipRanges", async () => {
    for (const bad of ["nope", "203.0.113.0/33", "203.0.113.55/28", "2001:db8:48::1/48", "203.0.113.48"]) {
      const res = await request(server).post("/admin/organizations").set(as(admin)).send(body({ ipRanges: [bad] }));
      expect(res.status, bad).toBe(400);
      expect(res.body.error.details.ipRanges, bad).toBeTruthy();
    }
  });

  it("rejects ranges wider than /16 (IPv4) or /32 (IPv6)", async () => {
    for (const wide of ["10.0.0.0/8", "0.0.0.0/0", "203.0.0.0/15", "2001:db8::/31", "::/0"]) {
      const res = await request(server).post("/admin/organizations").set(as(admin)).send(body({ ipRanges: [wide] }));
      expect(res.status, wide).toBe(400);
      expect(JSON.stringify(res.body.error.details.ipRanges), wide).toContain("Range too wide");
    }
    expect(cidrProblem("10.1.0.0/16")).toBeNull();
    expect(cidrProblem("2001:db8::/32")).toBeNull();
  });

  it("files org actions under the plans area of the audit log", () => {
    for (const a of ["org.create", "org.edit", "org.invoice"]) expect(areaOf(a), a).toBe("plans");
  });

  it("rejects an unknown contact email", async () => {
    const res = await request(server).post("/admin/organizations").set(as(admin)).send(body({ contactEmail: "nobody-at-all@example.com" }));
    expect(res.status).toBe(400);
    expect(res.body.error.details.contactEmail).toBe("unknown");
  });

  it("creates an organization and trims ranges", async () => {
    const res = await request(server).post("/admin/organizations").set(as(admin)).send(body({ ipRanges: [" 203.0.113.48/28 ", "2001:db8:48::/48"] }));
    expect(res.status).toBe(201);
    const o = res.body.organization;
    orgId = o.id;
    expect(orgId).toMatch(/^ORG-\d+$/);
    expect(o.contact.email).toBe(contact.email);
    expect(o.ipRanges).toEqual(["203.0.113.48/28", "2001:db8:48::/48"]);
    expect(o.pools).toEqual({ questions: 500, pdfs: 100 });
    orgUuid = (await db.from("organizations").select("id").eq("public_id", orgId).single()).data!.id;
  });

  it("patches, validating ranges again", async () => {
    const bad = await request(server).patch(`/admin/organizations/${orgId}`).set(as(admin)).send({ ipRanges: ["203.0.113.55/28"] });
    expect(bad.status).toBe(400);
    const ok = await request(server).patch(`/admin/organizations/${orgId}`).set(as(admin)).send({ status: "suspended", notes: "paused" });
    expect(ok.status).toBe(200);
    expect(ok.body.organization.status).toBe("suspended");
    expect(ok.body.organization.notes).toBe("paused");
    await request(server).patch(`/admin/organizations/${orgId}`).set(as(admin)).send({ status: "active" });
  });

  it("lists usage from seeded rows", async () => {
    await db.from("assistant_questions").insert([
      { user_id: contact.id, org_id: orgUuid, question: "q1" },
      { user_id: contact.id, org_id: orgUuid, question: "q2" },
      { user_id: stranger.id, org_id: orgUuid, question: "q3" },
    ]);
    const ins = await db.from("pdf_downloads").insert([
      { user_id: stranger.id, org_id: orgUuid, kind: "law", slug: "t-1" },
      { user_id: owner.id, org_id: orgUuid, kind: "law", slug: "t-1" },
    ]);
    expect(ins.error).toBeNull();
    const res = await request(server).get("/admin/organizations").set(as(admin));
    expect(res.status).toBe(200);
    const o = res.body.organizations.find((x: { id: string }) => x.id === orgId);
    expect(o.usage).toEqual({ questions: 3, pdfs: 2, users: 3 });
  });

  it("adds and lists invoices newest first", async () => {
    const a = await request(server).post(`/admin/organizations/${orgId}/invoices`).set(as(admin)).send({ period: "2030-01", amount: 5000, method: "bank", reference: "TT-1" });
    expect(a.status).toBe(201);
    await request(server).post(`/admin/organizations/${orgId}/invoices`).set(as(admin)).send({ period: "2030-02", amount: 6000, method: "bank", reference: "TT-2" });
    const bad = await request(server).post(`/admin/organizations/${orgId}/invoices`).set(as(admin)).send({ period: "2030-13", amount: 1, method: "bank" });
    expect(bad.status).toBe(400);
    const res = await request(server).get(`/admin/organizations/${orgId}/invoices`).set(as(admin));
    expect(res.body.invoices.map((i: { period: string }) => i.period)).toEqual(["2030-02", "2030-01"]);
  });

  it("serves /me/institution to the contact only", async () => {
    const none = await request(server).get("/me/institution").set(as(stranger.token));
    expect(none.status).toBe(404);
    expect(none.body.error.message).toBe("An institution for this account wasn't found.");
    const res = await request(server).get("/me/institution").set(as(contact.token));
    expect(res.status).toBe(200);
    expect(res.body.name.en).toBe("Test University");
    expect(res.body.usage.users).toBe(3);
    expect(res.body.invoices).toHaveLength(2);
    expect(res.body.pools).toEqual({ questions: 500, pdfs: 100 });
  });
});

describe("team guard", () => {
  it("refuses a team checkout from an active member of another team, but lets an owner renew", async () => {
    const sub = await db.from("subscriptions").insert({ user_id: owner.id, plan_id: "team", cycle: "monthly", amount: 747, status: "active", seats: 3 }).select("*").single();
    const group = await db.from("team_groups").insert({ owner_id: owner.id, seats: 3, subscription_id: sub.data!.id }).select("*").single();
    await db.from("team_group_members").insert({ group_id: group.data!.id, invited_email: stranger.email, user_id: stranger.id, status: "active", joined_at: new Date().toISOString(), token: `og-${Date.now()}` });
    const trx = (s: string) => `${s}${Date.now().toString(36).toUpperCase().slice(-9)}`.padEnd(10, "X").slice(0, 10);
    const member = await request(server).post("/billing/checkout").set(as(stranger.token)).send({ plan: "team", seats: 3, cycle: "monthly", method: "bkash", trxId: trx("M") });
    expect(member.status).toBe(400);
    expect(member.body.error.details.plan).toBe("in_team");
    const renew = await request(server).post("/billing/checkout").set(as(owner.token)).send({ plan: "team", seats: 3, cycle: "monthly", method: "bkash", trxId: trx("O") });
    expect(renew.status).toBe(201);
  });
});
