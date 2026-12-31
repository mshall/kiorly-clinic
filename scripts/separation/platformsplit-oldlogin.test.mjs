// AH-C2 A2 (F3 of the 31 Dec 2026 critical-path map): the platform roles apply/reverse/check/split documents took the OLD LOGIN role as the literal `kiorly_platform`,
// although the real host login is `platform`. It is now a parameter (psql variable `old` / env KX_PLATFORM_OLD_LOGIN), exactly like the database name (O-1, platformsplit-dbname.test.mjs):
// default `platform`, accepted names exactly `platform` and `kiorly_platform`, a role that does not exist is refused before any change.
// Static checks and stubbed wrapper runs always run. The scratch checks use throwaway postgres:16 containers this file creates and removes (labels kiorly.owner / kiorly.purpose, no published port,
// no volume, synthetic roles and passwords only); they are skipped when docker is unavailable. No TEST, no LIVE, no AWS, no network target.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const APPLY = rd('platformsplit-roles-apply.sql');
const REVERSE = rd('platformsplit-roles-reverse.sql');
const SPLIT = rd('platformsplit-roles-split.sh');
const CHECK = rd('platformsplit-roles-check.sh');
const code = (s) => s.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n').replace(/--[^\n]*/g, '');

// ---------- static ----------
test('S1 no bare kiorly_platform ROLE literal in apply and reverse: the only occurrences are the two allowlist lines and the refusal message', () => {
  for (const d of [APPLY, REVERSE]) {
    const hits = code(d).split('\n').filter((l) => /\bkiorly_platform\b/.test(l));
    for (const l of hits) assert.match(l, /IN \('platform', 'kiorly_platform'\)|refused: (kdb|old) must be platform or kiorly_platform/, `bare literal: ${l}`);
    assert.equal(hits.length, 4, hits.join('\n'));
  }
});

test('S2 every old-login use is the parameter: GRANT/REVOKE bridge, default privileges, ownership statements', () => {
  assert.match(code(APPLY), /GRANT kiorly_platform_migrator TO :"old";/);
  assert.equal((code(APPLY).match(/FOR ROLE :"old"/g) ?? []).length, 4);
  assert.match(code(REVERSE), /REVOKE kiorly_platform_migrator FROM :"old";/);
  assert.match(code(REVERSE), /ALTER SCHEMA public OWNER TO :"old";/);
  assert.match(code(REVERSE), /ALTER DATABASE :"kdb" OWNER TO :"old";/);
  assert.equal((code(REVERSE).match(/FOR ROLE :"old"/g) ?? []).length, 2);
  assert.equal((code(REVERSE).match(/current_setting\('kiorly\.old_login'\)/g) ?? []).length, 4);
});

test('S3 the guard (default platform, allowlist, role must exist) comes before any change in apply and reverse, and prints the name only', () => {
  for (const d of [APPLY, REVERSE]) {
    assert.match(d, /^\\set old platform$/m);
    assert.match(d, /:'old' IN \('platform', 'kiorly_platform'\) AND EXISTS \(SELECT 1 FROM pg_roles WHERE rolname = :'old'\)/);
    assert.ok(d.indexOf('old_ok') < d.search(/ALTER DATABASE|ALTER ROLE|CREATE ROLE|FOR r IN|ALTER SCHEMA|GRANT |REVOKE /), 'the guard comes before any change');
    assert.match(d, /^\\echo old_login=:old$/m);
    assert.doesNotMatch(code(d), /\bDROP\s+(DATABASE|ROLE|SCHEMA|TABLE)\b/i);
  }
});

test('S4 wrapper and check take the old login from KX_PLATFORM_OLD_LOGIN (default platform), allowlist before the first docker call', () => {
  for (const w of [SPLIT, CHECK]) {
    assert.match(w, /^OLD="\$\{KX_PLATFORM_OLD_LOGIN:-platform\}"$/m);
    assert.match(w, /case "\$OLD" in platform\|kiorly_platform\) ;; \*\) echo "refused: old login name not in the allowlist"; exit 2;; esac/);
    assert.ok(code(w).indexOf('old login name not in the allowlist') < code(w).indexOf('docker'), 'allowlist before the first docker call');
  }
  assert.match(SPLIT, /-v kdb="\$DB" -v old="\$OLD"/);
  assert.match(CHECK, /R_OLD="\$OLD"/);
  assert.doesNotMatch(code(CHECK), /R_OLD=kiorly_platform\b/);
});

