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
# Rows in a COPY block: lines between 'COPY "schema"."table"' and the '\.' terminator.
copy_rows() { awk -v t="COPY \"$2\".\"$3\"" 'index($0, t) == 1 {on=1; next} on && $0 == "\\." {on=0} on {n++} END {print n+0}' "$1"; }

grep -q '"public"."staff"' "$OUT/schema.sql" || fail "schema.sql has no public.staff table"
[ "$(copy_rows "$OUT/data.sql" auth users)" -ge 1 ] || fail "no login accounts (auth.users) in the dump"
[ "$(copy_rows "$OUT/data.sql" public staff)" -ge 1 ] || fail "no staff rows in the dump"
[ "$(copy_rows "$OUT/history_data.sql" supabase_migrations schema_migrations)" -ge 1 ] || fail "no migration history"

echo "Dump OK: $(du -sh "$OUT" | cut -f1) in $OUT"
