M="{{mode}}"; C="{{confirmTarget}}"; N="{{rows}}"
case "$M" in plan|apply|reverse|verify|seed|unseed) ;; *) echo "refused: unknown mode"; exit 2;; esac
case "$C" in platform|none) ;; *) echo "refused: unknown confirmTarget"; exit 2;; esac
[[ "$N" =~ ^[0-9]{1,3}$ ]] && [ "$N" -ge 1 ] && [ "$N" -le 500 ] || { echo "refused: rows must be 1 to 500"; exit 2; }
case "$M" in apply|reverse|seed|unseed) [ "$C" = platform ] || { echo "refused: $M needs confirmTarget=platform"; exit 2; };; esac
# W566 `p5a` (P5, 26 Dec 2026, TEST only): the REVERSIBLE first step of the VerticalBooking contract in the MARKETPLACE database, plus its checks and its reverse. The target database is DERIVED from the running Marketplace
# container (its DATABASE_URL): before B3 the Marketplace runs in the shared `kx-test-platform-api-1` container on `platform`; after B3 it runs in the dedicated `kx-test-platform-marketplace-1` container on `kiorly_marketplace`.
# There is no hard-coded database name; if the dedicated container exists but has no usable database name, it never falls back to `platform`. It never drops, truncates, deletes or updates a
# business row. The ONE structural statement is `ALTER TABLE public."VerticalBooking" RENAME TO "VerticalBooking_p5_retired"` (apply) and the exact opposite (reverse); both run in ONE transaction that also proves, before the commit,
# that the row count and the row-content hash are equal before and after (otherwise the transaction rolls back and nothing changed). Indexes, the primary key, grants and the owner follow the table; their names are NOT changed.
#   plan     READ ONLY. State (ACTIVE or QUARANTINED), the dependency checks (views, foreign keys both ways, triggers, policies, publications, inheritance, owned sequences, extended statistics, rules, functions and views whose text names the table),
#            the shared-database guard (the Provider must NOT run on the Marketplace database), the owner table in `kiorly_provider`, the host deploy lock, the exact SQL that apply would run.
#   apply    plan checks (any failed check refuses), host deploy lock HELD, baseline recorded (count, hash, catalog fingerprint, grants hash), rename inside the equality-proving transaction, then the same facts again from a second session. Measures seconds.
#   reverse  state QUARANTINED required; rename back inside the same kind of transaction; equality with the recorded baseline; counts the `relation "VerticalBooking" does not exist` lines the database logged since apply (hidden-reader evidence, V10).
#   verify   READ ONLY. State, equality with the recorded baseline, database log lines naming the missing relation since apply.
#   seed     ACTIVE only. `rows` (1 to 500) identical SYNTHETIC rows, ids `p5a-drill-<n>`, into the Marketplace table AND the owner table (so parity is not vacuous); refuses when any `p5a-drill-` row exists. unseed removes exactly those ids from both
#            (the only DELETE in this document) and proves the table is back to its pre-seed hash.
# Nothing here reads or prints a row value: only names, counts, hashes (md5, 8 hex shown), words and seconds. Refusals: 2 bad input or not TEST, 3 a precondition failed, 5 not on the TEST host topology, 75 a deploy holds the host lock.
# Test hooks (environment variables, defaults are the real TEST host values): KX_P5A_STATE KX_P5A_NOSLEEP (and the hooks of the library, which provide eff_db).
set +e
DBO=kiorly_provider; TA='VerticalBooking'; TQ='VerticalBooking_p5_retired'; PFX='p5a-drill-'; MAXROWS=1000000
STD="${KX_P5A_STATE:-/var/lib/kx-p5a}"; STF="$STD/p5a.state"
MKT_API=kx-test-platform-api-1
MKT_NEW=kx-test-platform-marketplace-1
q()  { pgq "$DBM" "$1"; }
qo() { pgq "$DBO" "$1"; }
pgs() { local db="$1"; shift; "$DK" exec -i "$PGC" psql -U postgres -d "$db" -X -A -t -v ON_ERROR_STOP=1 "$@" -f -; }
h8() { printf '%s' "$1" | cut -c1-8; }
nowms() { date +%s.%N; }
secs() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.3f", b-a}'; }
sget() { [ -r "$STF" ] && sed -n "s/^$1=//p" "$STF" | tail -1 || true; }
sput() { # key=value ... : merge into the state file (atomic, 0600)
  mkdir -p "$STD"; chmod 700 "$STD"; local tmp="$STF.new" kv k; ( umask 077; { [ -r "$STF" ] && cat "$STF"; true; } > "$tmp"
    for kv in "$@"; do k="${kv%%=*}"; grep -v "^$k=" "$tmp" > "$tmp.2" || true; printf '%s\n' "$kv" >> "$tmp.2"; mv "$tmp.2" "$tmp"; done; mv "$tmp" "$STF" ); }
