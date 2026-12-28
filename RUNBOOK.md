# InvoicePal runbook

What to do, step by step, to deploy, check, roll back and recover the app. Written for whoever
is on call, including someone who did not build it.

**Status of this document:** the local procedures (migrations, backup, restore, data export,
tests) have been run and their results are recorded. The hosted steps (sections marked
"not yet run") are written from the services' official documentation and will be confirmed,
and corrected if needed, when the hosted project exists.

## 1. What runs where

| Part | Service | Free-plan limit that matters |
|---|---|---|
| Web app (static files) | Cloudflare Pages | 500 builds a month |
| Database, sign-in, API | Supabase (Free) | 500 MB database; project pauses after 7 days without activity; no automatic backups |
| Error tracking | Sentry (Developer) | 5,000 errors a month, 1 user |
| Uptime checks | UptimeRobot (Free) | checks every 5 minutes |
| Tests, nightly backup, daily health check | GitHub Actions | free for public repositories |

Addresses of the public demo (28 December 2026):

- App: <https://invoicepal-demo.pages.dev>
- Case study: <https://invoicepal-case-study.pages.dev>
- Database: Supabase project `rbftchgdleigaucmmlud`

The demo uses no error tracking, uptime monitor or nightly backup; see "The public demo" in section 3.

## 2. Secrets and settings

Nothing secret is stored in the repository. `.env.local` is ignored by git.

| Name | Where it is set | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Cloudflare Pages build variables; GitHub Actions **variables** `SUPABASE_URL`, `SUPABASE_ANON_KEY` | No. Both are public by design and visible in the app's JavaScript. Row-level security is what protects the data. |
| `VITE_SENTRY_DSN` | Cloudflare Pages build variable | No (public by design). Leave empty to switch error tracking off. |
| `SUPABASE_DB_URL` | GitHub Actions **secret** | **Yes.** Full database access. Used only by the nightly backup. |
| `BACKUP_PASSPHRASE` | GitHub Actions **secret**, and a copy in your password manager | **Yes.** Without it a backup cannot be opened. |
| Supabase `service_role` key | Nowhere. The app and its scripts never need it. | **Yes.** Never put it in the web app. |

## 3. Deploy

### Database (first run against the hosted project on 28 December 2026)

