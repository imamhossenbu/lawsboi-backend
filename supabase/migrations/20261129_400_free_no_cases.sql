-- Cases are for paid plans: visitors and free accounts read no case judgments, national or international, and
-- Lexi answers signed-in readers only (both enforced by the API). The free plan's card and the pricing table say so.
-- Safe to run again.

update public.plans
set description = 'Read the laws and ask Lexi a few questions each day. Case judgments come with a paid plan.',
    description_bn = 'আইন পড়ুন আর রোজ Lexi-কে কয়েকটি প্রশ্ন করুন। মামলার রায় পেইড প্ল্যানে।',
    features = '[{"en":"All laws","bn":"সব আইন"},{"en":"5 questions a day","bn":"দিনে ৫টি প্রশ্ন"},{"en":"Cases on paid plans","bn":"মামলা পেইড প্ল্যানে"},{"en":"5 saved items","bn":"৫টি সংরক্ষিত আইটেম"}]'::jsonb
where id = 'free';

-- Pricing comparison: free gets no case judgments and no international cases
update public.site_settings
set value = (
  select jsonb_agg(case when jsonb_typeof(r.row) = 'object' and r.row->>'key' in ('judgments', 'internationalCases')
                        then r.row || '{"free": false}'::jsonb else r.row end
                   order by r.ord)
  from jsonb_array_elements(value) with ordinality as r(row, ord)
)
where key = 'feature_matrix' and jsonb_typeof(value) = 'array';
