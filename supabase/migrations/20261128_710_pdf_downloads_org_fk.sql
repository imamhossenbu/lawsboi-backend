-- pdf_downloads.org_id was created without a reference by the pricing-plans migration, so the
-- "add column if not exists ... references" in 700 was skipped for it. Add the foreign key here:
-- clear any orphan values first so the constraint can be created, and only add it when missing.
update public.pdf_downloads set org_id = null
where org_id is not null and not exists (select 1 from public.organizations o where o.id = pdf_downloads.org_id);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pdf_downloads_org_id_fkey') then
    alter table public.pdf_downloads add constraint pdf_downloads_org_id_fkey
      foreign key (org_id) references public.organizations (id) on delete set null;
  end if;
end $$;
