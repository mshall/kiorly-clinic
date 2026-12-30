# W536 (AH-C2 TEST database split, first additive step): fixed, parameter-checked SSM documents that T-08 `kiorly-test-db-split` may run, on the one TEST host only.
# Public-safe: no secrets, no account id, no host id (the host is pinned in the private role policy). No data is read or written except the catalog objects named below.
#   create-db         create ONE role + ONE database (owner = the role), REVOKE ALL FROM PUBLIC, password generated on the host by the existing kx-init-secrets.sh. Idempotent.
#                     Refuses any name outside the allowlist (SSM allowedPattern AND a case check in the script) and any name not yet in the host list. Never drops or alters another database.
#   append-host-list  add the same allowlisted name to KX_DATABASES and KX_PRODUCTS in /etc/kx/host.env (one timestamped backup first). Idempotent. Refuses an unexpected file form.
#   read              read-only verification views (catalog rows, privileges, emptiness, secret key presence as a boolean, backup membership, dump size, schema hash of `platform`).
#                     W543 adds three views, still read-only and value-free: `flagenv` (env-file and secret-bag KEY NAMES with a flag prefix, counts, never a value), `registration` (ProductRegistration: product, active, fetched version, age in seconds, push-error boolean; never a key id or secret), `provsnap` (Provider container env NAMES, its database NAME only, and the PHI-free flagSnapshot meta of its own health route).
#                     Q-360 adds `tables` (read-only: public table names, one per line, headerless, ordered by name; the `catalog-ownership-diff.mjs --tables` input). The READ document's name allowlist also accepts the kernel database name `platform`; `create-db` and `append-host-list` keep the original three-name allowlist.
#                     Q-375 adds `uploads`: one metadata-only ListObjectsV2 line per database named in KX_DATABASES (object count, last upload time from newest LastModified, newest key and bytes); never reads or downloads an object.
# There is no DROP, no DELETE, no arbitrary shell and no free-text parameter in any of them. The host list and the three names are the only inputs.

