# EventSplit – Mobile-First UI Simplification and Core Workflow Specification

## 1. Project Objective

Redesign the existing **EventSplit** application into a clean, practical, mobile-first event expense management app.

The application must focus on five core activities:

1. Create and manage events.
2. Add and manage participants.
3. Record and manage collections.
4. Record and manage expenses.
5. Review financial records and split expenses among participants.

The main user workflow is:

**Create Event → Add Participants → Record Collections → Record Expenses → Review Records → Split Expenses**

This is an update to the existing project, not a new application. Inspect the current source code, routes, components, Supabase schema, policies, and financial logic before implementation.

### Non-negotiable implementation rules

- Preserve existing working features, records, and integrations.
- Reuse existing tables, services, and components wherever possible.
- Do not create duplicate database tables or parallel business logic.
- Remove unnecessary frontend sections and navigation items, not backend functionality required for correctness.
- Do not use mock data as production data.
- Do not leave decorative or non-functional buttons.
- Do not claim a feature is complete until it has been implemented and tested.
- Keep the existing EventSplit brand identity unless a small adjustment is needed for consistency.

---

## 2. Application Structure and User Flow

The application has two main levels.

### A. Main Events Landing Page

The first page after authentication.

It contains:
- A simple welcome/header area.
- A **Create Event** action.
- Four compact overall event statistics.
- A **My Events** section with event cards.

### B. Individual Event Workspace

Opening an event takes the user into that event's workspace.

It contains:
- Event-specific header and details.
- Five core modules.
- Mobile bottom navigation.
- Event settings in a secondary menu.

```text
EventSplit
│
├── Main Events Landing Page
│   ├── Create Event
│   ├── Total Events
│   ├── Active Events
│   ├── Upcoming Events
│   ├── Completed Events
│   └── My Events
│       └── Select Event
│
└── Individual Event Workspace
    ├── Overview
    ├── Participants
    ├── Collections
    ├── Expenses
    └── Split
```

Do not add a separate event-list page as a required intermediate step.

---

## 3. Main Events Landing Page

Keep this page simple and uncluttered.

### Header

Display:
- EventSplit logo/name.
- Short welcome message.
- **+ Create Event** button.

### Overall statistics

Show only four primary cards:

| Card | Meaning |
|---|---|
| Total Events | All events the signed-in user is authorized to access |
| Active | Events currently in progress |
| Upcoming | Events whose start date is in the future |
| Completed | Events marked completed |

Use compact cards inspired by the supplied reference:
- Light background.
- Subtle border and shadow.
- Rounded corners.
- Small icon in a soft icon container.
- Clear label and prominent number.
- Consistent heights and spacing.

### My Events

Display event cards directly below the statistics.

Each card should show:
- Event name.
- Event type.
- Location, when provided.
- Start and end dates.
- Participant count.
- Event status.
- Cover image, if available.

Interactions:
- The whole card or a clear **Open Event** action opens the event workspace.
- Search by event name or location.
- Filter by All, Upcoming, Active, and Completed.
- Provide a useful empty state when no events exist.
- Keep event cards readable and easy to tap on mobile.

Do not add large analytics charts, detailed transaction tables, or excessive financial cards to this landing page.

---

## 4. Event Workspace – Mobile Navigation

The event workspace is the primary working area.

### Five primary destinations

1. Overview
2. Participants
3. Collections
4. Expenses
5. Split

### Required mobile bottom navigation

On mobile, display a persistent bottom navigation bar with exactly these five destinations:

| Position | Label | Suggested icon | Route purpose |
|---|---|---|---|
| 1 | Overview | Layout dashboard | Event summary |
| 2 | Members | Users | Participant management |
| 3 | Collections | Wallet / hand coins | Collection entry and records |
| 4 | Expenses | Receipt | Expense entry and records |
| 5 | Split | Calculator | Final expense splitting |

#### Bottom navigation behaviour

- Keep the bar visible throughout the event workspace on mobile.
- Highlight the currently selected destination clearly.
- Use icon and short text label together.
- Make each item comfortably touchable; target at least 44–48 CSS pixels for the interactive area.
- Respect iOS and Android safe-area insets.
- Add enough bottom padding to page content so the navigation never covers the last row, button, or form field.
- Keep labels readable and avoid tiny icons.
- Do not place secondary settings or logout actions in this five-item bar.
- Preserve navigation state and the selected event ID when switching tabs.
- Use accessible labels and visible focus states.
- Do not let the bottom bar cover modal actions, keyboards, or important form controls.

