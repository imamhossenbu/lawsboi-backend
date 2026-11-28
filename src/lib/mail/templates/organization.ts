import { button, escape, fill, footnote, layout, row, type Lang } from "./layout.js";

const copy = {
  en: {
    soonSubject: "Your Lawsboi campus licence ends in {days} days",
    tomorrowSubject: "Your Lawsboi campus licence ends tomorrow",
    intro: "Hello {name}, the Lawsboi campus licence for {org} ends on {date}. After that date campus access stops unless the licence is renewed.",
    button: "Open your institution page",
    footer: "To renew, please contact Lawsboi{contact} before {date}.",
    invoiceSubject: "Your Lawsboi campus licence invoice for {month}",
    invoiceIntro: "Hello {name}, the invoice for {org}'s Lawsboi campus licence for {month} is attached. Amount: ৳{amount}.",
    invoiceButton: "Open your institution page",
    invoiceFooter: "Thank you for choosing Lawsboi.",
  },
  bn: {
    soonSubject: "আপনার Lawsboi ক্যাম্পাস লাইসেন্স {days} দিনের মধ্যে শেষ হচ্ছে",
    tomorrowSubject: "আপনার Lawsboi ক্যাম্পাস লাইসেন্স আগামীকাল শেষ হচ্ছে",
    intro: "{name}, {org}-এর Lawsboi ক্যাম্পাস লাইসেন্স {date} তারিখে শেষ হবে। নবায়ন না করলে ওই তারিখের পর ক্যাম্পাসের অ্যাক্সেস বন্ধ হয়ে যাবে।",
    button: "আপনার প্রতিষ্ঠানের পাতা খুলুন",
    footer: "নবায়ন করতে {date}-এর আগে অনুগ্রহ করে Lawsboi-এর সাথে যোগাযোগ করুন{contact}।",
    invoiceSubject: "{month} মাসের আপনার Lawsboi ক্যাম্পাস লাইসেন্স ইনভয়েস",
    invoiceIntro: "{name}, {org}-এর Lawsboi ক্যাম্পাস লাইসেন্সের {month} মাসের ইনভয়েস সংযুক্ত করা হলো। পরিমাণ: ৳{amount}।",
    invoiceButton: "আপনার প্রতিষ্ঠানের পাতা খুলুন",
    invoiceFooter: "Lawsboi বেছে নেওয়ার জন্য ধন্যবাদ।",
  },
} satisfies Record<Lang, Record<string, string>>;

interface Input {
  name: string;
  /** The university's name in the reader's language. */
  org: string;
  /** The end date, already written out for the reader (Dhaka). */
  endsOn: string;
  url: string;
  /** Lawsboi's contact email from the site settings, when there is one. */
  contactEmail?: string;
  days: 1 | 3;
}

/** To the campus contact person a few days before the licence ends: 3 days, or 1 for "tomorrow". */
export function organizationReminderMail(i: Input, lang: Lang) {
  const m = copy[lang];
  const contact = i.contactEmail ? (lang === "bn" ? ` (${i.contactEmail})` : ` at ${i.contactEmail}`) : "";
  const v = { name: i.name, org: i.org, date: i.endsOn, days: String(i.days), contact };
  const subject = fill(i.days === 1 ? m.tomorrowSubject : m.soonSubject, v);
  const intro = fill(m.intro, v);
  const footer = fill(m.footer, v);
  const text = `${intro}\n\n${i.url}\n\n${footer}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.button) + footnote(footer)) };
}

interface InvoiceInput {
  name: string;
  org: string;
  /** The month the invoice covers, already written out for the reader. */
  month: string;
  /** The amount, already formatted for the reader. */
  amount: string;
  url: string;
}

/** To the campus contact person when the team records an invoice; the PDF is attached by the sender. */
export function organizationInvoiceMail(i: InvoiceInput, lang: Lang) {
  const m = copy[lang];
  const subject = fill(m.invoiceSubject, { ...i });
  const intro = fill(m.invoiceIntro, { ...i });
  const text = `${intro}\n\n${i.url}\n\n${m.invoiceFooter}\n\n— Lawsboi`;
  return { subject, text, html: layout(lang, row(escape(intro)) + button(i.url, m.invoiceButton) + footnote(m.invoiceFooter)) };
}
