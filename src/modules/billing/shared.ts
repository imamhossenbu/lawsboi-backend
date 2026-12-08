import { z } from "zod";
import { badRequest } from "../../lib/errors.js";
import type { Json, Tables } from "../../types/database.js";

// Plans and the rules of paying for them, shared by the reader's checkout and the team's payments page.

export type PlanRow = Tables<"plans">;
export type SubscriptionRow = Tables<"subscriptions">;
export type PaymentRow = Tables<"payments">;
export type WalletRow = Tables<"wallet_accounts">;
export type Cycle = "monthly" | "yearly";
export type Method = "bkash" | "nagad";
export type Text = { en: string; bn: string };

export const cycles = ["monthly", "yearly"] as const;
export const methods = ["bkash", "nagad"] as const;
export const paymentStatuses = ["verified", "awaiting", "rejected", "refunded"] as const;
export const rejectReasons = ["not_found", "amount", "duplicate"] as const;
export const planIcons = ["gift", "cap", "crown", "layers"] as const;

export const text = z.object({ en: z.string().trim().max(500), bn: z.string().trim().max(500) });

/** Free means nothing to pay on any cycle. */
export const isFree = (plan: Pick<PlanRow, "price_monthly" | "price_yearly">) => plan.price_monthly === 0 && !plan.price_yearly;

/** Off twelve monthly payments when a plan has no yearly price of its own. */
export const YEARLY_DISCOUNT = 0.2;

/** A year's price: the plan's own yearly price, else twelve months less YEARLY_DISCOUNT (whole taka); 0 when free. */
export const yearlyPriceOf = (plan: Pick<PlanRow, "price_monthly" | "price_yearly">) =>
  plan.price_yearly ?? Math.round(plan.price_monthly * 12 * (1 - YEARLY_DISCOUNT));

/** Every cycle a plan is sold on: none for a free plan, else monthly and yearly. */
export const cyclesOf = (plan: Pick<PlanRow, "price_monthly" | "price_yearly">): Cycle[] => (isFree(plan) ? [] : ["monthly", "yearly"]);

export const priceOf = (plan: Pick<PlanRow, "price_monthly" | "price_yearly">, cycle: Cycle) =>
  cycle === "yearly" ? yearlyPriceOf(plan) : plan.price_monthly;

/** A wallet's own transaction id: bKash prints 10 characters, Nagad 8. Case doesn't matter. */
export const TRX_SHAPE: Record<Method, RegExp> = { bkash: /^[A-Z0-9]{10}$/, nagad: /^[A-Z0-9]{8}$/ };
export const normalizeTrxId = (value: string) => value.trim().toUpperCase();
export const isTrxId = (method: Method, value: string) => TRX_SHAPE[method].test(normalizeTrxId(value));

/** How many months one monthly payment can buy at once. */
export const MAX_MONTHS = 24;

/** The renewal `months` months (or one year) after `from`, as a calendar step (31 Jan → 28 Feb, not 2 Mar). */
export function renewalAfter(from: Date, cycle: Cycle, months = 1) {
  const d = new Date(from);
  if (cycle === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + Math.max(1, Math.trunc(months)));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d;
}

/** Monthly recurring revenue in taka: monthly payers at the monthly price, yearly payers at a twelfth of theirs. */
export function recurringRevenue(plans: { price_monthly: number; price_yearly: number | null; subscribers: number; yearlySubscribers: number }[]) {
  return Math.round(plans.reduce((sum, p) => sum + (p.subscribers - p.yearlySubscribers) * p.price_monthly + (p.yearlySubscribers * (p.price_yearly ?? 0)) / 12, 0));
}

/** The plan's feature lines as stored: [{ en, bn }], tolerant of anything older. */
export function featuresOf(value: Json): Text[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((f) => (f && typeof f === "object" && !Array.isArray(f) && typeof f.en === "string" ? [{ en: f.en, bn: typeof f.bn === "string" ? f.bn : f.en }] : []));
}

/** A plan as both sites read it. */
export function planOf(p: PlanRow, counts?: { subscribers: number; yearlySubscribers: number }) {
  return {
    id: p.id,
    name: { en: p.name, bn: p.name_bn },
    description: { en: p.description, bn: p.description_bn },
    // A plan without its own yearly price is sold yearly at twelve months less YEARLY_DISCOUNT
    price: { monthly: p.price_monthly, yearly: isFree(p) ? p.price_yearly : yearlyPriceOf(p) },
    cycles: cyclesOf(p),
    features: featuresOf(p.features),
    // null is unlimited; the questions and case limits are per day and per month of the reader's plan
    limits: { dailyQuestions: p.daily_questions, dailyPdfs: p.daily_pdfs, monthlyCaseAllowance: p.monthly_case_allowance },
    kind: p.kind,
    active: p.active,
    isDefault: p.is_default,
    // The pricing page's "Most popular" mark; one plan at most, chosen on the admin's Plans page
    popular: p.popular,
    icon: p.icon,
    subscribers: counts?.subscribers ?? 0,
    yearlySubscribers: counts?.yearlySubscribers ?? 0,
    created: p.created_at,
  };
}

