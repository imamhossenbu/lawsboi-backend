import { button, escape, fill, footnote, layout, row, type Lang } from "./layout.js";

// The team's answer to a student verification.

const copy = {
  en: {
    approvedSubject: "You're verified as a student on Lawsboi",
    approvedIntro: "Hello {name}, your student verification is approved. You can now take the Students plan.",
    approvedButton: "Choose the Students plan",
    rejectedSubject: "We couldn't verify you as a student",
    rejectedIntro: "Hello {name}, we couldn't approve your student verification: {reason}",
    rejectedButton: "Try again",
    rejectedFooter: "You can send it again with a clearer document. No university email? Write to us from Help → Support and we'll help.",
    reasons: {
      name_mismatch: "the name on your document doesn't match your account.",
      unclear_document: "the document wasn't clear enough to read.",
      not_student: "the document doesn't show that you are a current student.",
      expired: "the document has expired.",
      other: "it didn't meet our requirements.",
    },
  },
  bn: {
    approvedSubject: "Lawsboi-তে আপনি শিক্ষার্থী হিসেবে যাচাইকৃত",
    approvedIntro: "{name}, আপনার শিক্ষার্থী যাচাই অনুমোদিত হয়েছে। এখন আপনি স্টুডেন্টস প্ল্যান নিতে পারবেন।",
    approvedButton: "স্টুডেন্টস প্ল্যান নিন",
    rejectedSubject: "আপনাকে শিক্ষার্থী হিসেবে যাচাই করা যায়নি",
    rejectedIntro: "{name}, আপনার শিক্ষার্থী যাচাই অনুমোদন করা যায়নি: {reason}",
    rejectedButton: "আবার চেষ্টা করুন",
    rejectedFooter: "আরও পরিষ্কার ডকুমেন্ট দিয়ে আবার পাঠাতে পারেন। বিশ্ববিদ্যালয়ের ইমেইল নেই? সাহায্য → সাপোর্ট থেকে আমাদের লিখুন, আমরা সাহায্য করব।",
    reasons: {
      name_mismatch: "ডকুমেন্টের নাম আপনার অ্যাকাউন্টের নামের সাথে মেলেনি।",
      unclear_document: "ডকুমেন্টটি পড়ার মতো যথেষ্ট পরিষ্কার ছিল না।",
      not_student: "ডকুমেন্টে আপনি বর্তমান শিক্ষার্থী তা বোঝা যায়নি।",
      expired: "ডকুমেন্টটির মেয়াদ শেষ হয়ে গেছে।",
      other: "এটি আমাদের শর্ত পূরণ করেনি।",
    },
  },
} as const;

export type StudentRejectReason = keyof (typeof copy)["en"]["reasons"];

export function studentOutcomeMail(i: { name: string; url: string; outcome: "approved" | "rejected"; reason?: StudentRejectReason | null; note?: string }, lang: Lang) {
  const m = copy[lang];
  if (i.outcome === "approved") {
    const intro = fill(m.approvedIntro, { name: i.name });
    return { subject: m.approvedSubject, text: `${intro}\n\n${i.url}\n\n— Lawsboi`, html: layout(lang, row(escape(intro)) + button(i.url, m.approvedButton)) };
  }
  const intro = fill(m.rejectedIntro, { name: i.name, reason: m.reasons[i.reason ?? "other"] });
  const extra = i.note ? `\n${i.note}` : "";
  return {
    subject: m.rejectedSubject,
    text: `${intro}${extra}\n\n${m.rejectedFooter}\n\n${i.url}\n\n— Lawsboi`,
    html: layout(lang, row(escape(intro + extra)) + button(i.url, m.rejectedButton) + footnote(m.rejectedFooter)),
  };
}

export const studentReasonText = (reason: StudentRejectReason | null | undefined) => ({ en: copy.en.reasons[reason ?? "other"], bn: copy.bn.reasons[reason ?? "other"] });
