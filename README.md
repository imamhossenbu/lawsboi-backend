<div align="center">

<img src="docs/images/cover.webp" width="100%" alt="Lawsboi reader site on desktop and mobile">

# Lawsboi API

**The laws and judgments of Bangladesh: searchable, bilingual and explained with citations**

<img src="https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white" alt="Express">
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js">
<img src="https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
<img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
<img src="https://img.shields.io/badge/Google%20Gemini-8E75B2?style=flat-square&logo=googlegemini&logoColor=white" alt="Google Gemini">

<a href="https://lawsboi.com"><b>lawsboi.com</b></a> &nbsp;·&nbsp; <a href="#every-route"><b>Routes</b></a> &nbsp;·&nbsp; <a href="#setting-up"><b>Setup</b></a>

</div>

---

Lawsboi is a legal research platform for Bangladesh. This is the server behind its reader site and admin panel, built with Express 5 and TypeScript on Node 22+.

## Highlights

- **A real library.** 1,298 laws (36,588 sections, Orders and Rules) and 352 Supreme Court judgments, with Postgres full-text search.
- **An assistant that cites its sources.** Answers in Bangla or English come only from the matching sections and judgments.
- **Its own sign-in system.** bcrypt passwords, short-lived JWTs, and rotating refresh tokens stored only as hashes.
- **Payments that can verify themselves.** bKash and Nagad transactions are matched against the merchant's SMS.

## Screenshots

<table>
<tr>
<td width="33%"><img src="docs/images/laws.webp" alt="Laws of Bangladesh"><br><sub>Laws of Bangladesh</sub></td>
<td width="33%"><img src="docs/images/judgments.webp" alt="Supreme Court judgments"><br><sub>Supreme Court judgments</sub></td>
<td width="33%"><img src="docs/images/act.webp" alt="Reading an Act"><br><sub>Reading an Act</sub></td>
</tr>
</table>

## Under the hood

Supabase is only the database (Postgres). Everything else is the API's own or a third party:

| What | Where |
| --- | --- |
| Database | Supabase Postgres, through `@supabase/supabase-js` with the secret key |
| Sign-ins | The API itself: bcrypt passwords in `accounts`, JWT access tokens, rotating refresh tokens in `sessions` |
| Ticket attachments | Backblaze B2 through its S3 API (private bucket, 10-minute signed links) |
| Email | Gmail SMTP through nodemailer |
| AI | Google Gemini |
| Hosting | Vercel (free, no card: `vercel.json`, `api/index.js`); Render also works (`render.yaml`) |
| Scheduled work | cron-job.org calling `/cron/tick` |

What it does:

- **Readers' accounts** — sign-up with an emailed 6-digit code, sign-in, refresh, password reset, profile and settings.
- **Support tickets** — readers open tickets with attachments and follow the conversation; the team replies (emailed
  to the reader), writes internal notes, assigns and moves tickets through open → in progress → waiting → resolved →
  closed. New tickets are copied to the support inbox.
- **The team** — admin sign-in, invitations with a temporary password, roles and per-action permissions, and an
  audit log of every team action.
- **The library** — 1,298 laws (36,588 sections, Orders and Rules) and 352 SCOB judgments with their citations,
  searched with Postgres full-text search; the team edits, translates and publishes them.
- **The assistant** — answers written by the model from the matching sections and judgments only, with citations,
  in Bangla or English, within each plan's monthly allowance.
- **Billing** — plans, bKash/Nagad checkout by transaction id, the team's verification, subscriptions and refunds.
- **Content** — help articles, FAQs, site pages, announcements (bell, banner, email) and feature flags.
- **The panel's figures** — dashboard, audit log, health, readers' saved items and research history.

## Setting up

1. `cp .env.example .env` and fill it in (Supabase URL and secret key, `JWT_SECRET`, `S3_*`, the mailbox, the first admin).
2. `npm run db:migrate` — applies the files in `supabase/migrations/` that `schema_migrations` hasn't recorded, then
   `supabase/seed.sql` (needs `psql` and `DATABASE_URL`). `npm run db:types` regenerates `src/types/database.ts`.