state_of() { local a b; a="$(q "select to_regclass('public.\"$TA\"') is not null")"; b="$(q "select to_regclass('public.\"$TQ\"') is not null")"
  case "$a/$b" in t/f) echo ACTIVE;; f/t) echo QUARANTINED;; t/t) echo BOTH;; f/f) echo NONE;; *) echo UNKNOWN;; esac; }
rel_of() { case "$1" in ACTIVE) echo "$TA";; QUARANTINED) echo "$TQ";; *) echo "";; esac; }
snap() { # db rel -> "<count> <md5>" over every column of every row (ordered by id); nothing else leaves the database
  pgq "$1" "select count(*) || ' ' || coalesce(md5(string_agg(md5(t::text), ',' order by t.\"id\")), 'empty') from public.\"$2\" t"; }
catfp() { # db rel -> md5 over columns, normalised index and constraint definitions, owner, grants, relkind, options
  pgs "$1" -v "rel=$2" <<'SQL'
with t as (select c.oid, c.relacl::text acl, c.relkind, c.reloptions::text opts, pg_get_userbyid(c.relowner) own from pg_class c where c.oid = to_regclass(format('public.%I', :'rel')))
select md5(concat_ws('#', t.relkind, t.own, coalesce(t.acl, ''), coalesce(t.opts, ''),
  (select string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull || ':' || coalesce(pg_get_expr(d.adbin, d.adrelid), ''), ',' order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped),
  (select string_agg(replace(pg_get_indexdef(i.indexrelid), ' ON public.' || quote_ident(:'rel') || ' ', ' ON public.T '), ',' order by i.indexrelid::regclass::text) from pg_index i where i.indrelid = t.oid),
  (select string_agg(conname || ':' || pg_get_constraintdef(oid), ',' order by conname) from pg_constraint where conrelid = t.oid)))
from t;
SQL
}
grants8() { q "select coalesce(md5(relacl::text || pg_get_userbyid(relowner)), 'none') from pg_class where oid = to_regclass('public.\"$1\"')" | cut -c1-8; }
stats() { # seq_scan idx_scan ins upd del of the relation (by oid, so a rename keeps the counters)
  q "select coalesce(seq_scan,0) || ' ' || coalesce(idx_scan,0) || ' ' || n_tup_ins || ' ' || n_tup_upd || ' ' || n_tup_del from pg_stat_user_tables where relid = to_regclass('public.\"$1\"')"; }
dblog_missing() { # lines the database logged since $1 (UTC 'YYYY-MM-DD HH:MM:SS') that name the missing legacy relation
  local since="$1"; [ -n "$since" ] || { echo 0; return; }
  "$DK" logs --since "${since/ /T}Z" "$PGC" 2>&1 | grep -c "relation \"$TA\" does not exist" || true; }
