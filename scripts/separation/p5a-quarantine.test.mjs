// W566 (26 Dec 2026): FIXTURE_TESTED proof of the P5a document `kiorly-test-provider-split-p5a` (infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh).
// The REAL document text (library prelude + script, parameters filled like SSM does) runs under bash against a REAL scratch PostgreSQL with two databases named like the TEST ones (`platform`, `kiorly_provider`), and a docker stub
// that forwards `docker exec <pg> psql` to that server and answers the few container questions from files. Synthetic rows only. It needs bash, flock (GNU util-linux), psql and a scratch server.
//   W566_PG_URL_BASE=postgres://postgres:pw@host:5432   W566_PG_SCRATCH=yes   (the test DROPS and recreates the databases `platform` and `kiorly_provider` on that server: never point it at a real one)
//   P5A_SCRIPT=<path>  runs a mutated copy of the script instead (the mutation runner uses it); P5A_LIB overrides the library prelude.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const AR = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const SCRIPT = process.env.P5A_SCRIPT ?? join(AR, 'providersplit-p5a.sh');
const LIB = process.env.P5A_LIB ?? join(AR, 'providersplit-switch2-lib.sh');
const BASE = process.env.W566_PG_URL_BASE;
const have = (c) => spawnSync('bash', ['-c', `command -v ${c}`]).status === 0;
let u = null; try { u = BASE ? new URL(BASE) : null; } catch { u = null; }
const penv = u ? { ...process.env, PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password) } : process.env;
const psql = (db, sql, input) => spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...(input ? ['-f', '-'] : ['-c', sql])], { env: penv, encoding: 'utf8', input });
const up = !!u && process.env.W566_PG_SCRATCH === 'yes' && have('psql') && have('flock') && psql('postgres', 'select 1').status === 0;
const skip = up ? false : 'needs W566_PG_URL_BASE + W566_PG_SCRATCH=yes (scratch server), psql, flock, bash';

const TABLE = `create table "VerticalBooking" ("id" text not null, "sub" text not null, "dependantId" text, "product" text not null, "registrationId" text, "orgRef" text not null, "providerName" text not null, "serviceRef" text not null, "serviceName" text not null, "startsAt" timestamp(3) not null, "endsAt" timestamp(3) not null, "holdRef" text not null, "holdId" text not null, "status" text not null, "expiresAt" timestamp(3) not null, "bookingRef" text, "depositRequiredMinor" integer, "currency" text, "createdAt" timestamp(3) not null default current_timestamp, "updatedAt" timestamp(3) not null, constraint "VerticalBooking_pkey" primary key ("id"));
create unique index "VerticalBooking_holdRef_key" on "VerticalBooking"("holdRef"); create index "VerticalBooking_sub_status_idx" on "VerticalBooking"("sub","status"); create index "VerticalBooking_product_orgRef_idx" on "VerticalBooking"("product","orgRef");`;
const PREFIX = 'p5a-drill-';

function reset(mktDb = 'platform') {
  for (const db of [...new Set(['platform', 'kiorly_provider', mktDb])]) {
    assert.equal(psql('postgres', `drop database if exists ${db} with (force)`).status, 0);
    assert.equal(psql('postgres', `create database ${db}`).status, 0);
    assert.equal(psql(db, TABLE).status, 0);
  }
  psql('platform', 'create table "RegistryFacility" (id text primary key); create table "BookingIntent" (id text primary key)');
  const fx = mkdtempSync(join(tmpdir(), 'p5a-fx-'));
  for (const d of ['ctr/kx-test-platform-provider-1', 'ctr/kx-test-platform-api-1', 'ctr/kx-test-platform-marketplace-1', 'sw', 'run', 'state']) mkdirSync(join(fx, d), { recursive: true });
  const ctr = (n, db, status = 'running') => { writeFileSync(join(fx, 'ctr', n, 'status'), status + '\n'); writeFileSync(join(fx, 'ctr', n, 'dburl'), `postgresql://role:pw@postgres:5432/${db}?schema=public\n`); };
  ctr('kx-test-platform-provider-1', 'kiorly_provider');
  // pre-B3: the Marketplace runs in the shared platform-api container on `platform`; post-B3: the platform-api container stays the Pay owner on `platform`
  // and the dedicated `kx-test-platform-marketplace-1` container (marketplacesplit-switch-lib.sh: MP) runs the Marketplace on `kiorly_marketplace`.
  ctr('kx-test-platform-api-1', 'platform');
  if (mktDb !== 'platform') ctr('kx-test-platform-marketplace-1', mktDb);
  writeFileSync(join(fx, 'pg.log'), '');
  writeFileSync(join(fx, 'kx-lib.sh'), 'export KX_ENV=test KX_DB_MODE=host\nkx_log() { :; }\n');
  const stub = `#!/bin/bash
echo "$@" >> "$FX/docker.log"
case "$1" in
  exec) shift; while [[ "$1" == -* ]]; do shift; done; c="$1"; shift
    case "$1" in
      psql) shift; if [[ " $* " == *" -f - "* ]]; then in="$(cat)"; printf '%s\n' "$in" | PGPASSWORD="$PGPASSWORD" psql -h "$PGHOST" -p "$PGPORT" "$@"; rc=$?
              if [ -f "$FX/after_rename.sql" ] && [[ "$in" == *"rename to"* ]] && [ "$rc" = 0 ]; then PGPASSWORD="$PGPASSWORD" psql -X -q -h "$PGHOST" -p "$PGPORT" -U postgres -d platform -f "$FX/after_rename.sql" >/dev/null 2>&1; fi; exit $rc
            else PGPASSWORD="$PGPASSWORD" exec psql -h "$PGHOST" -p "$PGPORT" "$@"; fi;;
      printenv) [ -f "$FX/ctr/$c/dburl" ] && cat "$FX/ctr/$c/dburl" || exit 1;;
      *) exit 1;;
    esac;;
  inspect) shift 3; n="$1"; [ -f "$FX/ctr/$n/status" ] && cat "$FX/ctr/$n/status" || exit 1;;
  logs) cat "$FX/pg.log";;
  *) exit 0;;
esac
`;
  writeFileSync(join(fx, 'docker'), stub); chmodSync(join(fx, 'docker'), 0o755);
  return fx;
}

