-- The pricing page's comparison table for the new plans: free, students and pro (the old researcher and
-- professional columns are gone). One row per feature in display order; values per plan are true/false, "limited",
-- "unlimited" or a number (a cap: questions and PDFs a day, judgments a month). A plain update of the setting row,
-- so it can run again, and the team can still change it from the admin afterwards.
insert into public.site_settings (key, value)
values ('feature_matrix', '[
  {"key": "laws", "free": true, "students": true, "pro": true,
   "label": {"en": "Access to laws (bare acts, rules, orders)", "bn": "আইনে প্রবেশাধিকার (মূল আইন, বিধি, আদেশ)"}},
  {"key": "judgments", "free": 3, "students": 100, "pro": "unlimited",
   "label": {"en": "Case judgments a month", "bn": "মাসে মামলার রায়"}},
  {"key": "internationalCases", "free": "limited", "students": true, "pro": true,
   "label": {"en": "International cases", "bn": "আন্তর্জাতিক মামলা"}},
  {"key": "basicSearch", "free": true, "students": true, "pro": true,
   "label": {"en": "Basic search", "bn": "সাধারণ সার্চ"}},
  {"key": "advancedSearch", "free": false, "students": true, "pro": true,
   "label": {"en": "Advanced search & filters", "bn": "উন্নত সার্চ ও ফিল্টার"}},
  {"key": "aiQuestions", "free": 5, "students": 20, "pro": 50,
   "label": {"en": "AI questions per day", "bn": "দৈনিক এআই প্রশ্ন"}},
  {"key": "savedItems", "free": 5, "students": "unlimited", "pro": "unlimited",
   "label": {"en": "Saved items", "bn": "সংরক্ষিত আইটেম"}},
  {"key": "pdfDownload", "free": false, "students": 2, "pro": 5,
   "label": {"en": "PDF downloads per day (laws & judgments)", "bn": "দৈনিক পিডিএফ ডাউনলোড (আইন ও রায়)"}},
  {"key": "relatedCases", "free": false, "students": true, "pro": true,
   "label": {"en": "Related cases & citations", "bn": "সম্পর্কিত মামলা ও উদ্ধৃতি"}},
  {"key": "caseAnalysis", "free": false, "students": false, "pro": true,
   "label": {"en": "Case analysis (AI)", "bn": "মামলা বিশ্লেষণ (এআই)"}},
  {"key": "caseComparison", "free": false, "students": false, "pro": true,
   "label": {"en": "Case comparison", "bn": "মামলা তুলনা"}},
  {"key": "citationExport", "free": false, "students": false, "pro": true,
   "label": {"en": "Export citations (PDF, DOC)", "bn": "উদ্ধৃতি এক্সপোর্ট (PDF, DOC)"}},
  {"key": "prioritySupport", "free": false, "students": false, "pro": true,
   "label": {"en": "Priority support", "bn": "অগ্রাধিকার সাপোর্ট"}}
]'::jsonb)
on conflict (key) do update set value = excluded.value;
