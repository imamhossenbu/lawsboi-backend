# Phase 2 — Team plan + pricing page rework. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Team plan sellable end-to-end (seat checkout, member invites, member entitlements, admin visibility) and rework the pricing page into four equal cards plus a University contact banner with richer feature lists.

**Architecture:** The `team` plan becomes a normal sellable plan row; a payment carries a seat count, verification creates/updates a `team_groups` row tied to the subscription, and `entitlementsOf` resolves active group members to the team plan's limits — so questions, PDFs, reading and `/me/limits` all follow with no further gating changes. Reader gets a seat picker at checkout and a Team section on the plan page; admin shows seats and group membership read-only.

**Tech Stack:** Express + Supabase (lawsboi-api, vitest), Next.js reader (lawsboi), Next.js admin (lawsboi-admin, desktop-only). Bilingual en/bn everywhere a reader sees text.

**Spec:** `docs/superpowers/specs/2026-11-28-pricing-plans-design.md` (see "Pricing page presentation" section for Phase 2 calls).

## Global Constraints

- Backend/business logic only in lawsboi-api; the Next.js apps call it.
- Migrations apply with `npm run db:migrate` (NOT `db:push`); the dev database IS production — migrations must be additive and safe on live data.
- Team price: **249৳ per person per month**, seats **2–5**, owner occupies one seat (members ≤ seats−1). Monthly only (no yearly price).
- A member with their own paid plan uses their own plan; team applies only while their own plan is free (price_monthly = 0).
- One active/invited membership per user; a group owner cannot be a member anywhere.
- Accept requires the signed-in user's email to equal the invited email (case-insensitive).
- All reader-facing copy en + bn; admin stays desktop-only.
- Work on branch `feature/team-plan` in each repo; commit and push after every task (new branch, never main).
- Do not stop the API dev server on port 4000.

## Review Focus

- A team payment verified via the SMS auto-verify path must still create the group — pinned in Task 3 (group creation lives inside `verifyPayment`, test drives `verifyPayment` directly).
- The hour the owner's subscription expires, a member's entitlements must fall back to their own plan — pinned in Task 4 (entitlements test with an expired subscription).
- An invite when the group is full (active+invited = seats−1) must 409 — pinned in Task 5.
- A renewal that pays for fewer seats than current members must not auto-remove anyone, but must block further invites — pinned in Tasks 3 and 5.
- Accepting an invite while already an active member elsewhere must 409 and leave both groups unchanged — pinned in Task 5.

---

### Task 1: Migration — team plan row, group tables, seats, richer features

**Files:**
- Create: `supabase/migrations/20261128_600_team.sql`
- Test: `tests/team-plan.test.ts` (new)

**Interfaces:**
- Produces: `plans` row `team` (kind `team`, price_monthly 249, price_yearly null, daily_questions 50, daily_pdfs 5, monthly_case_allowance null, active, icon `layers`, sort after pro); columns `payments.seats int null`, `subscriptions.seats int null`; tables `team_groups`, `team_group_members`.

- [ ] **Step 1: Write the migration.** In one SQL file:
  - `alter table payments add column if not exists seats int;` same for `subscriptions`.
  - `create table if not exists team_groups (id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles(id), seats int not null, subscription_id uuid not null references subscriptions(id), created_at timestamptz not null default now()); create unique index if not exists team_groups_owner on team_groups(owner_id);`
  - `create table if not exists team_group_members (id uuid primary key default gen_random_uuid(), group_id uuid not null references team_groups(id) on delete cascade, user_id uuid references profiles(id), invited_email text not null, token text not null unique, status text not null default 'invited' check (status in ('invited','active')), invited_at timestamptz not null default now(), joined_at timestamptz);` plus `create unique index ... team_members_user on team_group_members(user_id) where user_id is not null;` and `unique(group_id, invited_email)`.
  - Upsert the `team` plan row (insert ... on conflict (id) do update), **`active = false`** — the shared database IS production, so the plan must stay invisible until all three apps deploy; the Rollout section flips it live. En name "Team", bn "টিম", descriptions (en: "For chambers and small firms: one payment, up to 5 members, everyone at Pro limits." / bn equivalent), limits above, `features` lines (en+bn): everything in Pro · up to 5 members, one payment · owner adds and removes members · each member gets 50 questions & 5 PDFs a day.
  - Enrich `features` on `free`, `students`, `pro` rows (update ... set features = ...): Free: all laws / 5 questions a day / 3 cases a month / 5 saved items. Students: all laws & international cases / any 100 national cases a month / 20 questions a day / 2 PDF downloads a day / unlimited saved items. Pro: all laws and judgments / 50 questions a day / 5 PDF downloads a day / unlimited saved items / advanced search & filters / case analysis & comparison (AI) / priority support. All lines en+bn.
  - Fill-only `feature_matrix` (site_settings): for each row, set `"team"` to the row's `"pro"` value where `team` is absent (same jsonb technique as `20261128_300`).
  - Fill-only `feature_flags.allowance` / plan entries: copy `pro`'s entry to `team` where absent (same technique as `20261128_400`).
