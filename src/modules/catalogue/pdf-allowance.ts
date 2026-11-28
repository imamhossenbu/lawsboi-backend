import { dayStart, entitlementsOf } from "../../lib/entitlements.js";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";

/** Meters PDFs by distinct document per Dhaka day: a document already downloaded today is free to fetch again.
 * Records the download itself when it's new and within the plan's daily limit. */
export async function checkPdfAllowance(userId: string, kind: "law" | "judgment", slug: string) {
  const [{ dailyPdfs: limit }, today] = await Promise.all([
    entitlementsOf(userId),
    db.from("pdf_downloads").select("kind,slug").eq("user_id", userId).gte("at", dayStart().toISOString()),
  ]);
  const rows = unwrap(today);
  const used = new Set(rows.map((r) => `${r.kind}:${r.slug}`));
  if (used.has(`${kind}:${slug}`)) return { allowed: true, used: used.size, limit };
  if (used.size >= limit) return { allowed: false, used: used.size, limit };
  const { error } = await db.from("pdf_downloads").insert({ user_id: userId, kind, slug });
  if (error) throw new Error(`Database: ${error.message}`);
  return { allowed: true, used: used.size + 1, limit };
}
