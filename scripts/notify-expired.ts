import { env } from "../src/config/env.js";
import { db } from "../src/lib/supabase.js";
import { sendMail } from "../src/lib/mail/send.js";
import { subscriptionNoticeMail } from "../src/lib/mail/templates/subscription.js";

// One-off, run by the owner FROM THE BRANCH after the migrations and BEFORE the API is merged or deployed (the expiry job
// must not be live anywhere first): every active subscriber whose renewal date has
// already passed is told the expiry rule takes effect 7 days from now, and their renews_at moves to that date so
// the job doesn't cut them off unannounced. Safe to re-run: a bumped row is no longer in the past, so it is skipped.
//   npx tsx --env-file=.env scripts/notify-expired.ts

const now = new Date();
const effective = new Date(now.getTime() + 7 * 86_400_000);
const { data, error } = await db.from("subscriptions").select("id, plan_id, user_id").eq("status", "active").lt("renews_at", now.toISOString());
if (error) throw new Error(error.message);

let done = 0;
for (const sub of data ?? []) {
  // Move the date first, conditionally, so a concurrent or repeated run can't mail the same person twice
  const bumped = await db.from("subscriptions").update({ renews_at: effective.toISOString() }).eq("id", sub.id).lt("renews_at", now.toISOString()).select("id");
  if (!bumped.data?.length) continue;
  const [profile, plan] = await Promise.all([
    db.from("profiles").select("email, name, lang").eq("id", sub.user_id).maybeSingle(),
    db.from("plans").select("name, name_bn").eq("id", sub.plan_id).maybeSingle(),
  ]);
  if (!profile.data) continue;
  const { email, name, lang } = profile.data;
  const date = effective.toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
  const mail = subscriptionNoticeMail({ name, plan: (lang === "bn" && plan.data?.name_bn) || plan.data?.name || sub.plan_id, renewsOn: date, url: `${env.READER_URL}/${lang ?? "bn"}/pricing` }, lang);
  const result = await sendMail({ to: email, ...mail });
  console.log(`${email}: ${result}`);
  done++;
}
console.log(`${done} subscriber(s) notified; expiry takes effect ${effective.toISOString().slice(0, 10)}.`);
