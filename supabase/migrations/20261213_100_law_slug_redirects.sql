-- Laws can be renamed: a new slug carries every table that points at the law with it (on update cascade), and the
-- old one is kept here so links to it (search engines, bookmarks, saved items) are sent to the new address.

alter table public.judgment_laws drop constraint judgment_laws_law_slug_fkey,
  add constraint judgment_laws_law_slug_fkey foreign key (law_slug) references public.laws (slug) on delete cascade on update cascade;
alter table public.law_orders drop constraint law_orders_law_slug_fkey,
  add constraint law_orders_law_slug_fkey foreign key (law_slug) references public.laws (slug) on delete cascade on update cascade;
alter table public.law_parts drop constraint law_parts_law_slug_fkey,
  add constraint law_parts_law_slug_fkey foreign key (law_slug) references public.laws (slug) on delete cascade on update cascade;
alter table public.law_rules drop constraint law_rules_law_slug_fkey,
  add constraint law_rules_law_slug_fkey foreign key (law_slug) references public.laws (slug) on delete cascade on update cascade;
alter table public.law_sections drop constraint law_sections_law_slug_fkey,
  add constraint law_sections_law_slug_fkey foreign key (law_slug) references public.laws (slug) on delete cascade on update cascade;
alter table public.provision_links drop constraint provision_links_from_law_fkey,
  add constraint provision_links_from_law_fkey foreign key (from_law) references public.laws (slug) on delete cascade on update cascade;
alter table public.provision_links drop constraint provision_links_to_law_fkey,
  add constraint provision_links_to_law_fkey foreign key (to_law) references public.laws (slug) on delete cascade on update cascade;

create table public.law_slug_redirects (
  old_slug text primary key,
  new_slug text not null references public.laws (slug) on delete cascade on update cascade,
  created_at timestamptz not null default now()
);
create index law_slug_redirects_new_idx on public.law_slug_redirects (new_slug);
alter table public.law_slug_redirects enable row level security;

-- A law renamed again moves its earlier addresses along too, so a redirect never points at another redirect
create or replace function public.law_slug_moved() returns trigger language plpgsql as $$
begin
  if new.slug is distinct from old.slug then
    delete from public.law_slug_redirects where old_slug = new.slug;
    insert into public.law_slug_redirects (old_slug, new_slug) values (old.slug, new.slug)
      on conflict (old_slug) do update set new_slug = excluded.new_slug;
  end if;
  return new;
end $$;
create trigger laws_slug_moved after update of slug on public.laws for each row execute function public.law_slug_moved();
