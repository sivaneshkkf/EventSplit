# EventSplit – Complete Application Development Specification

> **Master Development Prompt for Claude**
>
> Build a complete, production-ready Travel, Trip and Event Expense Management application named **EventSplit** using React, Vite, Tailwind CSS and Supabase.
>
> Version: 1.0  
> Application Type: Progressive Web Application (PWA)  
> Development Language: JavaScript (not TypeScript)  
> Backend: Supabase  
> Database: PostgreSQL  
> Target: Personal use with friends, family, colleagues and groups.

---

# 1. PROJECT OVERVIEW

## 1.1 Project Name

**EventSplit**

## 1.2 Tagline

Plan Together. Spend Together. Split Fairly.

## 1.3 Project Description

EventSplit is a modern, responsive expense management application designed to manage expenses for group travel, tours, trips, family functions, birthday celebrations, office events, bike trips, camping and other group activities.

Users should be able to:

1. Register and log in.
2. Create trips and events.
3. Add participants from phone contacts or manually.
4. Invite participants through shareable invitation links.
5. Assign roles and permissions.
6. Add and manage expenses.
7. Record who paid for each expense.
8. Select people who share each expense.
9. Calculate individual expense shares.
10. Calculate who owes money and who should receive money.
11. Generate optimized settlement suggestions.
12. Record payment confirmations.
13. Generate detailed expense summaries.
14. Export reports in PDF and Excel.
15. Install the website as a mobile PWA.

The application must be suitable for both mobile and desktop browsers.

## 1.4 Main Objective

Build a centralized platform that eliminates manual expense calculations, Excel spreadsheets and confusion about who owes whom after a group trip or event.

---

# 2. TECHNOLOGY STACK

Use the following technology stack throughout the project.

## 2.1 Frontend

| Technology | Purpose |
|---|---|
| React.js | Frontend framework |
| Vite | Development and build tool |
| JavaScript | Programming language |
| Tailwind CSS | Styling |
| React Router | Navigation |
| Lucide React | Icons |
| TanStack Query | Server state management |
| React Hook Form | Form management |
| Zod | Form validation |
| Recharts | Charts and analytics |
| Axios | API communication |
| date-fns | Date formatting |
| Sonner | Toast notifications |

## 2.2 Backend

Use Supabase as the primary backend.

| Supabase service | Purpose |
|---|---|
| Supabase PostgreSQL | Relational database |
| Supabase Auth | Registration and authentication |
| Supabase Storage | Receipt and profile image storage |
| Supabase Realtime | Live event and expense updates |
| Supabase Edge Functions | Sensitive business operations |
| Supabase Row Level Security | Database access control |

Do not create a separate Express.js backend for the initial version.

Use Supabase Edge Functions for operations that require trusted server-side execution.

## 2.3 PWA

| Package | Purpose |
|---|---|
| vite-plugin-pwa | PWA configuration |
| Workbox | Service worker |
| Dexie.js | IndexedDB management |
| Web Share API | Sharing event invitations |
| Contact Picker API | Selecting phone contacts where supported |

## 2.4 Additional libraries

- decimal.js for accurate monetary calculations.
- ExcelJS for Excel export.
- PDFKit or jsPDF for PDF reports.
- React Error Boundary for error handling.

Use stable compatible package versions. Do not install unnecessary libraries.

---

# 3. APPLICATION DESIGN AND BRANDING

## 3.1 Design Direction

Create a premium, modern SaaS-style interface.

The design should be:

- Clean and minimal.
- Professional.
- Mobile-first.
- Easy to navigate.
- Financially clear.
- Consistent across all modules.
- Free from unnecessary gradients, excessive shadows and color noise.

## 3.2 Color Palette

Use the following theme.

| Color | Hex | Purpose |
|---|---|---|
| Primary Indigo | #6366F1 | Main brand |
| Deep Indigo | #4F46E5 | Primary buttons |
| Dark Indigo | #4338CA | Hover states |
| Accent Violet | #A855F7 | Secondary highlights |
| Success Green | #10B981 | Money to receive |
| Danger Red | #EF4444 | Money to pay |
| Warning Orange | #F59E0B | Pending actions |
| Background | #F8FAFC | Application background |
| White | #FFFFFF | Cards |
| Main Text | #1E293B | Primary text |
| Secondary Text | #64748B | Secondary text |
| Border | #E2E8F0 | Dividers and borders |

Use Inter as the primary font.

## 3.3 Design Components

Create reusable components:

- Sidebar.
- Mobile bottom navigation.
- Top navigation.
- Page headers.
- Dashboard cards.
- Event cards.
- Participant avatars.
- Status badges.
- Data tables.
- Search fields.
- Filter dropdowns.
- Modal dialogs.
- Confirmation dialogs.
- Form controls.
- Expense cards.
- Charts.
- Empty states.
- Loading skeletons.
- Error messages.
- Toast notifications.

Use consistent spacing, typography and border radii.

## 3.4 Responsive Design

Desktop:
- Fixed or collapsible sidebar.
- Top navigation.
- Main content area.
- Optional details panel.

Tablet:
- Collapsible sidebar.
- Flexible card grids.

Mobile:
- Bottom navigation.
- Compact headers.
- Full-width forms.
- Responsive expense cards.
- Touch-friendly controls.
- Mobile-friendly modals and menus.

