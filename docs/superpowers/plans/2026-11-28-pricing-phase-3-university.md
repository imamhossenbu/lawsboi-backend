# Phase 3 — University site licenses. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Universities buy a campus license offline; anyone signed in from the campus network gets full paid access, drawing on the institution's shared monthly pools, and the university's contact person gets an Institution page.

**Architecture:** An `organizations` table holds each license (IP ranges as `cidr[]`, monthly pools, active-until). A Postgres function matches an IP to a live organization. `entitlementsOf(userId, ip?)` gains an `org` branch after staff, own paid plan and team (a personal paid plan beats the campus pool). Reading treats campus users as paid; questions and PDFs draw on the pool first (rows carry `org_id`) and fall back to the reader's own plan per meter when the pool is spent. The reader site forwards the viewer IP (already done for reading access) on the assistant, PDF and limits calls. Admin manages organizations and records offline invoices.

**Tech Stack:** Express + Supabase/Postgres (lawsboi-api, vitest), Next.js reader (lawsboi), Next.js admin (lawsboi-admin, desktop-only). Bilingual en/bn.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-plans-design.md` (University: plan matrix row, "University" and pool calls in Decided/Calls, Database/API/Reader/Admin Phase 3 bullets).

## Global Constraints

- University: 2,999৳/month, sold offline, invoiced manually — **no self-serve checkout**; the pricing page keeps its contact banner.
- Access needs BOTH a signed-in reader AND a request IP inside a live organization's ranges. Signed-out visitors on campus get nothing extra.
- Pools: `monthly_questions` (default 1500) and `monthly_pdfs` (default 1000), counted from the Dhaka calendar month start (`monthStart()` in `src/modules/assistant/service.ts`), per organization, from rows carrying `org_id`.
- Pools exhaust **per meter**: when the question pool is spent only questions fall back to the reader's own plan; reading (all laws and cases) and the PDF pool keep working, and vice versa.
- A personal paid plan (own paid subscription, or active team membership) beats the campus pool: such readers spend their own quota and never drain the pool. Precedence in `entitlementsOf`: staff → own paid plan → team → organization by IP → own free plan.
- A campus question or PDF counted against the pool does NOT count against the reader's own daily allowance (own daily counts only rows with `org_id is null`).
- Organization is live when `status = 'active'` and `active_until > now()`.
- The shared dev database IS production: migrations additive, applied with `npm run db:migrate` (never `db:push`); tests clean up every row they create; no test may leave an organization whose ranges match real traffic (use TEST-NET ranges 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24, 2001:db8::/32).
- The viewer IP the API trusts: `x-viewer-ip` only when the request carries the site key (`fromSite(req)`), else `req.ip` — the rule `src/modules/catalogue/router.ts:288-289` already applies; centralize it.
- Backend logic only in lawsboi-api; reader/admin call it. Admin is desktop-only. All reader/admin copy en + bn.
- Work on branch `feature/university` in each repo; commit and push after every task (never main). Do not stop the API dev server on port 4000 or the reader dev server on 3000.

## Review Focus

- A signed-out request from a campus IP must NOT be treated as paid — pinned in Task 2.
- A Pro subscriber on campus must spend their own quota, with `org_id` left null — pinned in Task 3.
- When the question pool is spent, PDFs from the pool still work and reading stays open — pinned in Task 3.
- An expired (`active_until` past) or suspended organization grants nothing — pinned in Task 2.
- A spoofed `x-viewer-ip` without the site key is ignored — pinned in Task 2.

---

### Task 1: Migration — organizations, invoices, org_id columns, IP matcher

**Files:**
- Create: `supabase/migrations/20261128_700_organizations.sql`
- Test: `tests/org-schema.test.ts`

**Interfaces:**
- Produces: tables `organizations` (`id uuid pk`, `number serial`, `public_id text generated ('ORG-' || lpad(number,4,'0')) unique`, `name text not null`, `name_bn text not null default ''`, `contact_user_id uuid null references profiles(id) on delete set null`, `ip_ranges cidr[] not null default '{}'`, `monthly_questions int not null default 1500`, `monthly_pdfs int not null default 1000`, `active_until timestamptz not null`, `status text not null default 'active' check (status in ('active','suspended'))`, `notes text not null default ''`, `created_at`, `updated_at`) and `org_invoices` (`id uuid pk`, `org_id uuid not null references organizations(id) on delete cascade`, `period date not null` (first of the month), `amount int not null`, `method text not null default ''`, `reference text not null default ''`, `paid_at timestamptz not null default now()`, `created_by uuid null`, `created_at`); columns `assistant_questions.org_id uuid null references organizations(id) on delete set null` and `pdf_downloads.org_id` likewise, each indexed together with its timestamp; SQL function `org_for_ip(ip inet) returns uuid` (stable): the id of the first live organization (`status='active' and active_until > now()`) where `ip <<= any(ip_ranges)`, ordered by `created_at`, else null. Revoke public execute is not needed (service role calls it). Follow the style of `20261128_600_team.sql` (idempotent `if not exists`, comments explain why).

- [ ] **Step 1: Write the migration.**
- [ ] **Step 2: Apply:** `npm run db:migrate` → applies cleanly; re-run applies 0.
- [ ] **Step 3: Failing-then-passing test** `tests/org-schema.test.ts`: insert an org with ranges `{203.0.113.0/24}` active until tomorrow → `db.rpc("org_for_ip", { ip: "203.0.113.7" })` returns its id; `"198.51.100.7"` returns null; set `status='suspended'` → null; set `active_until` to yesterday → null; an IPv6 range `2001:db8::/32` matches `2001:db8::5`. Clean up in `afterAll` (finally).
- [ ] **Step 4: Run:** `npx vitest run tests/org-schema.test.ts` → PASS. Update `src/types/database.ts` by hand for the new tables/columns/function in the file's style.
- [ ] **Step 5: Commit, push.**

### Task 2: API — viewer IP, organization entitlements, campus reading

**Files:**
- Create: `src/lib/viewer-ip.ts`, `src/modules/orgs/service.ts`
- Modify: `src/lib/entitlements.ts`, `src/modules/catalogue/access.service.ts`, `src/modules/catalogue/router.ts:280-290`
- Test: `tests/org-entitlements.test.ts`

**Interfaces:**
- Consumes: Task 1 schema and `org_for_ip`.
- Produces:
  - `viewerIp(req: Request): string | null` — `x-viewer-ip` (validated `/^[0-9a-f:.]{3,45}$/i`) when `fromSite(req)`, else `req.ip ?? null`. The catalogue router's `/access` route uses it.
  - `orgForIp(ip: string | null): Promise<OrgShape | null>` in `orgs/service.ts`, `OrgShape = { id, name: { en, bn }, monthlyQuestions, monthlyPdfs }` (RPC then one select; null ip → null; errors → null, logged — fail closed for the license, never throw into a reader's request).
  - `entitlementsOf(userId: string, ip?: string | null): Promise<Entitlements>`; `Entitlements` gains `org: OrgShape | null`. Order: staff → own paid → team → `orgForIp(ip)` (only when ip given) → own free plan. When org applies: `planId` = the reader's own plan id, `kind: "university"`, `paid: true`, `dailyQuestions`/`dailyPdfs` = the reader's own plan's (the per-meter fallback), `monthlyCaseAllowance: null`, `org` set. In every other branch `org: null`.
  - Reading: `checkAccess` resolves the viewer with the ip it already receives; a signed-in reader whose entitlements carry `org` reads as `paid` (same daily anti-scrape ceiling). Signed-out → unchanged.
- [ ] **Step 1: Failing tests:** signed-in free reader + campus ip → `entitlementsOf` has `org` and `paid: true`, and `checkAccess` for a judgment returns allowed with viewer `paid`; same ip signed out → visitor rules (unchanged); suspended or expired org → no org; Pro subscriber on campus → `org: null`, pro shape; active team member on campus → team shape, `org: null`; `viewerIp` ignores `x-viewer-ip` without the site key (test by calling the helper with a fake request where `fromSite` is false — check how `fromSite` behaves under `NODE_ENV=test` and stub accordingly).
- [ ] **Step 2: Run to fail.** **Step 3: Implement.** **Step 4: Run solo + `tests/team-group.test.ts` + `tests/entitlements*.test.ts` if present → PASS.** **Step 5: Commit, push.**

### Task 3: API — pooled questions and PDFs, limits and campus status

**Files:**
- Modify: `src/modules/assistant/service.ts` (`usage`), `src/modules/assistant/router.ts:70-130`, `src/modules/catalogue/pdf-allowance.ts`, `src/modules/catalogue/router.ts` (PDF routes), `src/modules/me/limits.ts`, the `/me` router file that serves `/me/limits`
- Test: `tests/org-metering.test.ts`

**Interfaces:**
- Consumes: Task 2 `viewerIp`, `entitlementsOf(userId, ip)`, `OrgShape`.
- Produces:
  - `orgUsage(orgId: string): Promise<{ questions: number; pdfs: number }>` in `orgs/service.ts` — this Dhaka month's rows with that `org_id` (PDFs distinct per `kind:slug` per day, the same distinct rule as personal PDFs, summed over the month).
  - `usage(userId, ip?)` returns `{ used, limit, resetsAt, pool }` where `pool` is `null` or `{ orgId, used, limit, resetsAt }` (month reset). Own `used` counts only `org_id is null` rows.
  - Asking: when `pool` exists and `pool.used < pool.limit`, the question is allowed and its `assistant_questions` row gets `org_id`; otherwise the own daily allowance applies exactly as today (`assertAllowance`), row with `org_id` null.
  - PDFs: `checkPdfAllowance(userId, kind, slug, ip?)` — same pool-first rule; returns `{ allowed, used, limit, orgId }`; the recorded `pdf_downloads` row carries `org_id` when the pool paid for it. Re-downloading the same document the same day stays free on whichever meter already counted it.
  - `/me/limits` (`limitsOf(userId, ip)`) adds `campus: null | { org: { en, bn }, questions: { used, limit, resetsAt }, pdfs: { used, limit, resetsAt } }`.
  - Every route above reads the ip with `viewerIp(req)`.
- [ ] **Step 1: Failing tests:** campus free reader asks → row has `org_id`, own daily `used` stays 0; pool at limit (seed rows) → question falls back to own plan (free 5/day), row `org_id` null; question pool spent but PDF pool left → PDF allowed with `org_id`; Pro on campus → `org_id` null; `/me/limits` with campus ip shows `campus` meters; without ip `campus` null.
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Run solo + `tests/assistant*.test.ts` and `tests/me-limits.test.ts` (whichever exist) solo → PASS. Step 5: Commit, push.**

### Task 4: API — admin organizations, invoices, institution page; team guard

**Files:**
- Create: `src/modules/admin/orgs/router.ts` (mounted beside the other admin routers), `src/modules/me/institution.ts` (or a route in the existing `/me` router)
- Modify: `src/modules/orgs/service.ts`, `src/modules/billing/service.ts` (`submitPayment`)
- Test: `tests/admin-orgs.test.ts`

**Interfaces:**
- Admin (same auth/role middleware and audit logging as `src/modules/admin/billing/router.ts`):
  - `GET /admin/organizations` → `{ organizations: [{ id: public_id, name: {en,bn}, contact: { id, name, email } | null, ipRanges: string[], pools: { questions, pdfs }, activeUntil, status, notes, usage: { questions, pdfs, users } }] }` (`users` = distinct `user_id` this month across both tables).
  - `POST /admin/organizations`, `PATCH /admin/organizations/:id` — zod body; `ipRanges` validated as IPv4/IPv6 CIDR (reject invalid with `details.ipRanges`); `contactEmail` optional, resolved to a profile (400 `{ contactEmail: "unknown" }` if no account); `activeUntil` ISO; `status` enum.
  - `GET /admin/organizations/:id/invoices`, `POST /admin/organizations/:id/invoices` (`period` YYYY-MM, `amount`, `method`, `reference`) — manual records, newest first.
- Contact person: `GET /me/institution` (requireReader) → 404 unless the reader is some organization's `contact_user_id`; else `{ name, activeUntil, status, ipRanges, pools, usage: { questions, pdfs, users }, invoices: [...] }`.
- Team guard (deferred Phase 2 finding): `submitPayment` refuses a team checkout from a reader who is an ACTIVE member of another team (400 `{ plan: "in_team" }`), so nobody becomes owner and member at once.
- [ ] **Step 1: Failing tests:** create org with valid and invalid ranges; unknown contact email → 400; list shows usage counts from seeded rows; invoice add + list; `/me/institution` 404 for a stranger, 200 for the contact; team guard 400.
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Run solo + `tests/team-checkout.test.ts` solo → PASS. Step 5: Commit, push (lawsboi-api done).**

### Task 5: Reader — forward the viewer IP; campus badge and pool meters

**Files:**
- Modify: the reader server code that calls the API for asking (`src/app/api/assistant/route.ts`), PDFs (`src/app/api/pdf/[kind]/[slug]/route.ts`), limits (`src/lib/billing/limits.ts` or its server caller); copy how `src/lib/reading/access.ts:34` derives and sends `x-viewer-ip` (and the site key) — extract a shared helper rather than a fourth copy
- Modify: `src/lib/api/billing.ts` (types for `campus`), the dashboard plan card / meters (`src/components/dashboard/PlanCard.tsx`, `src/components/dashboard/plan/*`, `limitMeters.ts`), dictionaries
- Test: `npm run build` + tsc + lint + vitest

**Interfaces:**
- Consumes: Task 3 `/me/limits` `campus`, `usage.pool`.
- Produces: every reader→API call above carries `x-viewer-ip` + site key; when `campus` is present the dashboard plan card shows a badge "Campus access · <University>" (bn "ক্যাম্পাস অ্যাক্সেস · <বিশ্ববিদ্যালয়>") and two pool meters (this month's questions and PDFs, with reset date) above the personal meters, and says personal limits apply once a pool is used up. Polished, in the dashboard's existing design language.
- [ ] Steps: helper + forwarding; types; UI + copy en/bn; verify build/tsc/lint/tests; commit, push.

### Task 6: Reader — Institution page

**Files:**
- Create: `src/app/[lang]/(app)/dashboard/institution/page.tsx`, `src/components/dashboard/institution/*`
- Modify: `src/components/dashboard/DashboardSidebar.tsx` (an "Institution" link shown only when `/me/institution` answers 200), dictionaries
- Test: build + tsc + lint

**Interfaces:**
- Consumes: Task 4 `GET /me/institution`.
- Produces: a page for the university's contact person: license status and active-until, this month's pool usage (questions, PDFs) as meters, distinct users this month, the IP ranges (read-only, monospace), and the invoice list (period, amount via formatTaka, method, reference, paid date). Non-contacts never see the link; visiting the URL shows a friendly not-found state. Polished, dashboard design language, en + bn.
- [ ] Steps: API client fn; page + components; sidebar gating; verify; commit, push (lawsboi done).

### Task 7: Admin — Organizations page

**Files:**
- Create: `src/app/[lang]/(admin)/organizations/page.tsx` (follow the admin route layout), `src/components/admin/orgs/*`
- Modify: `src/components/admin/AdminSidebar.tsx`, admin dictionaries, admin API client/actions (follow `users-actions.ts` / payments patterns: `getAdmin(...)` first)
- Test: build + tsc + lint

**Interfaces:**
- Consumes: Task 4 admin endpoints.
- Produces: a desktop table of organizations (name, status chip, active-until, this month's usage vs pools, users, contact) with search; a create/edit dialog (names en/bn, contact email, IP ranges as a one-per-line textarea with inline validation messages from the API, pools, active-until date, status, notes); a detail drawer (`SideSheet`, like UserDetails) with usage meters and the invoice list plus an "Add invoice" form. Read the admin `CLAUDE.md` conventions first.
- [ ] Steps: actions; table; dialog; drawer + invoices; verify; commit, push (lawsboi-admin done).

## Rollout

1. Migration `_700` applies from the branch (additive; old API ignores it).
2. Merge + deploy API → reader → admin.
3. Owner creates the first organization in admin with the university's real IP ranges; hand-test from a campus IP (or temporarily add the owner's own IP range to a test org, then remove it).