- [ ] **Step 2: Apply it:** `npm run db:migrate`. Expected: applies cleanly.
- [ ] **Step 3: Write the failing test** `tests/team-plan.test.ts`: read the `plans` row `team` directly from the database (the plan is `active=false`, so the public listing hides it): `kind: "team"`, `price_monthly: 249`, `price_yearly: null`, `daily_questions: 50`, `daily_pdfs: 5`, `monthly_case_allowance: null`, non-empty `features`, `active: false`; and `pro`'s `features` has ≥ 6 lines. Tests that need a sellable team plan (later tasks) flip `active` for the test's own plan-row copies or use the row as-is — `assertSellable` rejects inactive plans, so Tasks 2–4's checkout tests temporarily set `active=true` in their setup and restore it in teardown (minutes-long window on the shared db, accepted).
- [ ] **Step 4: Run it:** `npx vitest run tests/team-plan.test.ts`. Expected: PASS (migration already applied; if it fails, the migration is wrong — fix the SQL, not the test).
- [ ] **Step 5: Commit** migration + test.

### Task 2: API — seat checkout

**Files:**
- Modify: `src/modules/billing/shared.ts`, `src/modules/billing/service.ts:51-78`, `src/modules/billing/router.ts:36-65`
- Test: `tests/team-checkout.test.ts` (new)

**Interfaces:**
- Consumes: `plans.kind`, `payments.seats` from Task 1.
- Produces: `CheckoutInput` gains `seats?: number`; `submitPayment` writes `seats` and `amount = seats × priceOf(plan, cycle)` for team plans; `paymentOf` gains `seats: p.seats ?? null`; checkout schema gains `seats: z.coerce.number().int().min(2).max(5).optional()` (coerce: multipart sends strings).

- [ ] **Step 1: Write the failing tests** in `tests/team-checkout.test.ts` (use `tests/billing.helpers.ts` patterns):
  - team checkout with `seats: 3` → 201, payment `amount === 3 * 249`, `seats === 3`.
  - team checkout without `seats` → 400 with `details.seats`.
  - `seats` sent on a non-team plan (e.g. `pro`) → 400 with `details.seats`.
  - seats 1 and 6 → 400.
- [ ] **Step 2: Run to verify failures:** `npx vitest run tests/team-checkout.test.ts`.
- [ ] **Step 3: Implement.** In `submitPayment`, after `assertSellable`: if `plan.kind === "team"` require `input.seats` (else `badRequest(..., { seats: "required" })`); if not team and seats present, `badRequest(..., { seats: "unexpected" })`; insert row with `seats` and the multiplied amount. Router passes `seats` through.
- [ ] **Step 4: Run tests:** PASS. Also `npx vitest run tests/billing.test.ts` solo to confirm no regression.
- [ ] **Step 5: Commit.**

### Task 3: API — verification creates the group; entitlements resolve members

**Files:**
- Create: `src/modules/billing/team.ts`
- Modify: `src/modules/billing/service.ts:93-122` (verifyPayment), `src/lib/entitlements.ts`, `src/modules/library/router.ts:52` area (savedAllowance call site)
- Test: `tests/team-group.test.ts` (new)

