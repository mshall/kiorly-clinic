#!/bin/bash
set -eu
set -o pipefail
A="{{action}}"; T="{{tag}}"
case "$A" in status|dry|apply|cleanup) ;; *) echo "refused: unknown action"; exit 2;; esac
if [ "$A" != "status" ]; then [[ "$T" =~ ^[0-9a-f]{8}-platform-migrate$ ]] || { echo "refused: tag form"; exit 2; }; fi
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
exec 9>"${KX_LOCK:-/var/lock/kx-deploy.lock}"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
# target database: REQUIRED, no default (coordinator ruling on PR 904): a run against the populated kernel database `platform` must be explicit. Allowlist: platform | kiorly_platform.
DB="${KX_PLATFORM_DB:-}"
[ -n "$DB" ] || { echo "refused: KX_PLATFORM_DB is required (platform or kiorly_platform); there is no default"; exit 2; }
case "$DB" in platform|kiorly_platform) ;; *) echo "refused: database name not in the allowlist"; exit 2;; esac
P() { docker exec -i "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
[ "$(P postgres "select count(*) from pg_database where datname='$DB'")" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
if [ "$A" = "status" ]; then
  echo "ledger_rows=$(P "$DB" 'select count(*) from _prisma_migrations' 2>/dev/null || echo absent)"
  P "$DB" "select migration_name, finished_at is not null as finished, rolled_back_at is not null as rolled_back, left(checksum,12) from _prisma_migrations order by 1" 2>/dev/null || echo "ledger=absent"
  echo "public_tables=$(P "$DB" "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
  exit 0
fi
image="$KX_REGISTRY_URL/platform:$T"
if [ "$A" = "cleanup" ]; then docker image rm "$image" >/dev/null 2>&1 && echo "image removed" || echo "image not present"; exit 0; fi
free_kb="$(df -Pk / | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 5242880 ] || { echo "refused: less than 5 GiB free on the root disk"; exit 3; }
kx_registry_login
docker pull -q "$image" >/dev/null
got="$(docker run --rm "$image" sha256sum scripts/platform-migrate.mjs | awk '{print $1}')"
[ "$got" = "@@MIGRATE_SHA@@" ] || { echo "refused: migrate script hash in the image differs from the reviewed constant"; exit 6; }
echo "script_hash=match"
net="$(docker network ls | awk 'NR>1 && $2=="kx-test_default"{print $2}')"
[ -n "$net" ] || { echo "refused: compose network not found"; exit 3; }
pg="$(kx_secret_get postgres)"
pwm="$(jq -r '.kiorly_platform_migrator_password // empty' <<<"$pg")"
[ -n "$pwm" ] || { echo "refused: migrator password key missing (run the role split first)"; exit 5; }
E="$(mktemp "${KX_RUN:-/run}/kx-cp23b1.XXXXXX")"; chmod 600 "$E"
O="$(mktemp "${KX_RUN:-/run}/kx-cp23b1o.XXXXXX")"; chmod 600 "$O"
trap 'rm -f "$E" "$O"' EXIT
printf 'KX_ENV=test\nDATABASE_URL=%s\n' "postgresql://kiorly_platform_migrator:$pwm@postgres:5432/$DB?schema=public" > "$E"
flag=""; [ "$A" = "apply" ] && flag="--apply"
set +e
docker run --rm --network "$net" --env-file "$E" "$image" node scripts/platform-migrate.mjs $flag >"$O" 2>&1
rc=$?
set -e
sed -E 's/[0-9]{12}/<A>/g' "$O" | cut -c1-2000 | awk 'NR<=200'
echo "action=$A exit=$rc"
exit 0
