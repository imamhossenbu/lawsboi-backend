-- A slice of an international instrument's or case's text, for Lexi's sources: whole judgments run to megabytes,
-- and an answer needs only the passages the semantic search found.
create or replace function public.intl_body_slice(kind text, item text, from_at integer, to_at integer)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select substr(body, from_at + 1, greatest(to_at - from_at, 0))
  from (
    select body from public.intl_instruments where kind = 'intl_instrument' and public_id = item
    union all
    select body from public.intl_cases where kind = 'intl_case' and public_id = item
  ) t
  limit 1;
$$;
revoke all on function public.intl_body_slice(text, text, integer, integer) from public, anon, authenticated;