declare -A F
facts() { # db rel -> F[key]=value
  local k v line; F=()
  while IFS= read -r line; do k="${line%%=*}"; v="${line#*=}"; [ -n "$k" ] && F[$k]="$v"; done < <(pgs "$1" -v "rel=$2" <<'SQL'
with t as (select to_regclass(format('public.%I', :'rel'))::oid as oid)
select 'relkind=' || (select relkind::text from pg_class where oid = t.oid) from t
union all select 'views=' || (select count(*) from pg_depend d join pg_rewrite r on r.oid = d.objid where d.classid = 'pg_rewrite'::regclass and d.refobjid = t.oid and r.ev_class <> t.oid) from t
union all select 'fk_out=' || (select count(*) from pg_constraint where contype = 'f' and conrelid = t.oid) from t
union all select 'fk_in=' || (select count(*) from pg_constraint where contype = 'f' and confrelid = t.oid) from t
union all select 'triggers=' || (select count(*) from pg_trigger where tgrelid = t.oid and not tgisinternal) from t
union all select 'policies=' || (select count(*) from pg_policy where polrelid = t.oid) from t
union all select 'rls=' || (select relrowsecurity::int from pg_class where oid = t.oid) from t
union all select 'publications=' || ((select count(*) from pg_publication_rel where prrelid = t.oid) + (select count(*) from pg_publication where puballtables)) from t
union all select 'inherits=' || (select count(*) from pg_inherits where inhrelid = t.oid or inhparent = t.oid) from t
union all select 'owned_sequences=' || (select count(*) from pg_depend d join pg_class s on s.oid = d.objid and s.relkind = 'S' where d.refobjid = t.oid and d.deptype in ('a', 'i')) from t
union all select 'stat_objects=' || (select count(*) from pg_statistic_ext where stxrelid = t.oid) from t
union all select 'rules=' || (select count(*) from pg_rewrite where ev_class = t.oid) from t
union all select 'func_refs=' || (select count(*) from pg_proc p where p.pronamespace not in ('pg_catalog'::regnamespace, 'information_schema'::regnamespace) and p.prosrc like '%VerticalBooking%') from t
union all select 'view_text_refs=' || ((select count(*) from pg_views where schemaname not in ('pg_catalog', 'information_schema') and definition like '%VerticalBooking%') + (select count(*) from pg_matviews where definition like '%VerticalBooking%')) from t
union all select 'columns=' || (select count(*) from pg_attribute where attrelid = t.oid and attnum > 0 and not attisdropped) from t
union all select 'indexes=' || (select count(*) from pg_index where indrelid = t.oid) from t
union all select 'event_triggers=' || (select count(*) from pg_event_trigger) from t
union all select 'other_sessions_naming_it=' || (select count(*) from pg_stat_activity where pid <> pg_backend_pid() and datname = current_database() and query like '%VerticalBooking%') from t
union all select 'server_major=' || (select setting from pg_settings where name = 'server_version_num') from t;
SQL
  ); }
CHK_FAIL=0
need0() { local key="$1" name="$2"; local v="${F[$key]:-missing}"; if [ "$v" = 0 ]; then row "$name" PASS "$key=0"; else row "$name" FAIL "$key=$v (must be 0)"; fi; }