Every database change is a file in `supabase/migrations/`. To apply new ones:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push --remote
```

`db push` lists the migrations it will apply and asks before running them. Take a backup first
(section 6) if a migration changes or removes existing columns.

### Web app (first deployed 28 December 2026)

The demo is uploaded straight from a computer to Cloudflare Pages with Wrangler. Nothing deploys
automatically on a push. (Connecting the GitHub repository in the Cloudflare dashboard is the
alternative: build command `npm run build`, output folder `dist`, and the `VITE_…` variables.)

1. Put the hosted project's address and publishable key in `.env.hosted` (same two names as
   `.env.example`; the file is git-ignored).
2. Build and check that the build points at the hosted project:

   ```bash
   npx vite build --mode hosted
   grep -c 54321 dist/assets/*.js   # must print 0: no local database address
   ```

3. Upload, **from a folder outside this project**:

   ```bash
   cd /tmp && npx wrangler pages deploy /full/path/to/invoicepal-rescue/dist --project-name invoicepal-demo --branch main
   ```

   Run from inside the project, Wrangler 4 offered to "set up" the project for Cloudflare Workers:
   it rewrote `package.json`, `vite.config.js` and `.gitignore`, added `wrangler.jsonc`, and
   rebuilt the app with the local settings. That happened on the first deploy and put a build
   pointing at `127.0.0.1` online for a few minutes. If it happens again: `git checkout` the
   changed files, delete `wrangler.jsonc`, run `npm ci`, and rebuild.

4. The case-study page is the `case-study/` folder without `serve.mjs`, uploaded the same way to
   the project `invoicepal-case-study`.

Both projects were created with `wrangler pages project create <name> --production-branch main --force`
(`--force` keeps them on Cloudflare Pages, where `public/_redirects` and `public/_headers` work
as written).

- `public/_redirects` sends every address to the app, and `public/_headers` sets the security
  headers and keeps shared invoices out of search engines. Both are copied into `dist` by the build.

After a deploy, check:

1. `/login` loads and you can sign in.
2. An address typed directly, such as `/invoices`, loads (proves `_redirects` works).
3. `curl -I https://<site>/` shows `content-security-policy` and `x-frame-options`.
4. `curl -I https://<site>/i/anything` shows `x-robots-tag: noindex, nofollow`.
5. The browser console shows no "Content Security Policy" errors while you use each screen.

### Supabase project settings (set by the owner for the demo; site URL and SMTP not set)

These live in the Supabase dashboard, not in the repository. `supabase/config.jsonc` holds the
same values for local development.

| Setting | Value | Why |
|---|---|---|
| Authentication → URL Configuration → Site URL | the live address | links in emails |
| … → Redirect URLs | `https://<site>/reset-password` | password reset (SEC-01) |
| Authentication → Sign In / Providers → Email → Confirm email | **On** | proves each address belongs to the person. Tested locally: it does **not** stop sign-up revealing who has an account (SEC-05) |
| … → Minimum password length | 8 | SEC-02 |
| … → Password requirements | letters and digits | SEC-02 |
| Authentication → Emails → SMTP | your own provider | the built-in sender allows 2 emails an hour, to team members only |
| Authentication → Rate Limits | leave the defaults on | could not be tested locally; check after deploy |

### The public demo (portfolio only)

The live copy is a demo with one shared login, printed on the case-study page. It is not set up
the way a real product would be:

- **New sign-ups are switched off** in the Supabase dashboard, so the demo login is the only way in.
- **The login page has a "Use the demo account" button.** It appears only when the build has
  `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` set (they are in `.env.hosted`). A normal build has
  neither and shows no button. Both values are public in the app's JavaScript, so they must only
  ever name the throwaway demo account.
- **The demo account resets itself every night.** [demo/demo-reset.sql](demo/demo-reset.sql) is run
  once in the Supabase SQL Editor. It is not a migration and not part of the app. It restores the
  demo password and the invented clients and invoices at 04:00 UTC, because any visitor can change
  them. Tested locally on 28 December 2026: after deleting everything and changing the password
  as a signed-in visitor, one run put all of it back.
- **The nightly backup job is switched off.** The demo holds only invented data.

## 4. Before every release

```bash
npm run lint
npm test
npm run build
```

`npm test` needs local Supabase running (`npx supabase start`). The same three steps run in
GitHub Actions on every push.

## 5. Monitoring

- **Errors:** Sentry emails you when a visitor's browser hits an error. Share-link tokens are
  removed from reports before they are sent.
- **Health check:** `https://<project>.supabase.co/rest/v1/rpc/health?apikey=<anon key>` answers
  `{"status":"ok",…}` when the API and database both work. Point an UptimeRobot "keyword" monitor
  at it, keyword `"ok"`. Add a second, plain monitor for the site address.
- **Daily check:** the `Health check and keep-alive` workflow calls the same address once a day.
  If it fails, GitHub emails the repository owner. It also stops Supabase pausing the project.

## 6. Backups and restore

Full procedure and the record of the test restore: [docs/backup-and-restore.md](docs/backup-and-restore.md).
In short: a nightly GitHub Actions job saves an encrypted copy for 30 days; `scripts/restore.sh`
puts one back. The restore drill was last run on 2026-12-28 against the local database and every
row count and checksum matched ([record](docs/backup-drill-2026-12-28-retest.txt)).

**Run the drill (`scripts/backup-drill.sh`) after every database migration**, and at least twice a
year. This is not a formality: a migration added during the repair broke restoring, and only the
next drill showed it.

## 7. Roll back

- **Web app:** Cloudflare Pages → the project → Deployments → pick the last good one → "Rollback
  to this deployment". Takes effect at once. Then revert the commit in git so the next push does
  not bring the problem back.
- **Database:** migrations only go forward. Write a new migration that undoes the change. If data
  was damaged, restore the last backup (section 6); anything entered since that backup is lost,
  so say so to the users affected.

## 8. When something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| Everyone sees "We could not load this" | Supabase project paused or down | Supabase dashboard → Restore project. Check <https://status.supabase.com>. Check why the daily job did not keep it awake. |
| Daily health check failed | Same, or the anon key was rotated | Open the failed run to read the response. Update the `SUPABASE_ANON_KEY` variable if the key changed. |
| Blank or broken page after a deploy | Bad release | Roll back (section 7). |
| A user did not get the reset email | Email limit reached or SMTP problem | Supabase → Logs → Auth. The built-in sender allows 2 an hour. |
| "This invoice is paid and can no longer be changed" | Working as intended (DATA-03) | The user marks it unpaid, edits, and marks it paid again. |
| Database near 500 MB | Free limit | Supabase → Database → usage. Upgrade the plan or archive old data; the app has no per-account quota (see NOT_FIXED.md). |

## 9. Requests about personal data

There are no self-service screens for these (see NOT_FIXED.md), so they are done by hand.

**"Send me my data."** Run, with the database address from the Supabase dashboard:

```bash
psql "$SUPABASE_DB_URL" -At -v email=person@example.com -f scripts/sql/export-account.sql > export.json
```

Run once on 2026-12-28 against a local demo account: the file held the account, its business
details, 2 clients and 2 invoices with their items, and no internal ids of other accounts.

**"Delete my account."** Supabase dashboard → Authentication → Users → find the address →
Delete user. The database removes the account's settings, clients, invoices and items with it.
Checked locally on 2026-12-28: an account with 3 invoices, one of them paid, was left with 0 rows.
Backups keep the data for up to 30 days more; tell the person so.

**Recovering something deleted by mistake.** Deleting in the app is permanent. The only way back
is the nightly backup: restore it to a separate, local database (section 6) and copy the rows out.