Never allow horizontal overflow.

---

# 4. USER ROLES AND ACCESS CONTROL

Implement three roles.

## 4.1 Organizer

The organizer is the event creator and owner.

Permissions:

- Create event.
- Edit event.
- Cancel event.
- Archive event.
- Add and remove participants.
- Assign Admin roles.
- Change participant roles.
- Add expenses.
- Edit expenses.
- Delete or void expenses.
- Approve or reject expenses.
- View all financial information.
- Manage settlements.
- Generate reports.
- Close events.

Every event must have one active organizer.

## 4.2 Admin

An admin helps manage an event.

Permissions:

- View event details.
- Add and manage participants.
- Add expenses.
- Edit expenses.
- Review submitted expenses.
- Approve or reject expenses.
- View all event balances.
- Manage settlements.
- Generate reports.

Admins cannot:

- Transfer event ownership.
- Change the organizer.
- Promote themselves to organizer.
- Permanently delete an event.

## 4.3 Participant

A participant is a member of the event.

Permissions:

- View event information.
- View participants.
- View expenses.
- Add personal expenses for approval.
- View individual expense shares.
- View personal balances.
- Submit payment confirmations.
- View settlement history.
- Download reports.

Participants cannot:

- Manage event roles.
- Remove other members.
- Approve their own pending expenses.
- Modify another participant's expenses.
- Close events.

## 4.4 Permission Enforcement

Implement permissions in both places:

1. Frontend: hide or disable unauthorized actions.
2. Backend: enforce all permissions using Supabase RLS and Edge Function validation.

Never trust frontend role values.

The authenticated user ID must come from the verified Supabase authentication context.

---

# 5. APPLICATION MODULES

Build the following modules.

## 5.1 Authentication

Screens:

- Login.
- Registration.
- Forgot password.
- Reset password.
- Email verification.
- User profile.

Features:

- Email and password registration.
- Email and password login.
- Password reset.
- Session persistence.
- Logout.
- Profile editing.
- Optional Google OAuth.

Use Supabase Auth.

After registration, create a corresponding user profile in the profiles table through a secure database trigger.

Do not store plain-text passwords.

## 5.2 Dashboard

Create a dashboard displaying:

### Summary cards

- Total Events.
- Active Events.
- Upcoming Events.
- Completed Events.
- Total Expenses.
- You Need to Pay.
- You Will Receive.

### Dashboard sections

1. Upcoming events.
2. Active events.
3. Recent activities.
4. Recent expenses.
5. Pending settlements.
6. Expense category chart.
7. Monthly expense chart.
8. Quick actions.

Quick actions:

- Create Event.
- Add Expense.
- Invite Participant.
- View Settlements.

All dashboard information must be calculated from the authenticated user's accessible events.

## 5.3 Event Management

Users can create different event types.

Event categories:

- Travel.
- Tour.
- Bike Trip.
- Road Trip.
- Family Function.
- Birthday Party.
- Wedding.
- Office Outing.
- Sports.
- Camping.
- Picnic.
- Other.

### Create Event Form

Fields:

| Field | Type |
|---|---|
| Event Name | Text |
| Event Type | Dropdown |
| Description | Textarea |
| Location | Text |
| Start Date | Date |
| End Date | Date |
| Currency | Dropdown |
| Estimated Budget | Optional number |
| Event Image | Optional upload |

Default currency: INR.

Support multiple currencies in the future.

### Event Status

- Draft.
- Upcoming.
- Active.
- Completed.
- Cancelled.
- Archived.

### Event List

Provide:

- Search.
- Category filter.
- Status filter.
- Date filter.
- Sorting.
- Grid view.
- List view.

### Event Details

Each event must have its own navigation:

- Overview.
- Participants.
- Expenses.
- Split Management.
- Settlements.
- Reports.
- Activity History.
- Event Settings.

## 5.4 Participant Management

Users should be able to add participants using three methods.

### Method 1: Contact Picker

Use the browser Contact Picker API where supported.

Allow users to select contacts explicitly.

Extract:

- Name.
- Phone number.
- Email, if available.

Display selected contacts for review before saving.

Do not automatically upload the entire address book.

Contact Picker requires compatible browsers, secure HTTPS and user permission. Provide manual entry as a fallback.

### Method 2: Manual Entry

Fields:

- Participant name.
- Mobile number.
- Email.
- Role.

### Method 3: Invitation Link

Generate secure invitation links.

Example:

`https://your-domain.com/invite/secure-token`

Invitation workflow:

1. Organizer selects Invite Participant.
2. Application generates an invitation.
3. Organizer shares it using WhatsApp or another supported app.
4. Participant opens the link.
5. Participant logs in or registers.
6. Participant accepts the invitation.
7. Their account is associated with the existing event member.

Invitation tokens must be random, hashed in the database, expiring and single-use.

### Participant List

Display:

- Profile image or avatar.
- Name.
- Phone number, subject to permissions.
- Role.
- Invitation status.
- Total paid.
- Total share.
- Outstanding balance.

Allow organizers to change participant roles.

Historical expenses must remain intact when a participant leaves.

---

# 6. EXPENSE MANAGEMENT

This is one of the most important modules.

## 6.1 Add Expense

Fields:

