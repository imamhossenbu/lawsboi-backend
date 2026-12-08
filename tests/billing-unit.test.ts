import { describe, expect, it } from "vitest";
import { cyclesOf, isFree, priceOf, isTrxId, normalizeTrxId, planBody, planOf, planPatchOf, planRowOf, recurringRevenue, renewalAfter, type PlanRow } from "../src/modules/billing/shared.js";
import { toCsv } from "../src/modules/admin/billing/csv.js";
import { areaOf } from "../src/modules/admin/audit/areas.js";

describe("transaction ids", () => {
  it("knows each wallet's shape", () => {
    expect(isTrxId("bkash", "8N4K2Q7X1M")).toBe(true);
    expect(isTrxId("bkash", "8n4k2q7x1m")).toBe(true);
    expect(isTrxId("bkash", "8N4K2Q7X")).toBe(false);
    expect(isTrxId("nagad", "8N4K2Q7X")).toBe(true);
    expect(isTrxId("nagad", "8N4K2Q7X1M")).toBe(false);
    expect(isTrxId("nagad", "8N4K-Q7X")).toBe(false);
    expect(normalizeTrxId(" 8n4k2q7x ")).toBe("8N4K2Q7X");
  });
});

describe("renewals", () => {
  it("steps a calendar month, clamping the day", () => {
    expect(renewalAfter(new Date("2026-01-31T10:00:00Z"), "monthly").toISOString()).toBe("2026-02-28T10:00:00.000Z");
    expect(renewalAfter(new Date("2026-03-15T00:00:00Z"), "monthly").toISOString()).toBe("2026-04-15T00:00:00.000Z");
    expect(renewalAfter(new Date("2026-12-10T00:00:00Z"), "monthly").toISOString()).toBe("2027-01-10T00:00:00.000Z");
  });
  it("steps several months at once, clamping the day once", () => {
    expect(renewalAfter(new Date("2026-01-31T10:00:00Z"), "monthly", 3).toISOString()).toBe("2026-04-30T10:00:00.000Z");
    expect(renewalAfter(new Date("2026-08-31T00:00:00Z"), "monthly", 6).toISOString()).toBe("2027-02-28T00:00:00.000Z");
    expect(renewalAfter(new Date("2026-12-06T00:00:00Z"), "monthly", 12).toISOString()).toBe("2027-12-06T00:00:00.000Z");
    expect(renewalAfter(new Date("2026-12-06T00:00:00Z"), "yearly", 5).toISOString()).toBe("2027-12-06T00:00:00.000Z");
  });
  it("steps a year", () => {
    expect(renewalAfter(new Date("2024-02-29T00:00:00Z"), "yearly").toISOString()).toBe("2025-03-01T00:00:00.000Z");
  });
});

describe("plans", () => {
  it("tells free from paid and which cycles are sold", () => {
    expect(isFree({ price_monthly: 0, price_yearly: 0 })).toBe(true);
    expect(isFree({ price_monthly: 0, price_yearly: null })).toBe(true);
    expect(cyclesOf({ price_monthly: 0, price_yearly: 0 })).toEqual([]);
    expect(cyclesOf({ price_monthly: 100, price_yearly: null })).toEqual(["monthly", "yearly"]);
    expect(cyclesOf({ price_monthly: 100, price_yearly: 960 })).toEqual(["monthly", "yearly"]);
  });
  it("prices a year at twelve months less 20% unless the plan has its own yearly price", () => {
    expect(priceOf({ price_monthly: 299, price_yearly: null }, "yearly")).toBe(2870);
    expect(priceOf({ price_monthly: 100, price_yearly: 960 }, "yearly")).toBe(960);
    expect(priceOf({ price_monthly: 299, price_yearly: null }, "monthly")).toBe(299);
  });
  it("adds up recurring revenue", () => {
    const mrr = recurringRevenue([
      { price_monthly: 100, price_yearly: 960, subscribers: 10, yearlySubscribers: 4 },
      { price_monthly: 300, price_yearly: 2880, subscribers: 2, yearlySubscribers: 0 },
    ]);
    expect(mrr).toBe(6 * 100 + (4 * 960) / 12 + 2 * 300);
  });
});

