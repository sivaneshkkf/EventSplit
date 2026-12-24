# Deploying EventSplit (spec §25)

| Part | Where |
|---|---|
| Frontend (static PWA) | Netlify (`netlify.toml`) or Vercel (`vercel.json`): pick one |
| Database, Auth, Storage | Supabase (hosted project) |
| Server logic | Postgres RPCs and triggers, applied as migrations |
| Domain | Your custom domain, on the frontend host |

## Live deployment (2026-12-19)

| | |
|---|---|
| Repository | https://github.com/sivaneshkkf/EventSplit (private, branch `main`) |
| Vercel project | `eventsplit` in "sivaneshkkf's projects", linked to the repository: **every push to `main` deploys to production**; other branches get preview deployments |
| Production URL | https://eventsplitkkf.vercel.app |
| Environment variables | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key) for production, preview and development. No service-role key |
| Supabase project | `gijnvvqovipsuhgasanq` (production) |

**Email links (done 2026-12-24).** Supabase's *Site URL* is `https://eventsplitkkf.vercel.app` and *Redirect URLs* has `https://eventsplitkkf.vercel.app/**`, so sign-up confirmation and password-reset emails open the live site. Before that, the default `http://localhost:3000` sent people to a page that doesn't exist. Don't run `npx supabase config push` from this repository: `supabase/config.jsonc` holds the local addresses and would undo this.

There are no Edge Functions to deploy: every server operation is a security-definer RPC in `supabase/migrations/`.

## 1. Before every deploy

```powershell
npm run verify
```

This runs lint, all tests and a production build. The build ends with `scripts/check-build.mjs`, which **fails** when:
- a Supabase service-role key or `sb_secret_` key ended up in `dist/`;
- a deploy build (CI, Netlify or Vercel) has no Supabase URL baked in.

The SQL checks (RLS and RPCs, role by role) run on PGlite; see README → Testing.

## 2. Database first, then the frontend

The frontend expects every migration to be applied. Deploy in this order:

1. Check what would change:
   ```powershell
   npx supabase db push --remote --dry-run
   ```
2. Apply it:
   ```powershell
   npx supabase db push --remote
   ```
3. Then deploy the frontend.

If the frontend goes out first, screens that need a new column show "This needs a database update that isn't applied yet" instead of failing silently.

Never change production tables by hand in the dashboard: every change is a migration (spec §25).

**Separate projects.** Use a second Supabase project for development or staging, and link the CLI to it while you try out migrations (`npx supabase link --project-ref <dev-ref>`). Relink to production only to push.

## 3. Frontend host

Environment variables (Site settings → Environment variables on Netlify, Project → Settings → Environment Variables on Vercel):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the anon or publishable key |

Never add the service-role key: everything starting with `VITE_` is shipped to the browser.

**Netlify:** import the repository; the build command (`npm run build`), the publish folder (`dist`) and Node 22 come from `netlify.toml`.

**Vercel:** import the repository; `vercel.json` sets the build and output, and Node comes from `engines` in `package.json`.

Both configs:
- serve `index.html` for app routes, so deep links and refreshes work;
- send `sw.js`, `index.html` and the manifest with `no-cache`, so updates reach users;
- cache hashed `/assets/*` for a year;
- send the security headers in `deploy/headers.json`: Content-Security-Policy (scripts only from the app; connections only to the app, `*.supabase.co` and Google Fonts; no framing), HSTS, `nosniff`, a strict referrer policy and a permissions policy.

  A test keeps both files in step with `deploy/headers.json`. `npx vite preview` sends the same policy locally, minus HSTS.

## 4. Supabase production settings (dashboard)

These live in the hosted project, not in the repository:

1. **Authentication → URL Configuration:**
   - set *Site URL* to `https://<your-domain>`;
   - add `https://<your-domain>/**` to *Redirect URLs*;
   - keep `http://localhost:5173/**` only on the development project.

   Sign-up confirmations and password-reset emails use these URLs.
2. **Authentication → Providers → Email:**
   - "Confirm email" is off (the owner's choice, 2026-12-24), so sign-up needs no email. Turn it on only with your own SMTP: the built-in email service sends just a few emails per hour;
   - set the minimum password length to 8, with letters and digits (matches the app and `supabase/config.jsonc`).
3. **Authentication → Attack protection:**
   - turn on **leaked-password protection** (the one remaining `db advisors` warning; needs the Pro plan);
   - keep the default rate limits.
4. **Authentication → Emails → SMTP:** set up your own SMTP provider. The built-in sender is for testing only and sends a few emails an hour.
5. **Database → Backups:**
   - daily backups come with the Pro plan;
   - add Point-in-Time Recovery if you need restores to the minute;
   - on the Free plan there are none, so export regularly with `npx supabase db dump --remote`.
6. **Storage:** the five buckets (expense receipts, event covers, settlement proofs, collection receipts, member images) are created by the migrations, all **private**; files are shown through short-lived signed URLs, to event members only (member images: only to whoever saved them). Nothing to do by hand.

## 5. Custom domain

1. Add the domain on Netlify (Domain management) or Vercel (Settings → Domains) and create the DNS records they show. HTTPS is issued automatically.
2. Update the Site URL and Redirect URLs in Supabase (step 4.1) to the new domain.
3. Optionally, set a custom domain for the Supabase API (paid add-on). Then update `VITE_SUPABASE_URL`, and the `connect-src` in `deploy/headers.json`, `netlify.toml` and `vercel.json`, if it isn't on `*.supabase.co`.

## 6. After deploying: production checks

Sign in on the live domain and go through:

- [ ] **Accounts:** register a new account, confirm the email, sign out, sign in again, reset the password from the email link.
- [ ] **Event setup:** create an event, invite a second account with a link, and accept it in another browser.
- [ ] **Expenses:**
  - add an expense with two payers and a percentage split;
  - as a participant, submit one and approve it as the organizer;
  - attach a receipt and open it.
- [ ] **Settling up:** record a part payment, confirm it as the receiver, and check that the balances moved.
- [ ] **Reports:** export the PDF and the Excel report.
- [ ] **Notifications and settings:**
  - check the bell's unread count, open a notification, and mark all as read;
  - turn a notification type off in Settings;
  - change the default currency and create an event.
- [ ] **App install:** install the app (Android or desktop: Install app in the account menu; iPhone: Share → Add to Home Screen).
- [ ] **Offline:** go offline (airplane mode), add an expense, reconnect, and check that it synced once.
- [ ] **Errors and layout:** the browser console shows no errors; nothing scrolls sideways on a phone.
- [ ] **Security headers:** the response headers include the Content-Security-Policy (DevTools → Network → the document).
- [ ] **Database advisors:**
  ```powershell
  npx supabase db advisors --remote
  ```
  This should list only lint 0029 (public RPCs, expected), plus leaked-password protection if it's still off.
