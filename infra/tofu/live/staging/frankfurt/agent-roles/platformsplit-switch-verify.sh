PH="{{phase}}"
case "$PH" in preflight|switched) ;; *) echo "refused: unknown phase"; exit 2;; esac
# A5 platform switch step `verify` (READ ONLY, any time, nothing is written, stopped or revoked): proves that platform-api and platform-jobs can run on, and (phase=switched) DO run on, their independent logins.
# Per service (api: kiorly_platform_runtime, jobs: kiorly_platform_jobs; the roles and grants of platformsplit-roles-apply.sql, no other grant is assumed):
#   login probe   connects as the independent login and runs the hash-checked probe SQL inside BEGIN ... ROLLBACK: reads and writes the service needs (api: DML on PatientProfile, read FlagValue; jobs: the outbox and inbox pair only),
#                 identity current_user = the independent role, database = platform, not a member of the old login. A refused login or a missing grant is a FINDING; no answer at all is COULD NOT CHECK.
#   env file      the per-service env file names the independent role and database, mode 0600 (switched: required; preflight: informational).
#   effective     the DATABASE_URL the container really was created with (Config.Env, merged from platform.env and the per-service file, later file wins): switched requires the independent role and fails with the OLD login
#                 named when the container still uses it; platform-api must also run with PRISMA_MIGRATE_ON_BOOT=false (the runtime role has no ledger access).
# phase=preflight (readiness before write-env and the release): the login probes are required, the env file and the effective connection are informational. phase=switched (default behaviour of the proof after the release):
# everything is required. The old login is never required to be dead and never touched: N7 is a later, separate, founder-authorized step.
# Exit-code contract (as the role checks): 0 = clean (RESULT PASS), 1 = findings (RESULT FAIL), 2 = could not check (RESULT INCOMPLETE: missing credential key, docker or database unreachable, container state unreadable,
# incomplete probe answer, any unexpected error). Fail closed: a connection error is never a pass, and a pass needs every row evaluated. If both findings and could-not-check exist the exit is 2.
set -E
trap 'echo "could not check: unexpected error (line $LINENO)"; exit 2' ERR
probe_init
NT=0; NF=0; NC=0; SVCF=0; SVCC=0
row() { # name verdict detail ; verdicts PASS FAIL CNC INFO
  case "$2" in INFO) ;; PASS) NT=$((NT+1));; CNC) NT=$((NT+1)); NC=$((NC+1)); SVCC=$((SVCC+1));; *) NT=$((NT+1)); NF=$((NF+1)); SVCF=$((SVCF+1));; esac
  printf '%-34s %-5s %s\n' "$1" "$2" "$3"
}
echo "phase=$PH old_login=$OLD database=$DB (this document never revokes, alters or drops a login)"
verify_svc() { local s="$1" r c f st u er ed v
  r="$(svc_role "$s")"; c="$(svc_ctr "$s")"; f="$(svc_file "$s")"; SVCF=0; SVCC=0
  # 1. login probe (always required)
  probe_login "$s"
  case "$PR_CLASS" in
    ok) if [ "$PR_USER" = "$r" ] && [ "$PR_DB" = "$DB" ] && [ "$PR_OLDM" != t ]; then row "${s}_login_probe" PASS "($r on $DB: $PR_STEPS of $PROBE_STEPS read/write steps ok, not a member of the old login, rolled back)"
        else row "${s}_login_probe" FAIL "(probe ran as user=$PR_USER database=$PR_DB old_member=$PR_OLDM, expected $r on $DB and no old-login membership)"; fi;;
    finding) row "${s}_login_probe" FAIL "($r refused or lacks a grant: sqlstate=$PR_CODE)";;
    *) row "${s}_login_probe" CNC "(could not check: $PR_CODE)";;
  esac
  # 2. env file
  if [ ! -e "$f" ]; then
    if [ "$PH" = switched ]; then row "${s}_env_file" FAIL "(absent: the service has no independent login file, platform.env decides)"; else row "${s}_env_file" INFO "(absent: not switched yet)"; fi
  else
    u="$(file_url "$f")"; er="$(url_role "$u")"; ed="$(url_db "$u")"
    if [ "$er" = "$r" ] && [ "$ed" = "$DB" ] && mode600 "$f"; then row "${s}_env_file" PASS "(role=$er database=$ed mode=0600)"
    elif [ "$er" = "$OLD" ] || [ "$er" = platform ] || [ "$er" = kiorly_platform ]; then row "${s}_env_file" FAIL "(the file names the OLD login $er)"
    else row "${s}_env_file" FAIL "(role=${er:-none} database=${ed:-none} mode600=$(mode600 "$f" && echo yes || echo no), expected $r on $DB with mode 0600)"; fi
  fi
  # 3. effective connection of the container
  st="$(ctr_state "$c")"
  if [ "$st" = absent ] || [ "$st" = unreadable ]; then
    if [ "$PH" = switched ]; then row "${s}_effective_login" CNC "(container $c is $st: the effective connection cannot be read)"; else row "${s}_effective_login" INFO "(container $c is $st)"; fi
  else
    u="$(ctr_env "$c" DATABASE_URL)"; er="$(url_role "$u")"; ed="$(url_db "$u")"
    if [ -z "$u" ]; then
      if [ "$PH" = switched ]; then row "${s}_effective_login" CNC "(container $c has no DATABASE_URL in its environment)"; else row "${s}_effective_login" INFO "(container $c has no DATABASE_URL)"; fi
    elif [ "$PH" = switched ] && [ "$st" != running ]; then row "${s}_effective_login" FAIL "(container $c state=$st, not running: the service does not run on $r)"
    elif [ "$PH" = preflight ]; then row "${s}_effective_login" INFO "(container state=$st role=$er database=$ed: not required to be independent before the switch)"
    elif [ "$er" = "$r" ] && [ "$ed" = "$DB" ]; then row "${s}_effective_login" PASS "(container state=$st role=$er database=$ed)"
    elif [ "$er" = "$OLD" ] || [ "$er" = platform ] || [ "$er" = kiorly_platform ]; then row "${s}_effective_login" FAIL "(container state=$st runs on the OLD login $er, not $r)"
    else row "${s}_effective_login" FAIL "(container state=$st role=$er database=$ed, expected $r on $DB)"; fi
    if [ "$s" = api ]; then
      v="$(ctr_env "$c" PRISMA_MIGRATE_ON_BOOT)"
      if [ "$PH" = preflight ]; then row api_migrate_on_boot INFO "(PRISMA_MIGRATE_ON_BOOT=${v:-unset}: must be false once platform-api runs on the runtime login)"
      elif [ "$v" = false ]; then row api_migrate_on_boot PASS "(PRISMA_MIGRATE_ON_BOOT=false)"
      else row api_migrate_on_boot FAIL "(PRISMA_MIGRATE_ON_BOOT=${v:-unset}: the runtime login has no ledger access, a migrate on boot cannot succeed)"; fi
    fi
  fi
  if [ "$SVCC" -gt 0 ]; then echo "service $s verdict=INCOMPLETE could_not_check=$SVCC findings=$SVCF"
  elif [ "$SVCF" -gt 0 ]; then echo "service $s verdict=FAIL findings=$SVCF"
  else echo "service $s verdict=PASS"; fi
}
verify_svc api
verify_svc jobs
# what platform.env still carries (names only): it decides if a per-service file ever disappears; informational until the Workspace render change (A9) and N7
pu="$(file_url "$PLATFORM_ENV")"; if [ -n "$pu" ]; then echo "info platform_env_login=$(url_role "$pu") database=$(url_db "$pu") (the shared login the per-service files override)"; else echo "info platform_env_login=unreadable"; fi
echo "SUMMARY phase=$PH services=2 checks=$NT findings=$NF could_not_check=$NC old_login_untouched=yes"
if [ "$NC" -gt 0 ]; then echo "RESULT INCOMPLETE"; exit 2; fi
if [ "$NF" -gt 0 ]; then echo "RESULT FAIL"; exit 1; fi
echo "RESULT PASS"; exit 0
