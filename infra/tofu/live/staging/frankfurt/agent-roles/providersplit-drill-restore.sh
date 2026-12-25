#!/bin/bash
# W565 TEST restore drill (P5 check V6). Rendered into the SSM document kiorly-test-provider-split-restore-drill by providersplit-drill.tf.
# One enumerated source database (kiorly_provider or platform) is dumped read-only (pg_dump -Fc), the dump is uploaded to the backup bucket (optional), restored into the scratch
# database kx_w565_restore_scratch (never over the source), and compared table by table (row count plus an md5 of the sorted row texts), the migration ledger and the column catalog.
# Prints names, counts, hashes and seconds only: no row value, no URL, no password. Drops ONLY the scratch database. Writes NO marker (the switch restore point snapshot.ok is not touched).
# The words source and upload (in double braces, below) are the only SSM parameters; no other double brace may appear in this file.
set -eu
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
SRC="{{source}}"; UP="{{upload}}"
case "$SRC" in kiorly_provider|platform) ;; *) echo "refused: unknown source"; exit 2;; esac
case "$UP" in yes|no) ;; *) echo "refused: upload must be yes or no"; exit 2;; esac
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
exec 9>"${KX_LOCK:-/var/lock/kx-deploy.lock}"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
c="kx-test-postgres-1"; SCR=kx_w565_restore_scratch
ts="$(date -u +%Y%m%dT%H%M%SZ)"; dir="${KX_STAGING:-/srv/kx/backup-staging}"; f="$dir/$SRC-w565-$ts.dump"
W="$(mktemp -d /run/w565.XXXXXX 2>/dev/null || mktemp -d /tmp/w565.XXXXXX)"; chmod 700 "$W"
mkdir -p "$dir"
free_kb="$(df -Pk "$dir" | awk 'NR==2{print $4}')"; [ "$free_kb" -gt 3145728 ] || { echo "refused: less than 3 GiB free"; rm -rf "$W"; exit 3; }
trap 'rm -f "$f"; rm -rf "$W"; docker exec "$c" psql -U postgres -X -q -c "DROP DATABASE IF EXISTS kx_w565_restore_scratch WITH (FORCE)" >/dev/null 2>&1 || true' EXIT
P() { docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
now() { date +%s.%N; }
el() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.2f", b-a}'; }
read -r -d '' CNT <<'SQL' || true
select t || '=' || (xpath('/row/c/text()', x))[1]::text || '|' || (xpath('/row/h/text()', x))[1]::text
from (select t, query_to_xml(format('select count(*) as c, md5(coalesce(string_agg(r::text, %L order by r::text), %L)) as h from public.%I r', '', '', t), false, true, '') x
      from (select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') s) q order by t;
SQL
counts() { printf '%s\n' "$CNT" | docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1; }
cat_hash() { P "$1" "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'"; }
ledger() { P "$1" "select count(*), md5(coalesce(string_agg(migration_name||':'||(finished_at is not null)::text, ',' order by migration_name), '')) from _prisma_migrations" 2>/dev/null || echo "none|none"; }
rows_of() { awk -F'[=|]' '{s+=$2} END{print s+0}' "$1"; }
PASSN=0; FAILN=0; INCN=0
row() { case "$2" in PASS) PASSN=$((PASSN+1));; INCONCLUSIVE) INCN=$((INCN+1));; *) FAILN=$((FAILN+1));; esac; echo "row $1: $2${3:+ $3}"; }

echo "drill_id=$ts source=$SRC upload=$UP"
echo "source_catalog_before=$(cat_hash "$SRC")"
echo "source_ledger_before=$(ledger "$SRC")"
counts "$SRC" > "$W/src-cut.txt"
cut_utc="$(date -u '+%Y-%m-%dT%H:%M:%S.%3NZ')"; t0="$(now)"
docker exec "$c" pg_dump -U postgres -Fc -Z 6 "$SRC" > "$f"
t1="$(now)"
[ -s "$f" ] || { echo "FAILED: empty dump"; exit 4; }
counts "$SRC" > "$W/src-after.txt"
size="$(stat -c %s "$f")"; sha="$(sha256sum "$f" | cut -d' ' -f1)"
toc="$(docker exec -i "$c" pg_restore --list < "$f" | grep -vc '^;' || true)"
key="dumps/test/_cutover-snapshots/$SRC/drill-$ts.dump"
tu0="$(now)"
if [ "$UP" = yes ]; then
  if kx_obj_put "$f" "$key" "$KX_BACKUP_BUCKET"; then up=ok; else up=FAILED; fi
