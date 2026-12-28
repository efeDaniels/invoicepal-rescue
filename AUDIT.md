# InvoicePal audit

Audit of the app exactly as generated (git tag `before-v1`, commit `1b77b7d`). Nothing was fixed during this stage.

- **Audited:** 28 December 2026, on a local Supabase (Docker) with invented seed data.
- **Scope:** 1,747 lines of app code in `src/`, plus `supabase/schema.sql` (231 lines).
- **How the app was made:** one pass by an AI model (Claude, `claude-fable-5-2`) from a single founder-style prompt, with no review or fixes afterwards. The prompt is in the `before-v1` commit message.

## Result in one paragraph

The audit found **28 problems: 0 Critical, 5 High, 9 Medium, 14 Low.** The part most AI-built apps get wrong, keeping one customer's data away from another, is done correctly here: 37 attacks from a second account and from a visitor with no account were all blocked. The real problems are elsewhere. The app gets some invoice amounts wrong by a cent, changing one setting re-labels every past invoice in a different currency, a user who forgets their password is locked out for good, there is no backup of anyone's data, and there is not a single automated test.

This is fewer serious problems than a typical AI-builder export has, and no Critical ones. That is reported as found.

| Area | Critical | High | Medium | Low | Verdict |
|---|---|---|---|---|---|
| Security | 0 | 1 | 2 | 4 | Data isolation is sound; account recovery and limits are missing |
| Data | 0 | 2 | 2 | 2 | Good constraints; no backups, invoices not protected from change |
| Reliability | 0 | 1 | 3 | 2 | Money maths is wrong in rare cases; failures are handled poorly |
| Performance | 0 | 0 | 0 | 1 | Fine |
| Code health | 0 | 0 | 0 | 2 | Fine |
| Operations | 0 | 1 | 1 | 1 | Nothing in place: no tests, monitoring or runbook |
| Usability | 0 | 0 | 1 | 2 | Works on a phone; contrast and keyboard gaps |
| **Total** | **0** | **5** | **9** | **14** | |

Severity scale: **Critical** = customer data exposed or lost today. **High** = will hurt real users or the business soon after launch. **Medium** = will cause support work, wrong numbers or abuse as usage grows. **Low** = polish and hardening.

## Baseline measurements

Production build (`npm run build`), served locally. Lighthouse 3 runs per page, median, cold cache. Local serving has no real network delay, so the absolute times flatter the app; they are a baseline for the after comparison, not a claim about live speed.

| Page | Device | Performance | Accessibility | Best practices | SEO | Largest paint | Transfer |
|---|---|---|---|---|---|---|---|
| Login | Desktop | 100 | 91 | 100 | 91 | 0.2 s | 156 kB |
| Login | Mobile | 100 | 90 | 100 | 91 | 0.8 s | 156 kB |
| Dashboard | Desktop | 100 | 95 | 100 | 91 | 0.6 s | 160 kB |
| Dashboard | Mobile | 98 | 95 | 100 | 91 | 2.4 s | 160 kB |
| Invoice list | Desktop | 100 | 95 | 100 | 91 | 0.6 s | 160 kB |
| Invoice list | Mobile | 98 | 95 | 100 | 91 | 2.4 s | 160 kB |
| Public invoice | Desktop | 100 | 90 | 100 | 54 | 0.5 s | 157 kB |
| Public invoice | Mobile | 99 | 90 | 100 | 54 | 2.3 s | 157 kB |

The public invoice's SEO score of 54 is intended: the page asks search engines not to index it.

| Bundle | Raw | Gzipped |
|---|---|---|
| JavaScript (one file) | 531.1 kB | 151.0 kB |
| CSS | 29.2 kB | 6.2 kB |

_Correction, added at the re-test: rebuilding the `before-v1` tag gives 153.0 kB gzipped for the JavaScript and 28.9 kB for the CSS. [RETEST.md](RETEST.md) uses those figures._

