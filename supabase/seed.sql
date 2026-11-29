-- Reference rows the apps expect to exist. Safe to run again.

update public.plans set popular = false where popular and id <> 'pro';

insert into public.plans (id, name, name_bn, description, description_bn, price_monthly, price_yearly, features, active, is_default, popular, icon, sort_order, daily_questions, daily_pdfs, monthly_case_allowance)
values
  ('free', 'Free', 'ফ্রি', 'Read the laws and ask Lexi a few questions each day. Case judgments come with a paid plan.', 'আইন পড়ুন আর রোজ Lexi-কে কয়েকটি প্রশ্ন করুন। মামলার রায় পেইড প্ল্যানে।', 0, null,
   '[{"en":"All laws","bn":"সব আইন"},{"en":"5 questions a day","bn":"দিনে ৫টি প্রশ্ন"},{"en":"Cases on paid plans","bn":"মামলা পেইড প্ল্যানে"},{"en":"5 saved items","bn":"৫টি সংরক্ষিত আইটেম"}]',
   true, true, false, 'gift', 0, 5, 0, null),
  ('students', 'Students', 'শিক্ষার্থী', 'For law students: more questions, PDF downloads and national cases. Needs a student ID.', 'আইনের শিক্ষার্থীদের জন্য: বেশি প্রশ্ন, পিডিএফ ডাউনলোড আর দেশের মামলা। ছাত্র পরিচয়পত্র লাগবে।', 99, null,
   '[{"en":"All laws & international cases","bn":"সব আইন ও আন্তর্জাতিক মামলা"},{"en":"Any 100 national cases a month","bn":"মাসে যেকোনো ১০০টি দেশীয় মামলা"},{"en":"20 questions a day","bn":"দিনে ২০টি প্রশ্ন"},{"en":"2 PDF downloads a day","bn":"দিনে ২টি পিডিএফ ডাউনলোড"},{"en":"Unlimited saved items","bn":"সীমাহীন সংরক্ষিত আইটেম"}]',
   true, false, false, 'cap', 1, 20, 2, 100),
  ('pro', 'Pro', 'প্রো', 'For working lawyers and researchers: the highest limits.', 'পেশাজীবী আইনজীবী ও গবেষকদের জন্য: সর্বোচ্চ সীমা।', 299, null,
   '[{"en":"All laws and judgments","bn":"সব আইন ও রায়"},{"en":"50 questions a day","bn":"দিনে ৫০টি প্রশ্ন"},{"en":"5 PDF downloads a day","bn":"দিনে ৫টি পিডিএফ ডাউনলোড"},{"en":"Unlimited saved items","bn":"সীমাহীন সংরক্ষিত আইটেম"},{"en":"Advanced search & filters","bn":"উন্নত সার্চ ও ফিল্টার"},{"en":"Case analysis & comparison (AI)","bn":"মামলা বিশ্লেষণ ও তুলনা (এআই)"},{"en":"Priority support","bn":"অগ্রাধিকার সাপোর্ট"}]',
   true, false, true, 'crown', 2, 50, 5, null)
on conflict (id) do update set
  name = excluded.name, name_bn = excluded.name_bn, description = excluded.description, description_bn = excluded.description_bn,
  price_monthly = excluded.price_monthly, price_yearly = excluded.price_yearly, features = excluded.features,
  popular = excluded.popular, icon = excluded.icon, sort_order = excluded.sort_order,
  daily_questions = excluded.daily_questions, daily_pdfs = excluded.daily_pdfs, monthly_case_allowance = excluded.monthly_case_allowance;

update public.plans set active = false, price_yearly = null, popular = false, sort_order = 3, daily_questions = 5, daily_pdfs = 5, monthly_case_allowance = null where id = 'researcher';
update public.plans set active = false, price_yearly = null, popular = false, sort_order = 4, daily_questions = null, daily_pdfs = 5, monthly_case_allowance = null where id = 'professional';

insert into public.wallet_accounts (method, number, type, name, enabled)
values ('bkash', '01700 000 000', 'personal', 'Lawsboi', true), ('nagad', '01800 000 000', 'personal', 'Lawsboi', true)
on conflict (method) do nothing;

insert into public.site_settings (key, value)
values
  ('assistant_limits', '{"free": 5, "researcher": 30, "professional": null}'),
  ('contact', '{"email": "support@lawsboi.com", "phone": "", "whatsapp": "", "replyTime": {"en": "We usually reply within 24 hours.", "bn": "সাধারণত ২৪ ঘণ্টার মধ্যে উত্তর দিই।"}, "hours": {"en": "Sun – Thu, 10:00 AM – 6:00 PM (BST)", "bn": "রবি – বৃহস্পতি, সকাল ১০টা – সন্ধ্যা ৬টা"}, "office": {"en": "Dhaka, Bangladesh", "bn": "ঢাকা, বাংলাদেশ"}, "officeNote": {"en": "Full address available on request", "bn": "পূর্ণ ঠিকানা অনুরোধে জানানো হয়"}}')
on conflict (key) do nothing;

-- The contact page's own text, for a contact row seeded before these fields had it. Empty fields only: the team's
-- edits stay.
update public.site_settings
set value = value
  || case when coalesce(value -> 'hours' ->> 'en', '') = '' then jsonb_build_object('hours', jsonb_build_object('en', 'Sun – Thu, 10:00 AM – 6:00 PM (BST)', 'bn', 'রবি – বৃহস্পতি, সকাল ১০টা – সন্ধ্যা ৬টা')) else '{}'::jsonb end
  || case when coalesce(value -> 'office' ->> 'en', '') = '' then jsonb_build_object('office', jsonb_build_object('en', 'Dhaka, Bangladesh', 'bn', 'ঢাকা, বাংলাদেশ')) else '{}'::jsonb end
  || case when coalesce(value -> 'officeNote' ->> 'en', '') = '' then jsonb_build_object('officeNote', jsonb_build_object('en', 'Full address available on request', 'bn', 'পূর্ণ ঠিকানা অনুরোধে জানানো হয়')) else '{}'::jsonb end
where key = 'contact';

insert into public.site_pages (slug, path, fixed) values ('privacy', '/privacy', false), ('disclaimer', '/disclaimer', false), ('about', '/about', true)
on conflict (slug) do nothing;
