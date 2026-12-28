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

test('section 6a revokes jobs on InboundEventInbox, guarded by to_regclass (idempotent)', () => {
  const i = sql.indexOf('6a.'); assert.ok(i > 0);
  const block = sql.slice(i, sql.indexOf('-- 6b.'));
  assert.match(block, /to_regclass\('public\."InboundEventInbox"'\) IS NOT NULL/);
  assert.match(block, /REVOKE ALL ON TABLE public\."InboundEventInbox" FROM kiorly_provider_jobs/);
  assert.ok(sql.indexOf('6a.') > sql.indexOf('-- 6. jobs grants') && sql.indexOf('6a.') < sql.indexOf('-- 6b.'), '6a sits after the grant loop, before 6b');
});

const sh = (a, input) => spawnSync('docker', a, { input, encoding: 'utf8', timeout: 120000 });
// Scratch proof (needs docker). Opt in: ROLECHECK_SCRATCH=1. Throwaway postgres:16, synthetic tables, removed on exit.
test('scratch postgres 16: a database that already holds the old jobs grant loses it, twice, same ACL digest', { skip: process.env.ROLECHECK_SCRATCH !== '1' }, () => {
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
    const priv = () => su(`select has_table_privilege('kiorly_provider_jobs','public."InboundEventInbox"','SELECT,INSERT,UPDATE,DELETE'), has_table_privilege('kiorly_provider_jobs','public."OutboxEvent"','SELECT');`);
    const acl = () => su("select md5(string_agg(c.relname||':'||coalesce(c.relacl::text,''), ';' order by c.relname)) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S')");
    su(sql, vars);
    su('grant select, insert, update, delete on table public."InboundEventInbox" to kiorly_provider_jobs;'); // the pre-existing (old document) grant
    assert.equal(priv(), 't|t', 'precondition: the old grant is present');
    su(sql, vars); const a1 = acl();
    assert.equal(priv(), 'f|t', 'jobs lost InboundEventInbox, kept the outbox');
    su(sql, vars); assert.equal(acl(), a1, 'second apply: same ACL digest');
    assert.equal(priv(), 'f|t');
  } finally { sh(['rm', '-fv', name]); }
});
