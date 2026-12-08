# Billing: plans, checkout, subscriptions, payments

Money in taka integers; dates ISO; ids `PAY-000001`, `SUB-000001`. Enums are camelCase in JSON (`pastDue`, `notFound`).

## Shapes

```ts
Plan = { id, name: {en,bn}, description: {en,bn}, price: { monthly, yearly: number|null }, cycles: ("monthly"|"yearly")[],
         features: {en,bn}[], active, isDefault, icon: "gift"|"cap"|"crown"|"layers", subscribers, yearlySubscribers, created }
Subscription = { id, plan, cycle, amount, status: "active"|"pastDue"|"canceled", started, renews: string|null, autoRenew, canceledAt }
Payment = { id, subscriptionId, plan, cycle, amount, method: "bkash"|"nagad", trxId, status: "verified"|"awaiting"|"rejected"|"refunded",
            reason: "notFound"|"amount"|"duplicate"|null, submitted, reviewed, refunded }
Wallet = { method, number, type: "personal"|"merchant", name, enabled }
AdminUser = { id: "USR-10047", name: {en,bn}, email, plan, cycle, role: "reader", active, joined, lastActive }
```

## Reader / public

| Method | Path | Auth | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET | `/billing/plans` | none | | `{ plans: (Plan & { excluded: [{ key, label }] })[] (active, without subscriber counts), matrix: [{ key, label: {en,bn}, free, researcher, professional }] }` — `excluded` lists the matrix rows that are `false` for the plan; `Plan.popular` is the "Most popular" mark (one plan at most); matrix cells are `true/false`, `"limited"`, `"unlimited"` or a number, one row per pricing-page feature in order |
| GET | `/billing/accounts` | none | | `{ accounts: Wallet[] }` (enabled only) |
| POST | `/billing/checkout` | reader | `{ plan, cycle, method, trxId }` | 201 `{ payment: Payment }` (status `awaiting`). 400 `details.trxId: "shape"` (bKash 10 chars, Nagad 8), `details.plan/cycle/method: "unavailable"`; 409 `details.trxId: "duplicate"` or `"pending"` (one awaiting payment at a time) |
| GET | `/billing/subscription` | reader | | `{ plan, cycle, subscription: Subscription|null, payments: Payment[] }` newest first |
| POST | `/billing/subscription/auto-renew` | reader | `{ autoRenew }` | `{ subscription }`; 404 without an active one |

## Team

| Method | Path | Permission | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET | `/admin/billing/plans` | plans.view | | `{ plans: Plan[] (all, with counts), recurringRevenue, previousRecurringRevenue /* subscriptions running at the end of last month, at what they paid; yearly as a twelfth */, stats: { paidSubscribers, previousActive, renewals: { current, previous } } }` |
| POST | `/admin/billing/plans` | plans.create | `{ id?, name:{en,bn}, description:{en,bn}, price:{monthly, yearly|null}, features:[{en,bn}], icon?, active? }` | 201 `{ plan }`; 409 id taken |
| PATCH | `/admin/billing/plans/:id` | plans.edit | any of the above | `{ plan }` |
| POST | `/admin/billing/plans/:id/activate` `…/deactivate` `…/default` `…/duplicate` | plans.activate | | `{ plan }` (duplicate: 201, inactive copy). 400 when deactivating the default or making an inactive plan default |
| DELETE | `/admin/billing/plans/:id` | plans.delete | | 204; 400 when it has subscribers or is the default |
| GET | `/admin/billing/subscriptions` | plans.view | `q, plan, status, cycle, page, perPage` | `{ subscriptions: (Subscription & { user: AdminUser })[], page, perPage, total }` |
| GET | `/admin/billing/subscriptions/:id` | plans.view | | `{ subscription: Subscription & { user, payments: Payment[] } }` |
| PATCH | `/admin/billing/subscriptions/:id` | plans.renewals | `{ autoRenew }` | `{ subscription }` (audits `subscription.renewOn/Off`) |
| GET | `/admin/billing/payments` | payments.view | `q` (name, email, id, trx), `plan, method, status, month: "YYYY-MM"` or a range `from`/`to: "YYYY-MM"` (both included)`, page, perPage` | `{ payments: (Payment & { user, sms })[], page, perPage, total }`; `sms` is the bKash/Nagad SMS behind it (matched to it, else one with its trx id) or null: `{ id, body, sender, source, method, amount, from, receivedAt, status, linked, amountOk, methodOk }` |
| GET | `/admin/billing/payments/figures` | payments.view | `month?` | `{ month, status: { verified|awaiting|rejected|refunded: { count, amount } }, byMethod: { bkash: { [plan]: {count, amount} }, nagad: {...} }, lastMonth: { verified (count), refunds (amount) }, chart: { months[12], byPlan: { [plan]: number[12] }, refunds: number[12] } }` |
| GET | `/admin/billing/payments/export` | payments.export | same filters | CSV download (audits `payment.export`) |
| GET | `/admin/billing/payments/:id` | payments.view | | `{ payment: Payment & { user } }` |
| POST | `/admin/billing/payments/:id/verify` | payments.verify | | `{ payment }`. Starts the subscription (or extends one on the same plan+cycle from its renewal date), sets the reader's plan. 409 if already reviewed |
| POST | `/admin/billing/payments/:id/reject` | payments.reject | `{ reason: "notFound"|"amount"|"duplicate" }` | `{ payment }`. Verifying and rejecting both email the reader in their language (billing email can't be turned off) |
| PUT | `/admin/billing/plans/:id/popular` | plans.edit | `{ popular }` | `{ plan }` — marking one plan takes the mark off the others; a deactivated plan loses it |
| POST | `/admin/billing/payments/:id/refund` | payments.refund | | `{ payment }`. Cancels its subscription; a reader with no other active one goes back to the default plan. 409 unless verified |

Renewals: `renews` steps a calendar month or year from verification (31 Jan → 28 Feb). Nothing charges automatically — bKash/Nagad are manual — so a lapsed subscription is a product decision for later (a cron that marks `past_due` after `renews` passes).

## Invoices

A verified (or later refunded) payment has an invoice, drawn when it is asked for from the payment's own rows
(`src/modules/billing/invoice.ts`, `src/lib/pdf/invoice.ts`); its number follows the payment's (`PAY-000042` →
`INV-000042`). The verification email carries it as an attachment.

