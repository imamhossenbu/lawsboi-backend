-- Pricing phase 2: the Team plan (one payment, up to 5 members at Pro limits), seat counts on payments and
-- subscriptions, the group tables, and richer feature lines on the plan cards. Everything is additive and safe to
-- run again. The team plan row is inserted with active = false: the database is shared with production, so the plan
-- stays hidden until all three apps are deployed; the rollout flips it live.

alter table public.payments add column if not exists seats int;
alter table public.subscriptions add column if not exists seats int;

create table if not exists public.team_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  seats int not null,
  subscription_id uuid not null references public.subscriptions (id),
  created_at timestamptz not null default now()
);
create unique index if not exists team_groups_owner on public.team_groups (owner_id);

create table if not exists public.team_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.team_groups (id) on delete cascade,
  user_id uuid references public.profiles (id),
  invited_email text not null,
  token text not null unique,
  status text not null default 'invited' check (status in ('invited', 'active')),
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  unique (group_id, invited_email)
);
create unique index if not exists team_members_user on public.team_group_members (user_id) where user_id is not null;

alter table public.team_groups enable row level security;
alter table public.team_group_members enable row level security;
-- No policies: only the API reads or writes them.

-- The team plan. Re-running resets its copy and limits but never switches it on (active is left alone on conflict).
insert into public.plans (id, name, name_bn, description, description_bn, price_monthly, price_yearly, features, active, is_default, popular, icon, sort_order, kind, daily_questions, daily_pdfs, monthly_case_allowance)
values
  ('team', 'Team', 'টিম', 'For chambers and small firms: one payment, up to 5 members, everyone at Pro limits.', 'চেম্বার ও ছোট ফার্মের জন্য: একটি পেমেন্ট, ৫ জন পর্যন্ত সদস্য, সবার জন্য প্রো-র সীমা।', 249, null,
   '[{"en":"Everything in Pro","bn":"প্রো-র সবকিছু"},{"en":"Up to 5 members, one payment","bn":"৫ জন পর্যন্ত সদস্য, একটি পেমেন্ট"},{"en":"Owner adds and removes members","bn":"মালিক সদস্য যোগ ও বাদ দিতে পারেন"},{"en":"Each member gets 50 questions & 5 PDFs a day","bn":"প্রতিজন সদস্য দিনে ৫০টি প্রশ্ন ও ৫টি পিডিএফ পাবেন"}]',
   false, false, false, 'layers', 3, 'team', 50, 5, null)
on conflict (id) do update set
  name = excluded.name, name_bn = excluded.name_bn, description = excluded.description, description_bn = excluded.description_bn,
  price_monthly = excluded.price_monthly, price_yearly = excluded.price_yearly, features = excluded.features,
  popular = excluded.popular, icon = excluded.icon, sort_order = excluded.sort_order, kind = excluded.kind,
  daily_questions = excluded.daily_questions, daily_pdfs = excluded.daily_pdfs, monthly_case_allowance = excluded.monthly_case_allowance;

-- Richer feature lines on the plan cards.
update public.plans set features = '[
  {"en":"All laws","bn":"সব আইন"},
  {"en":"5 questions a day","bn":"দিনে ৫টি প্রশ্ন"},
  {"en":"3 cases a month","bn":"মাসে ৩টি মামলা"},
  {"en":"5 saved items","bn":"৫টি সংরক্ষিত আইটেম"}
]'::jsonb where id = 'free';

update public.plans set features = '[
  {"en":"All laws & international cases","bn":"সব আইন ও আন্তর্জাতিক মামলা"},
  {"en":"Any 100 national cases a month","bn":"মাসে যেকোনো ১০০টি দেশীয় মামলা"},
  {"en":"20 questions a day","bn":"দিনে ২০টি প্রশ্ন"},
  {"en":"2 PDF downloads a day","bn":"দিনে ২টি পিডিএফ ডাউনলোড"},
  {"en":"Unlimited saved items","bn":"সীমাহীন সংরক্ষিত আইটেম"}
]'::jsonb where id = 'students';

update public.plans set features = '[
  {"en":"All laws and judgments","bn":"সব আইন ও রায়"},
  {"en":"50 questions a day","bn":"দিনে ৫০টি প্রশ্ন"},
  {"en":"5 PDF downloads a day","bn":"দিনে ৫টি পিডিএফ ডাউনলোড"},
  {"en":"Unlimited saved items","bn":"সীমাহীন সংরক্ষিত আইটেম"},
  {"en":"Advanced search & filters","bn":"উন্নত সার্চ ও ফিল্টার"},
  {"en":"Case analysis & comparison (AI)","bn":"মামলা বিশ্লেষণ ও তুলনা (এআই)"},
  {"en":"Priority support","bn":"অগ্রাধিকার সাপোর্ট"}
]'::jsonb where id = 'pro';

-- Pricing comparison table: the team column starts as a copy of pro's value. Fill-only: rows that already have a
-- team value (set by the team in the admin) are left alone.
update public.site_settings
set value = (
  select jsonb_agg(case when jsonb_typeof(r.row) = 'object' and r.row ? 'pro' and not r.row ? 'team'
                        then r.row || jsonb_build_object('team', r.row -> 'pro') else r.row end
                   order by r.ord)
  from jsonb_array_elements(value) with ordinality as r(row, ord)
)
where key = 'feature_matrix' and jsonb_typeof(value) = 'array';

-- Feature flags: team gets pro's access and allowance entries where it has none.
update public.feature_flags
set access = access || jsonb_build_object('team', access -> 'pro')
where jsonb_typeof(access) = 'object' and access ? 'pro' and not access ? 'team';

update public.feature_flags
set allowance = jsonb_set(allowance, '{team}', allowance -> 'pro')
where allowance is not null and jsonb_typeof(allowance) = 'object' and allowance ? 'pro' and not allowance ? 'team';
