-- The name people search a law by, when it differs from its long title: "Speedy Trial Act, 2002" for
-- "The Law and Order Disruption Crimes (Speedy Trial) Act, 2002". The reader site leads its page titles with it,
-- and the catalogue search matches it.

alter table public.laws add column short_name text, add column short_name_bn text;

alter table public.laws drop column search;
alter table public.laws add column search tsvector
  generated always as (
    to_tsvector('simple', public.latin_digits(
      coalesce(title, '') || ' ' || coalesce(title_bn, '') || ' ' || coalesce(short_name, '') || ' ' ||
      coalesce(short_name_bn, '') || ' ' || coalesce(act_no, '') || ' ' || coalesce(act_no_bn, '') || ' ' ||
      coalesce(description, '') || ' ' || coalesce(description_bn, '') || ' ' || slug
    ))
  ) stored;
create index laws_search_idx on public.laws using gin (search);

update public.laws set short_name = 'Speedy Trial Act, 2002', short_name_bn = 'দ্রুত বিচার আইন, ২০০২'
  where slug = 'law-and-order-disruption-crimes-speedy-trial-act-2002';
