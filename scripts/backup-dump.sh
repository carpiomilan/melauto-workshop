#!/usr/bin/env bash
# Dumps the database the way Supabase documents for backup/restore, into OUT_DIR,
# then sanity-checks the result so a broken dump fails loudly instead of being uploaded.
# Used by .github/workflows/backup.yml and by the local restore test.
#
# Usage: scripts/backup-dump.sh <percent-encoded postgres url> <out dir>
set -euo pipefail

DB_URL="$1"
OUT="$2"
mkdir -p "$OUT"

supabase db dump --db-url "$DB_URL" -f "$OUT/roles.sql" --role-only
supabase db dump --db-url "$DB_URL" -f "$OUT/schema.sql"
# Data includes auth (staff logins) and storage rows; the two vector tables are excluded per Supabase's guide.
supabase db dump --db-url "$DB_URL" -f "$OUT/data.sql" --use-copy --data-only \
  -x storage.buckets_vectors -x storage.vector_indexes
supabase db dump --db-url "$DB_URL" -f "$OUT/history_schema.sql" --schema supabase_migrations
supabase db dump --db-url "$DB_URL" -f "$OUT/history_data.sql" --use-copy --data-only --schema supabase_migrations

fail() { echo "BACKUP CHECK FAILED: $1" >&2; exit 1; }
grep -q '"public"."staff"' "$OUT/schema.sql" || fail "schema.sql has no public.staff table"
grep -q 'COPY "auth"."users"' "$OUT/data.sql" || fail "data.sql has no auth.users data (staff logins)"
grep -q 'COPY "public"."staff"' "$OUT/data.sql" || fail "data.sql has no public.staff data"
grep -q 'COPY "supabase_migrations"."schema_migrations"' "$OUT/history_data.sql" || fail "no migration history"

echo "Dump OK: $(du -sh "$OUT" | cut -f1) in $OUT"
