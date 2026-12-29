import type { TopicTarget } from "../catalogue/aliases.js";
import type { Text } from "../catalogue/shared.js";

// The documents people need most, in the form lawyers in Bangladesh write them. The wording is fixed and ours, checked
// against the sections named in `laws`; nothing in a document is written by a model. `{{id}}` is a field's value, and a
// line opening with `{{?id}}` is left out while that field is empty. Paragraphs are separated by blank lines.

export type FieldKind = "text" | "area" | "date" | "money";

export interface DraftField {
  id: string;
  label: Text;
  kind: FieldKind;
  /** An example, in the box while it is empty. */
  hint?: string;
  /** The document reads well without it. */
  optional?: boolean;
}

export interface DraftTemplate {
  id: string;
  category: "money" | "home" | "work" | "police" | "other";
  title: Text;
  summary: Text;
  groups: { title: Text; fields: DraftField[] }[];
  body: string;
  /** What to know before using it: time limits, how to send it, what to attach. */
  notes: Text[];
  /** The provisions it rests on. */
  laws: TopicTarget[];
}

const f = (id: string, kind: FieldKind, en: string, bn: string, hint?: string, optional?: boolean): DraftField => ({ id, kind, label: { en, bn }, ...(hint && { hint }), ...(optional && { optional }) });
const t = (en: string, bn: string): Text => ({ en, bn });

/** Name, father's or husband's name, address and mobile of one side. */
const person = (id: string, en: string, bn: string, phone = true) => ({
  title: t(en, bn),
  fields: [
    f(`${id}_name`, "text", "Full name", "পুরো নাম", "মোঃ আব্দুল করিম"),
    f(`${id}_parent`, "text", "Father’s or husband’s name", "পিতা বা স্বামীর নাম", "মোঃ আব্দুর রহিম", true),
    f(`${id}_address`, "area", "Address", "ঠিকানা", "বাসা ১২, রোড ৫, মিরপুর, ঢাকা"),
    ...(phone ? [f(`${id}_phone`, "text", "Mobile number", "মোবাইল নম্বর", "০১৭XXXXXXXX", true)] : []),
  ],
});
const personLines = (id: string, phone = true) => `**{{${id}_name}}**

{{?${id}_parent}}পিতা/স্বামী: {{${id}_parent}}

ঠিকানা: {{${id}_address}}${phone ? `\n\n{{?${id}_phone}}মোবাইল: {{${id}_phone}}` : ""}`;

const DATE = f("date", "date", "Date of the document", "দলিলের তারিখ");