function render(mode, params) {
  const p = { mode, confirmTarget: 'none', rows: '100', ...params };
  let t = readFileSync(LIB, 'utf8') + '\n' + readFileSync(SCRIPT, 'utf8');
  for (const [k, v] of Object.entries(p)) t = t.split(`{{${k}}}`).join(v);
  return t;
}
function run(fx, mode, params = {}, extraEnv = {}) {
  const f = join(fx, 'doc.sh'); writeFileSync(f, render(mode, params));
  const r = spawnSync('bash', [f], {
    env: { ...penv, FX: fx, KX_LIB: join(fx, 'kx-lib.sh'), KX_DOCKER: join(fx, 'docker'), KX_PG_CONTAINER: 'kx-test-postgres-1', KX_SWITCH_STATE: join(fx, 'sw'), KX_LOCK: join(fx, 'lock'), KX_RUN: join(fx, 'run'), KX_P5A_STATE: join(fx, 'state'), PATH: process.env.PATH, ...extraEnv },
    encoding: 'utf8', timeout: 120000,
  });
  return { rc: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
}
const app = (fx, mode, rows) => run(fx, mode, { confirmTarget: 'platform', ...(rows ? { rows: String(rows) } : {}) });
const has = (o, re, m) => assert.match(o, re, m);
const q = (db, sql) => psql(db, sql).stdout.trim();
const hashOf = (db, rel) => q(db, `select count(*) || ' ' || coalesce(md5(string_agg(md5(t::text), ',' order by t."id")), 'empty') from public."${rel}" t`);
const exists = (rel) => q('platform', `select to_regclass('public."${rel}"') is not null`) === 't';
const tableState = () => (exists('VerticalBooking') ? 'A' : '-') + (exists('VerticalBooking_p5_retired') ? 'Q' : '-');

test('plan: read only, READY on the clean fixture, prints the exact statement it would run, changes nothing', { skip }, () => {
  const fx = reset(); const before = hashOf('platform', 'VerticalBooking');
  const r = run(fx, 'plan'); assert.equal(r.rc, 0, r.out);
  has(r.out, /p5a_plan=READY rows=\d+ failed=0/); has(r.out, /would_run_apply: .*ALTER TABLE public\."VerticalBooking" RENAME TO "VerticalBooking_p5_retired"/);
  has(r.out, /provider_not_on_marketplace_db\s+PASS/); has(r.out, /owner_table_present\s+PASS/);
  has(r.out, /marketplace_on_target_database\s+INFO\s+unconfirmed platform/);
  const p = app(fx, 'plan'); assert.equal(p.rc, 0, p.out); has(p.out, /marketplace_on_target_database\s+PASS\s+platform\n/); has(p.out, /p5a_plan=READY rows=\d+ failed=0/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  assert.doesNotMatch(r.out, /\bpw\b|role:pw|postgresql:\/\//, 'no credential or URL in the output');
  rmSync(fx, { recursive: true });
});

test('Q-322 + Q-410 option A: after B3 the target follows the dedicated Marketplace container (kiorly_marketplace), so with confirmTarget=platform seed, apply and unseed are REFUSED and both databases stay unchanged; verify stays open', { skip }, () => {
  const fx = reset('kiorly_marketplace');
  const hm = hashOf('kiorly_marketplace', 'VerticalBooking'); const hp = hashOf('platform', 'VerticalBooking');
  let r = app(fx, 'plan'); assert.equal(r.rc, 0, r.out);
  has(r.out, /marketplace_on_target_database\s+FAIL\s+kiorly_marketplace want=platform reason=wrong-database/);
  has(r.out, /p5a_plan=NOT_READY rows=\d+ failed=1 blockers= marketplace_on_target_database/);
  for (const [mode, rows] of [['seed', 10], ['apply'], ['unseed']]) {
    r = app(fx, mode, rows); assert.equal(r.rc, 3, `${mode}: ${r.out}`);
    has(r.out, new RegExp(`p5a_${mode}=REFUSED rows=\\d+ failed=\\d+ blockers=.*marketplace_on_target_database.*\\(nothing changed\\)`));
  }
  r = run(fx, 'verify'); assert.equal(r.rc, 0, r.out); has(r.out, /p5a_verify=PASS/);
  for (const db of ['kiorly_marketplace', 'platform']) {
    assert.equal(q(db, `select to_regclass('public."VerticalBooking"') is not null`), 't', `${db}: still ACTIVE`);
    assert.equal(q(db, `select to_regclass('public."VerticalBooking_p5_retired"') is not null`), 'f', `${db}: nothing quarantined`);
  }
  assert.equal(hashOf('kiorly_marketplace', 'VerticalBooking'), hm); assert.equal(hashOf('platform', 'VerticalBooking'), hp);
  assert.equal(q('kiorly_provider', `select count(*) from "VerticalBooking"`), '0', 'no seed row reached the owner database');
  rmSync(fx, { recursive: true });
});

test('Q-322: no default Marketplace database - if the Marketplace API container is not running the document refuses (exit 3) and changes nothing', { skip }, () => {
  const fx = reset(); assert.equal(app(fx, 'seed', 5).rc, 0); const before = hashOf('platform', 'VerticalBooking');
  rmSync(join(fx, 'ctr/kx-test-platform-api-1/dburl'));
  const r = app(fx, 'apply'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_apply=REFUSED marketplace_database=unknown/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  rmSync(fx, { recursive: true });
});

test('seed then apply then verify then reverse then unseed: counts and hashes equal at every step, measured seconds printed', { skip }, () => {
  const fx = reset(); const empty = hashOf('platform', 'VerticalBooking');
  let r = app(fx, 'seed', 60); assert.equal(r.rc, 0, r.out); has(r.out, /p5a_seed=PASS/); has(r.out, /seeded_rows_equal_in_both\s+PASS/);
  assert.equal(q('platform', `select count(*) from "VerticalBooking" where id like '${PREFIX}%'`), '60'); assert.equal(q('kiorly_provider', 'select count(*) from "VerticalBooking"'), '60');
  r = app(fx, 'seed', 5); assert.equal(r.rc, 3, 'a second seed is refused'); has(r.out, /seed_not_twice\s+FAIL/);
  const h0 = hashOf('platform', 'VerticalBooking'); assert.match(h0, /^60 [0-9a-f]{32}$/);
  r = app(fx, 'apply'); assert.equal(r.rc, 0, r.out); has(r.out, /p5a_apply=PASS rows=\d+ failed=0/); has(r.out, /RESULT apply_seconds=\d+\.\d{3} rows=60/);
  has(r.out, /equal_count_and_hash_after\s+PASS/); has(r.out, /equal_catalog_after\s+PASS/); has(r.out, /equal_grants_after\s+PASS/);
  assert.equal(tableState(), '-Q'); assert.equal(hashOf('platform', 'VerticalBooking_p5_retired'), h0, 'the quarantined table holds the same rows');
  assert.equal(q('platform', `select count(*) from pg_indexes where tablename = 'VerticalBooking_p5_retired'`), '4');
  assert.equal(q('kiorly_provider', 'select count(*) from "VerticalBooking"'), '60', 'the owner table is untouched');
  r = run(fx, 'verify'); assert.equal(r.rc, 0, r.out); has(r.out, /equal_to_recorded_baseline\s+PASS/); has(r.out, /db_log_relation_missing\s+PASS/);
  writeFileSync(join(fx, 'pg.log'), '2026-12-26T01:00:00Z ERROR:  relation "VerticalBooking" does not exist at character 15\n');
  r = run(fx, 'verify'); assert.equal(r.rc, 1, 'a logged missing-relation error (a hidden reader) fails verify'); has(r.out, /db_log_relation_missing\s+FAIL.*1 lines/);
  writeFileSync(join(fx, 'pg.log'), '');
  r = app(fx, 'reverse'); assert.equal(r.rc, 0, r.out); has(r.out, /p5a_reverse=PASS/); has(r.out, /RESULT reverse_seconds=\d+\.\d{3} rows=60/); has(r.out, /equal_to_recorded_baseline\s+PASS/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), h0);
  r = app(fx, 'unseed'); assert.equal(r.rc, 0, r.out); has(r.out, /restored_to_pre_seed_hash\s+PASS/); has(r.out, /no_drill_rows_left\s+PASS/);
  assert.equal(hashOf('platform', 'VerticalBooking'), empty); assert.equal(q('kiorly_provider', 'select count(*) from "VerticalBooking"'), '0');
  assert.doesNotMatch(r.out, new RegExp(PREFIX + 'sub'), 'no row value in the output');
  rmSync(fx, { recursive: true });
});

test('apply then reverse then apply again (a second cycle) on a non-empty table: same hash every time', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 25); const h = hashOf('platform', 'VerticalBooking');
  for (let i = 0; i < 2; i++) { let r = app(fx, 'apply'); assert.equal(r.rc, 0, r.out); assert.equal(tableState(), '-Q'); r = app(fx, 'reverse'); assert.equal(r.rc, 0, r.out); assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), h); }
  rmSync(fx, { recursive: true });
});

