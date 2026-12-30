M="{{mode}}"
case "$M" in dry|apply) ;; *) echo "refused: unknown mode"; exit 2;; esac
# B3 `b3-replay` (Q-834, gap a-5; spec B3_REPLAY_AND_REPLAY_VERIFY_PROCEDURE): copy the rows the dormant container wrote on kiorly_marketplace AFTER write-env back into the shared copy `platform`. DRAFT, INERT, TEST only.
# Window = rows of the Marketplace tables with updatedAt later than snapshot.ok verified_utc. FAIL CLOSED: a table without updatedAt (RP-2, and deletes) makes the replay REFUSED, never a silent skip.
# ONE transaction on `platform` (psql -1), staged by COPY, upsert by primary key (on conflict do update), NO delete, truncate or drop. Row values travel only through a 0600 temp file and stdin; names and counts only are printed.
# Exit codes: 2 unknown mode or not the TEST host, 7 disk, 8 container up or unreadable, 9 no usable snapshot, 10 shared copy not quiet, 11 state or table refusal, 75 deploy running, 4 write failed (nothing committed).
# Runs as `kiorly-test-marketplace-split-switch-remove-env step=replay mode=dry|apply` (no separate document: the agent-roles permission set stays at 28 names). Every loop reads its list on its OWN descriptor (3) and every inner docker call has stdin from /dev/null, so a stdin-reading command can never swallow the list.
# apply writes replay.state (consumed by b3-replay-verify). dry changes nothing. Open: R-B2-2 (outbox rows open on both sides) and RP-1 (real PostgreSQL test) stay open; see the procedure.
echo "mode=$M marketplace_container=$(ctr_status) target_db=$DB shared_db=$SRC"
fails=""; code=0
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: REFUSED $3"; fails="$fails${fails:+,}$1"; [ "$code" != 0 ] || code="$4"; fi; }
re_snap='^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]$'
wr="$(st_get env.state written_utc)"; we=""
if [ -z "$wr" ]; then chk env_state REFUSED "(no env.state: it cannot be shown that the container ran on the file)" 11
elif ! we="$(epoch "$wr")" || [ "$we" -le 0 ]; then chk env_state REFUSED "(env.state written_utc is unreadable)" 11
else chk env_state PASS "(written_utc present)"; fi
# is a replay needed at all? only if the container started after the file was written
cst="$(ctr_status)"; need=unknown
if [ -n "$we" ] && [ "$we" -gt 0 ]; then case "$cst" in
  running|restarting|paused) need=unknown;;
  created) need=no;;
  exited|dead) started="$(insp .State.StartedAt "$MP")"; fin="$(insp .State.FinishedAt "$MP")"
    if ! se="$(epoch "$started")" || [ "$se" -le 0 ] || ! fe="$(epoch "$fin")" || [ "$fe" -le 0 ] || [ "$fe" -lt "$se" ]; then need=unknown
    elif [ "$se" -gt "$we" ]; then need=yes; else need=no; fi;;
  *) need=unknown;;
esac; fi
if [ "$need" = no ]; then echo "check replay_needed: PASS (the container has not run since the file was written)"; echo "b3_replay=NOTHING_TO_DO"; exit 0; fi
if ctr_up; then chk container_stopped REFUSED "(status=$cst: stop it first)" 8
elif [ "$cst" = unreadable ]; then chk container_stopped REFUSED "(status unreadable)" 8
else chk container_stopped PASS "(status=$cst)"; fi
if [ "$need" = unknown ] && ! ctr_up && [ "$cst" != unreadable ]; then chk replay_needed REFUSED "(the container start or stop time, or the container itself, cannot be read: it cannot be shown whether it ran on the file; owner decision needed)" 11; else [ "$need" != yes ] || chk replay_needed PASS "(ran after the write)"; fi
snap="$(st_get snapshot.ok verified_utc)"
if [[ "$snap" =~ $re_snap ]] && se2="$(epoch "$snap")" && [ "$se2" -gt 0 ]; then chk snapshot_present PASS "(verified_utc=$snap)"; else chk snapshot_present REFUSED "(snapshot.ok or its verified_utc is missing or unreadable)" 9; snap=""; fi
if lock_free; then chk no_deploy_running PASS ""; else chk no_deploy_running REFUSED "(host lock held)" 75; fi
dk="$(df -Pk / 2>/dev/null | awk 'NR==2{print $4}')"
if [[ "$dk" =~ ^[0-9]+$ ]] && [ "$dk" -gt 8388608 ]; then chk disk_free_root_gib PASS "(free_gib=$((dk / 1048576)))"; else chk disk_free_root_gib REFUSED "(needs more than 8 GiB or unreadable)" 7; fi
w1=""; w2=""
if ! w1="$(src_watermark)"; then chk shared_copy_quiet REFUSED "(watermark read failed)" 10
elif sleep 10 && ! w2="$(src_watermark)"; then chk shared_copy_quiet REFUSED "(second watermark read failed)" 10
elif [ "$w1" = "$w2" ]; then chk shared_copy_quiet PASS "(watermark unchanged over 10 s)"
else chk shared_copy_quiet REFUSED "(watermark moved: a writer is active on the shared copy)" 10; fi
# table coverage: every table of the target must carry updatedAt, else the window cannot be found (RP-2)
alltbl="$(pgq "$DB" "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' and table_name <> '_prisma_migrations' order by 1" </dev/null | sort)" || alltbl=""
updtbl="$(mp_tables | sort)" || updtbl=""
tables=0; rows=0; refused=0; list=""; sql="$(mkt)"; : > "$sql"
if [ -z "$alltbl" ] || [ -z "$updtbl" ]; then chk updated_at_coverage REFUSED "(the table list cannot be read)" 11; refused=1
elif printf '%s\n%s\n' "$alltbl" "$updtbl" | grep -qvE '^[A-Za-z0-9_]+$'; then chk table_names_safe REFUSED "(a catalog table name has an unexpected shape)" 11
else
  missing="$(comm -23 <(printf '%s\n' "$alltbl") <(printf '%s\n' "$updtbl") | tr '\n' ' ')"
  refused="$(printf '%s' "$missing" | wc -w | tr -d ' ')"
  if [ "$refused" != 0 ]; then chk updated_at_coverage REFUSED "(no updatedAt, window not detectable: ${missing% })" 11; else chk updated_at_coverage PASS "(all $(printf '%s\n' "$alltbl" | wc -l | tr -d ' ') tables carry updatedAt)"; fi
  if [ -n "$snap" ]; then
    pkbad=""
    for t in $updtbl; do
      n="$(pgq "$DB" "select count(*) from public.\"$t\" where \"updatedAt\" > '$snap'" </dev/null)" || { chk window_count REFUSED "(count unreadable for $t)" 11; continue; }
      [[ "$n" =~ ^[0-9]+$ ]] || { chk window_count REFUSED "(count unreadable for $t)" 11; continue; }
      [ "$n" -gt 0 ] || continue
      pk="$(pgq "$DB" "select string_agg(quote_ident(a.attname), ',' order by k.o) from pg_index i cross join lateral unnest(i.indkey) with ordinality as k(num, o) join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.num where i.indisprimary and i.indrelid = 'public.\"$t\"'::regclass" </dev/null)" || pk=""
      if [ -z "$pk" ]; then pkbad="$pkbad $t"; continue; fi
      tables=$((tables+1)); rows=$((rows+n)); list="$list${list:+,}$t"; echo "$t $n $pk" >> "$sql"
    done
    if [ -n "$pkbad" ]; then chk primary_key_present REFUSED "(changed table without a primary key:$pkbad)" 11; else chk primary_key_present PASS ""; fi
  fi
