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
- `parse_sc_hcd.py` does the same for the High Court Division (6,575 PDFs, downloaded 29 December 2026) with the helpers of
  `parse_sc_site.py`: `cases/sc-hcd-index.json`, `cases/sc-hcd-report.json`, and the texts in `cases/sc-hcd-texts.json.gz`,
  which git ignores for its size (the database holds them; `--links` needs only the index). It leaves out interim orders,
  orders of a few lines, second uploads and one text filed under several case numbers, and reads judgments in Bangla.
  `scripts/import-sc-site.ts --hcd` adds them as drafts.
  `cases/sc-hcd-fixes.json` holds what was read by hand from a judgment's own heading (parties, date, judges, author, case
  number; `still` lists what no reading could mend). `bangla-glyphs.json` maps the shapes of letters in fonts whose names say
  nothing (`glyph_names.py`), and `tidy` in `bangla_fonts.py` cleans what a conversion leaves behind.
  On 29 December 2026 the flagged judgments were reread and corrected on the live database; the index, reports and texts
  here were brought in line with it afterwards.
- `schedules/` holds the schedules of 12 acts, read from the PDFs on bdlaws.minlaw.gov.bd and added to the live database on
  29 December 2026. The `sql-<slug>.sql` files have ALREADY been run: running one again would add its rows twice. The
  Python files are how they were made (`build.py`, `eng.py` read the PDFs; `m1.py` to `m4.py` hold each act; `ins.py` writes
  the SQL). They expect the PDFs and the page data next to them, which are not kept here.
