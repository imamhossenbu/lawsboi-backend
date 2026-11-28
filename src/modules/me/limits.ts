import { dayStart, entitlementsOf } from "../../lib/entitlements.js";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { usage } from "../assistant/service.js";
import { ALLOWANCE, monthStart } from "../catalogue/access.service.js";

/** The dashboard meters, counted the way the enforcing services count so they never disagree with the wall. */
export async function limitsOf(userId: string) {
  const day = dayStart();
  const [questions, e, pdfRows, caseRows] = await Promise.all([
    usage(userId),
    entitlementsOf(userId),
    db.from("pdf_downloads").select("kind,slug").eq("user_id", userId).gte("at", day.toISOString()),
    db.from("reading_access").select("item").eq("user_id", userId).eq("kind", "judgment").gte("at", monthStart()).limit(20_000),
  ]);
  const pdfs = { used: new Set(unwrap(pdfRows).map((r) => `${r.kind}:${r.slug}`)).size, limit: e.dailyPdfs, resetsAt: questions.resetsAt };

  // Students: national cases against their allowance; free: the teaser, national and international together; paid: no meter
  const student = e.paid && e.monthlyCaseAllowance !== null;
  const limit = student ? e.monthlyCaseAllowance : e.paid ? null : ALLOWANCE.free.judgment;
  let cases = null;
  if (limit !== null) {
    const items = new Set(unwrap(caseRows).map((r) => r.item).filter((i) => !student || !i.startsWith("intl:")));
    const now = new Date(monthStart());
    cases = { used: items.size, limit, resetsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString() };
  }
  return { questions, pdfs, cases };
}
