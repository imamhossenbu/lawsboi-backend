# Pricing plans redesign — design

Date: 2026-11-28. Decided with the owner from their handwritten pricing notes.
Spans all three repos: most work in `lawsboi-api`, surfaces in `lawsboi` (reader)
and `lawsboi-admin`.

## Intent and why

Replace the current three plans (free / researcher / professional, monthly
question allowances) with five plans aimed at distinct buyers: free readers,
students, practicing lawyers, small firms (teams), and universities. Question
allowances move from monthly to **daily**; PDF downloads become a metered,
plan-gated feature; students get a cheaper plan with a capped case diet; teams
and universities are new group products.

## The plan matrix

| Plan | Price (৳) | Content | Questions | PDFs |
|---|---|---|---|---|
| Free | 0 | all national + international **laws**; a taste of cases: **3/month** (visitors signed out: **1/month**), national and international counted together | 5/day | none |
| Students | 99/month | all laws; all international cases; any **100 national cases per month** | 20/day | 2/day |
| Pro (lawyers) | 299/month | everything | 50/day | 5/day |
| Team | 249/person/month, 2–5 seats | everything | 50/day per person | 5/day per person |
| University | 2999/month | everything | 1500/month shared pool | 1000/month shared pool |

Decided by the owner:

- **Students' 100 cases are not a curated list**: whichever national cases the
  student opens count, up to 100 distinct cases, resetting monthly (same shape
  as today's free reading allowance in `reading_access`).
- **Students must verify with a university ID**: at checkout they give
  university name, session, and a photo of their student ID card. Admin reviews
  the ID alongside the payment and approves or rejects both together.
- **Team**: the owner pays for all seats at once (e.g. 5 × 249 in one wallet
  payment), then invites members by email. Max 5 seats including the owner.
- **University**: access is by campus network. Admin enters the university's IP
  ranges (given under the contract). Anyone **logged in** from those IPs gets
  full paid access, drawing on the institution's shared monthly pools. No
  per-student accounting. When a pool is exhausted, campus users fall back to
  their own plan until the month resets.
- Per-plan dashboards (see Dashboards below).
- **Subscriptions expire exactly on time, per person**: access ends the moment
  the subscriber's own period (`renews_at`) passes — no grace. This needs a new
  expiry mechanism (none exists today): a scheduled job (hourly) that
  downgrades lapsed subscribers to the default plan, with reminder mails
  before the end. Grandfathered researcher/professional subscribers lapse the
  same way. **Rollout note:** the moment this ships, every already-expired
  subscriber loses access; send them a dated heads-up mail before enabling it.
- **Free/visitor case teaser** (owner approved the designer's proposal):
  free accounts read **3 distinct cases per month**, signed-out visitors **1**,
  international and national cases drawing on the same allowance — which also
  means the `international` module gains the same access gating as national
  cases (it has none today).

Calls made by the designer (owner can overrule):

- All prices are **monthly**; University's 2999 is also per month, invoiced
  manually (sold offline, no self-serve checkout).
- Team seats: 2 to 5. The owner occupies one seat.
- PDF quota counts **distinct documents per day** (re-downloading the same law
  or judgment the same day doesn't count again), consistent with how reading is
  counted. Days run on Dhaka time like the assistant's months do today.
- Daily question windows also run on Dhaka time.
- **Existing subscribers are grandfathered**: `researcher` and `professional`
  plans are marked inactive (not sellable, hidden from pricing) but keep
  working for current subscribers until their subscription lapses; on renewal
  they must pick a new plan. Existing researcher subscribers are NOT asked for
  a student ID.
- Students' ID photos go to a private Supabase storage bucket; only admin can
  read them.
- The Students plan is the only plan needing verification; a rejected ID
  rejects the payment with a reason mail (existing reject flow).
- **Student ID verification happens once per user**: once approved, renewal
  payments are reviewed as ordinary payments, no re-upload. A rejected
  renewal payment (wrong trx id) does not touch an approved verification.
- **University pools exhaust per meter**: when the question pool runs out,
  only questions stop; reading (all laws and cases) and the PDF pool keep
  working while the license is active, and vice versa.
- **A personal paid plan beats the campus pool**: a Pro subscriber on campus
  wifi spends their own daily quota and never drains the institution's pool.
- **University invoices are manual records**: admin records the offline
  payments against the organization (a simple table); the Institution page
  lists those records, not generated `payments` invoices.

## Goals

- Sellable Students and Pro plans with the limits above, live on the pricing
  page, checkout, and admin.
- Daily question metering and new PDF metering, enforced in the API.
- Team purchase + member management from the reader dashboard.
- University site licenses by IP range, with shared pools and an institution
  page for the university's contact person.
- All limits editable from the admin Plans page without a deploy.

## Non-goals

- No online payment gateway changes: wallet trx-id + manual verification stays.
- No self-serve University signup; admin creates and manages those.
- No automated student-ID OCR/verification; humans review.
- No proration or mid-cycle seat changes beyond add/remove member (seats paid
  for stay paid until renewal).
- No change to admin staff accounts (`team_members` table keeps meaning staff).

## Anti-goals

- Don't lock out readers if a migration or counter table is missing — reading
  should stay open on errors, as `checkAccess` does today.
- Don't let the Students case cap or pools be bypassed by signing out
  (device/IP counting already exists; keep it).
- Don't break existing active subscriptions or their renewal dates.

## Constraints

- Backend/business logic only in `lawsboi-api` (Express + Supabase). The
  Next.js apps call it.
- Reader site deploys from `main` on Netlify; admin is desktop-only.
- Bilingual (en/bn) everywhere a reader or admin sees text.
- Payments are manual: reader submits wallet trx id, admin verifies
  (`modules/billing/service.ts`).

## Current state (what this builds on)

- `plans` table: id, names, descriptions, prices, `features` JSON (display
  lines only), flags. Admin edits plans already.
- Assistant questions: **monthly** limits in `site_settings.assistant_limits`
  with code defaults `{ free: 5, researcher: 30, professional: null }`
  (`modules/assistant/service.ts`); usage counted from `assistant_questions`.
- Reading access: `modules/catalogue/access.service.ts` — visitor/free/paid,
  monthly allowances for free tiers counted in `reading_access` per account,
  device, and IP; paid = everything with a 400/day anti-scrape ceiling.
- PDFs: `/laws/:slug/pdf` and `/cases/:slug/pdf` in
  `modules/catalogue/router.ts`, gated today only by a feature flag
  (`pdfDownload`) and a rate limiter — no plan gating, no counting.
- Checkout: `submitPayment` → `payments` row awaiting → admin
  verifies/rejects → `verifyPayment` flips `profiles.plan_id` and writes
  `subscriptions`.
- The reader IP already reaches the API (`x-viewer-ip` from the site server,
  validated in `catalogue/router.ts`).

## Approaches considered

1. **Limits as columns on `plans`, admin-editable (chosen).** New columns for
   daily questions, daily PDFs, monthly case allowance. Admin tweaks without
   deploys; one source of truth the sites and the API both read.
2. Hardcoded per-plan-id limits in code (as today). Slightly faster to build;
   every price/limit change needs a deploy. Rejected by the owner.

Phasing (owner approved) — each phase ships with the site working:

- **Phase 1 — new plans and limits**: plan rows + columns, daily questions,
  PDF metering, Students case cap, student ID verification, grandfathering.
- **Phase 2 — Team**: seat checkout, invites, owner's Team page.
- **Phase 3 — University**: organizations, IP ranges, shared pools,
  institution page.

## The how (decided shape; details left to the builder)

### Database

- `plans` gains: `daily_questions int null` (null = unlimited),
  `daily_pdfs int not null default 0`, `monthly_case_allowance int null`
  (null = all cases), `kind text` enum-ish: `personal | team | university`
  (free/students/pro are `personal`). Seed/update the five rows (en + bn
  names, descriptions, feature lines, sort order, `popular` on Pro).
- `student_verifications`: user_id, university, session, id_card_path,
  status (awaiting/approved/rejected), payment_id, reviewed_by/at. One
  awaiting row per user.
- `pdf_downloads`: user_id, kind (law/judgment), slug, org_id null, at.
  Distinct-per-day counting reads this.
- Phase 2 — `team_groups`: id, owner_id, seats, subscription_id;
  `team_group_members`: group_id, user_id (unique), invited_email, status
  (invited/active), timestamps. A member's access comes from their group,
  not their own `profiles.plan_id`.
- Phase 3 — `organizations`: id, name (en/bn), contact_user_id, ip_ranges
  (cidr[]), monthly_questions, monthly_pdfs, active_until, status. Pool usage
  is counted from `assistant_questions` and `pdf_downloads` rows carrying
  `org_id`.

### API

- **Entitlements resolver** (new, one place): given a user (+ request IP),
  answer "what plan-shape applies": own plan, team membership, or org-by-IP,
  returning the effective limits. Everything below asks it.
- Assistant: `limits()`/`usage()` switch to per-day windows (Dhaka) and read
  the plan columns; org users draw on the org's monthly pool
  (`assistant_questions.org_id` set when the pool applies). Drop
  `site_settings.assistant_limits` and its admin page section; the admin
  Plans page edits limits now.
- PDFs: the two PDF routes require a signed-in user whose effective plan has
  `daily_pdfs > 0` (or an org with pool left), count distinct documents into
  `pdf_downloads`, and refuse with a clear bilingual error when the day's (or
  pool's) quota is spent. Reader UI already has locked/limit states to hang
  this on (`useReadingActions`).
- Reading access: `viewerOf` learns the new shapes — `paid` for
  pro/team/org-IP; a new `student` tier whose judgment allowance is
  `monthly_case_allowance` (100) counted distinct-per-month in
  `reading_access`; international cases and all laws open for students. Free
  plan and visitors: laws open (sections still metered as today), judgments
  metered at 3/month (free) and 1/month (visitor), international cases in the
  same count — the international routes start calling `checkAccess` too.
- **Expiry job** (new, phase 1): a scheduled task in `modules/cron` that
  cancels subscriptions whose `renews_at` has passed and resets
  `profiles.plan_id` to the default plan; reminder mails before expiry
  (e.g. 3 days and 1 day out) through the existing mail infra. Team groups
  end the same way through the owner's subscription; organizations end by
  `active_until`.
- Checkout: Students checkout requires university, session, and an ID image
  upload before `submitPayment`; creates the `student_verifications` row tied
  to the payment. `verifyPayment` on a Students payment also approves the
  verification; reject carries a reason.
- Phase 2: team checkout takes a seat count (2–5), amount = seats × price;
  on verify, create the group. Invite/remove endpoints (owner only); invite
  mails through the existing mail infra; invited user accepts from a link,
  must be signed in.
- Phase 3: admin CRUD for organizations; the entitlements resolver matches
  the request IP against active orgs' CIDRs (the reader site already forwards
  the viewer IP).

### Reader site (lawsboi)

- Pricing page: renders the five plans from the API as today; Students
  checkout gains the verification fields + upload; Team checkout gains a seat
  picker showing the multiplied total.
- Dashboard, per plan: usage meters (today's questions, today's PDFs,
  this-month's cases where capped) on the plan card; Students see a
  verification badge while awaiting. Team owner gets a **Team page** (member
  list, invite by email, remove); members see a "Team: name" badge and no
  billing. Campus users see an "via <University>" badge and the institution's
  pool meters. The university's contact account gets an **Institution page**:
  month's usage, distinct users, IP ranges (read-only), invoices.

### Admin (lawsboi-admin)

- Plans page: edit the new limit fields.
- Billing: payment review shows the student's ID card, university, session
  inline; approve/reject handles both.
- Phase 2: a team's group and members visible on the subscriber.
- Phase 3: Organizations page (create, IP ranges, pools, contact account,
  active-until, month's usage).

### Migration & rollout

- SQL migrations add columns/tables; seed the new plan rows; mark
  `researcher`/`professional` inactive. `DEFAULT_LIMITS` and
  `assistant_limits` code paths retire with a fallback for the grandfathered
  plan ids (their old monthly behavior until lapse — simplest: give the old
  rows equivalent daily columns, e.g. researcher 1/day? No — keep monthly for
  them is complex; instead grandfather by setting researcher
  `daily_questions = 5`, `professional = null`, both `daily_pdfs = 5`.
  **Builder note:** this is the one place the designer chose approximation
  over fidelity; the owner accepted "grandfathered until lapse" — pick the
  simplest faithful-enough mapping and record it in the migration.)
- Feature flag `pdfDownload` stays as the master switch; plan gating applies
  under it.

## Left to the builder

- Exact component layout, copy (en + bn), and mail wording.
- Storage bucket naming/policies for ID images.
- CIDR matching library or Postgres `inet` operators.
- Whether pool meters poll or load per page view.
- Index choices on the new tables.

## Rollout

Deploy in this order. The expiry job must not go live anywhere before the notice mail has gone out, so the script runs from the branch, ahead of the merge:

1. **Migrations**, from the branch, with `npm run db:migrate` in lawsboi-api (they are additive; the old API keeps working on them):
   - `20261128_100` pricing plans
   - `20261128_200` subscription expiry
   - `20261128_300` feature matrix
   - `20261128_400` feature-flag plan entries
   - `20261128_500` students get unlimited saved items
2. **Notice mail**, still from the branch and before the expiry job is live anywhere: run `npx tsx --env-file=.env scripts/notify-expired.ts` **once**. It mails already-overdue subscribers a dated notice and moves their `renews_at` 7 days out. It is idempotent, so a re-run is safe but unnecessary.
3. **Merge and deploy lawsboi-api** (the expiry job starts now; nobody is cut off for 7 days).
4. **Deploy lawsboi (reader) IMMEDIATELY after the API.** The old reader's `/api/pdf` sends no sign-in token, so every PDF download answers 401 from the moment the new API is live until the new reader ships. lawsboi builds on Netlify from main.
5. **Deploy lawsboi-admin** last.

After deploy, the owner should:

- Review the pricing feature matrix in the admin. Migration `_300` moved it to free / students / pro, and it is editable.
- Review the feature-flag entries for students and pro. Migration `_400` seeded them from researcher / professional.
- Hand-test the student checkout with a real ID upload.
- Hand-test the admin payment and ID review. This is the one flow not yet clicked with real data.

Known product decisions to revisit:

- Printing consumes the daily PDF quota.
- International case gating fires on the "Open" click, because cases are external links.

## Pricing page presentation (added 2026-11-28, owner approved)

After Phase 1 shipped, the owner found the pricing page sparse and wanted Team
and University visible. Researched against common SaaS patterns (Slack, Notion,
Figma: a four-tier row with the institutional tier as a contact-sales surface):

- **Four equal cards**: Free, Students, Pro (Most popular), **Team** — Team is
  being built now (Phase 2 pulled forward) and sells directly from the card;
  its price reads **249৳ /person/month**.
- **University is a full-width contact banner** below the cards: campus access
  pitch, 2,999৳/month, a "Contact us" mail button. No self-serve checkout, so
  the banner stays even after Phase 3 ships.
- **Richer feature lists** on every card (Pro ~6–7 lines) so the cards don't
  look empty; still stored on the plan rows and editable in the admin.

Phase 2 designer calls (owner can overrule):

- The owner occupies one seat implicitly: a group of N seats holds the owner
  plus up to N−1 invited members. Invites are blocked when full.
- A renewal payment may carry a different seat count; verification sets the
  group's seats to the paid count. Members beyond a reduced capacity are not
  auto-removed; the owner removes them (invites stay blocked while over).
- A member with their own active paid subscription keeps using their own plan;
  team entitlements apply only while their own plan is free.
- Each member spends their own daily quotas (50 questions, 5 PDFs per person).
- One group membership per user. The owner of a group cannot be invited.
- Announcements target `profiles.plan_id`, so team members (whose own plan
  stays `free`) receive free-plan announcements — accepted for now.
- Admin sees a subscriber's team (group, seats, members) read-only; managing
  members stays with the owner.
