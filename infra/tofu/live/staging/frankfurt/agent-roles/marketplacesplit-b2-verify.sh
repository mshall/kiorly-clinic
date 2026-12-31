V="{{view}}"
case "$V" in catalog|counts|fk|roles|restore|all) ;; *) echo "refused: unknown view"; exit 2;; esac
# B2 step `verify`: READ-ONLY proof of the copy (views catalog, counts, fk, roles; `all` runs these four) and the RESTORE VERIFY (view restore, separate because it needs disk and time). DRAFT, INERT, TEST only.
# catalog  the A3 ledger (two committed entries, finished), installed table set = list + replicated six exactly, no Pay ledger table, no disabled or invalid objects (triggers, indexes), every listed table owned by the migrator.
# counts   per listed table that exists in the source (the declared absent-in-source set, GrowthTouchQuarantine only, must have 0 target rows; any other missing table refuses): exact rows in the shared source and in the target. Classes: equal, source_ahead (the shared copy gained rows after the copy: a replay or a re-copy under the freeze is needed before the switch), target_ahead (FAIL: the target holds
#          rows the source lacks). Also whether the target still equals the counts recorded at copy time (copy.state). Exit 20 when only source_ahead remains (DRIFT, informational for a live source, blocking for the switch), 1 on any FAIL.
# fk       foreign-key orphans in the target (a loaded table set with triggers disabled is not checked by the database): every FK of the public schema, rows whose non-null referencing columns have no parent. Expected 0.
# roles    catalog grants after the rolesplit rerun: runtime DML on every table and no TRUNCATE, TRIGGER or REFERENCES; jobs DML on OutboxEvent and InboxEvent only; runtime and jobs without access to the ledger; owner of every table is the migrator.
#          The authoritative gate stays the B1 rolecheck rerun (kiorly-test-marketplace-split-rolecheck view=all) with skipped_table_absent=0; this view is a second, independent reading.
# restore  per-database restore proof (design note: "must be able to restore per-database"): pg_dump -Fc of kiorly_marketplace, restore into the one fixed scratch database kx_b2_restore_scratch, per-table counts compared to the live
#          target, scratch dropped (only if THIS run created it; an existing scratch refuses, exit 7), timings printed, marker restore-verify.pass written with the dump sha256.
# Nothing in the read views writes. The only DROP DATABASE of the B2 family is the scratch database above. Probe failures are exit 8, FAIL is exit 1.
echo "view=$V target_db=$DB source_db=$SRC listed_tables=$LISTED"
n="$(dbn "$DB")" || exit 8; [ "$n" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
FAIL=0
fin() { # label
  if [ "$PBAD" != 0 ]; then echo "b2_verify_$1=PROBE_FAILED"; exit 8; fi
  if [ "$BAD" != 0 ]; then echo "b2_verify_$1=FAIL"; FAIL=1; BAD=0; else echo "b2_verify_$1=PASS"; fi
}
DRIFT=0
v_catalog() {
  g ledger_entries_ok "$(ledger_ok_sql)" 2
  g ledger_rows "select count(*) from _prisma_migrations" 2
  have="$(mkt)"; user_tables "$DB" > "$have" || { echo "refused: the table list cannot be read"; exit 8; }
  gv installed_tables "$(wc -l < "$have" | tr -d ' ')" "$(wc -l < "$EXPECT" | tr -d ' ')"
  gv table_set_differences "$(comm -3 "$have" "$EXPECT" | wc -l | tr -d ' ')" 0
  gv pay_ledger_tables_present "$(comm -12 "$have" "$PAY" | wc -l | tr -d ' ')" 0
  g disabled_triggers "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'D'" 0
  g invalid_indexes "select count(*) from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not i.indisvalid" 0
  g tables_not_owned_by_migrator "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) <> 'kiorly_marketplace_migrator'" 0
  local nv; nv="$(pgq "$DB" "select count(*) from pg_constraint where connamespace = 'public'::regnamespace and not convalidated")" || { echo "refused: the constraint count cannot be read"; exit 8; }
  echo "info not_valid_constraints=$nv (the committed manifest carries the expected NOT VALID entries with expiry; compare there, not to a number here)"
  fin catalog
}
v_counts() {
  srcc="$(mkt)"; tgtc="$(mkt)"; local srct; srct="$(mkt)"
  user_tables "$SRC" > "$srct" || { echo "refused: the source table list cannot be read"; exit 8; }
  split_by_source "$srct"
  gv listed_tables_missing_in_source_undeclared "$(comm -23 "$MISSING" "$ABSENT_OK" | wc -l | tr -d ' ')" 0
  echo "absent_in_source=$(absent_note) compared_tables=$COPYN"
  if [ -s "$MISSING" ]; then g declared_absent_tables_with_target_rows "$(nonempty_sql "$MISSING")" 0; fi
  local recabs; recabs="$(st_get copy.state absent_in_source)"
  if [ -n "$recabs" ]; then gv absent_in_source_equals_copy_state "$(absent_note)" "$recabs"; fi
  { pgq_ro "$SRC" "$(counts_sql "$COPYL")" | sort > "$srcc"; } || { echo "refused: the source counts cannot be read"; exit 8; }
  { pgq_ro "$DB" "$(counts_sql "$COPYL")" | sort > "$tgtc"; } || { echo "refused: the target counts cannot be read"; exit 8; }
  [ "$(wc -l < "$srcc" | tr -d ' ')" = "$COPYN" ] && [ "$(wc -l < "$tgtc" | tr -d ' ')" = "$COPYN" ] || { echo "refused: a count query returned a wrong number of tables"; exit 8; }
  local eq src_ahead tgt_ahead
  eq="$(join -t'|' "$srcc" "$tgtc" | awk -F'|' '$2==$3{n++} END{print n+0}')"
  src_ahead="$(join -t'|' "$srcc" "$tgtc" | awk -F'|' '$2>$3{n++} END{print n+0}')"
  tgt_ahead="$(join -t'|' "$srcc" "$tgtc" | awk -F'|' '$2<$3{n++} END{print n+0}')"
  echo "tables_equal=$eq source_ahead=$src_ahead target_ahead=$tgt_ahead"
  join -t'|' "$srcc" "$tgtc" | awk -F'|' '$2!=$3{printf "differs table=%s source=%s target=%s\n",$1,$2,$3}' | awk 'NR<=50'
  local rec; rec="$(st_get copy.state target_counts_sha256)"
  if [ -z "$rec" ]; then echo "copy_state=absent (no recorded counts; was the copy document run?)"; BAD=1
  elif [ "$(sha256sum "$tgtc" | cut -d' ' -f1)" = "$rec" ]; then echo "target_unchanged_since_copy=yes"
  else echo "target_unchanged_since_copy=no (the target changed after the copy: the Marketplace container must not have written here before the switch)"; BAD=1; fi
  gv target_ahead_tables "$tgt_ahead" 0
  gv tables_compared "$((eq + src_ahead + tgt_ahead))" "$COPYN"
  if [ "$src_ahead" != 0 ]; then DRIFT=1; fi
  fin counts
}
v_fk() {
  local r
  r="$(pgq_ro "$DB" "with fk as (select c.conname, c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent, (select string_agg(format('c.%I is not null', a.attname), ' and ' order by k.ord) from unnest(c.conkey) with ordinality as k(attnum, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) as nncols, (select string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' and ' order by k.ord) from unnest(c.conkey, c.confkey) with ordinality as k(ck, pk, ord) join pg_attribute ca on ca.attrelid = c.conrelid and ca.attnum = k.ck join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = k.pk) as joinon from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace) select count(*) || '|' || count(*) filter (where o > 0) || '|' || coalesce(sum(o), 0) from (select conname, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %s c where %s and not exists (select 1 from %s p where %s)', child, nncols, parent, joinon), false, true, '')))[1]::text::bigint as o from fk) z")" || { echo "refused: the foreign-key orphan query failed"; exit 8; }
  [[ "$r" =~ ^[0-9]+\|[0-9]+\|[0-9]+$ ]] || { echo "refused: the foreign-key orphan query returned an unexpected value"; exit 8; }
  echo "foreign_keys=${r%%|*} foreign_keys_with_orphans=$(cut -d'|' -f2 <<<"$r") orphan_rows=${r##*|}"
  gv orphan_rows "${r##*|}" 0
  gv foreign_keys_checked_nonzero "$([ "${r%%|*}" -gt 0 ] && echo yes || echo no)" yes
  fin fk
}
v_roles() {
  local R=kiorly_marketplace_runtime J=kiorly_marketplace_jobs
  g runtime_tables_without_dml "select count(*) filter (where not (has_table_privilege('$R', c.oid, 'SELECT') and has_table_privilege('$R', c.oid, 'INSERT') and has_table_privilege('$R', c.oid, 'UPDATE') and has_table_privilege('$R', c.oid, 'DELETE'))) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and c.relname <> '_prisma_migrations'" 0
  g runtime_tables_with_ddl_like "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and (has_table_privilege('$R', c.oid, 'TRUNCATE') or has_table_privilege('$R', c.oid, 'TRIGGER') or has_table_privilege('$R', c.oid, 'REFERENCES'))" 0
  g ledger_visible_to_runtime_or_jobs "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = '_prisma_migrations' and (has_table_privilege('$R', c.oid, 'SELECT') or has_table_privilege('$J', c.oid, 'SELECT') or has_table_privilege('$R', c.oid, 'INSERT') or has_table_privilege('$J', c.oid, 'INSERT'))" 0
  g jobs_tables_with_dml "select string_agg(c.relname, ' ' order by c.relname) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and (has_table_privilege('$J', c.oid, 'SELECT') or has_table_privilege('$J', c.oid, 'INSERT') or has_table_privilege('$J', c.oid, 'UPDATE') or has_table_privilege('$J', c.oid, 'DELETE'))" "InboxEvent OutboxEvent"
  g jobs_missing_dml "select count(*) filter (where not (has_table_privilege('$J', c.oid, 'SELECT') and has_table_privilege('$J', c.oid, 'INSERT') and has_table_privilege('$J', c.oid, 'UPDATE') and has_table_privilege('$J', c.oid, 'DELETE'))) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('OutboxEvent','InboxEvent')" 0
  g jobs_tables_found "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('OutboxEvent','InboxEvent')" 2
  fin roles
}
drop_scratch() { "$DK" exec -i "$PGC" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $SCR WITH (FORCE)"; }
v_restore() {
  echo "restore_scratch_database=$SCR"
  n="$(dbn "$SCR")" || exit 8; [ "$n" = 0 ] || { echo "refused: scratch database $SCR already exists (never dropped by this document; remove it by hand after review)"; exit 7; }
  need_lock_free
  local free; free="$(free_gib)" || { echo "refused: free disk could not be read"; exit 8; }
  [ "$free" -ge 8 ] || { echo "refused: root disk free ${free} GiB, need 8"; exit 7; }
  take_lock
  local f tgtc scrc t0 t1 t2 dsha
  f="$(mkt)"; tgtc="$(mkt)"; scrc="$(mkt)"
  { pgq_ro "$DB" "$(counts_sql "$LIST")" | sort > "$tgtc"; } || { echo "refused: the target counts cannot be read"; exit 8; }
  t0="$(date -u +%s)"
  "$DK" exec -i "$PGC" pg_dump -U postgres -d "$DB" -Fc --no-owner > "$f"
  dsha="$(sha256sum "$f" | cut -d' ' -f1)"; t1="$(date -u +%s)"
  echo "dump_sha256=$dsha dump_bytes=$(wc -c < "$f" | tr -d ' ') dump_seconds=$((t1 - t0))"
  pgq postgres "create database $SCR" >/dev/null || { echo "refused: the scratch database could not be created (not dropped: this run does not own it)"; exit 7; }
  SCR_MADE=1   # only after the create succeeded: this run owns the scratch database from here on
  "$DK" exec -i "$PGC" pg_restore -U postgres -d "$SCR" --no-owner --no-acl --single-transaction --exit-on-error < "$f"
  t2="$(date -u +%s)"; echo "restore_seconds_including_create=$((t2 - t1))"
  { pgq_ro "$SCR" "$(counts_sql "$LIST")" | sort > "$scrc"; } || { echo "refused: the restored counts cannot be read"; exit 8; }
  gv restored_tables_compared "$(wc -l < "$scrc" | tr -d ' ')" "$LISTED"
  gv restored_tables_differing "$(join -t'|' "$tgtc" "$scrc" | awk -F'|' '$2!=$3{n++} END{print n+0}')" 0
  gv restored_ledger_rows "$(pgq "$SCR" "select count(*) from public._prisma_migrations")" 2
  # drop the scratch database NOW, before any PASS or marker: a drop that fails is a failed run (exit 9), the marker is written only after a successful drop
  if ! drop_scratch; then echo "b2_verify_restore=FAILED (the scratch database $SCR could not be dropped; remove it by hand)"; exit 9; fi
  SCR_MADE=0; echo "scratch_dropped=yes"
  fin restore
  if [ "$FAIL" = 0 ]; then st_put restore-verify.pass "verified_utc=$(date -u +%FT%TZ)" "dump_sha256=$dsha" "tables=$LISTED" "target_counts_sha256=$(sha256sum "$tgtc" | cut -d' ' -f1)"; echo "restore_verify_marker=written"; fi
}
# the scratch database is dropped on every exit path, but ONLY when this run created it (SCR_MADE) and only that fixed name
SCR_MADE=0
on_exit() { if [ "$SCR_MADE" = 1 ]; then drop_scratch && echo "scratch_dropped=yes"; fi; }
case "$V" in
  catalog) v_catalog;; counts) v_counts;; fk) v_fk;; roles) v_roles;; restore) v_restore;;
  all) v_catalog; v_counts; v_fk; v_roles;;
esac
if [ "$FAIL" != 0 ]; then echo "b2_verify=FAIL"; exit 1; fi
if [ "$DRIFT" != 0 ]; then echo "b2_verify=DRIFT (the shared copy is ahead of the target: replay or re-copy under the freeze before the switch)"; exit 20; fi
echo "b2_verify=PASS"
