# EventSplit implementation checklist

Legend: `[x]` done and verified · `[~]` done locally but not verified against real Supabase · `[ ]` not done.
Last updated: 2026-12-17 (Phases 1–4).

## Phase 1: Project setup

- [x] React + Vite (JavaScript, no TypeScript); dependencies installed
- [x] Tailwind CSS v4 with the spec §3.2 palette as tokens; Inter font
- [x] React Router route table (spec §15) with guards, unauthorized page and not-found page
- [x] Supabase client (`src/services/supabase.js`) and `.env.example`; the app runs without credentials and explains the setup
- [x] Reusable components: sidebar, mobile bottom navigation, top navigation, page header, stat card, avatar, status badge, data table, search field, filter dropdown (select), modal (bottom sheet on phones), confirmation dialog, form controls, empty state, loading skeleton, error message, toasts
- [x] Responsive layout: collapsible sidebar (tablet starts collapsed), top bar, bottom bar with a More sheet, no horizontal overflow at 375, 768 or 1280 px
- [x] Login and registration screens (plus forgot password, reset password, check-your-email)
- [x] Event card (grid and list layouts)
- [ ] Expense card and chart wrappers: built with their data in Phases 5 and 7
- [x] Header search (opens the event list with the query)

## Phase 2: Database and authentication

- [x] Migrations written: profiles plus 16 core tables, constraints, indexes and default categories
- [x] Profile created by an `after insert on auth.users` trigger (plus email sync)
- [x] RLS helper functions (security definer, empty search_path, authenticated-only, in the `private` schema)
- [x] RLS enabled on every table; no `using (true)`; anon has no access; column-level write grants
- [x] Private `expense-receipts` bucket (5 MB, JPEG/PNG/PDF) and storage policies
- [x] Auth context (session persistence, recovery session, cache cleared on user change)
- [x] Protected routes: RequireAuth, GuestOnly, RequireEventMember, RequireEventRole
- [x] Email/password sign-up, sign-in, sign-out (works offline), password reset, resend verification, profile editing, change password
- [x] Supabase project linked (`gijnvvqovipsuhgasanq`), CLI logged in, `.env.local` set with the URL and publishable key
- [x] Migrations applied to Supabase: `npx supabase db push --remote` succeeded on 2026-12-17, and the remote migration history shows all seven
- [x] Hosted schema checked read-only: 17 tables with RLS, 26 policies, auth triggers, 11 categories, private 5 MB bucket, `anon` denied
- [~] Permission tests: 90 constraint and RLS checks pass on PGlite (Postgres 17) with Supabase stand-ins. They have not run against the hosted database with real user JWTs, or with pgTAP
- [x] Security advisor clean: the RLS helpers moved to the unexposed `private` schema (migration `20261217110340`), and `db advisors --type all` finds no issues
- [ ] Auth URL configuration: set the Site URL and redirect URLs to `http://localhost:5173` in the dashboard
- [~] Auth against real Supabase: connected, but sign-up and sign-in haven't been tried yet. The UI flows are covered by unit tests with mocked services
- [ ] Google OAuth (optional)

## Phase 3: Event management

- [x] Migration `20261217130000_event_management.sql`: `create_event` (event + organizer membership + audit + activity, idempotent), `delete_event`, `list_my_events`, `get_event_summary`, event audit trigger, private `event-covers` bucket and policies
- [x] Migration checked on PGlite (71 checks pass) and applied to the hosted project on 2026-12-17 (functions, trigger, bucket and policies confirmed read-only)
- [x] Event service and query hooks (`src/services/event.service.js`, `src/hooks/useEvents.js`)
- [x] Event list: search, type/status/date filters, sorting, grid and list views, filters in the URL
- [x] Create event: every spec §5.3 field, optional cover image, draft or dated status, duplicate-submit protection
- [x] Event details: header (cover, name, type, dates, location, status, member count), summary cards, details, participants, activity
- [x] Edit event, cover, status (complete, cancel, archive and back), delete with typed confirmation: organizer only
- [x] Event roles in the UI (role badges, organizer-only settings and edit) and on the server (RLS + RPC checks)
- [x] Activity history tab
- [x] Dashboard "Your events"
- [x] Tests: 39 new frontend tests (113 total) pass; lint and build clean
- [ ] Spec §13 `create-event` Edge Function: replaced by calling the RPC directly (see README, "Phase 3 decisions")
- [ ] Checked in the browser against the hosted project with a real account (needs a sign-in)
- [ ] Optional: turn on leaked password protection (advisor warning; Auth → Attack Protection)

