-- Deleting an account (the reader's own DELETE /me, or the team's) failed for anyone who had sent a student ID:
-- the verification rows held on to the profile. They now go with the account, like the reader's other rows.
alter table public.student_verifications
  drop constraint student_verifications_user_id_fkey,
  add constraint student_verifications_user_id_fkey foreign key (user_id) references public.profiles (id) on delete cascade;
