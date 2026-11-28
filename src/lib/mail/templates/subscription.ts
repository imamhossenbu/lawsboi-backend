import { button, escape, fill, footnote, layout, row, type Lang } from "./layout.js";

const copy = {
  en: {
    soonSubject: "Your {plan} plan ends in {days} days",
    tomorrowSubject: "Your {plan} plan ends tomorrow",
    soonIntro: "Hello {name}, your {plan} plan ends on {date}. After that your account goes back to the free plan.",
    soonButton: "Renew now",
    soonFooter: "Send a new payment before {date} to keep your plan without a gap.",
    endedSubject: "Your {plan} plan has ended",
    endedIntro: "Hello {name}, your {plan} plan ended on {date} and your account is now on the free plan.",
    endedButton: "Renew your plan",
    endedFooter: "Your saved items are safe. Renew any time to get your plan back.",
    noticeSubject: "Your {plan} plan: new renewal rule from {date}",
    noticeIntro: "Hello {name}, plans now end on their renewal date. Your {plan} plan was past its date, so it keeps working until {date}. From {date} the expiry rule takes effect and your account returns to the free plan unless you renew.",
    noticeButton: "Renew your plan",
    noticeFooter: "Send a new payment before {date} to keep your plan.",
  },
  bn: {
    soonSubject: "আপনার {plan} প্ল্যান {days} দিনের মধ্যে শেষ হচ্ছে",
    tomorrowSubject: "আপনার {plan} প্ল্যান আগামীকাল শেষ হচ্ছে",
    soonIntro: "{name}, আপনার {plan} প্ল্যান {date} তারিখে শেষ হবে। এরপর আপনার অ্যাকাউন্ট ফ্রি প্ল্যানে ফিরে যাবে।",
    soonButton: "এখনই নবায়ন করুন",
    soonFooter: "বিরতি ছাড়া প্ল্যান রাখতে {date}-এর আগে নতুন পেমেন্ট পাঠান।",
    endedSubject: "আপনার {plan} প্ল্যান শেষ হয়েছে",
    endedIntro: "{name}, আপনার {plan} প্ল্যান {date} তারিখে শেষ হয়েছে এবং অ্যাকাউন্ট এখন ফ্রি প্ল্যানে আছে।",
    endedButton: "প্ল্যান নবায়ন করুন",
    endedFooter: "আপনার সংরক্ষিত আইটেমগুলো নিরাপদ আছে। যেকোনো সময় নবায়ন করে প্ল্যান ফিরে পান।",
    noticeSubject: "আপনার {plan} প্ল্যান: {date} থেকে নতুন নবায়ন নিয়ম",
    noticeIntro: "{name}, এখন থেকে প্ল্যান নবায়নের তারিখেই শেষ হয়। আপনার {plan} প্ল্যানের তারিখ পেরিয়ে গিয়েছিল, তাই এটি {date} পর্যন্ত চলবে। {date} থেকে মেয়াদের নিয়ম কার্যকর হবে এবং নবায়ন না করলে অ্যাকাউন্ট ফ্রি প্ল্যানে ফিরে যাবে।",
    noticeButton: "প্ল্যান নবায়ন করুন",
    noticeFooter: "প্ল্যান রাখতে {date}-এর আগে নতুন পেমেন্ট পাঠান।",
  },
} satisfies Record<Lang, Record<string, string>>;

interface Input {
  name: string;
  plan: string;
  /** The renewal date, already written out for the reader. */
  renewsOn: string;
  url: string;
}

/** To the reader a few days before the plan ends: 3 days, or 1 for "tomorrow". */
export function subscriptionReminderMail(i: Input & { days: 1 | 3 }, lang: Lang) {
  const m = copy[lang];
  const v = { name: i.name, plan: i.plan, date: i.renewsOn, days: String(i.days) };
  const subject = fill(i.days === 1 ? m.tomorrowSubject : m.soonSubject, v);
  const intro = fill(m.soonIntro, v);
  const footer = fill(m.soonFooter, v);
  const text = `${intro}\n\n${i.url}\n\n${footer}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.soonButton) + footnote(footer)) };
}

/** To the reader when the plan has just ended. */
export function subscriptionExpiredMail(i: Input, lang: Lang) {
  const m = copy[lang];
  const v = { name: i.name, plan: i.plan, date: i.renewsOn };
  const subject = fill(m.endedSubject, v);
  const intro = fill(m.endedIntro, v);
  const text = `${intro}\n\n${i.url}\n\n${m.endedFooter}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.endedButton) + footnote(m.endedFooter)) };
}

/** The launch notice: sent once to a subscriber already past their date, whose date moves to {renewsOn}. */
export function subscriptionNoticeMail(i: Input, lang: Lang) {
  const m = copy[lang];
  const v = { name: i.name, plan: i.plan, date: i.renewsOn };
  const subject = fill(m.noticeSubject, v);
  const intro = fill(m.noticeIntro, v);
  const footer = fill(m.noticeFooter, v);
  const text = `${intro}\n\n${i.url}\n\n${footer}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.noticeButton) + footnote(footer)) };
}