**Interfaces:**
- Consumes: Task 1 tables; Task 2 `payments.seats`.
- Produces in `team.ts`:
  - `ensureTeamGroup(payment: PaymentRow, subscription: SubscriptionRow): Promise<void>` — upsert on `owner_id`: create `{ owner_id: payment.user_id, seats: payment.seats!, subscription_id: subscription.id }` or update `seats` + `subscription_id`. Copies `seats` onto the subscription row.
  - `activeTeamPlanOf(userId: string): Promise<string | null>` — the group's subscription `plan_id` when the user has a `status='active'` membership whose group's subscription has `status='active'`, else null. One query with joins.
- `verifyPayment`: after the subscription upsert and before the profiles update, `if ((await findPlan(payment.plan_id)).kind === "team") await ensureTeamGroup(payment, subscription);` — fetch the plan once, reuse.
- `entitlementsOf` order: staff → own plan when `price_monthly > 0` → team membership (`activeTeamPlanOf`; fetch that plan's PLAN columns, `shape(plan, true)`) → own (free) plan.
- `libraryRouter` `/saved`: `savedAllowance((await entitlementsOf(me.id)).planId)` so an active member gets the team allowance.

- [ ] **Step 1: Write the failing tests** `tests/team-group.test.ts`:
  - `verifyPayment` on a seats-3 team payment creates a `team_groups` row (owner, seats 3, subscription_id) and sets `subscriptions.seats = 3`.
  - a second verified team payment (renewal) with seats 2 updates the same group to seats 2 (no second row).
  - `entitlementsOf(member)` where member has an `active` membership and a free own plan → `{ planId: "team", kind: "team", dailyQuestions: 50, dailyPdfs: 5, paid: true }`.
  - same member after the group's subscription status is set `expired` → free plan shape.
  - a member whose own plan is `pro` (own active sub) → pro shape (own plan wins).
- [ ] **Step 2: Run to verify failures.**
- [ ] **Step 3: Implement** per the interfaces above.
- [ ] **Step 4: Run** the new file + `tests/billing-unit.test.ts` + `tests/me-limits.test.ts` (if present) solo. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 4: API — team endpoints and invite mail

**Files:**
- Modify: `src/modules/billing/team.ts`, `src/modules/billing/router.ts`
- Create: `src/lib/mail/templates/team.ts`
- Test: `tests/team-members.test.ts` (new)

**Interfaces:**
- Consumes: Task 3 `team.ts`.
- Produces routes (all `requireReader`, mounted in `billingRouter` under `/team`):
  - `GET /billing/team` → `{ team: null }` or `{ team: { role: "owner" | "member", name: ownerName, seats, renewsAt, members: [{ id, email, name | null, status: "invited" | "active", joinedAt }] } }`. Members see the list too, but `role: "member"`; `id` is the membership row id. Returns the team only while the group's subscription is active.
  - `POST /billing/team/invites` body `{ email }` (zod email, lowercased) — owner only (403 otherwise); 409 `{ seats: "full" }` when active+invited ≥ seats−1; 409 when the email is already invited/active in this group, is the owner's own email, or belongs to a user already active in another group. Creates the row with `token = crypto.randomUUID()`, sends the invite mail, returns the member row. Inviting an address with no account yet is allowed.
  - `DELETE /billing/team/members/:id` — owner only; deletes the membership row (invited or active). 404 when not in the owner's group.
  - `POST /billing/team/accept` body `{ token }` — signed-in; 404 unknown token; 409 `{ email: "mismatch" }` when `req.reader.email` ≠ invited_email (case-insensitive); 409 when already active in any group; 410 when the group's subscription is no longer active. Sets `user_id`, `status: 'active'`, `joined_at`.
- Mail: `teamInviteMail({ ownerName, url }, lang)` in `templates/team.ts`, both langs, following `templates/subscription.ts` shape; url `${env.READER_URL}/${lang ?? "bn"}/dashboard/plan?team=<token>`. Mail goes to the invited email; lang defaults to the invitee's profile lang when an account exists, else the owner's.

- [ ] **Step 1: Write the failing tests** covering: owner invites → 201 and row invited; full group → 409 seats full; member accepts with matching email → active, `entitlementsOf` flips to team; accept with mismatched email → 409; accept while active elsewhere → 409; owner removes a member → entitlements fall back; non-owner POST invites → 403; GET as owner and as member shows the list with roles.
- [ ] **Step 2: Run to verify failures.**
- [ ] **Step 3: Implement.** Keep all group logic in `team.ts`; router stays thin like the rest of `billing/router.ts`.
- [ ] **Step 4: Run the file solo.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: API — admin surfaces seats and team

**Files:**
- Modify: `src/modules/admin/billing/router.ts`, `src/modules/admin/users/router.ts`
- Test: `tests/admin-team.test.ts` (new)

**Interfaces:**
- Consumes: `paymentOf` already carries `seats` (Task 2); `team.ts` queries (Task 3/4).
- Produces: admin user detail (`GET /admin/users/:id` payload) gains `team: null | { role: "owner" | "member", seats, members: [{ email, name | null, status }] }` built from `team_groups`/`team_group_members` (active subscription or not — admin sees it regardless, with the subscription's status). Admin subscription payloads gain `seats`.

- [ ] **Step 1: Write the failing tests:** admin user detail of a team owner shows `team.role === "owner"` with the member list; of an active member shows `role === "member"`; a verified team payment in admin payments carries `seats`.
- [ ] **Step 2: Run to verify failures.**
- [ ] **Step 3: Implement.** Export a `adminTeamOf(userId)` helper from `team.ts` rather than duplicating joins in the admin router.
- [ ] **Step 4: Run the file solo; also `tests/admin-billing.test.ts` solo if present.** Expected: PASS.
- [ ] **Step 5: Commit, push branch `feature/team-plan` (lawsboi-api done).**

### Task 6: Reader — seat picker at checkout

**Files:**
- Modify: `src/lib/api/billing.ts` (lawsboi), `src/components/billing/Checkout.tsx`, `src/i18n/dictionaries/en.ts`, `src/i18n/dictionaries/bn.ts`
- Test: `npm run build` + existing checkout flow by hand against the local API

**Interfaces:**
- Consumes: plan `kind` from GET /billing/plans (add `kind: "personal" | "team" | "university"` to the reader's `Plan` type if missing); checkout POST accepts `seats`.
- Produces: when the chosen plan's `kind === "team"`, Checkout shows a seat stepper (2–5, default 2, copy en "Members (including you)" / bn "সদস্য (আপনিসহ)"), the payable total `seats × price` everywhere the amount shows (wallet instructions + submit button), and sends `seats` with the form. Non-team checkouts unchanged.

- [ ] **Step 1: Add `seats` state + stepper UI + multiplied amount in `Checkout.tsx`;** keep the existing multipart submission (append `seats` as a field only for team).
- [ ] **Step 2: Dictionary keys** under `checkout.team`: `seats`, `seatsHint` ("249৳ × N" line), both langs.
- [ ] **Step 3: Verify:** `npm run build` passes; with the local API, a team checkout with 3 seats submits and the payment shows ৳747 on the success screen.
- [ ] **Step 4: Commit.**

### Task 7: Reader — Team page on the dashboard plan area

**Files:**
- Create: `src/components/dashboard/plan/TeamCard.tsx`
- Modify: the plan page component under `src/components/dashboard/plan/` (MyPlan/PlanCard area — follow the existing composition), `src/lib/api/billing.ts`, dictionaries
- Test: `npm run build` + hand-run against local API

**Interfaces:**
- Consumes: `GET /billing/team`, `POST /billing/team/invites`, `DELETE /billing/team/members/:id`, `POST /billing/team/accept` (Task 4 shapes).
- Produces: on `/dashboard/plan`: owners see a Team card (seat usage "N of M seats", member list with status chips invited/active, invite-by-email input, remove buttons with a confirm); members see the card read-only with a "Team" badge and no billing actions on the plan card. A `?team=<token>` query on the plan page triggers the accept call once, then shows success/error toast and refreshes (signed-out users already bounce through login and return with the query intact).

- [ ] **Step 1: Add API client functions** in `src/lib/api/billing.ts`: `getTeam`, `inviteTeamMember(email)`, `removeTeamMember(id)`, `acceptTeamInvite(token)` with typed results.
- [ ] **Step 2: Build `TeamCard.tsx`** and wire it into the plan page when `getTeam()` returns a team. Copy en+bn for: title, seats line, invite placeholder, invite button, invited/active chips, remove confirm, accept success ("You're on <owner>'s team now"), errors (full, mismatch, already in a team).
- [ ] **Step 3: Handle `?team=` accept** in the plan page (client effect, once; strip the param after).
- [ ] **Step 4: Verify:** `npm run build`; hand-run: owner invites a second local account, accept link joins it, member's `/me/limits` shows 50 questions.
- [ ] **Step 5: Commit.**

### Task 8: Reader — pricing page rework (4 cards + University banner + fuller cards)

**Files:**
- Modify: `src/components/pricing/PlanCards.tsx`, `src/components/pricing/FeatureComparison.tsx` (only if the team column needs a label), `src/app/[lang]/(site)/pricing/page.tsx`, dictionaries
- Create: `src/components/pricing/UniversityBanner.tsx`
- Test: `npm run build` + visual hand-check at localhost:3000/bn/pricing

**Interfaces:**
- Consumes: team plan in the catalogue (Task 1), contact email via `getContact()`/`supportEmail` (already imported in the pricing page).
- Produces: the card grid becomes `lg:grid-cols-4` (cards keep `sm:grid-cols-2` stacking on small screens; trim card padding to `sm:p-6` so four fit); a plan with `kind === "team"` renders its price as `249` with suffix en "/ person / month" bn "/ জন / মাস" and its CTA goes to the normal checkout (seat picker from Task 6 takes over); `UniversityBanner` renders below `FeatureComparison`: full-width dark (primary) rounded panel, en title "Campus access for your whole university", price line "2,999৳ / month", one-line pitch (campus wifi + login, shared pools), mail CTA "Contact us" → `mailto:` the support email — all copy en+bn under `pricing.university`.

- [ ] **Step 1: PlanCards grid + per-person price suffix** (`plan.kind === "team"`; add `kind` to the reader Plan type if Task 6 didn't).
- [ ] **Step 2: `UniversityBanner.tsx`** + mount in `pricing/page.tsx` with the contact email prop.
- [ ] **Step 3: Dictionary keys** `pricing.perPersonMonth`, `pricing.university.{title,pitch,price,cta}`, both langs.
- [ ] **Step 4: Verify:** `npm run build`; at `/bn/pricing` four cards render in one row at desktop width, Team shows ৳249 / জন / মাস, banner shows below the comparison, nothing overflows at 360px width.
- [ ] **Step 5: Commit, push branch (lawsboi done).**

### Task 9: Admin — seats on payments, team on the user page

**Files:**
- Modify: payment detail component under `src/components/admin/payments/` (TransactionDetails), user detail under `src/components/admin/users/`
- Test: `npm run build` + hand-check against local API

**Interfaces:**
- Consumes: `seats` on admin payment payloads, `team` on the admin user detail (Task 5 shapes).

- [ ] **Step 1: Payment detail:** when `payment.seats`, show a "Seats" line ("3 × ৳249") next to the amount.
- [ ] **Step 2: User detail:** when `user.team`, show a Team panel: role, seats, member list (email, name, status chip). Read-only. Desktop-only layout as the rest of the admin.
- [ ] **Step 3: Verify:** `npm run build`; open the hand-created team owner from Task 7's run and see the panel.
- [ ] **Step 4: Commit, push branch (lawsboi-admin done).**

## Rollout

The `team` plan row ships `active=false` because the shared database is production. After all nine tasks pass final review:

1. Merge and deploy lawsboi-api, then lawsboi (reader), then lawsboi-admin — the usual order.
2. Only then flip the plan live: `update plans set active = true where id = 'team';` (or the admin Plans page). The four-card pricing page and Team checkout appear at that moment, fully working.
3. Hand-test list for the owner: a 3-seat team checkout; verify in admin and see the seats line; invite a second account, accept from the mail link, check the member's `/me/limits` shows 50/5; remove the member and watch limits fall back.
