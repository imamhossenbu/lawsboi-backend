-- International law: the core instruments (treaties, declarations, ILC texts, portals) and the cases of the
-- international courts and tribunals (ICJ, ITLOS, ICC, PCA, IRMCT, regional courts, WTO, PCIJ…), each a link to the
-- official text. The reader site lists them with filters at /international; the team keeps them in admin → Laws →
-- International law. Seeded from data/international/*.csv by scripts/import-international.ts.

create table public.intl_instruments (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  public_id text generated always as ('INS-' || lpad(number::text, 4, '0')) stored unique,
  -- foundational, treaty-law, custom, state-responsibility, human-rights, regional-human-rights, refugee, ihl,
  -- criminal, sea, diplomatic, disarmament, environment, trade, transnational-crime, regional-orgs, portals
  category text not null,
  name text not null,
  name_bn text not null default '',
  -- Adopted or opened for signature; null for portals and databases
  year integer,
  url text not null,
  -- verified: the address was opened and shows the text; pattern: built from the site's address pattern, not yet
  -- opened; portal: a search page or database to find it in; broken: the address answered "not found"
  link_status text not null default 'pattern' check (link_status in ('verified', 'pattern', 'portal', 'broken')),
  publisher text not null default '',
  notes text not null default '',
  notes_bn text not null default '',
  -- The last automated check of the address: its HTTP status (0 = no answer) and when
  http_status integer,
  checked_at timestamptz,
  sort integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index intl_instruments_category_idx on public.intl_instruments (category, sort);
create unique index intl_instruments_name_url_idx on public.intl_instruments (name, url);
create trigger intl_instruments_updated_at before update on public.intl_instruments for each row execute function public.set_updated_at();
alter table public.intl_instruments enable row level security;

create table public.intl_cases (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  public_id text generated always as ('ICS-' || lpad(number::text, 5, '0')) stored unique,
  -- icj, itlos, icc, pca, irmct, ecthr, iacthr, african, cjeu, wto, pcij, investment, hybrid
  court text not null,
  -- "ICJ General List No. 70", "ITLOS Case No. 16", "Situation: Uganda", "Application no. 14038/88"
  case_ref text not null default '',
  name text not null,
  name_bn text not null default '',
  -- contentious, advisory, criminal, situation, arbitration, judgment, communication, report, portal
  kind text not null,
  year integer,
  url text not null,
  link_status text not null default 'pattern' check (link_status in ('verified', 'pattern', 'portal', 'broken')),
  notes text not null default '',
  notes_bn text not null default '',
  http_status integer,
  checked_at timestamptz,
  sort integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index intl_cases_court_idx on public.intl_cases (court, sort);
create unique index intl_cases_court_ref_name_idx on public.intl_cases (court, case_ref, name);
create trigger intl_cases_updated_at before update on public.intl_cases for each row execute function public.set_updated_at();
alter table public.intl_cases enable row level security;
