-- Links between provisions: a section, Order or Rule and the sections, Orders and Rules it goes with. "auto" links are
-- the references read out of the texts ("section 94", "rule 1 of Order XXI", "section 302 of the Penal Code") by
-- scripts/build-provision-links.ts, which replaces them on every run; "curated" links are the ones a lawyer reads
-- together though neither text names the other (CPC s.94 and Order XXXIX, CrPC ss.496–498).
-- A section is (kind 'section', n); an Order is (kind 'order', n); a Rule is (kind 'rule', n, order_n).

create table public.provision_links (
  id bigint generated always as identity primary key,
  from_law text not null references public.laws (slug) on delete cascade,
  from_kind text not null check (from_kind in ('section', 'order', 'rule')),
  from_n text not null,
  from_order text,
  to_law text not null references public.laws (slug) on delete cascade,
  to_kind text not null check (to_kind in ('section', 'order', 'rule')),
  to_n text not null,
  to_order text,
  source text not null default 'auto' check (source in ('auto', 'curated')),
  created_at timestamptz not null default now(),
  check ((from_kind = 'rule') = (from_order is not null)),
  check ((to_kind = 'rule') = (to_order is not null))
);

create unique index provision_links_unique on public.provision_links
  (from_law, from_kind, from_n, coalesce(from_order, ''), to_law, to_kind, to_n, coalesce(to_order, ''));
create index provision_links_from_idx on public.provision_links (from_law, from_kind, from_n);
create index provision_links_to_idx on public.provision_links (to_law, to_kind, to_n);

alter table public.provision_links enable row level security;
create policy "links between published laws are public" on public.provision_links
  for select using (
    exists (select 1 from public.laws l where l.slug = from_law and l.published)
    and exists (select 1 from public.laws l where l.slug = to_law and l.published)
  );
