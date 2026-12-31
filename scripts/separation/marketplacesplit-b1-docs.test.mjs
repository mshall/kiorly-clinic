// AH-C2 Phase B window B1 (Marketplace): static guard for the inert role-split, rolecheck and rollback documents.
// Pure file reads: no AWS, no tofu, no database. Mirrors the Provider/platform document guards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const rolesTf = rd('marketplacesplit-roles.tf');
const split = rd('marketplacesplit-roles-split.sh');
const check = rd('marketplacesplit-roles-check.sh');
const rbTf = rd('marketplacesplit-b1-rollback.tf');
const rb = rd('marketplacesplit-b1-rollback.sh');
const apply = rd('marketplacesplit-roles-apply.sql');
const reverse = rd('marketplacesplit-roles-reverse.sql');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const all = [rolesTf, split, check, rbTf, rb, apply, reverse].join('\n');

test('three fixed T-11 documents under the marketplace-split prefix, no IAM or permission resource', () => {
  const names = [...(rolesTf + rbTf).matchAll(/name\s+=\s+"(kiorly-test-marketplace-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['kiorly-test-marketplace-split-b1-rollback', 'kiorly-test-marketplace-split-rolecheck', 'kiorly-test-marketplace-split-rolesplit']);
  assert.equal(((rolesTf + rbTf).match(/Purpose = "T-11"/g) ?? []).length, 3);
  assert.doesNotMatch(rolesTf + rbTf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
});

test('the four roles are exactly owner, migrator, runtime, jobs, one fixed database', () => {
  for (const r of ['owner', 'migrator', 'runtime', 'jobs']) assert.match(apply, new RegExp(`kiorly_marketplace_${r}`));
  assert.equal((apply.match(/CREATE ROLE/g) ?? []).length, 2); // owner NOLOGIN + the three LOGIN roles in one statement
  assert.match(split, /^DB=kiorly_marketplace$/m);
  assert.match(check, /DB=kiorly_marketplace/);
});

test('rolesplit and rolecheck never DROP; DROP DATABASE exists only in the rollback, for the fixed name', () => {
  assert.doesNotMatch(code(split + check + apply + reverse), /\bDROP\s+(DATABASE|ROLE|SCHEMA)\b/i);
  const rbc = code(rb);
  assert.equal((rbc.match(/DROP DATABASE/g) ?? []).length, 1);
  assert.match(rbc, /DROP DATABASE \$DB"/);
  assert.match(rb, /^DB=kiorly_marketplace$/m);
  assert.doesNotMatch(code(rbTf), /DROP/);
});

test('rollback fails closed: confirm text, empty-database guards, exit 7, TEST host, deploy lock', () => {
  assert.match(rbTf, /allowedPattern = "\^\(check\|drop\)\$"/);
  assert.match(rbTf, /allowedPattern = "\^\(drop-empty-kiorly_marketplace\)\?\$"/);
  assert.match(rb, /\[ "\$CF" = "drop-empty-kiorly_marketplace" \]/);
  for (const g of ['user_relations', 'large_objects', 'ledger_present', 'other_sessions', 'marketplace_container_on_this_db']) assert.match(rb, new RegExp(`g ${g} `));
  assert.match(rb, /exit 7/);
  assert.ok(code(rb).indexOf('exit 7') < code(rb).indexOf('DROP DATABASE'), 'guards before the drop');
  assert.match(rb, /\[ "\$KX_ENV" = "test" \]/);
  assert.match(rb, /flock -n 9/);
});

test('hash-checked SQL: placeholders, both hashes compared before any database work', () => {
  for (const p of ['@@APPLY_SQL@@', '@@REVERSE_SQL@@', '@@APPLY_SHA@@', '@@REVERSE_SHA@@']) assert.match(split, new RegExp(p));
  assert.match(rolesTf, /sha256\(local\.marketplace_roles_apply_sql\)/);
  assert.match(split, /exit 6/);
  assert.ok(split.indexOf('exit 6') < split.indexOf('kx_secret_get'));
});

test('jobs grants only OutboxEvent and InboxEvent; no money-table grant or revoke rule; pay ledger absence is asserted', () => {
  assert.match(apply, /ARRAY\['OutboxEvent','InboxEvent'\]/);
  assert.doesNotMatch(code(apply), /Payment|Ledger|PayLink|Payout/);
  assert.match(check, /c30 d 0 .*'LedgerEntry','LedgerTx'/);
  assert.equal((check.match(/'(LedgerEntry|LedgerTx|Payout|PaymentIntent|PaymentAttempt|PaymentDispute|PaymentMethodToken|Refund|PayLink|PayLinkIssue|PayRoutingDecision|PayWebhookInbox|PspSettlementFile|PspSettlementLine|PspSetting|PayKillSwitch|PayMatchSignal|PayOrgProviderPref|PayFraudAssessment)'/g) ?? []).length, 19);
});

test('rolecheck counts table-dependent checks separately on an empty database', () => {
  assert.match(check, /SKIP_TABLE_ABSENT/);
  assert.match(check, /skipped_table_absent=\$SKIP/);
});

test('no secret value, account id, principal or shell tracing; terraform interpolation not used in scripts', () => {
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(split + check + rb, /set -x|echo[^\n]*\$pw[mrj]\b|echo[^\n]*\$pg\b/);
  const strip = (s) => s.replace(/\$\{(KX_(LIB|LOCK|PG_CONTAINER|RUN|HOST_ENV)|5):-[^}]*\}/g, '');
  for (const s of [split, check, rb]) assert.doesNotMatch(strip(s), /\$\{/);
  assert.match(rolesTf, /file\("\$\{path\.module\}\/marketplacesplit-roles-check\.sh"\)/);
  assert.match(rbTf, /file\("\$\{path\.module\}\/marketplacesplit-b1-rollback\.sh"\)/);
});

test('static pins: pipefail on the psql pipe, rolecheck exit gated on failures, emptiness guard counts pg_class kinds', () => {
  assert.match(split, /set -o pipefail/);
  assert.match(check, /RESULT FAIL"; exit 1/);
  assert.doesNotMatch(check, /RESULT FAIL"\n?exit 0/);
  const rbc = code(rb);
  assert.match(rbc, /relkind in \('r','p','m','v','S','f'\)/);
  assert.match(rbc, /pg_largeobject_metadata/);
  assert.match(rbc, /from pg_type t join pg_namespace/);
  assert.match(rbc, /from pg_proc p join pg_namespace/);
  assert.match(rbc, /from pg_extension where extname <> 'plpgsql'/);
  assert.doesNotMatch(rbc, /information_schema\.tables/);
});

// Behavioural, no real docker or database: a stub `docker`, a stand-in `flock` and a fake host library on a temp PATH.
const sha = (t) => createHash('sha256').update(t).digest('hex');
function harness(scriptName, params, { render, dockerBody, bag = '{}' }) {
  const root = mkdtempSync(join(tmpdir(), 'mpb1-'));
  const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run'));
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', 'exit 0');
  put('docker', `echo "$@" >> "${root}/docker.log"\n${dockerBody}`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test; KX_DB_MODE=host\nkx_secret_get() { printf '%s' '${bag}'; }\nkx_secret_put() { :; }\n`);
  writeFileSync(join(root, 'host.env'), 'KX_DATABASES="platform kiorly_marketplace"\nKX_PRODUCTS="platform kiorly_marketplace"\n');
  let t = render(readFileSync(join(dir, scriptName), 'utf8'));
  for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_HOST_ENV: join(root, 'host.env'), KX_PG_CONTAINER: 'stub' } });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, log };
}
const renderSplit = (t) => t.replace('@@APPLY_SQL@@', () => apply.replace(/\n$/, '')).replace('@@REVERSE_SQL@@', () => reverse.replace(/\n$/, '')).replace('@@APPLY_SHA@@', sha(apply)).replace('@@REVERSE_SHA@@', sha(reverse));
// -c queries (P helper) succeed with canned values; the SQL piped on stdin (run_sql) fails like a broken psql
const splitDocker = 'case "$*" in *" -c "*) case "$*" in *"count(*) from pg_database"*) echo 1;; *server_version*) echo 16.0;; *) echo "x|0";; esac;; *) cat >/dev/null; echo "ERROR: 42P01: simulated SQL failure inside transaction" >&2; exit 3;; esac';

for (const [action, ok] of [['apply', 'applied=yes'], ['reverse', 'reversed=yes'], ['dry', 'roles_after_rollback']]) {
  test(`rolesplit ${action}: a failing psql gives a non-zero exit and no success line`, () => {
    const r = harness('marketplacesplit-roles-split.sh', { action }, { render: renderSplit, dockerBody: splitDocker, bag: JSON.stringify({ kiorly_marketplace_migrator_password: 'a', kiorly_marketplace_runtime_password: 'b', kiorly_marketplace_jobs_password: 'c' }) });
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /simulated SQL failure/);
    assert.doesNotMatch(r.out, new RegExp(ok));
  });
}

test('rolecheck: failed assertions exit non-zero', () => {
  const bag = JSON.stringify({ kiorly_marketplace_migrator_password: 'a', kiorly_marketplace_runtime_password: 'b', kiorly_marketplace_jobs_password: 'c' });
  const r = harness('marketplacesplit-roles-check.sh', { view: 'all', phase: 'bridge' }, { render: (t) => t, bag, dockerBody: 'case "$*" in *" -c "*) case "$*" in *"count(*) from pg_database where datname"*) echo 1;; *) echo "mismatch";; esac;; *) cat >/dev/null; echo "ERROR: 42501" >&2; exit 3;; esac' });
  assert.match(r.out, /RESULT FAIL/);
  assert.equal(r.status, 1, r.out);
});

const rbDocker = (rels) => `case "$*" in *" -c "*) case "$*" in *"count(*) from pg_database where datname"*) echo 1;; *"from pg_class c join pg_namespace"*) echo ${rels};; *to_regclass*) echo f;; *) echo 0;; esac;; *) cat >/dev/null;; esac`;
test('rollback: a database holding only a materialized view (pg_class count 1, information_schema empty) is refused, nothing dropped', () => {
  const r = harness('marketplacesplit-b1-rollback.sh', { action: 'drop', confirm: 'drop-empty-kiorly_marketplace' }, { render: (t) => t, dockerBody: rbDocker(1) });
  assert.equal(r.status, 7, r.out);
  assert.match(r.out, /guard user_relations value=1 expected=0/);
  assert.match(r.out, /guards_ok=no/);
  assert.doesNotMatch(r.log, /DROP DATABASE|DROP ROLE/);
});
test('rollback: an empty database passes the guards and is dropped', () => {
  const r = harness('marketplacesplit-b1-rollback.sh', { action: 'drop', confirm: 'drop-empty-kiorly_marketplace' }, { render: (t) => t, dockerBody: rbDocker(0) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /guards_ok=yes/);
  assert.match(r.log, /DROP DATABASE kiorly_marketplace/);
});

// Non-relation objects are invisible to pg_class: each must refuse the drop on its own (the stub returns 1 only for the named guard query).
const rbDockerOnly = (marker) => `case "$*" in *" -c "*) case "$*" in *"count(*) from pg_database where datname"*) echo 1;; *"${marker}"*) echo 1;; *to_regclass*) echo f;; *) echo 0;; esac;; *) cat >/dev/null;; esac`;
for (const [name, marker, guard] of [['an enum-only database', 'from pg_type t join pg_namespace', 'user_types'], ['a function-only database', 'from pg_proc p join pg_namespace', 'user_routines'], ['an extension-only database', 'from pg_extension where', 'user_extensions']]) {
  test(`rollback: ${name} is refused (guard ${guard}), nothing dropped`, () => {
    const r = harness('marketplacesplit-b1-rollback.sh', { action: 'drop', confirm: 'drop-empty-kiorly_marketplace' }, { render: (t) => t, dockerBody: rbDockerOnly(marker) });
    assert.equal(r.status, 7, r.out);
    assert.match(r.out, new RegExp(`guard ${guard} value=1 expected=0`));
    assert.match(r.out, /guards_ok=no/);
    assert.doesNotMatch(r.log, /DROP DATABASE|DROP ROLE/);
  });
}

// Q-022: the user_types guard must count every domain (an array domain has typcategory 'A') and must keep ignoring only auto array types.
const typesSql = rb.split('\n').find((l) => l.startsWith('g user_types ')).replace(/^g user_types "\$\(P "\$DB" "/, '').replace(/"\)" 0$/, '');
test('rollback user_types predicate: every domain is counted without a category filter; only base-type arrays are skipped', () => {
  assert.match(typesSql, /t\.typtype in \('d','e','r','m'\)/);
  assert.match(typesSql, /t\.typtype = 'b' and t\.typcategory <> 'A'/);
  assert.doesNotMatch(typesSql, /and t\.typcategory <> 'A' and \(/, 'a top-level array-category filter would hide array domains');
  assert.match(typesSql, /t\.typtype = 'c' and exists \(select 1 from pg_class k where k\.oid = t\.typrelid and k\.relkind = 'c'\)/);
});

// Real PostgreSQL, opt-in: KX_TEST_PG_CONTAINER=<scratch container with psql as user postgres>; synthetic objects only, never a shared database.
const pgC = process.env.KX_TEST_PG_CONTAINER;
const pg = (db, sql, input) => spawnSync('docker', ['exec', '-i', pgC, 'psql', '-U', 'postgres', '-d', db, '-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', ...(sql ? ['-c', sql] : [])], { encoding: 'utf8', input });
for (const [name, ddl, want] of [['empty', 'select 1', 0], ['array domain', 'create domain xs as integer[]', 1], ['scalar domain', 'create domain d1 as integer', 1], ['enum', "create type e as enum ('a')", 1], ['range', 'create type r as range (subtype=int4)', 2], ['standalone composite', 'create type cmp as (a int)', 1], ['table with its auto array type only', 'create table tb(a int)', 0]]) {
  test(`rollback user_types on real PostgreSQL: ${name} counts ${want}`, { skip: !pgC && 'set KX_TEST_PG_CONTAINER to a scratch PostgreSQL container' }, () => {
    pg('postgres', 'drop database if exists qp_q022'); pg('postgres', 'create database qp_q022');
    try {
      assert.equal(pg('qp_q022', ddl).status, 0);
      const r = pg('qp_q022', null, typesSql);
      assert.equal(r.stdout.trim(), String(want), r.stderr);
    } finally { pg('postgres', 'drop database if exists qp_q022'); }
  });
}