3. `npm run seed:admin` — makes the first administrator from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
4. Import the data: `npx tsx --env-file=.env scripts/import-catalogue.ts` (laws and judgments from `../lawsboi`) and
   `npx tsx --env-file=.env scripts/import-content.ts` (help centre, pages, flags). Both are safe to run again.
5. `npm run dev` — the API listens on `PORT` (4000) and checks the mailbox sign-in at start-up. Without
   `CRON_SECRET` it runs the scheduled tick itself every minute.

`npm test` runs the unit tests and the route tests (against the database in `.env`, with their own fixtures),
`npm run typecheck` the compiler, `npm run build` then `npm start` for production. The model stays off under test;
`AI_LIVE=1` runs the AI tests for real (see [docs/ai.md](docs/ai.md)).

## Every route

The tables below this one cover accounts, support and the team. Each other area has its own page with every
route, its permission, body and response shape.

| Area | Base path | Who | Docs |
| --- | --- | --- | --- |
| Readers' accounts | `/auth`, `/me` | public, reader | below |
| Support | `/support`, `/admin/tickets` | reader, team (support.*) | below |
| Team, sign-in, profile | `/admin/auth`, `/admin/team` | team (settings.*) | below |
| Readers, for the team | `/admin/users` | team (users.*) | [users.md](docs/users.md) |
| Laws, judgments, search | `/catalogue`, `/admin/catalogue` | public, team (laws.*) | [catalogue.md](docs/catalogue.md) |
| Assistant | `/assistant`, `/admin/assistant` | reader, team (assistant.*) | [assistant.md](docs/assistant.md) |
| AI help for the panel | `/admin/ai` | team (content.*, laws.*, announcements.*) | [ai.md](docs/ai.md) |
| Plans, checkout, subscriptions, payments | `/billing`, `/admin/billing` | reader, team (plans.*, payments.*) | [billing.md](docs/billing.md) |
| Saved items, collections, history | `/library` | reader | [library.md](docs/library.md) |
| Help centre, FAQs, pages, bell, banner, flags | `/content`, `/admin/content` | public, reader, team (content.*) | [content.md](docs/content.md) |
| Announcements | `/admin/announcements` | team (announcements.*) | [announcements.md](docs/announcements.md) |
| Feature flags | `/admin/flags` | team (flags.*) | [flags.md](docs/flags.md) |
| Dashboard figures | `/admin/dashboard` | team (dashboard.*) | [dashboard.md](docs/dashboard.md) |
| Audit log | `/admin/audit` | team (audit.*) | [audit.md](docs/audit.md) |
| Wallets, contact details | `/admin/settings` | team (settings.*) | [settings.md](docs/settings.md) |
| System health | `/admin/health` | team (health.*) | [health.md](docs/health.md) |
| Contact page messages | `POST /contact/messages` (public, 6 an hour), `/admin/messages` | public, team (messages.*) | `{ name, email, phone, topic, subject?, message, lang }` → `{ id: "MSG-000001" }`, copied to the support inbox and the team's Telegram. The team: `GET /admin/messages?status=open\|new\|read\|replied\|archived\|all&q=&page=` (with `counts`), `GET /:id` (marks read), `PATCH /:id { status }`, `POST /:id/reply { text }` (emailed, the original quoted) |
| Legal news | `/news`, `/admin/news` | public, team (news.*) | `GET /news?category=&page=` (published, pinned first), `GET /news/:slug` (with `more`), `POST /news/:slug/read`. The team: list with `stats.lastPublishedAt`, create, `PATCH`, `POST /:id/publish { published }` (the first publish puts it in the bell of readers taking legal updates in the app), `DELETE` |
| A reader's notifications | `GET /me/notifications`, `POST /me/notifications/read-all`, `POST /me/notifications/:id/read` | reader | Ticket replies, payment outcomes and news (`reader_notifications`), beside the announcements |
| Global search (the reader site's top bar) | `GET /search?q=&limit=` | public | `{ q, laws, provisions, cases, articles }`, each `{ id, href, title: {en,bn}, meta: {en,bn} }[]` (best `limit`, default 5) |
| International law | `GET /international`, `/admin/international/:kind` | public, team (laws.*) | `GET /international` → `{ instruments, cases, checkedAt }` (every published entry; the site filters in the browser). The team: `GET /admin/international/instruments\|cases?q=&group=&status=verified\|pattern\|portal\|broken&visibility=&page=` (with `stats`), `POST` (laws.add), `PATCH /:id`, `DELETE /:id` (laws.edit). Data: `data/international/*.csv` → `scripts/import-international.ts`; `scripts/check-intl-links.ts [--retry]` opens every link first |
| Liveness | `GET /health` | public | `{ ok, time }` |
| Scheduled work | `GET`/`POST /cron/tick` | `Authorization: Bearer <CRON_SECRET>` | see Hosting below |

## How requests work

- Everything is JSON except file uploads (`multipart/form-data`, field `files`, up to 3 × 2 MB PNG/JPEG/PDF).
- Signed-in calls send `Authorization: Bearer <accessToken>`; `/auth/login` and `/admin/auth/login` return
  `{ tokens: { accessToken, refreshToken, expiresAt } }`, and `/auth/refresh` trades the refresh token for new ones.
- Errors are `{ error: { code, message, details? } }` with the matching status; `details` names the fields a form
  should highlight (`{ email: "taken" }`, `{ email: "unverified" }`, `{ password: "wrong" }`, `{ code: "expired" }`).
- Ids people see are the ids in URLs: readers `USR-10047`, tickets `TKT-000001`, team members `AGT-01`.

### Readers

| Route | What |
| --- | --- |
| `POST /auth/signup` `{ name, email, phone, password, lang }` | `phone` is required and checked for shape only (`lib/phone.ts`), not verified. Creates the account and emails a code. |
| `POST /auth/verify` `{ email, code, purpose: "signup" }` | Confirms the email; sign in next. |
| `POST /auth/resend` `{ email, purpose, lang }` | Another code (one a minute). |
| `POST /auth/login` `{ email, password }` | Tokens and the profile. |
| `POST /auth/google` `{ code, redirectUri, lang }` | "Continue with Google": the code Google returned to the reader site. Signs the reader in, or makes the account (201, `created: true`). Team emails get 403. Needs `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, else 503. |
| `POST /auth/refresh` `{ refreshToken }` | New tokens. |
| `POST /auth/logout` | Ends the session everywhere. |
| `POST /auth/forgot` `{ email, lang }` → `POST /auth/reset` `{ email, code, password }` | Password reset. |
| `GET /me`, `PATCH /me`, `POST /me/password`, `DELETE /me` `{ password }` | The profile, its settings, the password; deleting the account. |
| `GET /support/tickets?status=open\|closed&page=`, `GET /support/tickets/count`, `POST /support/tickets` (multipart) | The reader's tickets, their counts; a new one. |
| `GET /support/tickets/:id`, `POST …/:id/messages` (`message`, `replyTo?`, files), `POST …/:id/close`, `POST …/:id/reopen` | One ticket, as a chat: each message carries `replyTo`, `editedAt`, `deleted`; `seenByTeamAt` marks what the team has seen. Reading it marks the team's replies seen. |
| `PATCH /support/tickets/:id/messages/:messageId` `{ message }`, `DELETE …` | Edit one's own message (15 minutes) or unsend it (two days: text and files removed, a placeholder stays). |
| `GET /support/files/:fileId` | Redirects to a 10-minute link to an attachment. |

### The team

| Route | Permission | What |
| --- | --- | --- |
| `POST /admin/auth/login`, `/refresh`, `/logout`, `GET /admin/auth/me`, `POST /admin/auth/password` | | Team sign-in. `mustChangePassword` is set after an invitation. |
| `GET /admin/team` | settings.view | Members and the role presets. |
| `POST /admin/team` `{ name, email, role, permissions?, lang }` | settings.team | Invites by email; returns the temporary password once. |
| `POST /admin/team/:id/reinvite`, `PATCH /admin/team/:id` | settings.team | New invitation; name, role, permissions, active. |
| `PATCH /admin/team/me/profile` | | Own name, phone, photo and reply sign-off. |
| `GET /admin/users?q=&plan=&active=&page=`, `GET /admin/users/:id`, `PATCH /admin/users/:id` | users.view / users.deactivate | Readers. |
| `GET /admin/tickets?q=&status=open,progress&priority=&category=&assignee=me\|none\|AGT-02&page=` | support.view | The list. |
| `GET /admin/tickets/stats` | support.view | Open, waiting, needs-attention and resolved counts. |
| `POST /admin/tickets` (multipart) | support.create | A ticket on a reader's behalf. |
| `GET /admin/tickets/:id` | support.view | Conversation, notes, files and history. |
| `PATCH /admin/tickets/:id` `{ status?, priority?, category?, assignee? }` | support.status / support.assign | `assignee` is `"me"`, a team id or `null`. |
| `POST /admin/tickets/bulk` `{ ids, change }` | as above | The same change on several tickets. |
| `POST /admin/tickets/:id/messages` (multipart) `{ kind: "reply"\|"note", text, replyTo?, then?, withSignOff? }` | support.reply / support.note | A chat message; a reply is emailed only when the reader hasn't had the chat open in the last 90 s, and always lands in their bell. |
| `PATCH /admin/tickets/:id/messages/:messageId` `{ text }`, `DELETE …` | support.view | Edit (15 min) or unsend (2 days) one's own reply or note; audited. |
| `GET /admin/tickets/files/:fileId` | support.view | Redirects to a link to an attachment. |

Admins hold every permission; other roles start from `presets` in `src/modules/admin/team/permissions.ts`, which
mirrors the admin panel's `lib/admin/permissions.ts` — change both together.

## Layout

```
src/
  app.ts, index.ts          the Express app, and listening
  config/env.ts             every setting, checked at start-up
  lib/                      supabase (the database), accounts (sign-ins and sessions), storage (S3/B2), errors,
                            logger, one-time codes, mail (transport + templates), ai/ (Gemini and usage)
  middleware/               auth guards, zod validation, the error handler
  modules/
    auth/, me/              readers' accounts
    support/                tickets: the shared service, uploads and the reader's routes
    catalogue/, assistant/  laws, judgments, search; the assistant (answer.ts writes the answer)
    billing/, library/, content/
    admin/                  auth, team, users, tickets, catalogue, assistant, ai, billing, dashboard, audit,
                            settings, health, content, announcements, flags
    audit/                  logAudit()
    cron/                   /cron/tick: the scheduled work
  types/database.ts         generated from the live schema (npm run db:types); rows.ts names the rows
supabase/migrations/        the schema, in order; seed.sql holds the reference rows
scripts/                    migrate, gen-types, seed-admin, import-catalogue, import-content, move-files-to-storage
docs/                       every area's routes and shapes
tests/                      vitest: unit tests and route tests against the live database
```

## Email

Readers' codes, invitations and ticket replies go through SMTP (`SMTP_*` in `.env`). With Gmail, `SMTP_PASS` is an
app password from Google Account → Security → 2-Step Verification → App passwords, not the account password. Gmail
allows about 500 messages a day per account; for more, point `SMTP_*` at a transactional service (Resend, Postmark,
Brevo all offer SMTP). Without SMTP, development writes each email to the console.

## Sign-ins

`src/lib/accounts.ts`. Readers and the team both have a row in `accounts` (email, bcrypt hash, confirmed,
disabled); `profiles` or `team_members` hangs off it by id. Signing in opens a row in `sessions` and returns:

- `accessToken` — a JWT (HS256, `JWT_SECRET`) with the account id and the session id, valid `ACCESS_TOKEN_MINUTES`.
  Every request checks that the session still exists, so signing out or deactivating someone takes effect at once.
- `refreshToken` — a random secret; only its SHA-256 is stored. Each `/refresh` replaces it, and a used one stops
  working. A session unused for `REFRESH_TOKEN_DAYS` ends.

Logging out ends every session of the account; a password reset does too; changing the password ends the others.
Migration `20261031_700_own_auth.sql` copied everyone from Supabase's `auth.users` with their bcrypt hash, so old
passwords still work. Supabase Realtime isn't used any more: the reader site and the panel only talk to this API.

## Files

`src/lib/storage.ts`: ticket attachments go to the bucket `S3_BUCKET` under `<ticket>/<message>/<uuid>-<name>`
(the `storage_path` in `ticket_files`), and are served by 10-minute signed links. Any S3-compatible storage works;
today it is Backblaze B2 (10 GB free, no card): make a **private** bucket, copy its Endpoint into `S3_ENDPOINT`
(with `https://`) and the region inside it (`us-east-005`) into `S3_REGION`, then add an application key with Read
and Write on that bucket (`keyID` → `S3_ACCESS_KEY_ID`, `applicationKey` → `S3_SECRET_ACCESS_KEY`). Moving to
Cloudflare R2 later is only new `S3_*` values. Files uploaded while attachments were in Supabase Storage are
copied over once with `npx tsx --env-file=.env scripts/move-files-to-storage.ts`.

## SMS verification and the Telegram bot

bKash/Nagad payments can verify themselves (admin → Settings → SMS verification, `src/modules/sms`, `src/lib/telegram.ts`):

- An SMS forwarder app on the merchant phone posts each SMS to `POST /hooks/sms/<secret>` (JSON or form; the text as
  `text`/`message`/`body`, the sender as `from`/`sender`). `parse.ts` reads the transaction id, amount, payer and wallet
  (English or Bangla wording; outgoing money and OTPs are ignored). Every SMS lands in `payment_sms`.
- A matching awaiting payment (same transaction id, at least its price, same wallet) is verified at once when
  auto-verify is on (`reviewed_by` stays empty), with the usual email + invoice, a bell row and a Telegram line; a
  payment submitted after its SMS is matched at checkout. Anything off (short amount, other wallet) is linked and the
  team is told instead; `POST /admin/settings/sms/:id/match` links one by hand.
- Alerts: the live API writes to the same chat when the website, the database, file storage or email stops working, or
  the server's disk reaches 80%, and again when it is back (`src/modules/admin/health/alerts.ts`). A failure must show in
  two checks about a minute apart; slow answers don't count. There is no switch for it. It can't report the whole server
  being down: that needs a monitor outside it.
- The Telegram bot: the token is checked with `getMe` and its webhook set to `POST /hooks/telegram/<secret>` (Telegram
  also sends the secret header). `/start` answers with the chat id; in the team's chat it takes pasted/forwarded
  SMS and `/pending`; it reports payments, contact messages and tickets (`notifyTeam`).
- Routes: `GET|PUT /admin/settings/sms` (settings.view / settings.sms; the token is write-only), `POST /rotate`,
  `POST /telegram/test`, `POST /test { text }` (parse only), `GET /inbox?status=`.

## Hosting and the scheduler

**Vercel** (free Hobby plan, no card): import the repo as a new project, framework preset **Other**, and paste the
environment from `.env` (with `NODE_ENV=production`, a new `JWT_SECRET` and a `CRON_SECRET`). `vercel.json` runs the function in
Paris (`cdg1`, beside the Supabase database in eu-west-3: every query is a short hop), builds with `npm run build` and sends every path to `api/index.js`, which exports the Express app from `dist/`. Each
request runs as a function, so there is nothing to keep awake; cron-job.org still calls `/cron/tick` for the
scheduled work and to keep the Supabase project active. Vercel caps a request body at 4.5 MB, so a ticket with three
2 MB attachments is refused there; two fit.

**Render** (needs a card on new accounts) is the alternative below.

The API runs on Render's free plan (`render.yaml`: New → Blueprint). A free instance sleeps after 15 minutes
without requests, and a free Supabase project is paused after a week without activity, so an outside scheduler
calls the API all the time:

- **cron-job.org** (free): a job for `https://<your-app>.onrender.com/cron/tick`, every **5 minutes**, method GET,
  with the header `Authorization: Bearer <CRON_SECRET>` (Advanced → Headers). Render generates `CRON_SECRET`;
  copy it from the service's Environment page.

Each tick (`src/modules/cron/service.ts`) queries the database (Supabase stays active), sends announcements whose
time has come, records a health run (at most one per five minutes), and deletes expired sessions and old one-time
codes. It answers `{ at, ms, database, announcements, health, sessionsDeleted, codesDeleted, errors }`, with 500
when a step failed, so cron-job.org's failure emails tell you. Calls without the secret get 401.

Render's 750 free hours a month cover one instance awake all month. The first call after a sleep takes ~30–60 s;
the scheduler is what keeps readers from ever seeing that.
