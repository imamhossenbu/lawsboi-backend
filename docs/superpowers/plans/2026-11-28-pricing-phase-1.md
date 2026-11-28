# Pricing Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the three old plans with Free/Students/Pro, move question limits to daily, meter PDF downloads, cap the Students case diet, verify student IDs, and make subscriptions actually expire.

**Architecture:** Limits become columns on the `plans` table, read through one entitlements resolver in the API. Reading/PDF/question metering reuses the existing `reading_access` counting pattern. The reader and admin Next.js apps only render what the API reports.

**Tech Stack:** Express + Supabase (lawsboi-api), Next.js (lawsboi reader, lawsboi-admin), vitest + supertest against the dev Supabase.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-plans-design.md` (this plan implements **Phase 1** only; Team and University are later plans).

## Global Constraints

- All user- and admin-facing copy is bilingual (en + bn) via each app's existing dictionaries.
- Days and months are **Dhaka time** (UTC+6, no DST) — same arithmetic as `monthStart` in `src/modules/assistant/service.ts`.
- Plan ids: keep `free`; new `students`, `pro`; legacy `researcher`, `professional` stay in the table, deactivated.
- New limits: free 5 Q/day · 0 PDF; students 20 Q/day · 2 PDF/day · 100 national cases/month; pro 50 Q/day · 5 PDF/day. Prices: students ৳99/month, pro ৳299/month, `price_yearly = null` everywhere.
- Case teaser: free accounts 3 distinct cases/month, visitors 1/month, international and national in the same count.
- Grandfathered legacy columns: researcher → `daily_questions 5, daily_pdfs 5`; professional → `daily_questions null, daily_pdfs 5`; both `monthly_case_allowance null`.
- Reading must stay open when a counter table errors (the `checkAccess` fallback pattern).
- Backend logic only in lawsboi-api; commit after every task; push to the task branch (owner's standing rule: new branch, never straight to main).
- Run API tests with `npm test -- <file>` in lawsboi-api; typecheck with `npm run typecheck` in each repo.

## Review Focus

Covered by tests added to the owning tasks (noted per line):

1. A question asked at 23:59 vs 00:01 Dhaka time must land in different days — `dayStart` pinned in Task 3's unit test.
2. A free reader who already opened 5 cases this month under the old allowance is over the new 3-case limit mid-month: the wall must show "used 5 of 3" sanely, never crash or go negative — Task 4 test.
3. A signed-out or free-plan request to a PDF route must get a clean 403 JSON error, not a generated PDF and not a 500 — Task 5 test.
4. A renewal payment verified **after** the expiry job already downgraded the reader must restore the plan — Task 7 test.
5. A student whose ID is still awaiting review must not be able to submit a second checkout, and a rejected renewal trx must not revoke an already-approved verification — Task 8 tests.

---

### Task 1: Schema and seed

**Files:**
- Create: `supabase/migrations/20261128_100_pricing_plans.sql`
- Modify: `supabase/seed.sql` (plan rows), `src/types/database.ts` (regenerated)

**Interfaces:**
- Produces: `plans` columns `daily_questions int null`, `daily_pdfs int not null default 0`, `monthly_case_allowance int null`, `kind text not null default 'personal'` (check: `personal|team|university`); tables `student_verifications` and `pdf_downloads` as below.

- [ ] **Step 1: Write the migration**

In `20261128_100_pricing_plans.sql`:
- `alter table plans` add the four columns.
- Upsert plan rows: update `free` (limits per Global Constraints, bn+en descriptions), insert `students` and `pro` (prices, limits, `popular` on pro, sensible `sort_order`), set legacy rows `active = false` with their grandfather limit values.
- `create table student_verifications`: `id uuid pk default gen_random_uuid()`, `user_id uuid not null references profiles(id)`, `payment_id uuid references payments(id)`, `university text not null`, `session text not null`, `id_card_path text not null`, `status text not null default 'awaiting'` (check `awaiting|approved|rejected`), `reviewed_by uuid null`, `reviewed_at timestamptz null`, `created_at timestamptz default now()`; partial unique index: one `awaiting` row per user; RLS like the other service-role-only tables.
- `create table pdf_downloads`: `id bigint identity pk`, `user_id uuid not null`, `kind text not null` (check `law|judgment`), `slug text not null`, `org_id uuid null`, `at timestamptz not null default now()`; index on `(user_id, at)`.
- Mirror the plan-row and column changes in `supabase/seed.sql` so fresh resets match.

- [ ] **Step 2: Apply and regenerate types**

Run: `npm run db:push` then `npm run db:types`
Expected: migration applies; `src/types/database.ts` shows the new columns and tables.

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck` — Expected: PASS (nothing consumes the columns yet).