else up=skipped; fi
tu1="$(now)"
echo "cut_utc=$cut_utc"
echo "dump_key=$key size_bytes=$size sha256=$sha toc_entries=$toc upload=$up"
echo "dump_seconds=$(el "$t0" "$t1") upload_seconds=$(el "$tu0" "$tu1")"
# the simulated failure of the source: the restore starts now (RTO clock), the loss window is cut -> now
fail_utc="$(date -u '+%Y-%m-%dT%H:%M:%S.%3NZ')"; t2="$(now)"
docker exec "$c" psql -U postgres -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS kx_w565_restore_scratch WITH (FORCE)" -c "CREATE DATABASE kx_w565_restore_scratch"
docker exec -i "$c" pg_restore -U postgres -d "$SCR" --no-owner --no-acl --exit-on-error < "$f"
t3="$(now)"
counts "$SCR" > "$W/scr.txt"
t4="$(now)"
echo "restore_seconds_including_create=$(el "$t2" "$t3")"
echo "verify_counts_seconds=$(el "$t3" "$t4")"
echo "rto_restore_plus_verify_seconds=$(el "$t2" "$t4")"
echo "fail_utc=$fail_utc"
echo "scratch_catalog=$(cat_hash "$SCR")"
echo "scratch_ledger=$(ledger "$SCR")"
counts "$SRC" > "$W/src-now.txt"
echo "source_tables_at_cut=$(wc -l < "$W/src-cut.txt" | tr -d ' ') source_rows_at_cut=$(rows_of "$W/src-cut.txt")"
echo "scratch_tables=$(wc -l < "$W/scr.txt" | tr -d ' ') scratch_rows=$(rows_of "$W/scr.txt")"
echo "content_diff_scratch_vs_cut (table=count|md5, names only, expected empty):"
diff "$W/src-cut.txt" "$W/scr.txt" | grep -E '^[<>]' | cut -c1-120 | head -40 || true
echo "source_changes_during_dump (cut vs after, expected empty on an idle Provider):"
diff "$W/src-cut.txt" "$W/src-after.txt" | grep -E '^[<>]' | cut -c1-120 | head -20 || true
postcut="$(awk -F'[=|]' 'NR==FNR{n[$1]=$2;next} {d=$2-n[$1]; if(d>0)s+=d} END{print s+0}' "$W/scr.txt" "$W/src-now.txt")"
echo "rows_in_source_after_restore_not_in_restored_copy=$postcut"
echo "data_loss_window_seconds_cut_to_failure=$(awk -v a="$t0" -v b="$t2" 'BEGIN{printf "%.2f", b-a}')"
echo "source_catalog_after=$(cat_hash "$SRC")"
echo "source_ledger_after=$(ledger "$SRC")"
SCAT="$(cat_hash "$SRC")"
# rows
[ "$size" -gt 0 ] && [ "$toc" -gt 0 ] && row dump_not_empty PASS "size=$size toc=$toc" || row dump_not_empty FAIL
[ "$UP" = no ] && row upload_ok PASS "skipped by parameter" || { [ "$up" = ok ] && row upload_ok PASS "key=$key" || row upload_ok FAIL; }
cmp -s "$W/src-cut.txt" "$W/src-after.txt" && STABLE=yes || STABLE=no
[ "$STABLE" = yes ] && row source_stable_during_dump PASS || row source_stable_during_dump INCONCLUSIVE "(live writes during the dump: comparison against the cut is not exact, see the diff above)"
cmpr() { if [ "$STABLE" = no ]; then row "$1" INCONCLUSIVE; elif [ "$2" = ok ]; then row "$1" PASS "$3"; else row "$1" FAIL; fi; }
[ "$(wc -l < "$W/src-cut.txt" | tr -d ' ')" = "$(wc -l < "$W/scr.txt" | tr -d ' ')" ] && r=ok || r=no; cmpr tables_equal "$r" "tables=$(wc -l < "$W/scr.txt" | tr -d ' ')"
[ "$(rows_of "$W/src-cut.txt")" = "$(rows_of "$W/scr.txt")" ] && r=ok || r=no; cmpr rows_equal "$r" "rows=$(rows_of "$W/scr.txt")"
cmp -s "$W/src-cut.txt" "$W/scr.txt" && r=ok || r=no; cmpr content_hash_equal "$r" "every table count and md5 equal at the cut"
[ "$(ledger "$SRC")" = "$(ledger "$SCR")" ] && row ledger_equal PASS "$(ledger "$SCR")" || row ledger_equal FAIL
[ "$(cat_hash "$SCR")" = "$SCAT" ] && row catalog_equal PASS || row catalog_equal FAIL
docker exec "$c" psql -U postgres -X -q -c "DROP DATABASE IF EXISTS kx_w565_restore_scratch WITH (FORCE)"
[ "$(docker exec "$c" psql -U postgres -X -A -t -c "select count(*) from pg_database where datname='kx_w565_restore_scratch'")" = 0 ] && row scratch_dropped PASS || row scratch_dropped FAIL
[ "$(docker exec "$c" psql -U postgres -X -A -t -c "select count(*) from pg_database where datname='$SRC'")" = 1 ] && row source_database_still_present PASS || row source_database_still_present FAIL
echo "disk_free_gib_after=$(df -Pk "$dir" | awk 'NR==2{printf "%.1f", $4/1048576}')"
if [ "$FAILN" != 0 ]; then echo "restore_drill=FAIL pass=$PASSN fail=$FAILN inconclusive=$INCN"; exit 6; fi
if [ "$INCN" != 0 ]; then echo "restore_drill=INCONCLUSIVE pass=$PASSN inconclusive=$INCN (rerun when the source is idle)"; exit 7; fi
echo "restore_drill=PASS rows=$PASSN"; exit 0