| Field | Description |
|---|---|
| Expense Title | Hotel, Petrol, Food, etc. |
| Amount | Total expense |
| Category | Expense category |
| Date | Expense date |
| Description | Additional information |
| Paid By | One or multiple payers |
| Participants | People sharing the expense |
| Split Method | Equal, Custom, Percentage, Weighted |
| Receipt | Optional image or document |
| Notes | Optional notes |

## 6.2 Expense Categories

Create default categories:

1. Accommodation.
2. Transport.
3. Fuel.
4. Food and Drinks.
5. Tickets.
6. Shopping.
7. Activities.
8. Parking.
9. Travel Booking.
10. Medical.
11. Miscellaneous.

Allow users to create custom categories where permitted.

## 6.3 Multiple Payers

Support multiple people paying for one expense.

Example:

Total expense: ₹6,000.

- Siva paid ₹4,000.
- Arun paid ₹2,000.

Total payment must equal ₹6,000.

## 6.4 Expense Participants

The payer and expense participants must be independent.

Example:

Six people are travelling.

Only four people stay at a hotel.

Siva pays ₹6,000.

Only four selected participants share the hotel cost.

Each participant's share is ₹1,500.

The other two participants must not be charged.

## 6.5 Expense Status

- Pending.
- Approved.
- Rejected.
- Voided.

A participant-submitted expense should require approval if the event settings enable expense approval.

Only approved expenses should affect the official balances.

## 6.6 Expense List

Provide:

- Expense title.
- Category.
- Amount.
- Paid by.
- Date.
- Status.
- Participants.
- View details.
- Edit.
- Delete or void.

Include search, date filters and category filters.

## 6.7 Receipt Upload

Use Supabase Storage.

Create a private bucket named:

`expense-receipts`

Support:

- JPG.
- JPEG.
- PNG.
- PDF.

Validate MIME type and file size.

Generate signed URLs for authorized access.

Never expose private receipts through public URLs.

---

# 7. EXPENSE SPLITTING ENGINE

Create a dedicated expense calculation module.

The calculation engine must be independent, reusable and thoroughly tested.

Support five splitting methods.

## 7.1 Equal Split

Formula:

Share = Total Expense / Number of Participants.

Example:

₹1,000 / 3 participants.

Use exact integer paise internally.

Example result:

- Person A: ₹333.34.
- Person B: ₹333.33.
- Person C: ₹333.33.

Rounding remainder must be distributed deterministically.

The sum must always equal the original expense amount.

## 7.2 Custom Amount Split

Allow the organizer to enter individual shares manually.

Example:

- Siva: ₹2,000.
- Arun: ₹1,500.
- Ajith: ₹2,500.

Validate that the total equals the expense amount.

## 7.3 Percentage Split

Example:

- Siva: 50%.
- Arun: 30%.
- Ajith: 20%.

Validate that percentages total exactly 100%.

## 7.4 Weighted Split

Example:

- Adult: Weight 1.
- Child: Weight 0.5.

Calculate shares proportionally based on total weight.

## 7.5 Selected Participants

Allow the user to select only the people sharing a particular expense.

Exclude unselected members completely.

## 7.6 Financial Calculation Rules

Never use JavaScript floating-point arithmetic directly for money calculations.

Use:

- Integer paise for INR.
- Decimal.js where appropriate.
- PostgreSQL NUMERIC columns.
- Explicit rounding rules.

For every approved expense:

Total paid = Sum of all payer amounts.

Total expense = Sum of all participant shares.

These values must match.

If they do not match, reject the transaction.

---

# 8. BALANCE CALCULATION

Create a dedicated balance service.

For each event member:

Net Balance = Total Paid - Total Share.

Positive balance means the member should receive money.

Negative balance means the member needs to pay money.

Zero means fully settled.

Example:

| Person | Paid | Share | Balance |
|---|---:|---:|---:|
| Siva | ₹7,000 | ₹3,000 | +₹4,000 |
| Arun | ₹5,000 | ₹3,000 | +₹2,000 |
| Ajith | ₹4,000 | ₹3,000 | +₹1,000 |
| Anish | ₹2,000 | ₹3,000 | -₹1,000 |
| Bala | ₹0 | ₹3,000 | -₹3,000 |
| Kumar | ₹0 | ₹3,000 | -₹3,000 |

Display:

- Total paid.
- Total share.
- Amount to receive.
- Amount to pay.
- Settled amount.
- Remaining amount.

Always calculate using approved expenses and valid confirmed settlements.

Do not modify original expense records merely to adjust settlement balances.

---

# 9. SETTLEMENT MANAGEMENT

Create an optimized settlement calculation service.

## 9.1 Settlement Suggestions

Example:

- Siva should receive ₹4,000.
- Arun should receive ₹2,000.
- Ajith should receive ₹1,000.
- Anish owes ₹1,000.
- Bala owes ₹3,000.
- Kumar owes ₹3,000.

Generate suggested transfers that settle the balances.

Example:

| From | To | Amount |
|---|---|---:|
| Bala | Siva | ₹3,000 |
| Anish | Arun | ₹1,000 |
| Kumar | Siva | ₹1,000 |
| Kumar | Ajith | ₹2,000 |

Use a greedy debtor-creditor matching algorithm.

## 9.2 Record Settlement

