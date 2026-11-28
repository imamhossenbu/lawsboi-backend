import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { app, reader } from "./billing.helpers.js";
import type { PaymentRow } from "../src/modules/billing/shared.js";

vi.setConfig({ testTimeout: 90_000 });

let server: Express;
let r: Awaited<ReturnType<typeof reader>>;
let mod: typeof import("../src/modules/billing/invoice.js");

const payment = (over: Partial<PaymentRow>): PaymentRow =>
  ({
    id: "00000000-0000-0000-0000-000000000000", public_id: "PAY-999999", user_id: r.id, plan_id: "team", cycle: "monthly", amount: 747, method: "bkash",
    trx_id: "TESTSEATS1", status: "verified", seats: 3, subscription_id: null, reviewed_at: "2041-01-01T00:00:00Z", submitted_at: "2041-01-01T00:00:00Z",
    ...over,
  }) as PaymentRow;

beforeAll(async () => {
  server = await app();
  mod = await import("../src/modules/billing/invoice.js");
  r = await reader(server, "inv-seats");
}, 90_000);

afterAll(async () => {
  try {
    /* nothing inserted besides the reader */
  } finally {
    await r?.cleanup();
  }
}, 90_000);

describe("invoice seat line", () => {
  it("names the members and the per-seat price on a team payment", async () => {
    expect((await mod.invoiceDataFor(payment({}), "en")).line?.en).toBe("Team plan — 3 members × ৳249");
    expect((await mod.invoiceDataFor(payment({}), "bn")).line?.bn).toBe("টিম প্ল্যান — ৩ জন × ৳২৪৯");
  });

  it("leaves a personal payment's line alone", async () => {
    const d = await mod.invoiceDataFor(payment({ plan_id: "pro", seats: null, amount: 299 }), "en");
    expect(d.line).toBeUndefined();
  });

  it("still draws the PDF for both", async () => {
    expect((await mod.invoiceFor(payment({}), "bn")).bytes.length).toBeGreaterThan(500);
    expect((await mod.invoiceFor(payment({ seats: null }), "en")).bytes.length).toBeGreaterThan(500);
  });
});
