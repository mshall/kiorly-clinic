// AH-C2 criterion 3 (platform database): static and stub guards for the inert `kiorly-test-platform-split-rolecheck` SSM document, plus an opt-in scratch run.
// Pure file reads and a stubbed `docker`: no AWS, no tofu, no real database. The scratch run (PLATFORM_ROLECHECK_SCRATCH=1) uses a throwaway container with synthetic roles only.
// Mirrors providersplit-roles-check.sh / marketplacesplit-roles-check.sh; the table, role and sample lists are read from rolecheck-matrix.mjs CONFIGS (the platform entry), never invented here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIGS, rolesOf, foreignLoginRoles, SCRATCH_PREFIX } from './rolecheck-matrix.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const check = rd('platformsplit-roles-check.sh');
const tf = rd('platformsplit-roles.tf');
const apply = rd('platformsplit-roles-apply.sql');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const cfg = CONFIGS.find((c) => c.key === 'platform');
const roles = rolesOf(cfg);

test('one fixed T-11 rolecheck document, view allowlist, same shape as the Provider and Marketplace ones, no IAM resource', () => {
  const names = [...tf.matchAll(/name\s+=\s+"(kiorly-test-platform-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['kiorly-test-platform-split-rolecheck', 'kiorly-test-platform-split-rolesplit']);
  assert.match(tf, /resource "aws_ssm_document" "platform_split_rolecheck"/);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 2);
  assert.match(tf, /file\("\$\{path\.module\}\/platformsplit-roles-check\.sh"\)/);
  assert.match(tf, /allowedPattern = "\^\(catalog\|negative\|all\)\$", default = "all"/);
  assert.match(tf, /phase = \{ type = "String", .* allowedPattern = "\^\(bridge\|retired\)\$", default = "bridge" \}/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\(local\.platform_roles_check_script\)\)/);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.doesNotMatch(tf, /No rolecheck document for the platform yet/);
});

test('script: view allowlist, TEST host only, database allowlist, four roles of the matrix config', () => {
  assert.match(check, /^V="\{\{view\}\}"$/m);
  assert.match(check, /case "\$V" in catalog\|negative\|all\) ;; \*\) echo "refused: unknown view"; exit 2;; esac/);
  assert.match(check, /\[ "\$KX_ENV" = "test" \] \|\| \{ echo "refused: not the TEST host"; exit 2; \}/);
  assert.match(check, /DB="\$\{KX_PLATFORM_DB:-platform\}"/);
  assert.match(check, /case "\$DB" in platform\|kiorly_platform\) ;; \*\) echo "refused: database name not in the allowlist"; exit 2;; esac/);
  for (const [k, v] of Object.entries({ R_OWN: roles.owner, R_MIG: roles.migrator, R_RUN: roles.runtime, R_JOB: roles.jobs })) assert.match(check, new RegExp(`${k}=${v}\\b`));
  assert.match(check, /R_OLD="\$OLD"/);
  assert.match(check, /^OLD="\$\{KX_PLATFORM_OLD_LOGIN:-platform\}"$/m);
  assert.equal(cfg.oldLogin, 'platform');
  assert.equal(cfg.db, 'platform');
  for (const r of ['migrator', 'runtime', 'jobs']) assert.match(check, new RegExp(`\\.kiorly_platform_${r}_password`));
  assert.match(apply, /kiorly_platform_owner/);
});

test('script reads the table and role lists of the matrix config (platform entry), not its own', () => {
  for (const t of cfg.sample) assert.match(check, new RegExp(`public\\."${t}"`));
  for (const t of cfg.jobs) assert.match(check, new RegExp(`public\\."${t}"`));
  for (const t of cfg.jobsReadDenied) assert.match(check, new RegExp(`public\\."${t}"`));
  assert.match(check, new RegExp(`ARRAY\\[.*\\]|'${cfg.jobs[0]}','${cfg.jobs[1]}'`));
  for (const r of foreignLoginRoles(cfg)) assert.ok(check.includes(r), `foreign login role ${r} is swept`);
  assert.equal(foreignLoginRoles(cfg).length, 6);
  assert.deepEqual(cfg.money, [], 'platform has no money-table read-only rule (grant document 6b is not copied), so no money block is asserted');
  assert.doesNotMatch(code(apply), /Payment|LedgerTx|Payout/);
  assert.doesNotMatch(code(check), /MONEYQ|pay_ledger_guard|P0001/);
});

