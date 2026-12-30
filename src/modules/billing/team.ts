import { env } from "../../config/env.js";
import { conflict, forbidden, gone, unwrap } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { sendMail } from "../../lib/mail/send.js";
import type { Lang } from "../../lib/mail/templates/layout.js";
import { teamInviteMail } from "../../lib/mail/templates/team.js";
import { db } from "../../lib/supabase.js";
import type { Tables } from "../../types/database.js";
import { subscriptionStatusOf, type PaymentRow, type SubscriptionRow } from "./shared.js";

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

/** The team whose plan a reader is on while their own is free: that plan and who pays for it. Null for everyone else, by
 * the order entitlementsOf uses (a paid plan of their own comes first). */
export async function borrowedTeamOf(user: { id: string; plan_id: string }): Promise<{ plan: string; owner: string } | null> {
  const plan = await activeTeamPlanOf(user.id);
  if (!plan) return null;
  const own = await db.from("plans").select("price_monthly").eq("id", user.plan_id).maybeSingle();
  if ((own.data?.price_monthly ?? 0) > 0) return null;
  return { plan, owner: (await teamOf(user.id))?.name ?? "" };
}

const memberOf = (m: Tables<"team_group_members">, name: string | null = null) => ({ id: m.id, email: m.invited_email, name, status: m.status, joinedAt: m.joined_at });

/** The group's subscription when it is still active, with the group; null otherwise. */
async function liveGroup(groupId: string) {
  const group = await db.from("team_groups").select("*").eq("id", groupId).maybeSingle();
  if (!group.data) return null;
  const sub = await db.from("subscriptions").select("renews_at").eq("id", group.data.subscription_id).eq("status", "active").maybeSingle();
  return sub.data ? { group: group.data, renewsAt: sub.data.renews_at } : null;
}

/** The live group this user owns, or null when they own none or its subscription has lapsed. */
async function ownedLiveGroup(userId: string) {
  const owned = await db.from("team_groups").select("id").eq("owner_id", userId).maybeSingle();
  return owned.data ? liveGroup(owned.data.id) : null;
}

/** The reader's team, as owner or active member, only while its subscription is active: a lapsed group they own
 * gives way to a team they have since joined. Never exposes tokens. */
export async function teamOf(userId: string) {
  let live = await ownedLiveGroup(userId);
  if (!live) {
    const m = await db.from("team_group_members").select("group_id").eq("user_id", userId).eq("status", "active").maybeSingle();
    live = m.data ? await liveGroup(m.data.group_id) : null;
  }
  if (!live) return null;
  const groupId = live.group.id;
  const members = unwrap(await db.from("team_group_members").select("*").eq("group_id", groupId).order("invited_at"));
  const ids = [live.group.owner_id, ...members.map((m) => m.user_id).filter((x): x is string => !!x)];
  const profiles = unwrap(await db.from("profiles").select("id, name").in("id", ids));
  const nameOf = new Map(profiles.map((p) => [p.id, p.name]));
  return {
    role: live.group.owner_id === userId ? ("owner" as const) : ("member" as const),
    name: nameOf.get(live.group.owner_id) ?? "",
    seats: live.group.seats,
    renewsAt: live.renewsAt,
    members: members.map((m) => memberOf(m, m.user_id ? (nameOf.get(m.user_id) ?? null) : null)),
  };
}

/** A user's team as the admin sees it: owner or active member, whatever the subscription's status. Never exposes tokens. */
export async function adminTeamOf(userId: string) {
  const owned = await db.from("team_groups").select("*").eq("owner_id", userId).maybeSingle();
  let group = owned.data;
  if (!group) {
    const m = await db.from("team_group_members").select("group_id").eq("user_id", userId).eq("status", "active").maybeSingle();
    if (!m.data) return null;
    group = (await db.from("team_groups").select("*").eq("id", m.data.group_id).maybeSingle()).data;
    if (!group) return null;
  }
  const [members, sub] = await Promise.all([
    db.from("team_group_members").select("*").eq("group_id", group.id).order("invited_at"),
    db.from("subscriptions").select("status").eq("id", group.subscription_id).maybeSingle(),
  ]);
  const rows = unwrap(members);
  const ids = rows.map((m) => m.user_id).filter((x): x is string => !!x);
  const profiles = ids.length ? unwrap(await db.from("profiles").select("id, name").in("id", ids)) : [];
  const nameOf = new Map(profiles.map((p) => [p.id, p.name]));
  return {
    role: group.owner_id === userId ? ("owner" as const) : ("member" as const),
    seats: group.seats,
    status: sub.data ? subscriptionStatusOf(sub.data.status) : null,
    members: rows.map((m) => ({ email: m.invited_email, name: m.user_id ? (nameOf.get(m.user_id) ?? null) : null, status: m.status })),
  };
}

