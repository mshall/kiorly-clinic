#!/bin/bash
set -eu
# AH-C2 Phase B window B1 (Marketplace) ROLLBACK: "drop the empty database". DRAFT, INERT: never run by a merge, only in a coordinator window, TEST only.
# action=check  read-only: prints every guard and its value; changes nothing.
# action=drop   needs confirm=drop-empty-kiorly_marketplace. Runs the same guards, then (in this order) DROP DATABASE kiorly_marketplace, DROP ROLE of the four new roles and of the host-created login
#               kiorly_marketplace (IF EXISTS), and removes the name from KX_DATABASES and KX_PRODUCTS in /etc/kx/host.env (one timestamped backup first) so the nightly backup does not look for a missing database.
#               The secret bag keys are NOT touched (harmless, a re-run of create-db reuses them). Nothing else is dropped: the only DROP DATABASE is for the one fixed name below.
# Valid ONLY before data is copied in (window B1, and B2 not started): any user relation (tables, partitioned tables, materialized views, views, sequences, foreign tables, counted from pg_class), any user type (enum, every domain including array domains, range, multirange, base, standalone composite, from pg_type; only the auto-created array types of other types are not counted), any user routine (pg_proc), any extension other than plpgsql, any large object, any ledger table, any other session connected, or a Marketplace container pointing at this database refuses the drop (exit 7).
# After the Marketplace switch (B4) this document does not apply: the rollback is then pointing the Marketplace DATABASE_URL back at the shared database (design note, section Rollback); the shared copy is never deleted.
A="{{action}}"; CF="{{confirm}}"
case "$A" in check|drop) ;; *) echo "refused: unknown action"; exit 2;; esac
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
exec 9>"${KX_LOCK:-/var/lock/kx-deploy.lock}"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
DB=kiorly_marketplace
F="${KX_HOST_ENV:-/etc/kx/host.env}"
P() { docker exec -i "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
[ "$(P postgres "select count(*) from pg_database where datname='$DB'")" = 1 ] || { echo "nothing to drop: database $DB does not exist"; exit 0; }
BAD=0
g() { echo "guard $1 value=$2 expected=$3"; [ "$2" = "$3" ] || BAD=1; }
g user_relations "$(P "$DB" "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p','m','v','S','f') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and n.nspname not like 'pg_temp%'")" 0
g user_types "$(P "$DB" "select count(*) from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and n.nspname not like 'pg_temp%' and (t.typtype in ('d','e','r','m') or (t.typtype = 'b' and t.typcategory <> 'A') or (t.typtype = 'c' and exists (select 1 from pg_class k where k.oid = t.typrelid and k.relkind = 'c')))")" 0
g user_routines "$(P "$DB" "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%' and n.nspname not like 'pg_temp%'")" 0
g user_extensions "$(P "$DB" "select count(*) from pg_extension where extname <> 'plpgsql'")" 0
g large_objects "$(P "$DB" "select count(*) from pg_largeobject_metadata")" 0
g user_schemas_beyond_public "$(P "$DB" "select count(*) from information_schema.schemata where schema_name not in ('pg_catalog','information_schema','pg_toast','public') and schema_name not like 'pg_temp%' and schema_name not like 'pg_toast_temp%'")" 0
g ledger_present "$(P "$DB" "select to_regclass('public._prisma_migrations') is not null")" f
g other_sessions "$(P postgres "select count(*) from pg_stat_activity where datname='$DB' and pid <> pg_backend_pid()")" 0
g marketplace_container_on_this_db "$(docker ps | awk 'NR>1{print $NF}' | grep -E 'platform-(api|marketplace|jobs)' | while read -r n; do docker exec "$n" printenv DATABASE_URL 2>/dev/null | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#'; done | grep -cx "$DB" || true)" 0
echo "guards_ok=$([ "$BAD" = 0 ] && echo yes || echo no)"
if [ "$A" = check ]; then echo "mode=check (nothing changed)"; exit 0; fi
[ "$CF" = "drop-empty-kiorly_marketplace" ] || { echo "refused: confirm text missing or wrong"; exit 2; }
[ "$BAD" = 0 ] || { echo "refused: a guard failed, the database is not an empty B1 database"; exit 7; }
for k in KX_DATABASES KX_PRODUCTS; do
  [ "$(grep -c "^$k=\"" "$F")" = 1 ] || { echo "refused: $k not found exactly once in the expected form"; exit 4; }
done
echo "database_before=$(P postgres "select count(*) from pg_database where datname='$DB'")"
docker exec -i "$C" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE $DB"
for r in kiorly_marketplace_jobs kiorly_marketplace_runtime kiorly_marketplace_migrator kiorly_marketplace_owner kiorly_marketplace; do
  docker exec -i "$C" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c "DROP ROLE IF EXISTS $r"
done
B="$F.bak-b1-rollback-$(date -u +%Y%m%dT%H%M%SZ)"; cp -p "$F" "$B"; echo "host_env_backup_written=yes"
for k in KX_DATABASES KX_PRODUCTS; do
  cur="$(sed -nE 's/^'"$k"'="(.*)"$/\1/p' "$F")"; nv="$(printf '%s\n' $cur | grep -vx "$DB" | paste -sd' ' -)"
  awk -v k="$k" -v v="$nv" 'index($0, k "=\"") == 1 { print k "=\"" v "\""; next } { print }' "$F" > "$F.new" && cat "$F.new" > "$F" && rm -f "$F.new"
  if grep -Eq "^$k=\"([^\"]* )?$DB( [^\"]*)?\"$" "$F"; then echo "FAILED: $k still lists $DB"; exit 5; fi
  echo "$k no longer lists $DB"
done
echo "database_after=$(P postgres "select count(*) from pg_database where datname='$DB'") roles_left=$(P postgres "select count(*) from pg_roles where rolname like 'kiorly\_marketplace%'")"
exit 0
