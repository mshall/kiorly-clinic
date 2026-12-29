#!/bin/bash
# Q-378 / Q-527 AH-C2 C13 Marketplace restore drill (on-demand only; NOT C13 evidence). Rendered into the SSM document kiorly-test-marketplace-split-restore-drill by marketplacesplit-drill.tf.
# One enumerated source database (kiorly_marketplace only) is dumped read-only (pg_dump -Fc), the dump is uploaded to the backup bucket (optional), restored into the fixed scratch
# database kx_marketplace_drill_scratch (never over the source), and compared table by table (row count plus an md5 of the sorted row texts), the migration ledger and the column catalog.
# FAIL-CLOSED preconditions before dumping: the source database must exist, have public base tables, at least one row, and a non-empty public._prisma_migrations ledger. A probe that cannot run is a refusal.
# Scratch ownership: an existing scratch database is refused (exit 7, nothing dropped). The scratch is created only when absent and flagged as owned only AFTER CREATE DATABASE succeeds; the flag gates
# the one DROP DATABASE of this file (fixed name only). A failed create issues zero DROP DATABASE; a failed drop exits 9 with no PASS.
# Prints names, counts, hashes and seconds only: no row value, no URL, no password. Drops ONLY the scratch database this run created. Writes NO marker and no switch state.
# The words source and upload (in double braces below) are the only SSM parameters; no other double brace may appear in this file.
set -euo pipefail
export LC_ALL=C
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
SRC="{{source}}"; UP="{{upload}}"
case "$SRC" in kiorly_marketplace) ;; *) echo "refused: unknown source"; exit 2;; esac
case "$UP" in yes|no) ;; *) echo "refused: upload must be yes or no"; exit 2;; esac
[ "${KX_ENV:-}" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "${KX_DB_MODE:-}" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
exec 9>"${KX_LOCK:-/var/lock/kx-deploy.lock}"
flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }
c="kx-test-postgres-1"; SCR=kx_marketplace_drill_scratch
ts="$(date -u +%Y%m%dT%H%M%SZ)"; dir="${KX_STAGING:-/srv/kx/backup-staging}"; f="$dir/$SRC-drill-$ts.dump"
W="$(mktemp -d "${KX_RUN:-/run}/kx-mp-drill.XXXXXX" 2>/dev/null || mktemp -d /tmp/kx-mp-drill.XXXXXX)"; chmod 700 "$W"
SCR_MADE=0
drop_scratch() { docker exec -i "$c" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $SCR WITH (FORCE)"; }
cleanup() {
  local rc=$?
  trap - EXIT
  if ! rm -f "$f"; then echo "cleanup_failed=dump_not_removed"; [ "$rc" != 0 ] || rc=9; fi
  if ! rm -rf "$W"; then echo "cleanup_failed=temp_dir_not_removed"; [ "$rc" != 0 ] || rc=9; fi
  if [ "$SCR_MADE" = 1 ]; then
    if drop_scratch >/dev/null 2>&1; then echo "scratch_dropped_on_exit=yes"; SCR_MADE=0; else echo "scratch_dropped_on_exit=no"; [ "$rc" != 0 ] || rc=9; fi
  fi
  exit "$rc"
}
trap cleanup EXIT
mkdir -p "$dir"
free_kb="$(df -Pk "$dir" | awk 'NR==2{print $4}')" || { echo "refused: free disk could not be read"; exit 8; }
case "$free_kb" in ''|*[!0-9]*) echo "refused: free disk could not be read"; exit 8;; esac
[ "$free_kb" -gt 3145728 ] || { echo "refused: less than 3 GiB free"; exit 3; }
dbn() {
  local n
  n="$(docker exec -i "$c" psql -U postgres -d postgres -X -A -t -v ON_ERROR_STOP=1 -c "select count(*) from pg_database where datname='$1'")" || return 8
  case "$n" in 0|1) printf '%s' "$n" ;; *) return 8 ;; esac
}
sn="$(dbn "$SCR")" || { echo "refused: the scratch state probe could not run"; exit 8; }
[ "$sn" = 0 ] || { echo "refused: scratch database $SCR already exists (never dropped by this document; remove it by hand after review)"; exit 7; }
sn="$(dbn "$SRC")" || { echo "refused: the source database probe could not run"; exit 8; }
[ "$sn" = 1 ] || { echo "refused: database $SRC does not exist"; exit 2; }
P() { docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -F '|' -v ON_ERROR_STOP=1 -c "$2"; }
CNT="$(cat <<'SQL'
select t || '=' || (xpath('/row/c/text()', x))[1]::text || '|' || (xpath('/row/h/text()', x))[1]::text
from (select t, query_to_xml(format('select count(*) as c, md5(coalesce(string_agg(r::text, %L order by r::text), %L)) as h from public.%I r', '', '', t), false, true, '') x
      from (select table_name t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') s) q order by t;
SQL
)"
counts() { printf '%s\n' "$CNT" | docker exec -i "$c" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1; }
valid_counts() { awk -F'[=|]' 'NF!=3 || $1 !~ /^[A-Za-z0-9_]+$/ || $2 !~ /^[0-9]+$/ || length($3) != 32 || $3 !~ /^[0-9a-f]+$/ { bad=1 } END { exit (bad ? 1 : 0) }' "$1"; }
rows_of() { awk -F'[=|]' '{s+=$2} END{print s+0}' "$1"; }
cat_hash() { P "$1" "select md5(string_agg(table_name||'.'||column_name||'.'||data_type, ',' order by table_name, ordinal_position)), count(distinct table_name) from information_schema.columns where table_schema='public'"; }
lpres() { P "$1" "select case when to_regclass('public._prisma_migrations') is null then 'absent' else 'present' end"; }
ledger() { P "$1" "select count(*) || '|' || md5(coalesce(string_agg(migration_name||':'||(finished_at is not null)::text, ',' order by migration_name), '')) from public._prisma_migrations"; }
now() { date +%s.%N; }
el() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.2f", b-a}'; }
# ---- fail-closed source preconditions (before any dump) ----
counts "$SRC" > "$W/src-cut.txt" || { echo "refused: the source table probe failed"; exit 8; }
valid_counts "$W/src-cut.txt" || { echo "refused: the source table probe returned an unexpected row"; exit 8; }
[ "$(wc -l < "$W/src-cut.txt" | tr -d ' ')" != 0 ] || { echo "refused: database $SRC has no public base tables"; exit 2; }
[ "$(rows_of "$W/src-cut.txt")" != 0 ] || { echo "refused: database $SRC has zero rows"; exit 2; }
re32='[0-9a-f]{32}'
SCAT="$(cat_hash "$SRC")" || { echo "refused: the source catalog probe failed"; exit 8; }
[[ "$SCAT" =~ ^${re32}\|[0-9]+$ ]] || { echo "refused: the source catalog probe returned an unexpected value"; exit 8; }
lp="$(lpres "$SRC")" || { echo "refused: the migration ledger probe failed"; exit 8; }
case "$lp" in
  absent) echo "refused: public._prisma_migrations is absent in $SRC"; exit 2;;
  present) ;;
  *) echo "refused: the migration ledger probe returned an unexpected value"; exit 8;;