# ---------- the shared checks: state, topology, dependencies ----------
LOCKING=no; case "$M" in apply|reverse|seed|unseed) LOCKING=yes; take_lock;; esac
# Q-322 / C5 R2: DBM follows the Marketplace service, never a constant. Before B3 the Marketplace runs in the shared API container on platform; after B3 it runs in the dedicated
# `platform-marketplace` container (marketplacesplit-switch-lib.sh: MP) on kiorly_marketplace. Prefer the dedicated container whenever it exists, so a stopped/broken post-B3 container is a refusal, never a silent fallback to platform.
new_st="$("$DK" inspect -f "$GT.State.Status$GE" "$MKT_NEW" 2>/dev/null || true)"
if [ -n "$new_st" ]; then MKT="$MKT_NEW"; else MKT="$MKT_API"; fi
market_db="$(eff_db "$MKT" | sed -n 's/.*database=\([^ ]*\).*/\1/p')"
if [ -z "$market_db" ]; then echo "p5a_$M=REFUSED marketplace_database=unknown (container $MKT is not running or has no DATABASE_URL; the target is derived from it, there is no default)"; exit 3; fi
case "$market_db" in platform|kiorly_marketplace) ;; *) echo "p5a_$M=REFUSED marketplace_database=$market_db (not in the allowlist platform|kiorly_marketplace)"; exit 3;; esac
if [ "$MKT" = "$MKT_NEW" ] && [ "$market_db" != "kiorly_marketplace" ]; then echo "p5a_$M=REFUSED marketplace_database=$market_db (the dedicated Marketplace container $MKT_NEW must target kiorly_marketplace)"; exit 3; fi
if [ "$MKT" = "$MKT_API" ] && [ "$market_db" != "platform" ]; then echo "p5a_$M=REFUSED marketplace_database=$market_db (before B3 the shared API container $MKT_API must target platform)"; exit 3; fi
DBM="$market_db"
echo "p5a mode=$M provider=$(ctr_status) marketplace=$("$DK" inspect -f "$GT.State.Status$GE" "$MKT" 2>/dev/null || echo missing)"
ST="$(state_of)"; REL="$(rel_of "$ST")"
case "$ST" in ACTIVE|QUARANTINED) row table_state INFO "$ST ($REL)";; *) row table_state FAIL "$ST (exactly one of the two names must exist)";; esac
if [ -z "$REL" ]; then echo "p5a_$M=REFUSED rows=$NT failed=$NF blockers=$BLOCK (nothing changed)"; exit 3; fi
echo "state_before=$ST"

