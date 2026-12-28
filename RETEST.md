# InvoicePal: re-test after the repair

**Date:** 28 December 2026 · **Compared:** `before-v1` (as generated) against `main` after Stage 3

**Live checks, same day:** the app was then put online as a public demo. What was and was not
confirmed there is in [NOT_FIXED.md](NOT_FIXED.md#checked-on-the-live-demo-28-december-2026);
the "to confirm live" columns below are as written before that.

**Updated the same day:** the PERF-01 change was withdrawn after this re-test measured it as
slower. The Speed and Bundle sections below were measured again on the app without it.

Every finding in [AUDIT.md](AUDIT.md) was tested again, using the original audit scripts where
they still apply. Everything ran against the production build and local Supabase. Nothing is
hosted yet, so anything that needs the live site is marked "to confirm live".

## Result

| | Fixed | Partly fixed | Not fixed | Total |
|---|---|---|---|---|
| High | 5 | 0 | 0 | 5 |
| Medium | 6 | 3 | 0 | 9 |
| Low | 8 | 4 | 2 | 14 |
| **Total** | **19** | **7** | **2** | **28** |

## What the re-test caught

Three things turned out differently from what Stage 3 reported. All three are recorded here as found.

1. **The backup could not be restored (DATA-02).** The restore drill had passed earlier in
   Stage 3, but database rules added later (SEC-03, DATA-05) made it fail: a restore re-inserts
   every row, and one older row no longer passed the new rules, which stopped the whole restore.
   The restore script was corrected and the drill passes again, with the restored data identical
   to the original. Evidence: [failed run](audit/retest/backup-drill-1-failed.out.txt),
   [run after the correction](audit/retest/backup-drill-2-after-fix.out.txt). The backup doc
   already said to repeat the drill after every database change; that was not done during Stage 3.
2. **The speed fix made pages slower (PERF-01), so it was withdrawn.** Splitting the code per
   screen cut about 2 kB of download and added a second round of requests, so the largest paint
   got later on every page. The change was reverted and the app measured again: the paint times
   are back to the original. See [Speed](#speed). Counted as not fixed.
3. **The planned fix for SEC-05 does not work.** The audit said switching email confirmation on
   would stop sign-up revealing whether an address has an account. Tested with it on and off:
   the answer differs both ways. Counted as not fixed.

## Every finding

"To confirm live" means the code is in place and was checked locally, but the real thing has
not run yet because no hosted project, site or repository exists.

### Security

| Finding | Severity | Status | Evidence from the re-test | To confirm live |
|---|---|---|---|---|
| SEC-01 No password reset | High | **Fixed** | Browser walk-through: link on the login page, email arrives, link opens the reset page, new password signs in, a used link shows "This link has expired", no page errors. 3 automated tests. [Screens](audit/retest/screenshots/after-reset-password-form.png) | Email delivery through a real mail provider |
| SEC-02 Weak passwords accepted | Medium | **Fixed** | `pw-6-chars` and `pw-common` were ACCEPTED, now REJECTED by the server ([output](audit/retest/probe-validation.out.txt)). 5 tests | The same two settings in the hosted project |
| SEC-03 No size limits | Medium | **Partly fixed** | `notes-8mb`, `notes-1mb`, `number-10k`, `items-5000` now REJECTED. Still open: `signup-flood` created 40 accounts in a row, and an account can hold any number of invoices and clients | Hosted rate limits |
| SEC-04 Share-link rough edges | Low | **Partly fixed** | `robots.txt` is served and disallows `/i/`. With the headers file applied by a local server, a share link answers `X-Robots-Tag: noindex, nofollow` and the login page does not ([output](audit/retest/headers-local.out.txt)). Sharing a draft asks first; Cancel creates no link ([output](audit/retest/share-draft-ui.out.txt)). Still open: links never expire, and the API itself still allows a draft to be shared (`share-draft`) | Header on the real host |
| SEC-05 Sign-up reveals existing accounts | Low | **Not fixed** | Existing address: "User already registered". New address: accepted. Same difference with email confirmation on ([output](audit/retest/signup-enumeration.out.txt)) | Whether hosted Supabase behaves differently |
| SEC-06 No security headers | Low | **Fixed** | With the headers file applied by a local server: all five headers present, 8 screens and the dialog work with no policy violations, an injected inline script did not run, and another page could not frame the app ([output](audit/retest/headers-local.out.txt)) | Headers on the real host |
| SEC-07 Unused database permissions | Low | **Fixed** | All four tables: `DELETE, INSERT, SELECT, UPDATE` only ([output](audit/retest/grants.out.txt)) | |

Rate limiting is still not verified: 60 wrong passwords and 40 sign-ups were again accepted locally.

### Data

| Finding | Severity | Status | Evidence from the re-test | To confirm live |
|---|---|---|---|---|
| DATA-01 Currency re-labels old invoices | High | **Fixed** | Same steps as the audit: shared invoice shows $7,400.00, account switched to JPY, same link still shows $7,400.00 (was ¥7,400). [Before](audit/screenshots/before-currency-2-same-link-after-settings-change.png), [after](audit/retest/screenshots/after-currency-2-same-link-after-settings-change.png). 5 tests | |
| DATA-02 No backups | High | **Fixed**, after a failure found here | Drill: back up, wipe, rebuild, restore, compare. 193 accounts, 39 settings rows, 106 clients, 9,348 invoices, 14,950 items identical ([output](audit/retest/backup-drill-2-after-fix.out.txt)). See "What the re-test caught" | The nightly job has never run |
| DATA-03 Paid invoices can be changed | Medium | **Partly fixed** | Actions on a paid invoice were `Mark as unpaid, Edit, Print / PDF, Delete invoice`; now `Mark as unpaid, Print / PDF, Create link`. The API refuses too: "This invoice is paid and can no longer be changed" ([output](audit/retest/heavy-account.out.txt)). 5 tests. Still open: old invoices show the client's current name and address | |
| DATA-04 No migrations | Medium | **Fixed** | The drill wipes the database and rebuilds it from the 8 migration files, and all 62 tests pass on the result | `db push` to a hosted project |
| DATA-05 Database accepts states the form blocks | Low | **Fixed** | All seven rows that were ACCEPTED are now REJECTED: `due-before-issue`, `paid-no-date`, `draft-with-paid-date`, `item-blank`, `items-none`, `client-bad-email`, `currency-fake`. 4 tests | |
| DATA-06 Permanent delete, no export | Low | **Partly fixed** | A data-export query and an account-deletion procedure exist and were each run once locally. Still open: no undo, no self-service screens | |

### Reliability

| Finding | Severity | Status | Evidence from the re-test | To confirm live |
|---|---|---|---|---|
| REL-01 One cent short | High | **Fixed** | Original script: 0 wrong of 200,000 lines (was 660) and 0 of 100,000 invoices (was 2,100) ([output](audit/retest/probe-money.out.txt)). New wider search: 0 wrong of 25,000,000; the 12 failing examples recorded in the audit are all correct ([output](audit/retest/money-exhaustive.out.txt)). On screen, 0.25 × 19.90 shows $4.98. 8 tests | |
| REL-02 Wrong currency when settings fail to load | Medium | **Fixed** | Settings request blocked: was dollar amounts for a euro account with no error after 45 s; now "We could not load this" after 8 s and no amounts ([after](audit/retest/screenshots/after-fail-profile-final-state.png)) | |
| REL-03 Totals wrong past 1,000 invoices | Medium | **Fixed** | Account with 1,005 paid invoices of 100.00: old method received 1,000 rows and totals 100,000.00; the dashboard now shows $100,500.00 and "1005 invoices paid", downloading 3 kB instead of 471 kB ([output](audit/retest/heavy-account.out.txt), [screenshot](audit/retest/screenshots/after-dashboard-1006-invoices.png)). 6 tests | |
| REL-04 Misleading failure handling | Medium | **Fixed** | Offline: "We could not load this" with a retry button, no `$0.00` and no raw error text. Server never answers: message after 15 s (was a spinner forever). Share link offline: "Could not reach the server" (was "The link may be wrong"). Failed save: plain-words message, form kept. 4 tests. Note: offline still takes 7 to 8 s to say so, because the data library retries first | |
| REL-05 Same-instant double submit | Low | **Fixed** | Same check: 1 client created (was 2) | |
| REL-06 Blank page on a crash | Low | **Fixed** | Forced crash: "Something went wrong" with Reload and a dashboard link ([screenshot](audit/retest/screenshots/after-crash-error-boundary.png)); blank page on the before code | |

### Performance, code health, operations

| Finding | Severity | Status | Evidence from the re-test | To confirm live |
|---|---|---|---|---|
| PERF-01 One 531 kB file | Low | **Not fixed** | The attempted fix made pages paint later and was withdrawn. The app ships one 542.6 kB file. See [Speed](#speed) | |
| CODE-01 No types, no linter | Low | **Partly fixed** | `npm run lint` passes with no warnings and is a CI step. Still no type checking | |
| CODE-02 Leftovers | Low | **Partly fixed** | The unused font name is gone. The repeated loading code was left on purpose | |
| OPS-01 No automated tests | High | **Fixed** | 0 → 62 tests in 11 files, all passing; 16 of them attack one account from another. Earlier check: with protection switched off on one table, 4 tests fail | CI has not run on GitHub yet |
| OPS-02 No monitoring | Medium | **Partly fixed** | Health check answers `ok` to a visitor (2 tests). With a dummy address and the outgoing request intercepted, a crash produced one error report, with the share-link token replaced by `[share-token]`; with no address set, nothing is sent. Still open: nothing is actually being monitored until the Sentry and uptime accounts exist | Sentry, uptime monitor, daily job |
| OPS-03 No runbook | Low | **Fixed** | [RUNBOOK.md](RUNBOOK.md) exists; its local procedures were run. The Vercel config is removed | Its hosted steps |

### Usability

| Finding | Severity | Status | Evidence from the re-test |
|---|---|---|---|
| UX-01 Low-contrast buttons | Medium | **Fixed** | axe: contrast failed on 21 of 21 checks, now 0 of 21. Lighthouse accessibility 90–95 → 100 on all 8 runs |
| UX-02 Keyboard and screen-reader gaps | Low | **Fixed** | 12 Tab presses stay inside the dialog (was: out after 5). Skip link present. Main landmark on every page. Scrollable-region failures 3 → 0. Focus returns to the opening button when the dialog was opened by keyboard |
| UX-03 Small tap targets | Low | **Fixed** | No link or button under 24 px on 9 screens, desktop and phone (was 17–20 px on invoice numbers, "View all", "Back" and "Sign up") |

## What was fine before and still is

- **Data isolation.** The original 38-check attack script: 36 blocked. The other two are
  `share-draft` (SEC-04, above) and the "byte-for-byte unchanged" check, which now differs only
  in the new `updated_at` time, set when the owner herself toggles her share link during the
  script ([field-by-field comparison](audit/retest/access-with-snapshot.out.txt)).
- **No script injection** on the same six screens.
- **A normal double-click** still creates one client. **A failed save** still keeps what was typed.
- **Signed-out visitors** are still redirected to the login page.
- **Phone layout:** no page scrolls sideways.
- **Dependencies:** `npm audit` reports 0 vulnerabilities, before and after.

## Speed

Lighthouse, same script and settings as the audit: production build served locally, 3 runs per
page, median, cold cache. Local serving has no real network delay, so compare the columns with
each other, not with a live site.

| Page | Device | Performance | Accessibility | Best practices | SEO | Largest paint | Transfer | Requests |
|---|---|---|---|---|---|---|---|---|
| Login | Desktop | 100 → 100 | 91 → 100 | 100 → 100 | 91 → 100 | 0.20 s → 0.20 s | 156 → 160 kB | 4 → 4 |
| Login | Mobile | 100 → 100 | 90 → 100 | 100 → 100 | 91 → 100 | 0.75 s → 0.75 s | 156 → 160 kB | 4 → 4 |
| Dashboard | Desktop | 100 → 100 | 95 → 100 | 100 → 100 | 91 → 100 | 0.57 s → 0.57 s | 160 → 165 kB | 8 → 10 |
| Dashboard | Mobile | 98 → 98 | 95 → 100 | 100 → 100 | 91 → 100 | 2.41 s → 2.41 s | 160 → 165 kB | 8 → 10 |
| Invoice list | Desktop | 100 → 100 | 95 → 100 | 100 → 100 | 91 → 100 | 0.57 s → 0.56 s | 160 → 164 kB | 8 → 8 |
| Invoice list | Mobile | 98 → 98 | 95 → 100 | 100 → 100 | 91 → 100 | 2.41 s → 2.40 s | 160 → 164 kB | 8 → 8 |
| Public invoice | Desktop | 100 → 100 | 90 → 100 | 100 → 100 | 54 → 63 | 0.52 s → 0.52 s | 157 → 161 kB | 6 → 6 |
| Public invoice | Mobile | 99 → 99 | 90 → 100 | 100 → 100 | 54 → 63 | 2.26 s → 2.25 s | 157 → 161 kB | 6 → 6 |

Speed is unchanged: the repair made the app neither faster nor slower. Each page downloads 4 to
5 kB more, which is the cost of all the fixes together.

The public invoice's low SEO score is intended: the page tells search engines not to index it.

**The withdrawn speed fix.** The first re-test measured the app with PERF-01 (each screen's code
loaded on demand) still in place ([reports](audit/retest/lighthouse-with-code-splitting/)):

| Largest paint | Before | With PERF-01 | After (PERF-01 withdrawn) |
|---|---|---|---|
| Login, mobile | 0.75 s | 1.96 s | 0.75 s |
| Dashboard, mobile | 2.41 s | 2.59 s | 2.41 s |
| Invoice list, mobile | 2.41 s | 2.57 s | 2.40 s |
| Public invoice, mobile | 2.26 s | 2.43 s | 2.25 s |
| Transfer (login) | 156 kB | 154 kB | 160 kB |

The change saved about 2 kB and cost up to 1.2 s, so it was reverted in its own commit. Before
reverting, a trial build without it gave the same result as the final run
([numbers](audit/retest/lighthouse-without-code-splitting.summary.json)).

### Bundle

Build tool's own figures for both versions.

| | Before | After |
|---|---|---|
| JavaScript files | 1 | 1 |
| JavaScript | 531.1 kB (153.0 kB gzipped) | 542.6 kB (156.2 kB gzipped) |
| CSS | 28.9 kB (6.2 kB gzipped) | 31.4 kB (6.6 kB gzipped) |

The app is 11.5 kB larger (3.2 kB gzipped) than it started, from the code the fixes added. Once
error tracking is switched on in production, the Sentry library adds one more file of 463 kB
(153 kB gzipped), loaded after the page is shown. That cost is not in the Lighthouse numbers
above, which were measured with it off.

Correction to the audit: its baseline table gave the gzipped JavaScript as 151.0 kB and the CSS
as 29.2 kB. Rebuilding the `before-v1` tag gives 153.0 kB and 28.9 kB, the figures used here.

### Other measurements

| | Before | After |
|---|---|---|
| Automated tests | 0 | 62 |
| Accessibility rule failures (axe, 21 page and device checks) | 2 rules: contrast on 21, scrollable region on 3 | 0 |
| Two-account checks passed | 37 of 37 | 37 of 37, one of them by field-by-field comparison (see above) |
| Vulnerable dependencies | 0 | 0 |
| Database migrations in the repository | 0 | 8 |

## How the re-test was run

| Check | Script | Output |
|---|---|---|
| Data access between accounts | `audit/probe-access.mjs`, unchanged | [probe-access.out.txt](audit/retest/probe-access.out.txt) |
| Input rules and limits | `audit/probe-validation.mjs`, unchanged | [probe-validation.out.txt](audit/retest/probe-validation.out.txt) |
| Invoice arithmetic | `audit/probe-money.mjs`, unchanged; new `money-exhaustive.mjs` | [probe-money.out.txt](audit/retest/probe-money.out.txt), [money-exhaustive.out.txt](audit/retest/money-exhaustive.out.txt) |
| Screens, keyboard, contrast, failures | `audit/probe-ui.mjs`, `audit/probe-ui-2.mjs` | [ui-probe.json](audit/retest/ui-probe.json), [ui-probe-2.json](audit/retest/ui-probe-2.json), [screenshots](audit/retest/screenshots/) |
| Speed | `audit/lighthouse-run.mjs`, unchanged | [lighthouse-after/](audit/lighthouse-after/) |
| Everything else | scripts in [audit/retest/](audit/retest/) | outputs beside them |

Limits and adjustments, so the comparison can be judged fairly:

- **The browser script needed two edits to run on the fixed app.** Its script-injection test used
  the attack text as an email address and as an invoice number; the database now rejects both
  (bad format, and over 50 characters). The re-test used a valid email and the first 50
  characters. Screenshot names were changed from `before-` to `after-`.
- **The 1,005-invoice account was built differently.** The original script created paid invoices
  and then added lines to them, which the fixed app refuses. `heavy-account.mjs` does it in the
  order the app allows.
- **The audit's 179-million-combination money search was not repeated.** It was a one-off that
  was not kept. A new 25-million search replaces it and is in the repository.
- **Three snapshots in `ui-probe.json` are taken 2.5 s after a failure** and show a spinner both
  before and after. The timed versions in `ui-probe-2.json` are the ones to read.
- **Focus after closing the dialog** reads "body" in `ui-probe.json`, because that script opens
  the dialog without focusing the button. Opened with the keyboard, focus returns to the button.
- **The security headers were tested with a small local server** that reads the same headers file,
  with the local database address added to the allowed connections. The real host may differ.
- **Local only.** No hosted database, site, email, monitoring or CI run exists yet.
