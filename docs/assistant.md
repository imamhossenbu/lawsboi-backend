# Assistant API

Lexi answers from the library with retrieval-augmented generation (`src/modules/assistant/rag.ts`): the model first
writes a search plan for the question (two to four queries in the law's own English terms, and the provisions it
thinks apply); those run as semantic searches over the embedded chunks (`public.ai_chunks`: every provision,
judgment, international instrument and case, cut into ~1,500-character pieces and embedded with
`gemini-embedding-001` at 256 dimensions; `src/modules/assistant/indexer.ts` builds it from the cron tick —
`EMBED_DAILY_LIMIT` chunks (800) per quota day, in priority order: the core acts, CPC rules, the Supreme Court judgments,
every other act, international instruments, international cases. Each tick (every minute) embeds one batch of at
most 80 texts and about 15,000 tokens (the free tier refuses more than 30,000 a minute; a refusal for the minute is
tried again next tick, only the day's quota ends the day) inside the tick itself — the function is stopped once it answers, so nothing runs in the background — under a
lock, and saves a cursor (phase and law) the next tick goes on from; `scripts/embed-library.ts` runs the whole walk by
hand; progress is in `site_settings.embedding_daily`: `embedded` and `ticks` today, `lastTickAt`, `cursor`, `finishedAt`) and as the catalogue's keyword searches
(`search_provisions`, `search_judgments`, the international names). The candidates are read back from their sources,
a quick model pass keeps the ten that help (a section the reader or the plan named is always kept), and the answer
is written from their texts — the whole provision, a judgment's or treaty's found passages — citing them as [1],
[2]… (see [ai.md](ai.md)). The text is markdown: headings, tables, lists, blockquotes; a leading case the model knows
but the library doesn't hold is written as `{{case: Name v. Name, citation}}` so the reader site can mark it "verify".
The answer is in the language the reader wrote in (Bangla script or Banglish → Bangla; Latin letters → English),
or the one they asked for ("in English", "বাংলায়"). Every plan gets the same depth; the plan only sets the register.

If the model is missing, slow or refuses, the reader still gets the sources, with `text: null` and a `reason`;
the question still counts. Questions readers ask are logged with the whole answer and counted against their plan's
daily allowance; days run on Bangladesh time.

## Readers

| Route | Auth | Body / query | Returns |
| --- | --- | --- | --- |
| `POST /assistant/preview` | reader (20 an hour per address) | `{ question, scope?: all\|laws\|cases, lang? }` | `{ answer: Answer }` — a short answer, not logged; closed to visitors (Lexi is for signed-in readers) |
| `POST /assistant/ask` | reader | same, plus `conversationId?` (a follow-up in that chat), `async?: true` | `201 { id, conversationId, at, answer: Answer, usage }`; with `async: true` the question is stored and answered in the background and the reply is `202 { id, conversationId, at, status: "searching", usage }` (the reader site uses this: a serverless front end can't wait the half minute an answer takes); `403 { details: { allowance: "exhausted" } }` when today's questions are used up; `404` for someone else's chat. A follow-up is planned and searched in the light of the chat's last turns |
| `GET /assistant/ask/:id` | reader | | `{ id, conversationId, at, status: "searching"\|"writing"\|"done"\|"failed", answer?: Answer, sources?: { laws, cases, intl } }` — `answer` once done or failed (failed: `text: null` and a `reason`); `sources` the ones found so far while writing; a row stuck past three minutes is reported failed |
| `GET /assistant/ask/:id/file` | reader | `format=docx\|pdf` | the answer as a Word file or PDF (`files.ts`): the document made for it when the reader asked for a file, else its text; Lawsboi's fonts (Bangla shaped), logo and footer |
| `GET /assistant/usage` | reader | | `{ usage: { used, limit: number \| null, resetsAt } }` |
| `GET /assistant/history` | reader | `page`, `perPage`, `conversationId?`, `saved=true\|false` | `{ questions: [{ id, conversationId, question, lang, scope, answer, saved, at }], total, … }` |
| `GET /assistant/conversations` | reader | `page`, `perPage` | `{ conversations: [{ id, title /* the first question */, lang, count, saved, startedAt, lastAt }], total, … }`, latest activity first |
| `POST /assistant/history/:id/save` | reader | `{ saved?: boolean }` (default true); `id` is a chat (or a question) | `{ conversationId, saved }` |
| `DELETE /assistant/history/:id` | reader | | `204` — erases the chat's questions and answers. The rows stay, emptied, because the day's allowance counts every question asked |
| `DELETE /assistant/history` | reader | | `204` — the same for every chat (the Danger zone's "clear history") |

```ts
Answer = { query, scope, laws: SourceHit[], cases: SourceHit[], intl: SourceHit[],
  text: string | null /* markdown (### headings, **bold**, lists, GFM tables, > quotes), [n] markers in Latin digits, {{case: …}} for a case from general knowledge */,
  basis: "library" | "general" | "mixed" | null,
  citations: { index /* the n in [n] */, kind, id, title: Text, label: Text, href }[] /* only the sources the text cites */,
  lang: "en" | "bn", model: string | null,
  reason?: "no_sources" | "not_configured" | "unavailable" | "invalid" | "blocked" }
// [n] numbers the sources in order: laws first, then cases (citations[].index points into that list)
SourceHit = { kind: "law"|"case", id, title: Text, label: Text /* "Section 151" / "Order XXXIX, Rule 1" / "19 SCOB [2024] AD 1" */,
  context: Text /* the law's title / the court */, snippet: Text, href /* /bd/laws/cpc-1908/section-151, /bd/cases/<slug> */ }
```

Limits are daily and come from the plan (`entitlementsOf(...).dailyQuestions`; `null` is unlimited); the day rolls over at
midnight in Dhaka.

## Team (`/admin/assistant`, permission `assistant.view`; writes need `assistant.manage`)

| Route | Query / body | Returns |
| --- | --- | --- |
| `GET /questions` | `q`, `plan`, `lang`, `coverage=both\|laws\|cases\|none`, `flagged=true\|false`, `month=YYYY-MM`, `user=USR-…`, `scope=all\|laws\|cases`, `page`, `perPage` | `{ questions: [{ id, question, lang, scope, coverage, laws, cases, text, citations, model, reason, flagged, at, user: { id, name: Text, email, plan } }], total, … }` |
| `GET /questions/:id` | | `{ question }` — one question with its whole answer |
| `GET /stats` | | `{ months: [{ month, total, byPlan }] (12), weeks: [{ start, byPlan }] (8, Monday start), thisMonth: { month, questions, readers, paidReaders, coverage: { both, laws, cases, none }, withCases, withLaws, bangla, banglaNoCases }, lastMonthToDate, topQuestions: [{ question, lang, count, latestId }], atLimit: [{ user, used (today), last }] }` |
| `GET /cost` | | `{ rate /* taka per dollar, USD_BDT_RATE */, total, thisMonth, lastMonth, months: [{ month, …Cost }] (12), perQuestion /* taka */, byPurpose, byModel: [{ key, …Cost }], byReader: [{ user, …Cost }] (10) }`, where `Cost = { taka, usd, calls, tokens, unpriced }` at Google's paid price (`lib/ai/cost.ts`); a free-tier key is billed nothing. Questions carry their own `cost` (null when unknown) |
| `GET /embedding` | | `{ phases: [{ phase: "core-sections"\|"rules"\|"judgments"\|"other-sections"\|"intl-instruments"\|"intl-cases", total /* sources with text */, done /* with at least one chunk */, chunks }], daily: { day, startedAt, finishedAt?, embedded?, kept?, removed?, stoppedIn?, reason?: "limit"\|"quota", done? } \| null, dailyLimit }` — the semantic index's progress, in the order the daily run takes it |
| `POST /questions/:id/flag` | `{ flagged }` | `{ question }` + audit `assistant.flag` / `assistant.unflag` |

## Asking about a page, and images

`POST /assistant/ask` and `/assistant/preview` take an optional `context`: `{ kind: "law", slug, n? }` or
`{ kind: "case", slug }` — the page the reader pressed "Ask AI" on. That provision (a law without `n` stands for its
first section) or judgment becomes source [1] and the model is told the reader is reading it (`pinnedSource`,
`withPinned` in `service.ts`).

`/assistant/ask` (readers only) also takes `images`: up to 3 `{ mimeType: image/jpeg|png|webp, data: base64 }`, each
under ~1 MB (the reader site shrinks them to 1600px JPEG; this route alone accepts a 5 MB body). The model first reads
them (`readImages`: a short gist and English search terms); what those terms find takes turns with the question's own
sources, and the images go to the model with the sources when it writes. Images aren't stored: the logged answer keeps
`attachments: { images, gist }`.

## Word and PDF files

A reader who asks for a file gets one (`src/modules/assistant/files.ts`). `fileRequest` hears "word file a dao",
"PDF দিন", "docx e dao"…: when that is all the message says and the chat has an answer, Lexi doesn't search or
answer again: the model turns the last answer into the document the reader wants (a draft alone, cleaned up, or the
answer as a tidy note), stored as `answer.document` with `kind: "file"` and `file: { format }`, and the chat shows
a one-line "your file is ready". That turn isn't counted against the day's questions. A question that asks for a
file as well ("a plaint for … as a Word file") is answered as the document itself (`documentNote`), with
`file: { format }`. Every answer can be downloaded either way from `GET /assistant/ask/:id/file`; the model writes
markdown and the API sets it in Word (`docx`) or PDF (pdfkit, `lib/pdf/document.ts`).