esac
SLED="$(ledger "$SRC")" || { echo "refused: the migration ledger probe failed"; exit 8; }
[[ "$SLED" =~ ^[0-9]+\|${re32}$ ]] || { echo "refused: the migration ledger probe returned an unexpected value"; exit 8; }
[ "${SLED%%|*}" != 0 ] || { echo "refused: public._prisma_migrations is empty in $SRC"; exit 2; }
echo "drill_id=$ts source=$SRC upload=$UP"
echo "source_catalog_before=$SCAT"
echo "source_ledger_before=$SLED"
# ---- read-only dump ----
cut_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"; t0="$(now)"
if ! docker exec "$c" pg_dump -U postgres -Fc -Z 6 "$SRC" > "$f"; then echo "FAILED: pg_dump failed"; exit 6; fi
t1="$(now)"
[ -s "$f" ] || { echo "FAILED: empty dump"; exit 4; }
counts "$SRC" > "$W/src-after.txt" || { echo "refused: the source table probe failed after the dump"; exit 8; }
valid_counts "$W/src-after.txt" || { echo "refused: the source table probe returned an unexpected row after the dump"; exit 8; }
size="$(wc -c < "$f" | tr -d ' ')"; sha="$(sha256sum "$f" | cut -d' ' -f1)"
if ! docker exec -i "$c" pg_restore --list < "$f" > "$W/toc.txt"; then echo "FAILED: pg_restore --list failed"; exit 6; fi
toc="$(awk '!/^;/{n++} END{print n+0}' "$W/toc.txt")"
key="dumps/test/_cutover-snapshots/$SRC/drill-$ts.dump"
tu0="$(now)"
if [ "$UP" = yes ]; then
  if kx_obj_put "$f" "$key" "${KX_BACKUP_BUCKET:-}"; then up=ok; else up=FAILED; fi
