# What was not fixed, and why

The repair changed only what an audit finding required. This is the list of what was left,
partly done, or could not be confirmed yet. Finding numbers refer to [AUDIT.md](AUDIT.md).

## Partly fixed

| Finding | What was done | What remains | Why |
|---|---|---|---|
| SEC-03 size limits | Every text field and the number of items per invoice now have a limit in the database | One account can still create an unlimited number of clients and invoices | A fair quota is a product decision (it is usually tied to a pricing plan), not a repair |
| SEC-04 share links | Search engines are told not to index them; sharing a draft asks for confirmation | Links never expire; they stop working only when the owner disables them | Expiry changes how the product works for the owner's clients; needs the owner's decision |
| DATA-03 paid invoices | A paid invoice cannot be edited or deleted | It still shows the client's and the business's **current** name and address, so changing those changes how an old invoice reads | Freezing them means copying those details onto each invoice, a change to the data model and every screen that shows an invoice |
| DATA-06 deleting and leaving | A tested data-export query and a written account-deletion procedure | No undo for a deleted invoice or client; no self-service export or account deletion | These are new features, not repairs |

## Not fixed

| Item | Why |
|---|---|
| PERF-01: one large JavaScript file | A fix was tried (load each screen's code on demand) and withdrawn. It cut the main file from 531 kB to 500 kB but made every page paint later, by up to 1.2 s on the simulated phone login page, because the browser made a second round of requests. With it removed the paint times match the original. Measured in [RETEST.md](RETEST.md). Most of the file is React, the router and the Supabase client, which every screen needs |
| SEC-05: sign-up reveals whether an address has an account | The planned fix, switching email confirmation on, was tested and does not change the answer. A real fix needs sign-up to go through a server function that answers the same either way |
| CODE-01: no TypeScript | Converting is a rewrite of every file. A linter was added instead |
| CODE-02: each page repeats the same load-and-show-error code | Small, clear, and working. Merging it would touch every page for no user benefit |
| Totals across currencies | The dashboard adds up invoices in the account's currency only and says how many others it left out. Converting currencies needs exchange rates and a decision on which date's rate to use |
| Automated browser tests | The 62 automated tests cover the database rules and the calculations. Screen behaviour (error screens, keyboard use, reset-password flow) was checked by scripted browser runs during the repair, but those are not part of the test suite |
| Existing rows and the new rules | The new database rules apply to every new or changed row. Rows that already existed are not re-checked (the constraints are `NOT VALID`). A production database with real data would need a clean-up pass before validating them |

## Done in the code, not yet confirmed in production

Nothing is hosted yet, so these cannot be called fixed until they are checked on the live site.

| Finding | Waiting for |
|---|---|
| SEC-02 password rules | The same two settings applied in the hosted project (they are enforced locally and tested) |
| SEC-06 security headers, SEC-04 `X-Robots-Tag` | A deploy to Cloudflare Pages, then the `curl -I` checks in the runbook |
| OPS-02 error tracking and uptime checks | A Sentry project and an UptimeRobot monitor; the daily health-check job needs the hosted address |
| DATA-02 nightly backup job | The restore was tested locally with a real backup. The scheduled job itself has never run |
| OPS-01 CI | The workflow file exists; it has not run on GitHub because the repository is not pushed yet |

## Not verified in the audit, still not verified

- **Rate limiting** of sign-in and sign-up. Locally, 60 wrong passwords and 40 sign-ups in a row
  were all accepted, but the local stack does not apply the hosted service's limits.
- **Sign-up confirmation email.** Depends on the hosted project's email settings.
