#!/bin/bash
# AH-C2 Phase B window B2 (Marketplace), 28 Dec 2026: shared prelude of the B2 documents (install, copy, verify). Prepended to each script by marketplacesplit-b2.tf.
# DRAFT, INERT: merging applies nothing; every run is a coordinator window action, TEST only. Prints names, counts, words and UTC times only; no secret, URL, row value, account id or host id.
# Double-brace words in these files are SSM document parameters; there is NO other double brace anywhere, so docker templates are built from two single-brace pieces (GT and GE) at run time.
# Test hooks (environment variables, defaults are the real TEST host values): KX_LIB KX_DOCKER KX_PG_CONTAINER KX_MARKETPLACE_B2_STATE KX_LOCK KX_RUN.
# FAIL CLOSED everywhere: a probe that cannot run is a refusal (exit 8), never a pass; no `|| true` on a read whose failure must be visible.
set -euo pipefail
export LC_ALL=C   # one collation for sort, comm and join
. "${KX_LIB:-/usr/local/lib/kx/kx-lib.sh}"
[ "$KX_ENV" = "test" ] || { echo "refused: not the TEST host"; exit 2; }
[ "$KX_DB_MODE" = "host" ] || { echo "refused: not a host-mode database"; exit 2; }
DK="${KX_DOCKER:-docker}"
PGC="${KX_PG_CONTAINER:-kx-test-postgres-1}"
SW="${KX_MARKETPLACE_B2_STATE:-/var/lib/kx-marketplace-b2}"
LOCKF="${KX_LOCK:-/var/lock/kx-deploy.lock}"
RUNDIR="${KX_RUN:-/run}"
MP=kx-test-platform-marketplace-1     # the dormant business container (compose profile marketplace-split, DR-2 P-A)
DB=kiorly_marketplace
SRC=platform                          # the shared database the Marketplace-owned tables are copied FROM; only ever READ here
SCR=kx_b2_restore_scratch             # the one scratch database of the restore drill; the only database this file family may ever drop
GT='{''{'; GE='}''}'
# ONE run directory, created here in the parent shell (never inside a command substitution, whose subshell would lose the bookkeeping). mkt and mkd only make paths INSIDE it,
# so the single `rm -rf` of cleanup removes every temp file, the env file and the dump, on success and on every failure exit.
WORK="$(mktemp -d "$RUNDIR/kx-b2.XXXXXX")"; chmod 700 "$WORK"
cleanup() { local rc=$?; if declare -F on_exit >/dev/null; then on_exit || { echo "cleanup_failed=yes"; [ "$rc" != 0 ] || rc=9; }; fi; rm -rf "$WORK" || { echo "cleanup_failed=yes"; [ "$rc" != 0 ] || rc=9; }; return $rc; }
trap cleanup EXIT
mkt() { local f; f="$(mktemp "$WORK/f.XXXXXX")"; chmod 600 "$f"; printf '%s' "$f"; }
mkd() { local f; f="$(mktemp -d "$WORK/d.XXXXXX")"; chmod 700 "$f"; printf '%s' "$f"; }

