import { Router } from "express";
import { z } from "zod";
import { requireReader } from "../../middleware/auth.js";
import { parsed, validate } from "../../middleware/validate.js";
import { sendPdf } from "../../lib/pdf/document.js";
import { invoiceFor } from "./invoice.js";
import { QUOTE_ID, findQuote, openQuotesOf, quotePdf } from "./quotes.js";
import { docTypes, latestVerification, sendStudentEmailCode, studentDocUpload, submitVerification, verificationOf } from "./student.js";
import { matchWaitingSms } from "../sms/service.js";
import { notifyTeam } from "../../lib/telegram.js";
import { notFound, unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { currentSubscription, featureMatrix, listPlans, setAutoRenew, submitPayment } from "./service.js";
import { assertStudentCheckout, createVerification, idCardUpload } from "./verification.js";
import { acceptInvite, inviteMember, removeMember, teamOf } from "./team.js";
import { MAX_MONTHS, cycles, methods, paymentOf, subscriptionOf, walletOf } from "./shared.js";

// Readers: the plans on sale, where to send money, and their own subscription and payments.

export const billingRouter = Router();

/** The pricing page: active plans with prices, features and the comparison matrix. Public. */
billingRouter.get("/plans", async (_req, res) => {
  const [plans, matrix] = await Promise.all([listPlans(true), featureMatrix()]);
  // What each plan leaves out: the matrix rows that are false for it, for the plan cards' "not included" lines
  const rows = matrix as { key: string; label?: { en: string; bn: string }; [plan: string]: unknown }[];
  res.json({
    plans: plans.map(({ subscribers: _s, yearlySubscribers: _y, ...p }) => ({ ...p, excluded: rows.filter((r) => r[p.id] === false).map((r) => ({ key: r.key, label: r.label ?? null })) })),
    matrix,
  });
});

/** The wallets offered at checkout. Public. */
billingRouter.get("/accounts", async (_req, res) => {
  const wallets = unwrap(await db.from("wallet_accounts").select("*").eq("enabled", true).order("method"));
  res.json({ accounts: wallets.map(walletOf) });
});

const checkoutSchema = z.object({
  plan: z.string().min(1),
  cycle: z.enum(cycles),
  method: z.enum(methods),
  trxId: z.string().trim().min(1, "Enter the transaction id.").max(20),
  // For a first-time student: with the ID card, as multipart text fields. Whether they are needed depends on the reader.
  university: z.string().trim().min(1).max(120).optional(),
  session: z.string().trim().min(1).max(40).optional(),
  // Team plans: multipart sends text, hence coerce
  seats: z.coerce.number().int().min(2).max(5).optional(),
  // Monthly plans: how many months to pay for at once
  months: z.coerce.number().int().min(1).max(MAX_MONTHS).optional(),
  // Paying an invoice the team sent first: the quote fixes plan, cycle, months, seats and amount
  quote: z.string().regex(QUOTE_ID).optional(),
});

billingRouter.post("/checkout", requireReader, idCardUpload, validate("body", checkoutSchema), async (req, res) => {
  const { university, session, ...input } = req.body as z.infer<typeof checkoutSchema>;
  const card = req.file;
  const needsCard = await assertStudentCheckout(req.reader!.id, input.plan, { university, session }, card);
  const submitted = await submitPayment(req.reader!, input);
  if (needsCard) {
    try {
      await createVerification(req.reader!.id, submitted.id, { university: university!, session: session! }, card!);
    } catch (err) {
      // No payment without its ID card: the reader can send it all again
      await db.from("payments").delete().eq("id", submitted.id);
      throw err;
    }
  }
  // The bKash/Nagad SMS may have come first: then the payment is verified right here
  const payment = await matchWaitingSms(submitted);
  if (payment.status === "awaiting")
    void notifyTeam(`💳 New payment to verify ${payment.public_id}: ${req.reader!.name} · ৳${payment.amount}${payment.months > 1 ? ` (${payment.months} months)` : ""} by ${payment.method === "nagad" ? "Nagad" : "bKash"} · ${payment.trx_id}`, "payments");
  res.status(201).json({ payment: paymentOf(payment) });
});

/** With nothing active, a subscription that ran out unrenewed is still shown (status "expired") so the plan page can
 * say so; only when it is the newest one (a later cancel or refund shows nothing). */
async function lapsedSubscription(userId: string) {
  const { data } = await db.from("subscriptions").select("*").eq("user_id", userId).order("started_at", { ascending: false }).limit(1).maybeSingle();
  return data?.status === "expired" ? subscriptionOf(data) : null;
}

/* ------------------------------------------------------ student verification */

/** The reader's newest student verification (null when they never sent one). */
billingRouter.get("/student", requireReader, async (req, res) => {
  const v = await latestVerification(req.reader!.id);
  res.json({ verification: v ? verificationOf(v) : null });
});

/** Sends a code to the university email. */
billingRouter.post("/student/email-code", requireReader, validate("body", z.object({ email: z.string().trim().toLowerCase().email().max(254) })), async (req, res) => {
  await sendStudentEmailCode(req.reader!, req.body.email);
  res.status(202).json({ sent: true });
});

const studentSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  university: z.string().trim().min(2).max(160),
  session: z.string().trim().min(1).max(40),
  uniEmail: z.string().trim().toLowerCase().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
  docType: z.enum(docTypes),
});