| Route | Who | What |
| --- | --- | --- |
| `GET /billing/payments/:id/invoice?lang=` | reader (own payments) | The PDF; 409 until the payment is verified. |
| `GET /admin/billing/payments/:id/invoice?lang=` | payments.view | The same PDF for the team. |

## Invoices before payment (quotes)

An office asks for an invoice first: the team makes one out to it for a reader's account (`payment_quotes`, `QUO-000001`)
with the plan, cycle, months, seats (team: 2–50) and amount fixed (the plan's price × months × seats unless an agreed
amount is given; not for the students plan). The reader sees it on My plan and pays it there: `POST /billing/checkout`
with `quote` (plan/cycle are taken from the quote). Verifying that payment starts the plan and marks the quote `paid`;
its receipt (`INV-…`) is made out to the same office.

`Quote = { id, plan, cycle, months, seats, amount, billTo: { name, address|null }, note, status: "open"|"paid"|"canceled", awaiting /* a payment for it is being checked */, payment /* PAY-… that paid it */, created }`

| Method | Path | Who | Body / query | Returns |
| --- | --- | --- | --- | --- |
| GET | `/billing/subscription` | reader | | also `quotes: Quote[]` (open ones) |
| GET | `/billing/quotes/:id/pdf` | reader (own) | `lang, inline=1` | the due invoice PDF |
| GET | `/admin/billing/quotes` | payments.view | `status, q, page, perPage` | `{ quotes: (Quote & { user: AdminUser })[], page, perPage, total }` |
| POST | `/admin/billing/quotes/preview?lang=` | payments.verify | as create | the PDF it would be (inline), nothing saved |
| POST | `/admin/billing/quotes` | payments.verify | `{ email, plan, cycle, months?, seats?, amount?, billTo, address?, note? }` | 201 `{ quote }`; 400 `details.email: "unknown"`, `plan`, `seats`, `months`, `amount` |
| GET | `/admin/billing/quotes/:id/pdf` | payments.view | `lang, inline=1` | the PDF |
| POST | `/admin/billing/quotes/:id/cancel` | payments.verify | | `{ quote }`; 409 unless open with nothing being checked |

`GET /admin/billing/payments/:id/invoice` also takes `billTo`, `address` (an office named on the spot) and `inline=1` (preview).

### Upgrade invoices
`POST /admin/billing/quotes` takes `upgrade: true`: the unused part of the reader's running plan (its price per cycle ×
the share left, a month as 30 days, a year as 365) comes off the price (`Quote.credit = { amount, plan, until }`; the PDF
shows it under the subtotal). Verifying that payment starts the new plan afresh. `GET /admin/billing/quotes/credit?email=`
→ `{ current: { plan, cycle, amount, renews, daysLeft, credit } | null }`. The Students plan can be quoted only for a
verified student (`details.plan: "student_unverified"`).

## Student verification

Before the Students plan: the reader sends full name (must match the account name, loosely), university, session, a
university email (`…edu`, `…edu.bd`, `…ac.bd`, `…ac.uk`…) confirmed with a 6-digit code, and a document (`docType`:
`id_card` | `transcript` | `fee_receipt`). The team approves or rejects; no university email → support, and the team
approves by hand (`source: "manual"`). Checkout of `students` answers 403 `details.plan: "student_unverified"` or
`"student_awaiting"` until approved. Outcome: email + bell.

`Verification = { id, status: "awaiting"|"approved"|"rejected", fullName, university, session, uniEmail, uniEmailVerified, docType: "id_card"|"transcript"|"fee_receipt"|"none", hasDocument, source: "checkout"|"self"|"manual", reason: "name_mismatch"|"unclear_document"|"not_student"|"expired"|"other"|null, reasonText: {en,bn}|null, note, submitted, reviewed }`

| Method | Path | Who | Body | Returns |
| --- | --- | --- | --- | --- |
| GET | `/billing/student` | reader | | `{ verification: Verification|null }` (also `student` on `/billing/subscription`) |
| POST | `/billing/student/email-code` | reader | `{ email }` | 202; 400 `details.uniEmail: "not_university"`, 409 `"taken"`, 429 within a minute |
| POST | `/billing/student` | reader | multipart `fullName, university, session, uniEmail, code, docType, document` | 201 `{ verification }`; 400 `details.fullName: "mismatch"`, `uniEmail`, `document: "required"|"type"`, `code: "wrong"|"expired"`; 409 `details.status: "awaiting"|"approved"` |
| GET | `/admin/billing/student-verifications` | payments.view | `status, q, page, perPage` | `{ verifications: (Verification & { nameMatches, user: AdminUser|null })[], awaiting, page, perPage, total }` |
| GET | `/admin/billing/student-verifications/:id/document` | payments.view | | `{ url }` (10 minutes, inline) |
| POST | `…/:id/approve` | payments.verify | `{ note? }` | `{ verification }` |
| POST | `…/:id/reject` | payments.reject | `{ reason, note? }` | `{ verification }` |
| POST | `/admin/billing/student-verifications/manual` | payments.verify | `{ email, university, fullName?, session?, note? }` | 201 `{ verification }`; 400 `details.email: "unknown"`, 409 `"approved"` |
