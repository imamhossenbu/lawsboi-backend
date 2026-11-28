import { db } from "../../lib/supabase.js";
import { logger } from "../../lib/logger.js";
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