// ---------- stubbed wrapper runs ----------
function runWrapper(repl, env) {
  const root = mkdtempSync(join(tmpdir(), 'old-wrap-'));
  try {
    const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run'));
    const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
    put('flock', 'exit 0');
    put('sha256sum', 'exec shasum -a 256 "$@"');
    put('docker', `echo "$*" >> "${join(root, 'docker.log')}"; case "$1" in exec) cat >/dev/null; echo 1;; esac`);
    writeFileSync(join(root, 'lib.sh'), 'KX_ENV=test\nKX_DB_MODE=host\nkx_secret_get() { echo \'{"kiorly_platform_migrator_password":"x"}\'; }\n');
    let s = SPLIT; for (const [k, v] of Object.entries(repl)) s = s.split(k).join(v);
    writeFileSync(join(root, 'run.sh'), s);
    const r = spawnSync('/bin/bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin`, KX_LIB: join(root, 'lib.sh'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), ...env } });
    let log = ''; try { log = readFileSync(join(root, 'docker.log'), 'utf8'); } catch { /* none */ }
    return { ...r, log };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const sha = (x) => createHash('sha256').update(x).digest('hex');
const repl = { '{{action}}': 'dry', '@@APPLY_SQL@@': APPLY.replace(/\n$/, ''), '@@REVERSE_SQL@@': REVERSE.replace(/\n$/, ''), '@@APPLY_SHA@@': sha(APPLY), '@@REVERSE_SHA@@': sha(REVERSE) };

test('W1 the split wrapper defaults the old login to platform and passes -v old=platform to psql', () => {
  const r = runWrapper(repl, {});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.log, /-v kdb=platform -v old=platform/);
});

test('W2 the split wrapper still accepts kiorly_platform explicitly (backward compatible) and refuses every other name before any docker call', () => {
  const ok = runWrapper(repl, { KX_PLATFORM_OLD_LOGIN: 'kiorly_platform' });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.log, /-v old=kiorly_platform/);
  for (const bad of ['postgres', 'Platform', 'platform ', 'platform;drop', "x' or '1'='1", 'kiorly_provider', 'kiorly_platform_owner']) {
    const r = runWrapper(repl, { KX_PLATFORM_OLD_LOGIN: bad });
    assert.equal(r.status, 2, `${JSON.stringify(bad)}: ${r.stdout}`);
    assert.match(r.stdout, /refused: old login name not in the allowlist/);
    assert.equal(r.log, '', 'no docker call');
  }
});

// ---------- scratch postgres:16 ----------
const docker = spawnSync('docker', ['info'], { encoding: 'utf8' }).status === 0;
const owner = process.env.KIORLY_SCRATCH_OWNER ?? 'claude';
const purpose = process.env.KIORLY_SCRATCH_PURPOSE ?? 'platform-oldlogin';
const sh = (args, input) => spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 1 << 26 });
const pw = () => randomBytes(12).toString('hex');
const T = { skip: docker ? false : 'docker unavailable' };
const TABLES = ['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent', 'PayWebhookInbox', 'InboundEventInbox', '_prisma_migrations'];
const FIXTURE = `${TABLES.map((t) => `create table public."${t}" (id int);`).join(' ')} create function public.f() returns int language sql as $$ select 1 $$;`;
const FOREIGN = ['kiorly_marketplace_jobs', 'kiorly_marketplace_migrator', 'kiorly_marketplace_runtime', 'kiorly_provider_jobs', 'kiorly_provider_migrator', 'kiorly_provider_runtime'];

