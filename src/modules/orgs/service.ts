import { db } from "../../lib/supabase.js";
import { logger } from "../../lib/logger.js";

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
    const { data: id, error } = await db.rpc("org_for_ip", { ip });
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
