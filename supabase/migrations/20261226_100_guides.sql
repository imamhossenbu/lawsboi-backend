-- Legal guides: plain-language, step-by-step articles on common legal problems (/guides on the reader site), in both
-- languages, written and published by the team. Bodies are Markdown. The reviewer's name and designation are optional.

create table public.guides (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  public_id text generated always as ('GDE-' || lpad(number::text, 5, '0')) stored unique,
  slug text not null unique,
  title text not null,
  title_bn text not null default '',
  summary text not null default '',
  summary_bn text not null default '',
  body text not null default '',
  body_bn text not null default '',
  category text not null default 'other' check (category in ('money', 'land', 'family', 'criminal', 'work', 'other')),
  cover_url text,
  -- Shown on the page only when a name is given
  reviewer_name text not null default '',
  reviewer_name_bn text not null default '',
  reviewer_title text not null default '',
  reviewer_title_bn text not null default '',
  -- When the text was last compared with the law
  checked_on date,
  -- Lower comes first within the list
  sort_order integer not null default 100,
  status public.content_status not null default 'draft',
  published_at timestamptz,
  author_id uuid references public.team_members (id) on delete set null,
  views integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index guides_published_idx on public.guides (status, sort_order);
-- Not for views: a read isn't an edit, and the page and the sitemap show this date
create trigger guides_updated_at before update of slug, title, title_bn, summary, summary_bn, body, body_bn, category, cover_url,
  reviewer_name, reviewer_name_bn, reviewer_title, reviewer_title_bn, checked_on, sort_order, status on public.guides for each row execute function public.set_updated_at();
alter table public.guides enable row level security;
-- No policies: only the API reads or writes them.

-- Counts a read in one statement, so two at once both count
create or replace function public.guide_read(p_slug text) returns void language plpgsql as $$
begin
  update public.guides set views = views + 1 where slug = p_slug and status = 'published';
end $$;

-- Whoever may do something with news may do the same with guides: roles' starting sets and members' own
update public.team_roles r set permissions = (
  select array_agg(distinct p) from unnest(r.permissions || array(select replace(x, 'news.', 'guides.') from unnest(r.permissions) x where x like 'news.%')) p
) where exists (select 1 from unnest(r.permissions) x where x like 'news.%');
update public.team_members m set permissions = (
  select array_agg(distinct p) from unnest(m.permissions || array(select replace(x, 'news.', 'guides.') from unnest(m.permissions) x where x like 'news.%')) p
) where exists (select 1 from unnest(m.permissions) x where x like 'news.%');
