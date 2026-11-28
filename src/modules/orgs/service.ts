import { env } from "../../config/env.js";
import { db } from "../../lib/supabase.js";
import { logger } from "../../lib/logger.js";
import { sendMail } from "../../lib/mail/send.js";
import { organizationReminderMail } from "../../lib/mail/templates/organization.js";
import { notifyTeam } from "../../lib/telegram.js";
import { plainIp } from "../../lib/viewer-ip.js";

export interface OrgShape {
  id: string;
  name: { en: string; bn: string };
  monthlyQuestions: number;
  monthlyPdfs: number;
}

/** The live organization whose IP ranges contain this address, or null. Never throws: a failed lookup means no licence. */
export async function orgForIp(ip: string | null): Promise<OrgShape | null> {
  if (!ip) return null;
  try {
    const { data: id, error } = await db.rpc("org_for_ip", { ip: plainIp(ip) });
    if (error) throw error;
    if (!id) return null;
    const { data, error: e2 } = await db.from("organizations").select("id,name,name_bn,monthly_questions,monthly_pdfs").eq("id", id).maybeSingle();
    if (e2) throw e2;
    if (!data) return null;
    return { id: data.id, name: { en: data.name, bn: data.name_bn || data.name }, monthlyQuestions: data.monthly_questions, monthlyPdfs: data.monthly_pdfs };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : err }, "org lookup failed; no licence applied");
    return null;
  }
}

/** The first instant of the Dhaka month after the one `start` opens. */
export function nextMonth(start: Date) {
  const dhaka = new Date(start.getTime() + 6 * 3_600_000);
  return new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth() + 1, 1) - 6 * 3_600_000);
}

/** This Dhaka month's pooled use: questions asked on the org's pool, and PDFs counted like a reader's own, per reader
 * (distinct `user_id:kind:slug` per Dhaka day, summed over the month): two readers taking the same act are two. */
export async function orgUsage(orgId: string): Promise<{ questions: number; pdfs: number }> {
  // Imported here: assistant/service reaches entitlements, which imports this module
  const [{ monthStart }, { dayStart }, { fetchAll }] = await Promise.all([
    import("../assistant/service.js"),
    import("../../lib/entitlements.js"),
    import("../catalogue/shared.js"),
  ]);
  const since = monthStart().toISOString();
  const [questions, pdfRows] = await Promise.all([
    db.from("assistant_questions").select("id", { count: "exact", head: true }).eq("org_id", orgId).gte("created_at", since),
    fetchAll<{ id: number; user_id: string; kind: string; slug: string; at: string }>((a, z) =>
      db.from("pdf_downloads").select("id,user_id,kind,slug,at").eq("org_id", orgId).gte("at", since).order("id").range(a, z),
    ),
  ]);
  if (questions.error) throw new Error(`Database: ${questions.error.message}`);
  const pdfs = new Set(pdfRows.map((r) => `${dayStart(new Date(r.at)).getTime()}:${r.user_id}:${r.kind}:${r.slug}`)).size;
  return { questions: questions.count ?? 0, pdfs };
}

/** Distinct readers who used the org's pool this Dhaka month, across questions and PDFs. */
export async function orgUsers(orgId: string): Promise<number> {
  const [{ monthStart }, { fetchAll }] = await Promise.all([import("../assistant/service.js"), import("../catalogue/shared.js")]);
  const since = monthStart().toISOString();
  const [q, p] = await Promise.all([
    fetchAll<{ id: string; user_id: string | null }>((a, z) => db.from("assistant_questions").select("id,user_id").eq("org_id", orgId).gte("created_at", since).order("id").range(a, z)),
    fetchAll<{ id: number; user_id: string }>((a, z) => db.from("pdf_downloads").select("id,user_id").eq("org_id", orgId).gte("at", since).order("id").range(a, z)),
  ]);
  return new Set([...q, ...p].map((r) => r.user_id).filter((u): u is string => !!u)).size;
}

export async function orgUsageFull(orgId: string) {
  const [u, users] = await Promise.all([orgUsage(orgId), orgUsers(orgId)]);
  return { ...u, users };
}

export async function orgInvoices(orgId: string) {
  const { data, error } = await db.from("org_invoices").select("*").eq("org_id", orgId).order("period", { ascending: false }).order("created_at", { ascending: false });
  if (error) throw new Error(`Database: ${error.message}`);
  return (data ?? []).map((i) => ({ id: i.id, period: i.period.slice(0, 7), amount: i.amount, method: i.method, reference: i.reference, paidAt: i.paid_at }));
}

/* -------------------------------------------------------------- reminders */

const DAY = 86_400_000;
const dateOf = (iso: string, lang: "en" | "bn") => new Date(iso).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });

/** Mails the campus contact person 3 days and 1 day before the licence ends, once each, and tells the team so they can
 * chase the renewal. Like expireSubscriptions: each reminder is claimed with a conditional update and only the claimer
 * mails, so concurrent ticks never double-send. Inside the last day a missed 3-day reminder is skipped, not sent late.
 * Returns how many reminders were claimed. */
export async function remindOrganizations(now = new Date()): Promise<number> {
  const iso = now.toISOString();
  const { data, error } = await db
    .from("organizations")
    .select("*")
    .eq("status", "active")
    .not("contact_user_id", "is", null)
    .gte("active_until", iso)
    .lte("active_until", new Date(now.getTime() + 3 * DAY).toISOString());
  if (error) throw new Error(`Database: ${error.message}`);
  let reminded = 0;
  for (const org of data ?? []) {
    const days = Date.parse(org.active_until) - now.getTime() <= DAY ? 1 : 3;
    if (days === 1 ? org.reminded_1d_at : org.reminded_at) continue;
    const claim = days === 1 ? { reminded_1d_at: iso, reminded_at: org.reminded_at ?? iso } : { reminded_at: iso };
    const claimed = await db.from("organizations").update(claim).eq("id", org.id).is(days === 1 ? "reminded_1d_at" : "reminded_at", null).select("id");
    if (!claimed.data?.length) continue;
    reminded++;
    try {
      await mailContact(org, days);
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, org: org.public_id }, "campus licence reminder failed");
    }
    await notifyTeam(`Campus licence ending: ${org.name} (${org.public_id}) ends ${dateOf(org.active_until, "en")} (${days === 1 ? "1 day" : "3 days"} left). Follow up on the renewal.`, "payments");
  }
  return reminded;
}

async function mailContact(org: { name: string; name_bn: string; active_until: string; contact_user_id: string | null }, days: 1 | 3) {
  const [profile, contact] = await Promise.all([
    db.from("profiles").select("email, name, lang").eq("id", org.contact_user_id!).maybeSingle(),
    db.from("site_settings").select("value").eq("key", "contact").maybeSingle(),
  ]);
  if (!profile.data) return;
  const lang = profile.data.lang;
  const email = (contact.data?.value as { email?: string } | null)?.email;
  const mail = organizationReminderMail(
    { name: profile.data.name, org: (lang === "bn" && org.name_bn) || org.name, endsOn: dateOf(org.active_until, lang), url: `${env.READER_URL}/${lang ?? "bn"}/dashboard/institution`, days, ...(email ? { contactEmail: email } : {}) },
    lang,
  );
  await sendMail({ to: profile.data.email, ...mail });
}