# The 309 tables the ownership manifest assigns to MARKETPLACE (table-database-map.json at Marketplace main 8a4287bb, db MARKETPLACE; 308 at b755cff6, GrowthTouchQuarantine added by Marketplace #707), sorted, one per line.
# The list is NOT trusted by itself: its sha256 and count must equal the constants computed from the repository file when the document is planned (exit 6), every name must match ^[A-Za-z0-9_]+$,
# and at run time the installed catalog of the target must equal this list plus the six replicated kernel tables below, exactly (a drifted manifest or a drifted A3 pair refuses, exit 7).
LIST="$(mkt)"
cat > "$LIST" <<'__AHC2MPB2_TABLES__'
@@TABLES@@
__AHC2MPB2_TABLES__
[ "$(sha256sum "$LIST" | cut -d' ' -f1)" = "@@TABLES_SHA@@" ] || { echo "refused: table list hash differs from the reviewed constant"; exit 6; }
[ "$(wc -l < "$LIST" | tr -d ' ')" = "@@TABLES_COUNT@@" ] || { echo "refused: table list count differs from the reviewed constant"; exit 6; }
[ "$(awk '!/^[A-Za-z0-9_]+$/{n++} END{print n+0}' "$LIST")" = 0 ] || { echo "refused: table list holds a name outside [A-Za-z0-9_]"; exit 6; }
LISTED="$(wc -l < "$LIST" | tr -d ' ')"
# replicated kernel tables: each database keeps its own copy (design note step 3). NOT copied by B2; the open outbox rows are a separate decision after the write freeze (runbook section 6).
REPL="$(mkt)"; printf '%s\n' InboxEvent KvState OutboxEvent OwnerAccessIntent RefundDestinationChoice ReplicaRecord | sort > "$REPL"
# the 19 PLATFORM-owned Pay ledger tables: none may be in the copy list and none may exist in the target (criterion 5 guard, same list as the B1 rolecheck c30)
PAY="$(mkt)"; printf '%s\n' LedgerEntry LedgerTx Payout PaymentIntent PaymentAttempt PaymentDispute PaymentMethodToken Refund PayLink PayLinkIssue PayRoutingDecision PayWebhookInbox PspSettlementFile PspSettlementLine PspSetting PayKillSwitch PayMatchSignal PayOrgProviderPref PayFraudAssessment | sort > "$PAY"
EXPECT="$(mkt)"; sort -u "$LIST" "$REPL" > "$EXPECT"
# DECLARED EXCEPTION SET (Marketplace #707): the ONLY table that may be absent in the shared SOURCE database. The baseline installs it in the target anyway (the installed catalog is compared to the FULL list, 309 + 6 = 315); the copy skips it
# and records `absent_in_source`; any other listed table missing in the source, and any extra or missing table in the target, still refuses. The set is pinned by hash (a widened or edited set refuses, exit 6) and must be a subset of the list.
ABSENT_OK="$(mkt)"; printf '%s\n' GrowthTouchQuarantine > "$ABSENT_OK"
[ "$(sha256sum "$ABSENT_OK" | cut -d' ' -f1)" = "53f3903645f1106463dbe341dc527d82b5346ad9040670c657ed49da1894bbb1" ] || { echo "refused: the absent-in-source exception set differs from the reviewed constant"; exit 6; }
[ "$(comm -23 "$ABSENT_OK" "$LIST" | wc -l | tr -d ' ')" = 0 ] || { echo "refused: the absent-in-source exception set is not a subset of the table list"; exit 6; }
# split_by_source <sorted source table list>: COPYL = listed tables that exist in the source (what is dumped and counted), MISSING = listed tables absent in the source; COPYN = |COPYL|
split_by_source() { COPYL="$(mkt)"; MISSING="$(mkt)"; comm -12 "$LIST" "$1" > "$COPYL"; comm -23 "$LIST" "$1" > "$MISSING"; COPYN="$(wc -l < "$COPYL" | tr -d ' ')"; }
absent_note() { if [ -s "$MISSING" ]; then paste -sd, "$MISSING"; else echo none; fi; }

# ---- helpers ----
pgq() { "$DK" exec -i "$PGC" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }
pgq_ro() { "$DK" exec -i -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=120000' "$PGC" psql -U postgres -d "$1" -X -A -t -v ON_ERROR_STOP=1 -c "$2"; }
# existence probe of one database: prints 0 or 1; a probe that cannot run or answers anything else is exit 8 of the CALLER (use: n="$(dbn NAME)" || exit 8)
dbn() { local n; n="$(pgq postgres "select count(*) from pg_database where datname='$1'")" || { echo "refused: the database probe could not run" >&2; return 8; }; case "$n" in 0|1) printf '%s' "$n";; *) echo "refused: the database probe returned an unexpected value" >&2; return 8;; esac; }
# deploy lock probe, three outcomes: lock_state prints `free`, `held` (flock exit 75 by -E) or nothing (the probe could not run: lock file not openable or flock failed). Callers: empty is exit 8 (probe), held is exit 75.
lock_state() { local rc=0; ( exec 8>"$LOCKF" && flock -n -E 75 8 ) 2>/dev/null || rc=$?; case "$rc" in 0) echo free;; 75) echo held;; esac; }
lock_word() { case "$(lock_state)" in free) echo yes;; held) echo no;; *) echo;; esac; }   # guard value: yes, no, or empty (probe failed)
need_lock_free() { local l; l="$(lock_state)"; case "$l" in free) ;; held) echo "refused: a deploy is running (host lock held)"; exit 75;; *) echo "refused: the deploy lock probe could not run"; exit 8;; esac; }
take_lock() { exec 9>"$LOCKF"; flock -n 9 || { echo "refused: a deploy is running (host lock held)"; exit 75; }; }
# FAIL CLOSED container state: a known docker state, `absent` ONLY when inspect itself says "No such object/container", otherwise `unreadable`. Never maps a failure to a state that looks stopped.
ctr_status() { local s rc=0; s="$("$DK" inspect -f "$GT.State.Status$GE" "$MP" 2>&1)" || rc=$?
  if [ "$rc" = 0 ]; then case "$s" in running|restarting|paused|exited|created|dead|removing) echo "$s";; *) echo unreadable;; esac
  else s="$(printf '%s' "$s" | tr 'A-Z' 'a-z')"   # newer docker prints "error: no such object", older "Error: No such object"
    case "$s" in *"no such object"*|*"no such container"*) echo absent;; *) echo unreadable;; esac; fi; }
