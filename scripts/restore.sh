#!/usr/bin/env bash
# Restore the DATA from a backup into a database whose tables already exist
# (a new Supabase project after `npx supabase db push`, or a local `supabase db reset`).
# The target must be empty: this does not overwrite existing rows.
#
#   TARGET_DB_URL='postgresql://...' scripts/restore.sh backups/<folder>
#
# Uses psql if installed, otherwise runs it from the official Postgres Docker image.
set -euo pipefail

: "${TARGET_DB_URL:?Set TARGET_DB_URL to the connection string of the database to restore INTO}"
DIR="${1:?Give the backup folder, e.g. backups/2026-12-28T030000Z}"
[ -f "$DIR/data.sql" ] || { echo "No data.sql in $DIR" >&2; exit 1; }

run_psql() {
  if command -v psql >/dev/null 2>&1; then
    psql "$TARGET_DB_URL" "$@"
  else
    docker run --rm -i --network host -v "$(cd "$DIR" && pwd)":/backup:ro postgres:17-alpine psql "$TARGET_DB_URL" "$@"
  fi
}
DATA_FILE="$DIR/data.sql"
command -v psql >/dev/null 2>&1 || DATA_FILE="/backup/data.sql"

existing=$(run_psql -Atc "select (select count(*) from auth.users) + (select count(*) from public.invoices)")
if [ "$existing" != "0" ]; then
  echo "Refusing to restore: the target already holds data ($existing rows in users + invoices)." >&2
  exit 1
fi

# One transaction: either everything is restored or nothing is.
# session_replication_role = replica loads rows without firing triggers or checking foreign keys mid-load.
run_psql --single-transaction --variable ON_ERROR_STOP=1 \
  --command 'SET session_replication_role = replica' \
  --file "$DATA_FILE" >/dev/null

echo "Restored. Row counts now:"
run_psql -Atc "select 'users ' || count(*) from auth.users union all select 'clients ' || count(*) from public.clients union all select 'invoices ' || count(*) from public.invoices union all select 'invoice_items ' || count(*) from public.invoice_items union all select 'profiles ' || count(*) from public.profiles"