test('input refusals (exit 2), nothing changes', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 10); const before = hashOf('platform', 'VerticalBooking');
  for (const [mode, params, why] of [['oops', {}, 'unknown mode'], ['plan', { confirmTarget: 'x' }, 'unknown confirmTarget'], ['apply', {}, 'apply without confirmTarget'], ['reverse', {}, 'reverse without confirmTarget'], ['seed', {}, 'seed without confirmTarget'], ['unseed', {}, 'unseed without confirmTarget'], ['seed', { confirmTarget: 'platform', rows: '0' }, 'rows 0'], ['seed', { confirmTarget: 'platform', rows: '501' }, 'rows 501'], ['seed', { confirmTarget: 'platform', rows: '1;x' }, 'rows injection']]) {
    const r = run(fx, mode, params); assert.equal(r.rc, 2, `${why}: ${r.out}`);
  }
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  const nt = run(fx, 'plan', {}, { KX_LIB: join(fx, 'notest.sh') }); assert.notEqual(nt.rc, 0);
  rmSync(fx, { recursive: true });
});

const refusal = (name, mutate, want, st = 'A-') => test(`apply is REFUSED (exit 3, table unchanged) when ${name}`, { skip }, () => {
  const fx = reset(); app(fx, 'seed', 12); const before = hashOf('platform', 'VerticalBooking'); mutate(fx);
  const r = app(fx, 'apply'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_apply=REFUSED/); has(r.out, want);
  assert.equal(tableState(), st); if (st === 'A-') assert.equal(hashOf('platform', 'VerticalBooking'), before);
  rmSync(fx, { recursive: true });
});
refusal('the Provider runs on the Marketplace database (the table would be the owner table)', (fx) => writeFileSync(join(fx, 'ctr/kx-test-platform-provider-1/dburl'), 'postgresql://r:p@postgres:5432/platform\n'), /provider_not_on_marketplace_db\s+FAIL/);
refusal('the Provider is not running (the topology cannot be proved)', (fx) => rmSync(join(fx, 'ctr/kx-test-platform-provider-1/dburl')), /provider_not_on_marketplace_db\s+FAIL.*unknown/);
refusal('the owner table is missing in the owner database', () => psql('kiorly_provider', 'drop table "VerticalBooking"'), /owner_table_present\s+FAIL/);
refusal('a view depends on the table', () => psql('platform', 'create view "v_vb" as select "id" from "VerticalBooking"'), /dep_views_and_matviews\s+FAIL/);
refusal('a foreign key points at the table', () => psql('platform', 'create table "Child" (id text primary key, vb text references "VerticalBooking"("id"))'), /dep_foreign_keys_in\s+FAIL/);
refusal('the table has a foreign key to another table', () => psql('platform', 'alter table "VerticalBooking" add constraint fk_x foreign key ("dependantId") references "RegistryFacility"("id")'), /dep_foreign_keys_out\s+FAIL/);
refusal('a trigger is attached', () => psql('platform', `create function tf() returns trigger language plpgsql as 'begin return new; end'; create trigger tr before insert on "VerticalBooking" for each row execute function tf()`), /dep_triggers\s+FAIL/);
refusal('a function body names the table', () => psql('platform', `create function reads_vb() returns bigint language plpgsql as 'begin return (select count(*) from "VerticalBooking"); end'`), /dep_functions_naming_it\s+FAIL/);
refusal('a policy exists on the table', () => psql('platform', 'alter table "VerticalBooking" enable row level security; create policy p on "VerticalBooking" using (true)'), /dep_policies\s+FAIL/);
refusal('a publication covers the table', () => psql('platform', 'create publication pub_vb for table "VerticalBooking"'), /dep_publications\s+FAIL/);
refusal('the table is inherited', () => psql('platform', 'create table "VbChild" () inherits ("VerticalBooking")'), /dep_inheritance\s+FAIL/);
refusal('extended statistics exist on the table', () => psql('platform', 'create statistics st_vb on "sub", "status" from "VerticalBooking"'), /dep_extended_statistics\s+FAIL/);
refusal('both names exist', () => psql('platform', 'create table "VerticalBooking_p5_retired" (id text)'), /table_state\s+FAIL/, 'AQ');
refusal('the table does not exist at all', () => psql('platform', 'drop table "VerticalBooking"'), /table_state\s+FAIL/, '--');

