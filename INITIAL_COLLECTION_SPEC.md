# EventSplit – Initial Collection & Advance Fund Management (Feature Specification)

> Added 2026-12-17. This file is the requirement as given. How it was implemented, and where the
> implementation deliberately differs from the wording below, is recorded in `README.md`
> ("Initial collection and event fund") and `CHECKLIST.md` ("Initial collection and event fund").

Act as a **Senior Full-Stack Developer, Software Architect, Database Engineer, and UI/UX Designer**.

EventSplit is a personal-use travel, trip, tour, function, office outing, bike trip, camping, and event expense
management application. Implement a complete **Initial Collection & Advance Fund Management module** and integrate it
with the existing application: frontend, Supabase schema, migrations, authentication, authorization, business logic,
financial calculations, payment history, event fund management, reports, and testing.

---

## 1. First – Analyze the Existing Project

Before modifying any code:

1. Inspect the complete existing project structure.
2. Identify the current frontend architecture, routing, components, styling, state management, and Supabase integration.
3. Inspect all existing database tables, migrations, relationships, triggers, RLS policies, and Edge Functions.
4. Understand the existing event creation, participant management, expense management, expense splitting, and settlement workflows.
5. Identify reusable components and existing design patterns.
6. Identify any existing financial calculation logic that must be extended.

**Important:**
- Do not create a separate application.
- Do not unnecessarily replace existing functionality.
- Do not duplicate existing database tables or services.
- Do not change the existing theme or unrelated screens.
- Preserve existing data and functionality.
- Extend the current architecture consistently.
- If an existing feature already supports part of this requirement, enhance it instead of implementing a duplicate.

After the analysis, provide a short implementation plan and then proceed with implementation. Do not stop after providing the plan.

---

## 2. Existing Technology Stack

### Frontend
React.js, Vite, JavaScript (not TypeScript), Tailwind CSS, React Router, Supabase JavaScript SDK, React Hook Form,
Zod validation, TanStack Query where appropriate, Recharts for financial charts, Dexie.js / IndexedDB for offline
functionality where needed.

### Backend
Supabase PostgreSQL, Authentication, Storage, Realtime, Edge Functions, PostgreSQL functions / RPC, Row Level Security.

Do not introduce a separate Node.js backend unless the existing architecture already requires one.
Never expose the Supabase service-role key in frontend code.

---

## 3. Feature Overview

When an organizer creates an event, they should be able to configure an initial collection amount for every participant.

Example: Event *Kodaikanal Trip*, 6 participants, initial contribution ₹2,000 per person, expected collection ₹12,000.

The organizer collects money from participants and records each received payment in EventSplit.

The application must track: expected contribution per participant; amount received from each participant; partial
payments; multiple payments from one participant; pending amount; collection completion status; payment method;
payment date; payment reference; payment history; total event fund; money spent from the event fund; remaining event fund.

The collected amount must be treated as an **advance contribution**, not as an expense or income.

---

## 4. Event Creation – Initial Collection Settings

Modify the existing Create Event screen. Add a dedicated section **Initial Collection Settings**:

1. Enable Initial Collection – Toggle / Checkbox.
2. Collection Type: Fixed Amount Per Participant / Custom Amount Per Participant.
3. Default Contribution Amount.
4. Collection Deadline.
5. Currency.
6. Expected Collection Total – automatically calculated.

Expected Collection = Number of Participants × Contribution Per Participant. If custom contribution is selected, allow
the organizer to configure a different expected contribution for each participant.

Requirements:
- Initial collection must be optional. If disabled, existing event creation must work exactly as before.
- Automatically create contribution records for all selected participants.
- When a new participant joins later, automatically create their contribution record using the configured default amount.
- Allow authorized organizers to adjust individual expected contributions.
- Display expected collection before saving the event.
- Validate all amounts.
- Do not automatically mark anyone as paid.

---

## 5. Dedicated Initial Collection Screen

Add a new navigation item **Initial Collection**.

### A. Collection Overview
Cards: Expected Collection, Total Received, Pending Collection, Fully Paid Participants, Partially Paid Participants,
Unpaid Participants. A collection progress bar (e.g. ₹8,500 / ₹12,000 – 70.83% collected). All values come from
database records.

### B. Participant Collection Table
Columns: Participant, Expected, Received, Pending, Status, Action. Features: search, filter (Paid / Partial / Unpaid),
sort (name, amount, status), view individual payment history, record a new payment, adjust expected contribution with
authorization, clear status, responsive mobile layout.

### C. Individual Participant Payment Details
Participant name, expected contribution, total received, remaining, status, complete payment history (date, amount,
method, reference). Every payment is stored as an independent transaction; never overwrite a previous payment.

---

