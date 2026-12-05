#!/usr/bin/env bash
# Throwaway local PostgreSQL for development and tests. Usage: dev/db.sh [database]
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PG_BIN:-$(dirname "$(command -v pg_ctl || echo /usr/lib/postgresql/16/bin/pg_ctl)")}
DIR=${KOOTTU_PG:-/tmp/koottu-pg}; DB=${1:-koottu}
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
if [ ! -d "$DIR/data" ]; then mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"; run "$BIN/initdb -D $DIR/data -U postgres --auth=trust" >/dev/null; fi
run "$BIN/pg_ctl -D $DIR/data status" >/dev/null 2>&1 || run "$BIN/pg_ctl -D $DIR/data -o '-p 54329 -k $DIR' -l $DIR/log start" >/dev/null
P="psql -h $DIR -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB with (force)"
$P -d postgres -c "create database $DB"
for f in supabase/local/shim.sql supabase/migrations/*.sql; do $P -d "$DB" < "$f"; done
echo "database $DB ready"
