#!/bin/bash
set -eu
A="{{action}}"
case "$A" in dry|apply|reverse) ;; *) echo "refused: unknown action"; exit 2;; esac
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
exec 9>"${KX_LOCK:-/var/lock/kx-deploy.lock}"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
C="${KX_PG_CONTAINER:-kx-test-postgres-1}"
# kernel database name (O-1): `platform`; the old name stays accepted, anything else is refused (never interpolated unchecked)
DB="${KX_PLATFORM_DB:-platform}"
case "$DB" in platform|kiorly_platform) ;; *) echo "refused: database name not in the allowlist"; exit 2;; esac
# old LOGIN role (A2): the real host login is `platform`; `kiorly_platform` is still accepted; anything else is refused before any docker call. The SQL itself also refuses a role that does not exist.
OLD="${KX_PLATFORM_OLD_LOGIN:-platform}"
case "$OLD" in platform|kiorly_platform) ;; *) echo "refused: old login name not in the allowlist"; exit 2;; esac
S="$(mktemp -d "${KX_RUN:-/run}/kx-ahc2b1.XXXXXX")"; chmod 700 "$S"; trap 'rm -rf "$S"' EXIT
# the SQL travels inside this document; its sha256 must equal the constants recorded at review time (computed from the repository files when the document is planned)
cat > "$S/apply.sql" <<'__AHC2B1_APPLY__'
@@APPLY_SQL@@
__AHC2B1_APPLY__
cat > "$S/reverse.sql" <<'__AHC2B1_REVERSE__'
@@REVERSE_SQL@@
__AHC2B1_REVERSE__
[ "$(sha256sum "$S/apply.sql" | cut -d' ' -f1)" = "@@APPLY_SHA@@" ] || { echo "refused: apply sql hash differs from the reviewed constant"; exit 6; }
[ "$(sha256sum "$S/reverse.sql" | cut -d' ' -f1)" = "@@REVERSE_SHA@@" ] || { echo "refused: reverse sql hash differs from the reviewed constant"; exit 6; }
echo "sql_hashes=match"
P() { docker exec -i "$C" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
[ "$(P postgres "select count(*) from pg_database where datname='$DB'")" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
echo "server_version=$(P postgres 'show server_version' | cut -d' ' -f1)"
echo "kiorly_platform_catalog_before=$(P "$DB" "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'")"
gen() { openssl rand -base64 36 | tr -dc 'A-Za-z0-9' | head -c 40; }
run_sql() { # file, mode(commit|rollback), then psql -v args
  f="$1"; m="$2"; shift 2
  { echo "BEGIN;"; cat "$f"; if [ "$m" = commit ]; then echo "COMMIT;"; else echo "ROLLBACK;"; fi; } | docker exec -i "$C" psql -U postgres -d "$DB" -X -q -A -t -F '|' -v ON_ERROR_STOP=1 -v kdb="$DB" -v old="$OLD" "$@" 2>&1 | sed -E 's/[0-9]{12}/<A>/g'
}
case "$A" in
  dry)
    echo "mode=dry (everything runs in one transaction that is rolled back; dummy passwords)"
    run_sql "$S/apply.sql" rollback -v pw_mig=dry-$(gen) -v pw_run=dry-$(gen) -v pw_jobs=dry-$(gen)
    echo "roles_after_rollback=$(P postgres "select count(*) from pg_roles where rolname like 'kiorly_platform\_%'")  (expected 0 before the first apply)"
    ;;
  apply)
    # passwords: generated on the host the first time, stored as three new keys in the postgres bag, existing keys never changed (kx-init-secrets pattern)
    cur="$(kx_secret_get postgres)"; jq -e 'type=="object"' >/dev/null <<<"$cur" || { echo "refused: postgres bag unreadable"; exit 5; }
    new="$cur"; added=""
    for k in kiorly_platform_migrator_password kiorly_platform_runtime_password kiorly_platform_jobs_password; do
      jq -e --arg k "$k" 'has($k)' >/dev/null <<<"$new" && continue
      new="$(jq -c --arg k "$k" --arg v "$(gen)" '. + {($k):$v}' <<<"$new")"; added="$added $k"
    done
    if [ -n "$added" ]; then kx_secret_put postgres "$new"; echo "bag_keys_added=$added  total_keys_before=$(jq length <<<"$cur") after=$(jq length <<<"$new")"; else echo "bag_keys_added=none (already present)"; fi
    pm="$(jq -r .kiorly_platform_migrator_password <<<"$new")"; pr="$(jq -r .kiorly_platform_runtime_password <<<"$new")"; pj="$(jq -r .kiorly_platform_jobs_password <<<"$new")"
    [ -n "$pm" ] && [ -n "$pr" ] && [ -n "$pj" ] || { echo "refused: password keys missing"; exit 5; }
    run_sql "$S/apply.sql" commit -v pw_mig="$pm" -v pw_run="$pr" -v pw_jobs="$pj"
    echo "applied=yes"
    ;;
  reverse)
    run_sql "$S/reverse.sql" commit
    echo "reversed=yes (roles kept, LOGIN removed, ownership back to the old login $OLD)"
    ;;
esac
echo "kiorly_platform_catalog_after=$(P "$DB" "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'")"
exit 0