- [ ] **Step 4: Commit** — `feat: pricing phase 1 schema (plan limits, student_verifications, pdf_downloads)`

### Task 2: Plan limits through the API

**Files:**
- Modify: `src/modules/billing/shared.ts` (`planOf`), `src/modules/admin/billing/router.ts` (`planBody`)
- Test: `tests/billing-unit.test.ts`

**Interfaces:**
- Produces: `planOf` result gains `limits: { dailyQuestions: number | null; dailyPdfs: number; monthlyCaseAllowance: number | null }` and `kind: string`. Admin `POST/PATCH /plans` accept the same three limit fields (camelCase in the body, mapped to columns).

- [ ] **Step 1: Write failing unit tests** in `tests/billing-unit.test.ts`: `planOf` maps the three columns into `limits` (null daily_questions stays null); `planBody` accepts and bounds the fields (non-negative ints, nullable where the column is nullable).
- [ ] **Step 2: Run** `npm test -- billing-unit` — Expected: FAIL (no `limits` key).
- [ ] **Step 3: Implement** the `planOf` mapping and extend `planBody` + the insert/patch mapping in the admin router.
- [ ] **Step 4: Run** `npm test -- billing-unit` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: plan limit fields in plan payloads and admin editing`

### Task 3: Entitlements and daily question allowance

**Files:**
- Create: `src/lib/entitlements.ts`
- Modify: `src/modules/assistant/service.ts`, `src/modules/assistant/router.ts`, `src/modules/admin/assistant/router.ts`
- Test: `tests/entitlements.test.ts`, existing `tests/assistant-*.test.ts` updated

**Interfaces:**
- Produces:
  ```ts
  export interface Entitlements {
    planId: string;
    kind: "personal" | "team" | "university";
    dailyQuestions: number | null;   // null = unlimited
    dailyPdfs: number;
    monthlyCaseAllowance: number | null; // null = all cases
    paid: boolean;                   // price_monthly > 0 (staff counts as paid, as viewerOf does today)
  }
  export async function entitlementsOf(userId: string): Promise<Entitlements>;
  export function dayStart(now?: Date): Date;   // Dhaka midnight, UTC instant
  ```
- Consumes: plan columns from Task 1.

- [ ] **Step 1: Write failing tests** in `tests/entitlements.test.ts`: `entitlementsOf` for a free, students, pro profile returns the Global Constraints numbers; `dayStart` — pin the boundary: `dayStart(new Date("2026-11-28T17:59:00Z"))` and `...T18:01:00Z` differ by one day (18:00 UTC = midnight Dhaka).
- [ ] **Step 2: Run** `npm test -- entitlements` — Expected: FAIL.
- [ ] **Step 3: Implement `src/lib/entitlements.ts`** (one profile+plan query; staff from `team_members` get pro-shaped entitlements).
- [ ] **Step 4: Switch the assistant to daily limits**: in `assistant/service.ts`, `usage(userId, planId)` counts `assistant_questions` since `dayStart()` and takes the limit from `entitlementsOf` instead of `limits()`/`DEFAULT_LIMITS`; `resetsAt` = next Dhaka midnight. Delete `limits()`, `DEFAULT_LIMITS`, and the `site_settings.assistant_limits` read; update the exhausted error copy from "this month's" to "today's" (en + bn wherever the reader renders it). Remove the limits section from `src/modules/admin/assistant/router.ts` (keep the rest of that router).
- [ ] **Step 5: Run** `npm test -- entitlements assistant` — Expected: PASS (update assistant tests' expectations from monthly to daily).
- [ ] **Step 6: Typecheck + commit** — `feat: entitlements resolver; assistant allowance goes daily`

### Task 4: Reading access — new tiers, teaser, international gating

**Files:**
- Modify: `src/modules/catalogue/access.service.ts`, `src/modules/international/router.ts` (case detail routes call `checkAccess`)
- Test: `tests/reading-access.test.ts`

**Interfaces:**
- Consumes: `entitlementsOf` (Task 3).
- Produces: `Viewer = "visitor" | "free" | "student" | "paid"`; `AccessKind` gains `"intl"`; `ALLOWANCE = { visitor: { section: 10, judgment: 1 }, free: { section: 30, judgment: 3 } }`. `checkAccess` signature unchanged.

Rules (from the spec): student — sections and whole-act text open, international cases open and uncounted, national judgments metered at `monthlyCaseAllowance` (100) distinct/month; paid — everything, daily anti-scrape ceiling as today; free/visitor — sections as today, judgments at the teaser numbers with international counted in the same bucket (store intl reads as kind `judgment`, item `intl:<slug>`); `text` open to student and paid. Counter-table errors keep reading open.

- [ ] **Step 1: Write failing tests** in `tests/reading-access.test.ts`: free reader's 4th distinct case this month is refused with reason `upgrade` and `used/limit = 3/3`; visitor's 2nd is refused with `signin`; an intl case counts against the same free allowance; student reads intl cases without touching the 100; student's 101st national case refused with `upgrade`; student opens whole-act `text`; **review-focus #2**: seed 5 `reading_access` judgment rows for a free reader, then `checkAccess` returns `allowed: false` with `used: 5, limit: 3` (no crash).
- [ ] **Step 2: Run** `npm test -- reading-access` — Expected: FAIL.
- [ ] **Step 3: Implement** in `access.service.ts`; wire the international case-detail route(s) in `international/router.ts` through `checkAccess({ kind: "intl", ... })` the same way `catalogue/router.ts` does (same device/`x-viewer-ip` handling).
- [ ] **Step 4: Run** `npm test -- reading-access catalogue-routes` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: student tier, case teaser, international case gating`

