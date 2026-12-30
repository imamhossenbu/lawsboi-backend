-- What the free plan really gives, said the same way everywhere: 30 law sections a month (ALLOWANCE in
-- src/modules/catalogue/access.service.ts), no case judgments, 5 AI questions a day and 5 saved items. The help
-- answers also named plans no longer sold (Researcher, Professional) and monthly question limits.
-- Text only; no limit changes. Safe to run again.

update plans set
  description = 'Read any 30 law sections a month and ask Lexi a few questions each day.',
  description_bn = 'মাসে যেকোনো আইনের ৩০টি ধারা পড়ুন আর রোজ Lexi-কে কয়েকটি প্রশ্ন করুন।',
  features = (
    select jsonb_agg(case when f->>'en' = 'All laws' then '{"en": "Any 30 law sections a month", "bn": "মাসে যেকোনো আইনের ৩০টি ধারা"}'::jsonb else f end order by i)
    from jsonb_array_elements(features) with ordinality as x(f, i)
    -- shown with a tick, though it says what the plan leaves out; the card already lists judgments as not included
    where f->>'en' <> 'Cases on paid plans')
where id = 'free';

update site_settings set value = (
  select jsonb_agg(case when r->>'key' = 'laws' then r || '{"free": 30, "students": "unlimited", "pro": "unlimited", "team": "unlimited",
    "label": {"en": "Law sections a month (acts, rules, orders)", "bn": "মাসে আইনের ধারা (মূল আইন, বিধি, আদেশ)"}}'::jsonb else r end order by i)
  from jsonb_array_elements(value) with ordinality as x(r, i))
where key = 'feature_matrix';

