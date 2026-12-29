# Catalogue API

Laws, their sections and Orders, judgments and search. Public routes need no sign-in and return only published
rows; team routes under `/admin/catalogue` need a team token and the `laws.*` permissions.

Text fields that the content team edits come as `{ "en": "...", "bn": "..." }` (`Text`); where no Bangla exists the
enacted text stands in for both, as the reader site did. Laws and judgments are addressed by slug
(`cpc-1908`, `19-scob-2024-ad-1`); sections by number (`151`, `561A`), Orders by id (`39`, `27A`).

Blocks are the reader's own: `{ kind: "para" | "clause" | "tail", mark?, text, notes?: number[] }`.

## Site only, and the reading allowance

The full text — `laws/search`, `laws/:slug/text`, `sections/:n`, `orders/:n`, `cases/:slug`, both PDFs and `GET /search`
— is served only to the reader site's server, which sends `X-Site-Key: <SITE_KEY>` (403 otherwise; off while
`SITE_KEY` is unset). Browsers never call these, so the text never shows in their network tab.

`POST /catalogue/access` (site only; `{ kind: "section" | "order" | "judgment" | "text", slug, n? }`, the reader's
bearer token if signed in, `X-Viewer-Device` = the site's device cookie, `X-Viewer-Ip` = the visitor's address) says
whether the viewer may read it and counts it: `{ allowed, reason?: "signin" | "upgrade" | "paid_only" | "daily",
viewer: "visitor" | "free" | "paid", used?, limit? }`. Visitors get 10 sections and 2 judgments a month, free readers
30 and 5 (`ALLOWANCE` in `access.service.ts`), counted per account, per device and (signed out) per address at four
times the allowance, so switching free accounts or signing out on one device doesn't open more; something already
read this month opens again without counting. The whole act (`text`) is for paid plans; paid accounts stop at 400
distinct items a day. Kept in `reading_access`; until that table exists everything stays open. 60 checks a minute per
visitor address.

## Public

| Route | Query / body | Returns |
| --- | --- | --- |
| `GET /catalogue/subjects` | | `{ subjects: [{ key, label: Text }], types: [{ key, label: Text }] }` |
| `GET /catalogue/totals` | | `{ laws: { constitution, act, ordinance, po, amendments }, courts: { supreme, AD, HCD, district, tribunal }, sections, rules, judgments }` |
| `GET /catalogue/laws` | `q`, `field=all\|title\|actNo\|year`, `types=act,ordinance`, `statuses=in-force,repealed`, `yearFrom`, `yearTo`, `subject`, `letter` (A–Z or a Bangla letter), `sort=popular\|newest\|oldest\|az\|za`, `page`, `perPage` (or `all`), `fields=full|summary` (summary leaves out longTitle, preamble, date, updatedAt) (≤200, or `all` for the whole catalogue) | `{ laws: LawRecord[], total, page, perPage }` |
| `GET /catalogue/laws/search` | `q`, `limit` (≤500) | `{ hits: LawHit[] }` — provisions ranked in Postgres; a query naming a provision ("section 151", "o.39 r.1", "১৪৪") goes straight to it; a law named by a common name or with a slip ("302 pc", "ফৌজদারি কার্যবিধি ৪৯৮", "pennal code 302") puts that law's provision first; a subject ("murder", "আগাম জামিন") puts the provisions in `TOPICS` first (`src/modules/catalogue/aliases.ts`); matching laws come first as `kind: "act"` |
| `GET /catalogue/laws/:slug` | | `{ law: LawRecord, parts: [{ id, title: Text, range, banner, sub, sections: [{ n, title: Text }] }], orders: [{ n, roman, title: Text, ruleCount }], translated }` |
| `GET /catalogue/laws/:slug/text` | | `{ text: ActText }` — every part and section with body, footnotes and translation, for the reading view |
| `GET /catalogue/laws/:slug/sections/:n` | | `{ section: SectionView }` — body, explanation, translation `{ title, body[], footnotes[] }`, footnotes, amendments, related, `relatedCases: RelatedEntry[]` (written in by the team), `links: ProvisionLink[]`, prev/next |
| `GET /catalogue/laws/:slug/orders/:n` | | `{ order: { n, roman, title: Text, rules: [{ n, title: Text, body, translation }], links: ProvisionLink[], prev, next } }` |
| `GET /catalogue/laws/:slug/cases` | | `{ cases: RelatedCase[] }` — judgments citing the law, newest first, with `provision` and `refs` |
| `GET /catalogue/cases` | `q`, `field=all\|title\|citation\|judge\|law`, `courts=AD,HCD`, `types=civil,…`, `yearFrom`, `yearTo`, `law` (slug or title words), `keyword`, `sort=relevance\|latest\|oldest\|az\|za`, `page`, `perPage` (or `all`, up to 1,000) | `{ cases: CaseSummary[], total, page, perPage, facets }` — `facets` counts the matches per court, type and year, each leaving its own filter out |
| `GET /catalogue/cases/latest` | `limit` | `{ cases: CaseSummary[] }` — newest with a known date |
| `GET /catalogue/cases/:slug` | | `{ case: CaseDetail }` — text (paragraphs), translation, parties, advocates, citations, `laws` with titles, related, `relatedManual: [{ title, citation, url }]`, `lawsManual: [{ title, url }]`, prev/next |
| `GET /catalogue/sitemap` | | `{ laws: [{ slug, updatedAt, text, orders: string[] }], cases: [{ slug, updatedAt }], sections }` — published laws (whether they have a full text, and their Orders), published judgments, and how many sections there are; for the reader site's sitemap |
| `GET /catalogue/sitemap/sections` | `from`, `to` (inclusive, at most 20,000 apart) | `{ sections: [{ slug, n, updatedAt }] }` — sections of published laws in a stable order |
| `GET /catalogue/home` | | `{ laws: LawRecord[6], cases: CaseSummary[5], sections: [{ href, law, n, label: Text, title: Text, lawTitle: Text, views: { month, week } }] }` |
| `POST /catalogue/reads` | `{ kind: law\|section\|order\|judgment, slug, n? }` (optional reader token) | `202 { ok, counted }` — counts towards "most viewed" and the home page's trends; the same reader (or address) on the same page within 30 minutes isn't counted again |

