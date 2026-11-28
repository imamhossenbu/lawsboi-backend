import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { app, reader, sweep } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

const sent = vi.hoisted(() => [] as { to: string; subject: string }[]);
vi.mock("../src/lib/mail/send.js", () => ({
  sendMail: vi.fn(async (m: { to: string; subject: string }) => {
    sent.push(m);
    return "sent";
  }),
}));

let server: Express;
let me: Awaited<ReturnType<typeof reader>>;
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const mailsTo = (email: string) => sent.filter((m) => m.to === email);

async function subscribe(userId: string, renewsAt: string) {
  const { db } = await import("../src/lib/supabase.js");
  await db.from("subscriptions").delete().eq("user_id", userId);
  const { data, error } = await db.from("subscriptions").insert({ user_id: userId, plan_id: "students", cycle: "monthly", amount: 99, renews_at: renewsAt }).select("*").single();
  if (error) throw new Error(error.message);
  await db.from("profiles").update({ plan_id: "students", cycle: "monthly" }).eq("id", userId);
  return data;
}

beforeAll(async () => {
  server = await app();
  await sweep();
  me = await reader(server, "expiry");
}, 60_000);

afterAll(async () => {
  const { db } = await import("../src/lib/supabase.js");
  if (me) {
    await db.from("payments").delete().eq("user_id", me.id);
    await db.from("subscriptions").delete().eq("user_id", me.id);
    await me.cleanup();
  }
});

describe("subscription expiry", () => {
  it("expires a subscription whose renewal date passed, with no grace", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions } = await import("../src/modules/billing/service.js");
    const sub = await subscribe(me.id, hours(-1));
    const result = await expireSubscriptions();
    expect(result.expired).toBeGreaterThanOrEqual(1);
    const after = await db.from("subscriptions").select("status").eq("id", sub.id).single();
    expect(after.data?.status).toBe("expired");
    // Recurring-revenue history reads canceled_at as "ended"
    expect((await db.from("subscriptions").select("canceled_at").eq("id", sub.id).single()).data?.canceled_at).toBeTruthy();
    const profile = await db.from("profiles").select("plan_id, cycle").eq("id", me.id).single();
    expect(profile.data).toEqual({ plan_id: "free", cycle: null });
    // The plan page still shows it, as expired, until a newer subscription replaces it
    const shown = (await request(server).get("/billing/subscription").set({ Authorization: `Bearer ${me.token}` })).body.subscription;
    expect(shown).toMatchObject({ id: expect.any(String), status: "expired" });
    expect(mailsTo(me.email)).toHaveLength(1);
    // A second run changes nothing and mails nobody
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(1);
  });

  it("keeps the plan while another subscription is still active", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions } = await import("../src/modules/billing/service.js");
    const old = await subscribe(me.id, hours(-1));
    await db.from("subscriptions").insert({ user_id: me.id, plan_id: "pro", cycle: "monthly", amount: 299, renews_at: hours(24 * 20) });
    await db.from("profiles").update({ plan_id: "pro" }).eq("id", me.id);
    await expireSubscriptions();
    expect((await db.from("subscriptions").select("status").eq("id", old.id).single()).data?.status).toBe("expired");
    expect((await db.from("profiles").select("plan_id").eq("id", me.id).single()).data?.plan_id).toBe("pro");
  });

  it("sends the 3-day reminder once, then the 1-day reminder once", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions } = await import("../src/modules/billing/service.js");
    sent.length = 0;
    const sub = await subscribe(me.id, hours(48));
    await expireSubscriptions();
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(1);
    await db.from("subscriptions").update({ renews_at: hours(12) }).eq("id", sub.id);
    await expireSubscriptions();
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(2);
    const row = await db.from("subscriptions").select("status, reminded_at, reminded_1d_at").eq("id", sub.id).single();
    expect(row.data?.status).toBe("active");
    expect(row.data?.reminded_at).toBeTruthy();
    expect(row.data?.reminded_1d_at).toBeTruthy();
  });

  it("starts the reminders over when the subscription is renewed in place", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions, verifyPayment } = await import("../src/modules/billing/service.js");
    sent.length = 0;
    const sub = await subscribe(me.id, hours(12));
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(1);
    const payment = await db
      .from("payments")
      .insert({ user_id: me.id, plan_id: "students", cycle: "monthly", amount: 99, method: "bkash", trx_id: `TY${Date.now().toString(36).toUpperCase()}` })
      .select("*")
      .single();
    const renewed = await verifyPayment(payment.data!, null);
    expect(renewed.subscription_id).toBe(sub.id);
    const row = await db.from("subscriptions").select("reminded_at, reminded_1d_at").eq("id", sub.id).single();
    expect(row.data).toEqual({ reminded_at: null, reminded_1d_at: null });
    // Next cycle: pull the date back in and the reminder comes again
    await db.from("subscriptions").update({ renews_at: hours(12) }).eq("id", sub.id);
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(2);
  });

  it("sends only the 1-day reminder to a subscription that first shows up inside the last day", async () => {
    const { expireSubscriptions } = await import("../src/modules/billing/service.js");
    sent.length = 0;
    await subscribe(me.id, hours(6));
    await expireSubscriptions();
    await expireSubscriptions();
    expect(mailsTo(me.email)).toHaveLength(1);
  });

  it("expires regardless of auto-renew", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions } = await import("../src/modules/billing/service.js");
    const sub = await subscribe(me.id, hours(-1));
    await db.from("subscriptions").update({ auto_renew: true }).eq("id", sub.id);
    await expireSubscriptions();
    expect((await db.from("subscriptions").select("status").eq("id", sub.id).single()).data?.status).toBe("expired");
  });

  it("restores the paid plan with a new subscription when an expired reader pays again", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { expireSubscriptions, verifyPayment } = await import("../src/modules/billing/service.js");
    const old = await subscribe(me.id, hours(-1));
    await expireSubscriptions();
    expect((await db.from("profiles").select("plan_id").eq("id", me.id).single()).data?.plan_id).toBe("free");
    const payment = await db
      .from("payments")
      .insert({ user_id: me.id, plan_id: "students", cycle: "monthly", amount: 99, method: "bkash", trx_id: `TX${Date.now().toString(36).toUpperCase()}` })
      .select("*")
      .single();
    const verified = await verifyPayment(payment.data!, null);
    expect(verified.status).toBe("verified");
    expect((await db.from("profiles").select("plan_id, cycle").eq("id", me.id).single()).data).toEqual({ plan_id: "students", cycle: "monthly" });
    expect(verified.subscription_id).not.toBe(old.id);
    const fresh = await db.from("subscriptions").select("status, renews_at").eq("id", verified.subscription_id!).single();
    expect(fresh.data?.status).toBe("active");
    expect(Date.parse(fresh.data!.renews_at!)).toBeGreaterThan(Date.now());
  });
});
