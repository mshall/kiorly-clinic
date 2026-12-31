# A5 platform switch: the login probe shared by write-env and verify (appended after the lib). The probe SQL travels inside the document; its sha256 must equal the constant computed from the repository file when the
# document is planned (otherwise nothing runs, exit 6). The probe runs as the INDEPENDENT login of one service, inside BEGIN ... ROLLBACK, and prints names and words only.
PROBE_SQL="$WORK/probe.sql"; PROBE_STEPS=4; PGBAG=""
# probe_init: call it AFTER the document has validated its own parameters (it reads the bag and checks the hash).
probe_init() {
cat > "$PROBE_SQL" <<'__A5_PROBE__'
@@PROBE_SQL@@
__A5_PROBE__
[ "$(sha256sum "$PROBE_SQL" | awk '{print $1}')" = "@@PROBE_SHA@@" ] || { echo "refused: probe sql hash differs from the reviewed constant"; exit 6; }
echo "probe_sql_hash=match"
PGBAG="$(kx_secret_get postgres 2>/dev/null || true)"
}
# probe_login svc -> PR_CLASS=ok|finding|cnc (cnc = could not check), PR_CODE (a word or a SQLSTATE), PR_USER PR_DB PR_OLDM PR_STEPS. Never prints a password; a connection error is never ok.
probe_login() { local svc="$1" role pw out rc=0 steps
  PR_CLASS=cnc; PR_CODE=""; PR_USER=""; PR_DB=""; PR_OLDM=""; PR_STEPS=0
  role="$(svc_role "$svc")"; pw="$(jq -r --arg k "$(svc_key "$svc")" '.[$k] // empty' <<<"$PGBAG" 2>/dev/null || true)"
  if [ -z "$pw" ]; then PR_CODE="credential-key-missing"; return 0; fi
  out="$( { echo 'BEGIN;'; cat "$PROBE_SQL"; echo 'ROLLBACK;'; } | PGPASSWORD="$pw" "$DK" exec -i -e PGPASSWORD -e PGCONNECT_TIMEOUT=8 -e PGOPTIONS='-c statement_timeout=20000' "$PGC" \
    psql -h postgres -U "$role" -d "$DB" -X -q -A -t -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -v svc="$svc" -v old="$OLD" 2>&1 )" || rc=$?
  out="$(printf '%s' "$out" | sed -E 's/[0-9]{12}/<A>/g' | head -40)"
  if printf '%s' "$out" | grep -q 'is not permitted to log in'; then PR_CLASS=finding; PR_CODE=28000; return 0; fi
  if printf '%s' "$out" | grep -qE 'password authentication failed|28P01'; then PR_CLASS=finding; PR_CODE=28P01; return 0; fi
  if printf '%s' "$out" | grep -q 'does not have CONNECT privilege\|permission denied for database'; then PR_CLASS=finding; PR_CODE=CONNECT_DENIED; return 0; fi
  if printf '%s' "$out" | grep -qE 'ERROR: +[0-9A-Z]{5}'; then PR_CLASS=finding; PR_CODE="$(printf '%s' "$out" | grep -oE 'ERROR: +[0-9A-Z]{5}' | head -1 | grep -oE '[0-9A-Z]{5}$')"; return 0; fi
  PR_USER="$(printf '%s\n' "$out" | sed -n 's/^probe identity user=\([^ ]*\) .*/\1/p' | head -1)"
  PR_DB="$(printf '%s\n' "$out" | sed -n 's/^probe identity .* database=\([^ ]*\) .*/\1/p' | head -1)"
  PR_OLDM="$(printf '%s\n' "$out" | sed -n 's/^probe identity .* old_member=\([a-z]*\)$/\1/p' | head -1)"
  steps="$(printf '%s\n' "$out" | grep -c '^probe step=[A-Za-z_]* ok$' || true)"; PR_STEPS="$steps"
  # fail closed: only a complete probe (identity line, every step, the done line, a zero exit) can be ok; anything else (no answer, docker or server error, cut output) is could-not-check
  if [ "$rc" = 0 ] && [ -n "$PR_USER" ] && printf '%s\n' "$out" | grep -qx "probe done svc=$svc" && [ "$steps" = "$PROBE_STEPS" ]; then PR_CLASS=ok; PR_CODE=ok; else PR_CODE="no-complete-answer"; fi
}