update faqs f set answer = v.en, answer_bn = v.bn, updated_at = now()
from (values
  ('4e721a80-cb9f-42a0-a86f-50d45a4f1219'::uuid,
   'Any 30 law sections a month, basic search, 5 AI questions a day and up to 5 saved items. Case judgments and PDF downloads come with a paid plan.',
   'মাসে যেকোনো আইনের ৩০টি ধারা, সাধারণ সার্চ, দিনে ৫টি এআই প্রশ্ন ও সর্বোচ্চ ৫টি সংরক্ষিত আইটেম। মামলার রায় ও পিডিএফ ডাউনলোড পেইড প্ল্যানে।'),
  ('7d8ab0a3-c1a5-47f7-9cb9-8e4a8c1f21c7',
   '5 a day on Free, 20 a day on Students and 50 a day on Pro. On Team, each member gets 50 a day.',
   'ফ্রিতে দিনে ৫টি, শিক্ষার্থী প্ল্যানে ২০টি, প্রো-তে ৫০টি। টিম প্ল্যানে প্রত্যেক সদস্য দিনে ৫০টি করে পান।'),
  ('2a5dbe29-78da-44a7-8cca-e7e01c6afb56',
   '5 a day on Free, 20 a day on Students and 50 a day on Pro. On Team, each member gets 50 a day.',
   'ফ্রিতে দিনে ৫টি, শিক্ষার্থী প্ল্যানে ২০টি, প্রো-তে ৫০টি। টিম প্ল্যানে প্রত্যেক সদস্য দিনে ৫০টি করে পান।'),
  ('5e885531-4e07-422e-927e-0c7fbb055a7b',
   'Free keeps up to 5 items. Every paid plan is unlimited.',
   'ফ্রিতে সর্বোচ্চ ৫টি। সব পেইড প্ল্যানে সীমাহীন।'),
  ('b6adb154-644c-4220-a993-33a04f3a48c6',
   'Free covers any 30 law sections a month and 5 AI questions a day. Paid plans open every law in full and add case judgments (100 national cases a month on Students, no limit on Pro and Team), more AI questions and PDF downloads.',
   'ফ্রিতে মাসে যেকোনো আইনের ৩০টি ধারা পড়া যায় আর দিনে ৫টি এআই প্রশ্ন করা যায়। পেইড প্ল্যানে সব আইন পুরো পড়া যায়, সঙ্গে মামলার রায় (শিক্ষার্থী প্ল্যানে মাসে ১০০টি দেশীয় মামলা, প্রো ও টিমে সীমা নেই), বেশি এআই প্রশ্ন ও পিডিএফ ডাউনলোড।'),
  ('a88b5f2d-7e21-413b-80e6-74f3626866d5',
   'Yes. Pro is made for a practising lawyer, and Team covers up to 5 members with one payment, each with Pro limits.',
   'হ্যাঁ। একজন আইনজীবীর জন্য প্রো, আর চেম্বার বা ফার্মের জন্য টিম প্ল্যান: এক পেমেন্টে সর্বোচ্চ ৫ জন সদস্য, সবার জন্য প্রো-র সীমা।'),
  ('b4759b04-76f7-4768-b25e-93fd28630a93',
   'Yes. The Students plan is priced for law students and needs a student ID. Universities and institutions can contact us for campus access.',
   'হ্যাঁ। আইনের শিক্ষার্থীদের জন্য কম দামে শিক্ষার্থী প্ল্যান আছে, ছাত্র পরিচয়পত্র লাগবে। বিশ্ববিদ্যালয় ও প্রতিষ্ঠান ক্যাম্পাস অ্যাক্সেসের জন্য যোগাযোগ করতে পারে।'),
  ('06a71b51-fbf2-467e-81b7-615bd7af8b36',
   'The Students plan is priced for law students (a student ID is needed), and yearly billing saves 20%. Institutions can write to us about campus access.',
   'আইনের শিক্ষার্থীদের জন্য কম দামে শিক্ষার্থী প্ল্যান আছে (ছাত্র পরিচয়পত্র লাগবে), আর বার্ষিক পেমেন্টে ২০% সাশ্রয়। প্রতিষ্ঠান ক্যাম্পাস অ্যাক্সেসের জন্য লিখতে পারে।'),
  ('13dc7a95-d98b-4c7a-8f54-2663c40fbd30',
   'Yes, on a paid plan: 2 PDFs a day on Students, 5 a day on Pro and for each Team member. Free has no PDF downloads.',
   'হ্যাঁ, পেইড প্ল্যানে: শিক্ষার্থী প্ল্যানে দিনে ২টি, প্রো-তে ও টিমের প্রত্যেক সদস্যের জন্য দিনে ৫টি পিডিএফ। ফ্রি প্ল্যানে পিডিএফ ডাউনলোড নেই।')
) as v(id, en, bn)
where f.id = v.id;

update help_articles set updated_at = now(), steps = (
  select jsonb_agg(case when s->>'en' like 'The number of questions a month depends on your plan:%' then
    '{"en": "The number of questions a day depends on your plan: 5 on Free, 20 on Students, 50 on Pro and for each Team member. Answers are not legal advice — always read the source.", "bn": "দিনে কয়টি প্রশ্ন করা যাবে তা প্ল্যানের ওপর নির্ভর করে: ফ্রিতে ৫, শিক্ষার্থী প্ল্যানে ২০, প্রো-তে ও টিমের প্রত্যেক সদস্যের জন্য ৫০। উত্তর আইনি পরামর্শ নয় — সবসময় মূল সূত্র পড়ুন।"}'::jsonb else s end order by i)
  from jsonb_array_elements(steps) with ordinality as x(s, i))
where slug = 'ai-assistant';

update help_articles set updated_at = now(), steps = (
  select jsonb_agg(case when s->>'en' like 'Moving to Free takes effect straight away%' then
    '{"en": "If you move to Free, your paid plan runs to the end of the time you paid for. Your saved items and history stay.", "bn": "ফ্রিতে গেলে যত দিনের টাকা দেওয়া আছে, তত দিন পেইড প্ল্যান চলবে। সংরক্ষিত আইটেম ও ইতিহাস থেকে যাবে।"}'::jsonb else s end order by i)
  from jsonb_array_elements(steps) with ordinality as x(s, i))
where slug = 'change-plan';
