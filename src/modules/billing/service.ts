import { env } from "../../config/env.js";
import { badRequest, conflict, notFound, unwrap } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { sendMail } from "../../lib/mail/send.js";
import { subscriptionExpiredMail, subscriptionReminderMail } from "../../lib/mail/templates/subscription.js";
import { db } from "../../lib/supabase.js";
import { ensureTeamGroup } from "./team.js";
import { reviewVerificationOf } from "./verification.js";
import { markQuotePaid, quoteForCheckout } from "./quotes.js";
import type { Tables } from "../../types/database.js";
import {
  assertSellable,
  isTrxId,
  normalizeTrxId,
  planOf,
  priceOf,
  renewalAfter,
  MAX_MONTHS,
  type ApiPlan,
  type Cycle,
  type Method,
  type PaymentRow,
  type PlanRow,
  type SubscriptionRow,
} from "./shared.js";

// What happens to money: a reader submits a wallet transaction id, the team verifies it and the plan switches on.
// Both routers call these so the rules live once.

type ProfileRow = Tables<"profiles">;

/* ------------------------------------------------------------------ plans */

export async function listPlans(onlyActive: boolean): Promise<ApiPlan[]> {
  let query = db.from("plans").select("*").order("sort_order").order("created_at");
  if (onlyActive) query = query.eq("active", true);
  const [plans, counts] = await Promise.all([query, db.rpc("plan_subscriber_counts")]);
  const byPlan = new Map((counts.data ?? []).map((c) => [c.plan_id, { subscribers: Number(c.subscribers), yearlySubscribers: Number(c.yearly_subscribers) }]));
  return unwrap(plans).map((p) => planOf(p, byPlan.get(p.id)));
}

export async function findPlan(id: string): Promise<PlanRow> {
  return unwrap(await db.from("plans").select("*").eq("id", id).maybeSingle(), "That plan");
}

/** The pricing page's comparison matrix, kept in site_settings so the team can change it. */
export async function featureMatrix() {
  const { data } = await db.from("site_settings").select("value").eq("key", "feature_matrix").maybeSingle();
  return Array.isArray(data?.value) ? data.value : [];
}

/* --------------------------------------------------------------- checkout */

export interface CheckoutInput {
  plan: string;
  cycle: Cycle;
  method: Method;
  trxId: string;
  /** Team plans only: how many seats the payment buys. */
  seats?: number;
  /** Monthly cycle only: how many months the payment buys at once (default 1). */
  months?: number;
  /** Paying an invoice the team sent first (QUO-000001): it fixes the plan, cycle, months, seats and amount. */
  quote?: string;
}

/** The reader paid into a wallet and typed the transaction id: an awaiting payment for the team to verify. */
export async function submitPayment(user: ProfileRow, input: CheckoutInput): Promise<PaymentRow> {
  // Paying an invoice the team sent first: its plan, cycle, months, seats and amount are the ones fixed on it
  const quote = input.quote ? await quoteForCheckout(input.quote, user.id) : null;
  if (quote) input = { ...input, plan: quote.plan_id, cycle: quote.cycle, months: quote.months, seats: quote.seats ?? undefined };
  const plan = quote ? await findPlan(quote.plan_id) : assertSellable(await db.from("plans").select("*").eq("id", input.plan).maybeSingle().then((r) => r.data), input.cycle);
  // A team plan is bought per seat; a personal plan has no seats to count
  if (plan.kind === "team" && input.seats === undefined) throw badRequest("Choose how many seats.", { seats: "required" });
  if (plan.kind !== "team" && input.seats !== undefined) throw badRequest("Seats only apply to a team plan.", { seats: "unexpected" });
  const seats = plan.kind === "team" ? input.seats! : null;
  const months = input.months ?? 1;
  if (input.cycle === "yearly" && months !== 1) throw badRequest("A yearly plan is bought one year at a time.", { months: "unexpected" });
  if (!Number.isInteger(months) || months < 1 || months > MAX_MONTHS) throw badRequest(`Choose between 1 and ${MAX_MONTHS} months.`, { months: "range" });
  if (seats !== null) {
    // Nobody is owner and member at once: an active member of someone else's team can't start their own
    const joined = await db.from("team_group_members").select("group_id, team_groups!inner(owner_id)").eq("user_id", user.id).eq("status", "active").neq("team_groups.owner_id", user.id).limit(1);
    if (joined.data?.length) throw badRequest("You're already a member of a team. Leave it before buying a team plan.", { plan: "in_team" });
    // A renewal reuses the owner's group: it can't buy fewer seats than the owner plus everyone already in or invited
    const group = await db.from("team_groups").select("id").eq("owner_id", user.id).maybeSingle();
    if (group.data) {
      const { count } = await db.from("team_group_members").select("id", { count: "exact", head: true }).eq("group_id", group.data.id);
      if (seats < (count ?? 0) + 1) throw badRequest("Your team has more people than that. Remove someone first, or keep more seats.", { seats: "below_members" });
    }
  }
  const wallet = await db.from("wallet_accounts").select("*").eq("method", input.method).maybeSingle();
  if (!wallet.data?.enabled) throw badRequest("That payment method isn't available right now.", { method: "unavailable" });
  if (!isTrxId(input.method, input.trxId)) throw badRequest("That doesn't look like a transaction id from that wallet.", { trxId: "shape" });
  const trxId = normalizeTrxId(input.trxId);

  const duplicate = await db.from("payments").select("id").eq("method", input.method).eq("trx_id", trxId).maybeSingle();
  if (duplicate.data) throw conflict("That transaction id has already been submitted.", { trxId: "duplicate" });
  const pending = await db.from("payments").select("id").eq("user_id", user.id).eq("status", "awaiting").maybeSingle();
  if (pending.data) throw conflict("A payment of yours is still being checked. Wait for it before sending another.", { trxId: "pending" });

  return unwrap(
    await db
      .from("payments")
      .insert({ user_id: user.id, plan_id: plan.id, cycle: input.cycle, amount: quote ? quote.amount : priceOf(plan, input.cycle) * months * (seats ?? 1), months, seats, method: input.method, trx_id: trxId, quote_id: quote?.id ?? null })
      .select("*")
      .single(),
  );
}