provider_db="$(eff_db "$PROVIDER" | sed -n 's/.*database=\([^ ]*\).*/\1/p')"
if [ -n "$provider_db" ] && [ "$provider_db" != "$DBM" ]; then row provider_not_on_marketplace_db PASS "provider_database=$provider_db marketplace_database=${market_db:-unknown}"
else row provider_not_on_marketplace_db FAIL "provider_database=${provider_db:-unknown} (the table is the owner's table when the Provider runs on $DBM, or the Provider is not running: it must run on another database)"; fi
[ "$provider_db" = "$DBO" ] && row provider_on_owner_database PASS "$DBO" || row provider_on_owner_database FAIL "provider_database=${provider_db:-unknown} want $DBO"
# C5 R8 (Q-410): the database derived from the running Marketplace container must equal the typed confirmTarget, and a read-only session on it must answer with the same name
# within a hard timeout (TERM after SEEN_S seconds, KILL 2 seconds later). Empty, error, timeout or another name is FAIL unknown, never PASS; confirmTarget=none is INFO (not counted).
# A FAIL is counted: plan is NOT_READY and apply, seed and unseed are REFUSED (exit 3, nothing changed); reverse and verify show it as information (the reset below).
SEEN_S=8
target_row() { # words only: the session answer is compared, never printed
  local seen="" rc=0 why=""
  if [ -n "$market_db" ]; then seen="$(timeout -k 2 "$SEEN_S" "$DK" exec "$PGC" psql -U postgres -d "$DBM" -X -A -t -v ON_ERROR_STOP=1 -c 'select current_database()' </dev/null 2>/dev/null)"; rc=$?; fi
  if [ -z "$market_db" ]; then why=derived-empty
  elif [ "$rc" = 124 ] || [ "$rc" = 137 ]; then why=timeout
  elif [ "$rc" != 0 ]; then why=session-error
  elif [ -z "$seen" ]; then why=session-empty
  elif [ "$seen" != "$market_db" ]; then why=session-mismatch; fi
  if [ -n "$why" ]; then row marketplace_on_target_database FAIL "unknown want=$C reason=$why"
  elif [ "$C" = none ]; then row marketplace_on_target_database INFO "unconfirmed $market_db"
  elif [ "$market_db" = "$C" ]; then row marketplace_on_target_database PASS "$market_db"
  else row marketplace_on_target_database FAIL "$market_db want=$C reason=wrong-database"; fi
}
target_row
owner_cols="$(qo "select count(*) from information_schema.columns where table_schema = 'public' and table_name = '$TA'")"
owner_rows="$(qo "select count(*) from public.\"$TA\"" 2>/dev/null)"
if [ "$owner_cols" = 20 ] && [ -n "$owner_rows" ]; then row owner_table_present PASS "$DBO columns=20 rows=$owner_rows"; else row owner_table_present FAIL "$DBO columns=${owner_cols:-0} rows=${owner_rows:-none}"; fi
facts "$DBM" "$REL"
[ "${F[relkind]:-}" = r ] && row ordinary_table PASS "relkind=r columns=${F[columns]:-?} indexes=${F[indexes]:-?}" || row ordinary_table FAIL "relkind=${F[relkind]:-?}"
need0 views dep_views_and_matviews; need0 fk_out dep_foreign_keys_out; need0 fk_in dep_foreign_keys_in; need0 triggers dep_triggers; need0 policies dep_policies; need0 rls dep_row_level_security
need0 publications dep_publications; need0 inherits dep_inheritance; need0 owned_sequences dep_owned_sequences; need0 stat_objects dep_extended_statistics; need0 rules dep_rules
need0 func_refs dep_functions_naming_it; need0 view_text_refs dep_view_text_naming_it
row info_event_triggers INFO "event_triggers=${F[event_triggers]:-?} other_sessions_naming_it=${F[other_sessions_naming_it]:-?} server_version_num=${F[server_major]:-?}"
BEFORE="$(snap "$DBM" "$REL")"; FP0="$(catfp "$DBM" "$REL")"; G0="$(grants8 "$REL")"; S0="$(stats "$REL")"
cnt0="${BEFORE%% *}"; hash0="${BEFORE#* }"
if [ "${cnt0:-x}" -le "$MAXROWS" ] 2>/dev/null; then row row_cap PASS "rows=$cnt0 cap=$MAXROWS"; else row row_cap FAIL "rows=${cnt0:-?} cap=$MAXROWS (this document is sized for TEST)"; fi
row facts INFO "rows=$cnt0 hash=$(h8 "$hash0") catalog=$(h8 "$FP0") grants=$G0 counters=[$S0]"
legacy="$(q "select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in ('RegistryFacility', 'BookingIntent')")"
row info_legacy_provider_tables INFO "count=$legacy (stale copies of Provider tables that stay in the legacy database after the switch: the Provider switch rollback R1 to R7 needs the quarantined table back, run reverse first)"
if [ "$LOCKING" = yes ]; then row host_deploy_lock_held PASS "taken for the whole run"; elif lock_free; then row host_deploy_lock_free PASS "no deploy is running"; else row host_deploy_lock_free FAIL "a deploy holds the host lock"; fi
ST0_UTC="$(dbnow)"
# reverse and verify are never blocked by the topology or dependency rows (they are the way back and a read): those rows stay visible, as information
case "$M" in reverse|verify) echo "note: the rows above are information in $M (the way back and a read are never refused by them); only the rows below count"; NF=0; BLOCK="";; esac

# ---------- per mode ----------
rename_sql() { # from to : equality is proved INSIDE the transaction, the commit never happens on a difference
cat <<SQL
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
create temp table _p5a_b on commit drop as select count(*)::bigint c, coalesce(md5(string_agg(md5(t::text), ',' order by t."id")), 'empty') h from public."$1" t;
alter table public."$1" rename to "$2";
do \$do\$
declare c1 bigint; h1 text; b record;
begin
  select * into b from _p5a_b;
  if to_regclass('public."$2"') is null then raise exception 'p5a: the new name is missing'; end if;
  select count(*), coalesce(md5(string_agg(md5(t::text), ',' order by t."id")), 'empty') into c1, h1 from public."$2" t;
  if c1 <> b.c or h1 <> b.h then raise exception 'p5a: equality failed (rows % vs %)', c1, b.c; end if;
  if to_regclass('public."$1"') is not null then raise exception 'p5a: the old name is still present'; end if;
end \$do\$;
commit;
SQL
}
finish() { # name
  if [ "$NF" -eq 0 ]; then echo "$1=PASS rows=$NT failed=0"; exit 0; fi
  echo "$1=FAIL rows=$NT failed=$NF blockers=$BLOCK"; exit 1; }
