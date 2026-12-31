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
  for (const [k, v] of Object.entries({ R_OWN: roles.owner, R_MIG: roles.migrator, R_RUN: roles.runtime, R_JOB: roles.jobs, R_OLD: cfg.prefix })) assert.match(check, new RegExp(`${k}=${v}\\b`));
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
  let t = check; for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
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
  r = harness({ view: 'all' }, { bag: JSON.stringify({ kiorly_platform_migrator_password: 'a' }) }); assert.equal(r.status, 5); assert.match(r.out, /role passwords are not in the bag/); assert.equal(r.log, '');
});

test('stub: failing assertions give RESULT FAIL and a non-zero exit (the SSM document fails)', () => {
  const r = harness({ view: 'all' }, { bag: goodBag, dockerBody: 'case "$*" in *" -c "*) echo "mismatch";; *) cat >/dev/null; echo "ERROR: 42501" >&2; exit 3;; esac' });
  assert.match(r.out, /RESULT FAIL/);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /SUMMARY view=all grants_checked=\d+ denials_checked=\d+ failures=[1-9]/);
});

// ---------------------------------------------------------------- opt-in scratch run (real PostgreSQL in a throwaway container, synthetic roles, no AWS, no credential)
// PLATFORM_ROLECHECK_SCRATCH=1 PLATFORM_BASELINE_DIR=<.../split/baseline/platform/migrations> node --test scripts/separation/platformsplit-roles-check-doc.test.mjs
const scratchOn = process.env.PLATFORM_ROLECHECK_SCRATCH === '1' && !!process.env.PLATFORM_BASELINE_DIR;
const sh = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });

function scratchRun({ mutateSql = '' } = {}) {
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
    su('postgres', 'create role kiorly_platform login nosuperuser;');
    for (const role of foreignLoginRoles(cfg)) su('postgres', `create role ${role} login nosuperuser;`);
    const baseline = spawnSync('bash', ['-c', `cat "${process.env.PLATFORM_BASELINE_DIR}"/*/migration.sql 2>/dev/null || cat "${process.env.PLATFORM_BASELINE_DIR}"/*.sql`], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
    su('platform', baseline);
    su('platform', 'create table if not exists public._prisma_migrations (id text);');
    const vars = [`pw_mig=${pw.migrator}`, `pw_run=${pw.runtime}`, `pw_jobs=${pw.jobs}`];
    su('platform', apply, vars);
    if (mutateSql) su('platform', mutateSql);
    root = mkdtempSync(join(tmpdir(), 'pfrc-scratch-'));
    writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test\nkx_secret_get() { printf '%s' '${JSON.stringify({ kiorly_platform_migrator_password: pw.migrator, kiorly_platform_runtime_password: pw.runtime, kiorly_platform_jobs_password: pw.jobs })}'; }\n`);
    writeFileSync(join(root, 'run.sh'), check.replaceAll('{{view}}', 'all'));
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
