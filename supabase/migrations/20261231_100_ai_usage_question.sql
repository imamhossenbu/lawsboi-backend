-- Which question each AI call was made for, so the panel can show what one answer cost. No foreign key on purpose: a
-- question answered while the reader waits gets its row only after the calls. Apply before the API that writes it.
-- Safe to run again.

alter table ai_usage add column if not exists question_id uuid;
create index if not exists ai_usage_question_idx on ai_usage (question_id) where question_id is not null;
create index if not exists ai_usage_user_idx on ai_usage (user_id, at desc) where user_id is not null;

-- Calls made before the column: the same reader's latest question asked in the four minutes before the call
update ai_usage a set question_id = (
  select q.id from assistant_questions q
  where q.user_id = a.user_id and a.at between q.created_at and q.created_at + interval '4 minutes'
  order by q.created_at desc limit 1)
where a.question_id is null and a.user_id is not null and a.purpose like 'assistant.%';

notify pgrst, 'reload schema';
