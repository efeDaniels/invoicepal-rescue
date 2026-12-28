# InvoicePal rescue: a case study

An AI built a small invoicing app in one pass. This repository holds that app exactly as it was
generated, the audit of it, every repair as its own commit, and the re-test.

- **Case study (start here):** <https://invoicepal-case-study.pages.dev>
- **The fixed app, live demo:** <https://invoicepal-demo.pages.dev> (press "Use the demo account")
- **The app as generated:** tag [`before-v1`](../../tree/before-v1). It is not running anywhere.

| | |
|---|---|
| Problems found | 28: 0 critical, 5 high, 9 medium, 14 low |
| After the repair | 19 fixed, 7 partly fixed, 2 not fixed. All 5 high ones fixed |
| Automated tests | 0 before, 62 after |

## How the starting app was made

One pass by an AI model (Claude, `claude-fable-5-2`) from a single prompt, with no review or
fixes afterwards. The prompt is in the [`before-v1`](../../tree/before-v1) commit message.
InvoicePal is not a client's product; it was generated for this case study. Nothing was planted
or weakened to make the repair look better, and the `before` branch has not been changed since.

## What is in here

```
AUDIT.md                 The audit of the app as generated: 28 findings, each with evidence
RETEST.md                Every finding tested again after the repair, with measurements
NOT_FIXED.md             What was left alone or only partly fixed, and why
RUNBOOK.md               How the app is deployed, checked, backed up and rolled back
PRODUCTION_CHECKLIST.md  Reusable checklist for any AI-built app, drawn from this project
docs/                    Audit report template, video script, backup and restore procedure
audit/                   The scripts used to test the app, and their raw output
case-study/              The public case-study page (plain HTML and CSS)
demo/                    Nightly reset for the public demo account. Not part of the app
src/                     The app: one file per screen in pages/, shared code in lib/ and components/
supabase/migrations/     The database, one file per change
tests/                   62 automated tests, run against a local database
scripts/                 Seed data, backup, restore, and the backup drill
.github/workflows/       Tests on every push, a daily health check, a nightly backup
```

The repair is one commit per finding, with the finding's ID at the start of the message
(`REL-01: …`, `DATA-02: …`). `git log --oneline before-v1..main` lists them in order.

## Run the fixed app locally

You need Node 22, Docker, and about 10 minutes for the first start.

```bash
npm install
npx supabase start          # local database; applies everything in supabase/migrations
```

Create `.env.local` from the values the last command printed (or `npx supabase status`):

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<the anon / publishable key it printed>
```

```bash
node scripts/seed.mjs       # two invented accounts with clients and invoices
npm run dev                 # http://localhost:5173
npm test                    # the 62 tests
```

The two seed accounts and their password are at the top of `scripts/seed.mjs`. They exist only
in your local database. Emails the app sends locally (password reset) arrive in the local mail
catcher at <http://127.0.0.1:54324>.

## Run the app as generated locally

The frozen app has no migrations: its database was one file meant to be pasted into the Supabase
website (finding DATA-04). To run it next to the fixed one, use a second folder and give its
local database its own name. These steps were run on 28 December 2026.

```bash
npx supabase stop                                   # both versions use the same local ports
git worktree add ../invoicepal-before 3d1548d
cd ../invoicepal-before
```

Commit `3d1548d` is `before-v1` plus the files needed to run it locally; no app file differs
(`git diff before-v1 3d1548d -- src` prints nothing).

In `supabase/config.jsonc` change `"project_id": "invoicepal-rescue"` to `"invoicepal-before"`,
so it does not reuse the fixed app's database. Then:

```bash
npm install
npx supabase start
docker exec -i supabase_db_invoicepal-before psql -U postgres -d postgres < supabase/schema.sql
```

Create `.env.local` as above, then:

```bash
node scripts/seed.mjs
npm run dev
```

To go back: `npx supabase stop --no-backup` in that folder, `git worktree remove ../invoicepal-before`
from this one, and `npx supabase start` here.

## What it runs on, and the free limits

Everything is on free plans. No payment method was added anywhere. Limits were read from each
service's own page on 28 December 2026.

| Service | Used for | Free limit that matters | Source |
|---|---|---|---|
| Supabase (Free) | Database, sign-in, API | 500 MB database, 50,000 monthly users, 2 active projects. **A project is paused after 1 week without activity.** No backups | [pricing](https://supabase.com/pricing) |
| Cloudflare Pages (Free) | The demo app and the case-study page | 500 builds a month, 100 projects, 20,000 files per site | [limits](https://developers.cloudflare.com/pages/platform/limits/) |
| GitHub Actions | Tests on every push, daily health check | Free on standard runners for public repositories | [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |

- The daily health check ([keepalive.yml](.github/workflows/keepalive.yml)) is what stops the
  Supabase project being paused.
- The demo sites are uploaded directly, so they use none of the 500 builds.
- **Not used by the demo:** Sentry (error tracking) and UptimeRobot (uptime checks). The app has
  the code for error tracking, switched off. Their free plans were checked at the start of the
  project but not on this date; read their pricing pages before relying on them.
- Vercel's free plan was ruled out because it does not allow commercial use.

## The public demo is not set up like a real product

It has one shared login, sign-ups are closed, the account resets itself every night, no email
provider is connected, and the nightly backup is switched off because the data is invented.
[RUNBOOK.md](RUNBOOK.md) describes what a real deployment needs instead.

## How the data is protected

- Every table has Row Level Security turned on: signed-in users can only read and change rows
  they own. Visitors who are not signed in have no table access at all.
- A public invoice link contains a long random token. The only thing a visitor can do is call
  one database function (`get_public_invoice`) that returns that single invoice if the token
  matches. Turning the link off deletes the token, so the old link stops working immediately.
- The app only ever holds the public key. Never put the `service_role` / secret key in a
  `VITE_` variable: everything in those is visible to every visitor.
