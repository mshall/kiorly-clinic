A="{{action}}"
case "$A" in dry|apply|outbox-types) ;; *) echo "refused: unknown action"; exit 2;; esac
# B2 step `copy`: copy of the Marketplace-owned tables from the shared database `platform` into the empty, A3-installed `kiorly_marketplace`. DRAFT, INERT, TEST only.
# dry          every guard, plus exact source row counts of the listed tables (names and counts only). Writes nothing.
# apply        ONE consistent snapshot of the listed tables (pg_dump --data-only --serializable-deferrable, listed tables only) restored in ONE transaction (pg_restore --single-transaction --exit-on-error --disable-triggers,
#              as the superuser; triggers are re-enabled by the restore itself and PROVEN enabled afterwards), then sequences realigned, then counts and a counts hash recorded in copy.state. The dump lives in the 0700 per-run directory, removed with it on every exit (success or failure); only its sha256 stays.
# outbox-types read only: the distinct aggregate types and counts of the open rows (no sentAt) of the replicated OutboxEvent in the shared database, so the coordinator can decide the open-row copy (runbook section 6). Copies nothing.
# `platform` is only READ: no statement of this file writes to it; there is no DROP, DELETE or TRUNCATE anywhere. The replicated kernel tables (OutboxEvent, InboxEvent and four more) are NOT copied by B2.
# Guards (any refusal changes nothing): the list pin and the pin of the declared absent-in-source set (lib, exit 6); the target exists; the A3 ledger holds exactly the two committed entries; the installed table set equals list plus replicated six (315);
# every listed table exists in the source EXCEPT the declared set (GrowthTouchQuarantine only: skipped, printed as absent_in_source, recorded in copy.state; any other missing table refuses);
# no listed table is one of the 19 Pay ledger tables; EVERY listed table of the target is empty (non-empty refuses, exit 7: a second copy would duplicate rows); no other session on the target; no Marketplace container up or unreadable;
# no earlier copy.state; 8 GiB free. A probe that cannot run is exit 8.
# Refusals: 2 bad word, 3 database missing, 6 pin, 7 guard, 8 probe could not run, 75 a deploy holds the host lock.
echo "mode=$A target_db=$DB source_db=$SRC listed_tables=$LISTED"
n="$(dbn "$DB")" || exit 8; [ "$n" = 1 ] || { echo "refused: database $DB does not exist"; exit 3; }
n="$(dbn "$SRC")" || exit 8; [ "$n" = 1 ] || { echo "refused: database $SRC does not exist"; exit 3; }
if [ "$A" = outbox-types ]; then
  out="$(pgq_ro "$SRC" "select \"aggregateType\" || '|' || count(*) from public.\"OutboxEvent\" where \"sentAt\" is null group by \"aggregateType\" order by \"aggregateType\"")" || { echo "refused: the open outbox rows cannot be read"; exit 8; }
  echo "open_outbox_aggregate_types (type|rows; open = sentAt is null, UNVERIFIED definition):"; printf '%s\n' "$out"
  echo "b2_copy_outbox_types=LISTED"; exit 0
