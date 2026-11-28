-- The students and pro plans start with the access and allowance of the legacy plan they replace (researcher and
-- professional), so readers on them don't read as "none" on every flagged feature. Only missing entries are filled:
-- anything the team already set for students or pro stays. Running it again changes nothing.

update feature_flags
set access = jsonb_strip_nulls(jsonb_build_object('students', access -> 'researcher', 'pro', access -> 'professional')) || access
where jsonb_typeof(access) = 'object'
  and ((not access ? 'students' and access ? 'researcher') or (not access ? 'pro' and access ? 'professional'));

-- Allowances are per plan too (null is unlimited, which jsonb_strip_nulls would drop, so the keys are added one by one)
update feature_flags
set allowance = case when not allowance ? 'students' and allowance ? 'researcher' then jsonb_set(allowance, '{students}', allowance -> 'researcher') else allowance end
where allowance is not null and jsonb_typeof(allowance) = 'object';

update feature_flags
set allowance = jsonb_set(allowance, '{pro}', allowance -> 'professional')
where allowance is not null and jsonb_typeof(allowance) = 'object' and not allowance ? 'pro' and allowance ? 'professional';
