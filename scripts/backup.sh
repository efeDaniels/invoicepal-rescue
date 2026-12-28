#!/usr/bin/env bash
# Back up a Supabase database to three SQL files: roles, schema and data.
# The data file includes customer accounts (auth.users) and all invoices: treat it as secret.
#
#   SUPABASE_DB_URL='postgresql://...' scripts/backup.sh [output-folder]
#
# Needs Docker running (the Supabase CLI uses it to run pg_dump). Never prints the URL.
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL to the database connection string}"
OUT="${1:-backups/$(date -u +%Y-%m-%dT%H%M%SZ)}"
mkdir -p "$OUT"

npx supabase db dump --db-url "$SUPABASE_DB_URL" -f "$OUT/roles.sql" --role-only >/dev/null 2>&1
npx supabase db dump --db-url "$SUPABASE_DB_URL" -f "$OUT/schema.sql" >/dev/null 2>&1
npx supabase db dump --db-url "$SUPABASE_DB_URL" -f "$OUT/data.sql" --use-copy --data-only >/dev/null 2>&1

# A backup that silently missed the customer tables is worse than no backup: check before trusting it.
for table in '"auth"."users"' '"public"."clients"' '"public"."invoices"' '"public"."invoice_items"' '"public"."profiles"'; do
  grep -q "^COPY $table " "$OUT/data.sql" || { echo "Backup is incomplete: $table is missing from data.sql" >&2; exit 1; }
done

echo "Backup written to $OUT"
ls -l "$OUT" | awk 'NR>1 {print "  " $5 " bytes  " $9}'
