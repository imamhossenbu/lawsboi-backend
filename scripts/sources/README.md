# Catalogue sources

How `data/catalogue` was made. These Python scripts came from the reader site, which no longer keeps the data.

- `fetch_bdlaws.py` downloads acts from bdlaws.minlaw.gov.bd; `parse_bdlaws.py` turns them into `laws/bdlaws/*.json`.
- `parse_cpc_sections.py`, `parse_cpc_first_schedule.py` build the CPC's sections, Orders and Rules; `sync_bn.py` merges
  the unofficial Bangla translations in `laws/bn`.
- `parse_scob.py` builds `cases/` from the Supreme Court Online Bulletin.
- `dump_*.py`, `export_json.py` are inspection helpers.

After changing the data, load it with `npx tsx --env-file=.env scripts/import-catalogue.ts` (idempotent).
Paths inside the scripts still point at the reader site's old `src/lib/...` folders; adjust them before rerunning.
- `parse_sc_site.py` builds `cases/sc-site-index.json` from judgments downloaded from the Supreme Court's own site
  (supremecourt.gov.bd), which have no SCOB citation. It needs PyMuPDF, turns the old Bangla fonts (Bijoy, AdarshaLipi)
  into Unicode, and leaves out what SCOB already gave us. `cases/sc-site-fixes.json` holds parties and dates read by hand;
  `cases/sc-site-report.json` lists what was left out and what to check before publishing. `scripts/import-sc-site.ts`
  adds them to the database as drafts.
