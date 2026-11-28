import { button, escape, fill, footnote, layout, row, type Lang } from "./layout.js";

const copy = {
  en: {
    subject: "{owner} invited you to their Lawsboi team",
    intro: "Hello, {owner} invited you to join their Lawsboi team plan. Accept the invitation to get the team plan's limits on your account.",
    button: "Accept invitation",
    footer: "Sign in with this email address to accept. If you don't know {owner}, you can ignore this message.",
  },
  bn: {
    subject: "{owner} আপনাকে তাঁর Lawsboi টিমে আমন্ত্রণ জানিয়েছেন",
    intro: "{owner} আপনাকে তাঁর Lawsboi টিম প্ল্যানে যোগ দিতে আমন্ত্রণ জানিয়েছেন। আমন্ত্রণ গ্রহণ করলে আপনার অ্যাকাউন্টে টিম প্ল্যানের সুবিধা মিলবে।",
    button: "আমন্ত্রণ গ্রহণ করুন",
    footer: "গ্রহণ করতে এই ইমেইল ঠিকানা দিয়ে সাইন ইন করুন। {owner}-কে না চিনলে এই বার্তা উপেক্ষা করুন।",
  },
} satisfies Record<Lang, Record<string, string>>;

/** To the invited address: who invited them and the link that accepts. */
export function teamInviteMail(i: { ownerName: string; url: string }, lang: Lang) {
  const m = copy[lang];
  const v = { owner: i.ownerName };
  const subject = fill(m.subject, v);
  const intro = fill(m.intro, v);
  const footer = fill(m.footer, v);
  const text = `${intro}\n\n${i.url}\n\n${footer}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.button) + footnote(footer)) };
}