### Shapes

```ts
LawRecord = { slug, bdlawsId, title: Text, shortName?: Text, description: Text, actNo: Text, year, type: "constitution"|"act"|"ordinance"|"po",
  status: "in-force"|"repealed", subject, sections: number, unit: "sections"|"articles", orders?: number, language?: "bn",
  curated, views, published, longTitle, preamble, date, updatedAt }
// shortName: the name people search by ("Speedy Trial Act, 2002"), only when one is set; the reader site leads its search titles with it
LawHit = { id, kind: "act"|"section"|"rule", slug, lawTitle: Text, heading: Text, title: Text, n, orderN, roman,
  snippet: Text, numbers: string[], year, status, lawType, subject, href, views }
CaseSummary = { slug, title, titleTr, citation, caseNo, court: "AD"|"HCD", date, dateKnown, year, judges, author, type,
  keywords, excerpt, language, published, paragraphs, updatedAt,
  laws: [{ law, lawTitle: Text, readable, kind: "law"|"section"|"article"|"order"|"rule", n, rule }] }
RelatedCase = { slug, title, citation, court, date, dateKnown, provision: { kind, n, rule }, refs: [...], summary, keywords }
RelatedEntry = { slug: string | null, title, citation, url: string | null, court: "AD"|"HCD"|null, date: string | null }
  // a judgment picked from the catalogue (slug set while it is published) or a case typed in by name and number
```

`href` values are language-neutral site paths (`/dashboard/laws/cpc-1908/section-151`, `/bd/cases/<slug>`); the
reader site prefixes `/bn` itself.

## Team (`/admin/catalogue`, team token)

