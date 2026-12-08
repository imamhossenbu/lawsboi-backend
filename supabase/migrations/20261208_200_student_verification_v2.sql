-- Student verification on its own, before checkout (like the big student programmes): the reader gives their full
-- name (it must match the account), university, session, a university email confirmed with a code, and a
-- document — the student ID card, or a transcript or fee receipt when there is no card. The team approves or
-- rejects it; a student without a university email talks to support and the team approves them by hand
-- (source 'manual'). Only an approved student can buy the Students plan. Older rows came with a checkout payment
-- (source 'checkout').

alter table public.student_verifications
  add column if not exists full_name text not null default '',
  add column if not exists uni_email text not null default '',
  add column if not exists uni_email_verified_at timestamptz,
  add column if not exists doc_type text not null default 'id_card',
  add column if not exists reason text,
  add column if not exists note text not null default '',
  add column if not exists source text not null default 'checkout';

alter table public.student_verifications drop constraint if exists student_verifications_doc_type;
alter table public.student_verifications add constraint student_verifications_doc_type check (doc_type in ('id_card', 'transcript', 'fee_receipt', 'none'));
alter table public.student_verifications drop constraint if exists student_verifications_source;
alter table public.student_verifications add constraint student_verifications_source check (source in ('checkout', 'self', 'manual'));
alter table public.student_verifications drop constraint if exists student_verifications_reason;
alter table public.student_verifications add constraint student_verifications_reason check (reason is null or reason in ('name_mismatch', 'unclear_document', 'not_student', 'expired', 'other'));
-- A manual approval has no document
alter table public.student_verifications alter column id_card_path drop not null;
create index if not exists student_verifications_status on public.student_verifications (status, created_at desc);

-- The university email is confirmed with the same one-time codes as sign-up
alter type public.otp_purpose add value if not exists 'student';

-- An upgrade invoice: the unused part of the reader's current plan comes off the price
alter table public.payment_quotes
  add column if not exists credit integer not null default 0 check (credit >= 0),
  add column if not exists credit_plan text,
  add column if not exists credit_until timestamptz;
