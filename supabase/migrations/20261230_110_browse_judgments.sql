-- One page of the judgments that match a search, with how many there are per court, type and year. Each count leaves its
-- own filter out, so its numbers say what choosing it would show. The lists used to be filtered in the browser, which
-- stopped working at thousands of judgments.

-- `contains` holds a pattern per word: a citation's own dots and brackets don't have to be typed.

create or replace function public.browse_judgments(
  tsq text default null, contains text[] default null, contains_in text default 'title',
  courts text[] default null, types text[] default null, year_from integer default null, year_to integer default null,
  law_slugs text[] default null, keyword text default null, drafts boolean default false,
  sort text default 'latest', phrase text default null, max_rows integer default 24, skip_rows integer default 0
) returns jsonb
language sql stable
set search_path to 'public'
as $$
  with found as materialized (
    select j.slug, j.title, j.court, j.type, j.decided_on, extract(year from j.decided_on)::integer as y,
      browse_judgments.courts is null or j.court = any (browse_judgments.courts) as in_court,
      browse_judgments.types is null or j.type = any (browse_judgments.types) as in_type,
      (year_from is null or j.decided_on >= make_date(year_from, 1, 1)) and (year_to is null or j.decided_on <= make_date(year_to, 12, 31)) as in_years,
      case when sort = 'relevance' then
        coalesce(ts_rank(j.search, to_tsquery('simple', tsq)), 0) + case when j.title ilike phrase or j.citation ilike phrase or j.case_no ilike phrase then 10 else 0 end
      else 0 end as score
    from judgments j
    where (drafts or j.published)
      and (tsq is null or j.search @@ to_tsquery('simple', tsq))
      and (contains is null
        or contains_in = 'title' and (j.title ilike all (contains) or j.title_tr ilike all (contains))
        or contains_in = 'citation' and (j.citation ilike all (contains) or j.case_no ilike all (contains))
        or contains_in = 'any' and (j.title ilike all (contains) or j.citation ilike all (contains)))
      and (law_slugs is null or exists (select 1 from judgment_laws l where l.judgment_slug = j.slug and l.law_slug = any (browse_judgments.law_slugs)))
      and (keyword is null or j.excerpt ilike keyword or array_to_string(j.keywords, ' ') ilike keyword)
  ),
  page as (
    select slug, row_number() over (
      order by
        case when sort = 'relevance' then score end desc,
        case when sort = 'az' then title end,
        case when sort = 'za' then title end desc,
        case when sort = 'oldest' then decided_on end nulls last,
        decided_on desc nulls last, slug
    ) as place
    from found where in_court and in_type and in_years
    order by place limit max_rows offset skip_rows
  )
  select jsonb_build_object(
    'slugs', coalesce((select jsonb_agg(slug order by place) from page), '[]'),
    'total', (select count(*) from found where in_court and in_type and in_years),
    'courts', coalesce((select jsonb_object_agg(court, n) from (select court, count(*) n from found where in_type and in_years group by court) c), '{}'),
    'types', coalesce((select jsonb_object_agg(type, n) from (select type, count(*) n from found where in_court and in_years group by type) t), '{}'),
    'years', coalesce((select jsonb_object_agg(y, n) from (select y, count(*) n from found where in_court and in_type and y is not null group by y) t), '{}'),
    'span', (select jsonb_build_array(extract(year from min(decided_on))::integer, extract(year from max(decided_on))::integer) from judgments where drafts or published)
  );
$$;
revoke execute on function public.browse_judgments from public, anon, authenticated;
grant execute on function public.browse_judgments to service_role;

notify pgrst, 'reload schema';
