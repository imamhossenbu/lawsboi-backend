-- A new university licence starts at 2,999 taka a year unless the team sets another price. Existing rows keep theirs.
alter table public.organizations alter column price set default 2999;
