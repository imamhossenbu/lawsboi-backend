import { badRequest, conflict, notFound, unwrap } from "../../lib/errors.js";
import { digits, type Lang } from "../../lib/pdf/document.js";
import { invoicePdf } from "../../lib/pdf/invoice.js";
import { db } from "../../lib/supabase.js";
import type { PaymentQuoteRow, PlanRow, ProfileRow } from "../../types/rows.js";
import { seatLine } from "./invoice.js";
import { hasApprovedVerification, STUDENT_PLAN } from "./verification.js";
import { assertSellable, MAX_MONTHS, priceOf, type Cycle, type PaymentRow } from "./shared.js";

// Invoices sent before payment ("quotes"): an office or company asks for an invoice first. The team makes one out to
// it for a reader's account, with the plan, cycle, months, seats and amount fixed; the reader pays it from the
// dashboard (checkout with `quote`), and verifying that payment starts the plan and marks the quote paid. Its number
// is QUO-000001; the receipt after payment is the payment's own INV-… made out to the same office.

export const QUOTE_ID = /^QUO-\d{6}$/;
export const QUOTE_SEATS = { min: 2, max: 50 } as const;

export type QuoteInput = {
  email: string;
  plan: string;
  cycle: Cycle;
  months?: number;
  seats?: number;
  /** A price agreed with the office; the plan's price × months × seats when left out. */
  amount?: number;
  billTo: string;
  address?: string;
  note?: string;
  /** An upgrade: what is left of the reader's current plan comes off the price. */
  upgrade?: boolean;
};

const DAY = 86_400_000;

/** What is left of the reader's running plan, in taka: its price per cycle × the share of the cycle still to run
 * (a month counted as 30 days, a year as 365). Null when nothing paid is running. */
export async function upgradeCredit(userId: string) {
  const { data: sub } = await db.from("subscriptions").select("*").eq("user_id", userId).eq("status", "active").order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (!sub || !sub.renews_at || sub.amount <= 0) return null;
  const left = Date.parse(sub.renews_at) - Date.now();
  if (left <= 0) return null;
  const credit = Math.round((sub.amount * left) / ((sub.cycle === "yearly" ? 365 : 30) * DAY));
  return { plan: sub.plan_id, cycle: sub.cycle, amount: sub.amount, renews: sub.renews_at, daysLeft: Math.ceil(left / DAY), credit };
}

/** A quote as both sites read it. `awaiting` is true while a payment for it waits to be checked. */
export function quoteOf(q: PaymentQuoteRow, extra?: { awaiting?: boolean; payment?: string | null }) {
  return {
    id: q.public_id,
    plan: q.plan_id,
    cycle: q.cycle,
    months: q.months,
    seats: q.seats,
    amount: q.amount,
    billTo: { name: q.bill_to_name, address: q.bill_to_address || null },
    note: q.note || null,
    // An upgrade invoice: the unused part of the current plan taken off the price
    credit: q.credit > 0 ? { amount: q.credit, plan: q.credit_plan, until: q.credit_until } : null,
    status: q.status as "open" | "paid" | "canceled",
    awaiting: extra?.awaiting ?? false,
    payment: extra?.payment ?? null,
    created: q.created_at,
  };
}

export async function findQuote(publicId: string): Promise<PaymentQuoteRow> {
  return unwrap(await db.from("payment_quotes").select("*").eq("public_id", publicId).maybeSingle(), "That invoice");
}

/** Which of these quotes have a payment still being checked, and the public id of the payment that paid each. */
async function paymentsOfQuotes(quotes: PaymentQuoteRow[]) {
  const ids = quotes.map((q) => q.id);
  if (!ids.length) return { awaiting: new Set<string>(), paidBy: new Map<string, string>() };
  const rows = unwrap(await db.from("payments").select("id,public_id,quote_id,status").in("quote_id", ids));
  const awaiting = new Set(rows.filter((p) => p.status === "awaiting").map((p) => p.quote_id!));
  const byId = new Map(rows.map((p) => [p.id, p.public_id]));
  const paidBy = new Map(quotes.filter((q) => q.payment_id).map((q) => [q.id, byId.get(q.payment_id!) ?? ""]));
  return { awaiting, paidBy };
}

export async function quotesOut(quotes: PaymentQuoteRow[]) {
  const { awaiting, paidBy } = await paymentsOfQuotes(quotes);
  return quotes.map((q) => quoteOf(q, { awaiting: awaiting.has(q.id), payment: paidBy.get(q.id) || null }));
}

