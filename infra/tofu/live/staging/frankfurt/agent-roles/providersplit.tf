# W547 (AH-C2 provider cutover, NON-SWITCHING steps, 25 Dec 2026): fixed, parameter-checked, hash-checked SSM documents that T-11 `kiorly-test-provider-split` may run on the one TEST host.
# Public-safe: no secrets, no account id, no host id (the host is pinned in the private role policy). TEST only (each script refuses unless KX_ENV=test).
#   snapshot  plan step 1: pg_dump (custom format) of `platform` into the backup bucket under dumps/test/_cutover-snapshots/platform/, prints key, size, sha256, TOC entries and the timings, then restores THAT
#             dump into the scratch database kx_w547_restore_scratch on the host (host RTO), compares per-table row counts (names and counts only) and drops ONLY the scratch database. `platform` is read only.
#   run       one of: migrate-dry | migrate-apply (provider-migrate against `kiorly_provider` only), pay-guard-set (the one fixed ALTER DATABASE kiorly_provider SET kiorly.pay_ledger_guard = 'deny', superuser only), copy-dry | copy-apply | verify-equal | verify-covered (provider-group-sync, platform to kiorly_provider,
#             `--confirm-target kiorly_provider`), cleanup (removes the pulled image). The image tag is parameter-checked (<8 hex>-provider-migrate) and the sha256 of BOTH scripts inside the image
#             must equal the reviewed constants below, otherwise nothing runs. Credentials are read on the host into a 0600 file in /run that is deleted on exit; no URL or password is ever printed.
#   read      read-only value-free views (host disk and load, ledger rows, database settings, non-empty table counts, catalog hash and ledger count of `platform`, sizes).
# Not here on purpose: `replay` (the rollback write into `platform`), any DROP of a product database, any write to `platform`, any flag change, the Provider switch (`provider-database.env`).
# There is no free-text parameter: every input is an enumerated word or a regex-checked tag.