export type ApiPlan = ReturnType<typeof planOf>;

export const planBody = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/, "Lowercase letters, digits and dashes.").optional(),
  name: text,
  description: text,
  price: z.object({ monthly: z.number().int().min(0), yearly: z.number().int().min(0).nullable() }),
  features: z.array(text).max(20),
  limits: z.object({ dailyQuestions: z.number().int().min(0).nullable(), dailyPdfs: z.number().int().min(0), monthlyCaseAllowance: z.number().int().min(0).nullable() }).optional(),
  icon: z.enum(planIcons).optional(),
  active: z.boolean().default(true),
});

/** A create without limits or icon gets unlimited, no PDFs and the default icon; a partial edit never reaches this. */
export const planRowOf = (b: z.infer<typeof planBody>) => {
  const limits = b.limits ?? { dailyQuestions: null, dailyPdfs: 0, monthlyCaseAllowance: null };
  return {
    name: b.name.en,
    name_bn: b.name.bn || b.name.en,
    description: b.description.en,
    description_bn: b.description.bn || b.description.en,
    price_monthly: b.price.monthly,
    price_yearly: b.price.yearly,
    features: b.features,
    daily_questions: limits.dailyQuestions,
    daily_pdfs: limits.dailyPdfs,
    monthly_case_allowance: limits.monthlyCaseAllowance,
    icon: b.icon ?? "layers",
    active: b.active,
  };
};

/** The columns a partial edit touches; a field left out keeps its stored value. */
export const planPatchOf = (b: Partial<z.infer<typeof planBody>>) => ({
  ...(b.name && { name: b.name.en, name_bn: b.name.bn || b.name.en }),
  ...(b.description && { description: b.description.en, description_bn: b.description.bn || b.description.en }),
  ...(b.price && { price_monthly: b.price.monthly, price_yearly: b.price.yearly }),
  ...(b.features && { features: b.features }),
  ...(b.limits && { daily_questions: b.limits.dailyQuestions, daily_pdfs: b.limits.dailyPdfs, monthly_case_allowance: b.limits.monthlyCaseAllowance }),
  ...(b.icon && { icon: b.icon }),
});

/** camelCase for the apps; the database keeps snake_case enums. */
export const subscriptionStatusOf = (s: SubscriptionRow["status"]) => (s === "past_due" ? "pastDue" : s);
export const rejectReasonOf = (r: PaymentRow["reason"]) => (r === "not_found" ? "notFound" : r);
export const rejectReasonFrom = (r: string): PaymentRow["reason"] => (r === "notFound" ? "not_found" : (r as PaymentRow["reason"]));

export function subscriptionOf(s: SubscriptionRow) {
  return {
    id: s.public_id,
    plan: s.plan_id,
    cycle: s.cycle,
    amount: s.amount,
    status: subscriptionStatusOf(s.status),
    started: s.started_at,
    renews: s.renews_at,
    autoRenew: s.auto_renew,
    canceledAt: s.canceled_at,
    seats: s.seats ?? null,
  };
}

export function paymentOf(p: PaymentRow) {
  return {
    id: p.public_id,
    subscriptionId: p.subscription_id,
    plan: p.plan_id,
    cycle: p.cycle,
    amount: p.amount,
    // How many months a monthly payment bought (1 for a yearly one)
    months: p.months ?? 1,
    // How many seats a team payment bought; null for a personal plan
    seats: p.seats ?? null,
    method: p.method,
    trxId: p.trx_id,
    status: p.status,
    reason: rejectReasonOf(p.reason),
    submitted: p.submitted_at,
    reviewed: p.reviewed_at,
    refunded: p.refunded_at,
  };
}

export function walletOf(w: WalletRow) {
  return { method: w.method, number: w.number, type: w.type, name: w.name, enabled: w.enabled };
}

/** The checkout's own rule: a paid, active plan sold on that cycle. */
export function assertSellable(plan: PlanRow | null, cycle: Cycle) {
  if (!plan || !plan.active || isFree(plan)) throw badRequest("That plan isn't for sale.", { plan: "unavailable" });
  if (!cyclesOf(plan).includes(cycle)) throw badRequest("That plan isn't sold on that cycle.", { cycle: "unavailable" });
  return plan;
}
