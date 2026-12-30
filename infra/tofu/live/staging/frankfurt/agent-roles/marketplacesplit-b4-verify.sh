V="{{view}}"
case "$V" in catalog|ledger|hash|outbox|env|all) ;; *) echo "refused: unknown view"; exit 2;; esac
# B4 step `b4-verify` (READ ONLY): Q-835, spec `_docs/separation/B4_VERIFY_DOCUMENT_SPEC_AND_RUN_SHEET_2026-12-31.md` section 3 and procedure `AH_C2_PHASE_B_B4_MARKETPLACE_POSTCHECKS_2026-12-28.md`. DRAFT, INERT, TEST only.
# Views (automated rows; names, words and numbers only, never a URL, a password, an id or a value):
#   catalog  C1  no user table of kiorly_marketplace owned by a role other than kiorly_marketplace_migrator; public table count equals target_tables of snapshot.ok.
#   ledger   C3  the A3 ledger holds exactly the two committed entries, finished, none rolled back, and two rows; the md5 of the ledger is compared with the B2 record `b2-ledger.record` key ledger_md5 when that record exists,
#                otherwise it is printed as `record_only` (a first value, R-B4-2: nothing writes that record at B2 install yet, so no comparison is claimed).
#   hash     C5, C6  schema-only hash of the SHARED database `platform` must equal source_schema_sha256 of snapshot.ok (a difference means the rollback target was altered). The data-only hash of kiorly_marketplace is INFO only:
#                it equals data_only_sha256 before the first write on the new database and must differ afterwards, so this document cannot know which reading is right and never counts it as PASS.
#   outbox   C8  open OutboxEvent ids (sentAt is null; the open definition is UNVERIFIED, R-B2-2) on both databases: the same id open on both is a FAIL (delivered twice). Ids are counted, never printed. Counts are INFO.
#   env      C10 database NAME of the env file and, when the container runs, of the DATABASE_URL it really uses: kiorly_marketplace.
#   all      runs the five views above.
# NOT automated here, printed as `manual_pending`: C2 rolecheck view=all, C4 b2-verify view=counts (only before the first write), C7 b2-verify view=fk, C9 b2-verify view=restore (the one non-read-only step, its own document), C11 other products unchanged.
# The final line is `b4_verify_automated=PASS|FAIL`, never a bare PASS. Nothing here writes: no state marker, no lock, no stop or start, no SQL write; dumps go into a pipe to sha256sum.
# A probe that cannot run is a FAIL row marked `probe`, and the exit is 8 (R-B4 fail closed, same as b2-verify); a plain FAIL exits 1; an unknown view exits 2.
set +e   # a report: every row is evaluated, a failing probe is a row, never an early exit
passed=0; failed=0; probes=0; blockers=""
row() { # name PASS|FAIL detail
  if [ "$2" = PASS ]; then passed=$((passed+1)); else failed=$((failed+1)); blockers="$blockers${blockers:+,}$1"; fi
  echo "b4_check $1: $2 $3"
}
prow() { probes=$((probes+1)); row "$1" FAIL "(probe could not run: $2)"; }
eqrow() { # name actual expected
  if [ "$2" = "$3" ]; then row "$1" PASS "(value=$2)"; else row "$1" FAIL "(value=$2 expected=$3)"; fi
}
info() { echo "b4_info $1: $2"; }
MIG=kiorly_marketplace_migrator
LEDGER_NAMES="'00000000000000_baseline','00000000000001_baseline_supplement'"
SNAPF=snapshot.ok
have_snap() { [ -r "$SW/$SNAPF" ]; }

if ! have_snap; then SNAP=absent; else SNAP=present; fi
echo "view=$V target_db=$DB shared_db=$SRC snapshot_ok=$SNAP"

# plain dump of one database through the restrict filter into a hash; a failed dump (pipe status) is a probe failure, never a hash of nothing
dump_hash() { # database flag -> prints the sha256, returns non-zero on failure
  local f h; f="$(mkt)"
  "$DK" exec -i "$PGC" pg_dump -U postgres -d "$1" "$2" --no-owner 2>/dev/null | strip_restrict > "$f"
  [ "${PIPESTATUS[0]}" = 0 ] && [ -s "$f" ] || return 1
  h="$(sha256sum "$f" | awk '{print $1}')" || return 1
  [ -n "$h" ] || return 1; printf '%s' "$h"
}

