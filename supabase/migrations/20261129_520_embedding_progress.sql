-- How far Lexi's semantic index has got, phase by phase, for the admin's AI Assistant page: each phase's sources
-- with text to embed, and how many of them have at least one embedded chunk. The core acts match CORE_LAWS in
-- src/modules/assistant/indexer.ts.
create or replace function public.embedding_progress()
returns table (phase text, total bigint, done bigint, chunks bigint)
language sql
stable
security definer
set search_path = public
as $$
  with core(slug) as (values ('penal-code-1860'), ('crpc-1898'), ('cpc-1908'), ('evidence-act-1872'), ('contract-act-1872'), ('constitution-1972')),
  sections as (
    select s.law_slug, s.n, s.law_slug in (select slug from core) as is_core
    from law_sections s join laws l on l.slug = s.law_slug and l.published
    -- A repealed or empty section has nothing to embed
    where jsonb_typeof(s.body) = 'array' and jsonb_array_length(s.body) > 0
  ),
  section_chunks as (
    select split_part(ref, '|', 1) as law_slug, split_part(ref, '|', 2) as n, count(*) as chunks
    from ai_chunks where kind = 'section' group by 1, 2
  ),
  done_of(kind, ref, chunks) as (select kind, ref, count(*) from ai_chunks where kind <> 'section' group by kind, ref)
  select 'core-sections', count(*) filter (where s.is_core), count(c.n) filter (where s.is_core), coalesce(sum(c.chunks) filter (where s.is_core), 0)::bigint
    from sections s left join section_chunks c on c.law_slug = s.law_slug and c.n = s.n
  union all
  select 'rules', (select count(*) from law_rules where jsonb_typeof(body) = 'array' and jsonb_array_length(body) > 0), (select count(*) from done_of where kind = 'rule'), (select coalesce(sum(chunks), 0)::bigint from done_of where kind = 'rule')
  union all
  select 'judgments', (select count(*) from judgments where published), (select count(*) from done_of where kind = 'judgment'), (select coalesce(sum(chunks), 0)::bigint from done_of where kind = 'judgment')
  union all
  select 'other-sections', count(*) filter (where not s.is_core), count(c.n) filter (where not s.is_core), coalesce(sum(c.chunks) filter (where not s.is_core), 0)::bigint
    from sections s left join section_chunks c on c.law_slug = s.law_slug and c.n = s.n
  union all
  select 'intl-instruments', (select count(*) from intl_instruments where published and has_text), (select count(*) from done_of where kind = 'intl_instrument'), (select coalesce(sum(chunks), 0)::bigint from done_of where kind = 'intl_instrument')
  union all
  select 'intl-cases', (select count(*) from intl_cases where published and has_text), (select count(*) from done_of where kind = 'intl_case'), (select coalesce(sum(chunks), 0)::bigint from done_of where kind = 'intl_case');
$$;
revoke all on function public.embedding_progress() from public, anon, authenticated;