Fields:

- From participant.
- To participant.
- Amount.
- Payment date.
- Payment method.
- Reference number.
- Notes.
- Optional proof image.

Payment methods:

- Cash.
- UPI.
- Bank Transfer.
- Other.

## 9.3 Settlement Status

- Pending.
- Confirmed.
- Rejected.
- Cancelled.

## 9.4 Payment Confirmation

A payment should not automatically become confirmed when a user submits it.

Workflow:

1. Debtor records a payment.
2. Creditor receives a notification.
3. Creditor reviews the payment.
4. Creditor confirms or rejects.
5. Confirmed payments update outstanding balances.

For a partial payment, update the remaining outstanding amount.

Prevent duplicate confirmations using database transactions and idempotency keys.

Do not claim that money was transferred through UPI unless a verified payment provider confirms the transaction.

---

# 10. REPORTS AND ANALYTICS

Create an event-level reporting module.

## 10.1 Overall Summary

Display:

- Total event expenses.
- Total participants.
- Number of transactions.
- Average expense.
- Amount paid.
- Amount shared.
- Outstanding balances.
- Total settled amount.

## 10.2 Category Report

Display a pie or donut chart for:

- Accommodation.
- Transport.
- Food.
- Fuel.
- Tickets.
- Activities.
- Miscellaneous.

## 10.3 Member-wise Report

Display:

| Person | Paid | Share | Net Balance |
|---|---:|---:|---:|

## 10.4 Expense History

Show all expenses in chronological order.

## 10.5 Settlement Report

Show:

- Total amount owed.
- Total received.
- Pending payments.
- Confirmed payments.
- Settlement history.

## 10.6 Export

Support:

- PDF.
- Excel.
- Print.

PDF should contain:

- Event name.
- Event date.
- Participant list.
- Total expenses.
- Category breakdown.
- Member-wise breakdown.
- Expense history.
- Settlement history.
- Final balances.

Generate exports using trusted server-side logic or properly validated client-side report generation.

---

# 11. DATABASE ARCHITECTURE – SUPABASE POSTGRESQL

Create a complete PostgreSQL database using Supabase SQL migrations.

Use UUID primary keys for main entities.

Use NUMERIC(14,2) or integer minor units for monetary values.

Use foreign keys, unique constraints, indexes and appropriate CHECK constraints.

## 11.1 Database Tables

### 1. profiles

Stores application user information.

Fields:

- id UUID PRIMARY KEY REFERENCES auth.users(id).
- full_name.
- email.
- phone.
- avatar_url.
- created_at.
- updated_at.

### 2. events

Fields:

- id UUID PRIMARY KEY.
- name.
- description.
- event_type.
- location.
- start_date.
- end_date.
- currency.
- budget.
- cover_image.
- created_by REFERENCES profiles(id).
- status.
- created_at.
- updated_at.

### 3. event_members

Fields:

- id UUID PRIMARY KEY.
- event_id REFERENCES events(id).
- user_id REFERENCES profiles(id), nullable for unregistered invitees.
- display_name.
- phone.
- email.
- role.
- status.
- joined_at.
- created_at.

Constraints:

- One active membership per registered user per event.
- One event must have one organizer.
- Validate role changes on the server.
- Retain historical financial membership records.

### 4. invitations

Fields:

- id UUID PRIMARY KEY.
- event_id.
- member_id.
- invited_by.
- token_hash.
- role.
- expires_at.
- accepted_at.
- status.
- created_at.

### 5. expense_categories

Fields:

- id UUID PRIMARY KEY.
- name.
- icon.
- is_default.
- created_by.
- created_at.

### 6. expenses

Fields:

- id UUID PRIMARY KEY.
- event_id.
- title.
- description.
- amount NUMERIC(14,2).
- category_id.
- expense_date.
- status.
- submitted_by.
- approved_by.
- approved_at.
- version.
- created_at.
- updated_at.

### 7. expense_payments

Fields:

- id UUID PRIMARY KEY.
- expense_id.
- member_id.
- amount NUMERIC(14,2).
- created_at.

### 8. expense_splits

Fields:

- id UUID PRIMARY KEY.
- expense_id.
- member_id.
- share_amount NUMERIC(14,2).
- split_type.
- percentage.
- weight.
- created_at.

### 9. settlements

Fields:

- id UUID PRIMARY KEY.
- event_id.
- from_member_id.
- to_member_id.
- amount NUMERIC(14,2).
- status.
- payment_method.
- reference_number.
- notes.
- created_by.
- confirmed_by.
- paid_at.
- confirmed_at.
- idempotency_key.
- created_at.

### 10. settlement_allocations

Fields:

- id UUID PRIMARY KEY.
- settlement_id.
- expense_id, nullable.
- amount.
- created_at.

Use this table if settlements need to be allocated against individual outstanding obligations.

### 11. attachments

Fields:

- id UUID PRIMARY KEY.
- event_id.
- expense_id.
- uploaded_by.
- storage_path.
- file_name.
- file_type.
- file_size.
- created_at.

### 12. expense_approvals

Fields:

- id UUID PRIMARY KEY.
- expense_id.
- reviewer_id.
- decision.
- comments.
- reviewed_at.

### 13. notifications

Fields:

- id UUID PRIMARY KEY.
- user_id.
- event_id.
- title.
- message.
- type.
- is_read.
- created_at.

### 14. audit_logs

Fields:

- id UUID PRIMARY KEY.
- event_id.
- actor_id.
- action.
- entity_type.
- entity_id.
- old_values JSONB.
- new_values JSONB.
- created_at.

### 15. event_activity

Fields:

- id UUID PRIMARY KEY.
- event_id.
- actor_id.
- activity_type.
- description.
- metadata JSONB.
- created_at.

### 16. user_devices

Fields:

- id UUID PRIMARY KEY.
- user_id.
- device_name.
- push_subscription JSONB.
- created_at.
- updated_at.

### 17. expense_revisions

Fields:

- id UUID PRIMARY KEY.
- expense_id.
- revision_number.
- previous_values JSONB.
- new_values JSONB.
- changed_by.
- created_at.

## 11.2 Database Relationships

Implement these relationships:

- One user can create multiple events.
- One event has multiple members.
- One user can join multiple events.
- One event contains multiple expenses.
- One expense can have multiple payers.
- One expense can have multiple participant shares.
- One event can have multiple settlements.
- One settlement belongs to two event members.
- One expense can have multiple attachments.
- One event has multiple notifications and activity records.

Use event_members.id as the financial participant identity.

Do not use users.id as the only financial participant identifier.

This supports participants who are invited before registering.

---

# 12. SUPABASE ROW LEVEL SECURITY

Enable RLS on every table containing private user, event, expense, financial or invitation information.

Implement reusable security helper functions where appropriate.

Examples:

- is_event_member(event_id).
- has_event_role(event_id, allowed_roles).
- is_event_organizer(event_id).
- can_manage_event(event_id).
- can_view_event(event_id).

These functions must avoid recursive RLS evaluation and use carefully controlled SECURITY DEFINER execution where necessary.

Set a fixed safe search_path for SECURITY DEFINER functions and restrict function execution grants.

## 12.1 Access Rules

### Profiles

Users can:

- View their own profile.
- Update their own allowed profile fields.

Users must not change protected identity or authorization fields.

### Events

Users can:

- View events they belong to.
- Create events as authenticated users.
- Update events according to their role.

### Event Members

Users can:

- View members of their events.
- Organizers can manage roles.
- Admins can manage participants within permitted limits.
- Participants cannot promote themselves.

### Expenses

Users can:

- View expenses for events they belong to.
- Submit their own expenses.
- Update only permitted records.
- Not approve their own expenses.

### Settlements

Users can:

- View settlements for their events.
- Submit their own payments.
- Confirm payments when they are the intended recipient.
- Not confirm payments on behalf of another participant.

### Attachments

Only authorized event members should access private receipts.

## 12.2 Important Security Rules

- Never expose the Supabase service-role key in frontend code.
- Never trust frontend-supplied roles.
- Never trust frontend-supplied member IDs without membership validation.
- Verify authentication in Edge Functions.
- Validate event membership for every financial mutation.
- Use database transactions for expense creation and settlement confirmation.
- Keep invitation tokens hashed.
- Do not allow unauthorized access through direct REST or PostgREST requests.

Create SQL migrations for all policies.

Do not implement insecure placeholder policies such as allowing all authenticated users to access every record.

---

# 13. SUPABASE EDGE FUNCTIONS

Create Edge Functions for sensitive operations.

Recommended functions:

| Function | Responsibility |
|---|---|
| create-event | Create event and organizer membership atomically |
| invite-member | Generate invitation |
| accept-invitation | Validate invitation and associate member |
| create-expense | Create expense, payments and splits |
| update-expense | Validate and update expense |
| approve-expense | Approve submitted expense |
| reject-expense | Reject submitted expense |
| calculate-balances | Calculate event balances |
| generate-settlements | Generate settlement suggestions |
| record-settlement | Record payment |
| confirm-settlement | Confirm payment securely |
| export-event-report | Generate reports |
| send-notification | Send event notifications |

Use PostgreSQL functions/RPC for operations that require atomic database transactions.

The Edge Function should:

1. Verify the Supabase JWT.
2. Identify the authenticated user.
3. Validate request data.
4. Validate event membership.
5. Validate the user's role.
6. Execute the trusted business operation.
7. Return a consistent response.
8. Log important financial changes.

Never rely on a client-side calculation for authoritative financial balances.

---

# 14. REACT PROJECT STRUCTURE

Use this project structure.

