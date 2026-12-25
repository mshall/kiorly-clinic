# W467: fixed, parameter-checked SSM documents for the TEST analytics write-path smoke (T-05 may run ONLY these, on the one TEST host).
# Public-safe: no secrets, no account id, no host id (the host is pinned in the private role policy). Synthetic data only.
# `read` is read-only (every query runs with default_transaction_read_only=on and a statement timeout; fixed SQL per view; no payload column is ever selected).
# Parameters are checked by allowedPattern before anything runs, so nothing user-typed reaches the shell except a short token.

locals {
  smoke_read_script = <<-SH
    set -eu
    export PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=8000'
    P() { docker exec -i -e PGOPTIONS kx-test-postgres-1 psql -U postgres -d "{{db}}" -X -A -t -F '|' -c "$1"; }
    case "{{view}}" in
      dbs) docker exec -i kx-test-postgres-1 psql -U postgres -X -A -t -c "select datname from pg_database where not datistemplate order by 1";;
      tables) P "select table_name from information_schema.tables where table_schema='public' and table_name in ('AnalyticsEvent','OutboxEvent') order by 1";;
      columns) P "select table_name,column_name from information_schema.columns where table_schema='public' and table_name='AnalyticsEvent' order by ordinal_position";;
      migrations) P "select left(migration_name,60),finished_at is not null from _prisma_migrations where migration_name like '%analytics%' order by started_at";;
      analytics) P "select name,market,count(*) as n,count(to_jsonb(a)->>'eventKey') as keyed,max(\"createdAt\") from \"AnalyticsEvent\" a where \"createdAt\" > now() - interval '{{minutes}} minutes' group by 1,2 order by 1,2";;
      outbox) P "select status,attempts,count(*),min(\"createdAt\"),max(\"createdAt\") from \"OutboxEvent\" where type='analytics.event.recorded.v1' and \"createdAt\" > now() - interval '{{minutes}} minutes' group by 1,2 order by 1,2";;
      outbox-rows) P "select left(id,14),status,attempts,target,\"createdAt\",\"sentAt\",left(coalesce(\"lastError\",''),90),left(md5(coalesce(\"dedupeKey\",'')),8) from \"OutboxEvent\" where type='analytics.event.recorded.v1' and \"createdAt\" > now() - interval '{{minutes}} minutes' order by \"createdAt\" desc limit 20";;
      relay) for c in $(docker ps | awk 'NR>1{print $NF}' | grep -E '^kx-test-platform-' | sort); do echo "$c no-handler-lines=$(docker logs --since {{minutes}}m "$c" 2>&1 | grep -c 'no handler registered for analytics.event.recorded.v1' || true) delivered-lines=$(docker logs --since {{minutes}}m "$c" 2>&1 | grep -ci 'analytics event' || true)"; done;;
      outbox-types) P "select type,status,count(*),max(\"createdAt\"),max(\"sentAt\") from \"OutboxEvent\" where \"createdAt\" > now() - interval '{{minutes}} minutes' group by 1,2 order by 1,2";;
      hosts) for c in $(docker ps | awk 'NR>1{print $NF}' | grep -E '^kx-test-platform-' | sort); do echo "$c $(docker ps --filter name=$c | awk 'NR>1{for(i=5;i<=NF-1;i++){if($i ~ /^(Up|About)/||j){j=1;printf $i" "}}}')"; docker exec "$c" printenv | grep -E '^(JOBS_ENABLED|KIORLY_SERVICE_ROLE|OUTBOX_[A-Z_]*|SEPARATION_PORT_SERVICE_HANDLE_[A-Z_]*)=' | sort; done;;
      logs-outbox) for c in $(docker ps | awk 'NR>1{print $NF}' | grep -E '^kx-test-platform-(jobs|provider)' | sort); do echo "== $c"; docker logs --since {{minutes}}m "$c" 2>&1 | grep -iE 'outbox|AnalyticsDelivery|analytics event' | cut -c1-200 | tail -12; done;;
      dbname) for c in $(docker ps | awk 'NR>1{print $NF}' | grep -E '^kx-test-platform-' | sort); do echo "$c db=$(docker exec "$c" printenv DATABASE_URL | sed -E 's#^.*/([^/?]+)([?].*)?$#\1#')"; done;;
      images) docker ps | awk 'NR>1 && $NF ~ /^kx-test-platform-/{print $NF, $2}' | sort;;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "analytics_smoke_read" {
  name            = "kiorly-test-analytics-smoke-read"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-05" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W467 TEST analytics smoke: fixed read-only queries (counts and statuses, never a payload)."
    parameters = {
      view    = { type = "String", description = "dbs | tables | columns | migrations | analytics | outbox | outbox-rows | relay | outbox-types | hosts | logs-outbox | images | dbname", allowedPattern = "^(dbs|tables|columns|migrations|analytics|outbox|outbox-rows|relay|outbox-types|hosts|logs-outbox|images|dbname)$", default = "dbs" }
      db      = { type = "String", description = "database name", allowedPattern = "^[a-z0-9_]{1,40}$", default = "postgres" }
      minutes = { type = "String", description = "look-back window in minutes", allowedPattern = "^[0-9]{1,4}$", default = "120" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "readOnly"
      inputs = { runCommand = split("\n", trimspace(local.smoke_read_script)) }
    }]
  })
}

