import { notFound, unwrap } from "../../lib/errors.js";
import { invoicePdf, type InvoiceData } from "../../lib/pdf/invoice.js";
import { digits, type Lang } from "../../lib/pdf/document.js";
import { db } from "../../lib/supabase.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { sendMail } from "../../lib/mail/send.js";
import { organizationInvoiceMail } from "../../lib/mail/templates/organization.js";
import type { Tables } from "../../types/database.js";

// The invoice of a campus licence payment the team recorded by hand. Made from the rows whenever asked for, like the
// reader invoices. Its number is "INV-" + the organization's public id without the dash + the month it covers:
// ORG-0001 and period 2026-11 → "INV-ORG0001-202611". One invoice per organization per month is the norm; if two
// share a month they share a number, which the admin avoids by recording a month once.

export const orgInvoiceNumber = (org: Pick<Tables<"organizations">, "public_id">, period: string) => `INV-${org.public_id.replace("-", "")}-${period.slice(0, 7).replace("-", "")}`;

/** Noon Dhaka on the month's last day (Date.UTC day 0 of the next month), so the PDF's Dhaka date is that day. */
const monthEnd = (period: string) => {
  const [y, m] = period.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0, 6)).toISOString();
};

/** The invoice row of this organization, or 404 (an id that exists under another organization is also 404). */
export async function findOrgInvoice(orgId: string, invoiceId: string) {
  return unwrap(await db.from("org_invoices").select("*").eq("id", invoiceId).eq("org_id", orgId).maybeSingle(), "That invoice");
}

export async function orgInvoicePdf(invoice: Tables<"org_invoices">, org: Tables<"organizations">, lang: Lang) {
  if (invoice.org_id !== org.id) throw notFound("That invoice");
  const [contact, settings] = await Promise.all([
    org.contact_user_id ? db.from("profiles").select("email").eq("id", org.contact_user_id).maybeSingle() : null,
    db.from("site_settings").select("value").eq("key", "contact").maybeSingle(),
  ]);
  const c = (settings.data?.value ?? {}) as { email?: string; phone?: string; office?: { en: string; bn: string } };
  const period = invoice.period.slice(0, 7);
  const data: InvoiceData = {
    number: orgInvoiceNumber(org, period),
    issued: invoice.paid_at,
    status: "verified",
    reader: { name: (lang === "bn" && org.name_bn) || org.name, email: contact?.data?.email ?? "", id: org.public_id },
    plan: { en: "University campus licence", bn: "বিশ্ববিদ্যালয় ক্যাম্পাস লাইসেন্স" },
    line: { en: "University campus licence — monthly", bn: "বিশ্ববিদ্যালয় ক্যাম্পাস লাইসেন্স — মাসিক" },
    labels: { id: { en: "Organization ID", bn: "প্রতিষ্ঠান আইডি" }, trx: { en: "Reference", bn: "রেফারেন্স" } },
    cycle: "monthly",
    period: { from: `${period}-01T06:00:00+06:00`, to: monthEnd(period) },
    amount: invoice.amount,
    method: invoice.method,
    trxId: invoice.reference,
    submitted: invoice.paid_at,
    wallet: null,
    seller: { email: c.email ?? "", phone: c.phone ?? "", address: c.office?.[lang] ?? "Dhaka, Bangladesh" },
  };
  return invoicePdf(data, lang);
}

const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
};

/** Mails the organization's contact person the new invoice (PDF attached), in their profile language. Without holding up
 * the admin's request: a failure to draw the PDF still sends the mail, any failure is logged. No contact, no mail. */
export function notifyOrgInvoice(invoice: Tables<"org_invoices">, org: Tables<"organizations">) {
  if (!org.contact_user_id) return;
  void (async () => {
    try {
      const { data: profile } = await db.from("profiles").select("email,name,lang").eq("id", org.contact_user_id!).maybeSingle();
      if (!profile?.email) return;
      const lang = profile.lang;
      const [y, m] = invoice.period.slice(0, 7).split("-").map(Number) as [number, number];
      const pdf = await orgInvoicePdf(invoice, org, lang).catch((e: unknown) => {
        logger.warn({ err: e, invoice: invoice.id }, "campus invoice PDF failed; mailing without it");
        return null;
      });
      const mail = organizationInvoiceMail(
        {
          name: profile.name,
          org: (lang === "bn" && org.name_bn) || org.name,
          month: `${MONTHS[lang][m - 1]} ${digits(y, lang)}`,
          amount: lang === "bn" ? digits(invoice.amount.toLocaleString("en-US"), "bn") : invoice.amount.toLocaleString("en-US"),
          url: `${env.READER_URL}/${lang ?? "bn"}/dashboard/institution`,
        },
        lang,
      );
      await sendMail({ to: profile.email, ...mail, ...(pdf ? { attachments: [{ filename: `${pdf.name}.pdf`, content: pdf.bytes, contentType: "application/pdf" }] } : {}) });
    } catch (e) {
      logger.error({ err: e, invoice: invoice.id }, "campus invoice mail failed");
    }
  })();
}