```text
eventsplit/
│
├── public/
│   ├── icons/
│   ├── favicon.svg
│   └── manifest.webmanifest
│
├── src/
│   ├── assets/
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── layout/
│   │   ├── forms/
│   │   ├── cards/
│   │   ├── charts/
│   │   ├── tables/
│   │   ├── modals/
│   │   └── feedback/
│   │
│   ├── pages/
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── events/
│   │   ├── participants/
│   │   ├── expenses/
│   │   ├── splitting/
│   │   ├── settlements/
│   │   ├── reports/
│   │   ├── notifications/
│   │   └── settings/
│   │
│   ├── features/
│   │   ├── authentication/
│   │   ├── event-management/
│   │   ├── participant-management/
│   │   ├── expense-management/
│   │   ├── expense-splitting/
│   │   ├── settlement-management/
│   │   └── reports/
│   │
│   ├── services/
│   │   ├── supabase.js
│   │   ├── auth.service.js
│   │   ├── event.service.js
│   │   ├── member.service.js
│   │   ├── expense.service.js
│   │   ├── split.service.js
│   │   ├── settlement.service.js
│   │   └── report.service.js
│   │
│   ├── hooks/
│   ├── context/
│   ├── routes/
│   ├── utils/
│   ├── validations/
│   ├── db/
│   │   └── indexedDB.js
│   ├── config/
│   ├── styles/
│   ├── App.jsx
│   └── main.jsx
│
├── supabase/
│   ├── migrations/
│   ├── functions/
│   │   ├── create-event/
│   │   ├── invite-member/
│   │   ├── accept-invitation/
│   │   ├── create-expense/
│   │   ├── approve-expense/
│   │   ├── calculate-balances/
│   │   ├── generate-settlements/
│   │   ├── record-settlement/
│   │   ├── confirm-settlement/
│   │   └── export-event-report/
│   └── config.toml
│
├── tests/
├── .env.example
├── package.json
├── vite.config.js
└── README.md
```

Use JavaScript and JSX for frontend files.

Supabase Edge Functions use the Deno runtime and their required JavaScript/TypeScript-compatible environment. Do not attempt to execute browser React code inside Edge Functions.

---

# 15. FRONTEND ROUTING

Implement React Router.

Required routes:

```text
/login
/register
/forgot-password
/reset-password

/dashboard

/events
/events/create
/events/:eventId
/events/:eventId/overview
/events/:eventId/members
/events/:eventId/expenses
/events/:eventId/expenses/create
/events/:eventId/expenses/:expenseId
/events/:eventId/split
/events/:eventId/settlements
/events/:eventId/reports
/events/:eventId/activity
/events/:eventId/settings

/invite/:token

/profile
/settings
/notifications
```

Implement:

- Authentication protection.
- Event membership validation.
- Role-based page permissions.
- Unauthorized page.
- Not-found page.
- Invitation handling.

---

# 16. PWA AND OFFLINE FUNCTIONALITY

Make EventSplit installable as a PWA.

Requirements:

- Web app manifest.
- Application icons.
- Service worker.
- Offline application shell.
- Install prompt.
- Update notification.
- Responsive mobile design.
- IndexedDB local storage.
- Background synchronization where supported.

## 16.1 Offline Expense Management

Use Dexie.js.

When a user creates an expense offline:

1. Generate a UUID on the client.
2. Save the expense to IndexedDB.
3. Mark it as PENDING_SYNC.
4. Display it in the local expense list.
5. Detect network reconnection.
6. Submit the expense to Supabase.
7. Validate the expense server-side.
8. Store the server result.
9. Mark the local record as SYNCED.

Use idempotency keys to prevent duplicates.

Handle conflicts explicitly.

Never silently overwrite newer server-side expense records.

Settlement confirmation and other critical financial operations must require online validation.

---

# 17. NOTIFICATION SYSTEM

Implement in-app notifications.

Notification events:

- New event invitation.
- Invitation accepted.
- Participant joined.
- Expense submitted.
- Expense approved.
- Expense rejected.
- Expense updated.
- Settlement requested.
- Settlement confirmed.
- Settlement rejected.
- Event completed.

Provide:

- Notification list.
- Unread count.
- Mark as read.
- Mark all as read.

Push notifications are an additional enhancement using a suitable push provider and service worker.

Do not make the application dependent on push notifications for core functionality.

---

# 18. COMPLETE UI SCREEN REQUIREMENTS

Create the following screens.

## Authentication

1. Login.
2. Registration.
3. Forgot Password.
4. Reset Password.

## Dashboard

5. Main Dashboard.
6. Recent Activity.
7. Upcoming Events.

## Event Management

8. Event Listing.
9. Create Event.
10. Edit Event.
11. Event Overview.
12. Event Settings.

## Participants

13. Participant Listing.
14. Add Participant.
15. Contact Picker.
16. Manual Participant Form.
17. Invitation Screen.
18. Role Management.

## Expenses

19. Expense Listing.
20. Add Expense.
21. Edit Expense.
22. Expense Details.
23. Expense Approval.
24. Receipt Preview.

## Splitting

25. Split Configuration.
26. Equal Split.
27. Custom Split.
28. Percentage Split.
29. Weighted Split.
30. Split Preview.

## Settlements

31. Settlement Overview.
32. Who Owes Whom.
33. Settlement Suggestions.
34. Record Payment.
35. Payment Confirmation.
36. Settlement History.

## Reports

37. Event Financial Summary.
38. Category-wise Report.
39. Member-wise Report.
40. Expense History.
41. Export Report.

## Settings

42. User Profile.
43. Application Settings.
44. Currency Preferences.
45. Notification Preferences.

All screens must have working functionality.

Do not create static dummy screens as the final implementation.

---

# 19. DASHBOARD DESIGN REQUIREMENTS

Build a professional dashboard.

Header:

- EventSplit logo.
- Search.
- Notification icon.
- User profile menu.

Sidebar:

1. Dashboard.
2. My Events.
3. Participants.
4. Expenses.
5. Split Management.
6. Settlements.
7. Reports.
8. Notifications.
9. Settings.