/* ------------------------------------------------------------ verification */

export async function findPayment(publicId: string): Promise<PaymentRow> {
  return unwrap(await db.from("payments").select("*").eq("public_id", publicId).maybeSingle(), "That payment");
}

export async function currentSubscription(userId: string): Promise<SubscriptionRow | null> {
  const { data } = await db.from("subscriptions").select("*").eq("user_id", userId).eq("status", "active").order("started_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}

/** The money is there: the subscription starts (or, on the same plan, runs on from its renewal date), and the
 * reader's plan switches at once. */
export async function verifyPayment(payment: PaymentRow, reviewerId: string | null): Promise<PaymentRow> {
  if (payment.status !== "awaiting") throw conflict("That payment has already been reviewed.");
  // Checked before any write: a half-verified payment would leave a live subscription behind an awaiting payment
  const plan = await findPlan(payment.plan_id);
  if (plan.kind === "team" && payment.seats == null) throw conflict("That team payment has no seat count, so it can't be verified.");
  const now = new Date();
  const current = await currentSubscription(payment.user_id);
  let subscription: SubscriptionRow;
  // The subscription keeps the price of one cycle (revenue counts it per month); the payment keeps the whole sum
  const months = payment.months ?? 1;
  const perCycle = Math.round(payment.amount / months);
  // An upgrade invoice already took the unused part of the current plan off its price: it starts afresh, never runs on
  const upgrade = payment.quote_id ? ((await db.from("payment_quotes").select("credit").eq("id", payment.quote_id).maybeSingle()).data?.credit ?? 0) > 0 : false;
  if (!upgrade && current && current.plan_id === payment.plan_id && current.cycle === payment.cycle) {
    // A renewal: run on from the later of now and the old renewal date
    const from = current.renews_at && Date.parse(current.renews_at) > now.getTime() ? new Date(current.renews_at) : now;
    subscription = unwrap(await db.from("subscriptions").update({ renews_at: renewalAfter(from, payment.cycle, months).toISOString(), amount: perCycle, reminded_at: null, reminded_1d_at: null }).eq("id", current.id).select("*").single());
  } else {
    if (current) await db.from("subscriptions").update({ status: "canceled", canceled_at: now.toISOString(), renews_at: null }).eq("id", current.id);
    subscription = unwrap(
      await db
        .from("subscriptions")
        .insert({ user_id: payment.user_id, plan_id: payment.plan_id, cycle: payment.cycle, amount: perCycle, started_at: now.toISOString(), renews_at: renewalAfter(now, payment.cycle, months).toISOString() })
        .select("*")
        .single(),
    );
  }
  if (plan.kind === "team") await ensureTeamGroup({ ...payment, seats: payment.seats! }, subscription); // seats checked above
  await db.from("profiles").update({ plan_id: payment.plan_id, cycle: payment.cycle }).eq("id", payment.user_id);
  await reviewVerificationOf(payment.id, reviewerId, "approved");
  await markQuotePaid(payment);
  return unwrap(
    await db
      .from("payments")
      .update({ status: "verified", reviewed_at: now.toISOString(), reviewed_by: reviewerId, subscription_id: subscription.id })
      .eq("id", payment.id)
      .select("*")
      .single(),
  );
}

export async function rejectPayment(payment: PaymentRow, reviewerId: string, reason: PaymentRow["reason"]): Promise<PaymentRow> {
  if (payment.status !== "awaiting") throw conflict("That payment has already been reviewed.");
  await reviewVerificationOf(payment.id, reviewerId, "rejected");
  return unwrap(
    await db.from("payments").update({ status: "rejected", reason, reviewed_at: new Date().toISOString(), reviewed_by: reviewerId }).eq("id", payment.id).select("*").single(),
  );
}

/** Money back: the subscription it paid for ends, and a reader left without one goes back to the default plan. */
export async function refundPayment(payment: PaymentRow): Promise<PaymentRow> {
  if (payment.status !== "verified") throw conflict("Only verified payments can be refunded.");
  const now = new Date().toISOString();
  if (payment.subscription_id) {
    await db.from("subscriptions").update({ status: "canceled", canceled_at: now, renews_at: null }).eq("id", payment.subscription_id).eq("status", "active");
    const remaining = await currentSubscription(payment.user_id);
    if (!remaining) {
      const fallback = await db.from("plans").select("id").eq("is_default", true).maybeSingle();
      await db.from("profiles").update({ plan_id: fallback.data?.id ?? "free", cycle: null }).eq("id", payment.user_id);
    }
  }
  return unwrap(await db.from("payments").update({ status: "refunded", refunded_at: now }).eq("id", payment.id).select("*").single());
}

export async function findSubscription(publicId: string): Promise<SubscriptionRow> {
  return unwrap(await db.from("subscriptions").select("*").eq("public_id", publicId).maybeSingle(), "That subscription");
}

export async function setAutoRenew(subscription: SubscriptionRow, autoRenew: boolean): Promise<SubscriptionRow> {
  if (subscription.status === "canceled" || subscription.status === "expired") throw notFound("An active subscription");
  return unwrap(await db.from("subscriptions").update({ auto_renew: autoRenew }).eq("id", subscription.id).select("*").single());
}

/* ----------------------------------------------------------------- expiry */

const DAY = 86_400_000;
const dateOf = (iso: string, lang: "en" | "bn") => new Date(iso).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });

/** A subscription stops working the moment its own renewal date passes (no grace, whatever auto-renew says:
 * payments are manual). Run from the cron tick, so it is cheap and safe to repeat: each status change and each
 * reminder is claimed with a conditional update, and only the claimer mails. Also sends the 3-day and 1-day
 * reminders, once each. */
export async function expireSubscriptions(now = new Date()): Promise<{ expired: number; reminded: number }> {
  const iso = now.toISOString();
  const expired = unwrap(await db.from("subscriptions").update({ status: "expired", canceled_at: iso }).eq("status", "active").lt("renews_at", iso).select("*"));
  const fallback = expired.length ? ((await db.from("plans").select("id").eq("is_default", true).maybeSingle()).data?.id ?? "free") : "free";
  for (const sub of expired) {
    if (!(await currentSubscription(sub.user_id))) {
      const { error } = await db.from("profiles").update({ plan_id: fallback, cycle: null }).eq("id", sub.user_id);
      if (error) logger.error({ err: error, userId: sub.user_id }, "expired subscriber left on a paid plan");
    }
    await mailSubscriber(sub, (i, lang) => subscriptionExpiredMail(i, lang));
  }

  const soon = unwrap(await db.from("subscriptions").select("*").eq("status", "active").gte("renews_at", iso).lte("renews_at", new Date(now.getTime() + 3 * DAY).toISOString()));
  let reminded = 0;
  for (const sub of soon) {
    const days = Date.parse(sub.renews_at!) - now.getTime() <= DAY ? 1 : 3;
    if (days === 1 ? sub.reminded_1d_at : sub.reminded_at) continue;
    // Inside the last day a missed 3-day reminder is skipped, not sent late
    const claim = days === 1 ? { reminded_1d_at: iso, reminded_at: sub.reminded_at ?? iso } : { reminded_at: iso };
    const claimed = await db.from("subscriptions").update(claim).eq("id", sub.id).is(days === 1 ? "reminded_1d_at" : "reminded_at", null).select("id");
    if (!claimed.data?.length) continue;
    reminded++;
    await mailSubscriber(sub, (i, lang) => subscriptionReminderMail({ ...i, days }, lang));
  }
  return { expired: expired.length, reminded };
}

async function mailSubscriber(sub: SubscriptionRow, build: (i: { name: string; plan: string; renewsOn: string; url: string }, lang: "en" | "bn") => { subject: string; text: string; html: string }) {
  const [profile, plan] = await Promise.all([
    db.from("profiles").select("email, name, lang").eq("id", sub.user_id).maybeSingle(),
    db.from("plans").select("name, name_bn").eq("id", sub.plan_id).maybeSingle(),
  ]);
  if (!profile.data) return;
  const lang = profile.data.lang;
  const mail = build({ name: profile.data.name, plan: (lang === "bn" && plan.data?.name_bn) || plan.data?.name || sub.plan_id, renewsOn: dateOf(sub.renews_at!, lang), url: `${env.READER_URL}/${lang ?? "bn"}/pricing` }, lang);
  await sendMail({ to: profile.data.email, ...mail });
}
