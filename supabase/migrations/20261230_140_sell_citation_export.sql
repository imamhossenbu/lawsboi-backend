-- Citation export is built now (POST /citations/file), so Pro and Team list it again. Apply once the reader site with
-- the "Cite" button is live. Safe to run again.

update plans set features = (
  select jsonb_agg(f order by i) from (
    select f, i::numeric from jsonb_array_elements(features) with ordinality as x(f, i) where f->>'en' <> 'Citation lists in Word & PDF'
    union all select '{"en": "Citation lists in Word & PDF", "bn": "উদ্ধৃতি তালিকা Word ও PDF-এ"}'::jsonb, 5.5) y)
where id = 'pro';

update site_settings set value = (
  select jsonb_agg(r order by i) from (
    select r, i::numeric from jsonb_array_elements(value) with ordinality as x(r, i) where r->>'key' <> 'citationExport'
    union all select '{"key": "citationExport", "free": false, "students": false, "pro": true, "team": true,
      "label": {"en": "Export citations (Word, PDF)", "bn": "উদ্ধৃতি এক্সপোর্ট (Word, PDF)"}}'::jsonb, 9.5) y)
where key = 'feature_matrix';

update feature_flags set reader_today = 'enforced', pages = '{/dashboard/cases/[slug],/dashboard/laws/[slug],/dashboard/library}', updated_at = now() where id = 'citationExport';