### Task 5: PDF metering

**Files:**
- Create: `src/modules/catalogue/pdf-allowance.ts`
- Modify: `src/modules/catalogue/router.ts` (both PDF routes)
- Test: `tests/pdf-allowance.test.ts`

**Interfaces:**
- Consumes: `entitlementsOf`, `dayStart` (Task 3).
- Produces:
  ```ts
  export async function checkPdfAllowance(userId: string, kind: "law" | "judgment", slug: string):
    Promise<{ allowed: boolean; used: number; limit: number }>;
  ```
  Distinct documents per Dhaka day in `pdf_downloads`; re-downloading today's document doesn't count again; inserts the row itself when allowed and new.

- [ ] **Step 1: Write failing tests**: students reader downloads 2 distinct docs, 3rd refused `{ allowed: false, used: 2, limit: 2 }`; same doc twice counts once; free reader refused at 0; **review-focus #3**: unauthenticated GET of `/catalogue/laws/:slug/pdf` → 401 JSON, free reader → 403 JSON with a bilingual message, body is JSON not PDF bytes.
- [ ] **Step 2: Run** `npm test -- pdf-allowance` — Expected: FAIL.
- [ ] **Step 3: Implement** the service; in both PDF routes add `requireReader` and the allowance check before generation (keep `pdfLimiter`; the `pdfDownload` feature flag stays the reader-side master switch).
- [ ] **Step 4: Run** `npm test -- pdf-allowance catalogue-routes` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: plan-gated, metered PDF downloads`

### Task 6: /me/limits for the dashboard meters

**Files:**
- Modify: `src/modules/me/router.ts`
- Test: `tests/me-limits.test.ts`

**Interfaces:**
- Produces: `GET /me/limits` (reader auth) →
  ```json
  { "questions": { "used": 0, "limit": 20, "resetsAt": "…" },
    "pdfs":      { "used": 0, "limit": 2,  "resetsAt": "…" },
    "cases":     { "used": 0, "limit": 100, "resetsAt": "…" } }
  ```
  `limit: null` = unlimited; `cases: null` when the plan has no case cap (free's teaser shows as `limit: 3`); resets are next Dhaka midnight (daily) / next Dhaka month start (cases).

- [ ] **Step 1: Write failing test**: students reader gets the 20/2/100 shape; pro gets `cases: null` and `questions.limit: 50`.
- [ ] **Step 2: Run** `npm test -- me-limits` — Expected: FAIL.
- [ ] **Step 3: Implement** by composing `usage()` (questions), a `pdf_downloads` count, and a `reading_access` month count.
- [ ] **Step 4: Run** `npm test -- me-limits` — Expected: PASS. **Step 5: Commit** — `feat: /me/limits usage meters`

### Task 7: Subscription expiry

**Files:**
- Modify: `src/modules/cron/service.ts`, `src/modules/billing/service.ts` (export a helper), `src/lib/mail` templates
- Create: `scripts/notify-expired.ts`
- Test: `tests/subscription-expiry.test.ts`, `tests/mail-templates.test.ts` additions

**Interfaces:**
- Produces: `expireSubscriptions(now?: Date): Promise<{ expired: number; reminded: number }>` in `billing/service.ts`, called as a cron `step` in `tick()`; `TickResult` gains `subscriptionsExpired: number`.

Behavior: active subscriptions with `renews_at < now` → status `expired` (new status value; add to the status check/enum in a small migration `20261128_200_subscription_expiry.sql`), `profiles.plan_id` → default plan, `cycle` → null, expiry mail. Reminder mails at 3 days and 1 day before `renews_at` (track sends in a `reminded_at`/`reminded_1d_at` pair of columns on `subscriptions`, same migration, so a reminder goes once). No grace: the owner wants access to stop exactly on time.

- [ ] **Step 1: Migration** `20261128_200_subscription_expiry.sql` (status value + reminder columns), `npm run db:push && npm run db:types`.
- [ ] **Step 2: Write failing tests**: an active subscription with `renews_at` an hour ago → after `expireSubscriptions()` the profile is on the default plan and the subscription is `expired`; one 2 days out gets the 3-day reminder exactly once across two runs; **review-focus #4**: after expiry, `verifyPayment` on a fresh renewal payment puts the reader back on the paid plan with a new subscription.
- [ ] **Step 3: Run** `npm test -- subscription-expiry` — Expected: FAIL.
- [ ] **Step 4: Implement** the helper, the cron step, and the two mail templates (en + bn, follow `mail-templates.test.ts` conventions for copy).
- [ ] **Step 5: Run** `npm test -- subscription-expiry mail-templates cron-and-tokens` — Expected: PASS.
- [ ] **Step 6: Write `scripts/notify-expired.ts`** (one-off, run by the owner before deploy): emails every subscriber whose `renews_at` already passed — "from <date 7 days out> the expiry rule takes effect" — and bumps their `renews_at` to that date so the job doesn't cut them off unannounced. Idempotent (skips already-bumped rows).
- [ ] **Step 7: Commit** — `feat: subscriptions expire on time, with reminders and a launch notice script`

### Task 8: Student ID verification

**Files:**
- Modify: `src/modules/billing/router.ts` (checkout), `src/modules/billing/service.ts` (`submitPayment`, `verifyPayment`, `rejectPayment`), `src/modules/admin/billing/router.ts` (payment payload + ID card URL route)
- Create: `src/modules/billing/verification.ts`
- Test: `tests/student-verification.test.ts`

**Interfaces:**
- Produces: `POST /billing/checkout` also accepts `multipart/form-data` (multer memory storage, single file field `idCard`, image or PDF ≤ 2 MB — reuse the `support/upload.ts` pattern) with extra fields `university`, `session`, required iff the plan is `students` **and** the user has no `approved` verification. In `verification.ts`:
  ```ts
  export async function createVerification(userId: string, paymentId: string, input: { university: string; session: string }, file: { buffer: Buffer; mimetype: string }): Promise<void>; // putFile to key `student-ids/<userId>/<paymentId>`
  export async function verificationOfPayment(paymentId: string): Promise<{ university: string; session: string; status: string } | null>;
  ```
  `verifyPayment` approves the payment's awaiting verification; `rejectPayment` rejects it — but never touches a verification already `approved` (it belongs to an older payment). Admin: payment payload gains `verification` (nullable), and `GET /admin/billing/payments/:id/id-card` returns `{ url }` from `signedFileUrl` (requires `payments.view`).

- [ ] **Step 1: Write failing tests**: students checkout without ID → 400 naming the missing fields; with ID → payment awaiting and a `student_verifications` row; admin verify → both approved and the reader is on `students`; **review-focus #5a**: a second checkout while one verification is awaiting → 409 (the existing pending-payment conflict covers it — assert the verification isn't duplicated); **review-focus #5b**: an approved student's next renewal payment needs no ID and its rejection leaves the verification `approved`; pro checkout unaffected by the new fields.
- [ ] **Step 2: Run** `npm test -- student-verification` — Expected: FAIL.
- [ ] **Step 3: Implement** (storage unconfigured → 503 "uploads unavailable" rather than a silent pass, mirroring how support handles `storageConfigured()`).
- [ ] **Step 4: Run** `npm test -- student-verification billing` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat: student ID verification through checkout and payment review`

