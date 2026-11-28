-- Subscriptions now end when their own renewal date passes. "expired" is a new status; the two columns record
-- which reminder mails (3 days and 1 day before renews_at) have gone out, so each is sent once.

alter type public.subscription_status add value if not exists 'expired';

alter table public.subscriptions
  add column if not exists reminded_at timestamptz,
  add column if not exists reminded_1d_at timestamptz;
