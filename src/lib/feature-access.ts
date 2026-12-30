import { entitlementsOf } from "./entitlements.js";
import { db } from "./supabase.js";

/** Does this reader's plan have a feature the team switches by plan (feature_flags, admin → Feature flags)? Staff have
 * Pro's plan, and a licensed campus the full paid access it is sold with. Off, or a plan without it, is no. */
export async function hasFeature(userId: string, ip: string | null, id: string): Promise<boolean> {
  const [{ data: flag }, plan] = await Promise.all([db.from("feature_flags").select("enabled,access").eq("id", id).maybeSingle(), entitlementsOf(userId, ip)]);
  if (!flag?.enabled) return false;
  const access = (flag.access ?? {}) as Record<string, string>;
  return plan.kind === "university" || access[plan.planId] === "full";
}