| Other baselines | Value |
|---|---|
| Automated tests | 0 |
| Known vulnerable dependencies (`npm audit`) | 0 |
| Accessibility rule failures (axe, 21 page/device checks) | 2 rules: colour contrast on all 21, scrollable region on 3 |
| Two-account access attacks blocked | 37 of 37 |

Raw reports: [audit/lighthouse-before/](audit/lighthouse-before/), [summary.json](audit/lighthouse-before/summary.json).

---

## Security

### What is fine

- **One account cannot reach another's data.** Row-level security is on for all four tables. 37 checks were run as a visitor and as a second signed-in account: reading, changing, deleting, planting rows, re-pointing invoices at someone else's client, and going through the `save_invoice` function. All were blocked and the victim's data was byte-for-byte unchanged afterwards. Evidence: [probe-access.out.txt](audit/probe-access.out.txt).
- **Visitors have no table access at all.** The only thing a visitor can call is the share-link function.
- **Share links are not guessable and switch off properly.** The token is a random 122-bit value, the response contains no internal ids, and an old link stops working the moment sharing is turned off.
- **No secrets in the app.** The built JavaScript contains only the public (`anon`) key. `.env` files are git-ignored.
- **No script injection.** HTML and script tags typed into every free-text field were displayed as text on all six screens that show them. Evidence: `scriptInjection` in [ui-probe.json](audit/ui-probe.json).
- **Signed-out visitors are redirected** from every private page to the login page.

### SEC-01 · High · A user who forgets their password can never get back in

- **What is wrong:** there is no "forgot password" link or reset page anywhere in the app.
- **Business risk:** every forgotten password becomes a lost customer or a manual support job that the founder has no tool to do.
- **Evidence:** no reset route in [src/App.jsx:36-63](src/App.jsx); no link on the login page ([screenshot](audit/screenshots/before-desktop-login.png)); the generated README lists it under "Not included (yet)".
- **Planned fix:** add a reset-request page and a set-new-password page using Supabase's built-in recovery emails.

### SEC-02 · Medium · The server accepts weaker passwords than the form promises

- **What is wrong:** the sign-up form demands 8 characters, but that check runs only in the browser. The server accepted a 6-character password and the password `password`.
- **Business risk:** accounts holding client and billing data can be protected by trivially guessable passwords.
- **Evidence:** `pw-6-chars` and `pw-common` in [probe-validation.out.txt](audit/probe-validation.out.txt); browser-only check at [src/pages/AuthPage.jsx:22](src/pages/AuthPage.jsx).
- **Planned fix:** set the minimum length and required character mix in the Supabase auth settings, kept in the repo's config.

### SEC-03 · Medium · Nothing limits how much one account can store

- **What is wrong:** text fields have no size limit and invoices have no item limit. The database accepted an 8 MB note, a 10,000-character invoice number and an invoice with 5,000 line items. Sign-up is open to anyone.
- **Business risk:** the free database holds 500 MB. One stranger with a script can fill it, after which Supabase can put the project in read-only mode for every customer.
- **Evidence:** `notes-8mb`, `number-10k`, `items-5000`, `signup-flood` in [probe-validation.out.txt](audit/probe-validation.out.txt). Acceptance was verified; actually filling the database was not attempted.
- **Planned fix:** length limits on every text column and a cap on line items per invoice, enforced in the database.

### SEC-04 · Low · Share links have rough edges

- **What is wrong:** a draft invoice can be shared publicly, links never expire, and the "do not index" instruction is added by JavaScript after the page loads, with no `robots.txt`.
- **Business risk:** an unfinished invoice can reach a client, and a crawler that does not run JavaScript sees no instruction to stay away.
- **Evidence:** `share-draft` in [probe-access.out.txt](audit/probe-access.out.txt); [src/pages/PublicInvoice.jsx:16-23](src/pages/PublicInvoice.jsx).
- **Planned fix:** add `robots.txt` and a response header for `/i/*`; warn before sharing a draft.

### SEC-05 · Low · Sign-up tells an outsider whether an email has an account

