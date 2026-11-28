import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { adminToken, app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// Groups are inserted directly, so no checkout and no need to switch the team plan on.
let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
type Reader = Awaited<ReturnType<typeof reader>>;
let admin: string;
let owner: Reader;
let member: Reader;
let trx = "";
const as = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  admin = await adminToken(server);
  owner = await reader(server, "at-owner");
  member = await reader(server, "at-member");
  const sub = await db.from("subscriptions").insert({ user_id: owner.id, plan_id: "team", cycle: "monthly", amount: 747, status: "active", seats: 3 }).select("*").single();
  if (sub.error) throw sub.error;
  trx = `A${Date.now().toString(36).toUpperCase().slice(-9)}`.padEnd(10, "X").slice(0, 10);
  await db.from("payments").insert({ user_id: owner.id, plan_id: "team", cycle: "monthly", amount: 747, method: "bkash", trx_id: trx, seats: 3, status: "verified", subscription_id: sub.data.id });
  const group = await db.from("team_groups").insert({ owner_id: owner.id, seats: 3, subscription_id: sub.data.id }).select("*").single();
  if (group.error) throw group.error;
  const members = await db.from("team_group_members").insert([
    { group_id: group.data.id, invited_email: member.email, user_id: member.id, status: "active", joined_at: new Date().toISOString(), token: `at-${Date.now()}-a` },
    { group_id: group.data.id, invited_email: "pending-at@example.com", status: "invited", token: `at-${Date.now()}-b` },
  ]);
  if (members.error) throw members.error;
}, 90_000);

afterAll(async () => {
  try {
    if (owner) {
      const ids = ((await db.from("team_groups").select("id").eq("owner_id", owner.id)).data ?? []).map((g) => g.id);
      if (ids.length) await db.from("team_group_members").delete().in("group_id", ids);
      await db.from("team_groups").delete().eq("owner_id", owner.id);
      await db.from("payments").delete().eq("user_id", owner.id);
      await db.from("subscriptions").delete().eq("user_id", owner.id);
    }
  } finally {
    for (const p of [owner, member]) await p?.cleanup();
  }
}, 90_000);

describe("admin team surfaces", () => {
  it("shows an owner's team with the member list and no tokens", async () => {
    const res = await request(server).get(`/admin/users/${owner.publicId}`).set(as(admin));
    expect(res.status).toBe(200);
    expect(res.body.user.team.role).toBe("owner");
    expect(res.body.user.team.seats).toBe(3);
    expect(res.body.user.team.members.map((m: { email: string }) => m.email).sort()).toEqual([member.email, "pending-at@example.com"].sort());
    expect(res.body.user.team.members.find((m: { email: string }) => m.email === member.email).name).toBe("Test at-member");
    expect(JSON.stringify(res.body)).not.toMatch(/token/i);
    expect(res.body.user.subscriptions[0].seats).toBe(3);
  });

  it("shows an active member their team as a member", async () => {
    const res = await request(server).get(`/admin/users/${member.publicId}`).set(as(admin));
    expect(res.body.user.team.role).toBe("member");
    expect(res.body.user.team.seats).toBe(3);
  });

  it("carries seats on a team payment", async () => {
    const res = await request(server).get("/admin/billing/payments").query({ q: trx }).set(as(admin));
    expect(res.body.payments[0].seats).toBe(3);
  });
});
