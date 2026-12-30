# B3 `b3-replay-verify` (Q-834, gap a-5): READ-ONLY proof that the replayed window is identical on both sides, then the marker `replay-verify.pass` that switch-remove-env consumes. DRAFT, INERT, TEST only.
# Runs as `kiorly-test-marketplace-split-switch-remove-env step=replay-verify` (no separate document: the agent-roles permission set stays at 28 names; `mode` is ignored). Loops read on their own descriptor (3) and every inner docker call has stdin from /dev/null, so nothing can swallow a list; every probe fails closed.
# Checks: replay.state present with a table list; container stopped with a readable stop time; per replayed table window row count and row hash equal on kiorly_marketplace and platform; foreign-key orphans of the window rows on platform = 0;
# platform schema-only hash (strip_restrict) equals snapshot.ok source_schema_sha256. The marker verified_utc is written ONLY on PASS and is later than the container stop. Row values are never printed (hashes are compared, not shown).
fails=""
re_snap='^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]$'
chk() { if [ "$2" = PASS ]; then echo "check $1: PASS $3"; else echo "check $1: FAIL $3"; fails="$fails${fails:+,}$1"; fi; }
snap="$(st_get replay.state snapshot_utc)"; list="$(st_get replay.state tables_list)"
if [[ "$snap" =~ $re_snap ]] && [ -n "$list" ] && ! printf '%s' "$list" | grep -qvE '^[A-Za-z0-9_,]+$'; then chk replay_state PASS "(tables_list present)"; else chk replay_state REFUSED "(replay.state missing, without a table list or a snapshot time: apply the replay first)"; snap=""; list=""; fi
cst="$(ctr_status)"; fin="$(insp .State.FinishedAt "$MP")"
case "$cst" in
  exited|dead) if fe="$(epoch "$fin")" && [ "$fe" -gt 0 ]; then chk container_stopped PASS "(status=$cst)"; else chk container_stopped FAIL "(stop time unreadable)"; fi;;
  *) chk container_stopped FAIL "(status=$cst: must be stopped with a readable stop time)";;
esac
cmp_tbl() { # side counts and hashes per table
  local t="$1" cs ct hs ht
  cs="$(pgq "$SRC" "select count(*) from public.\"$t\" where \"updatedAt\" > '$snap'" </dev/null)" || return 2
  ct="$(pgq "$DB" "select count(*) from public.\"$t\" where \"updatedAt\" > '$snap'" </dev/null)" || return 2
  [[ "$cs" =~ ^[0-9]+$ && "$ct" =~ ^[0-9]+$ ]] || return 2
  [ "$cs" = "$ct" ] && [ "$ct" -gt 0 ] || { echo "count_$t source=$cs target=$ct" >> "$cdiff"; return 1; }
  hs="$(pgq "$SRC" "select coalesce(md5(string_agg(t::text, chr(10) order by t::text)), 'EMPTY') from public.\"$t\" t where \"updatedAt\" > '$snap'" </dev/null)" || return 2
  ht="$(pgq "$DB" "select coalesce(md5(string_agg(t::text, chr(10) order by t::text)), 'EMPTY') from public.\"$t\" t where \"updatedAt\" > '$snap'" </dev/null)" || return 2
  [ -n "$hs" ] && [ "$hs" = "$ht" ] || { echo "hash_$t" >> "$hdiff"; return 1; }
  return 0
}
n=0
if [ -n "$list" ]; then
  cdiff="$(mkt)"; hdiff="$(mkt)"; : > "$cdiff"; : > "$hdiff"; perr=0; inlist=""
  for t in $(printf '%s' "$list" | tr ',' ' '); do
    n=$((n+1)); inlist="$inlist${inlist:+,}'$t'"
    cmp_tbl "$t" || { [ $? = 2 ] && perr=1; }
  done
  if [ "$perr" != 0 ]; then chk row_count FAIL "(a count or hash could not be read)"; chk row_hash FAIL "(a count or hash could not be read)"
  else
    if [ -s "$cdiff" ] && grep -q '^count_' "$cdiff"; then chk row_count FAIL "($(tr '\n' ' ' < "$cdiff"))"; else chk row_count PASS "(window rows equal on both sides for $n tables)"; fi
    if [ -s "$hdiff" ]; then chk row_hash FAIL "($(tr '\n' ' ' < "$hdiff"))"; else chk row_hash PASS "(row hashes equal)"; fi
  fi
  stmts="$(pgq "$SRC" "select format('select count(*) from public.%I c where c.\"updatedAt\" > ''$snap'' and %s and not exists (select 1 from public.%I p where %s)', cc.relname, (select string_agg(format('c.%I is not null', a.attname), ' and ' order by k.o) from unnest(con.conkey) with ordinality as k(n, o) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n), pc.relname, (select string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' and ' order by k.o) from unnest(con.conkey, con.confkey) with ordinality as k(cn, pn, o) join pg_attribute ca on ca.attrelid = con.conrelid and ca.attnum = k.cn join pg_attribute pa on pa.attrelid = con.confrelid and pa.attnum = k.pn)) from pg_constraint con join pg_class cc on cc.oid = con.conrelid join pg_class pc on pc.oid = con.confrelid where con.contype = 'f' and con.connamespace = 'public'::regnamespace and cc.relname in ($inlist)" </dev/null)" && orph=0 && ok=1 || { ok=0; orph=0; }
  nexp="$(pgq "$SRC" "select count(*) from pg_constraint con join pg_class cc on cc.oid = con.conrelid where con.contype = 'f' and con.connamespace = 'public'::regnamespace and cc.relname in ($inlist)" </dev/null)" || ok=0
  [[ "$nexp" =~ ^[0-9]+$ ]] || ok=0; nran=0
  if [ "$ok" = 1 ]; then
    while IFS= read -r s <&3; do [ -n "$s" ] || continue
      c="$(pgq "$SRC" "$s" </dev/null)" && [[ "$c" =~ ^[0-9]+$ ]] || { ok=0; break; }
      orph=$((orph+c)); nran=$((nran+1))
    done 3<<< "$stmts"
    [ "$ok" = 1 ] && [ "$nran" = "$nexp" ] || ok=0
  fi
  if [ "$ok" != 1 ]; then chk fk_orphans FAIL "(the foreign-key check could not be read)"; elif [ "$orph" = 0 ]; then chk fk_orphans PASS "(0 orphans among replayed rows)"; else chk fk_orphans FAIL "(orphan_rows=$orph)"; fi
else
  chk row_count FAIL "(no table list)"; chk row_hash FAIL "(no table list)"; chk fk_orphans FAIL "(no table list)"
fi
want="$(st_get snapshot.ok source_schema_sha256)"
got="$("$DK" exec -i "$PGC" pg_dump -U postgres -d "$SRC" --schema-only --no-owner </dev/null | strip_restrict | sha256sum | awk '{print $1}')" || got=""
if [ -n "$want" ] && [ -n "$got" ] && [ "$got" = "$want" ]; then chk schema_hash PASS "(platform schema equals the pre-switch hash)"; else chk schema_hash FAIL "(platform schema hash differs from snapshot.ok or cannot be read)"; fi
if [ -n "$fails" ]; then echo "b3_replay_verify=FAIL blockers=$fails"; exit 1; fi
st_put replay-verify.pass "verified_utc=$(date -u '+%Y-%m-%d %H:%M:%S')" "tables=$n" "snapshot_utc=$snap"
echo "next: kiorly-test-marketplace-split-switch-remove-env mode=dry"
echo "b3_replay_verify=PASS tables=$n"
