import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { app, reader, testEmail, holdTeamPlanActive } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// The team plan's live state is an operational setting: switch it on for this run and restore the saved value afterwards.
let restoreTeamPlan: (() => Promise<void>) | undefined;
let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
let verifyPayment: typeof import("../src/modules/billing/service.js").verifyPayment;
let entitlementsOf: typeof import("../src/lib/entitlements.js").entitlementsOf;
type Reader = Awaited<ReturnType<typeof reader>>;
let owner: Reader;
let a: Reader;
let b: Reader;
let other: Reader;
let otherOwner: Reader;
let lapsedOwner: Reader;
let n = 0;
const trx = () => `M${(Date.now() + n++).toString(36).toUpperCase().slice(-9)}`.padEnd(10, "X").slice(0, 10);
const as = (r: Reader) => ({ Authorization: `Bearer ${r.token}` });
const owners = () => [owner, otherOwner, lapsedOwner];

async function teamPayment(who: Reader, seats: number) {
  const { data, error } = await db.from("payments").insert({ user_id: who.id, plan_id: "team", cycle: "monthly", amount: seats * 249, method: "bkash", trx_id: trx(), seats }).select("*").single();
  if (error) throw error;
  return data;
}
const invite = (who: Reader, email: string) => request(server).post("/billing/team/invites").set(as(who)).send({ email });
const checkout = (who: Reader, seats: number) => request(server).post("/billing/checkout").set(as(who)).send({ plan: "team", cycle: "monthly", method: "bkash", trxId: trx(), seats });
const groupIdOf = async (who: Reader) => (await db.from("team_groups").select("id").eq("owner_id", who.id).single()).data!.id;
const plantInvite = async (group: string, email: string) => (await db.from("team_group_members").insert({ group_id: group, invited_email: email, token: crypto.randomUUID(), status: "invited" }).select("token").single()).data!.token;
const tokenOf = async (email: string) => (await db.from("team_group_members").select("token").eq("invited_email", email.toLowerCase()).single()).data!.token;

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ verifyPayment } = await import("../src/modules/billing/service.js"));
  ({ entitlementsOf } = await import("../src/lib/entitlements.js"));
  restoreTeamPlan = await holdTeamPlanActive();
  owner = await reader(server, "tm-owner");
  a = await reader(server, "tm-a");
  b = await reader(server, "tm-b");
  other = await reader(server, "tm-other");
  otherOwner = await reader(server, "tm-oo");
  lapsedOwner = await reader(server, "tm-lo");
  await verifyPayment(await teamPayment(owner, 3), null);
  await verifyPayment(await teamPayment(otherOwner, 2), null);
}, 90_000);

afterAll(async () => {
  try {
    for (const o of owners()) {
      if (!o) continue;
      const ids = ((await db.from("team_groups").select("id").eq("owner_id", o.id)).data ?? []).map((g) => g.id);
      if (ids.length) await db.from("team_group_members").delete().in("group_id", ids);
      await db.from("team_groups").delete().eq("owner_id", o.id);
      await db.from("payments").delete().eq("user_id", o.id);
      await db.from("subscriptions").delete().eq("user_id", o.id);
    }
  } finally {
    await restoreTeamPlan?.();
    for (const p of [owner, a, b, other, otherOwner, lapsedOwner]) await p?.cleanup();
  }
});

