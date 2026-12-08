import { Router } from "express";
import { z } from "zod";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { badRequest, conflict, notFound, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import type { Tables } from "../../../types/database.js";
import { logAudit } from "../../audit/service.js";
import { findPayment, findPlan, findSubscription, listPlans, refundPayment, rejectPayment, setAutoRenew, verifyPayment } from "../../billing/service.js";
import {
  cycles,
  methods,
  MAX_MONTHS,
  paymentOf,
  paymentStatuses,
  planBody,
  planOf,
  planPatchOf,
  planRowOf,
  recurringRevenue,
  rejectReasonFrom,
  subscriptionOf,
  type ApiPlan,
} from "../../billing/shared.js";
import { idCardPathOf, verificationOfPayment, verificationsOfPayments } from "../../billing/verification.js";
import { signedFileUrl } from "../../../lib/storage.js";
import { adminUserOf } from "../users/router.js";
import { notifyPayment } from "./mail.js";
import { notifyPaymentOutcome } from "../../../lib/notify.js";
import { invoiceFor } from "../../billing/invoice.js";
import { QUOTE_ID, QUOTE_SEATS, cancelQuote, createQuote, findQuote, previewQuote, quotePdf, quotesOut, upgradeCredit, type QuoteInput } from "../../billing/quotes.js";
import { approveManually, approveVerification, documentUrl, findVerification, nameMatches, rejectReasons as studentRejectReasons, rejectVerification, verificationOf } from "../../billing/student.js";
import { sendPdf } from "../../../lib/pdf/document.js";
import { csvHeaders, toCsv } from "./csv.js";

// The team's Plans & subscriptions and Payments pages.

export const adminBillingRouter = Router();
adminBillingRouter.use(requireTeam);

type ProfileRow = Tables<"profiles">;

const planLabel = (p: ApiPlan) => ({ type: "plan", id: p.id, label: p.name });
const planIdParam = z.object({ id: z.string().regex(/^[a-z0-9-]{2,40}$/) });

async function usersById(ids: string[]) {
  if (!ids.length) return new Map<string, ProfileRow>();
  const rows = unwrap(await db.from("profiles").select("*").in("id", [...new Set(ids)]));
  return new Map(rows.map((u) => [u.id, u]));
}

/* ----------------------------------------------------------------- plans */

/** Monthly recurring revenue at the end of last month: the subscriptions running then, at what they paid
 * (yearly ones as a twelfth), for the Recurring revenue card's trend. Months are Bangladesh time. */
async function recurringRevenueLastMonth() {
  const now = new Date(Date.now() + 6 * 3_600_000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 6 * 3_600_000).toISOString();
  const { data, error } = await db.from("subscriptions").select("amount,cycle,canceled_at").lt("started_at", monthStart).or(`canceled_at.is.null,canceled_at.gte.${monthStart}`).limit(50_000);
  if (error) throw new Error(`Database: ${error.message}`);
  return Math.round((data ?? []).reduce((sum, s) => sum + (s.cycle === "yearly" ? s.amount / 12 : s.amount), 0));
}

adminBillingRouter.get("/plans", requirePermission("plans.view"), async (_req, res) => {
  const [plans, figures, previousRecurringRevenue] = await Promise.all([listPlans(false), db.rpc("subscription_figures").single(), recurringRevenueLastMonth()]);
  const f = figures.data;
  res.json({
    plans,
    recurringRevenue: recurringRevenue(plans.map((p) => ({ price_monthly: p.price.monthly, price_yearly: p.price.yearly, subscribers: p.subscribers, yearlySubscribers: p.yearlySubscribers }))),
    previousRecurringRevenue,
    stats: {
      paidSubscribers: plans.filter((p) => p.price.monthly > 0 || p.price.yearly).reduce((n, p) => n + p.subscribers, 0),
      previousActive: Number(f?.prev_active ?? 0),
      renewals: { current: Number(f?.renewals ?? 0), previous: Number(f?.prev_renewals ?? 0) },
    },
  });
});

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "plan";

adminBillingRouter.post("/plans", requirePermission("plans.create"), validate("body", planBody), async (req, res) => {
  const b = req.body as z.infer<typeof planBody>;
  const id = b.id ?? slugOf(b.name.en);
  const taken = await db.from("plans").select("id").eq("id", id).maybeSingle();
  if (taken.data) throw conflict("A plan with that id already exists.", { id: "taken" });
  const max = await db.from("plans").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const plan = planOf(unwrap(await db.from("plans").insert({ id, ...planRowOf(b), sort_order: (max.data?.sort_order ?? 0) + 1 }).select("*").single()));
  await logAudit(req, { action: "plan.create", target: planLabel(plan), changes: [{ field: "price", to: plan.price.monthly }, { field: "yearlyPrice", to: plan.price.yearly }] });
  res.status(201).json({ plan });
});

adminBillingRouter.patch("/plans/:id", requirePermission("plans.edit"), validate("params", planIdParam), validate("body", planBody.partial()), async (req, res) => {
  const before = await findPlan(parsed<{ id: string }>(req, "params").id);
  const b = req.body as Partial<z.infer<typeof planBody>>;
  const row = unwrap(await db.from("plans").update(planPatchOf(b)).eq("id", before.id).select("*").single());
  const plan = planOf(row);
  const changes = [
    ...(b.name && (b.name.en !== before.name || b.name.bn !== before.name_bn) ? [{ field: "name", from: { en: before.name, bn: before.name_bn }, to: plan.name }] : []),
    ...(b.price && b.price.monthly !== before.price_monthly ? [{ field: "price", from: before.price_monthly, to: b.price.monthly }] : []),
    ...(b.price && b.price.yearly !== before.price_yearly ? [{ field: "yearlyPrice", from: before.price_yearly, to: b.price.yearly }] : []),
    ...(b.limits && b.limits.dailyQuestions !== before.daily_questions ? [{ field: "dailyQuestions", from: before.daily_questions, to: b.limits.dailyQuestions }] : []),
    ...(b.limits && b.limits.dailyPdfs !== before.daily_pdfs ? [{ field: "dailyPdfs", from: before.daily_pdfs, to: b.limits.dailyPdfs }] : []),
    ...(b.limits && b.limits.monthlyCaseAllowance !== before.monthly_case_allowance ? [{ field: "monthlyCaseAllowance", from: before.monthly_case_allowance, to: b.limits.monthlyCaseAllowance }] : []),
  ];
  await logAudit(req, { action: "plan.edit", target: planLabel(plan), changes });
  res.json({ plan });
});

/** The pricing page's "Most popular" mark: one plan at most; `popular: false` takes it off. */
adminBillingRouter.put("/plans/:id/popular", requirePermission("plans.edit"), validate("params", planIdParam), validate("body", z.object({ popular: z.boolean() })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const before = await findPlan(id);
  const popular = (req.body as { popular: boolean }).popular;
  if (popular && !before.active) throw badRequest("Activate the plan before marking it popular.", { plan: "inactive" });
  if (popular) await db.from("plans").update({ popular: false }).eq("popular", true).neq("id", before.id);
  const plan = planOf(unwrap(await db.from("plans").update({ popular }).eq("id", before.id).select("*").single()));
  if (before.popular !== popular) await logAudit(req, { action: "plan.edit", target: planLabel(plan), changes: [{ field: "popular", from: before.popular, to: popular }] });
  res.json({ plan });
});

/** Activate, deactivate or make default. The default plan can't be deactivated; another must be made default first. */
adminBillingRouter.post("/plans/:id/:action", requirePermission("plans.activate"), validate("params", planIdParam.extend({ action: z.enum(["activate", "deactivate", "default", "duplicate"]) })), async (req, res) => {
  const { id, action } = parsed<{ id: string; action: string }>(req, "params");
  const before = await findPlan(id);
  if (action === "deactivate" && before.is_default) throw badRequest("Make another plan the default first.", { plan: "default" });
  // A hidden plan can't stay the pricing page's "Most popular"
  if (action === "deactivate" && before.popular) await db.from("plans").update({ popular: false }).eq("id", before.id);
  if (action === "duplicate") {
    const copy = unwrap(
      await db
        .from("plans")
        .insert({
          id: `${before.id}-copy-${Date.now().toString(36)}`,
          name: `${before.name} (copy)`,
          name_bn: `${before.name_bn} (কপি)`,
          description: before.description,
          description_bn: before.description_bn,
          price_monthly: before.price_monthly,
          price_yearly: before.price_yearly,
          features: before.features,
          icon: before.icon,
          active: false,
          sort_order: before.sort_order + 1,
        })
        .select("*")
        .single(),
    );
    const plan = planOf(copy);
    await logAudit(req, { action: "plan.duplicate", target: planLabel(plan), changes: [{ field: "name", from: before.name, to: copy.name }] });
    res.status(201).json({ plan });
    return;
  }
  if (action === "default") {
    if (!before.active) throw badRequest("Activate the plan before making it the default.", { plan: "inactive" });
    await db.from("plans").update({ is_default: false }).eq("is_default", true);
  }
  const patch = action === "default" ? { is_default: true } : { active: action === "activate" };
  const plan = planOf(unwrap(await db.from("plans").update(patch).eq("id", before.id).select("*").single()));
  await logAudit(req, {
    action: action === "default" ? "plan.default" : action === "activate" ? "plan.activate" : "plan.deactivate",
    target: planLabel(plan),
    changes: action === "default" ? [{ field: "default", to: true }] : [{ field: "active", from: before.active, to: plan.active }],
  });
  res.json({ plan });
});

/** Only a plan nobody is on, and that isn't the default, can be deleted. */
adminBillingRouter.delete("/plans/:id", requirePermission("plans.delete"), validate("params", planIdParam), async (req, res) => {
  const before = await findPlan(parsed<{ id: string }>(req, "params").id);
  const onIt = await db.from("profiles").select("id", { count: "exact", head: true }).eq("plan_id", before.id);
  if (before.is_default || (onIt.count ?? 0) > 0) throw badRequest("Plans with subscribers, and the default plan, can't be deleted.", { plan: "inUse" });
  await db.from("plans").delete().eq("id", before.id);
  await logAudit(req, { action: "plan.delete", target: planLabel(planOf(before)) });
  res.status(204).end();
});

/* ---------------------------------------------------------- subscriptions */

const subsQuery = z.object({
  q: z.string().trim().max(120).optional(),
  plan: z.string().optional(),
  status: z.enum(["active", "pastDue", "canceled", "expired"]).optional(),
  cycle: z.enum(cycles).optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

adminBillingRouter.get("/subscriptions", requirePermission("plans.view"), validate("query", subsQuery), async (req, res) => {
  const q = parsed<z.infer<typeof subsQuery>>(req, "query");
  let query = db.from("subscriptions").select("*", { count: "exact" }).order("started_at", { ascending: false });
  if (q.plan) query = query.eq("plan_id", q.plan);
  if (q.status) query = query.eq("status", q.status === "pastDue" ? "past_due" : q.status);
  if (q.cycle) query = query.eq("cycle", q.cycle);
  if (q.q) {
    const term = q.q.replace(/[%_,]/g, " ");
    const matches = await db.from("profiles").select("id").or(`name.ilike.%${term}%,email.ilike.%${term}%,public_id.ilike.%${term}%`).limit(200);
    query = query.or(`public_id.ilike.%${term}%,user_id.in.(${(matches.data ?? []).map((u) => u.id).join(",") || "00000000-0000-0000-0000-000000000000"})`);
  }
  const from = (q.page - 1) * q.perPage;
  const { data, count } = await query.range(from, from + q.perPage - 1);
  const users = await usersById((data ?? []).map((s) => s.user_id));
  res.json({
    subscriptions: (data ?? []).map((s) => ({ ...subscriptionOf(s), user: users.get(s.user_id) ? adminUserOf(users.get(s.user_id)!) : null })),
    page: q.page,
    perPage: q.perPage,
    total: count ?? 0,
  });
});

adminBillingRouter.get("/subscriptions/:id", requirePermission("plans.view"), validate("params", z.object({ id: z.string().regex(/^SUB-\d{6}$/) })), async (req, res) => {
  const s = await findSubscription(parsed<{ id: string }>(req, "params").id);
  const [user, payments] = await Promise.all([db.from("profiles").select("*").eq("id", s.user_id).single(), db.from("payments").select("*").eq("subscription_id", s.id).order("submitted_at", { ascending: false })]);
  res.json({ subscription: { ...subscriptionOf(s), user: adminUserOf(unwrap(user)), payments: unwrap(payments).map(paymentOf) } });
});

adminBillingRouter.patch("/subscriptions/:id", requirePermission("plans.renewals"), validate("params", z.object({ id: z.string().regex(/^SUB-\d{6}$/) })), validate("body", z.object({ autoRenew: z.boolean() })), async (req, res) => {
  const before = await findSubscription(parsed<{ id: string }>(req, "params").id);
  const s = await setAutoRenew(before, req.body.autoRenew);
  const user = unwrap(await db.from("profiles").select("*").eq("id", s.user_id).single());
  await logAudit(req, {
    action: s.auto_renew ? "subscription.renewOn" : "subscription.renewOff",
    target: { type: "subscription", id: s.public_id, label: { en: user.name, bn: user.name_bn ?? user.name } },
    changes: [{ field: "autoRenew", from: before.auto_renew, to: s.auto_renew }],
  });
  res.json({ subscription: { ...subscriptionOf(s), user: adminUserOf(user) } });
});

/* --------------------------------------------------------------- payments */

const paymentsQuery = z.object({
  q: z.string().trim().max(120).optional(),
  plan: z.string().optional(),
  method: z.enum(methods).optional(),
  status: z.enum(paymentStatuses).optional(),
  /** "YYYY-MM" in Bangladesh time; omitted means every month */
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  /** A range of months, both ends included ("2026-05" to "2026-10"), for the page's 3/6/12-month menu */
  from: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(500).default(20),
});

const DHAKA = "+06:00";
const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const start = new Date(`${month}-01T00:00:00${DHAKA}`);
  const end = new Date(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T00:00:00${DHAKA}`);
  return { start: start.toISOString(), end: end.toISOString() };
};

async function queryPayments(q: z.infer<typeof paymentsQuery>) {
  let query = db.from("payments").select("*", { count: "exact" }).order("submitted_at", { ascending: false });
  if (q.plan) query = query.eq("plan_id", q.plan);
  if (q.method) query = query.eq("method", q.method);
  if (q.status) query = query.eq("status", q.status);
  if (q.month) {
    const { start, end } = monthRange(q.month);
    query = query.gte("submitted_at", start).lt("submitted_at", end);
  }
  if (q.from) query = query.gte("submitted_at", monthRange(q.from).start);
  if (q.to) query = query.lt("submitted_at", monthRange(q.to).end);
  if (q.q) {
    const term = q.q.replace(/[%_,]/g, " ");
    const matches = await db.from("profiles").select("id").or(`name.ilike.%${term}%,email.ilike.%${term}%`).limit(200);
    const ids = (matches.data ?? []).map((u) => u.id).join(",") || "00000000-0000-0000-0000-000000000000";
    query = query.or(`public_id.ilike.%${term}%,trx_id.ilike.%${term}%,user_id.in.(${ids})`);
  }
  const from = (q.page - 1) * q.perPage;
  const { data, count } = await query.range(from, from + q.perPage - 1);
  const [users, verifications, sms] = await Promise.all([
    usersById((data ?? []).map((p) => p.user_id)),
    verificationsOfPayments((data ?? []).map((p) => p.id)),
    smsOfPayments(data ?? []),
  ]);
  return {
    rows: (data ?? []).map((p) => ({
      ...paymentOf(p),
      verification: verifications.get(p.id) ?? null,
      sms: sms.get(p.id) ?? null,
      user: users.get(p.user_id) ? adminUserOf(users.get(p.user_id)!) : null,
    })),
    total: count ?? 0,
  };
}

/** The bKash/Nagad SMS behind each payment, so the team can check the money came before verifying: the SMS
 * matched to it, else one carrying its transaction id (an SMS that came before the payment, or was set aside),
 * with whether its amount and wallet agree with the payment. */
async function smsOfPayments(payments: Pick<Tables<"payments">, "id" | "trx_id" | "amount" | "method">[]) {
  const out = new Map<string, ReturnType<typeof paymentSmsOf>>();
  if (!payments.length) return out;
  const trx = [...new Set(payments.flatMap((p) => (p.trx_id ? [p.trx_id, p.trx_id.toUpperCase()] : [])))];
  const [linked, byTrx] = await Promise.all([
    db.from("payment_sms").select("*").in("payment_id", payments.map((p) => p.id)).order("received_at", { ascending: false }),
    trx.length ? db.from("payment_sms").select("*").in("trx_id", trx).order("received_at", { ascending: false }) : Promise.resolve({ data: [] as Tables<"payment_sms">[] }),
  ]);
  for (const p of payments) {
    const sms =
      (linked.data ?? []).find((x) => x.payment_id === p.id) ??
      (byTrx.data ?? []).find((x) => x.trx_id?.toUpperCase() === p.trx_id?.toUpperCase() && x.status !== "duplicate");
    if (sms) out.set(p.id, paymentSmsOf(sms, p));
  }
  return out;
}

function paymentSmsOf(sms: Tables<"payment_sms">, p: Pick<Tables<"payments">, "id" | "amount" | "method">) {
  const amount = sms.amount === null ? null : Number(sms.amount);
  return {
    id: sms.id,
    body: sms.body,
    sender: sms.sender,
    source: sms.source,
    method: sms.method,
    amount,
    from: sms.from_number,
    receivedAt: sms.received_at,
    status: sms.status,
    /** Matched to this payment (rather than found by its transaction id). */
    linked: sms.payment_id === p.id,
    /** The money in the SMS covers the payment, and came to the same wallet. */
    amountOk: amount !== null && amount >= Number(p.amount),
    methodOk: !sms.method || sms.method === p.method,
  };
}

adminBillingRouter.get("/payments", requirePermission("payments.view"), validate("query", paymentsQuery), async (req, res) => {
  const q = parsed<z.infer<typeof paymentsQuery>>(req, "query");
  const { rows, total } = await queryPayments(q);
  res.json({ payments: rows, page: q.page, perPage: q.perPage, total });
});

/** The stat tiles and charts: this month's tallies by status and method, and twelve months of revenue by plan. */
adminBillingRouter.get("/payments/figures", requirePermission("payments.view"), validate("query", z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() })), async (req, res) => {
  const { month } = parsed<{ month?: string }>(req, "query");
  const shown = month ?? new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 7);
  // The month in Dhaka time, as UTC instants, for the university invoices paid in it
  const starts = new Date(`${shown}-01T00:00:00+06:00`);
  const ends = new Date(starts);
  ends.setUTCMonth(ends.getUTCMonth() + 1);
  const [tallies, series, lastMonth, orgPaid] = await Promise.all([
    db.rpc("payments_month_figures", { month: month ?? undefined }),
    db.rpc("dashboard_series", { months_back: 12 }),
    db.rpc("payments_month_figures", { month: previousMonth(month) }),
    db.from("org_invoices").select("amount").gte("paid_at", starts.toISOString()).lt("paid_at", ends.toISOString()),
  ]);
  const empty = () => ({ count: 0, amount: 0 });
  const status = { verified: empty(), awaiting: empty(), rejected: empty(), refunded: empty() };
  const byMethod: Record<string, Record<string, { count: number; amount: number }>> = { bkash: {}, nagad: {} };
  for (const t of tallies.data ?? []) {
    status[t.status].count += Number(t.count);
    status[t.status].amount += Number(t.amount);
    if (t.status === "verified") {
      byMethod[t.method] ??= {};
      byMethod[t.method]![t.plan_id] = { count: Number(t.count), amount: Number(t.amount) };
    }
  }
  const prev = { verified: 0, refunds: 0 };
  for (const t of lastMonth.data ?? []) {
    if (t.status === "verified") prev.verified += Number(t.count);
    if (t.status === "refunded") prev.refunds += Number(t.amount);
  }
  const months = series.data ?? [];
  res.json({
    month: month ?? months.at(-1)?.month ?? null,
    status,
    byMethod,
    lastMonth: prev,
    // University licence invoices paid this month: revenue, though not reader payments
    organizations: { count: orgPaid.data?.length ?? 0, amount: (orgPaid.data ?? []).reduce((sum, i) => sum + i.amount, 0) },
    chart: {
      months: months.map((m) => m.month),
      byPlan: Object.fromEntries(
        [...new Set(months.flatMap((m) => Object.keys((m.revenue_by_plan as Record<string, number>) ?? {})))].map((plan) => [plan, months.map((m) => Number(((m.revenue_by_plan as Record<string, number>) ?? {})[plan] ?? 0))]),
      ),
      refunds: months.map((m) => Number(m.refunds)),
    },
  });
});

function previousMonth(month?: string) {
  const base = month ? new Date(`${month}-01T00:00:00Z`) : new Date(Date.now() + 6 * 3_600_000);
  base.setUTCDate(1);
  base.setUTCMonth(base.getUTCMonth() - 1);
  return base.toISOString().slice(0, 7);
}

adminBillingRouter.get("/payments/export", requirePermission("payments.export"), validate("query", paymentsQuery), async (req, res) => {
  const q = parsed<z.infer<typeof paymentsQuery>>(req, "query");
  const { rows } = await queryPayments({ ...q, page: 1, perPage: 500 });
  const csv = toCsv(
    ["Payment", "User", "Email", "Plan", "Cycle", "Months", "Amount", "Method", "Transaction id", "Status", "Submitted"],
    rows.map((p) => [p.id, p.user?.name.en, p.user?.email, p.plan, p.cycle, p.months, p.amount, p.method, p.trxId, p.status, p.submitted]),
  );
  await logAudit(req, { action: "payment.export", target: { type: "list", id: "payments", label: { en: "Payments", bn: "পেমেন্ট" } }, changes: [{ field: "rows", to: rows.length }] });
  res.set(csvHeaders("lawsboi-payments.csv")).send(csv);
});

const paymentIdParam = z.object({ id: z.string().regex(/^PAY-\d{6}$/) });

adminBillingRouter.get("/payments/:id", requirePermission("payments.view"), validate("params", paymentIdParam), async (req, res) => {
  const p = await findPayment(parsed<{ id: string }>(req, "params").id);
  const user = unwrap(await db.from("profiles").select("*").eq("id", p.user_id).single());
  res.json({ payment: { ...paymentOf(p), verification: await verificationOfPayment(p.id), user: adminUserOf(user) } });
});

/** A short-lived link to the student ID card sent with the payment. */
adminBillingRouter.get("/payments/:id/id-card", requirePermission("payments.view"), validate("params", paymentIdParam), async (req, res) => {
  const p = await findPayment(parsed<{ id: string }>(req, "params").id);
  const path = await idCardPathOf(p.id);
  if (!path) throw notFound("An ID card for that payment");
  res.json({ url: await signedFileUrl(path, `${p.public_id}-student-id`, 600, true) });
});

async function reviewed(req: Parameters<typeof logAudit>[0], action: "payment.verify" | "payment.reject" | "payment.refund", before: Tables<"payments">, after: Tables<"payments">, extra: { field: string; to: unknown }[] = []) {
  const user = unwrap(await db.from("profiles").select("*").eq("id", after.user_id).single());
  await logAudit(req, {
    action,
    target: { type: "payment", id: after.public_id, label: { en: user.name, bn: user.name_bn ?? user.name } },
    changes: [{ field: "paymentStatus", from: before.status, to: after.status }, { field: "amount", to: after.amount }, ...extra],
  });
  return { ...paymentOf(after), verification: await verificationOfPayment(after.id), user: adminUserOf(user) };
}

/** The reader hears what happened to their payment (sent in the background). */
async function emailOutcome(payment: Tables<"payments">, outcome: "verified" | "rejected") {
  const [reader, plan] = await Promise.all([db.from("profiles").select("*").eq("id", payment.user_id).single(), db.from("plans").select("*").eq("id", payment.plan_id).maybeSingle()]);
  if (reader.data) notifyPayment(payment, reader.data, plan.data, outcome);
  void notifyPaymentOutcome(payment, outcome, { en: plan.data?.name ?? payment.plan_id, bn: plan.data?.name_bn || plan.data?.name || payment.plan_id });
}

adminBillingRouter.post("/payments/:id/verify", requirePermission("payments.verify"), validate("params", paymentIdParam), async (req, res) => {
  const before = await findPayment(parsed<{ id: string }>(req, "params").id);
  const after = await verifyPayment(before, req.member!.id);
  const payment = await reviewed(req, "payment.verify", before, after, [{ field: "plan", to: after.plan_id }]);
  await emailOutcome(after, "verified");
  res.json({ payment });
});

adminBillingRouter.post("/payments/:id/reject", requirePermission("payments.reject"), validate("params", paymentIdParam), validate("body", z.object({ reason: z.enum(["notFound", "amount", "duplicate"]) })), async (req, res) => {
  const before = await findPayment(parsed<{ id: string }>(req, "params").id);
  const after = await rejectPayment(before, req.member!.id, rejectReasonFrom(req.body.reason));
  const payment = await reviewed(req, "payment.reject", before, after, [{ field: "reason", to: req.body.reason }]);
  await emailOutcome(after, "rejected");
  res.json({ payment });
});

adminBillingRouter.post("/payments/:id/refund", requirePermission("payments.refund"), validate("params", paymentIdParam), async (req, res) => {
  const before = await findPayment(parsed<{ id: string }>(req, "params").id);
  const after = await refundPayment(before);
  res.json({ payment: await reviewed(req, "payment.refund", before, after) });
});

/** A verified payment's invoice, as the reader gets it. */
// billTo/address make the invoice out to an office or company the reader named, with the reader as its contact;
// inline=1 shows it in the browser (the admin's preview) instead of downloading it
const invoiceQuery = z.object({
  lang: z.enum(["en", "bn"]).optional(),
  inline: z.enum(["1"]).optional(),
  billTo: z.string().trim().max(120).optional(),
  address: z.string().trim().max(160).optional(),
});
adminBillingRouter.get("/payments/:id/invoice", requirePermission("payments.view"), validate("params", paymentIdParam), validate("query", invoiceQuery), async (req, res) => {
  const payment = await findPayment(parsed<{ id: string }>(req, "params").id);
  const q = parsed<z.infer<typeof invoiceQuery>>(req, "query");
  const billTo = q.billTo ? { name: q.billTo, ...(q.address ? { address: q.address } : {}) } : undefined;
  const { bytes, name } = await invoiceFor(payment, q.lang ?? "en", billTo);
  sendPdf(res, bytes, name, !!q.inline);
});

/* ----------------------------------------------------------------- quotes */
// Invoices sent before payment: an office asks for one first, then the reader pays it from the dashboard.

const quoteBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  plan: z.string().min(1).max(40),
  cycle: z.enum(cycles),
  months: z.coerce.number().int().min(1).max(MAX_MONTHS).optional(),
  seats: z.coerce.number().int().min(QUOTE_SEATS.min).max(QUOTE_SEATS.max).optional(),
  amount: z.coerce.number().int().min(1).max(10_000_000).optional(),
  billTo: z.string().trim().min(1).max(120),
  address: z.string().trim().max(160).optional(),
  note: z.string().trim().max(300).optional(),
  // An upgrade: the unused part of the reader's current plan comes off the price
  upgrade: z.coerce.boolean().optional(),
});
const quoteIdParam = z.object({ id: z.string().regex(QUOTE_ID) });
const pdfQuery = z.object({ lang: z.enum(["en", "bn"]).optional(), inline: z.enum(["1"]).optional() });

adminBillingRouter.get(
  "/quotes",
  requirePermission("payments.view"),
  validate("query", z.object({ status: z.enum(["open", "paid", "canceled"]).optional(), q: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).default(1), perPage: z.coerce.number().int().min(1).max(100).default(20) })),
  async (req, res) => {
    const f = parsed<{ status?: "open" | "paid" | "canceled"; q?: string; page: number; perPage: number }>(req, "query");
    let query = db.from("payment_quotes").select("*", { count: "exact" }).order("created_at", { ascending: false });
    if (f.status) query = query.eq("status", f.status);
    if (f.q) {
      const like = `%${f.q.replace(/[%_,()]/g, " ")}%`;
      const people = (await db.from("profiles").select("id").or(`email.ilike.${like},name.ilike.${like}`).limit(200)).data ?? [];
      const ors = [`bill_to_name.ilike.${like}`, `public_id.ilike.${like}`, ...(people.length ? [`user_id.in.(${people.map((p) => p.id).join(",")})`] : [])];
      query = query.or(ors.join(","));
    }
    const from = (f.page - 1) * f.perPage;
    const { data, count, error } = await query.range(from, from + f.perPage - 1);
    if (error) throw new Error(`Database: ${error.message}`);
    const rows = data ?? [];
    const [users, out] = await Promise.all([usersById(rows.map((r) => r.user_id)), quotesOut(rows)]);
    res.json({ quotes: out.map((q, i) => ({ ...q, user: adminUserOf(users.get(rows[i]!.user_id)!) })), page: f.page, perPage: f.perPage, total: count ?? 0 });
  },
);

/** What an upgrade invoice would take off: the reader's running plan and the credit left on it. */
adminBillingRouter.get("/quotes/credit", requirePermission("payments.view"), validate("query", z.object({ email: z.string().trim().toLowerCase().email().max(254) })), async (req, res) => {
  const { email } = parsed<{ email: string }>(req, "query");
  const reader = (await db.from("profiles").select("id").ilike("email", email).limit(1).maybeSingle()).data;
  if (!reader) throw badRequest("No reader has an account with that email.", { email: "unknown" });
  res.json({ current: await upgradeCredit(reader.id) });
});

/** The PDF a quote would be, before it is saved. */
adminBillingRouter.post("/quotes/preview", requirePermission("payments.verify"), validate("query", pdfQuery), validate("body", quoteBody), async (req, res) => {
  const q = parsed<z.infer<typeof pdfQuery>>(req, "query");
  const { bytes, name } = await previewQuote(req.body as QuoteInput, q.lang ?? "en");
  sendPdf(res, bytes, name, true);
});

adminBillingRouter.post("/quotes", requirePermission("payments.verify"), validate("body", quoteBody), async (req, res) => {
  const { quote, reader } = await createQuote(req.body as QuoteInput, req.member?.id ?? null);
  await logAudit(req, {
    action: "quote.create",
    target: { type: "quote", id: quote.public_id, label: { en: `${quote.public_id} · ${quote.bill_to_name}`, bn: `${quote.public_id} · ${quote.bill_to_name}` } },
    changes: [{ field: "invoice", to: { reader: reader.email, plan: quote.plan_id, cycle: quote.cycle, months: quote.months, seats: quote.seats, amount: quote.amount } }],
  });
  const [out] = await quotesOut([quote]);
  res.status(201).json({ quote: { ...out!, user: adminUserOf(reader) } });
});

adminBillingRouter.get("/quotes/:id/pdf", requirePermission("payments.view"), validate("params", quoteIdParam), validate("query", pdfQuery), async (req, res) => {
  const q = parsed<z.infer<typeof pdfQuery>>(req, "query");
  const { bytes, name } = await quotePdf(await findQuote(parsed<{ id: string }>(req, "params").id), q.lang ?? "en");
  sendPdf(res, bytes, name, !!q.inline);
});

adminBillingRouter.post("/quotes/:id/cancel", requirePermission("payments.verify"), validate("params", quoteIdParam), async (req, res) => {
  const quote = await cancelQuote(await findQuote(parsed<{ id: string }>(req, "params").id));
  await logAudit(req, { action: "quote.cancel", target: { type: "quote", id: quote.public_id, label: { en: `${quote.public_id} · ${quote.bill_to_name}`, bn: `${quote.public_id} · ${quote.bill_to_name}` } }, changes: [] });
  const [out] = await quotesOut([quote]);
  res.json({ quote: out });
});

/* --------------------------------------------------- student verifications */
// Students send their name, university, session, a university email (confirmed by code) and a document; the
// team approves or rejects. One with no university email is approved by hand after talking to support.

const verificationIdParam = z.object({ id: z.string().uuid() });
const verificationLabel = (v: { id: string; full_name: string; university: string }) => {
  const label = `${v.full_name || "Student"} · ${v.university}`;
  return { type: "student", id: v.id, label: { en: label, bn: label } };
};

adminBillingRouter.get(
  "/student-verifications",
  requirePermission("payments.view"),
  validate("query", z.object({ status: z.enum(["awaiting", "approved", "rejected"]).optional(), q: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).default(1), perPage: z.coerce.number().int().min(1).max(100).default(20) })),
  async (req, res) => {
    const f = parsed<{ status?: "awaiting" | "approved" | "rejected"; q?: string; page: number; perPage: number }>(req, "query");
    let query = db.from("student_verifications").select("*", { count: "exact" }).order("created_at", { ascending: false });
    if (f.status) query = query.eq("status", f.status);
    if (f.q) {
      const like = `%${f.q.replace(/[%_,()]/g, " ")}%`;
      const people = (await db.from("profiles").select("id").or(`email.ilike.${like},name.ilike.${like}`).limit(200)).data ?? [];
      query = query.or([`full_name.ilike.${like}`, `university.ilike.${like}`, `uni_email.ilike.${like}`, ...(people.length ? [`user_id.in.(${people.map((p) => p.id).join(",")})`] : [])].join(","));
    }
    const from = (f.page - 1) * f.perPage;
    const [{ data, count, error }, counts] = await Promise.all([
      query.range(from, from + f.perPage - 1),
      db.from("student_verifications").select("id", { count: "exact", head: true }).eq("status", "awaiting"),
    ]);
    if (error) throw new Error(`Database: ${error.message}`);
    const rows = data ?? [];
    const users = await usersById(rows.map((r) => r.user_id));
    res.json({
      verifications: rows.map((v) => {
        const u = users.get(v.user_id);
        // Does the name given match the account? The team sees it beside the account's own name
        const matches = !!u && nameMatches(v.full_name, u);
        return { ...verificationOf(v), nameMatches: matches, user: u ? adminUserOf(u) : null };
      }),
      awaiting: counts.count ?? 0,
      page: f.page,
      perPage: f.perPage,
      total: count ?? 0,
    });
  },
);

/** A short-lived link to the student's document (ID card, transcript or fee receipt). */
adminBillingRouter.get("/student-verifications/:id/document", requirePermission("payments.view"), validate("params", verificationIdParam), async (req, res) => {
  res.json({ url: await documentUrl(await findVerification(parsed<{ id: string }>(req, "params").id)) });
});

adminBillingRouter.post("/student-verifications/:id/approve", requirePermission("payments.verify"), validate("params", verificationIdParam), validate("body", z.object({ note: z.string().trim().max(300).optional() })), async (req, res) => {
  const v = await approveVerification(await findVerification(parsed<{ id: string }>(req, "params").id), req.member?.id ?? null, req.body.note);
  await logAudit(req, { action: "student.approve", target: verificationLabel(v), changes: [] });
  res.json({ verification: verificationOf(v) });
});

adminBillingRouter.post(
  "/student-verifications/:id/reject",
  requirePermission("payments.reject"),
  validate("params", verificationIdParam),
  validate("body", z.object({ reason: z.enum(studentRejectReasons), note: z.string().trim().max(300).optional() })),
  async (req, res) => {
    const v = await rejectVerification(await findVerification(parsed<{ id: string }>(req, "params").id), req.member?.id ?? null, req.body.reason, req.body.note);
    await logAudit(req, { action: "student.reject", target: verificationLabel(v), changes: [{ field: "reason", to: req.body.reason }] });
    res.json({ verification: verificationOf(v) });
  },
);

/** After support has checked a student with no university email: approve them by hand. */
adminBillingRouter.post(
  "/student-verifications/manual",
  requirePermission("payments.verify"),
  validate("body", z.object({ email: z.string().trim().toLowerCase().email().max(254), fullName: z.string().trim().max(120).optional(), university: z.string().trim().min(2).max(160), session: z.string().trim().max(40).optional(), note: z.string().trim().max(300).optional() })),
  async (req, res) => {
    const { row, profile } = await approveManually(req.body, req.member?.id ?? null);
    await logAudit(req, { action: "student.manual", target: verificationLabel(row), changes: [{ field: "reader", to: profile.email }] });
    res.status(201).json({ verification: { ...verificationOf(row), nameMatches: true, user: adminUserOf(profile) } });
  },
);

