-- Reminder mails before a campus licence ends (3 days and 1 day). Each is claimed with a conditional update on these
-- columns so concurrent cron ticks never mail twice; the admin edit resets them when active_until changes, so the
-- next term gets its own reminders.
alter table public.organizations add column if not exists reminded_at timestamptz;
alter table public.organizations add column if not exists reminded_1d_at timestamptz;
