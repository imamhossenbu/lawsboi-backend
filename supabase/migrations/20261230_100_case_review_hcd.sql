-- Three more things to check, met in the High Court Division's judgments: names of the parties the script couldn't read
-- cleanly, and a judgment whose date or bench it didn't find.

alter table public.judgments drop constraint judgments_review_notes_check;
alter table public.judgments add constraint judgments_review_notes_check
  check (review_notes <@ array['sensitive', 'broken_text', 'dates_differ', 'date_from_hearing', 'no_author', 'case_no_differs', 'parties_unsure', 'no_date', 'no_bench']);

notify pgrst, 'reload schema';
