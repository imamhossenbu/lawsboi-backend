-- Pricing phase 1: per-plan limits as columns, the new Students and Pro plans, student ID verification and a
-- log of PDF downloads. The old Researcher and Professional plans stay (their subscribers keep them) but are
-- switched off for new sign-ups, with their old allowances carried over.

alter table public.plans
  add column if not exists daily_questions int,                                  -- null = no daily cap
  add column if not exists daily_pdfs int not null default 0,
  add column if not exists monthly_case_allowance int,                           -- null = not metered
  add column if not exists kind text not null default 'personal' check (kind in ('personal', 'team', 'university'));

-- At most one plan is "popular"; clear it before Pro takes the mark.
update public.plans set popular = false where popular and id <> 'pro';

insert into public.plans (id, name, name_bn, description, description_bn, price_monthly, price_yearly, features, active, is_default, popular, icon, sort_order, daily_questions, daily_pdfs, monthly_case_allowance)
values
  ('free', 'Free', 'ফ্রি', 'Read the laws and a few judgments, and ask the assistant a few questions each day.', 'আইন আর কয়েকটি রায় পড়ুন, আর রোজ কয়েকটি প্রশ্ন করুন সহকারীকে।', 0, null,
   '[{"en":"All laws","bn":"সব আইন"},{"en":"5 questions a day","bn":"দিনে ৫টি প্রশ্ন"},{"en":"5 saved items","bn":"৫টি সংরক্ষিত আইটেম"}]',
   true, true, false, 'gift', 0, 5, 0, null),
  ('students', 'Students', 'শিক্ষার্থী', 'For law students: more questions, PDF downloads and national cases. Needs a student ID.', 'আইনের শিক্ষার্থীদের জন্য: বেশি প্রশ্ন, পিডিএফ ডাউনলোড আর দেশের মামলা। ছাত্র পরিচয়পত্র লাগবে।', 99, null,
   '[{"en":"20 questions a day","bn":"দিনে ২০টি প্রশ্ন"},{"en":"2 PDF downloads a day","bn":"দিনে ২টি পিডিএফ ডাউনলোড"},{"en":"100 cases a month","bn":"মাসে ১০০টি মামলা"},{"en":"Student ID verification","bn":"ছাত্র পরিচয়পত্র যাচাই"}]',
   true, false, false, 'cap', 1, 20, 2, 100),
  ('pro', 'Pro', 'প্রো', 'For working lawyers and researchers: the highest limits.', 'পেশাজীবী আইনজীবী ও গবেষকদের জন্য: সর্বোচ্চ সীমা।', 299, null,
   '[{"en":"50 questions a day","bn":"দিনে ৫০টি প্রশ্ন"},{"en":"5 PDF downloads a day","bn":"দিনে ৫টি পিডিএফ ডাউনলোড"},{"en":"All laws and judgments","bn":"সব আইন ও রায়"}]',
   true, false, true, 'crown', 2, 50, 5, null)
on conflict (id) do update set
  name = excluded.name, name_bn = excluded.name_bn, description = excluded.description, description_bn = excluded.description_bn,
  price_monthly = excluded.price_monthly, price_yearly = excluded.price_yearly, features = excluded.features,
  popular = excluded.popular, icon = excluded.icon, sort_order = excluded.sort_order,
  daily_questions = excluded.daily_questions, daily_pdfs = excluded.daily_pdfs, monthly_case_allowance = excluded.monthly_case_allowance;

update public.plans set active = false, price_yearly = null, popular = false, sort_order = 3, daily_questions = 5, daily_pdfs = 5, monthly_case_allowance = null where id = 'researcher';
update public.plans set active = false, price_yearly = null, popular = false, sort_order = 4, daily_questions = null, daily_pdfs = 5, monthly_case_allowance = null where id = 'professional';

-- A student's ID card, reviewed by the team before the Students plan is switched on.
create table public.student_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  payment_id uuid references public.payments (id),
  university text not null,
  session text not null,
  id_card_path text not null,
  status text not null default 'awaiting' check (status in ('awaiting', 'approved', 'rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz default now()
);
create unique index student_verifications_one_awaiting on public.student_verifications (user_id) where status = 'awaiting';

alter table public.student_verifications enable row level security;
-- No policies: only the API reads or writes it.

-- One row per PDF handed out, for the plans' daily PDF allowance.
create table public.pdf_downloads (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null check (kind in ('law', 'judgment')),
  slug text not null,
  org_id uuid,
  at timestamptz not null default now()
);
create index pdf_downloads_user_idx on public.pdf_downloads (user_id, at);

alter table public.pdf_downloads enable row level security;
-- No policies: only the API reads or writes it.
