import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { adminToken, app } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });
vi.mock("../src/lib/mail/send.js", () => ({ sendMail: vi.fn(async () => "sent") }));

let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
let admin: string;
let orgId = "";
const as = (t: string) => ({ Authorization: `Bearer ${t}` });
const thisMonth = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 7);
// A year's licence ending eleven months from now covers this month
const end = new Date(`${thisMonth}-01T00:00:00Z`);
end.setUTCMonth(end.getUTCMonth() + 11);

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  admin = await adminToken(server);
}, 90_000);

afterAll(async () => {
  if (!orgId) return;
  const org = (await db.from("organizations").select("id").eq("public_id", orgId).single()).data;
  if (org) {
    await db.from("org_invoices").delete().eq("org_id", org.id);
    await db.from("organizations").delete().eq("id", org.id);
  }
  await db.from("audit_logs").delete().eq("target_type", "organization").eq("target_id", orgId);
});

describe("university pricing", () => {
  it("defaults to 2,999 a year and keeps the price on unrelated edits", async () => {
    const created = await request(server)
      .post("/admin/organizations")
      .set(as(admin))
      .send({ name: "Pricing Test University", ipRanges: [], monthlyQuestions: 10, monthlyPdfs: 10, activeUntil: end.toISOString(), status: "active", notes: "" });
    expect(created.status).toBe(201);
    orgId = created.body.organization.id;
    expect(created.body.organization.billingCycle).toBe("yearly");
    expect(created.body.organization.price).toBe(2999);

    const priced = await request(server).patch(`/admin/organizations/${orgId}`).set(as(admin)).send({ price: 50000 });
    expect(priced.body.organization.price).toBe(50000);
    expect(priced.body.organization.billing).toMatchObject({ paid: 0, due: 50000 });
    const edited = await request(server).patch(`/admin/organizations/${orgId}`).set(as(admin)).send({ notes: "x" });
    expect(edited.body.organization.price).toBe(50000);
  });

  it("counts invoices towards the term and towards revenue", async () => {
    const before = await request(server).get("/admin/billing/payments/figures").set(as(admin));
    const inv = await request(server).post(`/admin/organizations/${orgId}/invoices`).set(as(admin)).send({ period: thisMonth, amount: 20000, method: "Bank transfer" });
    expect(inv.status).toBe(201);
    const list = await request(server).get("/admin/organizations").set(as(admin));
    const org = list.body.organizations.find((o: { id: string }) => o.id === orgId);
    expect(org.billing).toMatchObject({ paid: 20000, due: 30000 });

    const after = await request(server).get("/admin/billing/payments/figures").set(as(admin));
    expect(after.body.organizations.amount - before.body.organizations.amount).toBe(20000);
    expect((after.body.chart.byPlan.university ?? []).at(-1) - ((before.body.chart.byPlan.university ?? []).at(-1) ?? 0)).toBe(20000);
  });
});