test('apply is refused (exit 75) while a deploy holds the host lock', { skip, timeout: 60000 }, async () => {
  const fx = reset(); const { spawn } = await import('node:child_process');
  const holder = spawn('bash', ['-c', `exec 9>"${join(fx, 'lock')}"; flock 9; sleep 10`]);
  await new Promise((r) => setTimeout(r, 1200));
  const r = app(fx, 'apply'); const p = run(fx, 'plan'); holder.kill();
  assert.equal(r.rc, 75, r.out); assert.equal(tableState(), 'A-'); has(p.out, /host_deploy_lock_free\s+FAIL/); has(p.out, /p5a_plan=NOT_READY/);
  rmSync(fx, { recursive: true });
});

test('reverse is refused when the table is not quarantined, and is NOT blocked by a Provider on the wrong database (the way back is always open)', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 8); let r = app(fx, 'reverse'); assert.equal(r.rc, 3, r.out); has(r.out, /reverse_precondition\s+FAIL/);
  assert.equal(app(fx, 'apply').rc, 0); writeFileSync(join(fx, 'ctr/kx-test-platform-provider-1/dburl'), 'postgresql://r:p@postgres:5432/platform\n');
  r = app(fx, 'reverse'); assert.equal(r.rc, 0, r.out); has(r.out, /p5a_reverse=PASS/); assert.equal(tableState(), 'A-');
  rmSync(fx, { recursive: true });
});