do_rename() { # from to expected_state_after
  local t0 t1 out rc A B fp g
  t0="$(nowms)"; out="$(rename_sql "$1" "$2" | pgs "$DBM" 2>&1)"; rc=$?; t1="$(nowms)"
  if [ "$rc" != 0 ]; then row rename_transaction FAIL "rolled back, nothing changed: $(printf '%s' "$out" | tr '\n' ' ' | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-160)"; return 1; fi
  row rename_transaction PASS "seconds=$(secs "$t0" "$t1") (count and content hash proved equal before the commit)"
  RENAME_S="$(secs "$t0" "$t1")"
  local after; ST1="$(state_of)"; [ "$ST1" = "$3" ] && row state_after PASS "$ST1" || row state_after FAIL "$ST1 want $3"
  A="$(snap "$DBM" "$2")"; [ "$A" = "$BEFORE" ] && row equal_count_and_hash_after PASS "rows=${A%% *} hash=$(h8 "${A#* }") (second session)" || row equal_count_and_hash_after FAIL "before=[$cnt0 $(h8 "$hash0")] after=[${A%% *} $(h8 "${A#* }")]"
  fp="$(catfp "$DBM" "$2")"; [ "$fp" = "$FP0" ] && row equal_catalog_after PASS "catalog=$(h8 "$fp") columns, index and constraint definitions, owner, grants" || row equal_catalog_after FAIL "before=$(h8 "$FP0") after=$(h8 "$fp")"
  g="$(grants8 "$2")"; [ "$g" = "$G0" ] && row equal_grants_after PASS "grants=$g" || row equal_grants_after FAIL "before=$G0 after=$g"
  return 0
}
case "$M" in
plan)
  echo "would_run_apply: (one transaction) lock_timeout 5s, statement_timeout 60s, count and hash before, ALTER TABLE public.\"$TA\" RENAME TO \"$TQ\", count and hash after, raise on any difference, commit"
  echo "would_run_reverse: the same with the two names swapped"
  [ "$ST" = ACTIVE ] && row can_apply INFO "yes when every row above is PASS" || row can_apply INFO "no: the table is already quarantined (reverse is the next step)"
  b="$NF"; [ "$b" -eq 0 ] && echo "p5a_plan=READY rows=$NT failed=0" || echo "p5a_plan=NOT_READY rows=$NT failed=$NF blockers=$BLOCK"
  exit 0 ;;
verify)
  b8="$(sget baseline_hash)"; bc="$(sget baseline_count)"; bf="$(sget baseline_catalog)"; au="$(sget applied_utc)"
  if [ -n "$bc" ]; then
    [ "$cnt0 $hash0" = "$bc $b8" ] && row equal_to_recorded_baseline PASS "rows=$cnt0 hash=$(h8 "$hash0")" || row equal_to_recorded_baseline FAIL "recorded=[$bc $(h8 "$b8")] now=[$cnt0 $(h8 "$hash0")]"
    [ "$FP0" = "$bf" ] && row catalog_equal_to_baseline PASS "catalog=$(h8 "$FP0")" || row catalog_equal_to_baseline FAIL "recorded=$(h8 "$bf") now=$(h8 "$FP0")"
  else row recorded_baseline INFO "none yet (apply records it)"; fi
  if [ "$ST" = QUARANTINED ]; then n="$(dblog_missing "$au")"; [ "${n:-0}" = 0 ] && row db_log_relation_missing PASS "0 lines since $au UTC" || row db_log_relation_missing FAIL "$n lines naming the missing relation since $au UTC: a reader still uses the old name (find it before P5b)"; fi
  finish p5a_verify ;;