## Phase 4: Participants

- [x] Migration `20261217140000_participants.sql`: add/remove/leave, role change, hand-over, invite links (create, cancel, preview, accept), roster with private contact details
- [x] Migration checked on PGlite (97 checks; Phase 3's 72 still pass) and applied to the hosted project on 2026-12-17 (functions, grants and column privacy confirmed read-only)
- [x] Participant list: avatar, name, contact details (managers and self), role, join and invitation status, former members, search
- [x] Manual participant form (name, mobile, email, role) with optional invite link
- [x] Contact Picker where supported, with a review step before saving; hidden elsewhere
- [x] Invitation screen: Copy, WhatsApp and system share; one live link per person
- [x] Invitation acceptance (`/invite/:token`): preview, join, and every failure state
- [x] Role management: make admin / participant, make organizer, remove, leave (UI and server)
- [x] Tests: 31 new frontend tests (144 total); lint and build clean
- [x] Paid / share / outstanding per participant (added in Phase 6)
- [ ] Checked in the browser against the hosted project with real accounts (add, invite, join from a second account)

## Phase 5: Expenses

- [x] Migration `20261217150000_expenses.sql`: create, edit (optimistic locking, revisions), approve, reject, void, receipt records, custom categories; tighter receipt storage rules
- [x] Migration checked on PGlite (105 checks; Phase 3 and 4 checks still pass) and dry-run against the hosted project
- [x] Migration applied to the hosted project on 2026-12-17, then checked read-only (RPCs, grants, storage policies, advisors)
- [x] Migration 11 (`20261217150100_receipt_helper_grants.sql`, grant tidy-up) pushed on 2026-12-17
- [x] Split functions in `src/utils/money.js` (equal, custom, percentage, weighted, validation), mirrored by `private.allocate_shares`
- [x] Categories: 11 defaults plus your own custom ones (add, delete unused)
- [x] Add expense: multiple payers, selected participants, four split methods with live preview, receipts
- [x] Expense list with totals, search, category, status, date and "mine" filters
- [x] Expense details: payers, shares, receipts via signed URLs, history; approve, reject (reason required), void
- [x] Edit expense, with the rules by role and status
- [x] Tests: 53 new frontend tests (197 total); lint and build clean; checked in the browser at desktop and phone width
- [ ] Checked end to end against the hosted project with real accounts (needs the migration applied)
- [ ] Receipt files of a deleted event are left in the bucket (clean-up job, Phase 9)

## Phase 6: Financial engine

- [x] Migration `20261217160000_settlements.sql`: `get_event_balances`, `record_settlement`, `confirm_settlement`, `reject_settlement`, `cancel_settlement`, `attach_settlement_proof`; `review_note` and `proof_path` columns; private `settlement-proofs` bucket and policies
- [x] Migration checked on PGlite (72 checks; Phase 3, 4 and 5 checks still pass)
- [x] Migrations 11 and 12 pushed to the hosted project on 2026-12-17 and checked read-only (RPCs, grants, bucket, policies, columns, advisors)
- [x] Money engine: `computeBalances`, `suggestSettlements`, `checkSettlement`, `toSignedPaise` (integer paise, sums checked to zero)
- [x] Balances screen: your balance, who pays whom, everyone's paid, share, settled and balance
- [x] Settlement recording: from, to, amount (partial allowed, overpayment refused), date, method, reference, notes, optional proof; idempotent
- [x] Settlement confirmation and rejection by the receiver (managers for people without an account), cancel, attach proof
- [x] Payment history with filters; "waiting for you to confirm"
- [x] Paid / share / balance on the participant list
- [x] Audit history for the organizer and admins (Activity → Audit log)
- [x] Tests: 41 new frontend tests (238 total); lint and build clean; error states and audit log checked in the browser
- [ ] Checked end to end against the hosted project with real accounts (needs the migration applied)

## Phase 7: Reports

- [x] Migration `20261217170000_dashboard.sql`: `get_my_dashboard()` (totals, categories, months per currency; recent expenses, pending payments, activity)
- [x] Migration checked on PGlite (29 checks; Phase 3–6 checks still pass)
- [x] Migration 13 pushed to the hosted project on 2026-12-17 and checked read-only (grants, search path, anon refused, advisors)
- [x] Dashboard statistics: event counts, your spending, you need to pay, you will receive, per currency
- [x] Dashboard charts: monthly spending, spending by category; lists: your events, payments waiting, recent expenses, recent activity; quick actions
- [x] Event report: summary, category report, member-wise report, expense history, settlement report
- [x] PDF export (all sections from spec §10.6), Excel export (one sheet per section, numeric amounts), Print
- [x] Tests: 20 new frontend tests (258 total); lint and build clean; exports generated in the browser; checked at desktop and phone width
- [ ] Checked end to end against the hosted project with real data (needs the migration applied and some expenses)

## Initial collection and event fund ([INITIAL_COLLECTION_SPEC.md](INITIAL_COLLECTION_SPEC.md))

- [x] Feature request saved as `INITIAL_COLLECTION_SPEC.md`
- [x] Migration `20261217180000_initial_collection.sql`: settings, contributions, payments, fund, append-only ledger, `expense_payments.source`, RLS, receipts bucket, triggers, 13 RPCs, audit rows
- [x] Migration checked on PGlite (102 checks, all 10 scenarios; Phase 3–7 checks still pass)
- [x] Migration 14 pushed to the hosted project on 2026-12-17 and checked read-only (grants, search path, RLS, triggers, bucket, anon refused, advisors)
- [x] Collection settings when creating an event and in event settings (fixed or custom, amount, deadline, on/off)
- [x] Collection screen: overview, progress, participant table with search/filter/sort, history, record payment with receipt, quick entry, reverse, change expected amount, close/reopen
- [x] Event fund: balance, summary, ledger with running balance; refunds, carry forward, adjustments
- [x] Expenses paid by the event fund, personally, or mixed; fund spending needs an organizer or admin
- [x] Balances: contributions and refunds counted, fund refunds first, then member payments; event can't complete while the fund holds money
- [x] Offline payment drafts (Dexie), never shown as received until recorded
- [x] Report, PDF and Excel: collection, fund report, fund ledger, participant statements
- [x] Tests: 38 new frontend tests (296 total); lint and build clean; create-event form checked at desktop and phone width
- [ ] Checked end to end against the hosted project with real data (set up a collection on a test event and record payments)
- [ ] Collection notifications (needs the notification types extended)

## Phase 8: PWA

- [x] Web app manifest and icons (64, 192, 512, maskable 512, Apple touch 180)
- [x] Service worker (Workbox): precached app shell, every route falls back to it, fonts cached; API responses never cached
- [x] Install: browser prompt kept and offered as **Install app**; iPhone via Add to Home Screen
- [x] Update notification with Reload / Later; hourly check for installed apps
- [x] IndexedDB (Dexie v2): expense drafts, collection drafts, offline copy of reads (per user, 14 days, cleared on sign-out)
- [x] Offline expense creation: client UUID → PENDING_SYNC → shown in the list → sync on reconnect with the same id → server validates → result stored → SYNCED
- [x] Duplicate prevention (idempotent id, one sync at a time) and explicit conflict handling (both versions, never overwrite a newer record)
- [x] Critical operations need a connection and say so at once
- [x] Offline banner with what still works and how many expenses wait
- [x] Tests: 22 new (318 total) for creation, reconnection, duplicates, conflicts, receipts, offline data, install; lint and build clean
- [x] Checked on a production build: manifest, icons, service worker, precache, deep link offline shell, update prompt → Reload
- [ ] Real offline round trip on a phone (airplane mode → add expense → reconnect) and installing from the browser prompt
- [ ] Push notifications (optional per spec §17; `user_devices` is ready)

## Phase 9: testing and deployment

- [x] Automated tests: 356 Vitest tests (27 files) and the PGlite SQL suites (Phases 3–9) all pass
- [x] Spec §23 gaps filled: logout, password reset, invalid sessions
- [x] Financial calculations validated: 1,000 random events checked against the engine's invariants
- [x] Permission and RLS checks re-run for every phase with the new migration applied
- [x] No placeholder screens: Notifications (list, unread count, mark read, mark all) and Settings (currency, notification preferences, app and offline data)
- [x] Migration 15 (preferences and the remaining notifications), 40 SQL checks, dry-run against the hosted project
- [x] Migration 15 pushed to the hosted project (2026-12-17) and verified read-only; Settings and Notifications load signed in
- [x] Mobile layouts: 16 screens at 375 px, no sideways scroll
- [x] Production config: `netlify.toml`, `vercel.json`, security headers (CSP, HSTS…), build secret check, `npm run verify`
- [x] Production build checked under the CSP against the hosted database: no violations
- [ ] Deploy the frontend (Netlify or Vercel) with the two `VITE_` variables
- [ ] Supabase production settings: Site URL and redirect URLs, leaked-password protection, SMTP, backups
- [ ] Custom domain
- [ ] Production checks (end of DEPLOYMENT.md)

## Redesign: landing page and event workspace

- [x] Landing page at `/`: welcome header, Create New Event, 4 event-count cards (the 5 money cards across events were removed on 2026-12-19 at the user's request; money stays per event, on the cards and the event dashboard)
- [x] My Events: search (name, location, category), status tabs, category and date filters, three sorts, grid/list, empty and no-match states; cards show collected, expenses, participants and status and open the event dashboard
- [x] Event workspace layout: grouped sidebar (Overview, Management, Financial, Other), event name and category icon, user menu, All Events, Logout; collapsible on desktop, drawer on phones
- [x] Event dashboard: header, role-aware quick actions, 8 cards, 3 charts, recent activity, recent expenses, pending collections
- [x] Event Fund page: balance, collections, fund expenses, refunds, adjustments, statement, full ledger, refund and adjustment actions
- [x] New routes `/events/:id/{dashboard, participants, collections, fund, expenses, splits, settlements, reports, activity, settings}`; old paths redirect
- [x] Migration 16 `20261219100000_event_stats.sql` (`get_my_event_stats()`): 31 SQL checks on PGlite (Phases 3–9 still pass); dry-run against the hosted project
- [x] Migration 16 pushed to the hosted project (2026-12-19), verified read-only (definer, empty search path, anon refused, advisors) and the money cards checked signed in
- [x] Tests: 390 Vitest tests (29 files) pass; lint and build clean; checked in the browser at 800 px and 375 px (no sideways scroll)
- [ ] The design screenshot the request mentions was not attached: compare against it when available

## Splits moved to Split Management (2026-12-19)

- [x] Add and edit expense: no split controls; a "Shared by" summary (new expenses are shared equally by everyone) with a link to Split Management when editing
- [x] Edit expense refuses an amount that no longer fits a custom or percentage split, and says where to change it
- [x] Split Management: "Expense splits" list with Change split for the expenses you may edit; dialog with who shares it and the four methods, live preview, version check, server errors shown
- [x] Expense details: Change split link for editors; `?expense=<id>` opens the dialog
- [x] Tests: 397 Vitest tests (30 files) pass; lint and build clean; checked in the browser (the test event has no expenses, so the dialog was checked by tests only)

## Final acceptance criteria (spec §27)

- [~] Users can register and log in (built and unit-tested; not yet run against Supabase)
- [~] Users can create events (built, tested and deployed to the database; not yet tried signed in)
- [~] Users can invite participants (built, tested and deployed; not yet tried with real accounts)
- [~] Users can assign event roles (built, tested and deployed; not yet tried with real accounts)
- [~] Participants can join events (built, tested and deployed; not yet tried with real accounts)
- [~] Users can add expenses (built, tested and deployed; not yet tried signed in)
- [~] Users can add multiple payers (same)
- [~] Users can select expense participants (same)
- [~] All supported split methods work (equal, custom, percentage, weighted; client and server tested)
- [~] Expense totals and shares match (checked by the form, the RPC and the deferred DB constraint)
- [~] Member balances are accurate (engine and SQL tested against the spec §8 table; not yet on the hosted project)
- [~] Settlement suggestions work (tested; not yet on the hosted project)
- [~] Partial settlements work (tested; not yet on the hosted project)
- [~] Payment confirmations work (tested; not yet on the hosted project)
- [~] Reports display real database data (built from live data; dashboard migration applied, not yet viewed signed in)
- [~] PDF export works (generated and checked; not yet from a real event)
- [~] Excel export works (generated and read back; not yet from a real event)
- [~] Unauthorized access is blocked (route guards plus RLS; RLS checked role by role on PGlite, and anonymous access confirmed blocked on the hosted project)
- [~] RLS policies are tested (role by role on PGlite; hosted checks with real user JWTs still pending)
- [~] Receipt uploads are private (private bucket, signed URLs, upload and delete rules tested on PGlite; applied to the hosted project)
- [~] PWA can be installed (manifest, icons and service worker verified on a production build; the install prompt itself not yet tried on a phone)
- [~] Offline expense synchronization works (queue, same-id sync, duplicate prevention and conflicts tested; a real airplane-mode round trip still to do)
- [x] Mobile and desktop layouts work (all 16 screens checked at 375 px in Phase 9)
- [x] No critical console or runtime errors remain (Phase 9 sweep on the production build, signed in; after migration 15, no failed requests)

## Landing page money cards removed (2026-12-19)

- [x] Total Members, Total Collected, Total Expenses, Pending Collection and Remaining Event Fund removed from `/`; the event-count cards stay
- [x] Event cards keep their own collected and expenses; if those can't load, an error with retry shows above the list
- [x] Tests: 393 Vitest tests (30 files) pass; lint and build clean; checked in the browser

## Mobile-first simplification (2026-12-21, [spec](EventSplit_Mobile_First_Implementation_Spec.md))

- [x] Five event destinations (Overview, Members, Collections, Expenses, Split): phone bottom bar with safe area, 56 px targets and active state; desktop sidebar; "⋯" event menu (edit details, settings, reports, activity, back to My Events)
- [x] Old event paths redirect (dashboard, members, collection, splits, fund, settlements), query kept
- [x] Landing: 4 count cards, search by name/location, status tabs, money-free event cards with "Open event"
- [x] Create event opens the new event's Overview, whose first next step is "Add participants to get started."
- [x] Overview: compact header, 5 figures, 3 shortcuts by role, the four empty-state lines
- [x] Participants: notes, edit (organizer: anyone; admin: participants and self), detail sheet, add several at once, collection status / contributed / share / net per card
- [x] Collections: summary of expected / received / pending only; payment history as cards with search, method, date and reversed filters; reversal from the history
- [x] Expenses: total / event fund / personal totals, payment-source filter, "Paid through" line, receipt indicator
- [x] Split page: totals, unresolved items, per-participant results with Gets back / Owes, refunds, transfers, expense splits, payments, event fund, organizer review before completing
- [x] Migration 17 `20261221100000_participant_details.sql`: 42 SQL checks on PGlite (phases 3–10 still pass); dry run against the hosted project lists only this migration
- [x] Migration 17 pushed to the hosted project (2026-12-21) and verified read-only (definer, empty search path, `anon` refused, notes column not readable through the table, 17 migrations in the remote history)
- [x] Tests: 406 Vitest tests (29 files) pass; lint, Prettier and build clean
- [x] Lists as tables (2026-12-21, follow-up request): members (List / Table switch, remembered), collections, payment history, expenses, split results, expense splits, payments, fund ledger and reports; columns drop out by the table's own width; row menus float so a table can't cut them off
- [x] Filters folded behind a Filters button (count of filters on, Clear filters) on members, collections, payment history, expenses and payments; search stays in view
- [x] Tests: 410 Vitest tests (29 files) pass; lint, Prettier and build clean
- [x] Browser: every table fits without sideways scrolling at 375, 768, 1024 and 1280 px; at 320 px the page doesn't scroll sideways (the fund ledger table scrolls inside itself)
- [x] Browser (dev server, signed in): 375 px, 768 px and 1280 px; no sideways scroll on any section; bottom bar never covers content; old links redirect; Split nets add up to the fund
- [x] After the push, in the browser: the payment history lists the test event's two partial payments as separate records (₹3,000 + ₹1,000); the participant edit form opens with their details (not saved, to keep production data unchanged)
- [ ] Saving a participant edit and reversing a payment were not run on production data (covered by Vitest and the SQL checks); try them on a test event

## Navy and slate-blue theme (2026-12-21)

- [x] Palette tokens (#06141B, #11212D, #253745, #4A5C6A, #9BA8AB, #CCD0CF) mapped onto the semantic tokens; gradients primary, primary-strong, dark and soft; navy-tinted shadows
- [x] Text contrast: ink-muted 6.9:1 on white; money colours darkened to pass AA (receive 5.2:1, pay 6.6:1, pending 5.4:1)
- [x] Buttons, cards, inputs, badges, stat cards, skeletons, modal, drawer, sidebars and both bottom bars restyled; logo, favicon and PWA icons redrawn
- [x] Landing welcome and event overview header on the dark gradient; event cards lift on hover
- [x] Collection progress bar on Overview and Collections (figures from the existing collection summary)
- [x] CSS motion: page fade-in, dialog sheet/pop, drawer, button press, progress grow, skeleton shimmer; all off with "reduce motion"
- [x] Tests: 411 Vitest tests (29 files) pass; lint, Prettier and build clean
- [x] Overview rebuilt from the owner's mockup: header with cover backdrop, action tiles, "Event summary" (tinted cards + dark remaining fund), collection progress, next steps when needed, "Quick actions"
- [x] Mockup style on every page: tinted figure cards with icon circles, one dark highlight card per page, icons on every section and card title, section icon beside each workspace page title
- [x] Tests: 411 pass after updating the overview tests (region "Event summary", quick actions instead of "All set") and finding figure cards by `data-stat-card`
- [x] Browser (dev server, signed in, the new event): no sideways scroll on landing, the five sections, add expense and create event at 320, 360, 375, 390 and 430 px, or on the landing and five sections at 768, 1024 and 1440 px; bottom-bar targets 56 px; Record payment sheet opens and closes (nothing saved)

## Storm Gray, Pale Sky and Sun Yellow theme (2026-12-21)

- [x] Palette tokens (#2C3540, #DCE7F0, #FFD21F and their deeper/softer shades) replace the navy palette; the semantic tokens, gradients and shadows are mapped onto them
- [x] Contrast: ink 12.4:1 and ink-muted 6.2:1 on white (5.0:1 on pale sky); storm gray on yellow 8.6:1 (7.2:1 on hover yellow); yellow on storm gray 8.6:1; pale sky on storm gray 9.9:1; money colours still pass AA on the new canvas
- [x] Yellow is never text on light backgrounds. It is used for primary buttons, the Add Expense tile, the active nav item, the organizer badge, the progress fill, the input focus ring, and icons on dark surfaces
- [x] Yellow focus outline on dark surfaces (`data-surface="dark"`)
- [x] Logo, favicon, PWA icons and manifest/theme colours redrawn
- [x] Tests: 411 pass; lint, Prettier and build clean
- [x] Browser (dev server, the live event): Overview, landing, add expense and participants checked at 390 px and 1280 px; no sideways scroll on landing, the five sections, add expense and create event at 320 and 375 px

## All Events popup (2026-12-22)

- [x] Opens from the header back arrow (phones) and the sidebar "All Events"; the landing page and "Return to My Events" are unchanged
- [x] Only a header, the Events / Summary / Settings tabs (Events first), search and status filters, and the gallery; no bottom bar or dashboard content
- [x] Photo cards: the cover photo, or a code-drawn mountain scene seeded by the event. Status, name, location, dates, participants and an arrow sit on the photo
- [x] Card click closes the popup and opens `/events/:eventId/overview`; back returns to where it was opened; Escape, the close button and the backdrop close it
- [x] Search by name or location; All / Active / Upcoming / Completed filters with counts, from the real event list
- [x] Summary tab: counts per status, each opening the gallery filtered to it, plus the event happening now or next up
- [x] Settings tab: sort order and showing completed events under All, saved on this device
- [x] CSS motion (no new library), all off with "reduce motion"
- [x] Tests: 7 new (418 total, 30 files) pass; lint, Prettier and build clean
- [x] Browser (dev server, the live event plus preview-only extra events in the tab, nothing saved):
  - Columns: 1 at 320–430 px, 2 at 768 px, 3 at 1024 and 1440 px
  - No sideways scroll at any width; no console errors
  - Card click opens the overview, and back returns to Expenses
  - A direct link with the popup open works, and closing it removes the parameter

## Sign-in photo on phones (2026-12-22)

- [x] Phones and tablets: the Poombarai photo fills the screen behind the sign-in, register, password, verify-email and invitation cards, with a white logo above and the photo credit below; the desktop split layout is unchanged
- [x] The photo stays still while a long form scrolls over it
- [x] The "Checking your session…" message is readable over the photo
- [x] Browser: 320, 390, 768 and 1290 px wide, and a phone on its side (844 × 390); no sideways scroll, no console errors
- [x] Tests: 2 new (420 total)

## All Events is the landing page (2026-12-23)

- [x] `/` opens the photo gallery right after sign-in; the All Events popup and the old dashboard are gone
- [x] Removed: welcome banner, large statistics, "My Events" list with its own search and filters, the global sidebar and the bottom bar (Home / Create / Alerts / Settings / More)
- [x] Header: Create Event (floating button on phones), notifications with the unread count, profile menu with sign out
- [x] Tabs: Events (search, status filters, gallery), Summary (four counts), Settings (account, gallery options, currency, notifications, app)
- [x] Card click opens `/events/:eventId/overview`; the event keeps its own navigation, with a way back to All Events in the header (phones), the sidebar and the "⋯" menu
- [x] Creating an event returns to All Events with the new event first, marked New
- [x] `/dashboard`, `/events` and `/settings` (with `#notifications`) redirect
- [x] No database, RLS or money logic changed
- [x] Tests: 419 pass; lint, Prettier and build clean
- [x] Browser (dev server, the live event plus preview-only events in the tab, nothing saved): no sideways scroll at 320, 390, 671, 768, 1024 and 1440 px; every route, redirect and way back above; the profile menu opens over the tabs; signed-out visits go to sign-in

## Groups and saved members (2026-12-23)

- [x] Schema inspected first; `event_members` reused with a nullable link to a saved member; three new tables, no duplicates of existing ones
- [x] Groups tab: Events (default), Groups, Summary, Settings; no bottom bar added; theme, gallery and workspace unchanged
- [x] Create, rename, edit and delete groups; icon or cover image; add, edit and remove members with photo, mobile number, email and notes
- [x] Create Event → Add members: manually, from one or several groups, or copied from an existing event; search, Select all, Clear selection, selected count and a review step
- [x] The same person in several groups is added once; a match on the name only is for the user to settle
- [x] Copying takes name, mobile number and email only; everyone arrives as a plain participant
- [x] Participants page: "From groups or events" for events that already exist
- [x] RLS on the new tables and bucket; writes only through RPCs that check the owner; event, collection and members saved in one transaction
- [x] Deleting a group or saved member leaves event participants and money records unchanged
- [x] Shared dialog: the bottom button no longer touches the screen edge on phones
- [x] PGlite: 130 checks for migration 18; the suites for phases 3–11 still pass
- [x] Tests: 457 pass (34 files); lint, Prettier and build clean
- [x] Browser (a local copy with the real migrations and made-up data): the full flow at 390 px, and no sideways scroll on ten screens and dialogs at 320, 390, 768, 1024 and 1440 px
- [x] Migration 18 applied to the hosted database on 2026-12-24 and verified read-only; existing rows unchanged
- [x] Frontend deployed by the push to `main`

## Split amounts on the Split page only (2026-12-24)

- [x] Share and balance (Gets back / Owes / Settled) removed from the participants list, table and details; collection status and amounts stay
- [x] Split: on phones each person's share now shows under their name (before, only the net fitted)
- [x] Tests: 458 pass; lint, Prettier and build clean

## Invitations survive sign-up (2026-12-24)

- [x] Cause: the confirmation email went to `localhost:3000`, the invitation in the address was lost, and the new account signed in to an empty All Events (account made, invitation still pending)
- [x] Supabase Site URL and Redirect URLs set to the live address
- [x] The opened invitation is remembered on the device; signing in, confirming the email or resetting a password leads back to it
- [x] All Events: invitation card, and "Join with a link" when there are no events
- [x] Checked in the browser with made-up people on a local stand-in (320, 390 and 1280 px): normal email link, email link that lost the address, plain sign-in, pasted message
- [ ] Not checked: a real sign-up on the live site (needs a real inbox)

## Participants table on phones (2026-12-24)

- [x] Real columns instead of stacked blocks: Participant, Collected, Payment and the actions menu, with column lines and right-aligned amounts
- [x] Phone number, email and invite link are in the person's details (tap the row); details now also show whether they've joined and their invite link
- [x] The smallest phones (320 px) show the payment status under the amount; an event without a collection shows Role and status instead
- [x] Checked in the browser at 320, 360, 390, 430, 768 and 1280 px: no sideways scroll, nothing cut off

## Sign-up without email confirmation (2026-12-24)

- [x] Checked first that nothing uses an email address to give access (invite links only) and that no account was waiting for confirmation
- [x] Confirm email turned off in the hosted project; verified on the live auth service, no other setting changed
- [x] Checked in the browser on a local stand-in: Create account → Join event → the event, and a clear message for an email that already has an account

## People added after the expenses (2026-12-24)

- [x] Card on Participants and Split for people missing from expenses, with **Add to expenses** (organizer and admins)
- [x] Dialog: who, which equal expenses, share before and after; each saved with its version, and one that fails doesn't stop the rest
- [x] Still shown for the older expenses after a newer one includes everybody; people left out on purpose are not reported
- [x] "No share" instead of "Settled" for someone in no expense
- [x] Checked in the browser on a local stand-in with the real database functions: totals, fund and nets agree, also when the amount doesn't divide evenly

## Children's rates (2026-12-24)

- [x] Adult or Child when adding or editing; the event's rate in Event settings (half by default); a rate for one child, free to 100%
- [x] Expected collection at the rate; typed amounts stay; someone who already paid more is settled at the end
- [x] New expenses use the rates; free children are left out
- [x] Saved expenses change only after a manager has seen the new shares and agreed
- [x] Migration 19 tested on PGlite with every earlier suite
- [x] Checked in the browser at 320, 390 and 1280 px on a local stand-in
- [x] Migration 19 applied to the hosted database on 2026-12-24, before the new frontend was deployed, and verified read-only; no amount changed

## One link for everyone (2026-12-24)

- [x] One event link to create, copy, share, replace and turn off (organizer and admins)
- [x] Sign in or register, choose your name, ask to join; nothing in the event is visible before approval
- [x] Requests on Participants: approve, decline, approve all; two people for one name are kept apart
- [x] Notifications for managers and for the person who asked
- [x] Migration 20 tested on PGlite with every earlier suite
- [x] Checked in the browser at 320, 390 and 1280 px on a local stand-in
- [x] Migration 20 applied to the hosted database on 2026-12-24, before the new frontend was deployed, and verified read-only; no data changed