## 6. Record Collection Payment

Fields: participant, expected amount, previously received, remaining amount, amount received now, payment method
(Cash, UPI, Bank Transfer, Other), payment date, transaction reference (optional), notes (optional), receipt attachment (optional).

After saving: create a new payment record; update collection totals, the participant's received amount, remaining
amount and status (UNPAID / PARTIALLY_PAID / PAID); update the event fund balance; record who entered the payment;
refresh related dashboard data.

Validation: amount > 0; prevent unauthorized users; prevent accidental overpayment unless explicitly allowed by a
separate authorized workflow; a normal entry must not silently exceed the remaining contribution; prevent duplicate
submissions; use an atomic server-side function; never rely only on frontend validation.

---

## 7. Quick Collection Entry – Bulk Payment Recording

Enter amounts for many participants on one screen: all participants with expected and previously received amounts,
an editable *Receive now* per participant, one shared payment method and date, optional per-participant reference or
note, the total being recorded and the number of participants paying, save all together. Use a secure transactional
bulk process; if one payment fails give clear per-participant results; retries must not create duplicates.

---

## 8. Event Fund Management

The initial collection creates an event fund. Display: total collections received, total fund expenses, total refunds,
adjustments, current fund balance, and the complete fund transaction history (Date, Transaction, Description, Money In,
Money Out, Balance). The running balance is calculated from persisted transactions. The frontend must not manipulate
the fund balance.

---

## 9. Integrate Event Fund with Expense Management

Add a payment source to Add Expense — **Who paid for this expense?** — Event Fund or Personal Payment.

- **Event Fund:** paid from the collected money; create an outgoing fund transaction linked to the expense; decrease the
  fund; do not credit any participant as payer.
- **Personal Payment:** select the participant who paid; include it in their balance; do not decrease the fund.
- Preserve multiple payers. Support mixed payments (e.g. ₹1,000 from the fund + ₹500 paid by Ajith). Payment
  allocations must equal the expense amount.

**Critical rule:** never count the same expense twice. The split determines each participant's share; the payment
source determines who funded it. Keep these separate.

---

## 10. Expense Splitting Integration

Preserve equal, custom, percentage, weighted and selected-participant splits. Fund-paid expenses still assign each
participant their share. Do not treat the event fund as a participant. Splits total the expense exactly; no rounding
loss; integer paise / exact decimals; NUMERIC in PostgreSQL.

---

## 11. Final Settlement Integration

The settlement engine must account for initial contributions, personal expense payments, expense shares, refunds,
remaining event fund, fund adjustments and settlement payments already made.

Member position = Initial Contributions + Personal Expense Payments − Expense Shares − Refunds ± explicit adjustments.

The event fund is a separate account / counterparty in the settlement engine; do not use a member-only algorithm that
ignores pooled cash.

Final settlement screen: total event cost, total initial collection, total direct personal payments, total fund
spending, remaining fund, each participant's contribution, share, net balance, amount to receive or pay, suggested
settlements and refund recommendations. The organizer can review, approve suggestions, record payments, record
refunds, reconcile the remaining fund and close the event after reconciliation. Unused money must be refunded, carried
forward or allocated by a documented adjustment — never treated as profit.

---

## 12. Refund and Payment Reversal

**Refund** (authorized organizer): participant, amount, date, method, reference, notes. Reduces the fund, reduces the
participant's advance credit, creates a permanent record, appears in the participant's history.

**Reversal** of an incorrectly entered collection payment: authorized users only, reason required, auditable reversal
transaction, original preserved, totals and status recalculated, never silently delete financial records.

---

## 13. Database Design (adapt to the existing schema)

Suggested tables: `event_collection_settings`, `member_contributions` (unique event + member), `collection_payments`
(independent rows, RECEIVED / REVERSED, idempotency key), `event_funds` (one per event and currency),
`fund_transactions` (COLLECTION, EXPENSE, REFUND, ADJUSTMENT, REVERSAL; IN / OUT; idempotency key).

UUID ids, TIMESTAMPTZ audit timestamps, NUMERIC money, constraints for integrity, indexes on event, member, payment
date and foreign keys, unique idempotency keys so retries cannot duplicate, and the acting user stored on every
financial action. Adapt names and relationships to the existing schema rather than duplicating tables.

---

## 14. Server-side Operations

Setup collection, create / update member contribution, record payment, record bulk collection, reverse payment, record
refund, collection summary, member payment history, fund summary, reconcile fund, close collection; extend expense and
settlement functions. Financial operations are atomic (validate membership and permission → validate amounts → insert
payment → insert fund transaction → derive status → return the result, all or nothing). No sequences of independent
frontend writes for financial operations.

---

## 15. Authentication, Roles and RLS

