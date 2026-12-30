# Citations

Judgments, laws, sections and Orders cited in three forms (`src/modules/citations/format.ts`): `court` (petitions and
plaints), `academic` (OSCOLA, always English) and `full` (every detail and the page's link). Served to the reader site only.

| Method | Path | Auth | Body | Returns |
| --- | --- | --- | --- | --- |
| POST | `/citations` | none | `{ paths: string[] (1–200 pages, /bd/… or /dashboard/…), lang }` | `{ items: [{ path, kind, styles: { court, academic, full } }], missing }` |
| POST | `/citations/file` | reader | the same with `style`, `format: "docx"|"pdf"` | The file; 403 when the `citationExport` switch doesn't give the reader's plan this |