else up=skipped; fi
tu1="$(now)"
echo "cut_utc=$cut_utc"
echo "dump_key=$key size_bytes=$size sha256=$sha toc_entries=$toc upload=$up"
echo "dump_seconds=$(el "$t0" "$t1") upload_seconds=$(el "$tu0" "$tu1")"
# ---- restore into the fixed scratch database (created only when absent; owned only after CREATE DATABASE succeeds) ----
fail_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"; t2="$(now)"
if ! P postgres "create database $SCR" >/dev/null; then
  echo "refused: the scratch database $SCR could not be created (not dropped: this run does not own it)"; exit 7
fi
SCR_MADE=1
if ! docker exec -i "$c" pg_restore -U postgres -d "$SCR" --no-owner --no-acl --exit-on-error < "$f"; then
  echo "FAILED: pg_restore into $SCR failed"; exit 6
fi
t3="$(now)"
counts "$SCR" > "$W/scr.txt" || { echo "refused: the scratch table probe failed"; exit 8; }
valid_counts "$W/scr.txt" || { echo "refused: the scratch table probe returned an unexpected row"; exit 8; }
t4="$(now)"
echo "restore_seconds_including_create=$(el "$t2" "$t3")"
echo "verify_counts_seconds=$(el "$t3" "$t4")"
echo "rto_restore_plus_verify_seconds=$(el "$t2" "$t4")"
echo "fail_utc=$fail_utc"
SSCR_CAT="$(cat_hash "$SCR")" || { echo "refused: the scratch catalog probe failed"; exit 8; }
echo "scratch_catalog=$SSCR_CAT"
lps="$(lpres "$SCR")" || { echo "refused: the restored ledger probe failed"; exit 8; }
case "$lps" in
  present) SSCR_LED="$(ledger "$SCR")" || { echo "refused: the restored ledger probe failed"; exit 8; };;
  absent) SSCR_LED=absent;;
  *) echo "refused: the restored ledger probe returned an unexpected value"; exit 8;;
esac
echo "scratch_ledger=$SSCR_LED"
counts "$SRC" > "$W/src-now.txt" || { echo "refused: the source table probe failed after restore"; exit 8; }
valid_counts "$W/src-now.txt" || { echo "refused: the source table probe returned an unexpected row after restore"; exit 8; }
echo "source_tables_at_cut=$(wc -l < "$W/src-cut.txt" | tr -d ' ') source_rows_at_cut=$(rows_of "$W/src-cut.txt")"
echo "scratch_tables=$(wc -l < "$W/scr.txt" | tr -d ' ') scratch_rows=$(rows_of "$W/scr.txt")"
echo "content_diff_scratch_vs_cut (table=count|md5, names only, expected empty):"
drc=0; diff "$W/src-cut.txt" "$W/scr.txt" > "$W/content.diff" || drc=$?
if [ "$drc" -gt 1 ]; then echo "refused: the content diff could not run"; exit 8; fi
awk '/^[<>]/{print}' "$W/content.diff" | cut -c1-120 | head -40
echo "source_changes_during_dump (cut vs after, expected empty on an idle Marketplace source):"
drc=0; diff "$W/src-cut.txt" "$W/src-after.txt" > "$W/stable.diff" || drc=$?
if [ "$drc" -gt 1 ]; then echo "refused: the stability diff could not run"; exit 8; fi
awk '/^[<>]/{print}' "$W/stable.diff" | cut -c1-120 | head -20
postcut="$(awk -F'[=|]' 'NR==FNR{n[$1]=$2;next} {d=$2-n[$1]; if(d>0)s+=d} END{print s+0}' "$W/scr.txt" "$W/src-now.txt")"
echo "rows_in_source_after_restore_not_in_restored_copy=$postcut"
echo "data_loss_window_seconds_cut_to_failure=$(awk -v a="$t0" -v b="$t2" 'BEGIN{printf "%.2f", b-a}')"
SCAT_AFTER="$(cat_hash "$SRC")" || { echo "refused: the source catalog probe failed after restore"; exit 8; }
LP_AFTER="$(lpres "$SRC")" || { echo "refused: the source ledger probe failed after restore"; exit 8; }
case "$LP_AFTER" in
  present) SLED_AFTER="$(ledger "$SRC")" || { echo "refused: the source ledger probe failed after restore"; exit 8; };;
  absent) SLED_AFTER=absent;;
  *) echo "refused: the source ledger probe returned an unexpected value after restore"; exit 8;;
