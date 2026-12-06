-- A monthly payment can buy several months at once (1–24): the amount is that many months, and verifying it moves
-- the renewal date on by as many months. A yearly payment is always one year.
alter table public.payments add column if not exists months smallint not null default 1;
alter table public.payments drop constraint if exists payments_months_range;
alter table public.payments add constraint payments_months_range check (months between 1 and 24 and (cycle = 'monthly' or months = 1));