Dashboard summary cards:

- Total Events.
- Active Events.
- Total Spending.
- You Need to Pay.
- You Will Receive.

Dashboard charts:

- Monthly spending.
- Expense category breakdown.

Dashboard lists:

- Recent events.
- Upcoming events.
- Recent expenses.
- Pending settlements.

Use actual Supabase data.

---

# 20. EVENT DETAILS DESIGN

Every event must have a dedicated page.

Example:

Event: Ooty Friends Trip.

Header:

- Event cover image.
- Event name.
- Location.
- Start date.
- End date.
- Event status.
- Member count.

Summary cards:

- Total Expenses.
- Participants.
- Transactions.
- Pending Settlements.

Event navigation:

- Overview.
- Participants.
- Expenses.
- Split.
- Settlements.
- Reports.

Overview should show:

- Expense chart.
- Recent transactions.
- Participant list.
- Total spending.
- Individual balances.
- Activity timeline.

---

# 21. API AND DATA ACCESS ARCHITECTURE

Use the Supabase JavaScript SDK.

Create a reusable Supabase client.

Environment variables:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Use only the publishable/anon key in the frontend.

Never put service-role credentials in VITE variables or frontend files.

Create separate service modules.

Example:

```javascript
// services/supabase.js

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Supabase configuration is missing");
}

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);
```

Example event service:

```javascript
import { supabase } from "./supabase";

export async function getMyEvents() {
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return data;
}
```

Use TanStack Query for fetching and caching server data.

Use Supabase Edge Functions for sensitive financial operations.

Do not put complex financial logic directly in React components.

---

# 22. ERROR HANDLING AND VALIDATION

Implement centralized error handling.

Handle:

- Authentication failures.
- Permission errors.
- Invalid form data.
- Database errors.
- Network errors.
- File upload failures.
- Duplicate requests.
- Expired invitations.
- Invalid settlements.
- Offline synchronization conflicts.

Use consistent toast messages.

Display validation errors near their respective form fields.

Never silently ignore database errors.

Add loading states to every asynchronous action.

Prevent duplicate submissions using disabled buttons and idempotency protection.

---

# 23. TESTING REQUIREMENTS

Use Vitest and React Testing Library for frontend tests.

Test Edge Functions and PostgreSQL operations with suitable integration tests.

## Authentication tests

- Registration.
- Login.
- Logout.
- Password reset.
- Invalid sessions.

## Permission tests

- Organizer access.
- Admin access.
- Participant access.
- Cross-event access denial.
- Role escalation prevention.

## Expense tests

- Single payer.
- Multiple payers.
- Equal split.
- Custom split.
- Percentage split.
- Weighted split.
- Selected members.
- Invalid expense totals.
- Rounding differences.

## Settlement tests

- Single creditor.
- Multiple creditors.
- Multiple debtors.
- Partial payments.
- Full settlements.
- Duplicate confirmation.
- Rejected payment.
- Overpayment prevention.

## PWA tests

- Installation.
- Offline application shell.
- Offline expense creation.
- Reconnection.
- Duplicate synchronization prevention.
- Conflict handling.

Financial calculation tests are mandatory before production deployment.

---

# 24. IMPLEMENTATION PHASES

Build the application incrementally.

Do not attempt to generate the entire project in one unstructured implementation.

## Phase 1 – Project Setup

- Initialize React + Vite.
- Install dependencies.
- Configure Tailwind CSS.
- Configure React Router.
- Configure Supabase.
- Build reusable UI components.
- Create application layout.
- Create responsive sidebar.
- Create login and registration.

Deliverable: Working frontend foundation and Supabase connection.

## Phase 2 – Database and Authentication

- Create PostgreSQL migrations.
- Create profiles.
- Configure Supabase Auth.
- Configure RLS.
- Implement authentication context.
- Implement protected routes.
- Test permissions.

Deliverable: Secure authentication and database foundation.

## Phase 3 – Event Management

- Create event tables and migrations.
- Create event service.
- Create event Edge Functions.
- Implement event listing.
- Implement event creation.
- Implement event details.
- Implement event editing.
- Implement event roles.

Deliverable: Complete event management.

## Phase 4 – Participants

- Implement event members.
- Implement manual participant addition.
- Implement Contact Picker.
- Implement invitations.
- Implement invitation acceptance.
- Implement role management.

Deliverable: Complete participant management.

## Phase 5 – Expense Management

- Create expense tables.
- Create category management.
- Implement expense creation.
- Implement multiple payers.
- Implement participant selection.
- Implement expense splitting.
- Implement receipt uploads.
- Implement expense approval.

Deliverable: Complete expense management.

## Phase 6 – Financial Engine

- Implement accurate monetary calculations.
- Implement split algorithms.
- Implement member balances.
- Implement settlement suggestions.
- Implement settlement recording.
- Implement settlement confirmation.
- Implement audit history.

Deliverable: Reliable financial engine.

## Phase 7 – Reports

- Dashboard statistics.
- Member-wise reports.
- Category-wise reports.
- Expense reports.
- Settlement reports.
- PDF export.
- Excel export.

Deliverable: Complete reporting module.

## Phase 8 – PWA

- Create manifest.
- Configure service worker.
- Configure offline shell.
- Implement IndexedDB.
- Implement offline expense queue.
- Implement synchronization.
- Test installation.

