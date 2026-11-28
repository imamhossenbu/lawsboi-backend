import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { app, reader, holdTeamPlanActive } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// The team plan's live state is an operational setting: switch it on for this run and restore the saved value afterwards.
let restoreTeamPlan: (() => Promise<void>) | undefined;
let server: Express;
let db: typeof import("../src/lib/supabase.js").db;
let verifyPayment: typeof import("../src/modules/billing/service.js").verifyPayment;
let entitlementsOf: typeof import("../src/lib/entitlements.js").entitlementsOf;
let owner: Awaited<ReturnType<typeof reader>>;
let member: Awaited<ReturnType<typeof reader>>;
let proMember: Awaited<ReturnType<typeof reader>>;
let n = 0;
const trx = () => `G${(Date.now() + n++).toString(36).toUpperCase().slice(-9)}`.padEnd(10, "X").slice(0, 10);

async function teamPayment(seats: number) {
  const { data, error } = await db
    .from("payments")
    .insert({ user_id: owner.id, plan_id: "team", cycle: "monthly", amount: seats * 249, method: "bkash", trx_id: trx(), seats })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
const groups = async () => (await db.from("team_groups").select("*").eq("owner_id", owner.id)).data ?? [];

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ verifyPayment } = await import("../src/modules/billing/service.js"));
  ({ entitlementsOf } = await import("../src/lib/entitlements.js"));
  owner = await reader(server, "tg-owner");
  member = await reader(server, "tg-member");
  proMember = await reader(server, "tg-promember", "pro");
  restoreTeamPlan = await holdTeamPlanActive();
}, 60_000);

afterAll(async () => {
  try {
    const ids = (await groups()).map((g) => g.id);
    if (ids.length) await db.from("team_group_members").delete().in("group_id", ids);
    await db.from("team_groups").delete().eq("owner_id", owner?.id ?? "");
    await db.from("payments").delete().eq("user_id", owner?.id ?? "");
    await db.from("subscriptions").delete().eq("user_id", owner?.id ?? "");
  } finally {
    await restoreTeamPlan?.();
    for (const p of [owner, member, proMember]) await p?.cleanup();
  }
});

describe("team group", () => {
  it("refuses a team payment without seats before writing anything", async () => {
    const { data } = await db.from("payments").insert({ user_id: member.id, plan_id: "team", cycle: "monthly", amount: 249, method: "bkash", trx_id: trx() }).select("*").single();
    await expect(verifyPayment(data!, null)).rejects.toThrow(/seat/);
    expect((await db.from("subscriptions").select("id").eq("user_id", member.id)).data).toHaveLength(0);
    expect((await db.from("team_groups").select("id").eq("owner_id", member.id)).data).toHaveLength(0);
    await db.from("payments").delete().eq("user_id", member.id);
  });

  it("verifying a team payment creates the group and stamps seats on the subscription", async () => {
    const paid = await verifyPayment(await teamPayment(3), null);
    const [group] = await groups();
    expect(group).toMatchObject({ owner_id: owner.id, seats: 3, subscription_id: paid.subscription_id });
    const sub = await db.from("subscriptions").select("seats").eq("id", paid.subscription_id!).single();
    expect(sub.data?.seats).toBe(3);
  });

  it("a renewal with new seats updates the same group", async () => {
    const before = (await groups())[0]!;
    await verifyPayment(await teamPayment(2), null);
    const after = await groups();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: before.id, seats: 2 });
  });

  it("an active member resolves to the team plan's limits", async () => {
    const group = (await groups())[0]!;
    await db.from("team_group_members").insert({ group_id: group.id, user_id: member.id, invited_email: member.email, token: `tok-${trx()}`, status: "active" });
    expect(await entitlementsOf(member.id)).toMatchObject({ planId: "team", kind: "team", dailyQuestions: 50, dailyPdfs: 5, paid: true });
  });

  it("falls back to the free plan once the group's subscription is no longer active", async () => {
    const group = (await groups())[0]!;
    await db.from("subscriptions").update({ status: "expired" }).eq("id", group.subscription_id);
    expect(await entitlementsOf(member.id)).toMatchObject({ planId: "free", paid: false });
  });

  it("a member with their own paid plan keeps it", async () => {
    const group = (await groups())[0]!;
    await db.from("subscriptions").update({ status: "active" }).eq("id", group.subscription_id);
    await db.from("team_group_members").insert({ group_id: group.id, user_id: proMember.id, invited_email: proMember.email, token: `tok-${trx()}`, status: "active" });
    expect(await entitlementsOf(proMember.id)).toMatchObject({ planId: "pro", kind: "personal", paid: true });
  });
});
