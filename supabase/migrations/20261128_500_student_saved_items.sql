-- Students get unlimited saved items, as the pricing matrix promises (null is unlimited). Sets only this one key on
-- this one flag; running it again changes nothing.

update feature_flags
set allowance = jsonb_set(allowance, '{students}', 'null'::jsonb)
where id = 'savedItems' and allowance is not null and jsonb_typeof(allowance) = 'object';