### Task 9: Reader site (lawsboi)

**Files:**
- Modify: `src/components/billing/Checkout.tsx` (student fields + file input), `src/components/dashboard/PlanCard.tsx` and `src/components/dashboard/plan/MyPlan.tsx` (meters via `/me/limits`, verification badge), `src/components/law/useReadingActions.ts` (PDF quota errors), i18n dictionaries (en + bn), pricing comparison if it hardcodes old limits
- No API logic here (owner's rule: business logic stays in lawsboi-api).

- [ ] **Step 1: Checkout**: when the selected plan's `kind === "personal"` and id is `students` and the API says verification is needed (surface this on the plan payload or a 400 round-trip — pick the plan payload: Task 2's `planOf` already carries `kind`; add `needsVerification` to the `/billing/subscription` or plans call if cleaner), render university, session, and ID-photo fields; submit as multipart. Show the 400/409 errors bilingually.
- [ ] **Step 2: Dashboard meters**: fetch `/me/limits`; render today's questions, today's PDFs, and the month's cases (hide a `null` meter); Students awaiting verification show a "যাচাই চলছে / Verification pending" badge sourced from the subscription/payment payload.
- [ ] **Step 3: PDF actions**: a 403 quota response from the PDF routes shows the "আজকের সীমা শেষ / daily limit reached" toast with used/limit.
- [ ] **Step 4: Verify** — `npm run typecheck && npm run build` in lawsboi; walk the checkout and dashboard against the local API (`npm run dev`, API on port 4000 — leave the API running afterwards).
- [ ] **Step 5: Commit** — `feat: new plans in checkout and dashboard meters`