On tablet and desktop, the same five destinations may be displayed in a compact sidebar or top navigation. Keep the information architecture consistent across screen sizes.

### Secondary event menu

Place less frequently used actions in a simple event menu:
- Edit event details.
- Event settings.
- Return to My Events.
- Other existing administrative actions that are still required.

Do not add separate sidebar destinations for reports, activity dashboards, advanced analytics, or fund management unless an existing essential workflow genuinely requires them. Keep necessary supporting information within the relevant core module.

---

## 5. Module 1 – Event Management

### Create Event

Provide a short, mobile-friendly form with:

- Event name (required).
- Event type (required).
- Location (optional).
- Start date (required).
- End date (optional or required according to existing rules).
- Description (optional).
- Cover image (optional).
- Currency (required; use the event's currency consistently).

Suggested event types:
- Trip.
- Tour.
- Function.
- Office event.
- Bike trip.
- Camping.
- Other.

### After creation

- Save the event using the existing Supabase data model.
- Navigate to the newly created event workspace.
- Show a clear next step to add participants.
- Do not create duplicate event or membership records.

### Manage Event

Authorized users can:
- View event details.
- Edit event name, type, dates, location, description, and cover image.
- Close or mark an event completed, subject to existing rules.
- Return to the main events page.

Confirm potentially destructive actions. Preserve financial history when an event is closed or archived.

---

## 6. Module 2 – Participant Management

### Add Participant

Fields:
- Participant name (required).
- Mobile number (optional).
- Email (optional).
- Notes (optional).

Support:
- Add one participant.
- Add multiple participants efficiently.
- Edit participant details.
- View participant details.
- Deactivate/remove a participant where permitted.

Manual entry must always be available. If browser Contact Picker support exists, it may be offered as an optional shortcut; do not make it a requirement.

### Participant list

Use mobile-friendly participant cards. Display:
- Name and initials/avatar.
- Contact detail when available.
- Collection status.
- Total amount contributed.
- Expense share and balance when calculated.

Provide:
- Search.
- Add participant action.
- Edit action.
- Participant detail view.

### Participant detail

Show:
- Participant information.
- Individual collection payment history.
- Total contributed.
- Relevant personal expense payments.
- Calculated expense share.
- Current balance, once splitting is available.

### Data integrity

- Avoid accidental duplicate participants.
- Preserve financial history when a participant is deactivated or leaves.
- Do not delete contribution, expense, or settlement records when removing a participant.
- Enforce event-role permissions.

---

## 7. Module 3 – Collection Management

Collections are advance contributions received from participants. **A collection is not an expense.**

### Collection setup

Allow the organizer to enable an initial collection and choose:

- Fixed amount per participant, or
- Custom expected amount per participant.

Optionally set a collection deadline.

Example:

- Participants: 6
- Expected contribution per person: ₹2,000
- Expected collection: ₹12,000

Calculate the expected total automatically.

### Record a payment

Provide a simple form or bottom sheet with:

- Participant.
- Expected amount.
- Previously received amount.
- Remaining amount.
- Amount received now.
- Payment method.
- Payment date.
- Reference number (optional).
- Notes (optional).

Payment methods:
- Cash.
- UPI.
- Bank transfer.
- Other.

Example:

```text
Participant: Ajith
Expected: ₹2,000
Previously received: ₹500
Remaining: ₹1,500
Received now: ₹1,000
Status after save: Partially paid
```

Support multiple partial payments. Each payment must create a separate transaction record; never overwrite the earlier payment.

### Quick collection entry

Provide an optional bulk-entry screen for recording payments from several participants.

Display participant rows with:
- Participant name.
- Expected amount.
- Previously received.
- Remaining amount.
- Amount received now.

Allow a shared payment date and method, with individual overrides if needed. Show the total before saving.

Bulk submission must be validated and protected against duplicate submission/retry.

### Collection summary

At the top of the Collections screen show only:
- Expected collection.
- Total received.
- Pending amount.

Show a simple progress indicator if useful. Do not clutter this screen with unrelated charts.

---

## 8. Collection Records – Clear Transaction History

Every received payment must be visible as an individual record.

Example:

| Date | Participant | Amount | Method |
|---|---|---:|---|
| 05 Jan | Ajith | ₹500 | Cash |
| 05 Jan | Bala | ₹2,000 | UPI |
| 06 Jan | Ajith | ₹1,000 | UPI |
| 07 Jan | Kumar | ₹500 | Cash |

Do not merge multiple payments from the same participant into one transaction row.

Each record should show:
- Participant.
- Amount.
- Date and time where available.
- Payment method.
- Reference number, if supplied.
- Notes, if supplied.
- Recorded by, if available.

Provide:
- Search by participant.
- Date filter.
- Payment-method filter.
- Individual participant total.
- Paid, partially paid, and pending status.

On mobile, use readable payment cards instead of wide tables. Make the amount prominent and show participant, date, and method nearby.

Incorrect financial entries must be corrected through an auditable reversal or adjustment process. Do not silently delete transactions.

Only confirmed, successfully recorded payments count as received. Offline drafts must be clearly marked as pending sync and excluded from confirmed totals.

---

## 9. Module 4 – Expense Management

### Add Expense

Keep the expense form short and mobile-friendly.

Fields:
- Expense title (required).
- Category (required).
- Amount (required).
- Expense date (required).
- Payment source (required).
- Payer (required for personal payments).
- Notes (optional).
- Receipt attachment (optional).

Suggested categories:
- Food.
- Accommodation.
- Transport.
- Fuel.
- Tickets.
- Shopping.
- Other.

### Payment source

Provide two clear options:

**Event Fund**
- The expense was paid from money collected for the event.

**Personal Payment**
- A participant paid from their own money.

Example:
- Hotel: ₹6,000 – Event Fund.
- Petrol: ₹3,000 – Personal Payment by Ajith.

Preserve support for multiple payers if the existing implementation supports it. Do not force a single-payer model if that would break existing records.

### Manage expenses

Authorized users can:
- Add an expense.
- View expense details.
- Edit an expense.
- Attach or view a receipt.
- Search expenses.
- Filter by category, date, or payment source.

Use confirmation and audit rules for financial corrections.

---

## 10. Expense Records – Clear Expense History

Display every expense as a separate record.

Example:

| Date | Expense | Category | Amount | Payment source |
|---|---|---|---:|---|
| 05 Jan | Hotel | Accommodation | ₹6,000 | Event Fund |
| 06 Jan | Petrol | Fuel | ₹3,000 | Ajith |
| 07 Jan | Food | Food | ₹2,000 | Event Fund |
| 08 Jan | Tickets | Tickets | ₹1,500 | Bala |

At the top, show:
- Total expenses.
- Event-fund expenses.
- Personal payments.

Each expense card should display:
- Title.
- Category.
- Amount.
- Date.
- Payment source.
- Payer, where applicable.
- Receipt indicator, if attached.

Example mobile card:

```text
Hotel Booking                         ₹6,000
Accommodation · 05 Jan
Paid through: Event Fund
View details
```

Do not use wide tables on mobile. Keep expense and collection histories visually distinct so users do not confuse money received with money spent.

---

## 11. Module 5 – Expense Splitting

The Split screen is the final step after participants, collections, and expenses have been entered.

### Supported split methods

At minimum:
1. Equal split.
2. Custom amount split.
3. Percentage split.
4. Split among selected participants.

Do not introduce unnecessary complexity. If additional split methods already exist and work correctly, preserve them.

### Equal split example

- Participants: 4
- Total expense: ₹12,000
- Share per participant: ₹3,000

Show the calculation clearly.

### Accounting rules – critical

Initial collections are advance contributions, not expenses.

The final calculation must account for:
- Each participant's confirmed contributions.
- Each participant's personal expense payments.
- Each participant's allocated expense share.
- Refunds and valid adjustments.
- The event fund as a separate account.
- Remaining event-fund cash.

For a participant, the conceptual net position is:

```text
Net position =
  confirmed contributions
  + personal expense payments
  - allocated expense share
  - refunds paid by that participant
  + refunds received by that participant
```

Use a clearly documented sign convention in the implementation. A positive or negative participant balance must consistently mean receive or pay, respectively, and the UI must label it explicitly.

**Do not use a naive participant-only debtor/creditor calculation when money remains in the event fund.** The event fund is a separate account/counterparty in reconciliation. Otherwise, the app may incorrectly distribute pooled cash or double-count event-fund spending.

### Final split screen

Show:
- Total event expenses.
- Total expense shares allocated.
- Participant-wise contributions.
- Personal payments.
- Amount each participant should pay or receive.
- Remaining event-fund balance.
- Any refund or unresolved amount requiring organizer action.

Example layout:

| Participant | Contributed | Personal paid | Expense share | Net result |
|---|---:|---:|---:|---|
| Ajith | ₹2,000 | ₹2,000 | ₹2,000 | Calculate |
| Bala | ₹2,000 | ₹0 | ₹2,000 | Calculate |
| Arun | ₹2,000 | ₹0 | ₹2,000 | Calculate |
| Kumar | ₹2,000 | ₹0 | ₹2,000 | Calculate |

The displayed values must be calculated from real records. The table above is only a layout example.

Allow the organizer to review the result before confirming final settlement. Handle rounding in paise and ensure allocated shares reconcile exactly to the expense total.

---

## 12. Overview Screen Inside an Event

Keep the event Overview compact.

Display only the information needed to understand progress:
- Event name and dates.
- Participant count.
- Total collected.
- Pending collection.
- Total expenses.
- Remaining event-fund balance, where applicable.
- Shortcuts to Add Participant, Record Collection, and Add Expense.

Do not add large analytics dashboards, multiple charts, detailed reports, or duplicate information from the Collections and Expenses screens.

Provide useful empty-state guidance:
- No participants: “Add participants to get started.”
- No collections: “No collection payments recorded yet.”
- No expenses: “No expenses recorded yet.”
- Not ready to split: “Add participants and expenses to calculate the split.”

---

## 13. Visual Design and Mobile-First Requirements

Mobile usability is the highest design priority. Do not design desktop first and merely shrink it.

Preserve the existing EventSplit brand palette where possible:

- Primary: `#6366F1`
- Secondary: `#4F46E5`
- Dark indigo: `#4338CA`
- Accent violet: `#A855F7`
- Success: `#10B981`
- Danger: `#EF4444`

### Visual direction

- Minimal and professional.
- Clean white or light-neutral surfaces.
- Consistent typography and spacing.
- Subtle borders and shadows.
- Rounded cards and controls.
- Restrained use of color.
- Clear hierarchy for amounts and primary actions.
- Simple, consistent icons.

Avoid:
- Excessive gradients.
- Color noise.
- Decorative sections with no functional purpose.
- Oversized headings.
- Dense tables on mobile.
- Repeated statistics.
- Excessive animations.
- Tiny controls.

### Mobile layout rules

- Use the full available viewport width.
- Use single-column forms.
- Keep labels visible.
- Use appropriate mobile keyboard/input types.
- Make important actions easy to reach.
- Use touch targets of at least 44–48 CSS pixels.
- Prevent horizontal overflow.
- Respect safe-area insets.
- Ensure the bottom navigation does not cover content.
- Use cards for payment, expense, participant, and split records.
- Keep save actions easy to reach without hiding fields behind the keyboard.
- Use clear confirmation dialogs for destructive or financial actions.

### Responsive behaviour

- Mobile: bottom navigation and card-based records.
- Tablet: adaptive navigation and two-column layouts where appropriate.
- Desktop: compact sidebar or top navigation and wider content area.

All layouts must remain usable at narrow mobile widths.

---

## 14. Suggested Routes

Adapt the existing React Router setup. Do not duplicate routes unnecessarily.

```text
/
  Main Events Landing Page

/events/:eventId/overview
  Event Overview

/events/:eventId/participants
  Participants

/events/:eventId/collections
  Collections and Collection History

/events/:eventId/expenses
  Expenses and Expense History

/events/:eventId/split
  Expense Splitting

/events/:eventId/settings
  Secondary Event Settings
```

The event ID must remain in the URL when switching tabs. Verify the current user's access and event role before displaying or changing event data.

Use separate layouts for the main landing page and event workspace.

---

## 15. Supabase, Security, and Data Integrity

Inspect the current schema before making migrations.

Reuse existing entities and relationships for:
- Events.
- Event members.
- Contributions or expected member contributions.
- Collection payments.
- Expenses.
- Expense payments.
- Expense splits.
- Settlements and refunds, if already present.

Do not create a duplicate set of tables.

### Required safeguards

- Enforce Row Level Security on sensitive event data.
- Verify event membership and role on the server/database.
- Do not rely on hiding buttons as authorization.
- Validate all monetary amounts server-side.
- Use PostgreSQL `NUMERIC` or exact integer minor units for money.
- Avoid JavaScript floating-point arithmetic for financial totals.
- Use atomic database operations for payment recording and reversals.
- Prevent duplicate records when a request is retried.
- Preserve audit history for financial corrections.
- Exclude reversed payments from received totals.
- Do not count pending offline drafts as confirmed payments.
- Do not count initial collections as expenses.
- Do not double-count event-fund expenses or personal payments.
- Keep the event fund as a separate account in final reconciliation.
- Do not combine different currencies into one total.

Never expose the Supabase service-role key in frontend code.

---

## 16. PWA and Mobile Performance

Preserve the existing PWA setup.

Requirements:
- Installable on supported mobile devices.
- Fast initial load and navigation.
- Optimized images.
- Minimal unnecessary requests.
- Reliable loading and error states.
- Appropriate cache behaviour.

If offline drafts are supported:
- Clearly label them as awaiting synchronization.
- Do not mark them as received or saved until server confirmation.
- Prevent duplicate transactions during retries.
- Show synchronization errors and provide a retry action.

---

## 17. Implementation Plan

Implement in this order:

### Phase 1 – Inspect
- Review project architecture, current UI, routing, Supabase schema, RLS, and financial logic.
- Identify existing reusable components.
- Identify unnecessary frontend sections.

### Phase 2 – Simplify Navigation and Layout
- Implement the five core event destinations.
- Add the mobile bottom navigation.
- Add the secondary event menu.
- Ensure event-aware routing.

### Phase 3 – Event and Participant Management
- Simplify event creation and editing.
- Implement participant creation, editing, listing, and details.

### Phase 4 – Collections
- Implement collection setup.
- Implement individual and partial payments.
- Implement bulk collection entry if feasible with existing architecture.
- Implement clear collection history.

### Phase 5 – Expenses
- Simplify expense entry and editing.
- Distinguish Event Fund and Personal Payment.
- Implement clear expense history.

### Phase 6 – Expense Splitting
- Implement equal, custom, percentage, and selected-participant splits.
- Reconcile contributions, personal payments, expense shares, refunds, and remaining fund.
- Add organizer review and confirmation.

### Phase 7 – Mobile Polish
- Test every screen on narrow mobile viewports.
- Fix overflow, spacing, touch targets, keyboard behaviour, and safe areas.
- Confirm bottom navigation never obscures content.

### Phase 8 – Testing
- Test end-to-end workflows.
- Test financial calculations and reversals.
- Test role permissions and RLS.
- Run the production build and fix errors.

---

## 18. Acceptance Tests

Use isolated development/test data.

1. Create an event and open its workspace.
2. Edit event details.
3. Add, edit, and deactivate participants.
4. Configure a fixed initial contribution.
5. Record a full contribution.
6. Record multiple partial payments for one participant.
7. Confirm every payment appears as a separate collection record.
8. Record a bulk collection and verify totals.
9. Record an event-fund expense.
10. Record a personal expense payment.
11. Confirm every expense appears separately with the correct payer/source.
12. Apply an equal split.
13. Apply a custom split.
14. Verify participant balances and remaining fund reconciliation.
15. Reverse an incorrect payment and verify audit history and totals.
16. Confirm a participant cannot access an unauthorized event.
17. Switch between all five mobile bottom navigation destinations.
18. Confirm the active tab state and event ID remain correct.
19. Confirm bottom navigation does not cover page content or form actions.
20. Test at narrow mobile, tablet, and desktop sizes.
21. Run the production build successfully.

---

## 19. Expected Deliverables

After implementation, provide:
- Summary of the new simplified workflow.
- Screens and components changed.
- List of removed or hidden unnecessary frontend sections.
- Mobile bottom navigation implementation details.
- New and modified files.
- Route changes.
- Database migrations, if any.
- Explanation of financial reconciliation logic.
- Test results.
- Remaining limitations.

Do not claim incomplete work is finished.

---

# Final Product Definition

EventSplit must be focused on these five actions:

1. **Event:** Create and manage an event.
2. **Participants:** Add and manage participants.
3. **Collections:** Record money received and clearly view every collection transaction.
4. **Expenses:** Record spending and clearly view every expense transaction.
5. **Split:** Calculate each participant's share and final amount to pay or receive.

The mobile event workspace must use this bottom navigation:

**Overview | Members | Collections | Expenses | Split**

Keep the app simple, fast, accurate, and easy to operate on a mobile phone. Remove frontend details that do not directly support this workflow while preserving the existing data and financial integrity.
