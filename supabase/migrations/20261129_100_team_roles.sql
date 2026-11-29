-- Team roles the admins can add: until now a role was one of three fixed values (admin, editor, support). Each role
-- now has a row with its name and the actions a new member of that role starts with; an admin can add, rename,
-- re-preset and delete roles in Settings → Team. "admin" stays special (it holds every action, whatever its row
-- says) and the three built-in roles can't be deleted. Safe to run again.

create table if not exists public.team_roles (
  key text primary key check (key ~ '^[a-z][a-z0-9-]{1,39}$'),
  name text not null,
  name_bn text not null default '',
  -- The actions a member of this role starts with ("payments.refund"…); ignored for admin
  permissions text[] not null default '{}',
  builtin boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists team_roles_updated_at on public.team_roles;
create trigger team_roles_updated_at before update on public.team_roles for each row execute function public.set_updated_at();
alter table public.team_roles enable row level security;
-- No policies: only the API reads or writes them.

insert into public.team_roles (key, name, name_bn, permissions, builtin, sort) values
  ('admin', 'Administrator', 'অ্যাডমিনিস্ট্রেটর', '{}', true, 10),
  ('editor', 'Content editor', 'কনটেন্ট এডিটর', array[
    'dashboard.view', 'content.view', 'content.edit', 'content.publish', 'laws.view', 'laws.add', 'laws.edit',
    'laws.translate', 'laws.cases', 'laws.link', 'assistant.view', 'announcements.view', 'announcements.write',
    'news.view', 'news.write', 'news.publish'], true, 20),
  ('support', 'Support agent', 'সাপোর্ট এজেন্ট', array[
    'dashboard.view', 'users.view', 'plans.view', 'payments.view', 'payments.verify', 'payments.reject',
    'support.view', 'support.reply', 'support.note', 'support.assign', 'support.status', 'support.create',
    'messages.view', 'messages.reply', 'messages.manage'], true, 30)
on conflict (key) do update set builtin = true;

-- The member's role becomes a key into team_roles (the old enum type is left in place, unused).
do $$
begin
  if (select data_type from information_schema.columns where table_schema = 'public' and table_name = 'team_members' and column_name = 'role') <> 'text' then
    alter table public.team_members alter column role drop default;
    alter table public.team_members alter column role type text using role::text;
    alter table public.team_members alter column role set default 'support';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'team_members_role_fkey') then
    alter table public.team_members add constraint team_members_role_fkey foreign key (role) references public.team_roles (key) on update cascade;
  end if;
end $$;
