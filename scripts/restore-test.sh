#!/usr/bin/env bash
# Restore test. Restores an encrypted nightly backup into a brand-new, empty local
# Supabase (the same as restoring into a new project), checks that staff logins,
# access rules and migration history came back, then throws the copy away.
#
# Needs: Docker running, the Supabase CLI, and age (brew install age).
# Usage: scripts/restore-test.sh <backup .tar.gz.age file> <age private key file>
#
# Runs on separate ports (553xx) with project id "restore-test", so it never touches
# the normal local dev stack or the live database.
set -euo pipefail

[ $# -eq 2 ] || { echo "Usage: $0 <backup.tar.gz.age> <age-key-file>" >&2; exit 2; }
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKUP="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
KEY="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
WORK="$(mktemp -d)"
DB_CONTAINER="supabase_db_restore-test"

cleanup() {
  (cd "$WORK/project" 2>/dev/null && supabase stop --no-backup >/dev/null 2>&1) || true
  rm -rf "$WORK"
}
trap cleanup EXIT

echo "1/5 Decrypting and unpacking..."
mkdir -p "$WORK/dump" "$WORK/project"
age -d -i "$KEY" "$BACKUP" | tar -xzf - -C "$WORK/dump"

# Platform-managed parameter grants (e.g. GRANT SET ON PARAMETER log_min_messages TO
# supabase_realtime_admin) already exist on every Supabase project and only Supabase's
# superuser may issue them, so restoring them fails. Skip them; the backup stays as-is.
grep -v '^GRANT SET ON PARAMETER' "$WORK/dump/roles.sql" > "$WORK/dump/roles.restore.sql" || true

echo "2/5 Starting an empty Supabase (takes a minute)..."
cd "$WORK/project"
supabase init --yes >/dev/null
sed -i.bak -E 's/^project_id = .*/project_id = "restore-test"/; s/= 543([0-9]{2})/= 553\1/' supabase/config.toml

# Run the same auth and storage versions as the live project. Their schemas change
# between versions, and a backup from a newer live project won't load into older ones
# (e.g. auth.custom_oauth_providers). A real restore into a new project gets current
# versions too, so this keeps the test honest. Uses the public URL + publishable key.
ENV_FILE="$SCRIPT_DIR/../.env.local"
if [ -f "$ENV_FILE" ]; then
  LIVE_URL="$(grep -E '^NEXT_PUBLIC_SUPABASE_URL=' "$ENV_FILE" | cut -d= -f2-)"
  LIVE_KEY="$(grep -E '^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=' "$ENV_FILE" | cut -d= -f2-)"
  mkdir -p supabase/.temp
  AUTH_V="$(curl -fsS -H "apikey: $LIVE_KEY" "$LIVE_URL/auth/v1/health" | sed -E 's/.*"version":"([^"]+)".*/\1/')"
  STORAGE_V="$(curl -fsS -H "apikey: $LIVE_KEY" "$LIVE_URL/storage/v1/version")"
  echo "$AUTH_V" > supabase/.temp/gotrue-version
  echo "v${STORAGE_V#v}" > supabase/.temp/storage-version
  echo "    matching live: auth $AUTH_V, storage v${STORAGE_V#v}"
else
  echo "    WARNING: no .env.local, so using the CLI's default versions (may not match live)"
fi
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit >/dev/null

echo "3/5 Restoring (Supabase's documented order)..."
docker exec "$DB_CONTAINER" mkdir -p /tmp/restore
docker cp "$WORK/dump/." "$DB_CONTAINER:/tmp/restore/"
docker cp "$SCRIPT_DIR/restore-prep.sql" "$DB_CONTAINER:/tmp/restore/restore-prep.sql"
docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q --single-transaction -v ON_ERROR_STOP=1 \
  -f /tmp/restore/restore-prep.sql \
  -f /tmp/restore/roles.restore.sql \
  -f /tmp/restore/schema.sql \
  -c 'SET session_replication_role = replica' \
  -f /tmp/restore/data.sql
docker exec "$DB_CONTAINER" psql -U postgres -d postgres -q --single-transaction -v ON_ERROR_STOP=1 \
  -f /tmp/restore/history_schema.sql \
  -f /tmp/restore/history_data.sql

echo "4/5 Checking what came back..."
RESULT="$(docker exec "$DB_CONTAINER" psql -U postgres -d postgres -tA -F '|' -c "
  select
    (select count(*) from auth.users),
    (select count(*) from public.staff),
    (select count(*) from public.staff s join auth.users u on u.id = s.id where s.role = 'admin' and s.active),
    (select relrowsecurity from pg_class where oid = 'public.staff'::regclass),
    (select count(*) from pg_policy where polrelid = 'public.staff'::regclass),
    (select count(*) from pg_tables where schemaname = 'public'),
    (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
    (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('anon', c.oid, 'select')),
    (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'truncate')),
    (select count(*) from supabase_migrations.schema_migrations)")"
IFS='|' read -r USERS STAFF ADMINS RLS POLICIES TABLES NO_RLS ANON_READABLE TRUNCATABLE MIGRATIONS <<<"$RESULT"

echo "    login accounts:             $USERS"
echo "    staff rows:                 $STAFF"
echo "    active admins:              $ADMINS"
echo "    RLS on staff:               $RLS (policies: $POLICIES)"
echo "    public tables:              $TABLES"
echo "    tables without RLS:         $NO_RLS"
echo "    tables anon can read:       $ANON_READABLE"
echo "    tables users can truncate:  $TRUNCATABLE"
echo "    migrations recorded:        $MIGRATIONS"

ok=true
[ "$USERS" -ge 1 ] || ok=false
[ "$STAFF" -ge 1 ] || ok=false
[ "$ADMINS" -ge 1 ] || ok=false
[ "$RLS" = "t" ] || ok=false
[ "$POLICIES" -eq 4 ] || ok=false
[ "$TABLES" -ge 1 ] || ok=false
[ "$NO_RLS" -eq 0 ] || ok=false
[ "$ANON_READABLE" -eq 0 ] || ok=false
[ "$TRUNCATABLE" -eq 0 ] || ok=false
[ "$MIGRATIONS" -ge 1 ] || ok=false

echo "5/5 Cleaning up the test copy..."
if $ok; then
  echo "RESTORE TEST PASSED"
else
  echo "RESTORE TEST FAILED" >&2
  exit 1
fi