# `write` touches ONLY synthetic analytics outbox rows of the provider database: `replay` re-queues one recent analytics row by id prefix (the delivery key is unchanged, so the
# marketplace must count it once), `poison` inserts ONE row whose payload is outside the closed set (the provider must refuse it and the row must end DEAD), `unpoison` deletes
# only rows whose dedupeKey starts with w467-poison-. Every statement is fixed; the id prefix is pattern-checked; type and time window are part of every WHERE clause.
locals {
  smoke_write_script = <<-SH
    set -eu
    W() { docker exec -i kx-test-postgres-1 psql -U postgres -d platform -X -A -t -v ON_ERROR_STOP=1 -c "$1"; }
    case "{{view}}" in
      replay) W "update \"OutboxEvent\" set status='PENDING', attempts=0, \"nextAttemptAt\"=now(), \"sentAt\"=null where type='analytics.event.recorded.v1' and id like '{{rowid}}%' and \"createdAt\" > now() - interval '{{minutes}} minutes' and status in ('SENT','DEAD','FAILED')";;
      poison) W "insert into \"OutboxEvent\" (id,type,\"aggregateType\",\"aggregateId\",target,payload,status,attempts,\"nextAttemptAt\",\"dedupeKey\",\"createdAt\") values ('w467poison'||floor(extract(epoch from now())),'analytics.event.recorded.v1','AnalyticsEvent','w467-poison','INTERNAL', jsonb_build_object('eventKey','w467-poison','action','not_in_the_closed_set','market','EG','occurredAt',to_char(now() at time zone 'utc','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"')),'PENDING',0,now(),'w467-poison-'||floor(extract(epoch from now())),now())";;
      unpoison) W "delete from \"OutboxEvent\" where type='analytics.event.recorded.v1' and \"dedupeKey\" like 'w467-poison-%' and \"createdAt\" > now() - interval '{{minutes}} minutes'";;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "analytics_smoke_write" {
  name            = "kiorly-test-analytics-smoke-write"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-05" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W467 TEST analytics smoke: three fixed synthetic-row statements on the provider analytics outbox."
    parameters = {
      view    = { type = "String", description = "replay | poison | unpoison", allowedPattern = "^(replay|poison|unpoison)$", default = "replay" }
      rowid   = { type = "String", description = "outbox id prefix (replay only), 6 to 25 letters or digits", allowedPattern = "^[a-z0-9]{6,25}$", default = "zzzzzz" }
      minutes = { type = "String", description = "look-back window in minutes", allowedPattern = "^[0-9]{1,4}$", default = "120" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "syntheticRows"
      inputs = { runCommand = split("\n", trimspace(local.smoke_write_script)) }
    }]
  })
}