fi
# ---- guards ----
g ledger_entries_ok "$(ledger_ok_sql)" 2
g ledger_rows "select count(*) from _prisma_migrations" 2
have="$(mkt)"; user_tables "$DB" > "$have" || { echo "refused: the target table list cannot be read"; exit 8; }
gv target_table_set_differences "$(comm -3 "$have" "$EXPECT" | wc -l | tr -d ' ')" 0
srct="$(mkt)"; user_tables "$SRC" > "$srct" || { echo "refused: the source table list cannot be read"; exit 8; }
split_by_source "$srct"
gv listed_tables_missing_in_source_undeclared "$(comm -23 "$MISSING" "$ABSENT_OK" | wc -l | tr -d ' ')" 0
echo "absent_in_source=$(absent_note) copy_tables=$COPYN"
gv listed_tables_that_are_pay_ledger "$(comm -12 "$LIST" "$PAY" | wc -l | tr -d ' ')" 0
gv pay_ledger_tables_in_target "$(comm -12 "$have" "$PAY" | wc -l | tr -d ' ')" 0
g target_listed_tables_with_rows "$(nonempty_sql "$LIST")" 0
g other_sessions_on_target "select count(*) from pg_stat_activity where datname='$DB' and pid <> pg_backend_pid()" 0 postgres
st="$(ctr_status)"; cr=""
case "$st" in absent|exited|created) cr=no;; unreadable) cr="";; *) cr=yes;; esac
gv marketplace_container_running "$cr" no
gv earlier_copy_state "$([ -e "$SW/copy.state" ] && echo present || echo absent)" absent
free="$(free_gib)" || free=""; gv free_gib_at_least_8 "$([ -n "$free" ] && [ "$free" -ge 8 ] && echo yes || { [ -n "$free" ] && echo "no($free)"; })" yes
gv deploy_lock_free "$(lock_word)" yes
if [ "$PBAD" != 0 ]; then echo "b2_copy=REFUSED (a guard probe could not run)"; exit 8; fi
if [ "$BAD" != 0 ]; then echo "b2_copy=REFUSED (a guard failed; nothing was copied)"; exit 7; fi
srcc="$(mkt)"; { pgq_ro "$SRC" "$(counts_sql "$COPYL")" | sort > "$srcc"; } || { echo "refused: the source counts cannot be read"; exit 8; }
total="$(awk -F'|' '{s+=$2} END{print s+0}' "$srcc")"; nz="$(awk -F'|' '$2>0{n++} END{print n+0}' "$srcc")"
echo "source_rows_total=$total source_tables_with_rows=$nz"
if [ "$A" = dry ]; then
  echo "would_dump_tables=$COPYN would_restore_into=$DB would_write=$SW/copy.state"
  echo "b2_copy=DRY_READY"; exit 0
fi
# ---- apply ----
take_lock
args=(); while IFS= read -r t; do args+=(-t "public.\"$t\""); done < "$COPYL"
dump="$(mkt)"; t0="$(pgq "$SRC" "select to_char(clock_timestamp() at time zone 'utc','YYYY-MM-DD HH24:MI:SS.MS')")" || { echo "refused: database clock"; exit 8; }
"$DK" exec -i "$PGC" pg_dump -U postgres -d "$SRC" -Fc --data-only --no-owner --no-acl --serializable-deferrable "${args[@]}" > "$dump"
dsha="$(sha256sum "$dump" | cut -d' ' -f1)"
echo "dump_sha256=$dsha dump_bytes=$(wc -c < "$dump" | tr -d ' ') snapshot_started_utc=$t0"
"$DK" exec -i "$PGC" pg_restore -U postgres -d "$DB" --data-only --single-transaction --exit-on-error --disable-triggers --no-owner < "$dump"
echo "restored=yes (one transaction)"
pgq "$DB" "do \$q\$ declare r record; begin for r in select s.oid::regclass as sq, d.refobjid::regclass as tbl, a.attname as col from pg_class s join pg_depend d on d.objid = s.oid and d.deptype in ('a','i') join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid where s.relkind = 'S' loop execute format('select setval(%L, coalesce((select max(%I) from %s), 0) + 1, false)', r.sq, r.col, r.tbl); end loop; end \$q\$" >/dev/null
echo "sequences_realigned=yes"
tgt="$(mkt)"; { pgq_ro "$DB" "$(counts_sql "$COPYL")" | sort > "$tgt"; } || { echo "b2_copy=FAILED (the target counts cannot be read; run verify)"; exit 4; }
trig="$(pgq "$DB" "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'D'")" || { echo "b2_copy=FAILED (trigger state unreadable; run verify)"; exit 4; }
tsha="$(sha256sum "$tgt" | cut -d' ' -f1)"; ttotal="$(awk -F'|' '{s+=$2} END{print s+0}' "$tgt")"
echo "target_rows_total=$ttotal disabled_triggers_after=$trig"
[ "$trig" = 0 ] || { echo "b2_copy=FAILED (triggers left disabled; stop, do not switch)"; exit 4; }
st_put copy.state "copied_utc=$(date -u +%FT%TZ)" "snapshot_started_utc=$t0" "dump_sha256=$dsha" "tables=$COPYN" "absent_in_source=$(absent_note)" "rows_total=$ttotal" "target_counts_sha256=$tsha"
if [ "$ttotal" = "$total" ]; then echo "rows_equal_to_source_at_dry_read=yes"; else echo "rows_equal_to_source_at_dry_read=no (source moved during the copy or the copy lost rows: run verify)"; fi
echo "b2_copy=APPLIED"
