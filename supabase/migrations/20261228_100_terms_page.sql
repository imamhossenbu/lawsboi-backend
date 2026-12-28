-- Terms of service (/terms on the reader site), edited like the other legal pages in admin → Content → Pages.
-- An existing row is left alone, so running this again never overwrites the team's text.

alter table public.site_pages drop constraint if exists site_pages_slug_check;
alter table public.site_pages add constraint site_pages_slug_check check (slug in ('privacy', 'terms', 'disclaimer', 'about'));

insert into public.site_pages (slug, path, fixed, sections) values ('terms', '/terms', false, $terms$[
  {
    "id": "intro",
    "eyebrow": {
      "en": "Terms",
      "bn": "শর্তাবলি"
    },
    "title": {
      "en": "Terms of",
      "bn": "ব্যবহারের"
    },
    "accent": {
      "en": "service",
      "bn": "শর্তাবলি"
    },
    "body": [
      {
        "en": "The rules for using Lawsboi: your account, plans and payments, and what you can expect from us.",
        "bn": "Lawsboi ব্যবহারের নিয়ম: আপনার অ্যাকাউন্ট, প্ল্যান ও পেমেন্ট, আর আমাদের কাছ থেকে কী আশা করতে পারেন।"
      }
    ],
    "list": [
      {
        "en": "Lawsboi is a research tool, not legal advice.",
        "bn": "Lawsboi একটি গবেষণা টুল, আইনি পরামর্শ নয়।"
      },
      {
        "en": "Nothing is charged automatically: you make every payment yourself.",
        "bn": "টাকা কখনো নিজে থেকে কাটা হয় না; প্রতিটি পেমেন্ট আপনি নিজে করেন।"
      },
      {
        "en": "When a paid plan ends, your account goes back to the free plan.",
        "bn": "পেইড প্ল্যানের মেয়াদ শেষ হলে অ্যাকাউন্ট ফ্রি প্ল্যানে ফিরে যায়।"
      },
      {
        "en": "You can delete your account from Settings at any time.",
        "bn": "সেটিংস থেকে যেকোনো সময় অ্যাকাউন্ট মুছে ফেলতে পারেন।"
      }
    ]
  },
  {
    "id": "agreement",
    "title": {
      "en": "Agreeing to these terms",
      "bn": "শর্তে সম্মতি"
    },
    "body": [
      {
        "en": "By using Lawsboi or creating an account, you agree to these terms, our Privacy Policy and our Disclaimer. If you don't agree with them, please don't use the site. “We” means the Lawsboi team and “you” means anyone using the site.",
        "bn": "Lawsboi ব্যবহার করলে বা অ্যাকাউন্ট খুললে আপনি এই শর্তাবলি, আমাদের গোপনীয়তা নীতি ও দায়মুক্তিতে সম্মতি দিচ্ছেন। সম্মত না হলে অনুগ্রহ করে সাইটটি ব্যবহার করবেন না। “আমরা” মানে Lawsboi টিম, আর “আপনি” মানে সাইটের যেকোনো ব্যবহারকারী।"
      }
    ]
  },
  {
    "id": "service",
    "title": {
      "en": "What Lawsboi offers",
      "bn": "Lawsboi কী দেয়"
    },
    "body": [
      {
        "en": "Lawsboi brings together the laws of Bangladesh, court judgments, legal guides and Lexi, an AI assistant that points to its sources. All of it is general legal information. It is not legal advice, and using it does not create a lawyer–client relationship. The Disclaimer explains where our texts come from and their limits.",
        "bn": "Lawsboi-তে বাংলাদেশের আইন, আদালতের রায়, আইনি গাইড আর উৎস দেখিয়ে দেওয়া এআই সহকারী Lexi এক জায়গায় পাওয়া যায়। এর সবই সাধারণ আইনি তথ্য। এটি আইনি পরামর্শ নয়, আর ব্যবহার করলে আইনজীবী–মক্কেল সম্পর্ক তৈরি হয় না। আমাদের পাঠের উৎস ও সীমাবদ্ধতা দায়মুক্তি পাতায় বলা আছে।"
      }
    ]
  },
  {
    "id": "account",
    "title": {
      "en": "Your account",
      "bn": "আপনার অ্যাকাউন্ট"
    },
    "body": [],
    "list": [
      {
        "en": "Give correct details when you sign up, and use an email address that is yours.",
        "bn": "সাইন আপের সময় সঠিক তথ্য দিন এবং নিজের ইমেইল ব্যবহার করুন।"
      },
      {
        "en": "Keep your password to yourself. An account is for one person; on a team plan, each member uses their own.",
        "bn": "পাসওয়ার্ড নিজের কাছে রাখুন। একটি অ্যাকাউন্ট একজনের জন্য; টিম প্ল্যানে প্রত্যেক সদস্য নিজের অ্যাকাউন্ট ব্যবহার করেন।"
      },
      {
        "en": "Tell us at support@lawsboi.com if you think someone else is using your account.",
        "bn": "অন্য কেউ আপনার অ্যাকাউন্ট ব্যবহার করছে মনে হলে support@lawsboi.com-এ জানান।"
      },
      {
        "en": "Lawsboi is not meant for children under 13.",
        "bn": "Lawsboi ১৩ বছরের কম বয়সী শিশুদের জন্য নয়।"
      }
    ]
  },
  {
    "id": "plans-payments",
    "title": {
      "en": "Plans and payments",
      "bn": "প্ল্যান ও পেমেন্ট"
    },
    "body": [
      {
        "en": "The free plan costs nothing. Paid plans run for a month or a year, at the prices and with the limits shown on the pricing page.",
        "bn": "ফ্রি প্ল্যানে কোনো খরচ নেই। পেইড প্ল্যান এক মাস বা এক বছরের জন্য, মূল্য পাতায় দেওয়া দাম ও সীমা অনুযায়ী।"
      }
    ],
    "list": [
      {
        "en": "Paying — send the amount by bKash or Nagad to the number shown at checkout, then enter the transaction ID. Your plan starts once we have confirmed the payment.",
        "bn": "পেমেন্ট — চেকআউটে দেখানো নম্বরে বিকাশ বা নগদে টাকা পাঠিয়ে ট্রানজেকশন আইডি দিন। আমরা পেমেন্ট নিশ্চিত করলে প্ল্যান চালু হয়।"
      },
      {
        "en": "Student plan — it needs a student verification first, with true details and your own document.",
        "bn": "শিক্ষার্থী প্ল্যান — আগে শিক্ষার্থী যাচাই লাগে, সঠিক তথ্য ও নিজের কাগজ দিয়ে।"
      },
      {
        "en": "PIN and OTP — we never ask for them. Don't share them with anyone.",
        "bn": "পিন ও ওটিপি — আমরা কখনো চাই না। কাউকে দেবেন না।"
      },
      {
        "en": "Price changes — prices and features may change. We'll tell you before a change affects a plan you've paid for.",
        "bn": "দাম বদল — দাম ও সুবিধা বদলাতে পারে। আপনার পরিশোধ করা প্ল্যানে প্রভাব পড়ার আগে আমরা জানাব।"
      }
    ]
  },
  {
    "id": "renewal",
    "title": {
      "en": "Renewal and expiry",
      "bn": "নবায়ন ও মেয়াদ শেষ"
    },
    "body": [
      {
        "en": "We can't take money from your wallet, so no plan renews by itself. To keep a paid plan, make a new payment. If its end date passes without one, your account goes back to the free plan. Your saved items stay, but you can't add more than the free plan allows.",
        "bn": "আমরা আপনার ওয়ালেট থেকে টাকা কাটতে পারি না, তাই কোনো প্ল্যান নিজে থেকে নবায়ন হয় না। পেইড প্ল্যান চালু রাখতে নতুন করে পেমেন্ট করুন। তা ছাড়া মেয়াদ পেরিয়ে গেলে অ্যাকাউন্ট ফ্রি প্ল্যানে ফিরে যায়। সংরক্ষিত বিষয়গুলো থেকে যায়, তবে ফ্রি প্ল্যানের সীমার বেশি নতুন করে যোগ করা যায় না।"
      }
    ]
  },
  {
    "id": "refunds",
    "title": {
      "en": "Payment problems and refunds",
      "bn": "পেমেন্টের সমস্যা ও টাকা ফেরত"
    },
    "body": [
      {
        "en": "If you paid the wrong amount, paid twice, or your plan didn't start after a payment, write to support@lawsboi.com with the transaction ID and we'll sort it out. When a payment is refunded, the plan it paid for ends.",
        "bn": "ভুল অঙ্কের টাকা পাঠালে, দুবার পেমেন্ট হলে বা পেমেন্টের পরও প্ল্যান চালু না হলে ট্রানজেকশন আইডিসহ support@lawsboi.com-এ লিখুন, আমরা সমাধান করব। কোনো পেমেন্টের টাকা ফেরত দেওয়া হলে সেই পেমেন্টের প্ল্যান শেষ হয়ে যায়।"
      }
    ]
  },
  {
    "id": "acceptable-use",
    "title": {
      "en": "Fair use",
      "bn": "সঠিক ব্যবহার"
    },
    "body": [
      {
        "en": "When you use Lawsboi, please don't:",
        "bn": "Lawsboi ব্যবহারের সময় যা করবেন না:"
      }
    ],
    "list": [
      {
        "en": "Break the law, harass anyone or misrepresent what the law says.",
        "bn": "আইন ভাঙা, কাউকে হয়রানি করা বা আইনের ভুল ব্যাখ্যা প্রচার করা।"
      },
      {
        "en": "Copy the collection in bulk, scrape it automatically or resell it.",
        "bn": "সংগ্রহটি একসাথে কপি করা, স্বয়ংক্রিয়ভাবে স্ক্র্যাপ করা বা পুনরায় বিক্রি করা।"
      },
      {
        "en": "Try to break or overload the site, or get around its security or plan limits.",
        "bn": "সাইট ভাঙা বা অতিরিক্ত চাপ দেওয়া, কিংবা নিরাপত্তা ও প্ল্যানের সীমা এড়ানোর চেষ্টা করা।"
      },
      {
        "en": "Use a false transaction ID, false student documents or another person's identity.",
        "bn": "ভুয়া ট্রানজেকশন আইডি, ভুয়া শিক্ষার্থী কাগজ বা অন্যের পরিচয় ব্যবহার করা।"
      }
    ]
  },
  {
    "id": "content-rights",
    "title": {
      "en": "Content and rights",
      "bn": "বিষয়বস্তু ও অধিকার"
    },
    "body": [
      {
        "en": "Laws and judgments are public records, and we claim no ownership of the official texts. Lawsboi's name, design, guides, summaries and translations belong to Lawsboi or to those who licensed them to us. You may quote them with credit and share links freely.",
        "bn": "আইন ও রায় সরকারি দলিল; মূল পাঠের মালিকানা আমরা দাবি করি না। Lawsboi-এর নাম, ডিজাইন, গাইড, সারাংশ ও অনুবাদ Lawsboi-এর, অথবা যারা আমাদের ব্যবহারের অনুমতি দিয়েছেন তাদের। সূত্র উল্লেখ করে উদ্ধৃত করতে পারেন, লিংকও ইচ্ছেমতো শেয়ার করতে পারেন।"
      },
      {
        "en": "What you write, such as your notes and questions, stays yours. We use it only to run the service, as the Privacy Policy describes.",
        "bn": "আপনি যা লেখেন, যেমন নোট ও প্রশ্ন, তা আপনারই থাকে। গোপনীয়তা নীতিতে যেমন বলা আছে, আমরা তা শুধু সেবা চালাতে ব্যবহার করি।"
      }
    ]
  },
  {
    "id": "ending",
    "title": {
      "en": "Closing an account",
      "bn": "অ্যাকাউন্ট বন্ধ করা"
    },
    "body": [
      {
        "en": "You can delete your account from Settings at any time. We may suspend or close an account that breaks these terms or puts the site or other readers at risk. If you think we got it wrong, write to us and we'll look at it again.",
        "bn": "সেটিংস থেকে যেকোনো সময় নিজের অ্যাকাউন্ট মুছে ফেলতে পারেন। কেউ এই শর্ত ভাঙলে, বা সাইট কিংবা অন্য পাঠকদের ঝুঁকিতে ফেললে আমরা সেই অ্যাকাউন্ট স্থগিত বা বন্ধ করতে পারি। আমাদের ভুল হয়েছে মনে হলে লিখুন, আমরা আবার দেখব।"
      }
    ]
  },
  {
    "id": "liability",
    "title": {
      "en": "No warranty",
      "bn": "দায়ের সীমা"
    },
    "body": [
      {
        "en": "We work to keep Lawsboi accurate and available, but it is provided as it is. We can't promise it is complete, current, free of errors or always online. As far as the law allows, we aren't responsible for losses that come from relying on it instead of the official sources or professional advice.",
        "bn": "Lawsboi নির্ভুল ও সচল রাখতে আমরা কাজ করি, তবে এটি যেমন আছে তেমনভাবেই দেওয়া হয়। এটি সম্পূর্ণ, হালনাগাদ, ভুলমুক্ত বা সব সময় সচল থাকবে, এমন নিশ্চয়তা দিতে পারি না। সরকারি উৎস বা পেশাদার পরামর্শের বদলে এর ওপর নির্ভর করে কোনো ক্ষতি হলে, আইন যতটা অনুমতি দেয় ততটা পর্যন্ত আমরা দায়ী নই।"
      }
    ]
  },
  {
    "id": "law",
    "title": {
      "en": "Governing law",
      "bn": "প্রযোজ্য আইন"
    },
    "body": [
      {
        "en": "These terms follow the laws of Bangladesh. If there is a problem, please write to us first so we can try to settle it together.",
        "bn": "এই শর্তাবলি বাংলাদেশের আইন অনুযায়ী চলবে। কোনো সমস্যা হলে আগে আমাদের লিখুন, যাতে একসাথে সমাধানের চেষ্টা করা যায়।"
      }
    ]
  },
  {
    "id": "changes",
    "title": {
      "en": "Changes to these terms",
      "bn": "শর্তাবলির পরিবর্তন"
    },
    "body": [
      {
        "en": "We may update these terms as Lawsboi changes. The date at the top shows the latest version, and we'll tell you on the site about important changes.",
        "bn": "Lawsboi বদলালে এই শর্তাবলিও হালনাগাদ হতে পারে। সর্বশেষ সংস্করণের তারিখ ওপরে দেওয়া থাকে, আর গুরুত্বপূর্ণ পরিবর্তন হলে সাইটে জানাব।"
      }
    ]
  }
]$terms$::jsonb)
on conflict (slug) do nothing;