st_get() { [ -r "$SW/$1" ] || return 0; sed -n "s/^$2=//p" "$SW/$1" | tail -1; }
st_put() { # file key=value ... (atomic, 0600)
  local f="$1"; shift; mkdir -p "$SW"; chmod 700 "$SW"
  ( umask 077; : > "$SW/$f.new"; for kv in "$@"; do printf '%s\n' "$kv" >> "$SW/$f.new"; done; mv "$SW/$f.new" "$SW/$f" )
}
# guards: every value is printed with its expectation; an empty value or a failed probe is a REFUSAL (BAD for a mismatch, PBAD for a probe that could not run), never a pass.
BAD=0; PBAD=0
g() { local n="$1" want="$3" v rc=0; v="$(pgq "${4:-$DB}" "$2")" || rc=$?
  if [ "$rc" != 0 ] || [ -z "$v" ]; then echo "guard $n value=PROBE_FAILED expected=$want"; PBAD=1; return 0; fi
  echo "guard $n value=$v expected=$want"; [ "$v" = "$want" ] || BAD=1; return 0; }
# a literal value computed by the caller (same printing and the same rule: empty means the caller's probe failed)
gv() { local n="$1" v="$2" want="$3"
  if [ -z "$v" ]; then echo "guard $n value=PROBE_FAILED expected=$want"; PBAD=1; return 0; fi
  echo "guard $n value=$v expected=$want"; [ "$v" = "$want" ] || BAD=1; return 0; }
# sorted names of the user base tables of a database (partitioned tables included), the ledger excluded; FAIL CLOSED: a failed query returns non-zero and the caller refuses
user_tables() { pgq "$1" "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p') and c.relname <> '_prisma_migrations'" | sort; }
# SQL that returns the number of listed tables holding at least one row in the database it runs in (union of LIMIT 1 probes); built from the list, no value interpolated
nonempty_sql() { awk 'BEGIN{printf "select count(*) from ("} {printf "%sselect 1 from (select 1 from public.\"%s\" limit 1) t%d", (NR>1?" union all ":""), $0, NR} END{printf ") u"}' "$1"; }
# SQL that returns `table|count` rows (exact counts) for every name of a list file
counts_sql() { awk 'BEGIN{first=1} {printf "%sselect '\''%s'\'' as t, count(*) as n from public.\"%s\"", (first?"":" union all "), $0, $0; first=0} END{printf ""}' "$1"; }
# ledger of the A3 pair: exactly the two committed entries, both finished, none rolled back
ledger_ok_sql() { echo "select count(*) from _prisma_migrations where finished_at is not null and rolled_back_at is null and migration_name in ('00000000000000_baseline','00000000000001_baseline_supplement')"; }
# free GiB = the SMALLER of the root filesystem and the filesystem that holds the run directory (/run is RAM-backed tmpfs on the host, so a large dump there is memory, not disk). The dump stays in the run directory on purpose (a pipe would lose the single-snapshot restore proof); the guard counts both and the run directory is removed on every exit.
free_gib() { local kb kr; kb="$(df -Pk / | awk 'NR==2{print $4}')"; kr="$(df -Pk "$WORK" | awk 'NR==2{print $4}')"; [[ "$kb" =~ ^[0-9]+$ && "$kr" =~ ^[0-9]+$ ]] || return 1; [ "$kr" -lt "$kb" ] && kb="$kr"; echo $((kb / 1048576)); }