test('a held lock on the table makes the rename time out and ROLL BACK (nothing changed, FAIL printed)', { skip, timeout: 60000 }, async () => {
  const fx = reset(); app(fx, 'seed', 8); const before = hashOf('platform', 'VerticalBooking');
  const { spawn } = await import('node:child_process');
  const holder = spawn('psql', ['-X', '-q', '-At', '-d', 'platform', '-c', `begin; select count(*) from "VerticalBooking"; select pg_sleep(14);`], { env: penv });
  await new Promise((r) => setTimeout(r, 1500));
  const r = app(fx, 'apply'); holder.kill();
  assert.equal(r.rc, 1, r.out); has(r.out, /rename_transaction\s+FAIL .*rolled back, nothing changed/); has(r.out, /the transaction rolled back, the table is unchanged/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  assert.equal(readFileSync(join(fx, 'state/p5a.state'), 'utf8').match(/^state=(.*)$/m)[1], 'ACTIVE');
  rmSync(fx, { recursive: true });
});

test('a difference inside the transaction (a DDL event trigger that edits a row) is caught BEFORE the commit: rollback, table unchanged', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 8); const before = hashOf('platform', 'VerticalBooking');
  psql('platform', `create function evt() returns event_trigger language plpgsql as $f$ begin execute 'update public."Vertical' || 'Booking_p5_retired" set "status" = ''X'' where "id" = (select min("id") from public."Vertical' || 'Booking_p5_retired")'; end $f$; create event trigger evt_t on ddl_command_end when tag in ('ALTER TABLE') execute function evt();`);
  const r = app(fx, 'apply'); assert.equal(r.rc, 1, r.out); has(r.out, /rename_transaction\s+FAIL .*equality failed/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  psql('platform', 'drop event trigger evt_t; drop function evt()'); rmSync(fx, { recursive: true });
});

const afterRename = (name, sql, want) => test(`a change made right after the commit is caught by the second-session check: ${name}`, { skip }, () => {
  const fx = reset(); app(fx, 'seed', 9); writeFileSync(join(fx, 'after_rename.sql'), sql);
  const r = app(fx, 'apply'); assert.equal(r.rc, 1, r.out); has(r.out, want); has(r.out, /p5a_apply=FAIL/);
  rmSync(fx, { recursive: true });
});
afterRename('a row changed', `update "VerticalBooking_p5_retired" set "status" = 'X' where "id" = '${PREFIX}1'`, /equal_count_and_hash_after\s+FAIL/);
afterRename('a row added', `insert into "VerticalBooking_p5_retired" select * from "VerticalBooking_p5_retired" limit 0; delete from "VerticalBooking_p5_retired" where "id" = '${PREFIX}2'`, /equal_count_and_hash_after\s+FAIL/);
afterRename('an index added', `create index late_idx on "VerticalBooking_p5_retired"("holdId")`, /equal_catalog_after\s+FAIL/);
afterRename('a grant added', `grant select on "VerticalBooking_p5_retired" to public`, /equal_grants_after\s+FAIL/);
afterRename('the table renamed again', `alter table "VerticalBooking_p5_retired" rename to "VerticalBooking_elsewhere"`, /state_after\s+FAIL/);