locals {
  split_names_pattern = "^(kiorly_provider|kiorly_marketplace|kiorly_platform)$"
  # Q-360: read-only views only; `platform` is the kernel database name ruled for the three-database set (O-1). Write documents never use this pattern.
  split_read_names_pattern = "^(kiorly_provider|kiorly_marketplace|kiorly_platform|platform)$"

  split_prelude = <<-SH
    #!/bin/bash
    set -eu
    N="{{name}}"
    case "$N" in kiorly_provider|kiorly_marketplace|kiorly_platform) ;; *) echo "refused: name not in the allowlist"; exit 2;; esac
  SH

  split_append_script = <<-SH
    F=/etc/kx/host.env
    [ -f "$F" ] || { echo "refused: host.env missing"; exit 3; }
    for k in KX_DATABASES KX_PRODUCTS; do
      [ "$(grep -c "^$k=\"" "$F")" = 1 ] || { echo "refused: $k not found exactly once in the expected form"; exit 4; }
    done
    B="$F.bak-split-$(date -u +%Y%m%dT%H%M%SZ)"; done_backup=0
    for k in KX_DATABASES KX_PRODUCTS; do
      if grep -Eq "^$k=\"([^\"]* )?$N( [^\"]*)?\"$" "$F"; then echo "$k already lists $N"; continue; fi
      if [ "$done_backup" = 0 ]; then cp -p "$F" "$B"; done_backup=1; echo "backup written"; fi
      sed -E 's/^('"$k"'=".*)"$/\1 '"$N"'"/' "$F" > "$F.new" && cat "$F.new" > "$F" && rm -f "$F.new"
      grep -Eq "^$k=\"([^\"]* )?$N( [^\"]*)?\"$" "$F" || { echo "FAILED: $k does not list $N after the edit"; exit 5; }
      echo "$k now lists $N"
    done
    grep -E '^KX_(DATABASES|PRODUCTS)=' "$F"
  SH

  split_create_script = <<-SH
    . /usr/local/lib/kx/kx-lib.sh
    case " $KX_DATABASES " in *" $N "*) ;; *) echo "refused: $N is not in KX_DATABASES (run append-host-list first)"; exit 3;; esac
    [ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 3; }
    /usr/local/lib/kx/kx-init-secrets.sh
    pw="$(kx_secret_get postgres | jq -r --arg k "$N"_password '.[$k] // empty')"
    [ -n "$pw" ] || { echo "refused: no generated password key for $N"; exit 5; }
    c="kx-$KX_ENV-postgres-1"
    printf '%s\n' \
      "SELECT format('CREATE ROLE %I LOGIN', '$N') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='$N')\gexec" \
      "ALTER ROLE \"$N\" PASSWORD :'pw';" \
      "SELECT format('CREATE DATABASE %I OWNER %I', '$N', '$N') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='$N')\gexec" \
      "REVOKE ALL ON DATABASE \"$N\" FROM PUBLIC;" \
      | docker exec -i "$c" psql -U postgres -X -v ON_ERROR_STOP=1 -v pw="$pw"
    docker exec -i "$c" psql -U postgres -X -A -t -F '|' -c "select datname, pg_get_userbyid(datdba) from pg_database where datname='$N'"
  SH

  split_read_script = <<-SH
    #!/bin/bash
    set -eu
    N="{{name}}"
    case "$N" in kiorly_provider|kiorly_marketplace|kiorly_platform|platform) ;; *) echo "refused: name not in the allowlist"; exit 2;; esac
    export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
    c="$(docker ps | awk 'NR>1 && $NF ~ /^kx-test-postgres-1$/{print $NF}')"; [ -n "$c" ] || { echo "no postgres container"; exit 3; }
    P() { docker exec -i -e PGOPTIONS "$c" psql -U postgres -d "$1" -X -A -t -F '|' -c "$2"; }
    case "{{view}}" in
      dbs) P postgres "select datname from pg_database where not datistemplate order by 1";;
      tables) P "$N" "select tablename from pg_tables where schemaname='public' order by 1";;
      hostlist) grep -E '^KX_(DATABASES|PRODUCTS|DB_MODE|ENV)=' /etc/kx/host.env;;
      catalog) P postgres "select datname, pg_get_userbyid(datdba), coalesce(datacl::text,'default') from pg_database where datname='$N'"; P postgres "select rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole from pg_roles where rolname='$N'";;
      privs) P postgres "select 'public_grants', count(*) from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a where d.datname='$N' and a.grantee=0"; P postgres "select r.rolname||'->$N connect', has_database_privilege(r.rolname, '$N', 'CONNECT') from pg_roles r where r.rolname in ('platform','passport','pharmacy','lab','radiology','dental','postgres') order by 1"; P postgres "select '$N->'||d.datname||' connect', has_database_privilege('$N', d.datname, 'CONNECT') from pg_database d where d.datname in ('platform','passport','pharmacy','lab','radiology','dental','postgres','split_marketplace','split_provider','split_platform') order by 1";;
      empty) P "$N" "select 'user_tables', count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')"; P "$N" "select 'user_schemas_beyond_public', count(*) from information_schema.schemata where schema_name not in ('pg_catalog','information_schema','pg_toast','public') and schema_name not like 'pg_temp%' and schema_name not like 'pg_toast_temp%'"; P postgres "select 'db_size_bytes', pg_database_size('$N')";;
      secretkey) . /usr/local/lib/kx/kx-lib.sh; b="$(kx_secret_get postgres)"; echo "password_key_present=$(jq -r --arg k "$N"_password 'has($k)' <<<"$b") total_keys=$(jq 'length' <<<"$b")";;
      scripts) for f in kx-init-secrets.sh kx-pg-reconcile.sh kx-render-env.sh kx-backup.sh; do echo "$f $(sha256sum /usr/local/lib/kx/$f | cut -c1-16)"; done; echo "init-secrets-adds-missing-keys=$(grep -c 'A database added to KX_DATABASES later' /usr/local/lib/kx/kx-init-secrets.sh)";;
      backup) . /etc/kx/host.env; case " $KX_DATABASES " in *" $N "*) echo "in_backup_list=yes";; *) echo "in_backup_list=no";; esac; echo "timer=$(systemctl is-enabled kx-backup.timer 2>&1 | head -1) last_result=$(systemctl show kx-backup.service -p Result --value 2>&1 | head -1)";;
      dumpcheck) docker exec "$c" pg_dump -U postgres --no-owner --format=plain "$N" | gzip -9 | wc -c;;
      platformhash) P platform "select 'columns_md5', md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(*) from information_schema.columns where table_schema='public'"; P platform "select 'public_tables', count(*) from information_schema.tables where table_schema='public'"; P platform "select 'prisma_ledger_rows', count(*) from _prisma_migrations";;
      flagenv) . /usr/local/lib/kx/kx-lib.sh; for f in /opt/kx/env/*.env; do b="$(basename "$f" .env)"; case "$b" in postgres|edge) continue;; esac; echo "env=$b vars=$(grep -cE '^[A-Za-z_][A-Za-z0-9_]*=' "$f") flag_names=$(grep -oE '^(KIORLY_FLAGS_[A-Z_]+|KIORLY_CONTROL_PLANE_URL|KIORLY_PRODUCT_[A-Z_]+|FLAGS_[A-Z_]+)=' "$f" | tr -d '=' | tr '\n' ',')"; done; for b in platform kiorly_provider passport pharmacy lab radiology dental; do j="$(kx_secret_get "$b" 2>/dev/null || true)"; if [ -z "$j" ]; then echo "bag=$b exists=no"; else echo "bag=$b exists=yes keys=$(jq 'length' <<<"$j") flag_names=$(jq -r '[keys[] | select(test("^(KIORLY_FLAGS_|KIORLY_CONTROL_PLANE|KIORLY_PRODUCT_|FLAGS_)"))] | join(",")' <<<"$j")"; fi; done;;
      registration) P platform "select product, active, \"lastFetchedVersion\", case when \"lastFetchedAt\" is null then -1 else extract(epoch from now()-\"lastFetchedAt\")::bigint end as fetched_age_s, \"lastPushedVersion\", (\"lastPushError\" is not null) as push_error from \"ProductRegistration\" order by 1";;
      growthcheck)
        # Failure never looks like absence: table_absent only when the to_regclass check ran and returned f (NULL regclass).
        if ! r="$(P "$N" "select to_regclass('public.\"GrowthConfigVersion\"') is not null")"; then echo "error|regclass_psql_failed"; exit 4; fi
        case "$r" in
          t) if ! o="$(P "$N" "select 'violating_rows', count(*) from \"GrowthConfigVersion\" where not ((status <> all (array['APPROVED'::text, 'ACTIVE'::text, 'SUPERSEDED'::text, 'ROLLED_BACK'::text])) or (\"approvedBy\" is not null) or (ticket = 'PROPOSED_DEFAULT'::text))")"; then echo "error|count_psql_failed"; exit 4; fi
             case "$o" in violating_rows\|*) n="$(printf '%s' "$o" | cut -d'|' -f2-)"; case "$n" in ''|*[!0-9]*) echo "error|count_unparseable"; exit 4;; esac; echo "violating_rows|$n";; *) echo "error|count_unparseable"; exit 4;; esac;;
          f) echo "table_absent";;
          *) echo "error|regclass_unparseable"; exit 4;;
        esac;;
      provsnap) pc="$(docker ps | awk 'NR>1 && $NF ~ /platform-provider/{print $NF; exit}')"; [ -n "$pc" ] || { echo "no provider container"; exit 3; }; echo "provider_env_names=$(docker exec "$pc" printenv | grep -oE '^(KIORLY_FLAGS_[A-Z_]+|KIORLY_CONTROL_PLANE_URL|DATABASE_URL)=' | tr -d '=' | tr '\n' ',')"; echo "provider_database_name=$(docker exec "$pc" printenv DATABASE_URL | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')"; docker exec "$pc" node -e "fetch('http://127.0.0.1:4020/api/v1/health/service').then(r=>r.json()).then(j=>console.log(JSON.stringify(j.flagSnapshot||null))).catch(()=>console.log('fetch failed'))" | cut -c1-600;;
      uploads)
        # Q-375: metadata only (object count + newest LastModified) from ListObjectsV2; no object body is read.
        F=/etc/kx/host.env
        [ -f "$F" ] || { echo "uploads_error=host_env_missing"; exit 4; }
        for k in KX_ENV KX_BACKUP_BUCKET KX_DATABASES; do
          [ "$(grep -c "^$k=" "$F")" = 1 ] || { echo "uploads_error=$k missing_or_not_once"; exit 4; }
        done
        . "$F"
        case "$KX_ENV" in ''|*[!a-z0-9_-]*) echo "uploads_error=env_name_unexpected"; exit 4;; esac
        [ -n "$KX_BACKUP_BUCKET" ] || { echo "uploads_error=bucket_empty"; exit 4; }
        fail=0; seen=0
        for db in $KX_DATABASES; do
          case "$db" in ''|*[!a-z0-9_]*) echo "db=$db objects=unknown last_upload=unknown error=db_name_unexpected"; fail=1; continue;; esac
          seen=$((seen+1))
          if ! json="$(aws s3api list-objects-v2 --bucket "$KX_BACKUP_BUCKET" --prefix "dumps/$KX_ENV/$db/" --output json 2>/dev/null)"; then echo "db=$db objects=unknown last_upload=unknown error=list_failed"; fail=1; continue; fi
          if ! line="$(printf '%s' "$json" | jq -r --arg db "$db" '(.Contents // []) as $c | ($c | sort_by(.LastModified)) as $s | if ($c | length) == 0 then "db=\($db) objects=0 last_upload=none newest_key=none newest_bytes=0 truncated=\(.IsTruncated // false)" else ($s | last) as $n | "db=\($db) objects=\($c | length) last_upload=\($n.LastModified) newest_key=\($n.Key) newest_bytes=\($n.Size) truncated=\(.IsTruncated // false)" end')"; then echo "db=$db objects=unknown last_upload=unknown error=parse_failed"; fail=1; continue; fi
          case "$line" in *" truncated=true") echo "db=$db objects=unknown last_upload=unknown error=list_truncated"; fail=1;; *) echo "$line";; esac
        done
        [ "$seen" -gt 0 ] || { echo "uploads_error=no_databases"; fail=1; }
        [ "$fail" = 0 ] || exit 5;;
      specialtycounts)
        # Q-751/Q-754 (30 Dec 2026): fixed, counts-only, read-only Stage 0 counts for the specialty enum retirement. No arbitrary SQL and no
        # free-text parameter; no code literal is stored in this file (labels are read from pg_enum at read time); no row payloads.
        # Output is src|value|count. A value is printed ONLY when it is a known code: a lowercased ClinicalSpecialty enum label (with `_`/`-`
        # treated as the same); for CaptureUpload.mode also a label + `_original` (the old mode code has that shape). Every other value is counted
        # in `<other>` (and `<empty>` / `<null>`), so free text typed by a user (BgLead.specialty, PatientContact.specialty, ...) is never
        # printed. If the enum is absent in the database every value is bucketed. PGOPTIONS keeps the session read-only.
        # URL and slug matches treat `_` and `-` as the same (Marketplace `specialtySegment` maps a code's `_` to `-`) and match whole
        # hyphen-delimited tokens (slug) / `:token` paramsKey / quoted JSON values, so a short code does not match an unrelated word.
        # Fail closed: a failed or unexpected probe/query prints specialtycounts_error=<code> and exits 4; an empty output never means zero counts.
        sc_err() { echo "specialtycounts_error=$1"; exit 4; }
        sc_table() { o="$(P "$N" "select to_regclass('public.\"$1\"') is not null")" || sc_err table_check_failed; case "$o" in t) return 0;; f) return 1;; *) sc_err table_check_unexpected;; esac; }
        sc_run() { P "$N" "$1" || sc_err "$2"; }
        et="$(P "$N" "select to_regtype('\"ClinicalSpecialty\"') is not null")" || sc_err enum_check_failed
        E="SELECT lower(replace(enumlabel::text,'-','_')) AS code FROM pg_enum WHERE enumtypid = '\"ClinicalSpecialty\"'::regtype"
        if [ "$et" = "t" ]; then
          KN="(SELECT code FROM ($E) e)"
          KNM="(SELECT code FROM ($E) e UNION SELECT code || '_original' FROM ($E) e)"
        else
          KN="(SELECT NULL::text WHERE false)"
          KNM="$KN"
        fi
        Q=""
        for spec in \
          "Clinic|clinicalSpecialty|scalar" "Employee|clinicalSpecialty|scalar" "ClinicalFormTemplate|specialty|scalar" \
          "ClinicianVerification|specialty|scalar" "ClinicianVerification|verifiedSpecialty|scalar" "KiorexCommissionRate|specialty|scalar" \
          "BgLead|specialty|scalar" "CaptureUpload|mode|scalar" "Provider|specialty|scalar" "Provider|subSpecialties|array" \
          "Lead|specialties|array" "AnalyticsEvent|specialtyCode|scalar" "GrowthMetricDaily|specialty|scalar" \
          "SurgicalProcedure|specialty|scalar" "RegistryPractitioner|specialty|scalar" "RegistryPractitioner|subSpecialties|array" \
          "PassportLaunchScope|specialty|scalar" "PatientContact|specialty|scalar"; do
          T="$(printf '%s' "$spec" | cut -d'|' -f1)"; C="$(printf '%s' "$spec" | cut -d'|' -f2)"; K="$(printf '%s' "$spec" | cut -d'|' -f3)"
          sc_table "$T" || continue
          KSET="$KN"; if [ "$T" = "CaptureUpload" ] && [ "$C" = "mode" ]; then KSET="$KNM"; fi
          if [ -n "$Q" ]; then Q="$Q UNION ALL "; fi
          if [ "$K" = "array" ]; then
            Q="$Q SELECT '$T.$C' AS src, CASE WHEN u.v IS NULL THEN '<null>' WHEN u.v = '' THEN '<empty>' WHEN lower(replace(u.v,'-','_')) IN $KSET THEN lower(replace(u.v,'-','_')) ELSE '<other>' END AS v, count(*)::int AS n FROM \"$T\" CROSS JOIN LATERAL unnest(\"$C\") AS u(v) GROUP BY 2"
          else
            Q="$Q SELECT '$T.$C' AS src, CASE WHEN \"$C\" IS NULL THEN '<null>' WHEN \"$C\"::text = '' THEN '<empty>' WHEN lower(replace(\"$C\"::text,'-','_')) IN $KSET THEN lower(replace(\"$C\"::text,'-','_')) ELSE '<other>' END AS v, count(*)::int AS n FROM \"$T\" GROUP BY 2"
          fi
        done
        if [ -n "$Q" ]; then sc_run "$Q ORDER BY 1, 2" counts_query_failed; fi
        if [ "$et" = "t" ]; then
          LBL="SELECT DISTINCT lower(enumlabel::text) AS v, replace(lower(enumlabel::text),'_','-') AS t FROM pg_enum WHERE enumtypid = '\"ClinicalSpecialty\"'::regtype"
          if sc_table GrowthSlug; then
            sc_run "SELECT 'GrowthSlug.code_match' AS src, c.v AS v, count(*)::int AS n FROM ($LBL) c JOIN \"GrowthSlug\" g ON ('-' || replace(lower(g.slug),'_','-') || '-') LIKE '%-' || c.t || '-%' OR lower(g.\"entityId\") = c.v OR lower(g.\"entityId\") = c.t GROUP BY 2 ORDER BY 2" url_query_failed
          fi
          if sc_table GrowthLandingPage; then
            sc_run "SELECT 'GrowthLandingPage.code_match' AS src, c.v AS v, count(*)::int AS n FROM ($LBL) c JOIN \"GrowthLandingPage\" l ON replace(lower(l.\"params\"::text),'_','-') LIKE '%\"' || c.t || '\"%' OR (':' || replace(lower(l.\"paramsKey\"),'_','-') || '/') LIKE '%:' || c.t || '/%' GROUP BY 2 ORDER BY 2" url_query_failed
          fi
        fi;;
      specialtycolumns)
        # Q-751/Q-754: fixed discovery only - names and types of columns that can hold a specialty value; no rows, no values.
        P "$N" "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND column_name ILIKE '%specialt%' ORDER BY 1, 2" || { echo "specialtycolumns_error=query_failed"; exit 4; };;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "db_split_append_host_list" {
  name            = "kiorly-test-db-split-append-host-list"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-08" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W536 TEST: add one allowlisted database name to KX_DATABASES and KX_PRODUCTS in the host env file (idempotent, one backup)."
    parameters = {
      name = { type = "String", description = "kiorly_provider | kiorly_marketplace | kiorly_platform", allowedPattern = local.split_names_pattern, default = "kiorly_provider" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "appendHostList"
      inputs = { runCommand = split("\n", trimspace("${local.split_prelude}${local.split_append_script}")) }
    }]
  })
}

resource "aws_ssm_document" "db_split_create_db" {
  name            = "kiorly-test-db-split-create-db"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-08" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W536 TEST: create one empty allowlisted role and database (owner = role), REVOKE ALL FROM PUBLIC, host-generated password. Idempotent. No DROP."
    parameters = {
      name = { type = "String", description = "kiorly_provider | kiorly_marketplace | kiorly_platform", allowedPattern = local.split_names_pattern, default = "kiorly_provider" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "createDb"
      inputs = { runCommand = split("\n", trimspace("${local.split_prelude}${local.split_create_script}")) }
    }]
  })
}

resource "aws_ssm_document" "db_split_read" {
  name            = "kiorly-test-db-split-read"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-08" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W536 TEST: read-only verification of the split databases (catalog rows, privileges, emptiness, secret key presence, backup membership, schema hash). Never selects data or a secret value. Q-375 view uploads lists backup object metadata only (count and last upload time per database), never downloads. Q-360 view tables lists public table names only."
    parameters = {
      view = { type = "String", description = "dbs | hostlist | catalog | privs | empty | secretkey | scripts | backup | dumpcheck | platformhash | flagenv | registration | provsnap | growthcheck | uploads | tables (Q-360: public table names, one per line, headerless) | specialtycounts (Q-751: fixed counts-only specialty-code counts, no literals) | specialtycolumns (Q-751: specialty column discovery, names only)", allowedPattern = "^(dbs|hostlist|catalog|privs|empty|secretkey|scripts|backup|dumpcheck|platformhash|flagenv|registration|provsnap|growthcheck|uploads|tables|specialtycounts|specialtycolumns)$", default = "dbs" }
      name = { type = "String", description = "kiorly_provider | kiorly_marketplace | kiorly_platform | platform (read-only views only)", allowedPattern = local.split_read_names_pattern, default = "kiorly_provider" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "readOnly"
      inputs = { runCommand = split("\n", trimspace(local.split_read_script)) }
    }]
  })
}
