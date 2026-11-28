-- Pricing phase 3: university site licenses. An organization is a campus with one or more IP ranges; readers
-- connecting from those ranges get Pro-level access, metered against a shared monthly pool. Everything is additive
-- and safe to run again, and nothing here changes what existing readers see.

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  number serial,
  public_id text generated always as ('ORG-' || lpad(number::text, 4, '0')) stored unique,
  name text not null,
  name_bn text not null default '',
  contact_user_id uuid references public.profiles (id) on delete set null,
  -- Campus networks, e.g. 203.0.113.0/24 or 2001:db8::/32. cidr[] so a bad range is rejected at write time.
  ip_ranges cidr[] not null default '{}',
  -- The pool shared by everyone on campus, per calendar month.
  monthly_questions int not null default 1500,
  monthly_pdfs int not null default 1000,
  active_until timestamptz not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists organizations_updated_at on public.organizations;
create trigger organizations_updated_at before update on public.organizations for each row execute function public.set_updated_at();

-- Invoices the admin records by hand when a campus pays (bank transfer, cheque). One row per payment; period is the
-- first of the month the payment covers.
create table if not exists public.org_invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  period date not null,
  amount int not null,
  method text not null default '',
  reference text not null default '',
  paid_at timestamptz not null default now(),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists org_invoices_org on public.org_invoices (org_id, period);

alter table public.organizations enable row level security;
alter table public.org_invoices enable row level security;
-- No policies: only the API reads or writes them.

-- Campus usage is counted on the usage rows themselves, so the pool is a sum over org_id for the month. on delete
-- set null keeps the usage history if an organization is ever removed. (pdf_downloads.org_id already existed without
-- a reference, so its foreign key is added by 710.)
alter table public.assistant_questions add column if not exists org_id uuid references public.organizations (id) on delete set null;
alter table public.pdf_downloads add column if not exists org_id uuid references public.organizations (id) on delete set null;
create index if not exists assistant_questions_org on public.assistant_questions (org_id, created_at) where org_id is not null;
create index if not exists pdf_downloads_org on public.pdf_downloads (org_id, at) where org_id is not null;

-- Which live organization does this address belong to? Live means active and not past its end date. If ranges
-- overlap, the oldest organization wins so the answer is stable.
create or replace function public.org_for_ip(ip inet) returns uuid
language sql stable as $$
  select o.id from public.organizations o
  where o.status = 'active' and o.active_until > now() and ip <<= any (o.ip_ranges)
  order by o.created_at, o.id
  limit 1
$$;
