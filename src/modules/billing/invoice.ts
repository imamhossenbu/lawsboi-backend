import { conflict, unwrap } from "../../lib/errors.js";
import { invoicePdf, type InvoiceData } from "../../lib/pdf/invoice.js";
import { digits, type Lang } from "../../lib/pdf/document.js";
import { db } from "../../lib/supabase.js";
import type { PaymentRow } from "./shared.js";
import { billToOfPayment } from "./quotes.js";

// The invoice of a verified (or later refunded) payment. It is made from the payment's own rows whenever it is
// asked for, so it always matches what was paid; its number follows the payment's ("PAY-000042" → "INV-000042").

export const invoiceNumber = (p: Pick<PaymentRow, "public_id">) => p.public_id.replace(/^PAY-/, "INV-");

/** The description line of a team payment ("Team plan — 3 members × ৳249") or of several months paid at once
 * ("6 months × ৳299"); null for one month of a personal plan. */
export function seatLine(payment: Pick<PaymentRow, "seats" | "amount"> & { months?: number | null }, plan?: { en: string; bn: string }): { en: string; bn: string } | null {
  const seats = payment.seats;
  const months = payment.months && payment.months > 1 ? payment.months : 1;
  if (months > 1) {
    const each = payment.amount / months / (seats && seats > 0 ? seats : 1);
    const who = seats && seats > 0 ? { en: `Team plan — ${seats} members`, bn: `টিম প্ল্যান — ${digits(seats, "bn")} জন` } : { en: `Lawsboi ${plan?.en ?? ""} plan`.trim(), bn: `Lawsboi ${plan?.bn ?? ""} প্ল্যান`.trim() };
    if (!Number.isInteger(each)) return { en: `${who.en} — ${months} months`, bn: `${who.bn} — ${digits(months, "bn")} মাস` };
    return { en: `${who.en} — ${months} months × ৳${each}`, bn: `${who.bn} — ${digits(months, "bn")} মাস × ৳${digits(each, "bn")}` };
  }
  if (!seats || seats < 1) return null;
  // The price per member only when it multiplies back to the total; otherwise just the count
  if (payment.amount % seats !== 0) return { en: `Team plan — ${seats} members`, bn: `টিম প্ল্যান — ${digits(seats, "bn")} জন` };
  const each = payment.amount / seats;
  return { en: `Team plan — ${seats} members × ৳${each}`, bn: `টিম প্ল্যান — ${digits(seats, "bn")} জন × ৳${digits(each, "bn")}` };
}

/** An office or company to make the invoice out to, set by the team for a reader who asks for one. */
export type BillTo = { name: string; address?: string };

/** The payment's invoice; made out to `billTo` when given, else to the office of the quote it paid, if any. */
export async function invoiceFor(payment: PaymentRow, lang: Lang, billTo?: BillTo) {
  const [data, quoted] = await Promise.all([invoiceDataFor(payment, lang), billTo ? undefined : billToOfPayment(payment)]);
  const to = billTo ?? quoted;
  return invoicePdf(to ? { ...data, billTo: to } : data, lang);
}

/** What the invoice says, before it is drawn. */
export async function invoiceDataFor(payment: PaymentRow, lang: Lang): Promise<InvoiceData> {
  if (payment.status !== "verified" && payment.status !== "refunded") throw conflict("An invoice is made once the payment is verified.");
  const [reader, plan, subscription, wallet, contact] = await Promise.all([
    db.from("profiles").select("*").eq("id", payment.user_id).single(),
    db.from("plans").select("name,name_bn").eq("id", payment.plan_id).maybeSingle(),
    payment.subscription_id ? db.from("subscriptions").select("started_at,renews_at").eq("id", payment.subscription_id).maybeSingle() : null,
    db.from("wallet_accounts").select("number,name").eq("method", payment.method).maybeSingle(),
    db.from("site_settings").select("value").eq("key", "contact").maybeSingle(),
  ]);
  const r = unwrap(reader);
  const c = (contact.data?.value ?? {}) as { email?: string; phone?: string; office?: { en: string; bn: string } };
  const issued = payment.reviewed_at ?? payment.submitted_at;
  const line = seatLine(payment, { en: plan.data?.name ?? payment.plan_id, bn: plan.data?.name_bn || plan.data?.name || payment.plan_id });
  return {
    number: invoiceNumber(payment),
    issued,
    status: payment.status,
    reader: { name: (lang === "bn" && r.name_bn) || r.name, email: r.email, id: r.public_id, ...(r.phone ? { phone: r.phone } : {}) },
    plan: { en: plan.data?.name ?? payment.plan_id, bn: plan.data?.name_bn || plan.data?.name || payment.plan_id },
    ...(line ? { line } : {}),
    cycle: payment.cycle,
    period: { from: subscription?.data?.started_at ?? issued, to: subscription?.data?.renews_at ?? null },
    amount: payment.amount,
    method: payment.method,
    trxId: payment.trx_id,
    submitted: payment.submitted_at,
    wallet: wallet.data ? `${wallet.data.number}${wallet.data.name ? ` (${wallet.data.name})` : ""}` : null,
    seller: { email: c.email ?? "", phone: c.phone ?? "", address: c.office?.[lang] ?? "Dhaka, Bangladesh" },
  };
}
