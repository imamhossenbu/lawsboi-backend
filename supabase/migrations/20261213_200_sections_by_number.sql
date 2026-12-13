-- The section hub (/bd/sections/<n>: section 73 of every law) reads sections by their number across laws
create index if not exists law_sections_n_idx on public.law_sections (n);

-- The numbers worth a hub page: held by two or more published laws numbered in sections, in numeric order
create or replace function public.section_hub_numbers() returns table (n text) language sql stable as $$
  select s.n
  from public.law_sections s join public.laws l on l.slug = s.law_slug
  where l.published and l.unit = 'sections'
  group by s.n
  having count(*) >= 2
  order by (substring(s.n from '^[0-9]+'))::int nulls last, s.n;
$$;
