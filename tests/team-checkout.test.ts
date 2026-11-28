import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { app, reader, sweep, holdTeamPlanActive } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// The team plan's live state is an operational setting: switch it on for this run and restore the saved value afterwards.
let restoreTeamPlan: (() => Promise<void>) | undefined;
let server: Express;
let me: Awaited<ReturnType<typeof reader>>;
let db: typeof import("../src/lib/supabase.js").db;
const auth = () => ({ Authorization: `Bearer ${me.token}` });
let n = 0;
const trx = () => `S${(Date.now() + n++).toString(36).toUpperCase().slice(-9)}`.padEnd(10, "X").slice(0, 10);
const checkout = (body: Record<string, unknown>) => request(server).post("/billing/checkout").set(auth()).send({ cycle: "monthly", method: "bkash", trxId: trx(), ...body });

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  await sweep();
  me = await reader(server, "teamco");
  restoreTeamPlan = await holdTeamPlanActive();
}, 60_000);

afterAll(async () => {
  try {
    await db.from("payments").delete().eq("user_id", me?.id ?? "");
  } finally {
    await restoreTeamPlan?.();
    await me?.cleanup();
  }
});

describe("team checkout", () => {
  afterEach(async () => {
    await db.from("payments").delete().eq("user_id", me.id);
  });
  it("prices seats times the monthly price and stores the seats", async () => {
    const res = await checkout({ plan: "team", seats: 3 });
    expect(res.status).toBe(201);
    expect(res.body.payment).toMatchObject({ plan: "team", amount: 3 * 249, seats: 3 });
    await db.from("payments").delete().eq("user_id", me.id);
  });
  it("needs the seat count for a team plan", async () => {
    const res = await checkout({ plan: "team" });
    expect(res.status).toBe(400);
    expect(res.body.error.details.seats).toBe("required");
  });
  it("refuses seats on a personal plan", async () => {
    const res = await checkout({ plan: "pro", seats: 2 });
    expect(res.status).toBe(400);
    expect(res.body.error.details.seats).toBe("unexpected");
  });
  it("keeps seats between 2 and 5", async () => {
    for (const seats of [1, 6]) {
      const res = await checkout({ plan: "team", seats });
      expect(res.status).toBe(400);
      expect(res.body.error.details.seats).toBeTruthy();
    }
  });
  it("shows no seats on a personal payment's shape", async () => {
    const { paymentOf } = await import("../src/modules/billing/shared.js");
    const row = { public_id: "PAY-000001", seats: null } as never;
    expect(paymentOf(row).seats).toBeNull();
  });
});