Deliverable: Installable EventSplit PWA.

## Phase 9 – Testing and Deployment

- Run automated tests.
- Fix permission issues.
- Validate financial calculations.
- Test mobile layouts.
- Verify RLS.
- Configure production environment.
- Deploy frontend.
- Configure Supabase production project.
- Configure custom domain.
- Verify production workflows.

Deliverable: Production-ready EventSplit.

---

# 25. DEPLOYMENT

Recommended deployment:

| Component | Platform |
|---|---|
| Frontend | Netlify or Vercel |
| Backend | Supabase |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Storage | Supabase Storage |
| Server functions | Supabase Edge Functions |
| Domain | Custom domain |

Configure environment variables securely.

Create separate Supabase development and production projects when appropriate.

Enable database backups according to the selected Supabase plan.

Deploy database migrations through Supabase CLI.

Do not manually modify production database structures without migrations.

---

# 26. IMPORTANT DEVELOPMENT RULES

Claude must follow these rules throughout implementation.

1. Use JavaScript and JSX for the React application.
2. Do not convert the frontend to TypeScript.
3. Use Supabase as the primary backend.
4. Do not introduce Firebase.
5. Do not introduce a separate Express server for the initial version.
6. Use Supabase PostgreSQL for relational data.
7. Use Supabase Auth for authentication.
8. Use Supabase Storage for files.
9. Use Supabase Realtime only where it adds value.
10. Use Edge Functions for sensitive business operations.
11. Enable RLS on all sensitive tables.
12. Never expose the service-role key.
13. Keep the financial calculation engine independent.
14. Use exact monetary arithmetic.
15. Use database transactions for financial operations.
16. Maintain audit history.
17. Make all pages responsive.
18. Do not change the established theme without approval.
19. Use reusable components.
20. Avoid duplicate code.
21. Keep frontend services separate from UI components.
22. Add loading, empty, error and success states.
23. Do not use hardcoded mock data in production features.
24. Do not create non-functional buttons.
25. Do not skip database migrations.
26. Do not weaken RLS to fix frontend access problems.
27. Never claim a feature is complete without testing it.
28. Maintain a project README.
29. Maintain an implementation checklist.
30. Keep the project runnable after every development phase.

---

# 27. FINAL ACCEPTANCE CRITERIA

The project is complete only when all the following work correctly.

- [ ] Users can register and log in.
- [ ] Users can create events.
- [ ] Users can invite participants.
- [ ] Users can assign event roles.
- [ ] Participants can join events.
- [ ] Users can add expenses.
- [ ] Users can add multiple payers.
- [ ] Users can select expense participants.
- [ ] All supported split methods work.
- [ ] Expense totals and shares match.
- [ ] Member balances are accurate.
- [ ] Settlement suggestions work.
- [ ] Partial settlements work.
- [ ] Payment confirmations work.
- [ ] Reports display real database data.
- [ ] PDF export works.
- [ ] Excel export works.
- [ ] Unauthorized access is blocked.
- [ ] RLS policies are tested.
- [ ] Receipt uploads are private.
- [ ] PWA can be installed.
- [ ] Offline expense synchronization works.
- [ ] Mobile and desktop layouts work.
- [ ] No critical console or runtime errors remain.

---

# 28. INSTRUCTIONS TO CLAUDE – START DEVELOPMENT

You are an experienced full-stack React and Supabase developer.

Your responsibility is to build EventSplit according to this complete specification.

Before implementing:

1. Inspect the existing project directory.
2. Identify whether an existing React application is present.
3. Preserve useful existing code and configuration.
4. Do not delete or overwrite existing working features without approval.
5. Review the Supabase configuration.
6. Prepare the database schema and migrations.
7. Create an implementation plan.
8. Identify missing environment variables.

Then follow the development phases in order.

## Development Workflow

For every phase:

1. Explain what will be implemented.
2. Identify the files that need to be created or modified.
3. Implement the complete functionality.
4. Create required database migrations.
5. Implement the corresponding Supabase security policies.
6. Connect frontend components to real Supabase data.
7. Test the functionality.
8. Fix errors before moving forward.
9. Update the project README.
10. Update the implementation checklist.

Do not skip important modules to save time.

Do not provide only code snippets when actual project implementation is requested. Work with the project files and implement the changes in the existing project directory.

If access to the Supabase project is not configured, create the SQL migrations and Edge Functions locally, document the required setup and continue implementing the frontend. Never pretend that a database migration has been applied when it has not.

## First Task

Start with **Phase 1 and Phase 2**:

- Inspect the project.
- Initialize or configure React + Vite.
- Configure Tailwind CSS.
- Configure React Router.
- Create the EventSplit design system.
- Build the responsive application layout.
- Create the Supabase client.
- Create the PostgreSQL migrations.
- Configure authentication.
- Implement the initial RLS policies.
- Implement login and registration.
- Test the database connection and authentication.

After completing these phases, provide a summary of:

- Files created.
- Files modified.
- Database migrations created.
- Supabase configuration required.
- Features completed.
- Tests performed.
- Remaining tasks.

Then continue with the next phase after the current phase is working correctly.

**Final instruction: Build EventSplit as a real, functional, secure and maintainable application, not merely a UI prototype.**