apply)
  [ "$ST" = ACTIVE ] || { row apply_precondition FAIL "state is $ST, apply needs ACTIVE"; }
  if [ "$NF" -ne 0 ]; then echo "p5a_apply=REFUSED rows=$NT failed=$NF blockers=$BLOCK (nothing changed)"; exit 3; fi
  sput "baseline_count=$cnt0" "baseline_hash=$hash0" "baseline_catalog=$FP0" "baseline_grants=$G0" "baseline_utc=$ST0_UTC" "state=APPLYING"
  do_rename "$TA" "$TQ" QUARANTINED || { sput "state=ACTIVE"; echo "p5a_apply=FAIL rows=$NT failed=$NF blockers=$BLOCK (the transaction rolled back, the table is unchanged)"; exit 1; }
  [ "$(state_of)" = QUARANTINED ] && sput "state=QUARANTINED" "applied_utc=$(dbnow)" "apply_seconds=$RENAME_S" || sput "state=UNKNOWN"
  echo "RESULT apply_seconds=$RENAME_S rows=$cnt0 hash=$(h8 "$hash0")"
  finish p5a_apply ;;
reverse)
  [ "$ST" = QUARANTINED ] || row reverse_precondition FAIL "state is $ST, reverse needs QUARANTINED"
  if [ "$NF" -ne 0 ] && [ "$ST" != QUARANTINED ]; then echo "p5a_reverse=REFUSED rows=$NT failed=$NF blockers=$BLOCK (nothing changed)"; exit 3; fi
  bc="$(sget baseline_count)"; bh="$(sget baseline_hash)"; bf="$(sget baseline_catalog)"; au="$(sget applied_utc)"
  if [ -n "$bc" ]; then [ "$cnt0 $hash0" = "$bc $bh" ] && row equal_to_recorded_baseline PASS "rows=$cnt0 hash=$(h8 "$hash0")" || row equal_to_recorded_baseline FAIL "recorded=[$bc $(h8 "$bh")] now=[$cnt0 $(h8 "$hash0")] (the rename back still runs: it moves no data)"; else row recorded_baseline INFO "none (state file absent): equality is proved inside the transaction"; fi
  n="$(dblog_missing "$au")"; row info_db_log_relation_missing INFO "lines naming the missing relation since ${au:-unknown} UTC: ${n:-0}"
  do_rename "$TQ" "$TA" ACTIVE
  [ "$(state_of)" = ACTIVE ] && sput "state=ACTIVE" "reversed_utc=$(dbnow)" "reverse_seconds=$RENAME_S" || sput "state=UNKNOWN"
  echo "RESULT reverse_seconds=$RENAME_S rows=$cnt0 hash=$(h8 "$hash0") relation_missing_lines=${n:-0}"
  finish p5a_reverse ;;