- **What is wrong:** signing up with an existing address returns "User already registered".
- **Business risk:** someone can test which of a list of people use the product. This applies when email confirmation is off, which the generated README suggests for testing.
- **Evidence:** `signup-existing` in [probe-validation.out.txt](audit/probe-validation.out.txt).
- **Planned fix:** keep email confirmation on in production, which makes Supabase give the same answer either way.

### SEC-06 · Low · No browser security headers

- **What is wrong:** the hosting configuration sets no content security policy and nothing to stop the app being embedded in another site's frame.
- **Business risk:** a missing second line of defence; no known way to exploit it today.
- **Evidence:** [vercel.json](vercel.json) and [public/_redirects](public/_redirects) contain only the page-routing rule.
- **Planned fix:** add a `_headers` file with a content security policy, frame protection and referrer policy.

### SEC-07 · Low · Signed-in users hold database permissions the app never uses

- **What is wrong:** the signed-in role holds `TRUNCATE`, `TRIGGER` and `REFERENCES` on all four tables, inherited from Supabase defaults.
- **Business risk:** none through the app's API today, which has no way to run them. It is unnecessary permission that a future feature could expose.
- **Evidence:** table grants query, 28 December 2026: `authenticated | invoices | DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE` (same for all tables); [supabase/schema.sql:70-73](supabase/schema.sql) grants only the four needed.
- **Planned fix:** revoke the three unused permissions in a migration.

### Not verified: rate limiting

Locally, 60 wrong-password attempts in 3.2 seconds and 40 sign-ups in a row were all answered with no limit, and the correct password still worked afterwards. Hosted Supabase applies its own limits that the local setup does not reproduce, so this is **not counted as a finding**. It will be re-tested on the hosted project. The app itself adds no protection of its own (no CAPTCHA, no lockout).

---

## Data

### What is fine

- **Sensible database rules exist.** Made-up statuses, negative quantities and prices, tax above 100%, blank client names and duplicate invoice numbers are all rejected by the database, not just by the form.
- **A client with invoices cannot be deleted**, and the app explains why.
- **An invoice and its line items are saved together or not at all** (one transaction in `save_invoice`).
- **All lookups are indexed.**

### DATA-01 · High · Changing the currency setting re-labels every existing invoice

- **What is wrong:** the currency is stored once per account, not on each invoice. Switching it in Settings changes every past invoice, including ones already sent to clients.
- **Business risk:** an invoice a client was sent for $7,400.00 shows ¥7,400 the next time they open the same link. Paid history and dashboard totals are re-labelled too. This is a wrong financial document in a customer's hands.
- **Evidence:** reproduced on a shared invoice: [before](audit/screenshots/before-currency-1-shared-invoice-usd.png), [same link after the settings change](audit/screenshots/before-currency-2-same-link-after-settings-change.png); `currencySwitch` in [ui-probe.json](audit/ui-probe.json); currency exists only at [supabase/schema.sql:14](supabase/schema.sql).
- **Planned fix:** store the currency on each invoice when it is created; the setting becomes the default for new invoices only.

### DATA-02 · High · There is no backup of any customer's data

