import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { scratchLabels, labelArgs } from '../ci/docker-scratch-gc.mjs';

const DOC = new URL('../../infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql', import.meta.url);
const sql = readFileSync(DOC, 'utf8');

test('section 6 does not grant jobs on InboundEventInbox (C3 F1, provider)', () => {
  const m = sql.match(/FOREACH t IN ARRAY (ARRAY\[[^\]]*\]) LOOP\s*\n\s*IF to_regclass\(format\('public\.%I', t\)\) IS NOT NULL THEN\s*\n\s*EXECUTE format\('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I TO kiorly_provider_jobs'/);
  assert.ok(m, 'jobs grant loop present');
  assert.ok(!m[1].includes('InboundEventInbox'), 'InboundEventInbox is not in the jobs array');
  assert.ok(m[1].includes('OutboxEvent') && m[1].includes('InboxEvent'), 'outbox and inbox pair kept');
});

test('Q-436: section 6 does not grant jobs on PayWebhookInbox; the jobs array is exactly the outbox/inbox pair', () => {
  const m = sql.match(/FOREACH t IN ARRAY (ARRAY\[[^\]]*\]) LOOP\s*\n\s*IF to_regclass\(format\('public\.%I', t\)\) IS NOT NULL THEN\s*\n\s*EXECUTE format\('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I TO kiorly_provider_jobs'/);
  assert.ok(m, 'jobs grant loop present');
  assert.ok(!m[1].includes('PayWebhookInbox'), 'PayWebhookInbox is not in the jobs array');
  assert.deepEqual([...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort(), ['InboxEvent', 'OutboxEvent']);
});

test('Q-436: section 6c has an idempotent guarded revoke of an old jobs grant on PayWebhookInbox', () => {
  const i = sql.indexOf('-- 6c.'); assert.ok(i > 0, 'section 6c present');
  const block = sql.slice(i, sql.indexOf('-- 7.'));
  assert.match(block, /to_regclass\('public\."PayWebhookInbox"'\) IS NOT NULL/);
  assert.match(block, /REVOKE ALL ON TABLE public\."PayWebhookInbox" FROM kiorly_provider_jobs/);
  assert.ok(block.includes('jobs_pay_webhook_inbox_revoked=true'));
  assert.ok(sql.indexOf('-- 6c.') > sql.indexOf('-- 6b.') && sql.indexOf('-- 6c.') < sql.indexOf('-- 7.'), '6c sits after the money read-only section, before default privileges');
});

const CHECK = new URL('../../infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-check.sh', import.meta.url);
const check = readFileSync(CHECK, 'utf8');
test('Q-436: provider rolecheck c13 allows jobs only OutboxEvent and InboxEvent', () => {
  const line = check.split('\n').find((l) => l.includes(' CA c13 '));
  assert.ok(line, 'c13 catalog check present');
  assert.ok(line.includes("c.relname not in ('OutboxEvent','InboxEvent')"), 'c13 allow-list is exactly the jobs pair');
  assert.ok(!line.includes('PayWebhookInbox') && !line.includes('InboundEventInbox'), 'no inbox exception in c13');
});
test('Q-436: provider rolecheck denies jobs SELECT and INSERT on PayWebhookInbox; runtime SELECT stays allowed', () => {
  assert.match(check, /T j08 deny \$R_JOB "\$pwj" \$DB 42501 'insert into public\."PayWebhookInbox" default values'/);
  assert.match(check, /T j09 deny \$R_JOB "\$pwj" \$DB 42501 'select count\(\*\) from public\."PayWebhookInbox"'/);
  assert.match(check, /T r29 allow \$R_RUN "\$pwr" \$DB ok 'select count\(\*\) from public\."PayWebhookInbox"'/);
});

test('section 6a revokes jobs on InboundEventInbox, guarded by to_regclass (idempotent)', () => {
  const i = sql.indexOf('6a.'); assert.ok(i > 0);
  const block = sql.slice(i, sql.indexOf('-- 6b.'));
  assert.match(block, /to_regclass\('public\."InboundEventInbox"'\) IS NOT NULL/);
  assert.match(block, /REVOKE ALL ON TABLE public\."InboundEventInbox" FROM kiorly_provider_jobs/);
  assert.ok(sql.indexOf('6a.') > sql.indexOf('-- 6. jobs grants') && sql.indexOf('6a.') < sql.indexOf('-- 6b.'), '6a sits after the grant loop, before 6b');
});

const sh = (a, input) => spawnSync('docker', a, { input, encoding: 'utf8', timeout: 120000 });
// Scratch proof (needs docker). Opt in: ROLECHECK_SCRATCH=1. Throwaway postgres:16, synthetic tables, removed on exit.
test('Q-436 scratch postgres 16: a database that already holds the old jobs grants loses InboundEventInbox and PayWebhookInbox, twice, same ACL digest; runtime keeps PayWebhookInbox SELECT', { skip: process.env.ROLECHECK_SCRATCH !== '1' }, () => {
  const name = `scratch-rolecheck-${randomBytes(4).toString('hex')}`;
  const c = sh(['run', '-d', '--rm', ...labelArgs(scratchLabels('providersplit-roles-apply-test', 1)), '--tmpfs', '/var/lib/postgresql', '--name', name, '-e', `POSTGRES_PASSWORD=${randomBytes(12).toString('hex')}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', 'postgres:16']);
  assert.equal(c.status, 0, String(c.stderr).slice(0, 200));
  try {
    for (let i = 0; i < 60; i++) { if (sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0) break; spawnSync('sleep', ['1']); }
    const su = (s, vars = []) => { const x = sh(['exec', '-i', name, 'psql', '-U', 'postgres', '-d', 'kiorly_provider', '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', ...vars.flatMap((v) => ['-v', v])], s); assert.equal(x.status, 0, String(x.stderr).slice(0, 300)); return x.stdout.trim(); };
    assert.equal(sh(['exec', name, 'psql', '-U', 'postgres', '-c', 'create database kiorly_provider']).status, 0);
    su('create role kiorly_provider login nosuperuser;');
    su(['OutboxEvent', 'InboundEventInbox', 'InboxEvent', 'PayWebhookInbox'].map((t) => `create table public."${t}" (id int);`).join('\n') + 'create table if not exists public._prisma_migrations (id text);');
    const vars = ['pw_mig=a1', 'pw_run=b2', 'pw_jobs=c3'];
    const priv = () => su(`select (select string_agg(p||':'||has_table_privilege('kiorly_provider_jobs','public."InboundEventInbox"',p), ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p) || '|' || has_table_privilege('kiorly_provider_jobs','public."OutboxEvent"','SELECT');`);
    const payPriv = () => su(`select string_agg(p||':'||has_table_privilege('kiorly_provider_jobs','public."PayWebhookInbox"',p), ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p`);
    const payRun = () => su(`select has_table_privilege('kiorly_provider_runtime','public."PayWebhookInbox"','SELECT')::text || '|' || has_table_privilege('kiorly_provider_runtime','public."PayWebhookInbox"','INSERT')::text`);
    const acl = () => su("select md5(string_agg(c.relname||':'||coalesce(c.relacl::text,''), ';' order by c.relname)) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S')");
    su(sql, vars);
    su('grant select, insert, update, delete on table public."InboundEventInbox" to kiorly_provider_jobs; grant select on table public."PayWebhookInbox" to kiorly_provider_jobs;'); // the pre-existing (old document) grants
    assert.equal(priv(), 'DELETE:true,INSERT:true,SELECT:true,UPDATE:true|true', 'precondition: the old InboundEventInbox grant is present');
    assert.match(payPriv(), /SELECT:true/, 'precondition: the old PayWebhookInbox SELECT grant is present');
    su(sql, vars); const a1 = acl();
    assert.equal(priv(), 'DELETE:false,INSERT:false,SELECT:false,UPDATE:false|true', 'jobs lost InboundEventInbox, kept the outbox');
    assert.equal(payPriv(), 'DELETE:false,INSERT:false,SELECT:false,UPDATE:false', 'jobs lost every privilege on PayWebhookInbox');
    assert.equal(payRun(), 'true|false', 'runtime keeps SELECT on PayWebhookInbox and cannot write it');
    su(sql, vars); assert.equal(acl(), a1, 'second apply: same ACL digest');
    assert.equal(priv(), 'DELETE:false,INSERT:false,SELECT:false,UPDATE:false|true');
    assert.equal(payPriv(), 'DELETE:false,INSERT:false,SELECT:false,UPDATE:false');
  } finally { sh(['rm', '-fv', name]); }
});