| Route | Permission | Body | Returns |
| --- | --- | --- | --- |
| `GET /stats` | laws.view | | `{ laws, bangla, drafts, sections, translated, cases, casesDraft }` — the whole catalogue |
| `GET /laws` | laws.view | `q`, `status=all\|published\|draft`, `type`, `subject`, `language`, `translation=none\|partial\|full`, `sort=updated\|az\|newest\|popular`, `page`, `perPage` | `{ laws: (LawRecord & { translated })[], total, … }`; `translation` filters on the share of sections translated (kept on `laws.translation_state` by a trigger) |
| `GET /laws/:slug` | laws.view | | the public detail plus `text: ActText`, `history` and `relatedCases: { [n]: RelatedEntry[] }` |
| `GET /laws/:slug/history` | laws.view | | `{ history: [{ at, kind, n, law, by }] }` |
| `POST /laws` | laws.add | `{ slug?, title, titleBn?, shortName?, shortNameBn?, actNo, actNoBn?, year, type, status, subject, description, descriptionBn?, language, unit, longTitle, preamble, date, bdlawsId?, parts: [{ id, title, titleTr?, range, banner?, sub?, sections: [{ n, title, body, notes, relatedCases? }] }], translations: { [n]: { title, b, f? } }, published }` | `201` the detail; drafts unless `published` |
| `PATCH /laws/:slug` | laws.edit | any of the metadata fields | `{ law }` |
| `POST /laws/:slug/publish` | laws.publish | `{ published }` | `{ law }` |
| `POST /laws/:slug/sections` | laws.edit | `{ n, title, body, translation?: { title, b: string[] } }` | `201 { section }` — a section the law was missing, placed by number in the part of the section before it; `409` when the number is taken |
| `PUT /laws/:slug/sections/:n` | laws.edit | `{ title, body, notes? }` | `{ section }` |
| `PUT /laws/:slug/sections/:n/translation` | laws.translate | `{ title, b: string[], f?: string[] }` | `{ translation }` |
| `DELETE /laws/:slug/sections/:n/translation` | laws.translate | | `204` |
| `PUT /laws/:slug/sections/:n/related` | laws.edit | `{ cases: [{ case?: slug, title, citation, url? }] }` | `{ relatedCases }` — replaces the section's written-in cases (`case` picks a judgment; without it the entry is just its title and number) |
| `GET /cases` | laws.view | `q`, `status`, `court`, `type`, `sort=updated\|latest\|oldest\|az`, `page`, `perPage` | `{ cases: CaseSummary[], total, … }` (drafts included) |
| `GET /cases/:slug` | laws.view | | `{ case: CaseDetail, history }` |
| `POST /cases` | laws.cases | `{ slug?, title, titleTr?, citation, caseNo, origin?, court, date?, dateKnown, hearing?, judges, author?, type, keywords, parties?, petition, advocates, excerpt, citationsReferred, related, relatedManual?, lawsManual?, source?, language, paragraphs, paragraphsTr?, laws: [{ law, kind, n, rule? }], published }` | `201 { case }` |
| `PATCH /cases/:slug` | laws.cases | any of those fields, `paragraphs`, `paragraphsTr` | `{ case }` |
| `POST /cases/:slug/publish` | laws.publish | `{ published }` | `{ case }` |
| `PUT /cases/:slug/links` | laws.link | `{ links: [{ law, kind, n, rule? }] }` | `{ case }` — replaces the citations; each one added or removed is a history entry |

Every write adds a row to `catalogue_revisions` (the History tab) and an audit entry (`law.create`, `law.edit`,
`law.section`, `law.translate`, `law.untranslate`, `law.publish`, `law.unpublish`, `case.create`, `case.edit`,
`case.link`, `case.unlink`).

## Data

`npx tsx --env-file=.env scripts/import-catalogue.ts [--only=laws,cpc,judgments]` loads the reader site's data
(`READER_DIR`, default `../lawsboi`): 1,298 laws with 36,588 sections, the CPC's 52 Orders and 618 Rules with
their Bangla translations, and 352 SCOB judgments with 734 citations. It upserts laws and judgments by slug and
replaces their parts, sections, Orders, Rules and citations, so it can be run again.

`npx tsx --env-file=.env scripts/import-sc-site.ts [--links] [--write]` adds the 317 Appellate Division judgments taken
from the Supreme Court's own site, always as drafts; without `--write` it only says what it would do. It never touches a
judgment that is already there. `--links` adds the provisions they cite, once the judgments are in. Every count of
citations reads published judgments only, so a draft's links don't show.
With `--hcd` it adds the High Court Division's 5,661 instead (their texts must be in
`data/catalogue/cases/sc-hcd-texts.json.gz`, built by `scripts/sources/parse_sc_hcd.py`; not in git).

`judgments.review_notes` holds what the team must check first (a sensitive case, broken Bangla, unsure dates or parties, no date or bench found…). The admin
list filters on it (`review=needed|clear`), `POST /admin/catalogue/cases/:slug/checked` empties it, and
`POST /admin/catalogue/cases/publish` (`{ published, slugs }`, or `{ published: true, filter }` for every draft the list's
filters match; `dryRun` only counts) leaves flagged judgments as drafts and answers how many in `skipped`.

