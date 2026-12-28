#!/usr/bin/env bash
# Restore drill against LOCAL Supabase: proves that a backup can actually be restored.
#   1. fingerprint every customer table      3. wipe the database and rebuild it from migrations
#   2. back up                                4. restore the backup, fingerprint again, compare
# WARNING: step 3 erases the local database. It refuses to run against anything but 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_URL=$(npx supabase status -o env 2>/dev/null | grep '^DB_URL=' | cut -d= -f2- | tr -d '"')
case "$DB_URL" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "Local Supabase is not running (or is not local). Aborting." >&2; exit 1;; esac
CONTAINER=$(docker ps --format '{{.Names}}' | grep '^supabase_db_' | head -1)

fingerprint() {
  docker exec -i "$CONTAINER" psql -U postgres -d postgres -At <<'SQL'
select 'auth.users      ' || count(*) || ' rows  ' || coalesce(md5(string_agg(id::text || email || encrypted_password, ',' order by id)), '-') from auth.users;
select 'profiles        ' || count(*) || ' rows  ' || coalesce(md5(string_agg(t::text, ',' order by user_id)), '-') from public.profiles t;
select 'clients         ' || count(*) || ' rows  ' || coalesce(md5(string_agg(t::text, ',' order by id)), '-') from public.clients t;
select 'invoices        ' || count(*) || ' rows  ' || coalesce(md5(string_agg(t::text, ',' order by id)), '-') from public.invoices t;
select 'invoice_items   ' || count(*) || ' rows  ' || coalesce(md5(string_agg(t::text, ',' order by id)), '-') from public.invoice_items t;
SQL
}

OUT="backups/drill-$(date -u +%Y-%m-%dT%H%M%SZ)"
echo "== 1. Fingerprint before"; BEFORE=$(fingerprint); echo "$BEFORE"
echo "== 2. Back up"; SUPABASE_DB_URL="$DB_URL" scripts/backup.sh "$OUT"
echo "== 3. Wipe and rebuild from migrations"; npx supabase db reset >/dev/null 2>&1
EMPTY=$(docker exec "$CONTAINER" psql -U postgres -d postgres -Atc "select (select count(*) from auth.users) + (select count(*) from public.invoices)")
echo "rows in users + invoices after wipe: $EMPTY"
echo "== 4. Restore"; TARGET_DB_URL="$DB_URL" scripts/restore.sh "$OUT"
echo "== 5. Fingerprint after"; AFTER=$(fingerprint); echo "$AFTER"
[ -n "$BEFORE" ] || { echo "RESULT: FAIL - could not fingerprint the database"; exit 1; }
if [ "$BEFORE" = "$AFTER" ] && [ "$EMPTY" = "0" ]; then echo "RESULT: PASS - restored data is identical to the original"; else echo "RESULT: FAIL - restored data differs"; exit 1; fi