v_catalog() {
  local n t want
  if n="$(pgq "$DB" "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) <> '$MIG'")" && [[ "$n" =~ ^[0-9]+$ ]]; then eqrow tables_not_owned_by_migrator "$n" 0; else prow tables_not_owned_by_migrator "ownership count"; fi
  want="$(st_get "$SNAPF" target_tables)"
  if ! have_snap || ! [[ "$want" =~ ^[0-9]+$ ]]; then row installed_tables_equal_snapshot FAIL "(snapshot.ok absent or without target_tables: nothing to compare with)"
  elif t="$(pgq "$DB" "select count(*) from information_schema.tables where table_schema='public'")" && [[ "$t" =~ ^[0-9]+$ ]]; then eqrow installed_tables_equal_snapshot "$t" "$want"
  else prow installed_tables_equal_snapshot "table count"; fi
}
v_ledger() {
  local a b m rec
  if a="$(pgq "$DB" "select count(*) from _prisma_migrations where finished_at is not null and rolled_back_at is null and migration_name in ($LEDGER_NAMES)")" && [[ "$a" =~ ^[0-9]+$ ]]; then eqrow ledger_entries_ok "$a" 2; else prow ledger_entries_ok "ledger entries"; fi
  if b="$(pgq "$DB" "select count(*) from _prisma_migrations")" && [[ "$b" =~ ^[0-9]+$ ]]; then eqrow ledger_rows "$b" 2; else prow ledger_rows "ledger rows"; fi
  if m="$(pgq "$DB" "select md5(string_agg(migration_name || checksum, ',' order by migration_name)) from public._prisma_migrations")" && [[ "$m" =~ ^[0-9a-f]{6,64}$ ]]; then
    rec="$(st_get b2-ledger.record ledger_md5)"
    if [ -n "$rec" ]; then eqrow ledger_md5_equals_b2_record "$m" "$rec"; else info ledger_md5 "record_only md5=$m (no B2 record exists, R-B4-2: a first value, not a comparison)"; fi
  else prow ledger_md5 "ledger md5"; fi
}
v_hash() {
  local want got d wd
  want="$(st_get "$SNAPF" source_schema_sha256)"
  if ! have_snap || ! [[ "$want" =~ ^[0-9a-f]{64}$ ]]; then row source_schema_hash_equals_snapshot FAIL "(snapshot.ok absent or without source_schema_sha256: nothing to compare with)"
  elif got="$(dump_hash "$SRC" --schema-only)"; then
    if [ "$got" = "$want" ]; then row source_schema_hash_equals_snapshot PASS "(sha256=$got)"; else row source_schema_hash_equals_snapshot FAIL "(shared copy altered: now=$got recorded=$want; halt everything, no pointer rollback until understood)"; fi
  else prow source_schema_hash_equals_snapshot "schema dump of $SRC"; fi
  wd="$(st_get "$SNAPF" data_only_sha256)"
  if d="$(dump_hash "$DB" --data-only)"; then
    if [ "$d" = "$wd" ]; then info data_only_hash "equal_to_snapshot sha256=$d (valid only while no write happened on $DB since the snapshot)"; else info data_only_hash "differs_from_snapshot sha256=$d (expected after the first write on $DB; unexpected before it)"; fi
  else prow data_only_hash "data dump of $DB"; fi
}
v_outbox() {
  local s t both
  s="$(mkt)"; t="$(mkt)"
  if pgq "$SRC" "select \"id\" from public.\"OutboxEvent\" where \"sentAt\" is null order by 1" 2>/dev/null | sort -u > "$s" && [ "${PIPESTATUS[0]}" = 0 ] \
     && pgq "$DB" "select \"id\" from public.\"OutboxEvent\" where \"sentAt\" is null order by 1" 2>/dev/null | sort -u > "$t" && [ "${PIPESTATUS[0]}" = 0 ]; then
    both="$(comm -12 "$s" "$t" | grep -c . )"
    info outbox_open_counts "source=$(grep -c . "$s") target=$(grep -c . "$t") (ids are never printed)"
    if [ "$both" = 0 ]; then row outbox_open_on_both_sides PASS "(open_on_both=0)"; else row outbox_open_on_both_sides FAIL "(open_on_both=$both: the same row would be delivered twice; coordinator decision R-B2-2)"; fi
  else prow outbox_open_on_both_sides "open outbox ids"; fi
}
dbname_of_url() { local u="$1" rest; rest="${u#*://}"; rest="${rest##*/}"; printf '%s' "${rest%%\?*}"; }
v_env() {
  local u d st cd
  if [ -r "$ENVF" ]; then
    u="$(sed -n 's/^DATABASE_URL=//p' "$ENVF" | tail -1)"; d="$(dbname_of_url "$u")"
    if [ -z "$d" ]; then row env_file_database FAIL "(no database name in the env file)"; else eqrow env_file_database "$d" "$DB"; fi
  else row env_file_database FAIL "(marketplace-split.env absent: the runtime is not pointed at $DB)"; fi
  st="$(ctr_status)"
  case "$st" in
    running) cd="$(eff_db "$MP")"; case "$cd" in *"database=$DB") row container_database PASS "($cd)";; "") row container_database FAIL "(the container database cannot be read)";; *) row container_database FAIL "($cd)";; esac;;
    absent|created|exited) info container_database "not_running state=$st (env file row above is the only reading)";;
    *) row container_database FAIL "(state=$st: unreadable or unexpected)";;
  esac
}
n="$(pgq postgres "select count(*) from pg_database where datname in ('$DB','$SRC')")"
[ "$n" = 2 ] || { echo "refused: database $DB or $SRC cannot be confirmed (probe or missing)"; echo "b4_verify_automated=FAIL view=$V passed=0 failed=1 total=1 blockers=databases"; exit 8; }
case "$V" in
  catalog) v_catalog;; ledger) v_ledger;; hash) v_hash;; outbox) v_outbox;; env) v_env;;
  all) v_catalog; v_ledger; v_hash; v_outbox; v_env;;
esac
echo "manual_pending=rolecheck_all,b2_verify_counts,b2_verify_fk,b2_verify_restore,other_products_unchanged (C2, C4, C7, C9, C11: other documents or by hand, spec run sheet)"
total=$((passed + failed))
if [ "$failed" = 0 ]; then echo "b4_verify_automated=PASS view=$V passed=$passed failed=0 total=$total blockers=none"; exit 0; fi
echo "b4_verify_automated=FAIL view=$V passed=$passed failed=$failed total=$total blockers=$blockers"
[ "$probes" = 0 ] && exit 1; exit 8
