import { dayStart, entitlementsOf } from "../../lib/entitlements.js";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { orgUsage } from "../orgs/service.js";

export interface PdfAllowance {
  allowed: boolean;
  used: number;
  limit: number;
  /** The campus whose monthly pool this download counts on; null when it's the reader's own daily allowance */
  orgId: string | null;
}

/** Meters PDFs by distinct document per Dhaka day: a document already downloaded today is free to fetch again, on
 * whichever meter counted it. On a licensed campus the org's monthly pool pays first; once it's spent, the reader's own
 * plan applies. Records the download itself when it's new and allowed. */
export async function checkPdfAllowance(userId: string, kind: "law" | "judgment", slug: string, ip?: string | null): Promise<PdfAllowance> {
  const [{ dailyPdfs, org }, today] = await Promise.all([
    entitlementsOf(userId, ip),
    db.from("pdf_downloads").select("kind,slug,org_id").eq("user_id", userId).gte("at", dayStart().toISOString()),
  ]);
  const rows = unwrap(today);
  const key = `${kind}:${slug}`;
  const own = new Set(rows.filter((r) => r.org_id === null).map((r) => `${r.kind}:${r.slug}`));
  const counted = rows.find((r) => `${r.kind}:${r.slug}` === key);

  if (counted) {
    // Free again; the numbers shown are the pool's when it counted it and the reader is still on that campus
    if (org && counted.org_id === org.id) return { allowed: true, used: (await orgUsage(org.id)).pdfs, limit: org.monthlyPdfs, orgId: org.id };
    return { allowed: true, used: own.size, limit: dailyPdfs, orgId: null };
  }

  if (org) {
    const used = (await orgUsage(org.id)).pdfs;
    if (used < org.monthlyPdfs) {
      await record(userId, kind, slug, org.id);
      return { allowed: true, used: used + 1, limit: org.monthlyPdfs, orgId: org.id };
    }
  }
  if (own.size >= dailyPdfs) return { allowed: false, used: own.size, limit: dailyPdfs, orgId: null };
  await record(userId, kind, slug, null);
  return { allowed: true, used: own.size + 1, limit: dailyPdfs, orgId: null };
}

async function record(userId: string, kind: string, slug: string, orgId: string | null) {
  const { error } = await db.from("pdf_downloads").insert({ user_id: userId, kind, slug, org_id: orgId });
  if (error) throw new Error(`Database: ${error.message}`);
}