/** The reader's quotes still to pay (open), newest first, for the plan page. */
export async function openQuotesOf(userId: string) {
  const rows = unwrap(await db.from("payment_quotes").select("*").eq("user_id", userId).eq("status", "open").order("created_at", { ascending: false }).limit(20));
  return quotesOut(rows);
}

/** Checks a quote the team is making and works out its amount; nothing is saved. */
async function quoteDraft(input: QuoteInput) {
  const reader = (await db.from("profiles").select("*").ilike("email", input.email.trim()).limit(1).maybeSingle()).data;
  if (!reader) throw badRequest("No reader has an account with that email. Ask them to sign up first.", { email: "unknown" });
  const plan = assertSellable((await db.from("plans").select("*").eq("id", input.plan).maybeSingle()).data, input.cycle);
  // The Students plan only for a reader the team has verified as a student
  if (plan.id === STUDENT_PLAN && !(await hasApprovedVerification(reader.id))) throw badRequest("That reader isn't verified as a student yet.", { plan: "student_unverified" });
  const months = input.cycle === "yearly" ? 1 : (input.months ?? 1);
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) throw badRequest(`Choose between 1 and ${MAX_MONTHS} months.`, { months: "range" });
  const team = plan.kind === "team";
  if (team && input.seats === undefined) throw badRequest("Choose how many seats.", { seats: "required" });
  const seats = team ? input.seats! : null;
  if (seats !== null && (seats < QUOTE_SEATS.min || seats > QUOTE_SEATS.max)) throw badRequest(`Choose between ${QUOTE_SEATS.min} and ${QUOTE_SEATS.max} seats.`, { seats: "range" });
  const full = priceOf(plan, input.cycle) * months * (seats ?? 1);
  const current = input.upgrade ? await upgradeCredit(reader.id) : null;
  if (input.upgrade && !current) throw badRequest("That reader has no paid plan running to upgrade from.", { upgrade: "no_plan" });
  const credit = current ? Math.min(current.credit, full - 1) : 0;
  const amount = input.amount ?? full - credit;
  if (!Number.isInteger(amount) || amount < 1) throw badRequest("Enter the amount in whole taka.", { amount: "range" });
  const fields = {
    credit: Math.max(0, credit),
    credit_plan: current?.plan ?? null,
    credit_until: current?.renews ?? null,
    user_id: reader.id,
    plan_id: plan.id,
    cycle: input.cycle,
    months,
    seats,
    amount,
    bill_to_name: input.billTo.trim(),
    bill_to_address: input.address?.trim() ?? "",
    note: input.note?.trim() ?? "",
  };
  return { fields, reader, plan };
}

/** The team makes a quote out to an office for the reader with that email. */
export async function createQuote(input: QuoteInput, createdBy: string | null): Promise<{ quote: PaymentQuoteRow; reader: ProfileRow; plan: PlanRow }> {
  const { fields, reader, plan } = await quoteDraft(input);
  const quote = unwrap(await db.from("payment_quotes").insert({ ...fields, created_by: createdBy }).select("*").single());
  return { quote, reader, plan };
}

/** The PDF a quote would be, before the team saves it (numbered QUO-PREVIEW). */
export async function previewQuote(input: QuoteInput, lang: Lang) {
  const { fields } = await quoteDraft(input);
  const now = new Date().toISOString();
  const row: PaymentQuoteRow = { ...fields, id: "", number: 0, public_id: "QUO-PREVIEW", status: "open", payment_id: null, created_by: null, created_at: now, updated_at: now };
  return quotePdf(row, lang);
}

export async function cancelQuote(quote: PaymentQuoteRow): Promise<PaymentQuoteRow> {
  if (quote.status !== "open") throw conflict("Only an unpaid invoice can be cancelled.");
  const pending = await db.from("payments").select("id").eq("quote_id", quote.id).eq("status", "awaiting").limit(1);
  if (pending.data?.length) throw conflict("A payment for this invoice is being checked. Verify or reject it first.");
  return unwrap(await db.from("payment_quotes").update({ status: "canceled" }).eq("id", quote.id).select("*").single());
}

/** Checkout for a quote: the reader's own open quote, with nothing being checked for it yet. */
export async function quoteForCheckout(publicId: string, userId: string): Promise<PaymentQuoteRow> {
  const quote = (await db.from("payment_quotes").select("*").eq("public_id", publicId).eq("user_id", userId).maybeSingle()).data;
  if (!quote) throw notFound("That invoice");
  if (quote.status !== "open") throw conflict(quote.status === "paid" ? "That invoice is already paid." : "That invoice was cancelled.", { quote: quote.status });
  return quote;
}