describe("team members", () => {
  it("owner invites an address: 201, row invited", async () => {
    const res = await invite(owner, a.email.toUpperCase());
    expect(res.status).toBe(201);
    expect(res.body.member).toMatchObject({ email: a.email, status: "invited" });
    const row = await db.from("team_group_members").select("*").eq("id", res.body.member.id).single();
    expect(row.data).toMatchObject({ status: "invited", user_id: null, invited_email: a.email });
  });

  it("refuses duplicates, the owner's own email and a non-owner", async () => {
    expect((await invite(owner, a.email)).status).toBe(409);
    expect((await invite(owner, owner.email)).status).toBe(409);
    expect((await invite(a, b.email)).status).toBe(403);
    expect((await request(server).post("/billing/team/invites").set(as(owner)).send({ email: "nope" })).status).toBe(400);
  });

  it("a full group answers 409 seats full (3 seats = owner + 2)", async () => {
    expect((await invite(owner, b.email)).status).toBe(201);
    const res = await invite(owner, testEmail("tm-third"));
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ seats: "full" });
  });

  it("accept with a mismatched email: 409; unknown token: 404", async () => {
    const res = await request(server).post("/billing/team/accept").set(as(other)).send({ token: await tokenOf(a.email) });
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ email: "mismatch" });
    expect((await request(server).post("/billing/team/accept").set(as(a)).send({ token: crypto.randomUUID() })).status).toBe(404);
  });

  it("accept with the matching email: active, entitlements flip to team", async () => {
    const res = await request(server).post("/billing/team/accept").set(as(a)).send({ token: await tokenOf(a.email) });
    expect(res.status).toBe(200);
    expect(await entitlementsOf(a.id)).toMatchObject({ planId: "team", kind: "team" });
  });

  it("GET shows the list to the owner and to a member, with roles", async () => {
    const o = await request(server).get("/billing/team").set(as(owner));
    expect(o.status).toBe(200);
    expect(o.body.team).toMatchObject({ role: "owner", seats: 3 });
    expect(o.body.team.members).toHaveLength(2);
    expect(o.body.team.members.find((m: { email: string }) => m.email === a.email)).toMatchObject({ status: "active", name: expect.any(String) });
    const m = await request(server).get("/billing/team").set(as(a));
    expect(m.body.team.role).toBe("member");
    expect(m.body.team.members).toHaveLength(2);
    expect(JSON.stringify(m.body)).not.toMatch(/token/);
    expect((await request(server).get("/billing/team").set(as(other))).body).toEqual({ team: null });
  });

  it("accept while active in another group: 409", async () => {
    const inv = await invite(otherOwner, a.email);
    expect(inv.status).toBe(409);
    // an invite for a (still invited) user is fine, but accepting while active elsewhere is not
    const row = await db.from("team_group_members").insert({ group_id: (await db.from("team_groups").select("id").eq("owner_id", otherOwner.id).single()).data!.id, invited_email: a.email, token: crypto.randomUUID(), status: "invited" }).select("token").single();
    const res = await request(server).post("/billing/team/accept").set(as(a)).send({ token: row.data!.token });
    expect(res.status).toBe(409);
  });

  it("accept after the subscription lapsed: 410", async () => {
    const group = (await db.from("team_groups").select("subscription_id").eq("owner_id", owner.id).single()).data!;
    const tok = await tokenOf(b.email);
    await db.from("subscriptions").update({ status: "expired" }).eq("id", group.subscription_id);
    try {
      expect((await request(server).post("/billing/team/accept").set(as(b)).send({ token: tok })).status).toBe(410);
      expect((await request(server).get("/billing/team").set(as(owner))).body).toEqual({ team: null });
    } finally {
      await db.from("subscriptions").update({ status: "active" }).eq("id", group.subscription_id);
    }
  });

  it("only the owner removes a member; entitlements fall back", async () => {
    const list = await request(server).get("/billing/team").set(as(owner));
    const mine = list.body.team.members.find((m: { email: string }) => m.email === a.email);
    expect((await request(server).delete(`/billing/team/members/${mine.id}`).set(as(a))).status).toBe(403);
    expect((await request(server).delete(`/billing/team/members/${mine.id}`).set(as(otherOwner))).status).toBe(404);
    expect((await request(server).delete(`/billing/team/members/${mine.id}`).set(as(owner))).status).toBe(204);
    expect(await entitlementsOf(a.id)).toMatchObject({ planId: "free" });
    expect((await request(server).delete(`/billing/team/members/${mine.id}`).set(as(owner))).status).toBe(404);
  });

  it("refuses to invite someone who owns a live team", async () => {
    const res = await invite(owner, otherOwner.email);
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ email: "owns_team" });
  });

  it("an owner of a live team can't accept an invite elsewhere", async () => {
    const tok = await plantInvite(await groupIdOf(owner), otherOwner.email);
    const res = await request(server).post("/billing/team/accept").set(as(otherOwner)).send({ token: tok });
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual({ team: "owner" });
  });

  it("a renewal can't buy fewer seats than the owner plus everyone in or invited", async () => {
    // owner's group now holds b (invited) and the planted invite: 2 people + the owner
    const low = await checkout(owner, 2);
    expect(low.status).toBe(400);
    expect(low.body.error.details).toEqual({ seats: "below_members" });
    const ok = await checkout(owner, 3);
    expect(ok.status).toBe(201);
    await db.from("payments").delete().eq("id", (await db.from("payments").select("id").eq("user_id", owner.id).eq("status", "awaiting").single()).data!.id);
  });

  it("a lapsed owner can join another team, and GET shows that team; a full team refuses the next accept", async () => {
    await verifyPayment(await teamPayment(lapsedOwner, 2), null);
    const sub = (await db.from("team_groups").select("subscription_id").eq("owner_id", lapsedOwner.id).single()).data!.subscription_id;
    await db.from("subscriptions").update({ status: "expired" }).eq("id", sub);
    const group = await groupIdOf(otherOwner);
    await db.from("team_group_members").delete().eq("group_id", group);
    const mine = await plantInvite(group, lapsedOwner.email);
    const theirs = await plantInvite(group, other.email);
    expect((await request(server).post("/billing/team/accept").set(as(lapsedOwner)).send({ token: mine })).status).toBe(200);
    const team = await request(server).get("/billing/team").set(as(lapsedOwner));
    expect(team.body.team).toMatchObject({ role: "member", seats: 2 });
    // 2 seats = the owner + 1, and that one is taken
    const full = await request(server).post("/billing/team/accept").set(as(other)).send({ token: theirs });
    expect(full.status).toBe(409);
    expect(full.body.error.details).toEqual({ seats: "full" });
  });
});
