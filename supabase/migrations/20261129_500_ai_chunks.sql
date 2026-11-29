-- Semantic search for Lexi: every provision, judgment, international instrument and case is cut into chunks of about
-- 1,500 characters, each embedded as a short vector (gemini-embedding-001 at 256 dimensions, stored in half
-- precision). Only the vector and where the chunk sits in its source are kept; the text is read from the source
-- tables when an answer is written. Built by scripts/embed-library.ts; safe to run again.

create extension if not exists vector with schema extensions;

create table if not exists public.ai_chunks (
  id bigserial primary key,
  -- section, rule, judgment, intl_instrument, intl_case
  kind text not null check (kind in ('section', 'rule', 'judgment', 'intl_instrument', 'intl_case')),
  -- "cpc-1908|151" (section), "cpc-1908|39|1" (rule), the judgment's slug, or the international public id
  ref text not null,
  part integer not null default 0,
  -- Where the chunk is in its source: paragraph indexes for a judgment, character offsets for the others
  span_from integer not null default 0,
  span_to integer not null default 0,
  title text not null default '',
  -- md5 of the embedded text, so a rebuild only re-embeds what changed
  hash text not null,
  embedding extensions.halfvec(256) not null,
  updated_at timestamptz not null default now(),
  unique (kind, ref, part)
);
create index if not exists ai_chunks_ref_idx on public.ai_chunks (kind, ref);
create index if not exists ai_chunks_embedding_idx on public.ai_chunks using hnsw (embedding extensions.halfvec_cosine_ops);
alter table public.ai_chunks enable row level security;
-- No policies: only the API reads or writes them.

-- The chunks nearest a query vector, best first, among the given kinds (all kinds when the list is empty).
create or replace function public.match_chunks(query text, kinds text[] default '{}', max_rows integer default 20)
returns table (id bigint, kind text, ref text, part integer, span_from integer, span_to integer, title text, similarity real)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select c.id, c.kind, c.ref, c.part, c.span_from, c.span_to, c.title,
         (1 - (c.embedding <=> query::extensions.halfvec(256)))::real as similarity
  from public.ai_chunks c
  where coalesce(array_length(kinds, 1), 0) = 0 or c.kind = any (kinds)
  order by c.embedding <=> query::extensions.halfvec(256)
  limit max_rows;
$$;
revoke all on function public.match_chunks(text, text[], integer) from public, anon, authenticated;