Search runs in Postgres: `law_sections`, `law_rules`, `laws` and `judgments` carry a `search` tsvector
(`simple` configuration, Bangla digits folded to ASCII) with GIN indexes, queried through the `search_provisions`,
`search_laws` and `search_judgments` functions. The judgment lists page through `browse_judgments`,
which also counts the filters; the reader site never loads the whole list.

## PDFs

| Route | What |
| --- | --- |
| `GET /catalogue/laws/:slug/pdf?lang=en\|bn&sections=9,10` | The law as an A4 PDF (`src/lib/pdf/law.ts`): the title block, then every part and section. `sections` limits it to those sections (one section's page, or the bare-act book's open page). In Bangla the unofficial translation comes first with the enacted English under it. 20 a minute per address. |
| `GET /catalogue/cases/:slug/pdf?lang=en\|bn` | A judgment as a PDF: its particulars, then the numbered paragraphs (the translation in Bangla where one exists). |

Every PDF is drawn by `src/lib/pdf/document.ts` with Noto Serif and Noto Serif Bengali (`assets/fonts`, OFL; `vercel.json`
includes them in the function). Text that mixes scripts is split into runs so each gets a font with its glyphs, and
fontkit shapes the Bangla conjuncts. The reader site downloads and prints these same files.

### Provision links

`ProvisionLink` = `{ relation: "related" | "cites" | "cited-by", kind: "section" | "order" | "rule", law, lawTitle: Text, unit,
n, orderN, roman, title: Text, href }` — the sections, Orders and Rules that go with a section (or an Order and its Rules),
at most 40: `related` first (read together though neither names the other: CPC s.94 ↔ Order XXXIX), then what its text
names (`cites`), then what names it (`cited-by`); this law's before other laws'. They live in `provision_links`:
`scripts/build-provision-links.ts` reads every section and Rule for references ("section 94", "rule 1 of Order XXI",
"section 302 of the Penal Code", "ধারা ২৬ক", "… আইন, ২০০০ এর ধারা ৫"), keeps those that exist, and rewrites the table
with them and the curated pairs at its top. Run it again after importing texts.

### Global search (`GET /search`)

`{ q, laws, provisions, international, cases, articles: SearchHit[], order: SearchGroup[], correctedTo?, loose? }`.
`order` is the groups the likeliest first (Enter opens the first row): a treaty's short name ("udhr") → `international`;
a number or a subject → `provisions`; a name → `laws`. When nothing matches, the spelling is fixed against the laws'
titles, names and subjects and the search runs again (`correctedTo`); failing that, the provisions holding most of the
words come back with `loose: true`.

### A problem in the reader's own words (`GET /search/meaning?q=`)

`{ q, understood: Text | null, provisions: SearchHit[], cases: SearchHit[], terms: { label, q, total }[] }`. "vara dey na ki
korbo", "জমি দখল করে নিয়েছে", "my boss fired me": what it is called in law, the provisions on it, judgments, and searches of the
judgments with their counts. `understood` is null when the query names a law, a provision or a case, isn't about law, or
couldn't be read. Common problems come from the list in `src/modules/search/problems.ts` (free, at once); the rest go to
the quick model (`search.understand` in `ai_usage`), at most 1,500 calls a day and 15 per visitor in ten minutes, and
answers are kept in memory for a day. Site only, like `GET /search`.

## Drafts (`/drafts`)

Documents to fill in: notices, agreements, GDs, applications (`src/modules/drafts/templates.ts`; the wording is fixed and
ours, a model never writes any of it). Site only, no sign-in, nothing typed is stored.

| Route | Answers |
| --- | --- |
| `GET /drafts` | `{ drafts: { id, category, title, summary }[] }` |
| `GET /drafts/:id` | `{ draft }`: field groups, the body (`{{id}}` = a value; a paragraph opening `{{?id}}` goes when that field is empty), notes, and the provisions it rests on as links |
| `POST /drafts/:id/file` | `{ format: "docx" \| "pdf", values }` → the file; what is missing is left as `[label]`. 40 an hour per visitor |
| `POST /drafts/:id/fill` | `{ story }` → `{ values }`: the fields a story told in plain words answers, by the quick model; only what it says. Shares the visitors' model allowance with `/search/meaning` (`src/lib/ai/allowance.ts`) |