test('unseed removes ONLY the p5a-drill rows (a row of another id stays in both databases)', { skip }, () => {
  const fx = reset(); const keep = `insert into "VerticalBooking" select 'keep-1','s',null,'DENTAL',null,'o','p','sr','sn',now(),now(),'hold-keep','hid','HELD',now(),null,null,null,now(),now()`;
  psql('platform', keep); psql('kiorly_provider', keep); const h = hashOf('platform', 'VerticalBooking');
  assert.equal(app(fx, 'seed', 12).rc, 0); const r = app(fx, 'unseed'); assert.equal(r.rc, 0, r.out);
  assert.equal(hashOf('platform', 'VerticalBooking'), h); assert.equal(q('kiorly_provider', 'select count(*) from "VerticalBooking"'), '1'); assert.equal(q('platform', `select count(*) from "VerticalBooking" where id = 'keep-1'`), '1');
  has(r.out, /restored_to_pre_seed_hash\s+PASS/); rmSync(fx, { recursive: true });
});

test('reverse and seed take the host deploy lock too (exit 75)', { skip, timeout: 60000 }, async () => {
  const fx = reset(); app(fx, 'seed', 5); assert.equal(app(fx, 'apply').rc, 0); const { spawn } = await import('node:child_process');
  const holder = spawn('bash', ['-c', `exec 9>"${join(fx, 'lock')}"; flock 9; sleep 12`]); await new Promise((r) => setTimeout(r, 1200));
  const r1 = app(fx, 'reverse'); const r2 = app(fx, 'unseed'); holder.kill(); assert.equal(r1.rc, 75, r1.out); assert.equal(r2.rc, 75, r2.out); assert.equal(tableState(), '-Q');
  rmSync(fx, { recursive: true });
});

test('seed is refused when the table is quarantined and verify is read only', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 5); assert.equal(app(fx, 'apply').rc, 0);
  const r = app(fx, 'seed', 5); assert.equal(r.rc, 3, r.out); has(r.out, /seed_precondition\s+FAIL/);
  const before = readFileSync(join(fx, 'state/p5a.state'), 'utf8'); const v = run(fx, 'verify'); assert.equal(v.rc, 0, v.out); assert.equal(readFileSync(join(fx, 'state/p5a.state'), 'utf8'), before, 'verify does not write the state file');
  rmSync(fx, { recursive: true });
});

test('an event trigger that re-creates the OLD name inside the transaction is caught before the commit (the old name must be absent after the rename)', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 6); const before = hashOf('platform', 'VerticalBooking');
  psql('platform', `create function evt2() returns event_trigger language plpgsql as $f$ begin if to_regclass('public."Vertical' || 'Booking"') is null then execute 'create table public."Vertical' || 'Booking" (id text)'; end if; end $f$; create event trigger evt2_t on ddl_command_end when tag in ('ALTER TABLE') execute function evt2();`);
  const r = app(fx, 'apply'); assert.equal(r.rc, 1, r.out); has(r.out, /rename_transaction\s+FAIL .*old name is still present/);
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  psql('platform', 'drop event trigger evt2_t; drop function evt2()'); rmSync(fx, { recursive: true });
});

test('verify and reverse compare to the RECORDED baseline: a row changed while quarantined fails verify (exit 1) and is reported by reverse (the rename back still runs)', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 10); assert.equal(app(fx, 'apply').rc, 0);
  assert.equal(run(fx, 'verify').rc, 0, 'unchanged: verify passes');
  assert.equal(psql('platform', `update "VerticalBooking_p5_retired" set "status" = 'X' where "id" = '${PREFIX}1'`).status, 0);
  let r = run(fx, 'verify'); assert.equal(r.rc, 1, r.out); has(r.out, /equal_to_recorded_baseline\s+FAIL.*recorded=\[10 [0-9a-f]{8}\] now=\[10 [0-9a-f]{8}\]/); has(r.out, /p5a_verify=FAIL/);
  assert.equal(tableState(), '-Q', 'verify is read only');
  r = app(fx, 'reverse'); assert.equal(r.rc, 1, r.out); has(r.out, /equal_to_recorded_baseline\s+FAIL/); has(r.out, /rename back still runs/);
  assert.equal(tableState(), 'A-', 'the way back is never blocked: the original name is back');
  rmSync(fx, { recursive: true });
});

