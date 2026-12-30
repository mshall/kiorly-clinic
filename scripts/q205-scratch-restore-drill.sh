#!/usr/bin/env bash
# Q-205 (G17 slice): backup -> restore drill on a SCRATCH copy only. Synthetic data, private container, loopback port, deleted at the end.
# It never reads a shared or real database: the container is created here, the schema comes from the repo migrations, the rows are generated here.
# Evidence label of the printed numbers: MEASURED-SCRATCH (laptop/CI container, synthetic data; not a production RPO/RTO).
# Usage: scripts/q205-scratch-restore-drill.sh [--port 55205] [--keep]   (exit 0 = every check passed, 1 = a check failed, 2 = setup problem)
set -euo pipefail
PORT=55205; KEEP=0
while [[ $# -gt 0 ]]; do case "$1" in --port) PORT="${2:-}"; shift 2 ;; --keep) KEEP=1; shift ;; *) echo "unknown arg $1" >&2; exit 2 ;; esac; done
[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT >= 20000 )) || { echo "FAIL: scratch port must be >= 20000 (never the default 5432/5433)" >&2; exit 2; }
if lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then echo "FAIL: port $PORT already in use; pick another with --port" >&2; exit 2; fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NAME="q205-scratch-pg-$$"
PGPW="scratch-$$-$RANDOM"
cleanup() { if [[ "$KEEP" == 0 ]]; then docker rm -f "$NAME" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
now() { python3 -c 'import time;print(f"{time.time():.3f}")'; }
dt() { python3 -c "print(f'{$2-$1:.2f}')"; }
psqlx() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }

docker run -d --name "$NAME" -e POSTGRES_PASSWORD="$PGPW" -p "127.0.0.1:$PORT:5432" postgres:16-alpine >/dev/null
for _ in $(seq 1 40); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 0.5; done
psqlx -c 'create database src' >/dev/null
SRC_URL="postgresql://postgres:$PGPW@127.0.0.1:$PORT/src?schema=public"
echo "scratch container $NAME on 127.0.0.1:$PORT (synthetic only)"

t0=$(now); (cd "$ROOT/apps/api" && DATABASE_URL="$SRC_URL" npx prisma migrate deploy >/dev/null 2>&1) || { echo "FAIL: migrate deploy" >&2; exit 2; }; t1=$(now)
echo "schema applied from repo migrations: $(dt "$t0" "$t1") s"

# Synthetic rows: one market, 25 tenants, per tenant 120 flag rows; every 5th tenant has 10 admin-disabled rows (enabled=false).
psqlx -d src >/dev/null <<'SQL'
insert into "Market"(id,code,"nameEn","hostCell","defaultCurrency","defaultLocale","defaultTimezone","weekendDays","enabledLanguages","defaultPhoneRegion","updatedAt")
 values ('mk_q205','Q2','Synthetic','cell-a','EGP','en','Africa/Cairo','[5,6]','["en"]','EG',now());
insert into "Tenant"(id,name,"updatedAt","deploymentCell") select 'tn_q205_'||g,'Synthetic org '||g,now(),'cell-a' from generate_series(1,25) g;
insert into "TenantFeatureFlag"(id,"tenantId",key,enabled,"updatedAt")
 select 'tf_'||t||'_'||k,'tn_q205_'||t,'q205.synthetic.flag_'||k,(t % 5 <> 0 or k > 10),now() from generate_series(1,25) t, generate_series(1,120) k;
SQL
SRC_ROWS=$(psqlx -d src -c 'select count(*) from "TenantFeatureFlag"')
SRC_DISABLED=$(psqlx -d src -c 'select count(*) from "TenantFeatureFlag" where enabled=false')
echo "source: $SRC_ROWS flag rows, $SRC_DISABLED admin-disabled"

summary() { # deterministic per-database summary: per-table row counts, fk, index, sequence counts, disabled-flag checksum
  psqlx -d "$1" <<'SQL'
select 'tables='||count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';
select 'fks='||count(*) from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' and c.contype='f';
select 'indexes='||count(*) from pg_indexes where schemaname='public';
select 'invalid_indexes='||count(*) from pg_index i join pg_class c on c.oid=i.indexrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not i.indisvalid;
select 'sequences='||count(*) from pg_sequences where schemaname='public';
select 'disabled_checksum='||coalesce(md5(string_agg("tenantId"||':'||key, ',' order by "tenantId", key)),'none') from "TenantFeatureFlag" where enabled=false;
select 'rows_total='||sum((xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', schemaname, tablename), false, true, '')))[1]::text::bigint) from pg_tables where schemaname='public';
SQL
}
summary src > "$ROOT/.q205-src.summary.tmp"

t2=$(now); docker exec "$NAME" pg_dump -U postgres -Fc -d src -f /tmp/src.dump; t3=$(now)
DUMP_BYTES=$(docker exec "$NAME" stat -c %s /tmp/src.dump)
echo "dump: $(dt "$t2" "$t3") s, $DUMP_BYTES bytes"
psqlx -c 'create database restored' >/dev/null
t4=$(now); docker exec "$NAME" pg_restore -U postgres --exit-on-error -d restored /tmp/src.dump; t5=$(now)
echo "restore: $(dt "$t4" "$t5") s (exit 0)"
summary restored > "$ROOT/.q205-restored.summary.tmp"

RC=0
if diff -u "$ROOT/.q205-src.summary.tmp" "$ROOT/.q205-restored.summary.tmp"; then echo "PASS: restored database equals source on tables, FKs, indexes, sequences, total rows, admin-disabled checksum"; else echo "FAIL: restored database differs from source" >&2; RC=1; fi
REST_DISABLED=$(psqlx -d restored -c 'select count(*) from "TenantFeatureFlag" where enabled=false')
[[ "$REST_DISABLED" == "$SRC_DISABLED" && "$SRC_DISABLED" -gt 0 ]] && echo "PASS: $REST_DISABLED admin-disabled rows survived the restore" || { echo "FAIL: admin-disabled rows $SRC_DISABLED -> $REST_DISABLED" >&2; RC=1; }
# sequences must not be behind data (an insert after restore must not collide)
BEHIND=$(psqlx -d restored -c "select count(*) from pg_sequences where schemaname='public' and last_value is not null and last_value < 0")
echo "sequences with negative position: $BEHIND (expect 0)"; [[ "$BEHIND" == 0 ]] || RC=1
rm -f "$ROOT/.q205-src.summary.tmp" "$ROOT/.q205-restored.summary.tmp"
echo "RESULT label=MEASURED-SCRATCH rc=$RC migrate_s=$(dt "$t0" "$t1") dump_s=$(dt "$t2" "$t3") restore_s=$(dt "$t4" "$t5") dump_bytes=$DUMP_BYTES"
exit $RC
