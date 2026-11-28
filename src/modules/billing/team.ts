import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import type { PaymentRow, SubscriptionRow } from "./shared.js";

// Team groups: one verified team payment makes (or renews) the owner's group; members borrow its plan.
// Not to be confused with `team_members`, the site staff table.

/** Creates the owner's group, or on a renewal points the same group at the new subscription with the new seat count. */
export async function ensureTeamGroup(payment: PaymentRow & { seats: number }, subscription: SubscriptionRow): Promise<void> {
  const { seats } = payment;
  unwrap(await db.from("subscriptions").update({ seats }).eq("id", subscription.id).select("id").single());
  unwrap(await db.from("team_groups").upsert({ owner_id: payment.user_id, seats, subscription_id: subscription.id }, { onConflict: "owner_id" }).select("id").single());
}

/** The plan id of the team the user is an active member of, or null when they have none or the team's subscription has lapsed. */
export async function activeTeamPlanOf(userId: string): Promise<string | null> {
  const member = await db.from("team_group_members").select("group_id").eq("user_id", userId).eq("status", "active").maybeSingle();
  if (!member.data) return null;
  const group = await db.from("team_groups").select("subscription_id").eq("id", member.data.group_id).maybeSingle();
  if (!group.data) return null;
  const sub = await db.from("subscriptions").select("plan_id").eq("id", group.data.subscription_id).eq("status", "active").maybeSingle();
  return sub.data?.plan_id ?? null;
}