test('verify catches a catalog change of the quarantined table against the recorded baseline', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 6); assert.equal(app(fx, 'apply').rc, 0);
  assert.equal(psql('platform', 'create index late_idx2 on "VerticalBooking_p5_retired"("holdId")').status, 0);
  const r = run(fx, 'verify'); assert.equal(r.rc, 1, r.out); has(r.out, /catalog_equal_to_baseline\s+FAIL/);
  rmSync(fx, { recursive: true });
});

test('apply while already quarantined is REFUSED (exit 3): the precondition row fails, no baseline is overwritten, the state file stays QUARANTINED', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 7); assert.equal(app(fx, 'apply').rc, 0);
  const state0 = readFileSync(join(fx, 'state/p5a.state'), 'utf8'); const h = hashOf('platform', 'VerticalBooking_p5_retired');
  const r = app(fx, 'apply'); assert.equal(r.rc, 3, r.out); has(r.out, /apply_precondition\s+FAIL.*state is QUARANTINED/); has(r.out, /p5a_apply=REFUSED/); assert.doesNotMatch(r.out, /rename_transaction/, 'no rename was attempted');
  assert.equal(readFileSync(join(fx, 'state/p5a.state'), 'utf8'), state0, 'the recorded baseline and state are untouched');
  assert.equal(tableState(), '-Q'); assert.equal(hashOf('platform', 'VerticalBooking_p5_retired'), h);
  rmSync(fx, { recursive: true });
});

test('the row cap is enforced: more than 1,000,000 rows makes plan NOT_READY and apply REFUSED (this document is sized for TEST)', { skip, timeout: 110000 }, () => {
  const fx = reset();
  const bulk = `insert into "VerticalBooking" select 'bulk-' || n, 's', null, 'DENTAL', null, 'o', 'p', 'sr', 'sn', now(), now(), 'hold-' || n, 'hid-' || n, 'HELD', now(), null, null, null, now(), now() from generate_series(1, 1000001) n`;
  assert.equal(psql('platform', bulk).status, 0); assert.equal(q('platform', 'select count(*) from "VerticalBooking"'), '1000001');
  const p = run(fx, 'plan'); assert.equal(p.rc, 0, p.out); has(p.out, /row_cap\s+FAIL.*rows=1000001 cap=1000000/); has(p.out, /p5a_plan=NOT_READY/);
  const r = app(fx, 'apply'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_apply=REFUSED/); assert.equal(tableState(), 'A-');
  psql('platform', 'truncate "VerticalBooking"'); const ok = run(fx, 'plan'); has(ok.out, /row_cap\s+PASS.*rows=0 cap=1000000/);
  rmSync(fx, { recursive: true });
});

refusal('the Provider runs on a database that is neither the Marketplace nor the owner database', (fx) => writeFileSync(join(fx, 'ctr/kx-test-platform-provider-1/dburl'), 'postgresql://r:p@postgres:5432/somewhere_else\n'), /provider_on_owner_database\s+FAIL.*want kiorly_provider/);
refusal('a sequence is owned by a column of the table', () => psql('platform', 'create sequence vb_seq owned by "VerticalBooking"."id"'), /dep_owned_sequences\s+FAIL/);
refusal('a rule is attached to the table', () => psql('platform', 'create rule vb_rule as on delete to "VerticalBooking" do instead nothing'), /dep_rules\s+FAIL/);
refusal('a view text names the table without depending on it', () => psql('platform', `create view "v_text" as select 'VerticalBooking'::text as "x"`), /dep_view_text_naming_it\s+FAIL/);
refusal('row level security is enabled (with no policy yet)', () => psql('platform', 'alter table "VerticalBooking" enable row level security'), /dep_row_level_security\s+FAIL/);

test('plan, verify and reverse on a database with no VerticalBooking table (or with both names) stop at once with exit 3 and the word REFUSED, nothing created', { skip }, () => {
  const fx = reset(); assert.equal(psql('platform', 'drop table "VerticalBooking"').status, 0);
  let r = run(fx, 'plan'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_plan=REFUSED/); has(r.out, /table_state\s+FAIL.*NONE/);
  r = run(fx, 'verify'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_verify=REFUSED/);
  r = app(fx, 'reverse'); assert.equal(r.rc, 3, r.out); has(r.out, /p5a_reverse=REFUSED/); assert.equal(tableState(), '--');
  assert.equal(psql('platform', 'create table "VerticalBooking" (id text); create table "VerticalBooking_p5_retired" (id text)').status, 0);
  r = run(fx, 'verify'); assert.equal(r.rc, 3, r.out); has(r.out, /table_state\s+FAIL.*BOTH/); has(r.out, /nothing changed/);
  rmSync(fx, { recursive: true });
});