export const DRAFTS: DraftTemplate[] = [
  {
    id: "cheque-dishonour-notice",
    category: "money",
    title: t("Cheque dishonour notice", "চেক ডিজঅনারের লিগ্যাল নোটিশ"),
    summary: t("Demand the money when a cheque comes back unpaid. Without this notice no cheque case can be filed.", "চেক ফেরত এলে টাকা চেয়ে নোটিশ। এই নোটিশ ছাড়া চেকের মামলা করা যায় না।"),
    groups: [
      person("from", "You (who holds the cheque)", "আপনি (চেকের প্রাপক)"),
      person("to", "Who gave the cheque", "যিনি চেক দিয়েছেন"),
      {
        title: t("The cheque", "চেকের বিবরণ"),
        fields: [
          f("amount", "money", "Amount of the cheque", "চেকের টাকার পরিমাণ", "500000"),
          f("cheque_no", "text", "Cheque number", "চেক নম্বর", "১২৩৪৫৬৭"),
          f("cheque_date", "date", "Date on the cheque", "চেকে লেখা তারিখ"),
          f("bank", "text", "Bank and branch", "ব্যাংক ও শাখার নাম", "সোনালী ব্যাংক, মিরপুর শাখা"),
          f("account", "text", "Account number on the cheque", "চেকের হিসাব নম্বর"),
          f("reason", "text", "What the money was for", "কী বাবদ টাকা", "ব্যবসার জন্য ধার নেওয়া টাকা"),
        ],
      },
      {
        title: t("The return", "চেক ফেরত"),
        fields: [
          f("returned_on", "date", "Date the bank returned it", "ব্যাংক যেদিন ফেরত দিয়েছে"),
          f("return_reason", "text", "Reason on the return slip", "ফেরতের স্লিপে লেখা কারণ", "অপর্যাপ্ত তহবিল"),
          DATE,
        ],
      },
    ],
    body: `# লিগ্যাল নোটিশ

**(Negotiable Instruments Act, 1881 এর ১৩৮ ধারা অনুযায়ী)**

প্রাপ্তিস্বীকারপত্রসহ রেজিস্ট্রি ডাকযোগে

তারিখ: {{date}}

### প্রাপক

${personLines("to")}

### নোটিশদাতা

${personLines("from")}

### বিষয়: ডিজঅনার হওয়া চেকের {{amount}} পরিশোধের দাবি

জনাব/জনাবা,

এই নোটিশের মাধ্যমে আপনাকে জানানো যাচ্ছে যে:

১. {{reason}} পরিশোধের জন্য আপনি আমার অনুকূলে {{cheque_date}} তারিখের একটি চেক প্রদান করেন। চেকটির নম্বর {{cheque_no}}, ব্যাংক {{bank}}, হিসাব নম্বর {{account}} এবং টাকার পরিমাণ {{amount}}।

২. আমি চেকটি নগদায়নের জন্য ব্যাংকে উপস্থাপন করলে {{returned_on}} তারিখে ব্যাংক "{{return_reason}}" মন্তব্যসহ চেকটি অপরিশোধিত অবস্থায় ফেরত দেয়।

৩. চেকটি অপরিশোধিত অবস্থায় ফেরত আসায় Negotiable Instruments Act, 1881 এর ১৩৮ ধারা অনুযায়ী আপনাকে এই লিখিত নোটিশ দেওয়া হলো।

৪. অতএব, এই নোটিশ পাওয়ার ৩০ (ত্রিশ) দিনের মধ্যে চেকে উল্লিখিত {{amount}} আমাকে পরিশোধ করার জন্য আপনাকে অনুরোধ করা যাচ্ছে।

৫. ওই সময়ের মধ্যে টাকা পরিশোধ না করলে আমি আপনার বিরুদ্ধে উক্ত আইনের ১৩৮ ধারায় মামলা দায়েরসহ আইনানুগ অন্যান্য ব্যবস্থা নিতে বাধ্য হব।

এই নোটিশের একটি অনুলিপি ভবিষ্যৎ প্রয়োজনের জন্য সংরক্ষণ করা হলো।

বিনীত,

স্বাক্ষর: ______________________________

**{{from_name}}**

নোটিশদাতা`,
    notes: [
      t("Send it within 30 days of learning from the bank that the cheque was returned.", "ব্যাংক থেকে চেক ফেরতের খবর জানার ৩০ দিনের মধ্যে নোটিশ দিতে হবে।"),
      t("The cheque must have been presented within six months of its date, or while it was valid, whichever ends first.", "চেকের তারিখ থেকে ৬ মাস বা চেকের মেয়াদ, যেটা আগে শেষ হয়, তার মধ্যে চেকটি ব্যাংকে জমা দিয়ে থাকতে হবে।"),
      t("Hand it over in person, send it by registered post with acknowledgement due, or publish it in a widely read national Bangla daily. Keep the receipt.", "হাতে হাতে, প্রাপ্তিস্বীকারপত্রসহ রেজিস্ট্রি ডাকে, অথবা বহুল প্রচারিত জাতীয় বাংলা দৈনিকে প্রকাশ করে নোটিশ দিতে হয়। রসিদ রেখে দিন।"),
      t("If the money isn’t paid within 30 days of the notice being received, the case must be filed within one month after that.", "নোটিশ পাওয়ার ৩০ দিনের মধ্যে টাকা না দিলে, তার পরের এক মাসের মধ্যে মামলা করতে হবে।"),
    ],
    laws: [{ slug: "negotiable-instruments-act-1881", n: "138" }, { slug: "negotiable-instruments-act-1881", n: "141" }],
  },
  {
    id: "money-demand-notice",
    category: "money",
    title: t("Notice for money owed", "পাওনা টাকা চেয়ে নোটিশ"),
    summary: t("Ask in writing for money lent or owed, with a last date to pay.", "ধার দেওয়া বা পাওনা টাকা ফেরত চেয়ে শেষ তারিখসহ লিখিত নোটিশ।"),
    groups: [
      person("from", "You (who is owed)", "আপনি (পাওনাদার)"),
      person("to", "Who owes the money", "দেনাদার"),
      {
        title: t("The money", "পাওনার বিবরণ"),
        fields: [
          f("amount", "money", "Amount still owed", "মোট পাওনা টাকা", "100000"),
          f("given_on", "date", "Date it was given or fell due", "টাকা দেওয়া বা পাওনা হওয়ার তারিখ"),
          f("reason", "text", "What it was for", "কী বাবদ", "ব্যক্তিগত প্রয়োজনে ধার"),
          f("proof", "text", "Proof you have", "আপনার কাছে থাকা প্রমাণ", "স্ট্যাম্পে লেখা অঙ্গীকারনামা, ব্যাংক ট্রান্সফারের রসিদ", true),
          f("days", "text", "Days given to pay", "পরিশোধের জন্য কত দিন সময়", "১৫ (পনেরো)"),
          DATE,
        ],
      },
    ],
    body: `# লিগ্যাল নোটিশ

রেজিস্ট্রি ডাকযোগে

তারিখ: {{date}}

### প্রাপক

${personLines("to")}

### নোটিশদাতা

${personLines("from")}

### বিষয়: পাওনা {{amount}} পরিশোধের দাবি

জনাব/জনাবা,

এই নোটিশের মাধ্যমে আপনাকে জানানো যাচ্ছে যে:

১. {{reason}} বাবদ {{given_on}} তারিখ থেকে আপনার কাছে আমার {{amount}} পাওনা আছে।

২. বারবার অনুরোধ করা সত্ত্বেও আপনি আজ পর্যন্ত ওই টাকা পরিশোধ করেননি।

{{?proof}}৩. উক্ত পাওনার প্রমাণ হিসেবে আমার কাছে রয়েছে: {{proof}}।

অতএব, এই নোটিশ পাওয়ার {{days}} দিনের মধ্যে সম্পূর্ণ {{amount}} আমাকে পরিশোধ করার জন্য আপনাকে অনুরোধ করা যাচ্ছে।

ওই সময়ের মধ্যে টাকা পরিশোধ না করলে আমি পাওনা আদায়ের জন্য উপযুক্ত আদালতে আইনানুগ ব্যবস্থা নিতে বাধ্য হব এবং তার যাবতীয় খরচের দায় আপনাকে বহন করতে হবে।

বিনীত,

স্বাক্ষর: ______________________________

**{{from_name}}**

নোটিশদাতা`,
    notes: [
      t("Attach copies of your proof, never the originals.", "প্রমাণের ফটোকপি দিন, মূল কাগজ কখনো দেবেন না।"),
      t("Send it by registered post and keep the receipt.", "রেজিস্ট্রি ডাকে পাঠান এবং রসিদ রেখে দিন।"),
      t("A suit for money has a time limit under the Limitation Act. Don’t wait long after the notice.", "টাকা আদায়ের মামলার নির্দিষ্ট সময়সীমা (তামাদি) আছে। নোটিশের পর বেশি দেরি করবেন না।"),
    ],
    laws: [{ slug: "contract-act-1872", n: "73" }, { slug: "limitation-act-1908", n: "3" }],
  },
  {
    id: "repayment-undertaking",
    category: "money",
    title: t("Undertaking to repay money", "টাকা পরিশোধের অঙ্গীকারনামা"),
    summary: t("A written promise to repay a loan by a date, signed before witnesses.", "নির্দিষ্ট তারিখের মধ্যে ধারের টাকা ফেরত দেওয়ার লিখিত অঙ্গীকার, সাক্ষীর সামনে।"),
    groups: [
      person("lender", "Who lends", "টাকা দিচ্ছেন (প্রথম পক্ষ)"),
      person("borrower", "Who borrows", "টাকা নিচ্ছেন (দ্বিতীয় পক্ষ)"),
      {
        title: t("The loan", "ধারের বিবরণ"),
        fields: [
          f("amount", "money", "Amount", "টাকার পরিমাণ", "200000"),
          f("given_on", "date", "Date the money is given", "টাকা দেওয়ার তারিখ"),
          f("how", "text", "How it is given", "কীভাবে দেওয়া হলো", "নগদে / ব্যাংক ট্রান্সফারে"),
          f("reason", "text", "What it is for", "কী কাজে", "ব্যবসার মূলধন"),
          f("due", "date", "To be repaid by", "পরিশোধের শেষ তারিখ"),
          f("instalments", "text", "Instalments, if any", "কিস্তি থাকলে", "প্রতি মাসের ৫ তারিখে ২০,০০০ টাকা", true),
          DATE,
        ],
      },
    ],
    body: `# টাকা পরিশোধের অঙ্গীকারনামা

তারিখ: {{date}}

### প্রথম পক্ষ (পাওনাদার)

${personLines("lender")}

### দ্বিতীয় পক্ষ (দেনাদার)

${personLines("borrower")}

আমি, দ্বিতীয় পক্ষ, স্বেচ্ছায় ও সুস্থ মস্তিষ্কে এই মর্মে অঙ্গীকার করছি যে:

১. {{reason}} এর প্রয়োজনে আমি {{given_on}} তারিখে প্রথম পক্ষের কাছ থেকে {{how}} {{amount}} ধার হিসেবে বুঝে পেয়েছি।

২. আমি উক্ত সম্পূর্ণ টাকা {{due}} তারিখের মধ্যে প্রথম পক্ষকে পরিশোধ করতে বাধ্য থাকব।

{{?instalments}}৩. টাকা নিম্নরূপ কিস্তিতে পরিশোধ করা হবে: {{instalments}}।

প্রতিটি পরিশোধের বিপরীতে প্রথম পক্ষ আমাকে লিখিত রসিদ দেবেন।

নির্ধারিত সময়ে টাকা পরিশোধে ব্যর্থ হলে প্রথম পক্ষ আইনানুগ ব্যবস্থার মাধ্যমে তা আদায় করতে পারবেন।

এই অঙ্গীকারনামা পড়ে, এর অর্থ বুঝে এবং কারও চাপ ছাড়া সাক্ষীদের সামনে স্বাক্ষর করলাম।

### স্বাক্ষর

প্রথম পক্ষ ({{lender_name}}): ______________________________

দ্বিতীয় পক্ষ ({{borrower_name}}): ______________________________

### সাক্ষী

১. নাম ও স্বাক্ষর: ______________________________

২. নাম ও স্বাক্ষর: ______________________________`,
    notes: [
      t("Write it on non-judicial stamp paper of the value that applies on the day. Ask a stamp vendor or a lawyer.", "নন-জুডিশিয়াল স্ট্যাম্পে লিখুন। কত টাকার স্ট্যাম্প লাগবে তা স্ট্যাম্প ভেন্ডর বা আইনজীবীর কাছ থেকে জেনে নিন।"),
      t("Two adult witnesses should sign, with copies of everyone’s NID attached.", "দুজন প্রাপ্তবয়স্ক সাক্ষীর স্বাক্ষর নিন এবং সবার এনআইডির ফটোকপি সাথে রাখুন।"),
      t("Give the money through a bank if you can: the record is good proof.", "সম্ভব হলে ব্যাংকের মাধ্যমে টাকা দিন, এতে ভালো প্রমাণ থাকে।"),
    ],
    laws: [{ slug: "contract-act-1872", n: "10" }, { slug: "contract-act-1872", n: "73" }],
  },
  {
    id: "rent-agreement",
    category: "home",
    title: t("House rent agreement", "বাসা ভাড়ার চুক্তিপত্র"),
    summary: t("An agreement of up to one year between a landlord and a tenant, within the Premises Rent Control Act.", "বাড়িওয়ালা ও ভাড়াটিয়ার মধ্যে সর্বোচ্চ এক বছরের চুক্তি, বাড়ী ভাড়া নিয়ন্ত্রণ আইন মেনে।"),
    groups: [
      person("owner", "Landlord", "বাড়িওয়ালা (প্রথম পক্ষ)"),
      person("tenant", "Tenant", "ভাড়াটিয়া (দ্বিতীয় পক্ষ)"),
      {
        title: t("The home and the rent", "বাসা ও ভাড়া"),
        fields: [
          f("premises", "area", "The home being rented", "যে বাসা ভাড়া দেওয়া হচ্ছে", "বাসা ১২ এর তৃতীয় তলার পূর্ব পাশের ফ্ল্যাট, মিরপুর, ঢাকা"),
          f("start", "date", "From", "ভাড়া শুরুর তারিখ"),
          f("months", "text", "For how many months (12 at most)", "কত মাসের জন্য (সর্বোচ্চ ১২)", "১১ (এগারো)"),
          f("rent", "money", "Monthly rent", "মাসিক ভাড়া", "15000"),
          f("pay_by", "text", "Day of the month to pay by", "মাসের কত তারিখের মধ্যে ভাড়া", "১০"),
          f("advance", "money", "Advance (one month’s rent at most)", "অগ্রিম (সর্বোচ্চ এক মাসের ভাড়া)", "15000", true),
          f("bills", "text", "Bills the tenant pays", "ভাড়াটিয়া যেসব বিল দেবেন", "বিদ্যুৎ, গ্যাস ও পানি"),
          f("notice", "text", "Notice to leave", "বাসা ছাড়ার নোটিশের সময়", "১ (এক) মাস"),
          DATE,
        ],
      },
    ],
    body: `# বাসা ভাড়ার চুক্তিপত্র

তারিখ: {{date}}

### প্রথম পক্ষ (বাড়িওয়ালা)

${personLines("owner")}

### দ্বিতীয় পক্ষ (ভাড়াটিয়া)

${personLines("tenant")}

### ভাড়া দেওয়া বাসার বিবরণ

{{premises}}

### চুক্তির শর্ত

১. **মেয়াদ:** ভাড়ার মেয়াদ {{start}} তারিখ থেকে {{months}} মাস। উভয় পক্ষ সম্মত হলে মেয়াদ শেষে নতুন চুক্তি করা যাবে।

২. **ভাড়া:** মাসিক ভাড়া {{rent}}। দ্বিতীয় পক্ষ প্রতি মাসের {{pay_by}} তারিখের মধ্যে ভাড়া পরিশোধ করবেন।

৩. **রসিদ:** ভাড়া পাওয়ার সাথে সাথে প্রথম পক্ষ স্বাক্ষরিত রসিদ দেবেন।

৪. **বিল:** {{bills}} বাবদ বিল দ্বিতীয় পক্ষ নিয়মিত পরিশোধ করবেন।

৫. **ব্যবহার:** দ্বিতীয় পক্ষ বাসাটি শুধু বসবাসের জন্য ব্যবহার করবেন, এবং প্রথম পক্ষের লিখিত সম্মতি ছাড়া বাসা বা তার কোনো অংশ অন্যকে ভাড়া দেবেন না।

৬. **রক্ষণাবেক্ষণ:** স্বাভাবিক ব্যবহারজনিত ক্ষয় ছাড়া দ্বিতীয় পক্ষের কারণে কোনো ক্ষতি হলে তিনি তা মেরামত করবেন। বাসার কাঠামোগত মেরামত প্রথম পক্ষের দায়িত্ব।

৭. **পরিদর্শন:** আগে জানিয়ে প্রথম পক্ষ যুক্তিসঙ্গত সময়ে বাসা পরিদর্শন করতে পারবেন।

৮. **নোটিশ:** মেয়াদের আগে বাসা ছাড়তে বা ছাড়াতে চাইলে এক পক্ষ অন্য পক্ষকে কমপক্ষে {{notice}} আগে লিখিত নোটিশ দেবেন।

৯. **আইন:** এই চুক্তিতে যা উল্লেখ নেই, সে বিষয়ে বাড়ী ভাড়া নিয়ন্ত্রণ আইন, ১৯৯১ এবং Transfer of Property Act, 1882 প্রযোজ্য হবে।

{{?advance}}১০. **অগ্রিম:** দ্বিতীয় পক্ষ অগ্রিম ভাড়া হিসেবে {{advance}} দিয়েছেন, যা ভাড়ার সাথে সমন্বয় করা হবে।

উভয় পক্ষ এই চুক্তিপত্র পড়ে, বুঝে এবং স্বেচ্ছায় সাক্ষীদের সামনে স্বাক্ষর করলেন।

### স্বাক্ষর

প্রথম পক্ষ ({{owner_name}}): ______________________________

দ্বিতীয় পক্ষ ({{tenant_name}}): ______________________________

### সাক্ষী

১. নাম ও স্বাক্ষর: ______________________________

২. নাম ও স্বাক্ষর: ______________________________`,
    notes: [
      t("A lease for more than one year must be registered (Transfer of Property Act, section 107).", "এক বছরের বেশি মেয়াদের ভাড়ার চুক্তি রেজিস্ট্রি করা বাধ্যতামূলক (Transfer of Property Act, ধারা ১০৭)।"),
      t("A landlord may not ask for a deposit or premium, nor more than one month’s rent in advance without the Rent Controller’s approval (section 10).", "বাড়িওয়ালা জামানত বা সালামি চাইতে পারেন না। নিয়ন্ত্রকের অনুমোদন ছাড়া এক মাসের বেশি অগ্রিমও নিতে পারেন না (ধারা ১০)।"),
      t("Write it on non-judicial stamp paper and give each side a signed copy.", "নন-জুডিশিয়াল স্ট্যাম্পে লিখুন এবং দুই পক্ষ স্বাক্ষরিত একটি করে কপি রাখুন।"),
    ],
    laws: [{ slug: "premises-rent-control-act-1991", n: "10" }, { slug: "premises-rent-control-act-1991", n: "13" }, { slug: "transfer-of-property-act-1882", n: "107" }],
  },
  {
    id: "tenant-quit-notice",
    category: "home",
    title: t("Notice to a tenant to leave", "ভাড়াটিয়াকে বাসা ছাড়ার নোটিশ"),
    summary: t("A landlord’s written notice ending a monthly tenancy.", "মাসিক ভাড়ার বাসা ছেড়ে দিতে বাড়িওয়ালার লিখিত নোটিশ।"),
    groups: [
      person("owner", "Landlord", "বাড়িওয়ালা (নোটিশদাতা)"),
      person("tenant", "Tenant", "ভাড়াটিয়া (প্রাপক)", false),
      {
        title: t("The tenancy", "ভাড়ার বিবরণ"),
        fields: [
          f("premises", "area", "The home", "ভাড়া দেওয়া বাসা", "বাসা ১২, তৃতীয় তলা, মিরপুর, ঢাকা"),
          f("rent", "money", "Monthly rent", "মাসিক ভাড়া", "15000"),
          f("reason", "area", "Why the home is needed back", "বাসা ছাড়তে বলার কারণ", "নিজে বসবাসের জন্য বাসাটি প্রয়োজন"),
          f("leave_by", "date", "Last day (the end of a month of the tenancy)", "বাসা ছাড়ার শেষ দিন (ভাড়ার মাসের শেষ দিন)"),
          f("dues", "money", "Rent owed, if any", "বকেয়া ভাড়া থাকলে", "30000", true),
          DATE,
        ],
      },
    ],
    body: `# বাসা ছাড়ার নোটিশ

**(Transfer of Property Act, 1882 এর ১০৬ ধারা অনুযায়ী)**

তারিখ: {{date}}

### প্রাপক (ভাড়াটিয়া)

${personLines("tenant", false)}

### নোটিশদাতা (বাড়িওয়ালা)

${personLines("owner")}

### বিষয়: ভাড়ার অবসান ও বাসার দখল হস্তান্তর

জনাব/জনাবা,

১. আপনি আমার মালিকানাধীন নিম্নোক্ত বাসায় মাসিক {{rent}} ভাড়ায় মাসিক ভাড়াটিয়া হিসেবে বসবাস করছেন: {{premises}}।

২. নিম্নোক্ত কারণে আমি উক্ত ভাড়ার অবসান করতে চাই: {{reason}}।

৩. অতএব, Transfer of Property Act, 1882 এর ১০৬ ধারা অনুযায়ী এই নোটিশের মাধ্যমে {{leave_by}} তারিখ শেষে আপনার ভাড়ার অবসান ঘটানো হলো। ওই তারিখের মধ্যে বাসাটি খালি করে শান্তিপূর্ণভাবে দখল আমাকে বুঝিয়ে দেওয়ার জন্য আপনাকে অনুরোধ করা যাচ্ছে।

{{?dues}}৪. আপনার কাছে বকেয়া ভাড়া বাবদ {{dues}} পাওনা আছে। বাসা ছাড়ার আগেই তা পরিশোধ করার জন্য অনুরোধ করা যাচ্ছে।

উক্ত সময়ের মধ্যে বাসা খালি না করলে আমি উপযুক্ত আদালতে আইনানুগ ব্যবস্থা নিতে বাধ্য হব।

বিনীত,

স্বাক্ষর: ______________________________

**{{owner_name}}**

বাড়িওয়ালা`,
    notes: [
      t("For a monthly tenancy at least 15 days’ notice is needed, and it must end with a month of the tenancy. If your agreement gives a longer time, follow the agreement.", "মাসিক ভাড়ায় কমপক্ষে ১৫ দিনের নোটিশ দিতে হয়, আর নোটিশের মেয়াদ ভাড়ার মাসের শেষ দিনে শেষ হতে হয়। চুক্তিতে বেশি সময়ের কথা থাকলে চুক্তি মানুন।"),
      t("A tenant who pays the lawful rent and keeps the terms can’t be evicted except on the grounds in section 18 of the Rent Control Act, such as the landlord’s own genuine need.", "ভাড়াটিয়া নিয়মিত ভাড়া দিলে ও শর্ত মানলে, বাড়ী ভাড়া নিয়ন্ত্রণ আইনের ১৮ ধারার কারণ (যেমন নিজের প্রকৃত প্রয়োজন) ছাড়া উচ্ছেদ করা যায় না।"),
      t("Only a court can order an eviction. Don’t lock the home or cut its services.", "উচ্ছেদের আদেশ শুধু আদালত দিতে পারে। নিজে তালা দেবেন না বা বিদ্যুৎ-পানি বন্ধ করবেন না।"),
    ],
    laws: [{ slug: "transfer-of-property-act-1882", n: "106" }, { slug: "premises-rent-control-act-1991", n: "18" }],
  },
  {
    id: "gd-lost",
    category: "police",
    title: t("GD for something lost", "হারানো জিনিসের জিডি"),
    summary: t("A general diary at the police station for a lost phone, NID, certificate, cheque book or passport.", "মোবাইল, এনআইডি, সার্টিফিকেট, চেক বই বা পাসপোর্ট হারালে থানায় সাধারণ ডায়েরি।"),
    groups: [
      { title: t("Police station", "থানা"), fields: [f("thana", "text", "Police station", "থানার নাম", "মিরপুর মডেল থানা"), f("district", "text", "District or metropolis", "জেলা বা মহানগর", "ঢাকা"), DATE] },
      person("from", "You", "আপনার পরিচয়"),
      {
        title: t("What was lost", "যা হারিয়েছে"),
        fields: [
          f("nid", "text", "Your NID number", "আপনার এনআইডি নম্বর", undefined, true),
          f("item", "text", "What was lost", "কী হারিয়েছে", "একটি স্যামসাং মোবাইল ফোন"),
          f("details", "area", "Marks and numbers", "চেনার উপায় ও নম্বর", "কালো রং, IMEI নম্বর, ভেতরে থাকা সিম নম্বর"),
          f("lost_on", "date", "Date", "হারানোর তারিখ"),
          f("lost_time", "text", "About what time", "আনুমানিক সময়", "বিকাল ৫টা"),
          f("place", "text", "Where", "কোথায় হারিয়েছে", "মিরপুর ১০ গোলচত্বর থেকে বাসায় ফেরার পথে"),
        ],
      },
    ],
    body: `# সাধারণ ডায়েরি (জিডি) করার আবেদন

তারিখ: {{date}}

বরাবর

ভারপ্রাপ্ত কর্মকর্তা

{{thana}}

{{district}}

### বিষয়: {{item}} হারানো প্রসঙ্গে সাধারণ ডায়েরি করার আবেদন

জনাব,

বিনীত নিবেদন এই যে, আমি নিম্নস্বাক্ষরকারী থানায় হাজির হয়ে জানাচ্ছি যে, {{lost_on}} তারিখ আনুমানিক {{lost_time}} সময়ে {{place}} আমার {{item}} হারিয়ে যায়। সম্ভাব্য সব জায়গায় খোঁজ করেও আমি তা পাইনি।

**হারানো জিনিসের বিবরণ:** {{details}}

ভবিষ্যতে কেউ যেন এর অপব্যবহার করতে না পারে এবং প্রয়োজনীয় কাগজ বা জিনিস পুনরায় তোলার সুবিধার জন্য বিষয়টি সাধারণ ডায়েরিভুক্ত করা প্রয়োজন।

অতএব, বিষয়টি সাধারণ ডায়েরিভুক্ত করে প্রয়োজনীয় ব্যবস্থা নেওয়ার জন্য আপনাকে বিনীত অনুরোধ করছি।

বিনীত নিবেদক,

স্বাক্ষর: ______________________________

${personLines("from")}

{{?nid}}এনআইডি নম্বর: {{nid}}`,
    notes: [
      t("Take two copies: the station keeps one and returns the other with the GD number, date and seal.", "দুই কপি নিয়ে যান। থানা এক কপি রাখবে, অন্য কপিতে জিডি নম্বর, তারিখ ও সিল দিয়ে ফেরত দেবে।"),
      t("If it was stolen, say so: theft is a crime and calls for a case, not only a GD.", "জিনিসটি চুরি হয়ে থাকলে সেটাই লিখুন। চুরি অপরাধ, তার জন্য শুধু জিডি নয়, মামলা হয়।"),
      t("Carry your NID and any papers about the lost thing.", "এনআইডি এবং হারানো জিনিসের কোনো কাগজ থাকলে সাথে নিন।"),
    ],
    laws: [{ slug: "crpc-1898", n: "154" }, { slug: "crpc-1898", n: "155" }],
  },
  {
    id: "gd-threat",
    category: "police",
    title: t("GD about a threat", "হুমকির বিরুদ্ধে জিডি"),
    summary: t("A general diary when someone threatens you, in person, by phone or online.", "সামনাসামনি, ফোনে বা অনলাইনে কেউ হুমকি দিলে থানায় সাধারণ ডায়েরি।"),
    groups: [
      { title: t("Police station", "থানা"), fields: [f("thana", "text", "Police station", "থানার নাম", "মিরপুর মডেল থানা"), f("district", "text", "District or metropolis", "জেলা বা মহানগর", "ঢাকা"), DATE] },
      person("from", "You", "আপনার পরিচয়"),
      {
        title: t("Who threatened you", "যিনি হুমকি দিয়েছেন"),
        fields: [
          f("accused", "text", "Name, or how to know them", "নাম, না জানলে পরিচয়", "মোঃ রফিক / অজ্ঞাতনামা ব্যক্তি"),
          f("accused_info", "text", "Address, phone or profile link", "ঠিকানা, ফোন নম্বর বা প্রোফাইল লিংক", undefined, true),
        ],
      },
      {
        title: t("What happened", "ঘটনা"),
        fields: [
          f("when", "date", "Date", "ঘটনার তারিখ"),
          f("time", "text", "About what time", "আনুমানিক সময়", "রাত ৯টা"),
          f("place", "text", "Where, or by what means", "কোথায় বা কীভাবে", "আমার বাসার সামনে / মোবাইল ফোনে"),
          f("facts", "area", "What was said or done, and why", "কী বলেছে বা করেছে, কেন", "জমি নিয়ে বিরোধের জেরে আমাকে মেরে ফেলার হুমকি দেয়"),
          f("witness", "text", "Witnesses", "সাক্ষী", undefined, true),
        ],
      },
    ],
    body: `# সাধারণ ডায়েরি (জিডি) করার আবেদন

তারিখ: {{date}}

বরাবর

ভারপ্রাপ্ত কর্মকর্তা

{{thana}}

{{district}}

### বিষয়: হুমকি দেওয়া প্রসঙ্গে সাধারণ ডায়েরি করার আবেদন

জনাব,

বিনীত নিবেদন এই যে, আমি নিম্নস্বাক্ষরকারী থানায় হাজির হয়ে জানাচ্ছি যে, {{when}} তারিখ আনুমানিক {{time}} সময়ে {{place}} নিম্নোক্ত ব্যক্তি আমাকে হুমকি দেন।

**যিনি হুমকি দিয়েছেন:** {{accused}}

{{?accused_info}}**ঠিকানা বা যোগাযোগের তথ্য:** {{accused_info}}

**ঘটনার বিবরণ:** {{facts}}

{{?witness}}**সাক্ষী:** {{witness}}

এই ঘটনায় আমি ও আমার পরিবার নিরাপত্তাহীনতায় ভুগছি। ভবিষ্যতে ওই ব্যক্তির মাধ্যমে আমাদের জানমালের ক্ষতি হতে পারে বলে আশঙ্কা করছি।

অতএব, বিষয়টি সাধারণ ডায়েরিভুক্ত করে তদন্তপূর্বক প্রয়োজনীয় আইনানুগ ব্যবস্থা নেওয়ার জন্য আপনাকে বিনীত অনুরোধ করছি।

বিনীত নিবেদক,

স্বাক্ষর: ______________________________

${personLines("from")}`,
    notes: [
      t("In immediate danger call 999 first.", "এখনই বিপদের আশঙ্কা থাকলে আগে ৯৯৯ নম্বরে কল করুন।"),
      t("Keep call records, messages and screenshots, with their dates.", "কল রেকর্ড, মেসেজ ও স্ক্রিনশট তারিখসহ রেখে দিন।"),
      t("Write only what happened. A false complaint is an offence.", "শুধু যা ঘটেছে তা-ই লিখুন। মিথ্যা অভিযোগ করা অপরাধ।"),
    ],
    laws: [{ slug: "penal-code-1860", n: "503" }, { slug: "penal-code-1860", n: "506" }, { slug: "crpc-1898", n: "155" }],
  },
  {
    id: "labour-grievance",
    category: "work",
    title: t("Grievance to an employer after losing a job", "চাকরিচ্যুতির বিরুদ্ধে মালিকের কাছে অভিযোগ"),
    summary: t("A worker’s written grievance under section 33 of the Labour Act, the step before the Labour Court.", "শ্রম আইনের ৩৩ ধারায় মালিকের কাছে লিখিত অভিযোগ। শ্রম আদালতে যাওয়ার আগের ধাপ।"),
    groups: [
      person("from", "You (the worker)", "আপনি (শ্রমিক)"),
      {
        title: t("The employer", "প্রতিষ্ঠান"),
        fields: [f("company", "text", "Company", "প্রতিষ্ঠানের নাম", "এবিসি গার্মেন্টস লিমিটেড"), f("company_address", "area", "Address", "ঠিকানা", "আশুলিয়া, সাভার, ঢাকা")],
      },
      {
        title: t("The job and what happened", "চাকরি ও ঘটনা"),
        fields: [
          f("post", "text", "Your post and ID number", "পদ ও আইডি নম্বর", "সুইং অপারেটর, আইডি ১২৩৪"),
          f("joined", "date", "Date you joined", "যোগদানের তারিখ"),
          f("wage", "money", "Monthly wage", "মাসিক মজুরি", "14000"),
          f("ended", "date", "Date the job was ended", "চাকরি শেষ করার তারিখ"),
          f("facts", "area", "What happened", "কী ঘটেছে", "কোনো নোটিশ বা কারণ না জানিয়ে মৌখিকভাবে কাজে আসতে নিষেধ করা হয়"),
          f("demand", "area", "What you ask for", "আপনি কী চান", "চাকরিতে পুনর্বহাল এবং বকেয়া মজুরি পরিশোধ"),
          DATE,
        ],
      },
    ],
    body: `# অভিযোগপত্র

**(বাংলাদেশ শ্রম আইন, ২০০৬ এর ৩৩ ধারা অনুযায়ী)**

রেজিস্ট্রি ডাকযোগে

তারিখ: {{date}}

বরাবর

ব্যবস্থাপনা কর্তৃপক্ষ

{{company}}

{{company_address}}

### বিষয়: চাকরির অবসান বিষয়ে অভিযোগ

জনাব,

বিনীত নিবেদন এই যে:

১. আমি {{joined}} তারিখ থেকে আপনার প্রতিষ্ঠানে {{post}} হিসেবে কর্মরত ছিলাম। আমার সর্বশেষ মাসিক মজুরি ছিল {{wage}}।

২. {{ended}} তারিখে আমার চাকরির অবসান ঘটানো হয়। ঘটনার বিবরণ: {{facts}}।

৩. উক্ত অবসান বাংলাদেশ শ্রম আইন, ২০০৬ এর বিধান অনুযায়ী হয়নি বলে আমি মনে করি এবং এতে আমি ক্ষতিগ্রস্ত হয়েছি।

৪. অতএব, আমি নিম্নোক্ত প্রতিকার চাই: {{demand}}।

৫. উক্ত আইনের ৩৩(২) ধারা অনুযায়ী অভিযোগটি তদন্ত করে, আমাকে শুনানির সুযোগ দিয়ে, ৩০ (ত্রিশ) দিনের মধ্যে আপনার সিদ্ধান্ত লিখিতভাবে জানানোর জন্য অনুরোধ করছি। অন্যথায় আমি শ্রম আদালতে প্রতিকার চাইতে বাধ্য হব।

বিনীত,

স্বাক্ষর: ______________________________

${personLines("from")}`,
    notes: [
      t("Send it within 30 days of learning of the matter, by registered post; or by hand if the employer gives a written receipt.", "ঘটনা জানার ৩০ দিনের মধ্যে রেজিস্ট্রি ডাকে পাঠাতে হবে। মালিক লিখিত প্রাপ্তিস্বীকার দিলে হাতেও দেওয়া যায়।"),
      t("If the employer doesn’t decide within 30 days, or you disagree, you have 30 more days to go to the Labour Court. No court fee is payable.", "মালিক ৩০ দিনে সিদ্ধান্ত না দিলে বা সিদ্ধান্তে আপনি সন্তুষ্ট না হলে, পরের ৩০ দিনের মধ্যে শ্রম আদালতে যেতে পারবেন। কোনো কোর্ট ফি লাগে না।"),
      t("A termination with notice or pay under section 26 can be challenged this way only in the cases section 33(9) names, such as being denied its benefits.", "২৬ ধারায় চাকরির অবসান হলে, ৩৩(৯) ধারায় বলা ক্ষেত্রেই (যেমন প্রাপ্য সুবিধা না দেওয়া) এভাবে অভিযোগ করা যায়।"),
    ],
    laws: [{ slug: "labour-act-2006", n: "33" }, { slug: "labour-act-2006", n: "26" }, { slug: "labour-act-2006", n: "23" }],
  },
  {
    id: "unpaid-wages",
    category: "work",
    title: t("Letter for unpaid wages", "বকেয়া বেতন চেয়ে আবেদন"),
    summary: t("Ask an employer in writing for wages that are overdue.", "সময়মতো না দেওয়া বেতন বা মজুরি চেয়ে প্রতিষ্ঠানে লিখিত আবেদন।"),
    groups: [
      person("from", "You", "আপনি"),
      { title: t("The employer", "প্রতিষ্ঠান"), fields: [f("company", "text", "Company", "প্রতিষ্ঠানের নাম", "এবিসি লিমিটেড"), f("company_address", "area", "Address", "ঠিকানা", "গুলশান, ঢাকা")] },
      {
        title: t("What is owed", "পাওনার বিবরণ"),
        fields: [
          f("post", "text", "Your post and ID number", "পদ ও আইডি নম্বর", "অফিস সহকারী, আইডি ১২৩৪"),
          f("months", "text", "Unpaid months", "যে মাসগুলোর বেতন বাকি", "অক্টোবর ও নভেম্বর ২০২৬"),
          f("amount", "money", "Total owed", "মোট বকেয়া", "28000"),
          f("days", "text", "Days given to pay", "পরিশোধের জন্য কত দিন সময়", "৭ (সাত)"),
          DATE,
        ],
      },
    ],
    body: `# বকেয়া মজুরি পরিশোধের আবেদন

তারিখ: {{date}}

বরাবর

ব্যবস্থাপনা কর্তৃপক্ষ

{{company}}

{{company_address}}

### বিষয়: বকেয়া {{amount}} পরিশোধের আবেদন

জনাব,

বিনীত নিবেদন এই যে, আমি আপনার প্রতিষ্ঠানে {{post}} হিসেবে কর্মরত। {{months}} মাসের মজুরি বাবদ আমার মোট {{amount}} এখনো পরিশোধ করা হয়নি।

বাংলাদেশ শ্রম আইন, ২০০৬ এর ১২৩ ধারা অনুযায়ী মজুরিকাল শেষ হওয়ার পরবর্তী সাত কর্মদিবসের মধ্যে মজুরি পরিশোধ করার বিধান রয়েছে। মজুরি না পাওয়ায় আমি ও আমার পরিবার আর্থিক কষ্টে আছি।

অতএব, এই আবেদন পাওয়ার {{days}} দিনের মধ্যে আমার সম্পূর্ণ বকেয়া মজুরি পরিশোধ করার জন্য আপনাকে বিনীত অনুরোধ করছি। অন্যথায় আমি আইন অনুযায়ী শ্রম আদালতে প্রতিকার চাইতে বাধ্য হব।

বিনীত,

স্বাক্ষর: ______________________________

${personLines("from")}`,
    notes: [
      t("The Labour Act covers those it defines as workers. Managers and administrators may need another route: ask a lawyer.", "শ্রম আইন তার সংজ্ঞায় পড়া শ্রমিকদের জন্য। ব্যবস্থাপনা বা প্রশাসনিক পদে থাকলে পথ আলাদা হতে পারে, আইনজীবীর সাথে কথা বলুন।"),
      t("Keep a copy with the office’s receipt on it, and your pay slips or bank statement.", "অফিসের প্রাপ্তিস্বীকারসহ এক কপি রাখুন। পে-স্লিপ বা ব্যাংক স্টেটমেন্টও রাখুন।"),
      t("A claim to the Labour Court for unpaid wages must be filed within twelve months of the wages falling due (section 132).", "বকেয়া মজুরির জন্য শ্রম আদালতে মজুরি পাওনা হওয়ার বারো মাসের মধ্যে দরখাস্ত করতে হয় (ধারা ১৩২)।"),
    ],
    laws: [{ slug: "labour-act-2006", n: "123" }, { slug: "labour-act-2006", n: "132" }],
  },
  {
    id: "consumer-complaint",
    category: "other",
    title: t("Consumer complaint", "ভোক্তা অধিকারে অভিযোগ"),
    summary: t("Complain to the Directorate of National Consumers’ Right Protection about overcharging, adulteration or a broken promise.", "বেশি দাম, ভেজাল, মেয়াদোত্তীর্ণ পণ্য বা কথামতো সেবা না পেলে ভোক্তা অধিকার অধিদপ্তরে অভিযোগ।"),
    groups: [
      person("from", "You (the buyer)", "আপনি (ভোক্তা)"),
      { title: t("The seller", "বিক্রেতা বা প্রতিষ্ঠান"), fields: [f("seller", "text", "Name", "নাম", "এবিসি স্টোর"), f("seller_address", "area", "Address, page or link", "ঠিকানা, পেজ বা লিংক", "নিউ মার্কেট, ঢাকা")] },
      {
        title: t("What happened", "ঘটনা"),
        fields: [
          f("product", "text", "Product or service", "পণ্য বা সেবা", "এক লিটার সয়াবিন তেল"),
          f("paid", "money", "What you paid", "কত টাকা দিয়েছেন", "220"),
          f("bought_on", "date", "Date", "কেনার বা ঘটনার তারিখ"),
          f("facts", "area", "What went wrong", "কী সমস্যা হয়েছে", "মোড়কে লেখা দামের চেয়ে ২০ টাকা বেশি নেওয়া হয়েছে"),
          f("proof", "text", "Proof attached", "সাথে দেওয়া প্রমাণ", "ক্যাশ মেমো ও পণ্যের ছবি"),
          DATE,
        ],
      },
    ],
    body: `# ভোক্তা অধিকার লঙ্ঘনের অভিযোগ

**(ভোক্তা-অধিকার সংরক্ষণ আইন, ২০০৯ এর ৭৬ ধারা অনুযায়ী)**

তারিখ: {{date}}

বরাবর

মহাপরিচালক

জাতীয় ভোক্তা-অধিকার সংরক্ষণ অধিদপ্তর

### অভিযোগকারী

${personLines("from")}

### যার বিরুদ্ধে অভিযোগ

**{{seller}}**

ঠিকানা: {{seller_address}}

### বিষয়: ভোক্তা-অধিকার বিরোধী কার্যের বিরুদ্ধে অভিযোগ

জনাব,

বিনীত নিবেদন এই যে:

১. আমি {{bought_on}} তারিখে উক্ত প্রতিষ্ঠান থেকে {{product}} ক্রয় বা গ্রহণ করি এবং এর জন্য {{paid}} পরিশোধ করি।

২. অভিযোগের বিবরণ: {{facts}}।

৩. অভিযোগের সমর্থনে সংযুক্ত করা হলো: {{proof}}।

অতএব, বিষয়টি তদন্ত করে ভোক্তা-অধিকার সংরক্ষণ আইন, ২০০৯ অনুযায়ী প্রয়োজনীয় ব্যবস্থা নেওয়ার জন্য আপনাকে বিনীত অনুরোধ করছি।

বিনীত,

স্বাক্ষর: ______________________________

**{{from_name}}**

অভিযোগকারী`,
    notes: [
      t("Complain within 30 days of the event, or it won’t be accepted (section 60).", "ঘটনার ৩০ দিনের মধ্যে অভিযোগ করতে হবে, নইলে গ্রহণ করা হবে না (ধারা ৬০)।"),
      t("If a fine is imposed and collected, the complainant gets 25% of it (section 76).", "জরিমানা আদায় হলে তার ২৫ শতাংশ অভিযোগকারী পান (ধারা ৭৬)।"),
      t("Attach the cash memo or receipt, and photos.", "ক্যাশ মেমো বা রসিদ এবং ছবি সংযুক্ত করুন।"),
    ],
    laws: [{ slug: "consumer-rights-protection-act-2009", n: "76" }, { slug: "consumer-rights-protection-act-2009", n: "60" }, { slug: "consumer-rights-protection-act-2009", n: "40" }],
  },
  {
    id: "name-affidavit",
    category: "other",
    title: t("Affidavit that two names are one person", "নাম সংশোধনের হলফনামা"),
    summary: t("State on oath that two spellings of a name in your papers are the same person.", "কাগজপত্রে নামের দুই রকম বানান একই ব্যক্তির, এই মর্মে হলফনামা।"),
    groups: [
      person("from", "You", "আপনার পরিচয়"),
      {
        title: t("The names", "নামের বিবরণ"),
        fields: [
          f("nid", "text", "NID or birth registration number", "এনআইডি বা জন্ম নিবন্ধন নম্বর"),
          f("born", "date", "Date of birth", "জন্ম তারিখ"),
          f("right", "text", "The correct name", "সঠিক নাম", "মোঃ আব্দুল করিম"),
          f("right_in", "text", "Papers with the correct name", "যেসব কাগজে সঠিক নাম আছে", "এনআইডি ও জন্ম নিবন্ধন সনদ"),
          f("wrong", "text", "The name as wrongly written", "ভুল নাম", "আব্দুল করিম মিয়া"),
          f("wrong_in", "text", "Papers with the wrong name", "যেসব কাগজে ভুল নাম আছে", "এসএসসি সনদ"),
          DATE,
        ],
      },
    ],
    body: `# হলফনামা

তারিখ: {{date}}

আমি,

${personLines("from")}

এনআইডি/জন্ম নিবন্ধন নম্বর: {{nid}}

জন্ম তারিখ: {{born}}

ধর্মমতে প্রতিজ্ঞাপূর্বক হলফ করে ঘোষণা করছি যে:

১. আমি জন্মসূত্রে বাংলাদেশের নাগরিক এবং এই হলফনামা সম্পাদনে আইনত সক্ষম।

২. আমার সঠিক নাম **{{right}}**, যা আমার {{right_in}} এ লিপিবদ্ধ আছে।

৩. আমার {{wrong_in}} এ ভুলবশত আমার নাম **{{wrong}}** লিপিবদ্ধ হয়েছে।

৪. **{{right}}** এবং **{{wrong}}** একই ব্যক্তি, অর্থাৎ আমি নিজেই।

৫. এখন থেকে সব ক্ষেত্রে আমার নাম **{{right}}** হিসেবে গণ্য হবে।

উপরের সব বক্তব্য আমার জানা ও বিশ্বাসমতে সত্য। সত্য জেনে আমি এই হলফনামায় স্বাক্ষর করলাম।

স্বাক্ষর: ______________________________

**{{from_name}}**

হলফকারী

### শনাক্তকারী

হলফকারী আমার পরিচিত এবং তিনি আমার সামনে স্বাক্ষর করেছেন।

স্বাক্ষর: ______________________________

আইনজীবীর নাম, স্বাক্ষর ও সিল`,
    notes: [
      t("Swear it before a notary public or a magistrate, on stamp paper. It has no force until then.", "স্ট্যাম্পে লিখে নোটারি পাবলিক বা ম্যাজিস্ট্রেটের সামনে হলফ করতে হবে। তার আগে এর কার্যকারিতা নেই।"),
      t("Ask the office correcting your papers (education board, Election Commission, passport office) what else it needs.", "যে অফিসে সংশোধন করবেন (শিক্ষা বোর্ড, নির্বাচন কমিশন, পাসপোর্ট অফিস), সেখানে আর কী কাগজ লাগবে জেনে নিন।"),
      t("Swearing to something false is an offence.", "মিথ্যা হলফ করা অপরাধ।"),
    ],
    laws: [{ slug: "penal-code-1860", n: "191" }, { slug: "penal-code-1860", n: "193" }],
  },
];

export const draftOf = (id: string) => DRAFTS.find((d) => d.id === id) ?? null;
export const fieldsOf = (d: DraftTemplate) => d.groups.flatMap((g) => g.fields);