- **What is wrong:** the Supabase free plan includes no backups, and the repository has no export script and no restore instructions.
- **Business risk:** one bad query, one mistaken delete or one lost project means every customer's invoices are gone with nothing to restore from.
- **Evidence:** no backup script or documentation in the repository; Supabase docs state daily backups start on the Pro plan (<https://supabase.com/docs/guides/platform/backups>).
- **Planned fix:** a scheduled database dump using free GitHub Actions, plus a written restore procedure that has been run once.

### DATA-03 · Medium · Sent and paid invoices can be changed or deleted without a trace

- **What is wrong:** a paid invoice still has Edit and Delete buttons, and nothing records that it changed. Client and business details are looked up live, so editing a client's address rewrites every invoice ever sent to them.
- **Business risk:** records a freelancer needs for tax and disputes can silently differ from what the client received.
- **Evidence:** actions on a paid invoice are `Mark as unpaid, Edit, Print / PDF, Delete invoice` (`paidInvoiceActions` in [ui-probe.json](audit/ui-probe.json), [screenshot](audit/screenshots/before-desktop-invoice-paid.png)); the invoices table has no `updated_at` and no triggers; live lookup at [src/lib/api.js:12](src/lib/api.js).
- **Planned fix:** lock paid invoices against editing and deletion until marked unpaid, and add an `updated_at` timestamp. Snapshotting client details is noted as a larger change and left for the owner to decide.

### DATA-04 · Medium · The database cannot be changed safely after launch

- **What is wrong:** the whole database is one file meant to be pasted into the Supabase website. It only creates tables that do not exist yet, so it cannot add a column or change a rule on a live database.
- **Business risk:** the first schema change after launch has to be done by hand on live data, with no record and no way to repeat it on a test copy.
- **Evidence:** `create table if not exists` throughout [supabase/schema.sql](supabase/schema.sql); no `supabase/migrations/` folder.
- **Planned fix:** convert the file into a first migration and make every later change a new migration in the repo.

### DATA-05 · Low · The database accepts states the form blocks

- **What is wrong:** by calling the API directly a signed-in user can save a due date before the issue date, a paid invoice with no payment date, a draft with a payment date in 2031, a line with a blank description, an invoice with no lines, an invalid client email and the currency `ZZZ`.
- **Business risk:** only the user's own data is affected, but any future import, integration or bug can write nonsense that the dashboard then adds up.
- **Evidence:** seven `ACCEPTED` rows in [probe-validation.out.txt](audit/probe-validation.out.txt).
- **Planned fix:** add the matching database constraints in a migration.

### DATA-06 · Low · Deleting is permanent and users cannot leave

- **What is wrong:** deleting an invoice removes it at once with no undo. There is no way to delete an account or export data.
- **Business risk:** an accidental click destroys a financial record; privacy-law requests to delete or export have to be done by hand in the database.
- **Evidence:** hard delete at [src/pages/InvoiceDetail.jsx:42](src/pages/InvoiceDetail.jsx); no account or export route in [src/App.jsx](src/App.jsx).
- **Planned fix:** document the manual procedure in the runbook. Building export and self-service deletion is recommended but outside a repair.

---

## Reliability

### What is fine

- **Classic floating-point traps pass.** 0.1 + 0.2, and the usual half-cent cases, come out right.
- **Tax is calculated correctly** once the line totals are right; no tax-only errors were found in 100,000 invoices.
- **A normal double-click does not create duplicates.** The save button disables itself; one client was created.
- **A failed save keeps what the user typed.**
- **Every screen has a loading state and an empty state**, and invoice-number clashes get a clear message.

### REL-01 · High · Some invoice lines come out one cent short

- **What is wrong:** the app multiplies quantity by price using ordinary floating-point numbers. When the exact answer ends in half a cent, it sometimes rounds down instead of up. 0.25 hours at $19.90 is $4.975 and should be $4.98; the app shows and totals $4.97.
- **Business risk:** invoices that disagree with the client's own arithmetic or accounting software, on a product whose whole job is getting the number right. The error is always in the client's favour.
- **Evidence:** [screenshot of the editor](audit/screenshots/before-rounding-one-cent-short.png). Against exact integer arithmetic, 617,938 of 179,406,000 quantity-and-rate combinations were wrong (0.34%), every one of them one cent under ([probe-money-realistic.out.txt](audit/probe-money-realistic.out.txt)). In a random sample of multi-line invoices 2.1% had a wrong total ([probe-money.out.txt](audit/probe-money.out.txt)); that sample uses larger amounts than a typical freelancer's. Code: [src/lib/format.js:39-43](src/lib/format.js).
- **Planned fix:** do the arithmetic in whole cents. Add tests that compare against exact arithmetic.

### REL-02 · Medium · Amounts can be shown in the wrong currency with no warning

- **What is wrong:** if the small request that loads the account's settings fails, the app quietly falls back to US dollars. The same happens for a moment on every page load.
- **Business risk:** a euro account sees, and can print or send, all its amounts in dollars.
- **Evidence:** with only that request blocked, a EUR account's dashboard showed `$3,992.98` and no error, still after 45 seconds ([screenshot](audit/screenshots/before-fail-profile-final-state.png), `profileFails` in [ui-probe-2.json](audit/ui-probe-2.json)). Code: error ignored at [src/context/AuthContext.jsx:29-30](src/context/AuthContext.jsx), fallback at line 43.
- **Planned fix:** show nothing until the settings have loaded, and show an error if they fail. DATA-01's fix also removes the dependency for existing invoices.

### REL-03 · Medium · Dashboard totals are silently wrong after 1,000 invoices

- **What is wrong:** the dashboard downloads every invoice and adds them up in the browser, but the server returns at most 1,000 rows per request.
- **Business risk:** "Total paid" and "Outstanding" under-report with no sign that anything is missing. A solo freelancer may never reach 1,000; a small agency will.
- **Evidence:** an account with 1,014 invoices received 1,000; a true paid total of 100,500.00 was shown as $100,000.00 ([screenshot](audit/screenshots/before-row-cap-dashboard-1014-invoices.png), `row-cap` in [probe-validation.out.txt](audit/probe-validation.out.txt)). Code: [src/lib/api.js:5-7](src/lib/api.js), [src/pages/Dashboard.jsx:45](src/pages/Dashboard.jsx).
- **Planned fix:** calculate dashboard totals in the database and page the invoice list.

### REL-04 · Medium · When the connection fails, the app misleads the user

- **What is wrong:** four separate behaviours.
  - Offline, the dashboard spins for 8 seconds, then shows the raw text `TypeError: Failed to fetch` above totals of `$0.00`.
  - If the server accepts the request but never answers, the spinner runs forever; there is no timeout.
  - A client who opens a share link with no connection is told "The link may be wrong, or the sender has turned sharing off."
  - The friendly "check your internet connection" message can never appear, because the code compares against the wrong text.
- **Business risk:** users are shown zeros as if they had no income, and clients are told a valid invoice link is broken.
- **Evidence:** [offline](audit/screenshots/before-fail-offline-final-state.png), [hung for 20 s](audit/screenshots/before-fail-server-hangs-20s.png), [public link](audit/screenshots/before-fail-public-link-offline.png); [ui-probe-2.json](audit/ui-probe-2.json). Code: [src/lib/format.js:64](src/lib/format.js), [src/pages/PublicInvoice.jsx:30-31](src/pages/PublicInvoice.jsx).
- **Planned fix:** correct the error matching, hide totals when loading failed, add a request timeout with a retry button, and give the public page a separate "could not load" state.

### REL-05 · Low · Two submits in the same instant create duplicates

- **What is wrong:** the save handlers do not check whether a save is already running. Two submits fired in the same instant created two identical clients.
- **Business risk:** small. A real double-click is already handled; this needs a script or an unusual keyboard repeat.
- **Evidence:** `sameInstantSubmitClient: 2` against `doubleClickClient: 1` in [ui-probe.json](audit/ui-probe.json); [src/pages/Clients.jsx:21-23](src/pages/Clients.jsx).
- **Planned fix:** ignore a submit while one is in progress.

### REL-06 · Low · A crash on any screen would leave a blank white page

- **What is wrong:** there is no error boundary, the React safety net that catches a broken screen and shows a message.
- **Business risk:** any future bug shows users a white page with no way forward.
- **Evidence:** no `ErrorBoundary` or `componentDidCatch` anywhere in `src/`. No crash could be triggered with the data tried, so this is a missing safeguard, not an observed failure.
- **Planned fix:** add one error boundary around the app that reports to error tracking.

---

## Performance

### What is fine

- **Lighthouse performance is 98 to 100** on every page tested, desktop and mobile.
- **Few requests:** 4 to 8 per page, no duplicates, no layout shift worth noting.
- **No unused heavy libraries.** Five runtime dependencies, all in use.

### PERF-01 · Low · The whole app ships as one 531 kB file

- **What is wrong:** every page, including the public invoice a client opens once, downloads the code for the entire app.
- **Business risk:** minor today (151 kB compressed). On a slow phone the largest paint is about 2.4 seconds.
- **Evidence:** build output `dist/assets/index-*.js 531.12 kB │ gzip: 153.00 kB`, with Vite's own size warning.
- **Planned fix:** load each page's code on demand. Expected to help the public invoice page most.

REL-03 (downloading every invoice for the dashboard) is also a performance problem at scale and is tracked there.

---

## Code health

### What is fine

- **Small and readable.** 1,747 lines, one file per screen, shared helpers for data, formatting and UI pieces.
- **Totals are calculated in one shared function**, not copied per screen.
- **Dependencies are current** and have no known vulnerabilities.
- **Missing configuration shows a setup screen** instead of crashing.

### CODE-01 · Low · No type checking and no linter

- **What is wrong:** the app is plain JavaScript with no ESLint configuration.
- **Business risk:** mistakes such as a misspelled field name are found by users, not by tooling.
- **Evidence:** no `tsconfig`, no ESLint config, no lint script in [package.json](package.json).
- **Planned fix:** add ESLint with the React rules and run it in CI. Converting to TypeScript would be a rewrite and is not planned.

### CODE-02 · Low · Small leftovers

- **What is wrong:** the design names the "Inter" font but never loads it, so every visitor gets their system font. Each page repeats the same load-and-show-error code.
- **Business risk:** none; cosmetic and maintenance only.
- **Evidence:** [src/index.css:4](src/index.css) with no font file or link in [index.html](index.html); repeated pattern in `Dashboard.jsx`, `Invoices.jsx`, `Clients.jsx`, `InvoiceDetail.jsx`.
- **Planned fix:** remove the unused font name. Leave the repetition alone; it is small and clear.

---

## Operations

### What is fine

- **Environment setup is clean.** Two variables, an example file with a warning about the secret key, and real env files git-ignored.
- **The README is accurate** about setup and about what the app does not do.

### OPS-01 · High · There are no automated tests

- **What is wrong:** zero tests, and nothing runs automatically when the code changes.
- **Business risk:** the access rules that protect customer data, and the invoice arithmetic, work today only because nobody has touched them. The next change, by a person or an AI tool, can break either without anyone noticing. REL-01 is a bug that one test would have caught.
- **Evidence:** no test files, no test script in [package.json](package.json), no `.github/` folder.
- **Planned fix:** tests for two-account data access and for money arithmetic, run on every push with free GitHub Actions.

### OPS-02 · Medium · Nobody would know if the app broke

- **What is wrong:** no error tracking, no uptime monitoring, no health check.
- **Business risk:** the founder learns about outages and broken screens from customers, or not at all.
- **Evidence:** no monitoring dependency in [package.json](package.json) or `src/`.
- **Planned fix:** Sentry's free plan for errors, a health-check address, and a free uptime monitor.

### OPS-03 · Low · No runbook, and the shipped hosting config targets a host that cannot be used

- **What is wrong:** there are no written steps for deploying, rolling back or restoring. The repository ships a Vercel config, and Vercel's free plan does not allow commercial use.
- **Business risk:** every deployment and every incident is improvised.
- **Evidence:** [vercel.json](vercel.json); Vercel terms, section 4 (<https://vercel.com/legal/terms>).
- **Planned fix:** a short runbook and a Cloudflare Pages configuration.

### Not verified: sign-up email

Supabase's built-in mailer sends 2 emails per hour and only to project team members (<https://supabase.com/docs/guides/auth/rate-limits>). With email confirmation on, which is the hosted default, public sign-up would stop working almost immediately. The generated README mentions this but leaves it unsolved. It was **not reproduced** locally and is not counted as a finding; it will be handled when the hosted project is set up.

---

## Usability

### What is fine

- **The phone layout works.** No page scrolls sideways at 375 px wide, and navigation moves to a bottom tab bar.
- **Form feedback is clear.** Wrong password, short password and missing fields all produce a readable message next to the form.
- **Every input has a label**, and keyboard focus is visible on every control tested.
- **The dialog closes with Escape.**

### UX-01 · Medium · The main buttons are hard to read

- **What is wrong:** white text on the green used for every primary button has a contrast of 3.65 to 1. The accessibility standard (WCAG AA) asks for 4.5 to 1. Two smaller text styles fail too.
- **Business risk:** people with weaker eyesight, or anyone on a phone in sunlight, struggle to read the buttons that matter most. It is also the single reason the accessibility score is not higher.
- **Evidence:** axe reported `color-contrast` on all 21 page and device combinations checked ([ui-probe.json](audit/ui-probe.json)); colour set at [src/components/ui.jsx:6](src/components/ui.jsx).
- **Planned fix:** darken the button green by one step, which keeps the look and passes.

### UX-02 · Low · Keyboard and screen-reader gaps

- **What is wrong:** with the client dialog open, the Tab key walks out of it into the page behind. The login and public invoice pages have no main landmark, there is no skip link, and on a phone the invoice table scrolls sideways but cannot be reached by keyboard.
- **Business risk:** keyboard and screen-reader users can get lost; nobody is blocked outright.
- **Evidence:** `keyboardModal.tabStops` in [ui-probe.json](audit/ui-probe.json) (five stops inside, then outside); axe `scrollable-region-focusable` on three phone pages; Lighthouse `landmark-one-main`.
- **Planned fix:** keep focus inside the dialog and return it on close, add the landmarks, make the table region focusable.

### UX-03 · Low · A few links are small to tap

- **What is wrong:** invoice numbers in the list, "View all", "Back" and "Sign up" are 17 to 20 px tall; the guideline minimum is 24 px.
- **Business risk:** mis-taps on a phone. The whole invoice row is also tappable, which softens it.
- **Evidence:** `layout` in [ui-probe.json](audit/ui-probe.json).
- **Planned fix:** add padding to those links.

---

## How this was tested

| Check | Tool | Output |
|---|---|---|
| Data access between accounts | [audit/probe-access.mjs](audit/probe-access.mjs) | [probe-access.out.txt](audit/probe-access.out.txt) |
| Input rules, limits, sign-up, flooding | [audit/probe-validation.mjs](audit/probe-validation.mjs) | [probe-validation.out.txt](audit/probe-validation.out.txt) |
| Invoice arithmetic | [audit/probe-money.mjs](audit/probe-money.mjs) | [probe-money.out.txt](audit/probe-money.out.txt), [probe-money-realistic.out.txt](audit/probe-money-realistic.out.txt) |
| Screens, phone layout, keyboard, contrast, failures | [audit/probe-ui.mjs](audit/probe-ui.mjs), [audit/probe-ui-2.mjs](audit/probe-ui-2.mjs) | [ui-probe.json](audit/ui-probe.json), [ui-probe-2.json](audit/ui-probe-2.json), [screenshots/](audit/screenshots/) |
| Speed and page quality | [audit/lighthouse-run.mjs](audit/lighthouse-run.mjs) | [lighthouse-before/](audit/lighthouse-before/) |

Limits of this audit:

- Everything ran against local Supabase. Rate limits, email delivery and hosted auth defaults were not tested and are listed as "not verified" above.
- The browser probes and Lighthouse runner need Puppeteer, Lighthouse and axe, which are not yet in `package.json`; they were run from a scratch folder.
- One simulated "server error" test turned out to behave like a network failure because of how it was simulated, so no claim is made about how the app handles a real server error.
- The probes left test accounts in the local database (one heavy account, about 45 throwaway sign-ups). Nothing outside the local machine was touched.