fi
echo "window tables=$tables rows=$rows since=${snap:-unknown}"
if [ "$M" = dry ]; then
  if [ -n "$fails" ]; then echo "b3_replay=DRY_NOT_READY blockers=$fails refused_tables=$refused"; exit 1; fi
  echo "b3_replay=DRY_READY tables=$tables rows_to_replay=$rows refused_tables=$refused"; exit 0
fi
[ -z "$fails" ] || { echo "b3_replay=REFUSED blockers=$fails"; exit "$code"; }
take_lock
# stage every table's window rows into ONE session file: COPY into a temp copy of the table, then upsert by primary key. Counted rows must equal copied rows, else nothing is written.
ses="$(mkt)"; i=0
while read -r t n pk <&3; do
  cols="$(pgq "$DB" "select string_agg(quote_ident(a.attname), ',' order by a.attnum) from pg_attribute a where a.attrelid = 'public.\"$t\"'::regclass and a.attnum > 0 and not a.attisdropped" </dev/null)" || { echo "b3_replay=FAILED (column list unreadable for $t; nothing written)"; exit 4; }
  data="$(mkt)"
  pgq "$DB" "copy (select * from public.\"$t\" where \"updatedAt\" > '$snap') to stdout" </dev/null > "$data" || { echo "b3_replay=FAILED (read failed for $t; nothing written)"; exit 4; }
  got="$(wc -l < "$data" | tr -d ' ')"
  [ "$got" = "$n" ] || { echo "b3_replay=FAILED (copied $got rows for $t, counted $n; nothing written)"; exit 4; }
  i=$((i+1)); stg="_rp_s$i"
  upd="$(printf '%s' "$cols" | tr ',' '\n' | grep -vxF -f <(printf '%s' "$pk" | tr ',' '\n') | awk 'NF{printf "%s%s = excluded.%s", (c++?", ":""), $0, $0}')"
  { echo "create temp table $stg (like public.\"$t\" including defaults) on commit drop;"
    echo "copy $stg ($cols) from stdin;"; cat "$data"; echo '\.'
    if [ -n "$upd" ]; then echo "insert into public.\"$t\" ($cols) select $cols from $stg on conflict ($pk) do update set $upd;"
    else echo "insert into public.\"$t\" ($cols) select $cols from $stg on conflict ($pk) do nothing;"; fi
  } >> "$ses"
done 3< "$sql"
[ "$i" = "$tables" ] || { echo "b3_replay=FAILED (staged $i of $tables tables; nothing written)"; exit 4; }
if ! "$DK" exec -i "$PGC" psql -U postgres -d "$SRC" -X -q -1 -v ON_ERROR_STOP=1 < "$ses" >/dev/null; then echo "b3_replay=FAILED (the write transaction failed and was rolled back; nothing committed)"; exit 4; fi
st_put replay.state "replayed_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "snapshot_utc=$snap" "tables_list=$list" "tables=$tables" "rows=$rows"
echo "next: kiorly-test-marketplace-split-b3-replay-verify"
echo "b3_replay=APPLIED tables=$tables rows=$rows"
