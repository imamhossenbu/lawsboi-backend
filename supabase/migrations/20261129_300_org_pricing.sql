-- University licences get a price: what the campus pays per term (yearly by default, or monthly, or once), so the
-- panel can show what is still due. The invoices the team records against them now count as revenue, under
-- "university" in the revenue-by-plan chart, dated by when they were paid. Additive and safe to run again.

alter table public.organizations add column if not exists price int not null default 0 check (price >= 0);
alter table public.organizations add column if not exists billing_cycle text not null default 'yearly';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organizations_billing_cycle_check') then
    alter table public.organizations add constraint organizations_billing_cycle_check check (billing_cycle in ('monthly', 'yearly', 'once'));
  end if;
end $$;

create or replace function public.dashboard_series(months_back integer default 12)
returns table (
  month text,
  revenue bigint,
  refunds bigint,
  revenue_by_plan jsonb,
  new_subscriptions bigint,
  total_users bigint,
  active_users bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with months as (
    select
      to_char(m, 'YYYY-MM') as month,
      (m at time zone 'Asia/Dhaka') as starts,
      ((m + interval '1 month') at time zone 'Asia/Dhaka') as ends
    from generate_series(
      date_trunc('month', (now() at time zone 'Asia/Dhaka')) - make_interval(months => months_back - 1),
      date_trunc('month', (now() at time zone 'Asia/Dhaka')),
      interval '1 month'
    ) as m
  )
  select
    mo.month,
    (coalesce((select sum(p.amount) from payments p where p.status in ('verified', 'refunded') and p.reviewed_at >= mo.starts and p.reviewed_at < mo.ends), 0)
      + coalesce((select sum(i.amount) from org_invoices i where i.paid_at >= mo.starts and i.paid_at < mo.ends), 0))::bigint as revenue,
    coalesce((select sum(p.amount) from payments p where p.status = 'refunded' and p.refunded_at >= mo.starts and p.refunded_at < mo.ends), 0)::bigint as refunds,
    coalesce((
      select jsonb_object_agg(x.plan_id, x.amount)
      from (
        select p.plan_id, sum(p.amount) as amount from payments p where p.status in ('verified', 'refunded') and p.reviewed_at >= mo.starts and p.reviewed_at < mo.ends group by p.plan_id
        union all
        select 'university', sum(i.amount) from org_invoices i where i.paid_at >= mo.starts and i.paid_at < mo.ends having count(*) > 0
      ) x
    ), '{}'::jsonb) as revenue_by_plan,
    (select count(*) from subscriptions s where s.started_at >= mo.starts and s.started_at < mo.ends)::bigint as new_subscriptions,
    (select count(*) from profiles u where u.joined_at < mo.ends)::bigint as total_users,
    (select count(*) from profiles u where u.joined_at < mo.ends and u.last_active_at >= mo.starts)::bigint as active_users
  from months mo
  order by mo.month;
$$;
revoke all on function public.dashboard_series(integer) from public, anon, authenticated;