seed|unseed)
  [ "$ST" = ACTIVE ] || row seed_precondition FAIL "state is $ST, $M needs ACTIVE"
  [ "$provider_db" = "$DBO" ] || row seed_owner_database FAIL "the Provider must run on $DBO"
  pm="$(q "select count(*) from public.\"$TA\" where \"id\" like '${PFX}%'")"; po="$(qo "select count(*) from public.\"$TA\" where \"id\" like '${PFX}%'")"
  row info_seed_rows_present INFO "marketplace=$pm owner=$po"
  if [ "$M" = seed ] && { [ "${pm:-1}" != 0 ] || [ "${po:-1}" != 0 ]; }; then row seed_not_twice FAIL "p5a-drill rows already exist"; fi
  if [ "$M" = unseed ] && [ "${pm:-0}" = 0 ] && [ "${po:-0}" = 0 ]; then row unseed_nothing INFO "no p5a-drill rows"; fi
  if [ "$NF" -ne 0 ]; then echo "p5a_$M=REFUSED rows=$NT failed=$NF blockers=$BLOCK (nothing changed)"; exit 3; fi
  if [ "$M" = seed ]; then
    sput "preseed_count=$cnt0" "preseed_hash=$hash0"
    ins() { cat <<SQL
insert into public."$TA" ("id","sub","dependantId","product","registrationId","orgRef","providerName","serviceRef","serviceName","startsAt","endsAt","holdRef","holdId","status","expiresAt","bookingRef","depositRequiredMinor","currency","createdAt","updatedAt")
select '${PFX}' || n, '${PFX}sub-' || (n % 7), null, (array['DENTAL','RADIOLOGY','NURSE','PHYSIO'])[1 + n % 4], null, '${PFX}org-' || (n % 3), '${PFX}provider', '${PFX}service', 'p5a drill service',
  timestamp '2026-12-26 00:00:00' + n * interval '1 hour', timestamp '2026-12-26 00:30:00' + n * interval '1 hour', '${PFX}hold-' || n, '${PFX}holdid-' || n, (array['HELD','CONFIRMED','EXPIRED','RELEASED'])[1 + n % 4],
  timestamp '2026-12-27 00:00:00' + n * interval '1 hour', case when n % 4 = 1 then '${PFX}booking-' || n end, case when n % 2 = 0 then 5000 end, case when n % 2 = 0 then 'EGP' end, timestamp '2026-12-26 00:00:00', timestamp '2026-12-26 00:00:00'
from generate_series(1, $N) n;
SQL
    }
    for db in "$DBM" "$DBO"; do out="$(ins | pgs "$db" 2>&1)"; rc=$?; [ "$rc" = 0 ] && row "seed_insert_$db" PASS "rows=$N" || { row "seed_insert_$db" FAIL "$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-120)"; }; done
    hs() { pgq "$1" "select count(*) || ' ' || coalesce(md5(string_agg(md5(t::text), ',' order by t.\"id\")), 'empty') from public.\"$TA\" t where t.\"id\" like '${PFX}%'"; }
    a="$(hs "$DBM")"; b="$(hs "$DBO")"; [ "$a" = "$b" ] && [ "${a%% *}" = "$N" ] && row seeded_rows_equal_in_both PASS "rows=$N hash=$(h8 "${a#* }")" || row seeded_rows_equal_in_both FAIL "marketplace=[${a%% *} $(h8 "${a#* }")] owner=[${b%% *} $(h8 "${b#* }")]"
    sput "seeded_rows=$N" "seeded_utc=$(dbnow)"
  else
    for db in "$DBM" "$DBO"; do out="$(printf 'delete from public."%s" where "id" like %s;\n' "$TA" "'${PFX}%'" | pgs "$db" 2>&1)"; rc=$?; [ "$rc" = 0 ] && row "unseed_delete_$db" PASS "only ids starting with $PFX" || row "unseed_delete_$db" FAIL "$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-120)"; done
    pc="$(sget preseed_count)"; ph="$(sget preseed_hash)"; now="$(snap "$DBM" "$TA")"
    if [ -n "$pc" ]; then [ "$now" = "$pc $ph" ] && row restored_to_pre_seed_hash PASS "rows=${now%% *} hash=$(h8 "${now#* }")" || row restored_to_pre_seed_hash FAIL "pre-seed=[$pc $(h8 "$ph")] now=[${now%% *} $(h8 "${now#* }")]"; else row restored_to_pre_seed_hash INFO "no pre-seed record"; fi
    left="$(q "select count(*) from public.\"$TA\" where \"id\" like '${PFX}%'")"; leftO="$(qo "select count(*) from public.\"$TA\" where \"id\" like '${PFX}%'")"
    [ "$left" = 0 ] && [ "$leftO" = 0 ] && row no_drill_rows_left PASS "marketplace=0 owner=0" || row no_drill_rows_left FAIL "marketplace=$left owner=$leftO"
  fi
  finish "p5a_$M" ;;
esac
