-- Case analysis, case comparison and citation export were sold on Pro and Team but aren't built (feature_flags says
-- "notBuilt"), so they leave the Pro card and the comparison table until they are. Safe to run again.

update plans set features = (
  select jsonb_agg(f order by i) from jsonb_array_elements(features) with ordinality as x(f, i)
  where f->>'en' <> 'Case analysis & comparison (AI)')
where id = 'pro';

update site_settings set value = (
  select jsonb_agg(r order by i) from jsonb_array_elements(value) with ordinality as x(r, i)
  where r->>'key' not in ('caseAnalysis', 'caseComparison', 'citationExport'))
where key = 'feature_matrix';
