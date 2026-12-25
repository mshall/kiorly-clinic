N="{{lines}}"; V="{{view}}"
[[ "$N" =~ ^[0-9]{1,3}$ ]] && [ "$N" -ge 1 ] && [ "$N" -le 500 ] || { echo "refused: lines must be 1 to 500"; exit 2; }
case "$V" in all|logs|outbox) ;; *) echo "refused: unknown view"; exit 2;; esac
# W559 `logs-outbox`: READ ONLY view of the Provider. Container facts (state, restart count, OOM flag, last exit code), the last N log lines filtered for errors and REDACTED (URLs, e-mail addresses, IPs, long ids, tokens and 12-digit runs are replaced),
# a grouping of the error lines, and the outbox status counts of the Provider database (and, for contrast, the Marketplace database): SENT / PENDING / FAILED / DEAD, the oldest unsent age, the highest attempt count, the DEAD rows grouped by event type
# and a redacted error head, and the owner-access intent backlog. Never a row value, payload, id or credential. No lock (read only), nothing started or stopped.
set +e
export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'
red() { sed -E 's#[A-Za-z][A-Za-z0-9+.-]*://[^[:space:]"'\'']+#<url>#g; s#[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}#<email>#g; s#[0-9]{1,3}(\.[0-9]{1,3}){3}#<ip>#g; s#[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}#<uuid>#g; s#[A-Za-z0-9_-]{28,}#<tok>#g; s#[0-9]{12,}#<A>#g'; }
echo "container=${PROVIDER#kx-test-} state=$(ctr_status) restarts=$(insp .RestartCount "$PROVIDER") oom_killed=$(insp .State.OOMKilled "$PROVIDER") last_exit_code=$(insp .State.ExitCode "$PROVIDER") started=$(insp .State.StartedAt "$PROVIDER") health=$(insp .State.Health.Status "$PROVIDER") $(eff_db "$PROVIDER")"
if [ "$V" = all ] || [ "$V" = logs ]; then
  echo "--- provider log, last $N lines, error-pattern filtered, redacted"
  PAT='error|exception|fatal|unhandled|panic|ECONN|EPIPE|ETIMEDOUT|P[0-9]{4}|does not exist|deadlock|timeout|rejected|failed'
  L="$(mkdir -p "$RUNDIR" && mktemp "$RUNDIR/kx-w559.XXXXXX")"; TMPS="$TMPS $L"; chmod 600 "$L"
  "$DK" logs --tail "$N" "$PROVIDER" > "$L" 2>&1
  scanned="$(wc -l < "$L" | tr -d ' ')"
  # NestJS boot lines (route mapping, module wiring) are not errors even when a route name contains the word `error`
  M="$(grep -E -i "$PAT" "$L" | grep -v -E 'RouterExplorer|RoutesResolver|InstanceLoader' | red | cut -c1-240)"
  matched="$(printf '%s' "$M" | grep -c . || true)"
  echo "log_lines_scanned=$scanned error_pattern_matches=$matched"
  printf '%s\n' "$M" | tail -25
  echo "error_groups (digits normalised, count first):"
  printf '%s\n' "$M" | sed -E 's#^[^a-zA-Z]*##; s/[0-9]+/N/g' | cut -c1-110 | grep . | sort | uniq -c | sort -rn | head -8
  # the ones that name a missing relation or a role problem are the signature of a wrong database or a missing grant
  echo "relation_or_permission_errors=$(grep -E -i -c 'does not exist|permission denied|must be owner|role .* does not exist' "$L" || true)"
fi
if [ "$V" = all ] || [ "$V" = outbox ]; then
  echo "--- outbox (value-free)"
  c="$("$DK" ps | awk 'NR>1 && $NF ~ /^kx-test-postgres-1$/{print $NF}')"; [ -n "$c" ] || { echo "no postgres container"; exit 3; }
  P() { "$DK" exec -i -e PGOPTIONS "$c" psql -U postgres -d "$1" -X -A -t -F ' ' -c "$2" 2>&1 | head -30; }
  for d in kiorly_provider platform; do
    echo "database=$d"
    P "$d" "select 'outbox_status', coalesce(string_agg(status || '=' || n, ' ' order by status), 'none') from (select status, count(*) n from \"OutboxEvent\" group by status) s"
    P "$d" "select 'outbox_oldest_unsent_age_s', coalesce(round(extract(epoch from now() - min(\"nextAttemptAt\")))::text, 'none') from \"OutboxEvent\" where status in ('PENDING','FAILED')"
    P "$d" "select 'outbox_max_attempts', coalesce(max(attempts), 0), 'last_sent_age_s', coalesce(round(extract(epoch from now() - max(\"sentAt\")))::text, 'none') from \"OutboxEvent\""
    P "$d" "select 'outbox_dead', type, count(*), left(regexp_replace(coalesce(\"lastError\", ''), '[0-9a-fA-F-]{8,}|[0-9]{3,}', '<n>', 'g'), 60) from \"OutboxEvent\" where status = 'DEAD' group by type, 4 order by 3 desc limit 6"
    P "$d" "select 'owner_access_intent', coalesce(string_agg(status || '=' || n, ' ' order by status), 'none') from (select status, count(*) n from \"OwnerAccessIntent\" group by status) s"
  done
fi
echo "provider_logs_outbox=DONE"