- **Organizer:** configure collection, view everything, record single and bulk payments, adjust expected amounts,
  refunds, reversals, reconcile, close collection, approve final settlement.
- **Admin:** view collection details, record payments if authorized, manage permitted collection operations, view history.
- **Participant:** view own contribution and history and the permitted event summary; cannot record payments for
  others, change expected amounts or reverse transactions.

RLS on every relevant table: membership checks, role checks, no cross-event access, no permissive placeholder
policies, no recursion, SECURITY DEFINER only where needed with a fixed search_path, never trust client-supplied roles
or member ids.

---

## 16. UI/UX

Follow the existing design system (indigo / violet, success #10B981, danger #EF4444); do not change the theme. Event
navigation includes Initial Collection. Every screen handles loading, empty, error, success, permission denied,
offline, no participants, no collection configured, fully collected, partially collected, unpaid participants and
closed collection. Confirmation dialogs for financial actions; no browser alert() / confirm().

---

## 17. Payment History and Audit Log

For every financial operation store the user, event, participant, amount, date and time, method, reference, original
transaction, reversal or refund relationship and reason. Never delete historical financial transactions as a normal
correction. Add the actions to the activity log.

---

## 18. PWA and Offline

Preserve the PWA. Offline drafts in IndexedDB/Dexie, visibly pending synchronization, synced on reconnect with
idempotency keys. **Never show an offline payment as received until the server records it.** A failed sync keeps the
draft for a safe retry without duplication.

---

## 19. Reports and Exports

- **Collection report:** expected, received, pending, participant-wise, payment methods, dates.
- **Event fund report:** opening balance, collections, fund expenses, refunds, adjustments, closing balance.
- **Participant financial statement:** expected contribution, payments, refunds, expense share, personal payments, net balance.

Use the existing PDF and Excel exports with correct currency formatting.

---

## 20. Financial Integrity – Non-Negotiable Rules

1. Initial collection is an advance contribution, not an expense.
2. Every payment has its own record.
3. Partial payments are supported.
4. Payment history is never overwritten.
5. Reversals preserve the original transaction.
6. Refunds are recorded independently.
7. Event fund and personal payments are distinguished.
8. An expense is never counted twice.
9. Expense shares total exactly the expense amount in minor units.
10. Fund spending cannot exceed the available balance unless an explicitly authorized overdraft/adjustment policy exists.
11. A contribution cannot be marked paid without a recorded payment.
12. Closing an event requires fund reconciliation.
13. Unused fund money is refunded, carried forward or allocated explicitly.
14. All financial operations are atomic.
15. Every operation is auditable.
16. Different currencies are never combined in one balance.
17. No JavaScript floating-point arithmetic for money.
18. Client-provided totals or balances are never trusted.
19. Participants cannot see other participants' private payment references or receipts.
20. Retried requests never create duplicate payments.

---

## 21. Test Scenarios

1. Normal collection: 6 × ₹2,000 → expected ₹12,000; six payments → received ₹12,000, pending ₹0.
2. Partial: ₹500 + ₹1,000 → received ₹1,500, pending ₹500; final ₹500 → PAID.
3. Bulk: several payments stored independently; total correct; retry creates no duplicates.
4. Fund expense: collect ₹12,000, hotel ₹6,000 from the fund → fund ₹6,000; expense counted once.
5. Personal expense: ₹3,000 paid by Ajith → fund unchanged; Ajith credited.
6. Refund: contribution then partial refund → fund and member credit adjusted.
7. Reversal with reason → original stays in history, reversal recorded, totals recalculated.
8. Final settlement: contributions + expenses + personal payments + unused fund → member balances, fund balance,
   reconciliation correct; nothing counted twice.
9. Security: no cross-event access; participants cannot modify financial records; unauthorized users cannot record or
   reverse; RLS blocks direct requests.
10. Offline: queued payment is not shown as confirmed; reconnect syncs; exactly one payment created.

Run the automated tests, migrations, lint and build; fix all errors introduced.

---

## 22. Implementation Order

1. Analysis and plan · 2. Database (tables, constraints, RLS, functions) · 3. Event creation settings and contribution
records · 4. Collection management (overview, status, single entry, quick bulk entry, history) · 5. Event fund ·
6. Expense integration · 7. Final settlement (calculations, reconciliation, refunds, closing) · 8. Reports, exports,
offline-safe drafts · 9. Testing and final review.

## 23. Final Deliverables

Summary; folder structure; new and modified files; migrations; Edge Functions; relationships; financial calculation
explanation; RLS and authorization; environment variables; deployment and migration instructions; test results;
remaining limitations. Do not claim a feature is complete unless implemented and tested. No placeholder buttons, mock
production data or incomplete database operations.