esac
echo "source_catalog_after=$SCAT_AFTER"
echo "source_ledger_after=$SLED_AFTER"
PASSN=0; FAILN=0; INCN=0
row() { case "$2" in PASS) PASSN=$((PASSN+1));; INCONCLUSIVE) INCN=$((INCN+1));; *) FAILN=$((FAILN+1));; esac; echo "row $1: $2${3:+ $3}"; }
if [ "$size" -gt 0 ] && [ "$toc" -gt 0 ]; then row dump_not_empty PASS "size=$size toc=$toc"; else row dump_not_empty FAIL; fi
if [ "$UP" = no ]; then row upload_ok PASS "skipped by parameter"; elif [ "$up" = ok ]; then row upload_ok PASS "key=$key"; else row upload_ok FAIL; fi
if cmp -s "$W/src-cut.txt" "$W/src-after.txt"; then STABLE=yes; else STABLE=no; fi
if [ "$STABLE" = yes ]; then row source_stable_during_dump PASS; else row source_stable_during_dump INCONCLUSIVE "(live writes during the dump: comparison against the cut is not exact, see the diff above)"; fi
cmpr() { if [ "$STABLE" = no ]; then row "$1" INCONCLUSIVE; elif [ "$2" = ok ]; then row "$1" PASS "$3"; else row "$1" FAIL; fi; }
if [ "$(wc -l < "$W/src-cut.txt" | tr -d ' ')" = "$(wc -l < "$W/scr.txt" | tr -d ' ')" ]; then r=ok; else r=no; fi
cmpr tables_equal "$r" "tables=$(wc -l < "$W/scr.txt" | tr -d ' ')"
if [ "$(rows_of "$W/src-cut.txt")" = "$(rows_of "$W/scr.txt")" ]; then r=ok; else r=no; fi
cmpr rows_equal "$r" "rows=$(rows_of "$W/scr.txt")"
if cmp -s "$W/src-cut.txt" "$W/scr.txt"; then r=ok; else r=no; fi
cmpr content_hash_equal "$r" "every table count and md5 equal at the cut"
if [ "$SSCR_LED" = "$SLED" ]; then row ledger_equal PASS "$SSCR_LED"; else row ledger_equal FAIL; fi
if [ "$SSCR_CAT" = "$SCAT" ]; then row catalog_equal PASS; else row catalog_equal FAIL; fi
# ---- drop ONLY the fixed scratch database this run created, before any PASS; a failed drop is exit 9 with no PASS ----
if ! drop_scratch; then
  SCR_MADE=0
  echo "FAILED: the scratch database $SCR could not be dropped; remove it by hand after review"
  row scratch_dropped FAIL
  echo "restore_drill=FAIL pass=$PASSN fail=$FAILN inconclusive=$INCN"
  exit 9
fi
SCR_MADE=0
sn="$(dbn "$SCR")" || { echo "refused: the scratch state probe could not run after drop"; exit 8; }
if [ "$sn" = 0 ]; then row scratch_dropped PASS; else row scratch_dropped FAIL; fi
sn="$(dbn "$SRC")" || { echo "refused: the source database probe could not run after restore"; exit 8; }
if [ "$sn" = 1 ]; then row source_database_still_present PASS; else row source_database_still_present FAIL; fi
echo "disk_free_gib_after=$(df -Pk "$dir" | awk 'NR==2{printf "%.1f", $4/1048576}')"
if [ "$FAILN" != 0 ]; then echo "restore_drill=FAIL pass=$PASSN fail=$FAILN inconclusive=$INCN"; exit 6; fi
if [ "$INCN" != 0 ]; then echo "restore_drill=INCONCLUSIVE pass=$PASSN inconclusive=$INCN (rerun when the source is idle)"; exit 10; fi
echo "restore_drill=PASS rows=$PASSN"; exit 0
