# Schedules of 256 acts (December 2026)

The schedules that bdlaws publishes only as PDF, read from those PDFs and stored as `law_parts` (`part_id='schedules'`)
plus `law_sections` rows. The first 12 acts were done by the scripts one folder up; the rest are here.

- `sql/batchN.commit.sql.gz`: exactly what was run on the live database, in order. **Already applied: do not run again.**
- `sql/fix*.sql.gz`: corrections made to live rows (fix8 is already inside batch8 here).
- `rt.py` (ruled tables), `rd.py` (glyph shapes to letters), `gr.py`, `hand.py`: the readers. `bNrun.py` with `bNtail.py`
  build a batch, `dump.py` prints it, `c5.py` lists words of the PDF missing from it, `put.py` writes the SQL.
- The scripts were run from a scratch folder with the PDFs next to it (paths at the top of each file); they are kept as a
  record of how the text was made, not as a tool that runs from here.

Not added: `agricultural-debtors-act-1935`, `bangladesh-industrial-development-corporation-dissolution-order-1972` and
`kazis-act-1880` (bdlaws links another law's PDF), and the non-cadre gazetted officers rules of 2000 (no schedule text).