### Task 10: Admin site (lawsboi-admin)

**Files:**
- Modify: `src/components/admin/plans/PlanDialog.tsx` + `src/lib/admin/plans.ts` (the three limit fields), payments review components under `src/components/admin/` (show university, session, ID-card image via the signed-URL route, verification status on the payment), remove the assistant monthly-limits section (its page/component and `src/lib` calls)
- Desktop-only layouts (owner's standing rule).

- [ ] **Step 1: Plan dialog**: numeric inputs for daily questions (blank = unlimited), daily PDFs, monthly case allowance (blank = all); wire to the Task 2 fields.
- [ ] **Step 2: Payment review**: when a payment carries `verification`, show university/session/status and the ID image fetched from `GET /admin/billing/payments/:id/id-card`; approve/reject buttons unchanged (the API couples them).
- [ ] **Step 3: Remove the assistant limits UI** (the admin API section went in Task 3).
- [ ] **Step 4: Verify** — `npm run typecheck && npm run build`; walk plans + payments against the local API.
- [ ] **Step 5: Commit** — `feat: plan limits and student ID review in admin`

### Task 11: Rollout notes

- [ ] **Step 1:** Append a "Rollout" section to the spec doc: order is API deploy → run `scripts/notify-expired.ts` → reader/admin deploys; the owner updates the pricing-page feature matrix (`site_settings.feature_matrix`) from the admin by hand.
- [ ] **Step 2:** Full suites: `npm test` (lawsboi-api), `npm run typecheck && npm run build` in all three repos. Expected: PASS.
- [ ] **Step 3: Commit** — `docs: phase 1 rollout notes`