/** Verifying a quote's payment marks the quote paid. */
export async function markQuotePaid(payment: Pick<PaymentRow, "id" | "quote_id">) {
  if (!payment.quote_id) return;
  await db.from("payment_quotes").update({ status: "paid", payment_id: payment.id }).eq("id", payment.quote_id).eq("status", "open");
}

/** The office a payment's receipt is made out to, when it paid a quote. */
export async function billToOfPayment(payment: Pick<PaymentRow, "quote_id">) {
  if (!payment.quote_id) return undefined;
  const q = (await db.from("payment_quotes").select("bill_to_name,bill_to_address").eq("id", payment.quote_id).maybeSingle()).data;
  return q ? { name: q.bill_to_name, ...(q.bill_to_address ? { address: q.bill_to_address } : {}) } : undefined;
}

const forLength = (q: PaymentQuoteRow) =>
  q.cycle === "yearly"
    ? { en: "1 year from payment", bn: "পরিশোধের দিন থেকে ১ বছর" }
    : { en: `${q.months} month${q.months === 1 ? "" : "s"} from payment`, bn: `পরিশোধের দিন থেকে ${digits(q.months, "bn")} মাস` };

async function creditLabel(q: PaymentQuoteRow) {
  const p = q.credit_plan ? (await db.from("plans").select("name,name_bn").eq("id", q.credit_plan).maybeSingle()).data : null;
  const day = (lang: Lang) => (q.credit_until ? new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date(q.credit_until)) : "");
  const en = p?.name ?? q.credit_plan ?? "";
  const bn = p?.name_bn || p?.name || q.credit_plan || "";
  return { en: `Credit for unused ${en} plan${q.credit_until ? ` (to ${day("en")})` : ""}`, bn: `অব্যবহৃত ${bn} প্ল্যানের ক্রেডিট${q.credit_until ? ` (${day("bn")} পর্যন্ত)` : ""}` };
}

/** The quote as a PDF: the invoice layout, stamped DUE, with how to pay from the dashboard. */
export async function quotePdf(q: PaymentQuoteRow, lang: Lang) {
  const [reader, plan, wallets, contact] = await Promise.all([
    db.from("profiles").select("*").eq("id", q.user_id).single(),
    db.from("plans").select("name,name_bn").eq("id", q.plan_id).maybeSingle(),
    db.from("wallet_accounts").select("method,number,name,enabled").eq("enabled", true).order("method"),
    db.from("site_settings").select("value").eq("key", "contact").maybeSingle(),
  ]);
  const r = unwrap(reader);
  const c = (contact.data?.value ?? {}) as { email?: string; phone?: string; office?: { en: string; bn: string } };
  const names = { en: plan.data?.name ?? q.plan_id, bn: plan.data?.name_bn || plan.data?.name || q.plan_id };
  const cycleWord = q.cycle === "yearly" ? { en: "yearly", bn: "বার্ষিক" } : { en: "monthly", bn: "মাসিক" };
  const line = seatLine({ seats: q.seats, amount: q.amount, months: q.months }, names);
  const walletName = { bkash: { en: "bKash", bn: "বিকাশ" }, nagad: { en: "Nagad", bn: "নগদ" } } as const;
  const payTo = (wallets.data ?? []).map((w) => `${walletName[w.method]?.[lang] ?? w.method}: ${w.number}${w.name ? ` (${w.name})` : ""}`);
  const { bytes } = await invoicePdf(
    {
      number: q.public_id,
      issued: q.created_at,
      status: "due",
      reader: { name: (lang === "bn" && r.name_bn) || r.name, email: r.email, id: r.public_id },
      billTo: { name: q.bill_to_name, ...(q.bill_to_address ? { address: q.bill_to_address } : {}) },
      plan: names,
      line: line ?? { en: `Lawsboi ${names.en} plan — ${cycleWord.en} subscription`, bn: `Lawsboi ${names.bn} প্ল্যান — ${cycleWord.bn} সাবস্ক্রিপশন` },
      cycle: q.cycle,
      period: { from: q.created_at, to: null },
      periodText: forLength(q),
      amount: q.amount,
      ...(q.credit > 0 ? { credit: { amount: q.credit, label: await creditLabel(q) } } : {}),
      method: "",
      trxId: "",
      submitted: q.created_at,
      wallet: null,
      payTo,
      seller: { email: c.email ?? "", phone: c.phone ?? "", address: c.office?.[lang] ?? "Dhaka, Bangladesh" },
    },
    lang,
  );
  return { bytes, name: `Lawsboi-invoice-${q.public_id}` };
}