/** The verification itself, as multipart: the fields and one `document` (ID card, transcript or fee receipt). */
billingRouter.post("/student", requireReader, studentDocUpload, validate("body", studentSchema), async (req, res) => {
  const v = await submitVerification(req.reader!, req.body as z.infer<typeof studentSchema>, req.file);
  void notifyTeam(`🎓 New student verification: ${req.reader!.name} · ${v.university} · ${v.uni_email}`, "payments");
  res.status(201).json({ verification: verificationOf(v) });
});

/** The reader's plan page: the current subscription and every payment, newest first. */
billingRouter.get("/subscription", requireReader, async (req, res) => {
  const me = req.reader!;
  const [subscription, payments, verification] = await Promise.all([
    currentSubscription(me.id),
    db.from("payments").select("*").eq("user_id", me.id).order("submitted_at", { ascending: false }).limit(50),
    // The reader's own newest student verification: it decides whether checkout asks for the ID again
    db.from("student_verifications").select("status,university,session").eq("user_id", me.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  res.json({
    plan: me.plan_id,
    cycle: me.cycle,
    subscription: subscription ? subscriptionOf(subscription) : (await lapsedSubscription(me.id)),
    payments: unwrap(payments).map(paymentOf),
    verification: verification.data ?? null,
    // Invoices the team made out for this reader (an office's), still to pay from the plan page
    quotes: await openQuotesOf(me.id),
    // The newest student verification in full (status, reason when rejected)
    student: await latestVerification(me.id).then((v) => (v ? verificationOf(v) : null)),
  });
});

billingRouter.post("/subscription/auto-renew", requireReader, validate("body", z.object({ autoRenew: z.boolean() })), async (req, res) => {
  const current = await currentSubscription(req.reader!.id);
  if (!current) {
    res.status(404).json({ error: { code: "not_found", message: "You don't have an active subscription." } });
    return;
  }
  res.json({ subscription: subscriptionOf(await setAutoRenew(current, req.body.autoRenew)) });
});

const invoiceQuery = z.object({ lang: z.enum(["en", "bn"]).optional(), inline: z.enum(["1"]).optional() });

/** An invoice the team sent before payment (a quote), as a PDF; only the reader's own. */
billingRouter.get("/quotes/:id/pdf", requireReader, validate("params", z.object({ id: z.string().regex(QUOTE_ID) })), validate("query", invoiceQuery), async (req, res) => {
  const me = req.reader!;
  const q = parsed<z.infer<typeof invoiceQuery>>(req, "query");
  const quote = await findQuote(parsed<{ id: string }>(req, "params").id);
  if (quote.user_id !== me.id) throw notFound("That invoice");
  const { bytes, name } = await quotePdf(quote, q.lang ?? me.lang);
  sendPdf(res, bytes, name, !!q.inline);
});

/** The invoice of one of the reader's verified payments, as a PDF. */
billingRouter.get("/payments/:id/invoice", requireReader, validate("params", z.object({ id: z.string().regex(/^PAY-\d{6}$/) })), validate("query", invoiceQuery), async (req, res) => {
  const me = req.reader!;
  const { id } = parsed<{ id: string }>(req, "params");
  const q = parsed<z.infer<typeof invoiceQuery>>(req, "query");
  const payment = await db.from("payments").select("*").eq("public_id", id).eq("user_id", me.id).maybeSingle();
  const row = unwrap(payment, "That payment");
  const { bytes, name } = await invoiceFor(row, q.lang ?? me.lang);
  sendPdf(res, bytes, name, !!q.inline);
});

// Team plans: the owner's invites and the members' list

billingRouter.get("/team", requireReader, async (req, res) => {
  res.json({ team: await teamOf(req.reader!.id) });
});

billingRouter.post("/team/invites", requireReader, validate("body", z.object({ email: z.string().trim().toLowerCase().email().max(254) })), async (req, res) => {
  const me = req.reader!;
  res.status(201).json({ member: await inviteMember({ id: me.id, name: me.name, lang: me.lang }, req.body.email) });
});

billingRouter.delete("/team/members/:id", requireReader, validate("params", z.object({ id: z.string().uuid() })), async (req, res) => {
  await removeMember(req.reader!.id, parsed<{ id: string }>(req, "params").id);
  res.status(204).end();
});

billingRouter.post("/team/accept", requireReader, validate("body", z.object({ token: z.string().min(1).max(100) })), async (req, res) => {
  res.json({ member: await acceptInvite({ id: req.reader!.id, email: req.reader!.email }, req.body.token) });
});