locals {
  # sha256 of scripts/provider-group-sync.mjs and scripts/provider-migrate.mjs at provider-services main 1893cae0 (PR 172, 173, 174, W549; reviewed, merged, ci-required green).
  ps_sync_sha    = "7f4d4b37db7b020821306088f11e6b98c5aeac6dade1dc6168cc204c6988291d"
  ps_migrate_sha = "27ab0d7d0cc2680c54ae93e31b4ce7536c1eeff9d4f09e2de9a0213bb72eced6"

  # A4 (pre-N7): every database connection of the Provider cutover and rollback tooling uses an independent per-service login, never the old shared logins `platform` and `kiorly_provider` (they stop authenticating at N7).
  #   independent        (default) kernel side `kiorly_platform_runtime` (DML only: reads for copy and verify, writes for the replay rollback), Provider side `kiorly_provider_runtime` (DML only)
  #   independent-owner  the table-owner logins `kiorly_platform_migrator` and `kiorly_provider_migrator`, for a step whose tool proves it needs owner rights (explicit choice, never the default)
  # Anything else, including the old login names, is refused before any lock, image pull or credential read (exit 2). Names only are printed, never a password.
  ps_identity_snippet = <<-SH
    I="{{identity}}"
    case "$I" in
      independent) KR=kiorly_platform_runtime; PR=kiorly_provider_runtime;;
      independent-owner) KR=kiorly_platform_migrator; PR=kiorly_provider_migrator;;
      *) echo "refused: identity must be independent or independent-owner (the old logins platform and kiorly_provider are retired)"; exit 2;;
    esac
  SH

  ps_snapshot_script = <<-SH
    #!/bin/bash
    set -eu
    . /usr/local/lib/kx/kx-lib.sh
    [ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
    exec 9>/var/lock/kx-deploy.lock
    flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
    c="kx-test-postgres-1"; SRC=platform; SCR=kx_w547_restore_scratch
    ts="$(date -u +%Y%m%dT%H%M%SZ)"; dir=/srv/kx/backup-staging; f="$dir/platform-w547-$ts.dump"
    mkdir -p "$dir"
    free_kb="$(df -Pk "$dir" | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 3145728 ] || { echo "refused: less than 3 GiB free"; exit 3; }
    trap 'rm -f "$f" /tmp/w547-*.txt; docker exec "$c" psql -U postgres -X -q -c "DROP DATABASE IF EXISTS kx_w547_restore_scratch WITH (FORCE)" >/dev/null 2>&1 || true' EXIT
    P() { docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
    read -r -d '' CNT <<'SQL' || true
    select t || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t), false, true, '')))[1]::text
    from (select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') s order by t;
    SQL
    counts() { printf '%s\n' "$CNT" | docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1; }
    cat_hash() { P "$1" "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'"; }
    echo "snapshot_id=$ts"
    echo "source_catalog_before=$(cat_hash $SRC)"
    echo "source_ledger_rows=$(P $SRC 'select count(*) from _prisma_migrations')"
    counts "$SRC" > /tmp/w547-src-before.txt
    t0="$(date +%s.%N)"
    docker exec "$c" pg_dump -U postgres -Fc -Z 6 "$SRC" > "$f"
    t1="$(date +%s.%N)"
    [ -s "$f" ] || { echo "FAILED: empty dump"; exit 4; }
    counts "$SRC" > /tmp/w547-src-after.txt
    size="$(stat -c %s "$f")"; sha="$(sha256sum "$f" | cut -d' ' -f1)"
    toc="$(docker exec -i "$c" pg_restore --list < "$f" | grep -vc '^;' || true)"
    key="dumps/test/_cutover-snapshots/platform/$ts.dump"
    kx_obj_put "$f" "$key" "$KX_BACKUP_BUCKET" || { echo "FAILED: upload"; exit 5; }
    echo "snapshot_key=$key size_bytes=$size sha256=$sha toc_entries=$toc"
    echo "dump_seconds=$(awk -v a="$t0" -v b="$t1" 'BEGIN{printf "%.2f", b-a}')"
    t2="$(date +%s.%N)"
    docker exec "$c" psql -U postgres -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS kx_w547_restore_scratch WITH (FORCE)" -c "CREATE DATABASE kx_w547_restore_scratch"
    docker exec -i "$c" pg_restore -U postgres -d "$SCR" --no-owner --no-acl --exit-on-error < "$f"
    t3="$(date +%s.%N)"
    echo "restore_seconds_including_create=$(awk -v a="$t2" -v b="$t3" 'BEGIN{printf "%.2f", b-a}')"
    counts "$SCR" > /tmp/w547-scr.txt
    echo "scratch_catalog=$(cat_hash $SCR)"
    echo "source_tables=$(wc -l < /tmp/w547-src-after.txt) source_rows=$(awk -F= '{s+=$2} END{print s+0}' /tmp/w547-src-after.txt) scratch_tables=$(wc -l < /tmp/w547-scr.txt) scratch_rows=$(awk -F= '{s+=$2} END{print s+0}' /tmp/w547-scr.txt)"
    echo "count_diff_scratch_vs_source_after (names and counts only, expected only on live-write tables):"
    diff /tmp/w547-src-after.txt /tmp/w547-scr.txt | grep -E '^[<>]' | head -40 || true
    echo "count_diff_source_before_vs_after:"
    diff /tmp/w547-src-before.txt /tmp/w547-src-after.txt | grep -E '^[<>]' | head -40 || true
    echo "source_catalog_after=$(cat_hash $SRC)"
    docker exec "$c" psql -U postgres -X -q -c "DROP DATABASE IF EXISTS kx_w547_restore_scratch WITH (FORCE)"
    echo "scratch_dropped=yes"
    echo "disk_free_gib_after=$(df -Pk "$dir" | awk 'NR==2{printf "%.1f", $4/1048576}')"
    # W554: the restore point of THIS window, recorded for the switch documents (the freeze refuses without a marker younger than 4 hours). Written only when the restored copy has the same number of tables as the source.
    if [ "$(wc -l < /tmp/w547-src-after.txt | tr -d ' ')" = "$(wc -l < /tmp/w547-scr.txt | tr -d ' ')" ]; then
      SWD=/var/lib/kx-provider-switch; mkdir -p "$SWD"; chmod 700 "$SWD"
      ( umask 077; printf 'key=%s\nsize_bytes=%s\nsha256=%s\nverified_utc=%s\n' "$key" "$size" "$sha" "$(date -u '+%Y-%m-%d %H:%M:%S')" > "$SWD/snapshot.ok.new"; mv "$SWD/snapshot.ok.new" "$SWD/snapshot.ok" )
      echo "restore_point_marker=written"
    else echo "restore_point_marker=NOT written (table counts differ)"; fi
  SH

  ps_run_script = <<-SH
    #!/bin/bash
    set -eu
    A="{{action}}"; T="{{tag}}"
    ${local.ps_identity_snippet}
    case "$A" in migrate-dry|migrate-apply|pay-guard-set|copy-dry|copy-apply|verify-equal|verify-covered|cleanup) ;; *) echo "refused: unknown action"; exit 2;; esac
    [[ "$T" =~ ^[0-9a-f]{8}-provider-migrate$ ]] || { echo "refused: tag form"; exit 2; }
    . /usr/local/lib/kx/kx-lib.sh
    [ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
    exec 9>/var/lock/kx-deploy.lock
    flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
    image="$KX_REGISTRY_URL/platform:$T"
    if [ "$A" = "pay-guard-set" ]; then
      # F1 default (W540): `provider-migrate --apply` sets it only as a superuser; the own-database owner role may not set a custom parameter (SQLSTATE 42501, MEASURED W547). One fixed statement, one fixed database.
      docker exec kx-test-postgres-1 psql -U postgres -X -v ON_ERROR_STOP=1 -c "ALTER DATABASE kiorly_provider SET kiorly.pay_ledger_guard = 'deny'" && echo "pay_ledger_guard=deny set as the database default of kiorly_provider (new sessions)"
      exit 0
    fi
    if [ "$A" = "cleanup" ]; then docker image rm "$image" >/dev/null 2>&1 && echo "image removed" || echo "image not present"; exit 0; fi
    free_kb="$(df -Pk / | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 5242880 ] || { echo "refused: less than 5 GiB free on the root disk"; exit 3; }
    kx_registry_login
    docker pull -q "$image" >/dev/null
    got="$(docker run --rm "$image" sha256sum scripts/provider-group-sync.mjs scripts/provider-migrate.mjs | awk '{print $1}' | tr '\n' ' ')"
    want="${local.ps_sync_sha} ${local.ps_migrate_sha} "
    [ "$got" = "$want" ] || { echo "refused: script hashes in the image differ from the reviewed constants"; exit 6; }
    echo "script_hashes=match"
    net="$(docker network ls | awk 'NR>1 && $2=="kx-test_default"{print $2}')"
    [ -n "$net" ] || { echo "refused: compose network not found"; exit 3; }
    pg="$(kx_secret_get postgres)"
    # W554: provider-migrate runs as the MIGRATOR role (owns the tables, DDL). A4: the copy and verify tooling and the documented rollback use the independent login chosen by `identity` (see ps_identity_snippet), never the old logins.
    pwp=""; pwo=""; pwm=""
    case "$A" in
      migrate-dry|migrate-apply)
        pwm="$(jq -r '.kiorly_provider_migrator_password // empty' <<<"$pg")"
        [ -n "$pwm" ] || { echo "refused: migrator password key missing (run the role split first)"; exit 5; };;
      *)
        pwp="$(jq -r --arg k "$PR""_password" '.[$k] // empty' <<<"$pg")"; pwo="$(jq -r --arg k "$KR""_password" '.[$k] // empty' <<<"$pg")"
        [ -n "$pwp" ] && [ -n "$pwo" ] || { echo "refused: password keys missing"; exit 5; };;
    esac
    echo "identity=$I kernel_role=$KR provider_role=$PR"
    E="$(mktemp /run/kx-w547.XXXXXX)"; chmod 600 "$E"; trap 'rm -f "$E"' EXIT
    UP="postgresql://$PR:$pwp@postgres:5432/kiorly_provider"; UO="postgresql://$KR:$pwo@postgres:5432/platform"; UM="postgresql://kiorly_provider_migrator:$pwm@postgres:5432/kiorly_provider"
    D() { docker run --rm --network "$net" --env-file "$E" "$image" "$@"; }
    # compact the tool's JSON lines: inside arrays, drop zero or empty members and the per-row id lists (top-level counts stay as printed); non-JSON lines pass through
    JQ='def clean: if type=="object" then with_entries(select(.value != 0 and .value != null and .value != [] and .value != false) | .value |= clean) elif type=="array" then map(clean) else . end; if type=="object" then with_entries(.value |= (if type=="array" then map(del(.rows) | clean) else . end)) else . end'
    F() { while IFS= read -r l; do case "$l" in "{"*) printf '%s\n' "$l" | jq -c "$JQ" 2>/dev/null || printf '%s\n' "$l";; *) printf '%s\n' "$l";; esac; done | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-23000 | head -200; }
    set +e
    case "$A" in
      migrate-dry|migrate-apply)
        printf 'KX_ENV=test\nDATABASE_URL=%s?schema=public\n' "$UM" > "$E"
        flag=""; [ "$A" = "migrate-apply" ] && flag="--apply"
        D node scripts/provider-migrate.mjs $flag 2>&1 | grep -E '^( |PROVIDER_MIGRATE)' | F; rc="$${PIPESTATUS[0]}";;
      *)
        if [ "$A" = "verify-covered" ]; then printf 'KX_ENV=test\nSYNC_SOURCE_URL=%s\nSYNC_TARGET_URL=%s\n' "$UP" "$UO" > "$E"; else printf 'KX_ENV=test\nSYNC_SOURCE_URL=%s\nSYNC_TARGET_URL=%s\n' "$UO" "$UP" > "$E"; fi
        m="$(D node -p 'require.resolve("@kiorly/platform/model-databases.json")')"
        case "$A" in
          copy-dry) D node scripts/provider-group-sync.mjs copy --map "$m" --kernel 2>&1 | F; rc="$${PIPESTATUS[0]}";;
          copy-apply) D node scripts/provider-group-sync.mjs copy --map "$m" --kernel --apply --confirm-target kiorly_provider 2>&1 | F; rc="$${PIPESTATUS[0]}";;
          verify-equal) D node scripts/provider-group-sync.mjs verify --map "$m" --kernel --mode equal 2>&1 | F; rc="$${PIPESTATUS[0]}";;
          verify-covered) D node scripts/provider-group-sync.mjs verify --map "$m" --kernel --mode covered 2>&1 | F; rc="$${PIPESTATUS[0]}";;
        esac;;
    esac
    echo "action=$A exit=$rc"
    exit 0
  SH

  ps_read_script = <<-SH
    #!/bin/bash
    set -eu
    export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
    c="$(docker ps | awk 'NR>1 && $NF ~ /^kx-test-postgres-1$/{print $NF}')"; [ -n "$c" ] || { echo "no postgres container"; exit 3; }
    P() { docker exec -i -e PGOPTIONS "$c" psql -U postgres -d "$1" -X -A -t -F '|' -c "$2"; }
    case "{{view}}" in
      host) df -Pk / | awk 'NR==2{printf "root free_gib=%.2f use=%s\n",$4/1048576,$5}'; echo "load=$(cut -d' ' -f1-3 /proc/loadavg)"; free -m | awk 'NR==2{print "mem_total_mb="$2" mem_available_mb="$7}'; docker image ls | awk 'NR>1 && $2 ~ /provider-migrate/{print "image="$2" size="$NF}' | sed -E 's/[0-9]{12}/<A>/g'; docker ps | awk 'NR>1{print $NF" "$(NF-1)}' | head -20; echo "registry_path=$(grep -oE '^KX_REGISTRY_URL=.*' /etc/kx/host.env | sed -E 's#^[^/]*/##')";;
      ledger) P kiorly_provider "select migration_name, finished_at is not null as finished, rolled_back_at is not null as rolled_back, left(checksum,12) from _prisma_migrations order by 1";;
      provdb) P postgres "select 'db', datname, pg_get_userbyid(datdba) from pg_database where datname='kiorly_provider'"; P kiorly_provider "select 'public_tables', count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"; P kiorly_provider "select 'extensions', string_agg(extname, ',' order by extname) from pg_extension"; P postgres "select 'db_settings', coalesce(string_agg(cfg, ';'), 'none') from (select unnest(s.setconfig) cfg from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase where d.datname = 'kiorly_provider') x"; P kiorly_provider "select 'triggers_pay_guard', count(*) from pg_trigger where not tgisinternal and tgname ilike '%pay_ledger%'"; P kiorly_provider "select 'not_valid_constraints', count(*) from pg_constraint where not convalidated";;
      counts) P kiorly_provider "select t || '=' || c from (select table_name t, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text::bigint c from information_schema.tables where table_schema='public' and table_type='BASE TABLE') s where c > 0 order by t";;
      platformhash) P platform "select 'columns_md5', md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'"; P platform "select 'prisma_ledger_rows', count(*) from _prisma_migrations"; P platform "select 'pay_guard_setting_on_platform', count(*) from pg_db_role_setting s join pg_database d on d.oid = s.setdatabase where d.datname = 'platform'";;
      kvchurn) for d in platform kiorly_provider; do P "$d" "select '$d', left(split_part(key, ':', 1), 24) as ns, count(*) as n, count(*) filter (where \"updatedAt\" > now() - interval '10 minutes') as updated_10m from \"KvState\" group by 2 order by 3 desc limit 12"; done;;
      sizes) P postgres "select datname, pg_database_size(datname) from pg_database where datname in ('platform','kiorly_provider') order by 1";;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "provider_split_snapshot" {
  name            = "kiorly-test-provider-split-snapshot"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W547 TEST: pg_dump (custom format) of platform to the backup bucket path dumps/test/_cutover-snapshots/platform/, then a timed restore of THAT dump into a scratch database on the host and a per-table count comparison. Reads platform only; drops only the scratch database."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "snapshotAndRestoreProof"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.ps_snapshot_script)) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_run" {
  name            = "kiorly-test-provider-split-run"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W547 TEST: run provider-migrate against kiorly_provider only, or provider-group-sync (platform to kiorly_provider) from a hash-checked migrate image. Fixed targets, fixed confirm-target, no URL printed."
    parameters = {
      action   = { type = "String", description = "migrate-dry | migrate-apply | copy-dry | copy-apply | verify-equal | verify-covered | cleanup", allowedPattern = "^(migrate-dry|migrate-apply|pay-guard-set|copy-dry|copy-apply|verify-equal|verify-covered|cleanup)$", default = "migrate-dry" }
      tag      = { type = "String", description = "image tag <8 hex>-provider-migrate in the TEST platform repository", allowedPattern = "^[0-9a-f]{8}-provider-migrate$" }
      identity = { type = "String", description = "independent (default: the runtime logins kiorly_platform_runtime and kiorly_provider_runtime) | independent-owner (the migrator logins); the old logins platform and kiorly_provider are refused", allowedPattern = "^(independent|independent-owner)$", default = "independent" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "run"
      inputs = { timeoutSeconds = "1800", runCommand = split("\n", trimspace(local.ps_run_script)) }
    }]
  })
}

resource "aws_ssm_document" "provider_split_read" {
  name            = "kiorly-test-provider-split-read"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-11" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W547 TEST: read-only, value-free views for the provider cutover non-switching steps (host disk and load, ledger rows, database settings, non-empty table counts, platform catalog hash)."
    parameters = {
      view = { type = "String", description = "host | ledger | provdb | counts | platformhash | sizes | kvchurn", allowedPattern = "^(host|ledger|provdb|counts|platformhash|sizes|kvchurn)$", default = "host" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "readOnly"
      inputs = { runCommand = split("\n", trimspace(local.ps_read_script)) }
    }]
  })
}
