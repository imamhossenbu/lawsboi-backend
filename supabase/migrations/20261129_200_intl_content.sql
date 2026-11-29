-- International law is now read on Lawsboi itself rather than linked out: each instrument and case keeps its full
-- text (English and, when the team adds one, Bangla) and the address it was imported from. The old link-only rows
-- were removed on 29 Nov 2026 (backup in data/international/backup-2026-11-29.json); a new import fills these.
-- Additive and safe to run again.

alter table public.intl_instruments add column if not exists body text not null default '';
alter table public.intl_instruments add column if not exists body_bn text not null default '';
alter table public.intl_instruments add column if not exists source_url text not null default '';

alter table public.intl_cases add column if not exists body text not null default '';
alter table public.intl_cases add column if not exists body_bn text not null default '';
alter table public.intl_cases add column if not exists source_url text not null default '';

-- The official address is optional now: an imported text may come only from the source page.
alter table public.intl_instruments alter column url set default '';
alter table public.intl_cases alter column url set default '';

-- Whether there is any text to read, so the list (which leaves the bodies out) can say so cheaply.
alter table public.intl_instruments add column if not exists has_text boolean generated always as (body <> '' or body_bn <> '') stored;
alter table public.intl_cases add column if not exists has_text boolean generated always as (body <> '' or body_bn <> '') stored;