function container(oldRoles) {
  const name = `scratch-oldlogin-${randomBytes(4).toString('hex')}`;
  const adminPw = pw();
  const r = sh(['run', '-d', '--rm', '--name', name, '--label', `kiorly.owner=${owner}`, '--label', `kiorly.purpose=${purpose}`, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', 'postgres:16']);
  assert.equal(r.status, 0, r.stderr);
  const su = (db, q, vars = [], input) => { const a = ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1']; for (const v of vars) a.push('-v', v); if (!input) a.push('-c', q); return sh(a, input); };
  const val = (db, q) => su(db, q).stdout.trim();
  for (let i = 0; i < 60; i++) { if (su('postgres', 'select 1').status === 0) { spawnSync('sleep', ['2']); if (su('postgres', 'select 1').status === 0) break; } spawnSync('sleep', ['1']); }
  for (const q of [...oldRoles.map((x) => `create role ${x} login`), 'create database platform', 'create database kiorly_provider', 'create database kiorly_marketplace', 'revoke all on database kiorly_provider from public', 'revoke all on database kiorly_marketplace from public', 'revoke all on database platform from public']) assert.equal(su('postgres', q).status, 0, q);
  assert.equal(su('platform', FIXTURE).status, 0);
  const doc = (d, vars = {}, mode = 'commit', db = 'platform') => su(db, '', Object.entries({ pw_mig: pw(), pw_run: pw(), pw_jobs: pw(), ...vars }).map(([k, x]) => `${k}=${x}`), `BEGIN;\n${d}\n${mode === 'commit' ? 'COMMIT;' : 'ROLLBACK;'}\n`);
  return { name, adminPw, su, val, doc, rm: () => sh(['rm', '-fv', name]) };
}

const snapshot = (c) => c.val('platform', "select string_agg(c.relname||':'||pg_get_userbyid(c.relowner), ',' order by c.relname) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','S')") + '|'
  + c.val('postgres', "select pg_get_userbyid(datdba)||':'||(select count(*) from pg_roles where rolname like 'kiorly_platform\\_%') from pg_database where datname='platform'");

let A; // only the real login `platform` exists (the real TEST host state per ruling A7)
let B; // only the legacy login kiorly_platform exists
before(() => { if (!docker) return; A = container(['platform']); B = container(['kiorly_platform']); });
after(() => { if (docker) { A?.rm(); B?.rm(); } });

test('D1 default (old=platform) on a host that has only the real login: apply makes the migrator the bridge of platform and attaches default privileges FOR ROLE platform', T, () => {
  const r = A.doc(APPLY);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /old_login=platform/);
  assert.equal(A.val('postgres', "select pg_has_role('platform','kiorly_platform_migrator','member')"), 't');
  assert.equal(A.val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'kiorly_platform_owner');
  assert.equal(A.val('platform', "select count(*) from pg_default_acl d where pg_get_userbyid(d.defaclrole)='platform'"), '4', 'tables, sequences, functions (schema) and the global function revoke for the old login');
  // the real login still has its data access through the bridge (never left without it)
  assert.equal(A.val('platform', `select string_agg(has_table_privilege('platform', c.oid, 'SELECT,INSERT,UPDATE,DELETE')::text, ',') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname = 'PatientProfile'`), 'true');
  assert.equal(A.val('platform', "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','S') and pg_get_userbyid(c.relowner) = 'platform'"), '0');
  assert.equal(A.val('postgres', "select count(*) from pg_roles where rolname = 'kiorly_platform'"), '0', 'nothing named kiorly_platform was created');
});

test('D2 apply is idempotent with the real login', T, () => {
  const r = A.doc(APPLY);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(A.val('postgres', "select pg_has_role('platform','kiorly_platform_migrator','member')"), 't');
});

test('D3 a role that does not exist is refused before any change (apply and reverse; legacy name on a host that lacks it; explicit and default)', T, () => {
  const before0 = snapshot(A);
  for (const doc of [APPLY, REVERSE]) {
    const r = A.doc(doc, { old: 'kiorly_platform' });
    assert.notEqual(r.status, 0, 'the legacy role does not exist on this host');
    assert.match(r.stderr + r.stdout, /refused: old must be platform or kiorly_platform and that role must exist|division by zero/i);
  }
  assert.equal(snapshot(A), before0, 'no change');
  const before1 = snapshot(B);
  for (const doc of [APPLY, REVERSE]) {
    const r = B.doc(doc); // default old=platform, which does not exist on B
    assert.notEqual(r.status, 0);
    assert.match(r.stderr + r.stdout, /refused: old must be platform or kiorly_platform and that role must exist|division by zero/i);
  }
  assert.equal(snapshot(B), before1, 'no change, no role created');
  assert.equal(B.val('postgres', "select count(*) from pg_roles where rolname like 'kiorly_platform\\_%'"), '0');
});

test('D4 nonsense names are refused and change nothing', T, () => {
  const s0 = snapshot(A);
  for (const bad of ['postgres', 'kiorly_provider_runtime', '', 'PLATFORM', 'platform ', 'platform"; DROP DATABASE platform; --', "x'; select 1; --"]) {
    for (const doc of [APPLY, REVERSE]) {
      const r = A.doc(doc, { old: bad });
      assert.notEqual(r.status, 0, `${JSON.stringify(bad)} must be refused`);
    }
  }
  assert.equal(snapshot(A), s0);
  assert.equal(A.val('postgres', "select count(*) from pg_database where datname='platform'"), '1');
});

// the reverse document restores ownership to the `old` it is given (D5: platform; D6: kiorly_platform), never to a fixed name
test('D5 reverse with the real login: ownership, schema, database and default privileges go back to platform; the bridge ends; LOGIN removed from the new roles; nothing dropped', T, () => {
  const r = A.doc(REVERSE);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(A.val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'platform');
  assert.equal(A.val('platform', "select pg_get_userbyid(nspowner) from pg_namespace where nspname='public'"), 'platform');
  assert.equal(A.val('platform', "select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','S') and pg_get_userbyid(c.relowner) <> 'platform'"), '0');
  assert.equal(A.val('postgres', "select pg_has_role('platform','kiorly_platform_migrator','member')"), 'f');
  assert.equal(A.val('postgres', "select count(*) from pg_roles where rolname in ('kiorly_platform_migrator','kiorly_platform_runtime','kiorly_platform_jobs') and rolcanlogin"), '0');
  assert.equal(A.val('postgres', "select count(*) from pg_roles where rolname like 'kiorly_platform\\_%'"), '4');
  // apply again after the reverse works and re-attaches the bridge
  assert.equal(A.doc(APPLY).status, 0);
  assert.equal(A.val('postgres', "select pg_has_role('platform','kiorly_platform_migrator','member')"), 't');
});

test('D6 old=kiorly_platform keeps the legacy behaviour on a host that has that login (apply, reverse, ownership returns to kiorly_platform)', T, () => {
  const r = B.doc(APPLY, { old: 'kiorly_platform' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /old_login=kiorly_platform/);
  assert.equal(B.val('postgres', "select pg_has_role('kiorly_platform','kiorly_platform_migrator','member')"), 't');
  assert.equal(B.val('platform', "select count(*) from pg_default_acl d where pg_get_userbyid(d.defaclrole)='kiorly_platform'"), '4');
  const rv = B.doc(REVERSE, { old: 'kiorly_platform' });
  assert.equal(rv.status, 0, rv.stderr);
  assert.equal(B.val('postgres', "select pg_get_userbyid(datdba) from pg_database where datname='platform'"), 'kiorly_platform');
  assert.equal(B.val('postgres', "select pg_has_role('kiorly_platform','kiorly_platform_migrator','member')"), 'f');
});

// ---------- A3 on the same scratch: the platform rolecheck document in both phases against a real database ----------
function runCheck(c, phase, bag, extraEnv = {}) {
  const root = mkdtempSync(join(tmpdir(), 'old-check-'));
  try {
    const ip = sh(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', c.name]).stdout.trim();
    sh(['exec', '-u', 'root', c.name, 'sh', '-c', `grep -q " postgres$" /etc/hosts || echo "${ip} postgres" >> /etc/hosts`]);
    writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nkx_secret_get() { printf '%s' '${JSON.stringify(bag)}'; }\n`);
    writeFileSync(join(root, 'run.sh'), CHECK.replaceAll('{{view}}', 'all').replaceAll('{{phase}}', phase));
    const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', maxBuffer: 1 << 26, env: { PATH: process.env.PATH, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: c.name, ...extraEnv } });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const summary = (out) => Object.fromEntries((out.match(/^SUMMARY .*$/m)?.[0] ?? '').split(' ').slice(1).map((kv) => kv.split('=')));
const rows = (out, re) => out.split('\n').filter((l) => re.test(l));

test('P1 rolecheck scratch, phase=bridge (default): bridge assertions hold with the real login, failures=0', T, () => {
  const p = { m: pw(), r: pw(), j: pw(), o: pw() };
  for (const f of FOREIGN) assert.equal(A.su('postgres', `create role ${f} login`).status, 0);
  assert.equal(A.su('postgres', `alter role platform password '${p.o}'`).status, 0);
  assert.equal(A.doc(APPLY, { pw_mig: p.m, pw_run: p.r, pw_jobs: p.j }).status, 0);
  const bag = { kiorly_platform_migrator_password: p.m, kiorly_platform_runtime_password: p.r, kiorly_platform_jobs_password: p.j, platform_password: p.o };
  const r = runCheck(A, 'bridge', bag);
  assert.equal(r.status, 0, rows(r.out, /FAIL|refused|could not/).join('\n'));
  assert.equal(summary(r.out).failures, '0');
  assert.match(r.out, /^c22 cat g expect=\[t\] PASS$/m);
  assert.match(r.out, /^c28 cat g expect=\[t\] PASS$/m);
  assert.doesNotMatch(r.out, /^c27 |^o04 |c22 info/m);
  A.phaseBag = bag;
});

test('P2 rolecheck scratch, phase=retired against NOLOGIN: failures=0, o04 is SQLSTATE 28000, c27 passes, c22 is information only', T, () => {
  assert.equal(A.su('postgres', 'alter role platform nologin').status, 0);
  const r = runCheck(A, 'retired', A.phaseBag);
  assert.equal(r.status, 0, rows(r.out, /FAIL|refused|could not/).join('\n'));
  assert.equal(summary(r.out).failures, '0');
  assert.match(r.out, /^o04 deny platform->platform expect=28000 PASS$/m);
  assert.match(r.out, /^c27 cat d expect=\[f\] PASS$/m);
  assert.match(r.out, /^c22 info phase=retired membership=t /m);
  assert.doesNotMatch(r.out, /^c22 cat/m);
  const bridge = runCheck(A, 'bridge', A.phaseBag);
  assert.doesNotMatch(bridge.out, /^c27 |^o04 /m, 'the retired-only rows never appear in the default phase');
});

test('P3 rolecheck scratch, phase=retired with an old login that still logs in: failures >= 1 (o04 fails)', T, () => {
  assert.equal(A.su('postgres', 'alter role platform login').status, 0);
  const r = runCheck(A, 'retired', A.phaseBag);
  assert.equal(r.status, 1);
  assert.match(r.out, /^o04 deny platform->platform expect=28000 FAIL\(got=ok\)$/m);
  assert.match(r.out, /^c27 cat d expect=\[f\] FAIL\(got=t\)$/m);
  assert.ok(Number(summary(r.out).failures) >= 2);
});

test('P4 the check refuses a missing old login (c28) as a finding and refuses a name outside the allowlist before any docker call', T, () => {
  const r = runCheck(A, 'bridge', A.phaseBag, { KX_PLATFORM_OLD_LOGIN: 'kiorly_platform' });
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /^c28 cat g expect=\[t\] FAIL\(got=f\)$/m);
  const bad = runCheck(A, 'bridge', A.phaseBag, { KX_PLATFORM_OLD_LOGIN: 'postgres' });
  assert.equal(bad.status, 2);
  assert.match(bad.out, /refused: old login name not in the allowlist/);
});
