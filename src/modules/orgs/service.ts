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