/** Owner invites an address: checks capacity and duplicates, stores the row, then mails it (a mail failure never fails the invite). */
export async function inviteMember(owner: { id: string; name: string; lang: Lang }, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  const group = await db.from("team_groups").select("*").eq("owner_id", owner.id).maybeSingle();
  if (!group.data) throw forbidden("Only a team owner can invite.");
  if (!(await liveGroup(group.data.id))) throw gone("Your team plan is no longer active.");
  const ownerProfile = await db.from("profiles").select("email").eq("id", owner.id).single();
  if (ownerProfile.data?.email.toLowerCase() === email) throw conflict("That's your own address.", { email: "owner" });
  const members = unwrap(await db.from("team_group_members").select("invited_email").eq("group_id", group.data.id));
  if (members.some((m) => m.invited_email === email)) throw conflict("That address is already invited.", { email: "exists" });
  if (members.length >= group.data.seats - 1) throw conflict("Every seat is taken.", { seats: "full" });
  // Emails are stored lowercased (auth lowercases every address it takes), so an exact match is the right one
  const invitee = await db.from("profiles").select("id, lang").eq("email", email).maybeSingle();
  if (invitee.data) {
    const active = await db.from("team_group_members").select("id").eq("user_id", invitee.data.id).eq("status", "active").maybeSingle();
    if (active.data) throw conflict("That person is already in a team.", { email: "in_team" });
    // A group owner is never a member anywhere else
    if (await ownedLiveGroup(invitee.data.id)) throw conflict("That person runs their own team.", { email: "owns_team" });
  }
  const row = unwrap(await db.from("team_group_members").insert({ group_id: group.data.id, invited_email: email, token: crypto.randomUUID(), status: "invited" }).select("*").single());
  const lang = invitee.data?.lang ?? owner.lang;
  try {
    await sendMail({ to: email, ...teamInviteMail({ ownerName: owner.name, url: `${env.READER_URL}/${lang ?? "bn"}/dashboard/plan?team=${row.token}` }, lang) });
  } catch (err) {
    logger.error({ err, to: email }, "team invite mail failed");
  }
  return memberOf(row);
}

/** Owner removes an invited or active member of their own group. */
export async function removeMember(ownerId: string, memberId: string) {
  const group = await db.from("team_groups").select("id").eq("owner_id", ownerId).maybeSingle();
  if (!group.data) throw forbidden("Only a team owner can remove members.");
  unwrap(await db.from("team_group_members").delete().eq("id", memberId).eq("group_id", group.data.id).select("id").single(), "That member");
}

/** The invited person joins with the token from the mail. */
export async function acceptInvite(reader: { id: string; email: string }, token: string) {
  const invite = unwrap(await db.from("team_group_members").select("*").eq("token", token).maybeSingle(), "That invitation");
  if (invite.invited_email.toLowerCase() !== reader.email.toLowerCase()) throw conflict("This invitation is for another email address.", { email: "mismatch" });
  if (invite.status === "active" && invite.user_id === reader.id) return memberOf(invite);
  const active = await db.from("team_group_members").select("id").eq("user_id", reader.id).eq("status", "active").maybeSingle();
  if (active.data) throw conflict("You're already in a team.", { team: "joined" });
  if (await ownedLiveGroup(reader.id)) throw conflict("You run your own team, so you can't join another.", { team: "owner" });
  const live = await liveGroup(invite.group_id);
  if (!live) throw gone("This team plan is no longer active.");
  // The owner holds one seat; a group renewed at fewer seats may have more invites than room
  const { count } = await db.from("team_group_members").select("id", { count: "exact", head: true }).eq("group_id", invite.group_id).eq("status", "active");
  if ((count ?? 0) + 1 > live.group.seats - 1) throw conflict("Every seat on this team is taken.", { seats: "full" });
  const joined = unwrap(await db.from("team_group_members").update({ user_id: reader.id, status: "active", joined_at: new Date().toISOString() }).eq("id", invite.id).eq("status", "invited").select("*").single());
  return memberOf(joined);
}
