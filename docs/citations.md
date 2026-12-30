# Citations

Judgments, laws, sections and Orders cited in three forms (`src/modules/citations/format.ts`): `court` (petitions and
plaints), `academic` (OSCOLA, always English) and `full` (every detail and the page's link). Served to the reader site only.

| Method | Path | Auth | Body | Returns |
| --- | --- | --- | --- | --- |
| POST | `/citations` | none | `{ paths: string[] (1–200 pages, /bd/… or /dashboard/…), lang }` | `{ items: [{ path, kind, styles: { court, academic, full } }], missing }` |
| POST | `/citations/file` | reader | the same with `style`, `format: "docx"|"pdf"` | The file; 403 when the `citationExport` switch doesn't give the reader's plan this |

# Comparing judgments

`GET /catalogue/compare?slugs=a,b,c` (reader, site only; up to three): the judgments' records side by side, with the
sections, precedents and judges they share marked, and each one's closing order quoted (`final-order.ts`; null when it
can't be told apart). 403 when the `caseComparison` switch doesn't give the reader's plan this. No model is used.
