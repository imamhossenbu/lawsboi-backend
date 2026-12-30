-- Case comparison is built now (GET /catalogue/compare), so it is switched on and Pro and Team list it again. Apply
-- once the reader site with /dashboard/compare is live. Safe to run again.

update feature_flags set enabled = true, rollout = null, reader_today = 'enforced', pages = '{/dashboard/cases/[slug],/dashboard/compare}', updated_at = now() where id = 'caseComparison';

update plans set features = (
  select jsonb_agg(f order by i) from (
    select f, i::numeric from jsonb_array_elements(features) with ordinality as x(f, i) where f->>'en' <> 'Compare judgments side by side'
    union all select '{"en": "Compare judgments side by side", "bn": "পাশাপাশি রায় তুলনা"}'::jsonb, 5.4) y)
where id = 'pro';

update site_settings set value = (
  select jsonb_agg(r order by i) from (
    select r, i::numeric from jsonb_array_elements(value) with ordinality as x(r, i) where r->>'key' <> 'caseComparison'
    union all select '{"key": "caseComparison", "free": false, "students": false, "pro": true, "team": true,
      "label": {"en": "Case comparison", "bn": "মামলা তুলনা"}}'::jsonb, 9.4) y)
where key = 'feature_matrix';