test('a difference between the Marketplace and the owner rows after seeding is caught (a trigger on the owner database rewrites a column)', { skip }, () => {
  const fx = reset();
  assert.equal(psql('kiorly_provider', `create function skew() returns trigger language plpgsql as 'begin new."status" := ''SKEW''; return new; end'; create trigger skew_t before insert on "VerticalBooking" for each row execute function skew()`).status, 0);
  const r = app(fx, 'seed', 6); assert.equal(r.rc, 1, r.out); has(r.out, /seeded_rows_equal_in_both\s+FAIL/); has(r.out, /p5a_seed=FAIL/);
  rmSync(fx, { recursive: true });
});

test('unseed reports a table that is not back at its pre-seed hash (a foreign row was added after the seed)', { skip }, () => {
  const fx = reset(); assert.equal(app(fx, 'seed', 5).rc, 0);
  assert.equal(psql('platform', `insert into "VerticalBooking" select 'late-1','s',null,'DENTAL',null,'o','p','sr','sn',now(),now(),'hold-late','hid','HELD',now(),null,null,null,now(),now()`).status, 0);
  const r = app(fx, 'unseed'); assert.equal(r.rc, 1, r.out); has(r.out, /restored_to_pre_seed_hash\s+FAIL/); has(r.out, /no_drill_rows_left\s+PASS/);
  rmSync(fx, { recursive: true });
});

test('the in-transaction check reports a renamed table that vanished (an event trigger drops it): the message names the new name, rollback, table unchanged', { skip }, () => {
  const fx = reset(); app(fx, 'seed', 5); const before = hashOf('platform', 'VerticalBooking');
  psql('platform', `create function evt3() returns event_trigger language plpgsql as $f$ begin if to_regclass('public."Vertical' || 'Booking_p5_retired"') is not null then execute 'drop table public."Vertical' || 'Booking_p5_retired"'; end if; end $f$; create event trigger evt3_t on ddl_command_end when tag in ('ALTER TABLE') execute function evt3();`);
  const r = app(fx, 'apply'); assert.equal(r.rc, 1, r.out); has(r.out, /rename_transaction\s+FAIL .*the new name is missing/);
  psql('platform', 'drop event trigger evt3_t; drop function evt3()');
  assert.equal(tableState(), 'A-'); assert.equal(hashOf('platform', 'VerticalBooking'), before);
  rmSync(fx, { recursive: true });
});

test('the document is delete-free outside the one seed-scoped DELETE, never drops, truncates, cascades or updates, and the SSM parameters are exactly three', { skip: false }, () => {
  const s = readFileSync(SCRIPT, 'utf8'); const code = s.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(code, /\bdrop\s+(table|database|schema|index|column|constraint)\b/i); assert.doesNotMatch(code, /\btruncate\b/i); assert.doesNotMatch(code, /\bcascade\b/i); assert.doesNotMatch(code, /\bupdate\s+(public\.)?"/i);
  assert.equal((code.match(/\bdelete\s+from\b/gi) ?? []).length, 1, 'exactly one DELETE'); assert.match(code, /delete from public\."%s" where "id" like %s/);
  assert.equal((code.match(/alter table public\."\$1" rename to "\$2"/gi) ?? []).length, 1, 'exactly one structural statement');
  assert.deepEqual([...new Set(s.match(/\{\{[A-Za-z]+\}\}/g))].sort(), ['{{confirmTarget}}', '{{mode}}', '{{rows}}']);
  assert.doesNotMatch(s.replace(/\{\{(mode|confirmTarget|rows)\}\}/g, ''), /\{\{|\}\}/, 'no stray double brace (SSM would read it as a parameter)');
  const tf = readFileSync(join(AR, 'providersplit-p5a.tf'), 'utf8'); const name = tf.match(/name\s+=\s+"(kiorly-test-provider-split-p5a)"/)?.[1]; assert.equal(name, 'kiorly-test-provider-split-p5a');
  const glob = /^kiorly-test-provider-split-.*$/; assert.ok(glob.test(name), 'covered by the existing T-11 prefix pattern: no role or policy change');
  for (const deny of ['kiorly-test-provider-p5a', 'kiorly-test-provider-splitp5a', 'kiorly-prod-provider-split-p5a', 'kiorly-live-provider-split-p5a', 'kiorly-test-db-split-p5a']) assert.ok(!glob.test(deny), deny);
  assert.equal(tf.match(/sha256\(local\.p5a_script\) == local\.p5a_sha/) !== null, true, 'plan-time hash precondition');
  if (!process.env.P5A_SCRIPT) assert.equal(createHashOfFile(join(AR, 'providersplit-p5a.sh')), tf.match(/p5a_sha\s+=\s+"([0-9a-f]{64})"/)?.[1], 'the reviewed sha256 constant equals the file');
});
import { createHash } from 'node:crypto';
function createHashOfFile(f) { return createHash('sha256').update(readFileSync(f)).digest('hex'); }
