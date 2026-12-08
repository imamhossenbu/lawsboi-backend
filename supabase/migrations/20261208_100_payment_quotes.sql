-- Invoices sent before payment: an office or company asks for an invoice first, the team makes one out to it for a
-- reader's account (plan, cycle, months, seats and the amount fixed here), and the reader pays it from the dashboard.
-- The payment carries the quote, so verifying it starts that plan and marks the quote paid; its receipt is made out
-- to the same office.

create table if not exists public.payment_quotes (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  public_id text generated always as ('QUO-' || lpad(number::text, 6, '0')) stored unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id text not null references public.plans (id),
  cycle public.billing_cycle not null,
  months smallint not null default 1,
  seats smallint,
  amount integer not null check (amount > 0),
  bill_to_name text not null,
  bill_to_address text not null default '',
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'paid', 'canceled')),
  payment_id uuid references public.payments (id) on delete set null,
  created_by uuid references public.team_members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_quotes_months_range check (months between 1 and 24 and (cycle = 'monthly' or months = 1))
);
create index if not exists payment_quotes_user on public.payment_quotes (user_id, status);
create index if not exists payment_quotes_status on public.payment_quotes (status, created_at desc);
drop trigger if exists payment_quotes_updated_at on public.payment_quotes;
create trigger payment_quotes_updated_at before update on public.payment_quotes for each row execute function public.set_updated_at();

alter table public.payment_quotes enable row level security;
-- No policies: only the API reads or writes them.

alter table public.payments add column if not exists quote_id uuid references public.payment_quotes (id) on delete set null;
create index if not exists payments_quote on public.payments (quote_id) where quote_id is not null;