test('script: per-table sweep cells (R1): foreign logins x tables, jobs outside the pair, runtime TRUNCATE and the ledger; count is added to denials_checked', () => {
  const c = code(check);
  assert.match(c, /SW sweepA /);
  assert.match(c, /SW sweepB /);
  assert.match(c, /SW sweepC /);
  assert.match(c, /SW sweepL /);
  assert.match(c, /DN=\$\(\(DN\+cells\)\)/);
  assert.match(c, /FAIL=\$\(\(FAIL\+viol\)\)/);
  assert.match(c, /sweep_foreign_logins_present=/);
});

test('script: the PayWebhookInbox and InboundEventInbox jobs denials (Q-436, F1) are explicit cells', () => {
  assert.match(check, /T j08 deny \$R_JOB "\$pwj" \$DB 42501 'insert into public\."PayWebhookInbox" default values'/);
  assert.match(check, /T j09 deny \$R_JOB "\$pwj" \$DB 42501 'select count\(\*\) from public\."PayWebhookInbox"'/);
  assert.match(check, /T j10 deny \$R_JOB "\$pwj" \$DB 42501 'select count\(\*\) from public\."InboundEventInbox"'/);
});

test('no DROP, no secret, no account id, no tracing, no password echo; terraform interpolation not used in the script', () => {
  // the only DROP text is the denial probe r13 (a statement the runtime role must be refused, inside BEGIN ... ROLLBACK)
  const drops = code(check).split('\n').filter((l) => /\bDROP\s+(DATABASE|ROLE|SCHEMA|TABLE)\b/i.test(l));
  assert.equal(drops.length, 1);
  assert.match(drops[0], /T r13 deny \$R_RUN .* 'drop table public\."PatientProfile"'/);
  assert.doesNotMatch(check, /\b\d{12}\b|arn:aws|(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(check, /set -x|echo[^\n]*\$pw[mrjo]\b|echo[^\n]*\$pg\b|note[^\n]*\$pw[mrjo]\b/);
  assert.doesNotMatch(check, /\$\{(var|local|path|data|each|module)\./); // no terraform interpolation (shell parameter expansion is fine)
  assert.match(check, /PGOPTIONS='-c default_transaction_read_only=on/);
});

test('the SUMMARY line carries the three counters the verifier reads, and a failed assertion fails the document', () => {
  assert.match(check, /echo "SUMMARY view=\$V grants_checked=\$GR denials_checked=\$DN failures=\$FAIL catalog_checks=\$CAT"/);
  assert.match(check, /RESULT FAIL"; exit 1/);
  assert.doesNotMatch(check, /RESULT FAIL"\n?exit 0/);
});

// ---------------------------------------------------------------- behavioural, stubbed docker
function harness(params, { dockerBody = 'exit 0', bag = '{}', env = 'test', extraEnv = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pfrc-'));
  const bin = join(root, 'bin'); mkdirSync(bin);
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('docker', `echo "$@" >> "${root}/docker.log"\n${dockerBody}`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=${env}\nkx_secret_get() { printf '%s' '${bag}'; }\n`);
  let t = check; for (const [k, v] of Object.entries({ phase: 'bridge', ...params })) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: 'stub', ...extraEnv } });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, log };
}
const goodBag = JSON.stringify({ kiorly_platform_migrator_password: 'a', kiorly_platform_runtime_password: 'b', kiorly_platform_jobs_password: 'c' });

test('stub: an unknown view, a non-TEST host, a foreign database name and a missing bag key are refused before any docker call', () => {
  let r = harness({ view: 'x;drop' }, { bag: goodBag }); assert.equal(r.status, 2); assert.match(r.out, /refused: unknown view/); assert.equal(r.log, '');
  r = harness({ view: 'all' }, { bag: goodBag, env: 'live' }); assert.equal(r.status, 2); assert.match(r.out, /refused: not the TEST host/); assert.equal(r.log, '');
  r = harness({ view: 'all' }, { bag: goodBag, extraEnv: { KX_PLATFORM_DB: 'kiorly_provider' } }); assert.equal(r.status, 2); assert.match(r.out, /database name not in the allowlist/); assert.equal(r.log, '');
  r = harness({ view: 'all' }, { bag: JSON.stringify({ kiorly_platform_migrator_password: 'a' }) }); assert.equal(r.status, 2); assert.match(r.out, /role passwords are not in the bag/); assert.equal(r.log, '');
});

test('stub: failing assertions give RESULT FAIL and a non-zero exit (the SSM document fails)', () => {
  const r = harness({ view: 'all' }, { bag: goodBag, dockerBody: 'case "$*" in *" -c "*) case "${@: -1}" in "select 1") echo 1;; "select count(*) from pg_roles where rolname in (\'kiorly_marketplace"*) echo 6;; *) echo "mismatch";; esac;; *) cat >/dev/null; echo "ERROR: 42501" >&2; exit 3;; esac' });
  assert.match(r.out, /RESULT FAIL/);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /SUMMARY view=all grants_checked=\d+ denials_checked=\d+ failures=[1-9]/);
});


// ---------------------------------------------------------------- exit-code contract, fail-closed guards, mutant pins (stubbed docker)
// a docker stub that answers the preflight, the foreign-login count, the sweep queries and every real-role login from environment variables
const fakeDocker = 'last="${@: -1}"\ncase "$*" in *" -h postgres "*) cat >/dev/null; case "$STUB_LOGIN" in ok) ;; *) echo "ERROR:  $STUB_LOGIN" >&2;; esac; exit 0;; esac\n'
  + 'case "$last" in "select 1") echo 1;; *"count(*), count(*) filter"*) echo "${STUB_SWEEP:-5|0}";; "select count(*) from pg_roles where rolname in (\'kiorly_marketplace"*) echo "${STUB_FOREIGN:-6}";; *"string_agg(datname"*) echo kiorly_provider;; "show server_version") echo 18;; *) echo MISMATCH;; esac';
const stub = (env, view = 'all') => harness({ view }, { bag: goodBag, dockerBody: fakeDocker, extraEnv: { STUB_LOGIN: 'ok', ...env } });
const row = (out, re) => out.split('\n').filter((l) => re.test(l));

test('exit code 2 = could not check: unreachable server or database, missing bag key, fewer than 6 foreign logins (never 1, never 0)', () => {
  let r = harness({ view: 'all' }, { bag: goodBag, dockerBody: 'exit 1' });
  assert.equal(r.status, 2, r.out); assert.match(r.out, /could not check: the database server is not reachable/); assert.doesNotMatch(r.out, /SUMMARY|RESULT/);
  r = harness({ view: 'all' }, { bag: goodBag, dockerBody: 'case "$*" in *"-d platform "*) exit 1;; esac; echo 1' });
  assert.equal(r.status, 2, r.out); assert.match(r.out, /could not check: the database is not reachable/);
  r = harness({ view: 'all' }, { bag: 'not json at all' }); assert.equal(r.status, 2, r.out); assert.doesNotMatch(r.out, /RESULT PASS/);
  for (const n of [0, 3, 5, 7]) { r = stub({ STUB_FOREIGN: String(n) }); assert.equal(r.status, 2, `foreign=${n}: ${r.out}`); assert.match(r.out, new RegExp(`could not check: sweep_foreign_logins_present=${n} of 6`)); assert.doesNotMatch(r.out, /SUMMARY|RESULT PASS/); }
  r = stub({ STUB_FOREIGN: 'x' }); assert.equal(r.status, 2, r.out);
  r = stub({ STUB_FOREIGN: '3' }, 'negative'); assert.notEqual(r.status, 0); assert.doesNotMatch(r.out, /could not check: sweep_foreign/, 'the negative view does not run the sweep');
  r = stub({ STUB_FOREIGN: '6' }); assert.equal(r.status, 1, 'findings (the stub mismatches every catalog row) are exit 1, not 2'); assert.match(r.out, /RESULT FAIL/);
});
test('script source: contract header, unexpected-error trap to 2, docker presence check, six foreign logins asserted, no exit 5 and no bare exit 1 outside RESULT FAIL', () => {
  assert.match(check, /Exit-code contract: 0 = clean .* 1 = findings .* 2 = could not check/);
  assert.match(check, /^trap '.*exit 2' ERR$/m);
  assert.match(check, /command -v docker >\/dev\/null 2>&1 \|\| \{ echo "could not check: docker is not available"; exit 2; \}/);
  assert.match(check, /\[ "\$FPRESENT" = 6 \] \|\| \{ echo "could not check: sweep_foreign_logins_present=\$FPRESENT of 6/);
  assert.doesNotMatch(code(check), /exit 5\b/);
  assert.deepEqual(code(check).match(/exit 1\b/g), ['exit 1'], 'the only exit 1 is the RESULT FAIL line');
});
test('sweep guard: cells=0, a non-numeric answer and violations are findings, only a positive cell count with 0 violations passes (kills the cells=0 guard mutant)', () => {
  for (const [sw, re] of [['0|0', /sweep FAIL\(got=0\|0\)/], ['|', /sweep FAIL\(got=\|\)/], ['abc|x', /sweep FAIL\(got=abc\|x\)/], ['0|1', /sweep FAIL\(got=0\|1\)/], ['5|2', /sweep d cells=5 violations=2 FAIL\(violations=2\)/]]) {
    const r = stub({ STUB_SWEEP: sw });
    for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.equal(row(r.out, new RegExp(`^${id} .*`)).length, 1);
    for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(r.out, new RegExp(`^${id} `))[0], re, `${id} with ${sw}`);
    assert.equal(r.status, 1, r.out); assert.match(r.out, /RESULT FAIL/);
  }
  const ok = stub({ STUB_SWEEP: '5|0' });
  for (const id of ['sweepA', 'sweepB', 'sweepC', 'sweepL']) assert.match(row(ok.out, new RegExp(`^${id} `))[0], /sweep d cells=5 violations=0 PASS$/);
  assert.match(check, /\[ "\$cells" = 0 \]/);
});
test('deny comparison: a denial passes only on the exact expected SQLSTATE; a permitted statement, a wrong code and a failed allow are findings (kills the always-ok mutant)', () => {
  let r = stub({ STUB_LOGIN: 'ok' });
  assert.match(row(r.out, /^r10 /)[0], /^r10 deny kiorly_platform_runtime->platform expect=42501 FAIL\(got=ok\)$/);
  assert.match(row(r.out, /^j08 /)[0], /FAIL\(got=ok\)$/); assert.match(row(r.out, /^r28 /)[0], /FAIL\(got=ok\)$/);
  assert.match(row(r.out, /^r01 /)[0], /^r01 allow kiorly_platform_runtime->platform expect=ok PASS$/);
  r = stub({ STUB_LOGIN: '42501' });
  assert.match(row(r.out, /^r10 /)[0], /expect=42501 PASS$/);
  assert.match(row(r.out, /^r27 /)[0], /expect=42883 FAIL\(got=42501\)$/, 'a different SQLSTATE than expected is a finding');
  assert.match(row(r.out, /^r28 /)[0], /expect=28P01 FAIL\(got=42501\)$/);
  assert.match(row(r.out, /^r01 /)[0], /expect=ok FAIL\(got=42501\)$/, 'an allow that is refused is a finding');
  r = stub({ STUB_LOGIN: '42P01' });
  assert.match(row(r.out, /^r10 /)[0], /expect=42501 FAIL\(got=42P01\)$/);
  assert.match(check, /\[ "\$code" = "\$exp" \] && ok=1/);
});
test('hardened catalog rows: jobs TRUNCATE/TRIGGER/REFERENCES (c25), no foreign login CONNECT on the platform database (c26), the old login in the other-database CONNECT check (c15)', () => {
  assert.match(check, /CA c25 d 0 ".*has_table_privilege\('\$R_JOB', c\.oid, 'TRUNCATE'\).*'TRIGGER'\).*'REFERENCES'\)\)"/);
  assert.match(check, /CA c26 d 0 "select count\(\*\) from pg_roles r where r\.rolname in \(\$FQ\) and has_database_privilege\(r\.rolname, '\$DB', 'CONNECT'\)" postgres/);
  assert.match(check, /CA c15 d 0 ".*unnest\(array\['\$R_MIG','\$R_RUN','\$R_JOB','\$R_OLD'\]\)/);
});
test('evidence wording: the header and the output say the 123 threshold is met by the per-table catalog sweep, never by refused statements', () => {
  assert.match(check, /The 123 threshold is met by the per-table catalog sweep, NEVER by refused statements alone/);
  assert.match(check, /note "denials_breakdown per_table_catalog_sweep_cells=\$SWC catalog_absence_checks=\$CD refused_statements=\$BD/);
  const r = stub({}); assert.match(r.out, /denials_breakdown per_table_catalog_sweep_cells=\d+ catalog_absence_checks=\d+ refused_statements=\d+/);
  assert.match(tf, /Exit 0 clean, 1 findings, 2 could not check/);
});

// ---------------------------------------------------------------- opt-in scratch run (real PostgreSQL in a throwaway container, synthetic roles, no AWS, no credential)
// PLATFORM_ROLECHECK_SCRATCH=1 PLATFORM_BASELINE_DIR=<.../split/baseline/platform/migrations> node --test scripts/separation/platformsplit-roles-check-doc.test.mjs
const scratchOn = process.env.PLATFORM_ROLECHECK_SCRATCH === '1' && !!process.env.PLATFORM_BASELINE_DIR;
const sh = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });

function scratchRun({ mutateSql = '', adminSql = '' } = {}) {
  const name = `${SCRATCH_PREFIX}pfrc-${Math.random().toString(16).slice(2, 10)}`;
  const adminPw = Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  const pw = { migrator: `m${Math.random().toString(16).slice(2, 12)}`, runtime: `r${Math.random().toString(16).slice(2, 12)}`, jobs: `j${Math.random().toString(16).slice(2, 12)}` };
  const made = sh(['run', '-d', '--rm', '--tmpfs', '/var/lib/postgresql', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', process.env.PLATFORM_ROLECHECK_IMAGE ?? 'postgres:18']);
  assert.equal(made.status, 0, String(made.stderr).slice(0, 200));
  let root;
  try {
    for (let i = 0; i < 60; i++) { if (sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0) break; spawnSync('sleep', ['1']); }
    const su = (db, sql, vars = []) => { const a = ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1']; for (const v of vars) a.push('-v', v); const x = sh(a, sql); assert.equal(x.status, 0, `SQL failed (${db}): ${String(x.stderr).split('\n')[0].slice(0, 160)}`); return x.stdout.trim(); };
    // the document logs in with `-h postgres`: map that name to the container's non-loopback address so pg_hba demands scram (loopback is trust in the image)
    const ip = sh(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim();
    assert.equal(sh(['exec', '-u', 'root', name, 'sh', '-c', `echo "${ip} postgres" >> /etc/hosts`]).status, 0);
    su('postgres', 'create database platform; revoke all on database platform from public;');
    for (const c of CONFIGS.filter((x) => x.key !== 'platform')) su('postgres', `create database ${c.db}; revoke all on database ${c.db} from public;`);
    su('postgres', 'create role platform login nosuperuser;');
    for (const role of foreignLoginRoles(cfg)) su('postgres', `create role ${role} login nosuperuser;`);
    const baseline = spawnSync('bash', ['-c', `cat "${process.env.PLATFORM_BASELINE_DIR}"/*/migration.sql 2>/dev/null || cat "${process.env.PLATFORM_BASELINE_DIR}"/*.sql`], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
    su('platform', baseline);
    su('platform', 'create table if not exists public._prisma_migrations (id text);');
    const vars = [`pw_mig=${pw.migrator}`, `pw_run=${pw.runtime}`, `pw_jobs=${pw.jobs}`];
    su('platform', apply, vars);
    if (mutateSql) su('platform', mutateSql);
    if (adminSql) su('postgres', adminSql);
    root = mkdtempSync(join(tmpdir(), 'pfrc-scratch-'));
    writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nkx_secret_get() { printf '%s' '${JSON.stringify({ kiorly_platform_migrator_password: pw.migrator, kiorly_platform_runtime_password: pw.runtime, kiorly_platform_jobs_password: pw.jobs })}'; }\n`);
    writeFileSync(join(root, 'run.sh'), check.replaceAll('{{view}}', 'all').replaceAll('{{phase}}', 'bridge'));
    const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', maxBuffer: 1 << 28, env: { PATH: process.env.PATH, KX_LIB: join(root, 'kxlib.sh'), KX_PG_CONTAINER: name } });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { sh(['rm', '-fv', name]); if (root) rmSync(root, { recursive: true, force: true }); }
}
const summary = (out) => Object.fromEntries((out.match(/^SUMMARY .*$/m)?.[0] ?? '').split(' ').slice(1).map((kv) => kv.split('=')));

test('scratch: real baseline plus the real grant document, document run as the real roles: failures=0 and denials_checked >= 123', { skip: !scratchOn }, () => {
  const r = scratchRun();
  const s = summary(r.out);
  console.log(`SCRATCH_RESULT ${JSON.stringify(s)}`);
  assert.equal(r.status, 0, r.out.split('\n').filter((l) => /FAIL|refused/.test(l)).join('\n'));
  assert.equal(s.failures, '0');
  assert.ok(Number(s.denials_checked) >= 123, `denials_checked=${s.denials_checked}`);
  assert.match(r.out, /RESULT PASS/);
});

test('scratch: a weakened runtime role (TRUNCATE granted) is caught', { skip: !scratchOn }, () => {
  const r = scratchRun({ mutateSql: 'grant truncate on public."FlagValue" to kiorly_platform_runtime;' });
  assert.notEqual(r.status, 0);
  assert.notEqual(summary(r.out).failures, '0');
});

// the four database mutants that survived PR 1096 (reviewer record 270, M9 to M11 and M15): each is one grant added after the real grant document, and each must now be a finding
const mutants = {
  'jobs TRUNCATE on InboxEvent (M9)': { mutateSql: 'grant truncate on public."InboxEvent" to kiorly_platform_jobs;', row: /^c25 cat d expect=\[0\] FAIL/m },
  'jobs TRIGGER on a table (M10)': { mutateSql: 'grant trigger on public."FlagValue" to kiorly_platform_jobs;', row: /^c25 cat d expect=\[0\] FAIL/m },
  'a foreign login granted CONNECT on the platform database, no table privilege (M11)': { adminSql: 'grant connect on database platform to kiorly_marketplace_runtime;', row: /^c26 cat d expect=\[0\] FAIL/m },
  'the old login granted CONNECT on another database (M15)': { adminSql: 'grant connect on database kiorly_provider to platform;', row: /^c15 cat d expect=\[0\] FAIL/m },
};
for (const [name, m] of Object.entries(mutants)) {
  test(`scratch mutant killed: ${name}`, { skip: !scratchOn }, () => {
    const r = scratchRun(m);
    assert.equal(r.status, 1, r.out.split('\n').filter((l) => /FAIL|refused|could not/.test(l)).join('\n'));
    assert.match(r.out, m.row);
    assert.notEqual(summary(r.out).failures, '0');
  });
}
