# Backup and restore

The Supabase free plan keeps no backups. This project makes its own.

## What is backed up

`scripts/backup.sh` writes three files: `roles.sql`, `schema.sql` and `data.sql`. The data file holds customer accounts (including password hashes) and every client, invoice and line item. Treat it like the database itself.

## Automatic nightly backup

`.github/workflows/backup.yml` runs every night at 03:17 UTC. It dumps the production database, encrypts the dump with AES-256, and stores it as a workflow artifact for 30 days.

Set two repository secrets once (GitHub → Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `SUPABASE_DB_URL` | The database connection string from Supabase → Connect → Session pooler |
| `BACKUP_PASSPHRASE` | A random passphrase of 20 characters or more. Keep a copy in your password manager: without it the backups cannot be opened. |

Check it works: GitHub → Actions → Database backup → Run workflow. A green run with an artifact means a backup exists.

## Restore

1. Download the newest artifact from the Actions run and decrypt it:

   ```bash
   gpg --decrypt invoicepal-backup-YYYY-MM-DD.tar.gz.gpg | tar -xz
   ```

2. Create the tables in the target (a new Supabase project, or the same one after a reset):

   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote
   ```

3. Load the data. The script refuses to run if the target already holds data.

   ```bash
   TARGET_DB_URL='postgresql://...' scripts/restore.sh backup
   ```

4. Log in as a known user and open an invoice.

If the project is new, update `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` on the host and redeploy.

## Restore drill

`scripts/backup-drill.sh` proves the procedure on a local database: it fingerprints every customer table, backs up, wipes the database, rebuilds it from the migrations, restores, and compares fingerprints.

It was run on 28 December 2026 and passed: 21 accounts, 22 clients, 42 invoices and 47 line items came back identical, and a restored account could log in with its old password. Output: [backup-drill-2026-12-28.txt](backup-drill-2026-12-28.txt).

It was run again later the same day, after more database rules had been added, and **failed**: a restore re-inserts every row, and an older row no longer passed a rule that only applies to new rows. `scripts/restore.sh` now sets those rules aside while loading and puts them back unchanged. The repeat run passed with 193 accounts, 106 clients, 9,348 invoices and 14,950 line items identical. Output: [backup-drill-2026-12-28-retest.txt](backup-drill-2026-12-28-retest.txt).

Run the drill again after every change to the database structure, and once a quarter against a real nightly backup.

## Not covered

- Changes made after the last nightly run are lost in a restore (up to 24 hours).
- The drill ran against local Supabase. The nightly workflow has not run yet, because the hosted project and repository secrets do not exist yet.
