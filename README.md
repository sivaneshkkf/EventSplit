# EventSplit

**Plan Together. Spend Together. Split Fairly.**

EventSplit is a group trip and event expense-splitting PWA for personal use with friends, family and colleagues. It is built with React, Vite, Tailwind CSS and Supabase, in plain JavaScript. The full specification is [`New Text Document.md`](New%20Text%20Document.md); where this README and the spec differ, the **Decisions** section below records why.

## Status

| Phase | Scope | State |
|---|---|---|
| 1 | Project setup, design system, routing, layout, login/registration | **Done** |
| 2 | Migrations, profiles, auth context, RLS, protected routes | **Done.** Migrations applied to the hosted project on 2026-12-17 (see below) |
| 3 | Events: list, create, overview, edit, status, delete, activity, roles in the UI | **Done.** Migration 8 applied to the hosted project on 2026-12-17 |
| 4 | Participants: manual entry, contact picker, invite links, accepting, roles, leave/remove | **Done.** Migration 9 applied to the hosted project on 2026-12-17 |
| 5 | Expenses: categories, multiple payers, selected participants, four split methods, receipts, approval, edit, void | **Done.** Migrations 10 and 11 applied to the hosted project on 2026-12-17 |
| 6 | Financial engine: balances, who pays whom, recording, confirming and rejecting payments, proof, audit log | **Done.** Migration 12 applied to the hosted project on 2026-12-17 |
| 7 | Reports and dashboard: statistics, charts, event reports, PDF, Excel, print | **Done.** Migration 13 applied to the hosted project on 2026-12-17 |
| + | Initial collection and event fund ([`INITIAL_COLLECTION_SPEC.md`](INITIAL_COLLECTION_SPEC.md)): contributions, payments, quick entry, fund ledger, fund-paid expenses, refunds, reversals, adjustments, offline drafts, reports | **Done.** Migration 14 (`20261217180000_initial_collection.sql`) applied to the hosted project on 2026-12-17 |
| 8 | PWA: installable, offline app shell, update prompt, offline expense creation with sync and conflict handling | **Done.** No database changes |
| 9 | Test hardening, notifications and settings screens, deployment config | **Done.** Migration 15 (`20261217190000_preferences_and_notifications.sql`) applied to the hosted project on 2026-12-17. Deploying the frontend is in [DEPLOYMENT.md](DEPLOYMENT.md) |
| Deploy | GitHub repository and Vercel hosting | **Live** at https://eventsplitkkf.vercel.app since 2026-12-19; pushes to `main` deploy automatically. Code at https://github.com/sivaneshkkf/EventSplit. Details in [DEPLOYMENT.md](DEPLOYMENT.md) → Live deployment |
| + | Redesign: landing page at `/` (overall statistics, My Events) and an event workspace with its own sidebar, event dashboard and Event Fund page | **Done.** Migration 16 (`20261219100000_event_stats.sql`) applied to the hosted project on 2026-12-19: `get_my_event_stats()` is security definer with an empty search path, executable by signed-in users and not by `anon`; 16 migrations in the remote history; advisors unchanged apart from one more expected lint 0029 (41 RPCs). The landing page and event dashboard show live totals |
| + | Mobile-first simplification ([`EventSplit_Mobile_First_Implementation_Spec.md`](EventSplit_Mobile_First_Implementation_Spec.md)): five event destinations with a phone bottom bar, compact Overview, participant edit/detail/notes, collection payment history, expense totals by payment source, one Split page with organizer review | **Done.** Migration 17 (`20261221100000_participant_details.sql`) applied to the hosted project on 2026-12-21 and verified read-only: `update_event_member`, `list_collection_payments`, `list_event_members` and `add_event_members` are security definer with an empty search path, callable by signed-in users and not by `anon`; `event_members.notes` is not readable through the table; 17 migrations in the remote history |
| + | [Groups and saved members](#groups-and-saved-members-2026-12-23): a Groups tab, reusable people, and adding them to events from groups or another event | **Done.** Migration 18 (`20261223100000_member_groups.sql`) applied to the hosted project on 2026-12-24 and verified read-only: RLS on the three new tables with owner-only reads and no direct writes, nothing for `anon`; the ten RPCs are security definer with an empty search path, callable by signed-in users only; `member-images` is private; existing event, participant, expense and collection rows unchanged; 18 migrations in the remote history; advisors list the expected lint 0029 (51 RPCs) and the leaked-password setting, nothing else |
| + | [Children's rates](#childrens-rates-2026-12-24): mark a participant as a child, who pays a percentage of an adult's part in the collection and in expenses | **Done.** Migration 19 (`20261224150000_child_rates.sql`) applied to the hosted project on 2026-12-24 and verified read-only: expected amounts, payments, expenses and shares identical before and after; everybody still an adult and the event at 50%; the new columns readable by members and not writable directly; helpers not callable, the RPCs for signed-in users only, all with an empty search path; 19 migrations in the remote history |
| + | [One link for everyone](#one-link-for-everyone-2026-12-24): one event link for the whole group; people choose their name and a manager approves them | **Done.** Migration 20 (`20261224180000_event_join_link.sql`) applied to the hosted project on 2026-12-24 and verified read-only: members, contributions, expenses, shares, invitations and profiles identical before and after; both new tables closed to API roles; the new RPCs for signed-in users only, all with an empty search path; 20 migrations in the remote history |

> **Phase 9 migration applied (2026-12-17).** `npx supabase db push --remote --yes` applied `20261217190000_preferences_and_notifications.sql`; the remote history has fifteen migrations. Read-only checks confirmed:
> - **Profile columns:** `default_currency` (default `'INR'`) and `notification_preferences` (default `{}`) exist with both check constraints. The existing profile has the defaults.
> - **Who can change what:** signed-in users may update only `full_name`, `phone`, `avatar_url` and the two new columns; never `email` or `id`. `anon` can update nothing.
> - **Triggers and functions:** the three triggers are enabled. Their functions are security definer with an empty search path, and not executable by `anon` or signed-in users. The preference validator is executable by signed-in users (the check constraint needs it) and not by `anon`.
> - **Policies:** `profiles` and `notifications` still have their 4 policies.
> - **Advisors:** `db advisors` is unchanged: lint 0029 for the 40 public RPCs (expected) and leaked-password protection.
>
> In the browser, signed in against the hosted data:
> - Settings loads with INR and all 10 notification types on;
> - Notifications shows its empty state;
> - Create event starts in INR;
> - no request failed.
>
> Saving a preference wasn't tried, to avoid changing your account (it's covered by the SQL and page tests).

> **Initial collection migration applied (2026-12-17).** `npx supabase db push --remote` applied `20261217180000_initial_collection.sql`; the remote history has fourteen migrations. Read-only checks confirmed:
> - **RPCs:** the 13 new ones and the replaced `get_event_balances` are security definer with an empty search path, executable by signed-in users and not `anon`.
> - **Tables:** all five new tables have RLS on with their read policy, and `authenticated` can't insert into them directly.
> - **Triggers:** all four are in place; the two expense triggers are deferrable.
> - **Receipts bucket:** `collection-receipts` is private (5 MB; JPEG, PNG, PDF) with its three policies.
> - **Expense payments:** `expense_payments.source` defaults to `member`, and `member_id` is now nullable.
> - **Data:** no collection data exists yet.
>
> Anonymous API calls to `get_event_collection` and `fund_transactions` are refused (HTTP 401). `db advisors` lists lint 0029 for the 40 public RPCs (expected) and the leaked-password setting; nothing else. In the browser, signed in against the hosted data:
> - the Collection tab shows "No initial collection";
> - Expenses and Report load;
> - Event settings shows the collection card.
>
> Not yet checked end to end with real money moving: no collection has been set up on the hosted project, to avoid creating data there.

> **Phase 7 migration applied (2026-12-17).** `npx supabase db push --remote` applied `20261217170000_dashboard.sql`; the remote history has thirteen migrations. A read-only check confirmed `get_my_dashboard` is security definer with an empty search path, executable by signed-in users and not `anon`; an anonymous call through the API is refused (HTTP 401). `db advisors` lists lint 0029 for the 27 public RPCs (expected) and the leaked-password setting; nothing else. Not yet checked: the dashboard signed in against the hosted data (the browser session had signed out), and the read-only query mode can't act as a user.

> **Phase 6 migrations applied (2026-12-17).** `npx supabase db push --remote` applied `20261217150100_receipt_helper_grants.sql` and `20261217160000_settlements.sql`; the remote history has twelve migrations. A read-only check confirmed the six settlement RPCs (security definer, executable by signed-in users, not `anon`), the internal helpers in `private` (not executable by API roles, except `can_change_settlement`, which the storage policies call as the signed-in user), the private `settlement-proofs` bucket (5 MB; JPEG, PNG, PDF) with its three policies, the new `review_note` and `proof_path` columns, the `settlements_reviewed_by_recipient` constraint gone, and `private.can_edit_receipts` no longer executable by `anon`. `db advisors` lists lint 0029 for the 26 public RPCs (expected) and the leaked-password setting; nothing else. In the browser, Balances and Settlements load from the hosted database without errors (the test event has no expenses yet, so both show their empty states).

> **Phase 5 migration applied (2026-12-17).** `npx supabase db push --remote` applied `20261217150000_expenses.sql`; the remote history has ten migrations. A read-only check confirmed the eight expense RPCs (security definer, executable by signed-in users, not `anon`), the internal helpers in `private` (not executable by API roles), the three `expense-receipts` storage policies (members read, submitter or managers upload, remove unreferenced) and the 11 default categories. `db advisors` lists lint 0029 for the 20 public RPCs (expected) and the leaked-password setting; nothing else. One leftover: `private.can_edit_receipts` (used by the storage policies) is also executable by `anon`. That's harmless, because `anon` has no access to the `private` schema. Migration 11 (`20261217150100_receipt_helper_grants.sql`) tidies it and can go out with the next push.

> **Phase 4 migration applied (2026-12-17).** `npx supabase db push --remote` applied `20261217140000_participants.sql`; the remote history has nine migrations. A read-only check confirmed the ten participant RPCs (security definer, signed-in users only, not `anon`), the four internal helpers in `private` (not callable by API roles), and that `authenticated` can no longer select `event_members.phone` or `email`. `db advisors` lists lint 0029 once per RPC (expected: they are the API and check the caller themselves) and the leaked-password setting below; nothing else.

> **Phase 3 migration applied (2026-12-17).** `npx supabase db push --remote` applied `20261217130000_event_management.sql`; the remote history lists all eight migrations. A read-only check confirmed the four functions (`create_event`, `delete_event` security definer; `list_my_events`, `get_event_summary` security invoker; none callable by `anon`), the `events_audit_update` trigger, and the private `event-covers` bucket (5 MB, JPEG/PNG/WebP) with its three policies. `db advisors` now lists the two expected lint-0029 warnings for `create_event` and `delete_event`, plus **leaked password protection is off** (an Auth setting: Dashboard → Authentication → Attack Protection; it may need a paid plan).

> **Supabase is connected.** `.env.local` points at the hosted project `gijnvvqovipsuhgasanq` (EventSplit), and the CLI is logged in and linked to it. On 2026-12-17, `npx supabase db push --remote` applied all seven migrations (six, then a seventh that moves the RLS helpers to the `private` schema). `npx supabase migration list --remote` shows them all in the remote history, and the security advisor finds no issues. Read-only checks on the live database confirmed what's listed under [Testing](#testing). Still to do by hand: the Site URL and redirect URLs (step 3 below). Before the push, the migrations were also checked against PGlite (Postgres 17 in WebAssembly) with stand-ins for Supabase's `auth` and `storage` schemas (see [Testing](#testing)).

## Quick start

Requires Node **22.13+** (installed: 22.13.1).

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in the two values
npm run dev                         # http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server on port 5173 |
| `npm run build` / `npm run preview` | Production build / serve it |
| `npm test` | Vitest + React Testing Library (410 tests in 29 files) |
| `npm run lint` | oxlint |
| `npm run supabase -- <args>` | The Supabase CLI (installed as a devDependency) |

## Supabase setup

Done for the hosted project `gijnvvqovipsuhgasanq`: steps 1, 2 and 4a (2026-12-17). Step 5 wasn't needed because the project had no users yet. Step 3's Site URL and redirect URLs were set to the live address on 2026-12-24 ([DEPLOYMENT.md](DEPLOYMENT.md)). These steps are kept here for a new environment, such as production.

1. **Create a project** at [supabase.com](https://supabase.com) (or run one locally; see step 4b).
2. **Frontend env**: in `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Dashboard → Project Settings → API). Only the anon/publishable key goes here. **Never put the service-role key in a `VITE_` variable.** Restart `npm run dev` afterwards.
3. **Auth settings** (Dashboard → Authentication):
   - Site URL: `http://localhost:5173` (and your production URL later).
   - Redirect URLs: `http://localhost:5173/**`. This is needed for the email-verification and password-reset links.
   - Email provider: on, with **Confirm email** off (the owner's choice, 2026-12-24): new accounts are signed in straight away. Nothing in the app trusts an email address for access; events are joined through invite links only. With it on, the app shows "Check your email" instead, and still works.
   - Password: minimum length **8**, requirement **letters and digits**. This matches the form validation and `supabase/config.jsonc`.
4. **Apply the migrations**, using one of these:
   - a. Hosted project:
     ```powershell
     npx supabase login
     npx supabase link --project-ref <your-project-ref>
     npx supabase db push --remote
     ```
     Add `--dry-run` first to see what would be applied. A hosted push asks for confirmation; `--yes` gives it.
   - b. Local stack (needs Docker Desktop, which isn't installed yet): `npx supabase start`, then `npx supabase db reset`. Put the printed API URL and anon key in `.env.local`.
5. **Backfill profiles** (only if accounts were created before step 4). The sign-up trigger creates profiles for new users only. For existing users, run this in the SQL editor:
   ```sql
   insert into public.profiles (id, full_name, email)
   select id, raw_user_meta_data ->> 'full_name', email from auth.users
   on conflict (id) do nothing;
   ```
6. **Check it**: register, click the email link, and you land on the dashboard. The **Database connection** card should say *Connected*. That proves the trigger, RLS and the client work end to end.

Optional: Google OAuth (spec §5.1) is not wired up. It needs a provider configured in Supabase first.

## Decisions

These were decided with the user on 2026-12-17. The spec leaves them open.

| Topic | Decision |
|---|---|
| Expense approval setting | `events.require_expense_approval boolean not null default true` |
| Member statuses | `invited, active, left, removed`. Members leave by status change, never by delete |
| Invitation statuses | `pending, accepted, expired, revoked` |
| Invitation lifetime | 7 days (`invitations.expires_at` default) |
| Receipt size limit | 5 MB; JPEG, PNG and PDF only (bucket and `attachments` CHECK) |
| Actor ids | Event-scoped actor columns (`submitted_by`, `approved_by`, `reviewer_id`, `invited_by`, `uploaded_by`, `changed_by`, `settlements.created_by` and `confirmed_by`, `audit_logs.actor_id`, `event_activity.actor_id`) hold **`event_members.id`**. Non-event columns (`events.created_by`, `expense_categories.created_by`, `notifications.user_id`, `user_devices.user_id`) hold `profiles.id` |
| Offline idempotency for expenses | The client-generated UUID is `expenses.id`, so a replayed offline submit finds the existing row |
| Extra libraries (approved) | `@hookform/resolvers` (connects React Hook Form to Zod); `jsdom`, `@testing-library/jest-dom` and `@testing-library/user-event` (dev, for tests); `supabase` (dev, the CLI); `recharts`, `exceljs`, `jspdf` (Phase 7; listed in the spec); `dexie` (offline drafts and the offline data copy; listed in the spec); `vite-plugin-pwa` (dev; manifest and Workbox service worker; listed in the spec) |

### Assumptions to confirm (the spec is silent)

These are implemented as described and are easy to change:

- **Audit logs** can be read by the organizer and admins only. The **activity feed** can be read by all members.
- **Custom categories** are per user. Their creator can see them, and so can members of any event that has an expense in that category. Users can manage only their own. (An event-scoped alternative would need an `event_id` column.)
- **Profiles** can be read and edited only by their owner. Other members' names come from `event_members.display_name`. Showing other members' avatars needs a limited read path; that is a Phase 4 decision.
- **Sign out** signs out this device only (Supabase `scope: 'local'`), so it also works offline.
- New events default to status `draft`, `start_date` is required, and an event's **currency is locked** once it has expenses.
- `expenses.notes` was added, because spec §6.1 lists a Notes field that §11 omits. `expenses.category_id` is required.
- Only the recipient confirms or rejects a payment, except that the organizer or an admin does it for a recipient who has no account (Phase 6; enforced in the RPCs, which replaced the `settlements_reviewed_by_recipient` constraint).
- Status badge colours follow the design-system suggestion. Badge text stays dark and each status shows a coloured dot and a label, so colour is never the only signal.
- `axios` (listed in spec §2.1) is not installed. `@supabase/supabase-js` covers every API call so far.

### Deviations from the spec

- `src/services/supabase.js` doesn't throw at import time when the env vars are missing. It exports `null`, and `requireSupabase()` throws a clear error. That way the app still renders and explains the setup, instead of showing a blank page.
- The Supabase CLI v3 writes `supabase/config.jsonc` instead of `config.toml`.
- **Splits are chosen on Split Management, not on Add expense** (user's request, 2026-12-19). The spec puts the split method on the expense form (§6.1, §7). A new expense is shared equally by everyone; changing it is a second step. No database change: the split still goes through `update_expense`.
- **People added later are not added to saved expenses by themselves** (2026-12-24). An expense is shared by the people chosen when it was saved. A manager sees a card on Participants and Split for anyone who shares no expense, or who was added after an equal expense that everybody in the event then shares. **Add to expenses** ticks those expenses, shows each share before and after, and saves each through `update_expense` (history, version check). Custom, percentage and weighted splits are changed by hand. The split table says "No share", not "Settled", for someone with nothing contributed, paid or shared.
- **The landing page has no money cards** (user's request, 2026-12-19): the redesign spec asked for Total Members, Total Collected, Total Expenses, Pending Collection and Remaining Event Fund across events; those figures are per event, so they live on the event cards and the event dashboard.
- **Mobile-first spec (2026-12-21):**
  - "Edit event details" and "Event settings" both open the organizer's settings page (`#details` / `#collection`); there is no separate edit page.
  - Net balance sign convention: **positive = gets money back, negative = owes**, always shown with a "Gets back" / "Owes" label. Net = contributed − refunded by the fund + paid personally − share + confirmed payments sent − confirmed payments received. The spec's "+ refunds received" is written from the other side: a refund the fund pays a member reduces what they are still owed, so it is subtracted here. All nets add up to what the event fund holds (the fund is its own counterparty).
  - The Description field is shown only on older expenses that already have one (the spec's form has no description).
  - Payment source "Mixed" (the fund paid part, people the rest) is kept, because existing records use it; the totals split it by payment row, so Event fund + Personal payments = Total.
  - Lists are tables at every size instead of the spec's cards (asked for on 2026-12-21). Each table drops its less important columns as **it** gets narrower (container queries, so it also fits beside the tablet sidebar and inside cards), and a cell carries those details instead. Participants keep the card list too, with a List / Table switch remembered on the device (it opens as a table since 2026-12-25). Collections open sorted by most received. On a phone the participants table keeps real columns (Participant, Collected, Payment, actions); contact and invite link are in the details, one tap away.
  - Filters sit behind a **Filters** button (with a count of the filters that are on and "Clear filters"); the search box stays in view. The landing page's status tabs stay visible.
  - Reports and Activity stay as pages, reached from the event menu ("⋯"), not from the main navigation.
- **React Router 7**, not 8: v8 needs Node ≥ 22.22 and this machine has 22.13.1. Upgrade Node to move to v8.

## Architecture

```text
src/
  components/  common/ (Button, Avatar, Badge, StatusBadge, Card, Menu, Logo, Spinner)
               forms/ (Field, TextField, PasswordField, SelectField, TextareaField, SearchField)
               feedback/ (EmptyState, ErrorMessage, Skeleton, FullPageLoader, ErrorFallback, SetupNotice)
               layout/ (MainLayout, TopBar, HeaderActions, SkipLink, navStyles, PageHeader, AuthLayout,
                        EventWorkspaceLayout, EventSidebar, EventBottomNav, EventMenu)
               modals/ (Modal, ConfirmDialog, Drawer)   tables/ (DataTable)   cards/ (StatCard)
  config/      constants, navigation (settings path, event workspace nav, old-path redirects), queryClient
  context/     AuthContext (session provider), eventMembershipContext
  features/    authentication/ (Login, Register, ForgotPassword, NewPassword, Profile forms, resend verification)
               event-management/ (EventForm, EventStatusCard, DeleteEventCard, ActivityList, eventFilters)
               event-management/allEvents/ (the landing page: AllEventsHeader, AllEventsTabs, AllEventsPanels,
                        EventPhotoCard, allEventsRules, allEventsPrefs)
               settings/ (AppSettings, AccountCard: the landing page's Settings tab)
  hooks/       useAuth, useProfile, useMyMembership, useCurrentEventId, useSignOut, usePageTitle
  pages/       auth/, events/ (All Events landing page, create, event overview, settings, activity), collection/ (collection,
               event fund), settings/, participants/ (invite), system/
  routes/      routes.jsx (route table), RequireAuth, GuestOnly, RequireEventMember, RequireEventRole, Redirects, ScrollPosition
  services/    supabase.js, auth.service.js, profile.service.js, member.service.js, event.service.js
  styles/      index.css (Tailwind v4 + palette tokens)
  utils/       errors, redirect, ids, initials, cn, money (paise parsing/formatting), dates
  validations/ auth.schemas.js (Zod)
supabase/
  config.jsonc
  migrations/  6 SQL migrations (below)
tests/         Vitest + RTL
```

Rules the code follows:
- Components never call `supabase` directly. They use `src/services/*.service.js` through TanStack Query hooks.
- Every async action has loading, empty, error and success states. Submit buttons disable while pending. Validation errors sit next to their field. Toasts use Sonner.
- Mobile-first. The landing page has its own header and tabs ([All Events](#all-events-the-landing-page-2026-12-23)). The other pages use one of two layouts:
  - **MainLayout** (create event, notifications, profile): a top bar with the way back to All Events, notifications and the profile menu. No sidebar or bottom bar.
  - **EventWorkspaceLayout** (`/events/:eventId/*`): the event's own sidebar, grouped Overview / Management / Financial / Other, with the user, **All Events** and **Logout** at the foot. From `md` up it is persistent and collapsible (icons only, remembered); on phones a menu button opens it as a slide-out drawer that closes when you pick a page.

  The page never scrolls sideways. Tables keep their most important columns when narrow (`DataTable` `hideBelow` / `hideFrom`, measured on the table's own width), and anything still too wide scrolls inside the table.

### Routes

| Path | Guard | Built in |
|---|---|---|
| `/login`, `/register`, `/forgot-password`, `/verify-email` | GuestOnly (signed-in users are forwarded to `?redirect=`) | Phase 1–2 ✅ |
| `/reset-password` | Needs the recovery session from the email link | Phase 2 ✅ |
| `/invite/:token` | Public. Signed-out users are sent to sign in, then back | Phase 4 ✅ preview and join |
| `/join/:token` | Public. The event's one link for everyone. Signed-out users are sent to sign in, then back | Choose your name, ask to join, wait for approval |
| `/` | RequireAuth | All Events, the landing page: Events, Groups, Summary and Settings tabs (`?tab=`), search and status filters (`?q=`, `?status=`), the open group (`?group=`) |
| `/events/create`, `/profile` | RequireAuth → MainLayout | ✅ |
| `/events/:eventId/overview` | RequireAuth → RequireEventMember → EventWorkspaceLayout | Overview (compact) |
| `/events/:eventId/participants` | … (management actions by role) | Phase 4 ✅ |
| `/events/:eventId/collections` | … (actions by role) | Initial collection ✅ |
| `/events/:eventId/expenses`, `/expenses/create`, `/expenses/:expenseId`, `/expenses/:expenseId/edit` | … (edit rights checked per expense) | Phase 5 ✅ |
| `/events/:eventId/split` (`?view=splits`, `payments`, `fund`) | … (actions checked per payment; finalize: organizer) | Split: results, expense splits, payments, event fund |
| `/events/:eventId/dashboard`, `/members`, `/collection`, `/splits`, `/fund`, `/settlements` | — | Redirect to overview, participants, collections, split, split?view=fund, split?view=payments |
| `/events/:eventId/reports`, `/activity` | … | Phase 7 ✅, Phase 3 ✅ |
| `/events/:eventId/settings` | … → RequireEventRole(organizer) | Phase 3 ✅ |
| `/notifications` | RequireAuth → MainLayout | Phase 9 |
| `/settings` | RequireAuth | Redirects to `/?tab=settings` |
| `/unauthorized`, `*` | — | ✅ |

Old links keep working and redirect, with their query string: `/dashboard` and `/events` → `/`; `/events/:id` and `…/overview` → `…/dashboard`; `…/members` → `…/participants`; `…/collection` → `…/collections`; `…/split` → `…/splits`. Notification links use the new paths.

Every screen is built; the temporary "arrives in a later phase" screen was removed in Phase 9.

## Database (Phase 2)

| Migration | Contents |
|---|---|
| `20261217104252_base_utilities.sql` | `set_updated_at()` trigger function |
| `20261217104300_profiles.sql` | `profiles`; `on_auth_user_created` and email-sync triggers; own-row RLS; column grant (`full_name`, `phone`, `avatar_url`) |
| `20261217104400_core_tables.sql` | `events`, `event_members`, `invitations`, `expense_categories` (with the 11 defaults), `expenses`, `expense_payments`, `expense_splits`, `settlements`, `settlement_allocations`, `attachments`, `expense_approvals`, `expense_revisions`, `notifications`, `audit_logs`, `event_activity`, `user_devices`; constraints, indexes and integrity triggers |
| `20261217104500_rls_helpers.sql` | `current_member_id`, `has_event_role`, `is_event_member`, `is_event_organizer`, `can_manage_event`, `can_view_event` (security definer, `search_path = ''`, authenticated-only) |
| `20261217104600_rls_policies.sql` | RLS on all 16 tables, explicit grants, column-level write grants |
| `20261217104700_receipts_storage.sql` | Private `expense-receipts` bucket (5 MB, JPEG/PNG/PDF) and storage policies |
| `20261217110340_move_rls_helpers_to_private.sql` | Moves the six RLS helpers from `public` to a new `private` schema, which the Data API doesn't expose, so they can't be called at `/rest/v1/rpc/...`. `anon` has no usage on `private`. Existing policies are unchanged, because they point at the functions themselves. |

**RLS helpers live in `private`.** New policies and RPCs must call `private.current_member_id(...)`, `private.has_event_role(...)`, `private.is_event_member(...)`, `private.is_event_organizer(...)`, `private.can_manage_event(...)` and `private.can_view_event(...)`. Never add `private` to the API's exposed schemas.

Integrity enforced by the database itself:
- Composite foreign keys `(event_id, member_id) → event_members(event_id, id)` stop any row from pointing at a member of another event. A trigger does the same for `expense_payments` and `expense_splits`.
- A **deferred constraint trigger** rejects any transaction where `sum(payments) ≠ amount` or `sum(splits) ≠ amount` (spec §7.6).
- Each event has at most one active organizer, the organizer is a registered user, and each user has at most one active membership per event.
- Settlements: `from ≠ to`, `amount > 0`, `unique (event_id, idempotency_key)`, and only the recipient can be recorded as confirmer.
- Invitations store only a SHA-256 `token_hash`, which API roles can't select. There is at most one pending invitation per member.

Security model: the browser **reads** through RLS and **writes** only to `profiles` (its own name and phone), `events` (organizer, editable columns), `notifications.is_read`, its own custom categories and its own devices. Everything else is written by security-definer RPCs in later phases. Each RPC checks membership and role with the helpers above, and writes `audit_logs` in the same transaction. `anon` has no table access.

## Event management (Phase 3)

| Screen | What it does |
|---|---|
| **My Events** (`/events`, *now [All Events](#all-events-the-landing-page-2026-12-23) at `/`*) | Search (name, place, type), type / status / date filters, four sort orders, grid or list view (remembered). Filters live in the URL. Empty, loading, error and "no matches" states |
| **Create event** (`/events/create`) | Spec §5.3 form: name, type, description, location, dates, currency, budget, expense approval and an optional cover image. **Create event** sets the status from the dates (upcoming, active or completed); **Save as draft** keeps it a draft |
| **Overview** | Header with cover, type, dates, location and member count; cards for total spending, participants, transactions and pending settlements (real totals, zero until expenses exist); details, participant list and recent activity |
| **Activity** | Every change to the event, newest first, for all members |
| **Settings** (organizer only) | Edit details, change the cover, change the status (cancel, archive and complete ask first), and delete the event after typing its name |
| **Header search** and **dashboard** | Search from any page opens the event list; the dashboard shows up to four of your events, current ones first |

Roles in the UI: each event card and header shows your role. Settings and **Edit event** appear for the organizer only. The server enforces the same rules: RLS refuses event updates from anyone but the organizer, and the RPCs check the role themselves.

Migration `20261217130000_event_management.sql`:

| Object | Kind | Notes |
|---|---|---|
| `create_event(...)` | RPC, security definer | Inserts the event and the caller's **active organizer membership**, plus `audit_logs` and `event_activity` rows, in one transaction. `p_request_id` makes it idempotent: a retried submit returns the event it already created. A new event may only start as draft, upcoming, active or completed |
| `delete_event(id, name)` | RPC, security definer | Organizer only; the typed name must match. Deletes the child rows that point at members, then the event |
| `events_audit_update` | Trigger | Every event UPDATE writes an `audit_logs` row with only the changed fields (old and new) and a readable `event_activity` line. No-op updates write nothing |
| `list_my_events()` | Function, security invoker | Your events with your role and the invited + active member count |
| `get_event_summary(id)` | Function, security invoker | Member count, approved total and count, pending expenses, pending settlements, all expenses |
| `event-covers` | Private bucket | 5 MB, JPEG/PNG/WebP, `{event_id}/{uuid}.{ext}`; members read through signed URLs, only the organizer uploads or removes |

Phase 3 decisions (the spec leaves these open; easy to change):
- **RPCs instead of Edge Functions for events.** Spec §13 lists a `create-event` Edge Function, but §13 also says to use Postgres functions for atomic work, and the function would only forward to the RPC. Calling the RPC directly keeps the same server-side checks with one less hop and nothing extra to deploy. Edge Functions are still planned where they add something (exports, notifications).
- Editing stays a direct, RLS-limited UPDATE, audited by the trigger, so no edit path can skip the audit log.
- Supabase's advisor will list `create_event` and `delete_event` under lint 0029 (security-definer functions callable by signed-in users). That is intended: they are the API, and each checks the caller itself.
- Deleting an event removes its cover through the Storage API first, because SQL can't delete Storage files. Receipt files are **not** removed yet (see Phase 5 decisions).
- The event status is set by the organizer; it doesn't change on its own when the dates pass.
- Currencies offered: INR (default), USD, EUR, GBP, AED, SGD, THB, MYR, LKR, NPR, AUD, CAD. All have 2 decimal places, which the money engine assumes.
- `src/utils/money.js` holds the money engine's parsing and formatting now (amounts as integer paise); Phase 6 adds the rest.

## Participants (Phase 4)

| Screen | What it does |
|---|---|
| **Participants** (`/events/:id/members`) | Everyone in the event with avatar (initials), name, role, whether they've joined, and phone/email where you may see them. Search, and a switch for former members. Per-person actions depend on your role (below) |
| **Add participant** | Manual entry (spec §5.4 Method 2): name, mobile, email, role (organizer only) and an optional invite link, created in the same step |
| **From contacts** | Contact Picker (Method 1), shown only where the browser supports it (Chrome on Android over HTTPS). Only the picked contacts are read; they're shown for review and editing, with duplicates flagged, and nothing is saved until you confirm |
| **Invite link** | Method 3: a link for one person, shown once with Copy, WhatsApp and the system share sheet. One live link per person; a new one replaces the old |
| **Invitation** (`/invite/:token`) | Signed out: sign in or register, then back. Signed in: what the event is, who invited you and who you'll join as; then **Join event**. Expired, cancelled, used and already-a-member links each get their own explanation |

**How an invited person gets in (2026-12-24).** Open the link → create an account (or sign in) → **Join event** → the event. (There is an extra email step only if **Confirm email** is turned on in Supabase.) Signing up alone gives no access: joining is what links the account to the person the organizer added. The opened invitation is remembered on that device for seven days (`eventsplit.pendingInvite`, `src/utils/pendingInvite.js`), so signing in from anywhere leads back to it, and All Events shows a "You're invited to …" card until they join or dismiss it. With no events, All Events also offers **Join with a link**, which takes a pasted link or the whole message.

Who can do what (UI and server agree; the server decides):

| Action | Organizer | Admin | Participant |
|---|:-:|:-:|:-:|
| Add people | ✓ (as admin or participant) | ✓ (participants only) | — |
| Create or cancel invite links | ✓ | ✓ | — |
| Remove someone | ✓ (anyone but themself) | ✓ (participants only) | — |
| Make admin / make participant | ✓ | — | — |
| Make organizer (hand over the event) | ✓ (to someone who has joined; they become admin) | — | — |
| Leave the event | — (hand over first) | ✓ | ✓ |

Migration `20261217140000_participants.sql`: RPCs `add_event_members`, `remove_event_member`, `leave_event`, `change_member_role`, `transfer_ownership`, `create_invitation`, `revoke_invitation`, `get_invitation`, `accept_invitation`, `list_event_members`. Each checks the caller's role itself and writes `audit_logs` and `event_activity` in the same transaction. Accepting notifies the organizer and whoever sent the link (`notifications`, shown in a later phase).

Phase 4 decisions (the spec leaves these open; easy to change):
- **People exist before they have an account.** Added people are `event_members` rows with status `invited` and no `user_id`. They count as members (and will be in splits from Phase 5). Accepting a link links the account to that same row and makes it `active`, so anything already recorded for them stays. The organizer's chosen name is kept.
- **Invite links belong to one person.** The token is 32 random bytes (base64url, 43 characters) made on the server; only its SHA-256 is stored. Links last 7 days, work once, and are cancelled when the person is removed or a new link is made.
- **Contact details are private to managers.** `phone` and `email` can no longer be selected from `event_members` directly. `list_event_members` returns them to the organizer and admins, and to each person for their own row. Invitation details are for managers only.
- **No duplicates.** Within an event, names (ignoring case), emails and phone numbers (digits only) must be unique among current members. This also stops a double-tap from adding someone twice.
- **Leaving and removing are status changes** (`left`, `removed`); the rows stay for history. Someone removed can be added again as a new member. Removing someone who still owes money will need a check once balances exist (Phase 6).
- **Avatars are initials.** Other people's profiles aren't readable (Phase 2 decision), so photos would need a limited read path; initials are used for now.
- **RPCs instead of Edge Functions** for `invite-member` and `accept-invitation`, for the same reason as Phase 3.
- **Paid, share and outstanding balance** per person (spec §5.4) were added to the participant list in Phase 6.

## Expenses (Phase 5)

| Screen | What it does |
|---|---|
| **Expenses** (`/events/:id/expenses`) | Total spent (approved only), your share, and what's waiting for approval. Search (title, notes, payer), category, status and date filters, and "only expenses I'm in". Each row: category, title, amount, payers, date, people, receipts, your share and status |
| **Add expense** (`/expenses/create`) | Title, amount, category (plus your own custom categories), date, description, notes. **Paid by** one person or several (with a running "covered / left" total). **Shared by** is a summary only: a new expense is shared equally by everyone on the event; the split is changed on Split Management. Receipts (JPG, PNG, PDF up to 5 MB, at most 5) upload after the expense is saved |
| **Expense details** (`/expenses/:id`) | Amount, who paid what, each person's share, receipts (thumbnails and links through signed URLs), and its history (added, edited, approved or rejected with the comment, voided). Review banner for the organizer and admins; "waiting" or "rejected, here's why" for the submitter |
| **Edit expense** (`/expenses/:id/edit`) | The same form, loaded with the expense; its split is kept and shown as a summary with a link to Split Management. If a new amount no longer fits a custom or percentage split, it says so and doesn't save. Saves only if nobody changed it meanwhile; otherwise it says so and offers to reload |
| **Split Management** (`/events/:id/splits`) | **Expense splits**: every expense (not voided) with its split method, how many share it and your share. **Change split** (for the expenses you may edit) opens a dialog: tick who shares it and pick equally, amounts, percent or weights, with each share previewed live. It saves through the same `update_expense` RPC with the loaded version, so the same rules apply (a participant's change goes back for approval; an approved one edited by the organizer or an admin stays approved). `?expense=<id>` opens a dialog directly (used by the expense form and details). Balances and who pays whom follow below |

Who can do what (UI and server agree; the server decides):

| Action | Organizer | Admin | Participant |
|---|:-:|:-:|:-:|
| Add an expense | ✓ approved at once | ✓ approved at once | ✓ pending while approval is on, else approved |
| Edit an expense | ✓ any not voided | ✓ any not voided | own only, while pending or rejected (resubmits it) |
| Approve or reject | ✓ others' pending | ✓ others' pending | — |
| Void | ✓ | — | — |
| Add or remove receipts | ✓ | ✓ | own expenses |

Nobody reviews their own expense. Cancelled and archived events are read-only.

Migration `20261217150000_expenses.sql`: RPCs `create_expense`, `update_expense`, `approve_expense`, `reject_expense`, `void_expense`, `add_expense_attachment`, `remove_expense_attachment` and `create_expense_category`, with internal helpers in `private`. Every RPC checks the caller's role, writes `audit_logs` and `event_activity` in the same transaction, and keeps an `expense_revisions` row with the before and after for each version. Notifications go to the organizer and admins when something needs review, and to the submitter when their expense is approved, rejected, edited or voided (shown in a later phase). The upload rule on `expense-receipts` is tightened to the expense's submitter, the organizer and admins, and a delete rule allows removing only files no receipt record points at.

Phase 5 decisions (the spec leaves these open; easy to change):
- **The server computes the shares.** For equal, percentage and weighted splits the client sends only who is in and their percent or weight; `private.allocate_shares` splits the paise with the same largest-remainder rule as `src/utils/money.js` (leftover paise to the largest remainders, ties to the smaller member id), so the preview and the stored shares match. Custom amounts are stored as entered and must add up. Amounts with more than 2 decimals are refused, never rounded. `payments = amount = shares` is checked by the RPC with a clear message and again by the deferred balance trigger.
- **One copy of the money engine, in `src/utils/money.js`.** The money-engine skill suggests `supabase/functions/_shared/money` so Edge Functions can share it. With RPCs instead of Edge Functions, the server side is SQL, and the browser copy lives with the rest of the app. Phase 6 adds balances and settlements to the same file.
- **Editing.** Participants can edit their own expense only while it's pending or rejected (the role reference's suggestion); editing a rejected one sends it for approval again. The organizer and admins can edit approved expenses; they stay approved and the change shows in the history. Every edit carries the version it was loaded with (optimistic locking, error `PT409`, which PostgREST returns as HTTP 409).
- **Void, not delete.** Voided expenses stay visible, crossed out, with their receipts and history, and never count. Only the organizer voids. There's no hard delete of a single expense.
- **A reason is required to reject**, so the submitter knows what to fix. Approving takes an optional comment.
- **Members who left** stay on the expenses they're already in (and can stay there when the expense is edited), but can't be added to new ones. People who were added but haven't joined yet (`invited`) can pay and share.
- **Custom categories belong to the person who made them** and can be used in any of their events; others see the name on expenses that use it. Adding a name that already exists picks the existing one. Unused custom categories can be deleted.
- **Receipts upload after the expense is saved** (the storage path includes the expense id). If an upload fails, the expense is still saved and the toast says which receipt failed; it can be added again from the details page. If recording an uploaded file fails, the file is removed again.
- **Known gap:** deleting a whole event removes its expenses and receipt records, but the receipt files stay in the private bucket (the storage delete rule needs the expense to still exist). They are unreachable by anyone but the service role. A clean-up (an Edge Function or a scheduled job with the service role) can follow in Phase 9.
- **Expenses can be created offline** (Phase 8): see [PWA and offline](#pwa-and-offline-phase-8).

## Balances and settlements (Phase 6)

| Screen | What it does |
|---|---|
| **Balances** (`/events/:id/split`, the "Balances" tab) | Your balance, total spent and what's waiting for confirmation. **Who pays whom**: the fewest payments that settle everyone (yours first), each with a button to record it. **Everyone's balance**: paid, share, paid back or received, the balance with a sign and a word ("Gets back +₹4,000.00", "Owes −₹3,000.00", "Settled"), and anything marked as paid but not confirmed |
| **Settlements** (`/events/:id/settlements`) | Record a payment; "Waiting for you to confirm" for payments sent to you; the full payment history with status, method, reference, date, who recorded it, notes and proof, filtered by status or "only my payments". Confirm (with a second look), reject (reason required), cancel, attach proof |
| **Participants** | Each person showed paid, share and balance here until 2026-12-24; shares and balances are now on the Split page only |
| **Activity → Audit log** | For the organizer and admins: every change with who made it and the values before and after |

Who can do what (UI and server agree; the server decides):

| Action | Organizer | Admin | Participant |
|---|:-:|:-:|:-:|
| See everyone's balances and payments | ✓ | ✓ | ✓ |
| Record a payment | ✓ between anyone | ✓ between anyone | ones they made or received |
| Confirm or reject | ✓ payments to them, and to people without an account | same as organizer | payments to them |
| Cancel a pending payment | ✓ | ✓ | ones they recorded or paid |
| Attach proof to a pending payment | ✓ | ✓ | ones they recorded or paid |
| Read the audit log | ✓ | ✓ | — |

Migration `20261217160000_settlements.sql`:
- `get_event_balances` returns, per member, paid and share (approved expenses only), paid back and received (confirmed payments only), what's pending in and out, and the balance `paid − share + paid back − received`. Members only. People who left or were removed are included, because their history still counts.
- `record_settlement`, `confirm_settlement`, `reject_settlement`, `cancel_settlement` and `attach_settlement_proof` check the caller's role and write `audit_logs`, `event_activity` and a notification in the same transaction.
- A payment can't be more than the payer owes or the receiver is owed, checked against confirmed balances when it's recorded **and again when it's confirmed**. Both take a per-event lock, so two confirmations can't overshoot together. Paying yourself, three decimals and future dates are refused.
- Every record carries a request id generated when the form opens, so a double submit or a retry returns the first payment instead of adding a second.
- New private bucket `settlement-proofs` (JPG, PNG, PDF, 5 MB; `{event_id}/{settlement_id}/{uuid}.{ext}`): members read; the payer, the recorder, the organizer and admins upload while the payment is pending; only files no payment points at can be deleted.
- New columns `settlements.review_note` (why it was rejected or cancelled) and `proof_path`.

Phase 6 decisions (the spec leaves these open; easy to change):
- **Everyone sees everyone's balance.** Members can already see every expense and share, so the balances reveal nothing new, and "who pays whom" needs them. (The role reference suggested asking; this is the default chosen.)
- **The receiver confirms.** When the receiver has no account in the event (added by name and not joined, or gone), the organizer or an admin confirms or rejects for them; otherwise those payments could never be confirmed. This replaces the old `settlements_reviewed_by_recipient` constraint; `confirmed_by` records who reviewed. Nobody confirms a payment they made.
- **When the receiver records a payment, it's confirmed at once** ("Bala paid me ₹1,000 in cash"): they're the one who would confirm it. When the payer or a manager records it, it waits.
- **Suggestions count pending payments as done**, so nobody is asked to pay again what they've already marked as paid. The amount you can record is still capped by the confirmed balances.
- **Ties in the suggestions go to the smaller member id**, so the list is the same every time. The spec's §9.1 example table doesn't add up; the money-engine skill's corrected table is what the tests check.
- **EventSplit never says money moved.** It says "marked as paid", "waiting for … to confirm", "confirmed received". It doesn't connect to UPI or a bank.
- **Left and removed members keep their balance** and can still pay or be paid, so leaving doesn't erase a debt. Removing someone who still owes isn't blocked; their balance stays visible.
- **The "Split" tab is called "Balances"** (sidebar and event tabs), because splitting happens on each expense and this screen is about who owes whom. The route stays `/split`.
- **The audit log is a view, not a separate screen:** a switch on the Activity tab, for the organizer and admins only (as the RLS already allows).
- **Recording and confirming payments need a connection**, as spec §16 says.

## Reports and dashboard (Phase 7)

| Screen | What it does |
|---|---|
| **Dashboard** (`/dashboard`, *replaced by the landing page in the redesign below*) | Total, active, upcoming and completed events; **your spending** (your share of approved expenses, with the group total), **you need to pay** and **you will receive**, across every event you're active in; quick actions (create event, add expense, invite participant, view settlements, for your current event); your events; monthly spending (12 months) and spending by category; payments waiting on you; recent expenses; recent activity. With events in more than one currency, a switch picks the currency; amounts are never added across currencies |
| **Report** (`/events/:id/reports`) | Summary (total, participants, approved and pending expenses, average, paid, shared, outstanding, settled, waiting for confirmation, transactions), spending by category, member-wise paid / share / settled / net balance, every expense in date order with its status, and the settlement report (still owed, received, pending and confirmed counts, history). **PDF**, **Excel** and **Print** |

Migration `20261217170000_dashboard.sql`: `get_my_dashboard()` returns the dashboard in one call: totals, categories and months per currency, the six latest expenses, pending payments you're part of and the eight latest activity entries, from the events where you're an active member. Signed-in users only; outsiders get an empty dashboard. Event reports need no new SQL: they're built in the browser (`src/features/reports/reportRules.js`) from the expenses, balances and payments the member can already read, by the same rules as the Balances screen.

Exports:
- **PDF** (jsPDF): event details, participants, summary, categories, member-wise breakdown, expense history, settlement history and final balances, A4 with page numbers. The standard PDF fonts have no ₹ sign, so amounts read "INR 1,200.00".
- **Excel** (ExcelJS): one sheet each for Summary, Participants, Categories, Members, Expenses and Settlements. Amounts are real numbers with two decimals (the currency is in the column header), so they can be summed and sorted.
- **Print**: the browser's print dialog; the sidebar, top bar, tabs and buttons are hidden and tables print as tables.
- Both files are generated in the browser from the same rows (`reportRows.js`). jsPDF, ExcelJS and Recharts load only when needed, so the main bundle stays about the same size.

Phase 7 decisions (the spec leaves these open; easy to change):
- **Categories are ranked bars, not a pie or donut** (spec §10.2 says "pie or donut"). Bars are easier to compare, fit a phone, and every bar carries its amount and percentage, so nothing depends on telling colours apart. One brand colour throughout.
- **"Your spending" on the dashboard is your share**, not what the group spent (shown beside it). The monthly and category charts use your share too.
- **Money is shown per currency.** Totals in different currencies are never added; the dashboard has a currency switch when you have more than one.
- **The monthly chart shows 12 months ending this month, or later** if your trips have expenses dated ahead.
- **"Transactions"** in the report summary counts approved expenses plus confirmed payments.
- **The dashboard replaced the Phase 1 "account" and "database connection" cards**; the profile page covers the account.
- **`npm audit`** reports advisories in ExcelJS's dependencies (`unzipper`, `glob`/`rimraf`, `uuid`). They are in the code that reads zip files and handles files in Node. The app only writes workbooks in the browser, so they aren't reachable. The fix npm suggests downgrades ExcelJS to 1.x; revisit in Phase 9.

## Initial collection and event fund

The feature request is saved as [`INITIAL_COLLECTION_SPEC.md`](INITIAL_COLLECTION_SPEC.md). Before a trip, each participant pays an advance into a shared **event fund**. The fund can pay for expenses, it refunds what's left at the end, and every movement is in an append-only ledger.

| Screen | What it does |
|---|---|
| **Create event** | "Collect money up front": fixed or custom amount, default contribution, optional deadline, live expected total. Saved with the event in one call (`create_event_with_collection`, idempotent like `create_event`) |
| **Event settings → Initial collection** | Turn it on or off (off only while nothing has been collected), change the amount or deadline. Contributions that haven't been set by hand follow the new default; it's refused if someone has already paid more than the new amount |
| **Collection** tab (`/events/:id/collection`) | Expected, received, pending, fully/partially/unpaid counts and a progress bar; participants with search, status filter and sort; **Record payment** (method, date, reference, notes, receipt), **Quick entry** for many people at once, each person's history (reversals and refunds included), changing one person's expected amount, **Reverse** with a reason, **Refund / carry forward**, **Adjustment** with a reason, **Close / reopen**. Since the redesign the fund's details, refunds and adjustments are on the **Event Fund** page; the collection shows the balance with a link to it |
| **Add / edit expense** | With a fund, "Paid by" offers **Event fund**, **Personal** or **Mixed** (the fund pays part, people the rest) |
| **Balances** | Contributed and refunded per person. "Refunds from the event fund" says who the fund should pay back (the people owed most first), with **Record refund**. "Who pays whom" settles the rest between members |
| **Report** | Expected / collected / pending, the fund report (opening balance, collections, reversals, expenses, refunds, carried forward, adjustments, closing balance) and participant statements. PDF and Excel include the collection, the fund report, the fund ledger and the statements |

**The money model.** A person's balance is *contributed − refunded to them + paid personally − their share + payments sent − payments received* (`private.event_balances`). Contributions and refunds count only from the fund ledger; a fund-paid expense credits no member. So everyone's balances add up to **what the fund holds**, not to zero. The fund is a separate counterparty: it refunds first, then members settle between themselves. When the fund is empty and everyone is at zero, the event is fully settled. Completing an event is refused while the fund still holds money.

**Security.** Reads go through RLS:
- settings, contributions and the fund summary: members;
- individual payments and ledger rows: the organizer and admins, plus each member's own rows;
- through `get_fund_ledger`, every member sees the fund's movements, but other people's references and notes are hidden from participants.

Every write is a security-definer RPC with `search_path = ''`, revoked from `anon`:
- the role is checked in the database;
- the event must be writable;
- amounts are checked against the stored totals under a row lock on the fund.

Receipts are in the private `collection-receipts` bucket (5 MB; JPEG, PNG, PDF): readable by whoever can see the payment, uploaded and removed by managers. Every action writes an `audit_logs` row (old and new values) and an activity entry.

| Action | Organizer | Admin | Participant |
|---|---|---|---|
| Set up, change amounts, close or reopen | ✅ | — | — |
| Record payments, quick entry | ✅ | ✅ | — |
| Reverse a payment, refund, adjust | ✅ | — | — |
| See everyone's payments and history | ✅ | ✅ | Own only |
| Spend from the fund (an approved fund-paid expense) | ✅ | ✅ | Submits it; an organizer or admin approves |

Migration `20261217180000_initial_collection.sql`:
- **Tables:** `event_collection_settings`, `member_contributions`, `collection_payments`, `event_funds`, `fund_transactions` (append-only; one row shape per type).
- **Expense payments:** `expense_payments.source` (`member` | `fund`; at most one fund line per expense).
- **Triggers:**
  - contributions are created as people join;
  - a deferred trigger posts an approved fund-paid expense to the ledger. Edits post the difference, and voiding or sending it back to review returns the money;
  - an overdraft is refused;
  - the currency is locked once money is collected;
  - completing an event is refused while the fund holds money.
- **RPCs:** `setup_event_collection`, `create_event_with_collection`, `update_member_contribution`, `set_collection_status`, `record_collection_payment`, `record_bulk_collection`, `reverse_collection_payment`, `record_collection_refund`, `record_fund_adjustment`, `attach_collection_receipt`, `get_event_collection`, `get_member_collection_history`, `get_fund_ledger`.
- **Balances:** `get_event_balances` gains `contributed` and `returned`.

No new environment variables.

Decisions (the request leaves these open; easy to change):
- **Postgres RPCs, not Edge Functions**, as in every earlier phase: one transaction, row locks and the same role helpers.
- **Retries are safe.** Each payment, refund, adjustment and quick-entry line carries an idempotency key, so a retry returns the first result instead of a second payment. Quick entry saves each line on its own and reports recorded, already recorded or failed for each line.
- **Overpayment is refused** ("Ajith has only ₹1,000.00 left to pay"). Extra money goes in as an *adjustment in* with a reason.
- **Status compares received with expected**; refunds are shown separately and don't turn a "Paid" back into "Partial".
- **Carry forward is a refund method.** The money leaves this event's fund and the reason is recorded; there is no cross-event wallet yet.
- **Adjustments belong to a person**, so balances still add up to the fund.
- **Only the organizer or an admin can spend fund money**: a participant's fund-paid expense waits for approval and counts only once approved.
- **Reversals keep the original payment**, marked reversed with who, when and why; they're refused if the fund has already spent the money.
- **Offline**: a single payment entered offline (or when the request can't reach the server) is saved on the device in IndexedDB (Dexie), shown under "Waiting to sync", and never counted as received. It's sent with its own key when the connection returns; if the server refuses it, it stays marked "Not recorded" with the reason, to retry or discard. Quick entry, refunds, reversals and adjustments need a connection.
- **No notifications** for collection events yet: the notification type list in the database would need extending.
- **The ledger's running balance follows posting order**, not the transaction date, so it always matches the balance.

Deployment: **push the migration first, then deploy this frontend.** The migration only adds things, so the current frontend keeps working on it. This frontend needs the migration: it reads `expense_payments.source` and the new RPCs, and without them the Collection, Expenses and Report screens show their error states.

## Landing page and event workspace (redesign)

The request asked to follow an attached screenshot; no screenshot came with it, so the cards follow the existing StatCard style (white, thin border, rounded, soft icon tile, large value, subtle shadow that grows on hover) and the existing palette.

| Screen | What it does |
|---|---|
| **Landing page** (`/`, *replaced by [All Events](#all-events-the-landing-page-2026-12-23)*) | "Welcome to EventSplit" and **Create New Event**. Overall statistics: Total Events, Active Events, Upcoming, Completed. **No money totals across events** (removed 2026-12-19 at the user's request: collections, expenses and funds belong to one event). Each event card shows its own collected and expenses, from `get_my_event_stats()`; the full figures are on the event dashboard. "Needs your attention" (what you owe and are owed, payments to confirm) appears only when there is something. **My Events**: search by name, location or category; status tabs All / Upcoming / Active / Completed; category and date filters; sort by recently created, event date or name; grid or list. Each card shows the cover (or the category's icon), name, category, location, dates, participants, collected, expenses and status, and opens the event dashboard |
| **Event dashboard** (`/events/:id/dashboard`) | Header (name, status, your role, category, location, dates, participants). Quick actions by role: **Add Expense**, **Record Collection** (opens the payment dialog), **Add Participant** (opens the add dialog on Participants). Cards: Total Collected (fully paid, % collected), Total Expenses (approved and pending counts), Remaining Event Fund, Total Members (fully paid / pending); Pending Collection, Total Personal Payments, Outstanding Settlement, Average Per Participant. Charts: Collection Overview (expected / received / pending), Expense Breakdown (donut by category, top five plus Other), Collection Status (fully / partially / unpaid). Lists: recent activity, the five latest expenses, who still owes the collection (managers can record a payment from the row). About this event |
| **Event Fund** (`/events/:id/fund`) | Current balance, total collections (reversals noted), fund expenses (pending approval noted), refunds (carried forward noted), adjustments in/out; "How the balance adds up" (flags any difference); the full transaction ledger with running balance. Organizers record refunds and adjustments here |

**Data.** Migration `20261219100000_event_stats.sql` (16) adds `get_my_event_stats()`: one row per event the caller is an active member of, with member count, whether a collection is set up, collected (received payments), pending collection (what invited/active members still owe), approved expense total and count, the personal and fund parts of that total, and the fund balance from the ledger (`null` without a fund), plus the number of distinct people. Security definer with an empty search path, signed-in users only (`anon` can't call it); outsiders and members who left see nothing. The browser adds rows up per currency (`src/features/landing/overview.js`). It lives under the `['events']` query key, so every expense, payment, refund or member change refreshes it. The event dashboard reuses the existing queries (summary, collection, expenses, balances, activity); the expense list it already shares with the Expenses page feeds the category chart and recent expenses.

## Mobile-first simplification (2026-12-21)

**Navigation.** The event workspace has five destinations in workflow order (`src/config/navigation.js` → `EVENT_NAV`): Overview, Participants ("Members" on the bar), Collections, Expenses, Split. Phones get a floating glass bar (`EventBottomNav`: 56 px targets, above the safe area, `aria-current`; since 2026-12-25 a rounded dark frosted capsule like Instagram's, with a yellow marker that slides to the active section and is hidden on the "⋯" pages) and a header with back to All Events, the event's name and a "⋯" menu (`EventMenu`: Edit event details and Event settings for the organizer, Reports and export, Activity history, All Events). From `md` the same five sit in the collapsible sidebar, with the menu pages under "More". The event id stays in every URL; older paths redirect (`LEGACY_EVENT_PATHS`).

**Screens.**
- Landing: four count cards, search by name or location, All / Upcoming / Active / Completed; event cards show type, location, dates, participants, status and cover, no money.
- Overview: event header, three shortcuts (Add Participant, Record Collection, Add Expense by role), five figures (participants, collected, pending, expenses, remaining fund) and the spec's empty-state lines as next steps.
- Participants: a table (the default), or a card per person (List / Table switch, remembered on the device), with collection status and contributed (shares and balances are on Split only, at the owner's request on 2026-12-24); former members behind Filters; detail sheet (contact, notes, every collection payment, personal expense payments); edit; add one or several (one per line).
- Collections: expected / received / pending at the top, a table of each participant's status, and the payment history (a row per payment with method, reference, notes, recorded by; search, with method, date and reversed filters behind Filters; reversals kept and marked, never counted).
- Expenses: totals for all, event fund and personal; a table of expenses with "Paid through: Event Fund" or the payer; search, with category, payment source, status, date and "only mine" behind Filters.
- Split: totals (expenses, shares allocated, remaining fund), unresolved items, each participant's contributed / paid personally / share / net, fund refunds, who pays whom, and the organizer's "Review and finalize" (all checks must pass before "Mark event completed"). Expense splits, payments between members and the event fund ledger are views of the same page, all as tables; the payment table's actions are in a "⋯" menu per row (the "waiting for you to confirm" card keeps its buttons).

**Data.** Migration `20261221100000_participant_details.sql` (17):
- `event_members.notes` (≤ 500 characters), readable only through `list_event_members`: managers see everyone's, others only their own.
- `add_event_members` accepts notes.
- `update_event_member(member, name, phone, email, notes)`: the organizer edits anyone current, an admin edits participants and themselves. Same duplicate checks as adding (self excluded); old and new values audited and logged.
- `list_collection_payments(event)`: every collection payment as its own record with recorded-by and reversal details; managers get all, others their own.
- All are security definer with an empty search path; `anon` can't call them.

The money calculations are unchanged: the balances already treat the event fund as a separate account.

## Navy and slate-blue theme (2026-12-21)

A visual refresh only: no routes, data, permissions or money logic changed.

**Palette** (`src/styles/index.css`, approved by the owner). The six colours are tokens by name: `deep-navy` #06141B, `dark-blue` #11212D, `slate-blue` #253745, `steel-blue` #4A5C6A, `cool-grey` #9BA8AB, `light-grey` #CCD0CF. The components keep using the semantic names, now mapped onto them:

| Token | Value | Use |
|---|---|---|
| `brand-strong` / `brand-hover` | slate blue / dark blue | primary actions, active states |
| `brand` | steel blue | tints, rings |
| `ink` / `ink-muted` | dark blue / steel blue (6.9:1 on white) | text |
| `canvas` | #EDEFEE (light grey, lightened) | page background |
| `line` / `line-strong` | #D9DDDC / cool grey | hairlines / input borders |
| `receive` / `pay` / `pending` | #0F7B5F / #B42318 / #B54708 | money; darker shades so amounts pass WCAG AA as text |

Gradients (`bg-gradient-primary` slate→steel, `bg-gradient-primary-strong`, `bg-gradient-dark` navy→dark blue, `bg-gradient-soft` light→cool grey) are used sparingly: primary buttons, the active navigation item, the landing welcome and the event overview header, and empty cover placeholders. Shadows are navy-tinted.

**Components.** Primary buttons use the slate gradient, plus a `light` variant for dark surfaces. Cards and inputs get soft shadows, and inputs a cool-grey border with a slate focus ring. In the sidebars the active item is a gradient pill. On both bottom bars the active icon sits in a filled slate pill with a bold label (56 px targets, safe area). Event cards lift on hover and press in on tap. Logo, favicon and the app icons are redrawn in the palette; the PNG icons come from a small Node script (no image library). There is a new `ProgressBar`, used by `CollectionProgress` on Overview and Collections (percentage, collected of expected, paid / part paid / not paid).

**Motion** (CSS only; Framer Motion isn't installed and isn't on the approved list):
- each page fades up when opened
- dialogs slide up on phones and rise in on larger screens, over a blurred navy backdrop, and the drawer slides in
- buttons press in slightly
- progress bars grow from empty
- skeletons shimmer

With "reduce motion" on, every animation and transition finishes at once.

**Overview, from the owner's mockup, and its style everywhere** (same day). The Overview has:
- an event header on the dark gradient, with the cover photo fading in behind it
- three action tiles: Add Participant, Record Collection, and Add Expense filled in the primary colour
- "Event summary": four tinted figure cards and the remaining fund as a dark highlight card
- the collection progress card
- next steps, shown only when something is left to do
- "Quick actions" to the four other sections

The same pieces are used on every page:
- `StatCard`: tinted by its colour, with the icon in a soft circle. On the narrowest cards the icon sits above the label, from 9.5rem the label sits beside it, and from 15rem the icon gets its own column. `variant="dark"` is the highlight, used once per page: remaining fund on Overview and Split, total expenses on Expenses, the fund balance.
- `SectionHeading` and `CardHeader icon`: a dark icon before every section and card title.
- `ActionTile`
- section titles in the workspace show their section's icon in a slate tile

Labels stay in the app's sentence case ("Event summary", "Quick actions").

**Kept.** Lists stay as tables, as requested earlier (columns drop out by the table's own width, so nothing scrolls sideways on a phone), and the five-section workflow and navigation are unchanged.

## Storm Gray, Pale Sky and Sun Yellow theme (2026-12-21)

Replaces the navy and slate-blue palette above, at the owner's request (a three-colour palette: Storm Gray #2C3540, Pale Sky #DCE7F0, Sun Yellow #FFD21F). Colours only: layouts, routes, data, permissions and money logic are unchanged.

**Tokens** (`src/styles/index.css`). The palette is available by name: `storm-gray` #2C3540, with `storm-gray-deep` #1E252D and `storm-gray-soft` #3E4A58 for gradients; `slate` #56626F for secondary text; `pale-sky` #DCE7F0 and `pale-sky-deep` #C6D5E2; `sun-yellow` #FFD21F and `sun-yellow-deep` #F0C000. The semantic tokens map onto them:

| Token | Value | Use |
|---|---|---|
| `ink` / `ink-muted` | storm gray / slate | text (12.4:1 and 6.2:1 on white; slate is 5.0:1 on pale sky) |
| `brand-strong` / `brand` / `brand-hover` | storm gray / soft / deep | links, switches, counters, chart bars |
| `accent` | sun yellow | primary actions and active states |
| `canvas` | #EEF3F7 (pale sky, lightened) | page background |
| `line` / `line-strong` | #DAE3EB / #A5B3C0 | hairlines / input borders |
| `receive` / `pay` / `pending` | unchanged | money colours |

**Where the yellow goes.** Yellow is never text on a light background (1.4:1). It is a fill under storm gray text (8.6:1), or an accent on storm gray (8.6:1):
- primary buttons and the Add Expense tile
- the active item in the sidebars and the bottom bar
- the organizer badge
- the collection progress fill (green at 100%, and the percent is always shown as text)
- the input focus ring, around a storm gray border
- icons on the dark surfaces: hero meta, highlight cards, section title tiles, the sidebar event tile
- the "EventSplit" eyebrow on the landing welcome
- the logo dot

Focus outlines are storm gray, and yellow on dark surfaces (`data-surface="dark"`).

**Zoom.** On phones and tablets the app stays at its normal size, in the browser and installed (asked for on 2026-12-25): the viewport tag fixes the scale, `touch-action` allows scrolling only, `src/utils/lockZoom.js` cancels the iPhone pinch gesture, and form fields use 16 px text because iPhones zoom in when a field with smaller text is tapped. Computers keep their zoom, and so does the phone's own accessibility zoom.

**Glass.** The phone's floating bar uses the `glass-bar` utility (`src/styles/index.css`): dark storm gray at 62% over a blurred, dimmed backdrop, with a light rim. Its labels are white (at least 7:1 even over a white card), and storm gray on the yellow marker. It is nearly solid (96%) where the browser can't blur or the person asked for reduced transparency.

**Surfaces.** The landing welcome, event header and highlight cards use the storm gray gradient. Figure cards are tinted pale sky, with the accent tone in light yellow and the money colours as before. Icon circles and placeholders use pale sky.

**Icons.** The logo, favicon, PWA icons (64, 192, 512, maskable 512, Apple 180) and manifest colours are redrawn: theme `#2c3540`, background `#eef3f7`.

## All Events: the landing page (2026-12-23)

`/` opens the All Events photo gallery straight after sign-in. It started on 2026-12-22 as a popup for switching events. It has now replaced the old dashboard (welcome banner, statistics, My Events list, sidebar and bottom bar), so there is one place to find and open an event. The popup is gone.

**Header.** A mountain scene drawn in code, with the title, subtitle and event count, then:
- **Create Event:** in the header from `sm` up; a floating button at the bottom right on phones, on the Events tab.
- **Notifications:** the bell, with the unread count.
- **Profile menu:** Profile, Settings, Install app (when the browser offers it) and Sign out.

**Tabs.** They are the app's main navigation and stay at the top while the page scrolls:

| Tab | What it has |
|---|---|
| **Events** (default) | One search (name or location), the All / Active / Upcoming / Completed filters with their counts, and the gallery |
| **Groups** | Your saved people in groups: see [Groups and saved members](#groups-and-saved-members-2026-12-23) |
| **Summary** | Total, Active, Upcoming and Completed Events. Each tile opens the gallery filtered to it |
| **Settings** | The account (profile and password, sign out), the gallery's sort order and whether All includes completed events (saved on this device, `eventsplit.allEvents.prefs`), then currency, notifications, install and offline data |

The tab, search and filter are kept in the URL (`?tab=`, `?q=`, `?status=`). `/dashboard` and `/events` redirect to `/`, and `/settings` to `/?tab=settings`.

**Cards.** Each card is the event's cover photo. If there is no cover, a mountain scene drawn from the event's id stands in, so every card looks different and stays the same between visits. On the photo are the status, name, place, dates, participant count and an arrow. The whole card links to `/events/:eventId/overview`.

**Columns.** One on phones, two from a 34rem-wide gallery, three from 56rem. The widths are container queries on the gallery, not the screen.

**Getting back.** From an event: the header's back arrow (phones), the sidebar's "All Events" (larger screens), or "All Events" in the "⋯" menu. The gallery reopens where you left it, and other pages open at the top (`ScrollPosition`).

**After creating an event** you return to All Events, with the new event first and marked **New**.

**Motion.** All CSS, with no library added, and all off with "reduce motion":
- cards fade in one after another
- photos zoom slowly on hover, with a light sweep across
- a yellow pill slides between the tabs
- the header zooms slowly, its clouds drift and its sun glows; on desktop the ridges follow the pointer

**Artwork.** Drawn in code (`src/components/common/ScenicArt.jsx`), as the owner chose. It is seeded and resolution-free, so it costs nothing to download.

## Groups and saved members (2026-12-23)

Save people once and add them to any event. Nobody needs an EventSplit account for this.

**Groups tab** (`/?tab=groups`, second tab on All Events). A card per group with its cover (or a drawn scene), icon, name, member count and a few avatars. **Create Group** asks for a name, and optionally a description, icon, cover and first members. A group opens at `?group=<id>` with a card per member: photo or initials, mobile number, email and notes. The "⋯" menus add members, rename or edit, remove a member, and delete. **All members** (`?group=all`) lists everyone saved, also people in no group.

**Adding people to an event.** On Create Event under **Add members**, and on the Participants page through **From groups or events**:

| Way | What it does |
|---|---|
| Add manually | One person with details, or a list of names. "Save for next time" keeps them |
| Select from Groups | Tick whole groups or single people, across several groups, then review |
| Copy from Existing Event | Pick an event, tick participants, **Confirm and Add Members** |

Up to 200 people at a time. A new event, its collection and its people are saved in one transaction, so it's all or nothing.

**Who counts as the same person.** The same saved member, the same email, or the same mobile number (last 10 digits, so `+91 98765 43210` equals `9876543210`). Those are left out as duplicates, and the review says who and why. When only the name matches, the app asks: same person, or someone else with a clearer name.

**What is copied from an event:** name, mobile number and email. Never collections, payments, expenses, splits, settlements, roles or notes. Everyone arrives as a plain participant. In an event where you're only a participant you can't see contact details, so only names are copied.

**What deleting does.** Deleting a group keeps its members saved. Deleting a saved member takes them out of your groups. Neither touches any event: participants there have their own record, and only the link to the saved member is cleared.

**Data.** Migration `20261223100000_member_groups.sql` (18):
- `member_profiles` (your saved people), `member_groups` and `member_group_members`. One person per owner for each email and mobile number, and once per group. Composite foreign keys keep a group and its members with the same owner.
- `event_members.member_profile_id` links a participant to a saved member (`on delete set null`). The existing participants table is otherwise unchanged.
- RLS: you can read only your own rows, and all writes go through security definer RPCs that check the owner: `create_member_group`, `update_member_group`, `delete_member_group`, `add_group_members`, `remove_group_members`, `update_member_profile`, `delete_member_profile`, `create_event_with_members`. `add_event_members` and `list_event_members` now know about saved members.
- Private bucket `member-images` (5 MB; JPEG, PNG, WebP), readable and writable only in your own folder.

**Order of release.** On a new project, apply migration 18 before deploying this frontend. Without it the Groups tab says the database tables are missing, and creating an event with members fails. Creating an event without members still works.

**Code.** `src/features/groups/`: the rules in `peopleRules.js` (no React), the shared picker in `picker/`, and `GroupsPanel.jsx` for the tab.

## One link for everyone (2026-12-24)

Personal invite links are for one person each. An event can now also have one shared link for the whole group.

1. **Participants → One link for all** (organizer and admins): create the link, then copy it or send it on WhatsApp. The same dialog shows it again later, makes a new one (the old one stops working) or turns it off.
2. Whoever opens `/join/:token` signs in or registers and comes straight back. They choose their own name from the people already added who haven't joined. Children aren't listed. A name that clearly matches their account is chosen for them.
3. They wait. The page checks for the answer every 10 seconds, and All Events shows a "Waiting to join …" card. They can choose another name or withdraw.
4. Managers get a notification (`join_requested`) and see the requests at the top of Participants, with the account's name and email: **Approve**, **Decline**, or **Approve all**.
5. Approving links the account to that person, as accepting a personal invitation does, so their collection, expenses and shares are theirs. Declining lets them choose again.

Rules, all enforced in the database:

- **The link gives no access.** A signed-in user who opens it sees the event's name, dates, place, organizer and the free names. No contact details, no money.
- **Emails aren't confirmed** (see Authentication), so the name and email shown with a request are what the person typed. The card says to approve only people you know.
- Two people can ask for the same name. Both are marked, "Approve all" leaves them out, and approving one closes the other.
- Only the organizer can approve someone who will be an admin.
- One open request per account and event, at most five a day. Requests close by themselves when the name is taken or removed, or when the person joins another way.
- The link has no end date; it works until it is turned off or replaced, or the event is cancelled or archived. Requests made before that can still be answered.
- Unlike personal invitations, the token itself is stored (`event_join_links.token`), so managers can copy the link again. No API role can read the table; only `get_event_join_link` returns it, to managers.

**Data.** Migration `20261224180000_event_join_link.sql` (20): tables `event_join_links` and `join_requests` (RLS on, no policies, no grants to API roles), a trigger on `event_members` that closes requests, notification types `join_requested` and `join_answered`, and the RPCs `get_event_join_link`, `create_event_join_link`, `disable_event_join_link`, `get_join_link`, `request_to_join`, `cancel_join_request`, `list_join_requests`, `approve_join_requests` and `reject_join_request`. Apply it **before** deploying the frontend.

**Code.** `src/pages/participants/JoinEventPage.jsx`, `src/features/invitations/`, `src/hooks/useJoinLink.js`, `src/services/join.service.js`.

## Children's rates (2026-12-24)

A participant is an adult or a child. A child pays a percentage of an adult's part: the event's rate (half unless the organizer changes it in Event settings → Children), or a rate of their own, from free to 100%, in whole percentages. A child has their own row; a parent's payment for them is recorded under the child's name.

| Where | What happens |
|---|---|
| Adding people | Adult or Child in the form and in "Several people"; a **Child** button per person on Create Event and in the picker's review. No invite link for a child unless it's switched on. Copying from another event keeps who is a child, not their own rate |
| Collection | A child is expected to pay the default amount × their rate, to the paisa. An amount typed by the organizer stays; "Use the child's rate" goes back |
| New expenses | A weighted split with weight 1 per adult and the rate per child (0.5 for half). Free children are left out. The split can still be changed by hand |
| Saved expenses | Never change by themselves. After a rate changes, and on a card on Participants and Split, a manager sees the new shares and chooses which expenses to split again. "Keep as they are" is remembered on the device until that child's rate changes |

**Who may do it.** The organizer marks people as adult or child later, sets one child's rate and the event's rate, because these change what people are expected to pay. An admin can add a new person as a child at the event's rate, and can review saved expenses.

**Someone who already paid more** than their new amount as a child keeps the payment. The extra is part of their balance and is settled at the end; no more is collected from them.

**Data.** Migration `20261224150000_child_rates.sql` (19): `events.child_rate` (default 50), `event_members.is_child` and `event_members.child_rate` (null follows the event). New RPCs `set_member_child` and `set_event_child_rate`; `add_event_members` accepts `is_child` and `child_rate`; `list_event_members` also returns `share_rate`, the percentage that applies. The columns can't be written directly. Everybody already in an event stays an adult, so applying it changes no amount.

**Order of release.** Apply migration 19 before deploying this frontend: it reads `events.child_rate`, so without the column no event opens. The previous frontend works with the migration applied.

**Code.** `src/utils/childRates.js` (rates, weights, wording), `src/features/expense-management/shareWeights.js` (saved expenses as weights) and `childShareRules.js` (which ones don't follow the rates).

**Not included.** Linking a child to a parent, with one total per family.

## PWA and offline (Phase 8)

EventSplit installs as an app (spec §16): Android and desktop Chrome/Edge through the browser's install prompt or **Install app** in the account menu, iPhone through Share → Add to Home Screen.

| Piece | How |
|---|---|
| **Manifest** | `vite-plugin-pwa` writes `manifest.webmanifest`: name, theme `#2c3540`, standalone, start at `/`, shortcuts to All events and Create event. Icons in `public/`: 64, 192, 512, a maskable 512 and the Apple touch icon (180), drawn from `favicon.svg` |
| **Status bar** | Since 2026-12-25 the installed app on an iPhone or iPad also fills the area behind the status bar (`apple-mobile-web-app-status-bar-style: black-translucent`). `--safe-top` (`src/styles/index.css`) is that area's height, 0 everywhere else, and everything at the top of a screen allows for it. The clock is always white there, so a dark shade lies under it; over the All Events scene and the sign-in photo it fades in on scroll. An iPhone may keep the old bar until the app is removed from the Home Screen and added again. On Android the bar takes the theme colour |
| **Service worker** | Workbox, generated at build time (`dist/sw.js`). It precaches the app's own files (HTML, JS, CSS, icons, the lazy PDF/Excel chunks), so the app opens offline; every route falls back to `index.html`. Google Fonts are cached at runtime. **API responses are never cached by the service worker**: they are per user and per role |
| **Update notification** | A new version waits; a toast says "A new version of EventSplit is available" with **Reload** and **Later**, so a half-filled form is never lost. Installed apps check hourly. The first install shows "ready to work offline" |
| **Offline data** | The last copy of the reads the app needs offline is kept in IndexedDB (`src/features/offline/queryPersistence.js`): your events, membership, people, categories, expenses, balances, settlements, collection and the dashboard. It's restored when the app starts, kept 14 days, and **deleted on sign-out** (and any other account's copy is deleted on sign-in). A screen never opened on the device says "Not available offline yet" instead of loading forever |
| **Offline expenses** (spec §16.1) | Adding an expense offline, or when the request can't reach the server, saves it on the device as PENDING_SYNC under the form's UUID, receipts included. The expense list shows it under "Saved on this device", **not counted in any total**. It's sent when the connection returns, when the app comes back to the front, or on start, with the **same id**: `create_expense` treats the id as an idempotency key, so a request that reached the server before the connection dropped returns that expense instead of a second one. The server checks it like any expense, the answer is stored on the draft, and it's marked SYNCED; it disappears once the server list shows it. Refused drafts keep the reason, with **Try again** and **Discard** |
| **Conflicts** | If the server copy changed meanwhile (a newer version, or a different title, amount or date), the draft is marked "Needs your choice" and **both versions are shown**. **Keep the server version** drops the local copy. **Use my version** saves it as an edit, and only if the server is still at the version shown (`update_expense` checks the version), so a newer record is never overwritten silently |
| **Offline banner** | Says you're offline, what still works and how many expenses wait to sync. While they sync it says so |

Needs a connection, by design (spec §16.1): recording, confirming or rejecting payments, approvals, voids, edits, role changes, invitations, and the collection's quick entry, refunds, reversals and adjustments. These fail at once offline with "You're offline. This needs a connection", instead of waiting silently. A single collection payment can be saved offline (initial collection).

Phase 8 decisions:
- **No Background Sync API.** Syncing needs the user's session, which the page has and a service worker would have to copy. Syncing happens when the app is open: on start, on reconnect, and when it comes back to the front. The spec says "where supported", and this works the same in every browser, Safari included.
- **No push notifications** (spec §17 makes them optional). The `user_devices` table is ready for them.
- **Offline drafts stay on the device per account.** Signing out keeps them, so unsynced work isn't lost; they are only shown to, and sent as, the account that made them.
- **Service worker only in production builds** (`devOptions.enabled: false`), so development is never served stale files. Try it with `npm run build` and `npx vite preview` (`.claude/launch.json` has an `eventsplit-preview` entry).

## Phase 9: hardening and deployment

**No placeholder screens remain** (spec §18: "All screens must have working functionality"):
- **Notifications** (`/notifications`, spec §17):
  - the list, newest first, with an All / Unread filter;
  - the unread count on the bell;
  - mark one as read (opening a notification also does it, and goes to the right event tab);
  - mark all as read.

  Changes show at once and are rolled back if the server refuses. The list refreshes every minute and when the app comes back to the front.
- **Settings** (the Settings tab on All Events, `/?tab=settings`; spec §18 #43–45):
  - **currency:** the currency new events start with;
  - **notifications:** each kind of notification on or off;
  - **app:** install the app, how many expenses wait to sync, clear the offline copy.

  **Install on this device** detects the device and browser (`src/features/offline/platform.js`):

  | Device | What it shows |
  |---|---|
  | Android, Windows, Mac (Chrome, Edge, Samsung Internet) | An **Install app** button. It opens the browser's own install dialog when the browser offers one (`beforeinstallprompt`). Browsers only offer it on the deployed HTTPS site with the service worker, not on `npm run dev`, and not once it's installed. Otherwise the button shows the steps for that device |
  | iPhone and iPad | Apple allows no install button, so the **five Add to Home Screen steps** are shown right in the card. In another app's built-in browser, it says to open Safari first |
  | Firefox on desktop | Says it can't install apps, and to use Edge or Chrome |
  | Already installed | "Installed", with where to open it |

  **Install on another device** opens the steps for Android, iPhone/iPad, Windows and Mac.

  The profile and password stay on `/profile`.

Migration `20261217190000_preferences_and_notifications.sql` (15):
- **New profile columns:** `profiles.default_currency` and `profiles.notification_preferences` (`{ "<type>": false }`, checked against the known types). The user may update only these and the existing name and phone columns.
- **Turned-off notifications:** a `BEFORE INSERT` trigger on `notifications` drops a notification its recipient turned off, so every RPC that notifies respects the choice without being rewritten.
- **New notification types:**
  - `event_completed` goes to everyone in an event when it's completed, except whoever completed it;
  - `participant_joined` goes to the event's participants when someone joins by link (the organizer and the sender already get `invitation_accepted`).

  `event_invitation` stays unused: invitations are links, so the invitee has no account to notify yet.
- **No change to read access:** no new tables or policies. Users still read and mark only their own notifications.

**Deployment** ([DEPLOYMENT.md](DEPLOYMENT.md)):
- **Host configs:** `netlify.toml` and `vercel.json` (pick one) handle the single-page fallback, no-cache for the service worker, page and manifest, and long caching for hashed assets.
- **Security headers:** one list in `deploy/headers.json`. A strict Content-Security-Policy allows only the app, `*.supabase.co` and Google Fonts; HSTS, `nosniff`, referrer and permissions policies come with it. A test keeps the two host configs in step with it, and `vite preview` sends the same policy.
- **Build check:** `scripts/check-build.mjs` runs after every build (`postbuild`). It fails if a service-role or `sb_secret_` key is in `dist/`, or if a CI, Netlify or Vercel build has no Supabase URL.
- **`npm run verify`:** lint, tests and build in one command.
- **Version:** 1.0.0, shown in Settings.
- **The database must be ahead of the app.** Missing-column errors (`42703`) say "This needs a database update that isn't applied yet", and aren't retried.

Still needed from you (dashboard and accounts; DEPLOYMENT.md walks through them):
- choose Netlify or Vercel and set the two `VITE_` variables;
- turn on leaked-password protection;
- set up your own SMTP for auth emails;
- check that backups fit your plan;
- point the custom domain at the host;
- run the production checks at the end of DEPLOYMENT.md.

## Testing

- **Children's rates (2026-12-24):** **542 tests in 40 files**, all passing. The new ones cover the rates, new and saved splits (shares always add up to the paisa), who may change what, and the question before saved expenses change. On **PGlite**, migration 19 passed 54 SQL checks with real roles; the suites for phases 3–12 still pass with it applied. The whole flow was used in the browser at 320, 390 and 1280 px with the real migrations on a throwaway local database and made-up people.
- **One link for everyone (2026-12-24):** **576 tests in 42 files**, all passing. The new ones cover opening the link signed out and in, choosing a name, waiting, declining, two people with one name, and the managers' dialog and approvals. Migration 20 has 76 checks of its own on PGlite, and every earlier database suite passes with it. Checked in the browser at 320, 390 and 1280 px on a local stand-in.
- **Groups and saved members (2026-12-23):** **457 tests in 34 files**, all passing. The new ones cover the matching rules, what is sent to the server, the Groups tab, the picker, Create Event and the Participants page. On **PGlite**, migration 18 passed **130 SQL checks**: ownership and RLS, duplicates, all-or-nothing saves, repeated requests, collections and expenses with added people, and deleting groups and people without changing event or money rows. The suites for phases 3–11 still pass with it applied. The whole flow was also used in the browser with the real migrations on a throwaway local database and made-up people.
- **Install section (after Phase 9):** **371 tests in 28 files**, all passing. The 15 new ones cover device detection (Android Chrome and Samsung, Windows Edge and Firefox, iPhone Safari and in-app browser, iPad as "Mac" with touch, Mac Chrome) and the section: the install dialog and its success message on Android; the Windows steps when the browser hasn't offered the dialog, then the dialog once it does; no button and the inline steps on iPhone; Safari first from an in-app browser; Firefox; another device's steps; installed. In the browser (production build): Windows and Android (375 px) both show Install app. The pane never offers the browser's own install dialog, so the button opened the steps, and the iPhone steps fit a phone screen.
- **Phase 9:** `npm test` runs **356 tests in 27 files**, all passing; lint, build and the build check are clean. The 38 new ones, mapped to spec §23:
  - **Authentication:**
    - log out, and stay put with a message if signing out fails;
    - password reset: an expired link explained, a new password set from the recovery session, refused and weak passwords;
    - invalid sessions: no stored session goes to sign-in and back; an ended session leaves private pages at once; expired-session wording; no retries for an expired token.
  - **Financial calculations, mandatory before production:** **1,000 random events** from a fixed seed (2–9 people, up to 12 expenses, all four split methods, up to 3 payers, mixed statuses):
    - every split adds up to the paisa;
    - equal shares are within one paisa;
    - balances sum to zero;
    - the suggested payments settle everyone in at most n − 1 transfers, each one allowed;
    - part payments move both sides by exactly their amount, and overpaying is refused;
    - pending and rejected payments change nothing.
  - **Notifications and settings:**
    - list, unread filter, mark one, opening one, mark all, rollback, empty and error states, the bell count;
    - currency and notification preferences saved, undo, failed save, clearing the offline copy keeps drafts;
    - new events start in the default currency, with INR if it can't load.
  - **Deployment:** headers identical across hosts; the build check catches a service-role key, a secret key, and a deploy build without Supabase.

  On **PGlite**, migration 15 passed **40 SQL checks**:
  - preference defaults, saving and validation (currency format, booleans only, known types, objects only);
  - nobody else can change them, and email is still locked;
  - turned-off types are dropped and turned back on;
  - participant_joined (who is told and who isn't);
  - event_completed (only the organizer can complete; the completer and anyone who opted out aren't told; no repeat on later edits);
  - notifications private, `is_read` the only writable column, mark all only touches your own rows, no direct inserts, trigger functions not callable.

  All earlier suites still pass with it applied: Phase 3 (78), 4 (103), 5 (110), 6 (75), 7 (31), initial collection (103). The Phase 4 check "organizer notified once" now looks only at `invitation_accepted`, since participants also get `participant_joined`.

  **In the browser**, on the production build with the production security headers (signed in, against the hosted database):
  - every screen loads with **no Content-Security-Policy violations**, and fonts and Supabase data load;
  - at **375 px** none of the 16 screens scrolls sideways (only the event tab strip scrolls, by design);
  - the update prompt replaced the old build;
  - Notifications shows its empty state.

  Before the push, the only console errors were the 4 requests for the new profile columns. After the push, Settings, Notifications and Create event load with no failed requests.

  **SQL tests live outside the repository** (they need `@electric-sql/pglite`, which isn't an approved dependency). Adding it as a dev dependency would let `npm test` run them too.
- **Phase 8:** `npm test` runs **318 tests in 23 files**, all passing; lint and build are clean. The 22 new ones cover the spec §23 PWA tests:
  - **offline expense creation:** saved as PENDING_SYNC under its id; kept on a network error with the same id;
  - **reconnection:** sent with the same id, result stored, SYNCED, list refreshed;
  - **duplicate prevention:** overlapping syncs send once; a server reply for an earlier attempt counts as the same expense;
  - **offline and refused:** stops while still offline; refused drafts keep the reason and can be retried or discarded;
  - **conflicts:** a newer server copy is never overwritten; both versions are shown; "Use my version" saves against the version shown, and a further change leaves the conflict;
  - **receipts:** kept on the device and uploaded after sync, and kept again if that fails;
  - **offline data:** what is kept, saving, restoring without replacing fresher data, the 14-day limit, per-user rows, clearing;
  - **install prompt:** available, accepted, installed;
  - **screens:** the offline banner, drafts outside the totals, the conflict dialog, an event never opened offline.

  **In the browser**, on a production build with `vite preview`:
  - the manifest and all icons load (200);
  - the service worker activates and precaches the shell (HTML, JS, CSS, icons, export chunks; Workbox dedupes the icons);
  - a deep link is served through the service worker;
  - a rebuilt version shows the update prompt, and **Reload** switches to it.

  Signed in on the dev server:
  - the offline copy saved the event, membership, people, categories, expenses and profile, for one user;
  - the offline banner fits at 375 px.

  **Not checked:** the browser pane can't cut the network, so a real offline round trip (go offline, add an expense, reconnect) was covered by the tests only; and the install prompt itself didn't fire in the pane.
- **Initial collection:** `npm test` runs **296 tests in 21 files**, all passing; lint and build are clean. The 38 new ones cover:
  - **rules:** status, totals and percentages (never rounded up to 100), search/filter/sort, role permissions, deadlines, quick-entry lines;
  - **settlement:** the fund-first settlement plan (and refusing to suggest payments when the totals don't match), the fund report and statements;
  - **forms and drafts:** every form schema, fund-only and mixed expense payments, and the offline draft queue (kept until recorded, same key on retry, stops while offline, failed drafts kept);
  - **screens:** the Collection screen (overview, filter, a part payment with one key, overpayment refused before sending, an offline payment saved as a draft and not counted, quick entry with one line failing and the other kept, participants without actions, not set up, error and retry), Balances with fund refunds first and **Record refund**, create event with collection settings, and reports and exports with the fund sections.

  On **PGlite**, migration 14 passed **102 SQL checks** covering the request's 10 scenarios and more:
  - privacy;
  - contributions for joiners;
  - fund, personal and mixed expenses, with overdraft refused;
  - pending approval;
  - void and edit deltas;
  - reversal, retry-safe refunds, and refunds above what's owed refused;
  - adjustments and the closed collection;
  - audit rows and the currency lock;
  - reconciling to zero, then completing the event.

  The Phase 3 (77), 4 (102), 5 (109), 6 (74) and 7 (30) checks still pass with it applied. In the browser (signed in, hosted data, migration not yet applied), the create-event collection fields work at desktop and 375 px with no overflow. Before the push, the Collection tab showed its error state (the RPC didn't exist there yet) instead of crashing, and Balances still loaded. After the push, the Collection, Expenses, Report and Event settings screens load from the hosted data.
- **Phase 7:** `npm test` runs **258 tests in 19 files**, all passing; lint and build are clean. The 20 new ones cover the report rules (summary, categories, date-ordered history, settlement totals, an empty event), the 12-month series (including trips dated ahead), event counts, file names, money with currency codes, the export rows, a generated PDF, and an Excel file read back to check sheets, headers, numeric amounts and number formats. They also cover the screens: the report (summary, categories with pending expenses left out, member-wise balances, history, settlements), PDF, Excel and Print, a failed export, empty and error states, and the dashboard (counts, your money, the currency switch without mixing, payments waiting, recent expenses, activity, quick-action links, errors). On **PGlite**, the Phase 7 migration passed **29 SQL checks**: totals per currency, approved only, pending payments not counted, your share by category and month, recent expenses across events with your share, pending payments in both directions, no data from other events or events you left, outsiders and anon. The Phase 3–6 checks still pass with it applied. In the browser, both files were generated in the page (a 3-page PDF and a valid .xlsx), a sample PDF was checked by eye, and the dashboard and report pages show their states without errors at desktop and phone width.
- **Phase 6:** `npm test` runs **238 tests in 17 files**, all passing; lint and build are clean. The 41 new ones cover balances, suggestions and payment checks in the money engine (the spec §8 table, confirmed and pending payments, partial payments, the corrected §9.1 suggestions, overpayment, paying yourself), the screen rules (who may record, confirm, reject, cancel and attach proof; managers standing in for people without an account; read-only events; suggestions after pending payments), the payment form schema, the audit-log helpers, and the screens: balances with signs and labels, suggestions with yours first, recording a suggestion as received, a debtor marking a payment as paid with overpaying refused before sending, a participant not offered other people's payments, settled and error states, the "waiting for you" list, confirming after a second look, rejecting with a required reason, cancelling, the status filter, and the audit log for managers only. On **PGlite**, the Phase 6 migration passed **72 SQL checks**: the spec §8 balances, nets adding up to zero, members only, idempotent recording, pending payments not moving balances, activity wording, overpayment and owed-nothing refused, three decimals, roles for recording, no direct inserts, the receiver confirming (and not the payer or the organizer for someone with an account), duplicate confirmation refused, partial payments, rejecting with a reason, cancelling, two pending payments that together overpay (the second confirmation refused), a manager confirming for someone without an account, settling everyone to zero, proof uploads under the storage rules, audit rows, read-only archived events, and deleting an event with payments. The Phase 3 (75), 4 (100) and 5 (107) checks still pass with it applied. In the browser, the new screens show their error state (not a crash) while the hosted database lacks the migration, and the audit log works against the hosted data at desktop and phone width.
- **Phase 5:** `npm test` runs **197 tests in 15 files**, all passing; lint and build are clean. The 53 new ones cover the split functions (the money-engine reference cases: rounding, selected participants, custom, percentage and weighted splits, multiple payers, invalid totals, input order), the expense form schema and preview, loading an expense back into the form, permissions by role and status, filters, totals, payer labels and history, and the screens: the list (totals, search, status filter, empty), adding an expense (equal split preview, unticking people, payers that don't add up, percentages that don't reach 100, a participant's expense going for approval, server errors), approving, rejecting with a required reason, voiding, what a participant can't do, and editing with the loaded version. On **PGlite**, the Phase 5 migration passed **105 SQL checks** as organizer, admin, participant, invited member, outsider and anon: categories, approval status by role, idempotent create, every split method with exact paise, payments and shares that don't add up, three decimals refused, cross-event members refused, direct writes blocked, approve and reject (roles, own expense, stale version, required reason, notifications), editing (resubmission, revisions, approved stays approved, stale version), members who left, void, receipt uploads and deletes under the storage rules, read-only archived events, the activity feed and audit rows, and deleting an event with expenses. The Phase 3 (73) and Phase 4 (98) checks still pass with it applied.
- **Phase 4:** `npm test` ran **144 tests in 12 files**, all passing. The 31 new ones cover the participant list (roles, join state, contact details, former members, search), what each role is offered, manual add with validation and invite link, server errors, the contact picker review (duplicates, skipping, hidden when unsupported), role changes, cancelling and renewing links, remove and hand-over confirmations, leaving, and the invitation page in every state. On **PGlite**, the Phase 4 migration passed **97 SQL checks** as organizer, admin, participant, outsider, anon and two new accounts: adding (roles, validation, duplicates, all-or-nothing batches), contact privacy, token format, uniqueness and hashing, one live link per person, preview, accepting (linking the existing row, single use, expiry, cancellation, no double membership, notifications), role changes, removing and leaving (rows kept, links revoked), and handing over with exactly one organizer. The 72 Phase 3 checks still pass with it applied.
- **Phase 3:** the first 113 tests in 10 files. The 39 new ones cover the event list (search, filters from the URL, grid/list, empty, error and retry), create (validation next to fields, status from dates, draft, the same request id on retry, cover type check, a failed cover upload keeping the event), the overview (header, totals, members, activity, organizer-only editing), settings (edit, currency lock, confirmed status change, typed-name delete) and the header search, plus the money, date, filter and schema helpers. The Phase 3 migration was applied on **PGlite** after the seven earlier ones, and **71 SQL checks** passed as organizer, admin, participant, outsider, anon and a user with no profile: atomic create with organizer membership and audit rows, idempotent retry, refused statuses, budgets and dates, no direct inserts, role-correct listing and totals, organizer-only updates with audit rows, currency lock, the activity feed visible to members only, cover storage policies, and organizer-only delete that removes everything event-scoped. That harness lives outside the repo (it needs `@electric-sql/pglite`).
- **Frontend (Phases 1–2):** the first 74 tests in 8 files (Vitest 5, React Testing Library, jsdom). They cover the route guards (auth, guest-only, membership, organizer-only), the auth provider (session, recovery, cache clearing), the login/register/forgot-password forms (validation, errors, redirects), the app shell (sidebar, bottom bar, More sheet, event tabs by role), the UI components, Zod schemas, redirect safety, error mapping and the query retry policy.
- **Database:** the seven migrations were applied to **PGlite (Postgres 17)** with Supabase stand-ins (roles, `auth.users`, `auth.uid()`, `storage.objects`), and 90 constraint and RLS checks passed. The last eight confirm the helpers moved to `private`, work from there, and can't be called by `anon`. As four users (organizer, admin, participant, outsider), they confirm that:
  - the outsider sees nothing from the event;
  - a participant can't promote themselves, write expenses or settlements directly, read audit logs or invitations, or change their email;
  - an admin can't edit event details or read `token_hash`;
  - unbalanced expenses and cross-event members are rejected.

  This harness is not in the repo yet, because it needs the `@electric-sql/pglite` devDependency. It is **not** a substitute for running the checks against real Supabase (`supabase test db` with pgTAP), which needs Docker.
- **Hosted database (2026-12-17, after the push):** read-only checks with `npx supabase db query --remote --read-only` confirmed:
  - 17 public tables, all with RLS on, and 26 policies;
  - both `auth.users` triggers (`on_auth_user_created`, `on_auth_user_email_changed`);
  - 11 default categories and all 6 RLS helpers;
  - the `expense-receipts` bucket is private, limited to 5 MB and JPEG/PNG/PDF, and has its two storage policies;
  - `anon` can't run the helpers or read `profiles`; `authenticated` can't read `invitations.token_hash` or insert `events` directly;
  - REST calls with the publishable key and no session get `401 permission denied` on `profiles`, `events` and `expense_categories`.

  The first `npx supabase db advisors --remote` run gave 6 warnings (`authenticated_security_definer_function_executable`). They said the RLS helpers could be called at `/rest/v1/rpc/...`. Migration `20261217110340` moved the helpers to `private`. After that push, the live database shows:
  - no helpers left in `public`, all six in `private`, and 17 policies calling `private.*`;
  - `anon` has no usage on `private`, and `authenticated` can execute the helpers;
  - `POST /rest/v1/rpc/is_event_member` returns `404 PGRST202`;
  - `db advisors --type all` reports **No issues found**.

  The role-by-role RLS checks have not yet run against the hosted database with real user JWTs.
- **Manual:** `npm run dev` was checked in the browser at 375 px (phone), 768 px (tablet) and 1280 px (desktop) with no horizontal overflow. The signed-in shell was checked with a stand-in session against an unreachable API, which also exercises the error states and offline sign-out.

## Credits

- Sign-in and register background: Poombarai village near Kodaikanal, photo by [Abhishek Prasad](https://unsplash.com/@whatsabhidoing) on [Unsplash](https://unsplash.com/photos/jxPFAa8_9o0) (Unsplash License). Stored in `public/images/login-poombarai.webp` (1000 × 1333 WebP, about 300 KB); it is not in the offline precache. Phones and tablets show it full screen behind the card, larger screens on the left half.