describe("plan limits", () => {
  const row = (over: Partial<PlanRow> = {}) =>
    ({ id: "pro", name: "Pro", name_bn: "প্রো", description: "d", description_bn: "ড", price_monthly: 100, price_yearly: null, features: [], icon: "layers", active: true, is_default: false, popular: false, created_at: "2026-01-01", daily_questions: null, daily_pdfs: 0, monthly_case_allowance: null, kind: "personal", ...over }) as PlanRow;
  const body = { name: { en: "Pro", bn: "প্রো" }, description: { en: "d", bn: "ড" }, price: { monthly: 100, yearly: null }, features: [], limits: { dailyQuestions: 5, dailyPdfs: 2, monthlyCaseAllowance: 3 } };

  it("maps the limit columns and kind into planOf", () => {
    const plan = planOf(row({ daily_questions: 5, daily_pdfs: 2, monthly_case_allowance: 3, kind: "team" }));
    expect(plan.limits).toEqual({ dailyQuestions: 5, dailyPdfs: 2, monthlyCaseAllowance: 3 });
    expect(plan.kind).toBe("team");
  });
  it("keeps null for unlimited daily questions and all case allowance", () => {
    const plan = planOf(row({ daily_questions: null, monthly_case_allowance: null }));
    expect(plan.limits).toEqual({ dailyQuestions: null, dailyPdfs: 0, monthlyCaseAllowance: null });
  });
  it("accepts limits in the admin body, null meaning unlimited", () => {
    expect(planBody.parse({ ...body, limits: { dailyQuestions: null, dailyPdfs: 0, monthlyCaseAllowance: null } }).limits).toEqual({ dailyQuestions: null, dailyPdfs: 0, monthlyCaseAllowance: null });
    expect(planRowOf(planBody.parse({ ...body, limits: undefined }))).toMatchObject({ daily_questions: null, daily_pdfs: 0, monthly_case_allowance: null, icon: "layers" });
  });
  it("leaves limits and icon out of a partial edit that does not name them", () => {
    const partial = planBody.partial().parse({ name: { en: "Pro", bn: "প্রো" } });
    expect(partial).not.toHaveProperty("limits");
    expect(partial).not.toHaveProperty("icon");
    expect(planPatchOf(partial)).not.toHaveProperty("daily_questions");
    expect(planPatchOf(partial)).not.toHaveProperty("daily_pdfs");
    expect(planPatchOf(partial)).not.toHaveProperty("monthly_case_allowance");
    expect(planPatchOf(partial)).not.toHaveProperty("icon");
  });
  it("rejects negative or fractional limits and null daily PDFs", () => {
    expect(planBody.safeParse({ ...body, limits: { ...body.limits, dailyQuestions: -1 } }).success).toBe(false);
    expect(planBody.safeParse({ ...body, limits: { ...body.limits, dailyPdfs: 1.5 } }).success).toBe(false);
    expect(planBody.safeParse({ ...body, limits: { ...body.limits, monthlyCaseAllowance: -2 } }).success).toBe(false);
    expect(planBody.safeParse({ ...body, limits: { ...body.limits, dailyPdfs: null } }).success).toBe(false);
  });
  it("maps limits to columns on insert and on patch", () => {
    const parsed = planBody.parse({ ...body, limits: { dailyQuestions: null, dailyPdfs: 4, monthlyCaseAllowance: 7 } });
    expect(planRowOf(parsed)).toMatchObject({ daily_questions: null, daily_pdfs: 4, monthly_case_allowance: 7 });
    expect(planPatchOf({ limits: { dailyQuestions: 9, dailyPdfs: 0, monthlyCaseAllowance: null } })).toMatchObject({ daily_questions: 9, daily_pdfs: 0, monthly_case_allowance: null });
    expect(planPatchOf({ icon: "gift" })).not.toHaveProperty("daily_questions");
  });
});

describe("csv", () => {
  it("quotes cells, escapes quotes and starts with a BOM", () => {
    const csv = toCsv(["A", "B"], [["x", 'say "hi"'], [null, 3]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x","say ""hi"""');
    expect(csv.endsWith('"","3"')).toBe(true);
  });
});

describe("audit areas", () => {
  it("maps actions to the part of the panel", () => {
    expect(areaOf("payment.refund")).toBe("payments");
    expect(areaOf("team.invite")).toBe("settings");
    expect(areaOf("mystery.thing")).toBe("mystery");
  });
});

describe("invoice lines", () => {
  it("names several months of a personal plan, and seats with months on a team plan", async () => {
    const { seatLine } = await import("../src/modules/billing/invoice.js");
    expect(seatLine({ seats: null, amount: 299, months: 1 }, { en: "Pro", bn: "প্রো" })).toBeNull();
    expect(seatLine({ seats: null, amount: 1794, months: 6 }, { en: "Pro", bn: "প্রো" })?.en).toBe("Lawsboi Pro plan — 6 months × ৳299");
    expect(seatLine({ seats: 3, amount: 2241, months: 3 }, { en: "Team", bn: "টিম" })?.en).toBe("Team plan — 3 members — 3 months × ৳249");
    expect(seatLine({ seats: 3, amount: 747 })?.en).toBe("Team plan — 3 members × ৳249");
  });
});
