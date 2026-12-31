// AH-C2 Phase B window B2 (Marketplace): guard for the inert install, copy, verify and restore-verify documents.
// Static pins plus behavioural tests with a stub `docker` and a stand-in `flock` on a temp PATH: no AWS, no tofu, no real database, no container.
// Mirrors marketplacesplit-b1-docs.test.mjs. Every behavioural test pins a FAIL-CLOSED rule from the Clinic 838 review: a probe that cannot run refuses, never passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const tf = rd('marketplacesplit-b2.tf');
const lib = rd('marketplacesplit-b2-lib.sh');
const S = { install: rd('marketplacesplit-b2-install.sh'), copy: rd('marketplacesplit-b2-copy.sh'), verify: rd('marketplacesplit-b2-verify.sh') };
const tablesRaw = rd('marketplacesplit-b2-tables.txt');
const tables = tablesRaw.split('\n').filter(Boolean);
const runbook = readFileSync(join(here, '../../_docs/separation/AH_C2_PHASE_B_B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md'), 'utf8');
const code = (x) => x.split('\n').filter((l) => !/^\s*(#|--)/.test(l)).join('\n');
const all = [tf, lib, ...Object.values(S)].join('\n');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const REPL = ['InboxEvent', 'KvState', 'OutboxEvent', 'OwnerAccessIntent', 'RefundDestinationChoice', 'ReplicaRecord'];
const PAY = ['LedgerEntry', 'LedgerTx', 'Payout', 'PaymentIntent', 'PaymentAttempt', 'PaymentDispute', 'PaymentMethodToken', 'Refund', 'PayLink', 'PayLinkIssue', 'PayRoutingDecision', 'PayWebhookInbox', 'PspSettlementFile', 'PspSettlementLine', 'PspSetting', 'PayKillSwitch', 'PayMatchSignal', 'PayOrgProviderPref', 'PayFraudAssessment'];
// the ownership manifest (table-database-map.json at Marketplace main 8a4287bb; 308 at b755cff6) assigns 309 tables to MARKETPLACE, 6 are replicated kernel tables, the committed baseline creates 315 tables
const MANIFEST_MARKETPLACE = 309;
// option Z (A8z): the image tag is the first 8 lowercase hex of the frozen Marketplace head (image platform:<sha8>, workflow "Deploy to kx-test"); the ONLY table allowed to be absent in the shared source database
const TAG = 'abcdef12';
const ABSENT_OK = ['GrowthTouchQuarantine'];

const render = (script, { listSha, listCount } = {}) => {
  const l = lib.replace('@@TABLES@@', () => tablesRaw.replace(/\n$/, '')).replace('@@TABLES_SHA@@', listSha ?? sha(tablesRaw)).replace('@@TABLES_COUNT@@', String(listCount ?? tables.length));
  return `${l}\n${script.replace('@@INSTALL_SHA@@', '0'.repeat(64))}`;
};

test('three fixed T-11 documents under the marketplace-split prefix, no IAM or permission resource', () => {
  const names = [...tf.matchAll(/name\s+=\s+"(kiorly-test-marketplace-split-[a-z0-9-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['kiorly-test-marketplace-split-b2-copy', 'kiorly-test-marketplace-split-b2-install', 'kiorly-test-marketplace-split-b2-verify']);
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 3);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  for (const k of ['lib', 'install', 'copy', 'verify', 'tables']) assert.match(tf, new RegExp(`file\\("\\$\\{path\\.module\\}/marketplacesplit-b2-${k}\\.(sh|txt)"\\)`));
});

test('parameters are allow-listed, no parameter selects a database, table or command', () => {
  assert.match(tf, /allowedPattern = "\^\(status\|dry\|apply\|cleanup\)\$"/);
  assert.match(tf, /allowedPattern = "\^\(\[0-9a-f\]\{8\}\)\?\$"/);
  assert.match(tf, /allowedPattern = "\^\(dry\|apply\|outbox-types\)\$"/);
  assert.match(tf, /allowedPattern = "\^\(catalog\|counts\|fk\|roles\|restore\|all\)\$"/);
  for (const [k, s] of Object.entries(S)) {
    const braces = [...code(s).matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]);
    assert.ok(braces.every((b) => ['{{action}}', '{{tag}}', '{{view}}'].includes(b)), `${k}: ${braces}`);
  }
  assert.equal((code(lib).match(/\{\{/g) ?? []).length, 0, 'the library has no double brace at all');
});

test('every document parses with bash -n as SSM concatenates it (library, then script, parameters filled)', () => {
  for (const [k, s] of Object.entries(S)) {
    const body = render(s).replace(/\{\{action\}\}/g, 'dry').replace(/\{\{view\}\}/g, 'all').replace(/\{\{tag\}\}/g, '');
    execFileSync('bash', ['-n'], { input: body });
    assert.ok(body.length < 60000, `${k}: SSM document size ${body.length}`);
  }
});

test('table list: the manifest count, sorted, unique, plain names, no Pay ledger table, no replicated kernel table, hash pinned in the plan', () => {
  assert.equal(tables.length, MANIFEST_MARKETPLACE);
  assert.deepEqual(tables, [...tables].sort());
  assert.equal(new Set(tables).size, tables.length);
  assert.ok(tables.every((t) => /^[A-Za-z0-9_]+$/.test(t)));
  for (const t of [...PAY, ...REPL, '_prisma_migrations']) assert.ok(!tables.includes(t), t);
  assert.match(tf, /sha256\(local\.mp_b2_tables\)/);
  assert.match(tf, /length\(compact\(split\("\\n", local\.mp_b2_tables\)\)\)/);
  assert.match(lib, /@@TABLES_SHA@@/); assert.match(lib, /@@TABLES_COUNT@@/);
  assert.ok(lib.indexOf('exit 6') > 0);
  assert.equal(PAY.length, 19);
  for (const t of PAY) assert.match(lib, new RegExp(`\\b${t}\\b`));
  for (const t of REPL) assert.match(lib, new RegExp(`\\b${t}\\b`));
});

test('never writes to the shared database, no DROP of anything but the one fixed scratch database, no DELETE, TRUNCATE or UPDATE statement', () => {
  const c = code(all);
  assert.doesNotMatch(c, /\bDROP\s+(ROLE|SCHEMA|TABLE|OWNED)\b|(?<!')\bTRUNCATE\b(?!')|\bDELETE\s+FROM\b|\bUPDATE\s+public\b|\bALTER\s+(ROLE|DATABASE)\b|docker (rm|kill|compose down)/i);
  const drops = c.match(/DROP DATABASE[^\n]*/g) ?? [];
  assert.equal(drops.length, 1);
  assert.match(drops[0], /DROP DATABASE IF EXISTS \$SCR WITH \(FORCE\)/);
  assert.equal((c.match(/drop_scratch/g) ?? []).length, 3, 'drop_scratch defined once and called from v_restore and on_exit only');
  assert.match(lib, /^SCR=kx_b2_restore_scratch\b/m);
  assert.match(lib, /^SRC=platform\b/m);
  assert.match(lib, /^DB=kiorly_marketplace$/m);
  // the shared database is a read target only
  for (const [k, s] of Object.entries(S)) {
    for (const line of code(s).split('\n')) {
      if (/pgq "\$SRC"/.test(line)) assert.match(line, /select/, `${k}: ${line}`);
      assert.doesNotMatch(line, /pg_restore[^\n]*-d "\$SRC"|psql[^\n]*-d "\$SRC"|create database \$SRC/i, `${k}: ${line}`);
    }
  }
  assert.match(code(S.copy), /pg_dump[^\n]*-d "\$SRC"[^\n]*--data-only[^\n]*--serializable-deferrable/);
  assert.match(code(S.copy), /pg_restore[^\n]*-d "\$DB"[^\n]*--single-transaction[^\n]*--exit-on-error/);
});

test('fail closed by construction: strict mode, no `|| true`, no swallowed error on a read, probe failures are exit 8', () => {
  assert.match(lib, /^set -euo pipefail$/m);
  for (const [k, s] of Object.entries({ lib, ...S })) {
    assert.doesNotMatch(code(s), /\|\|\s*true\b/, `${k}: || true`);
    assert.doesNotMatch(code(s), /2>\/dev\/null\s*\|\|\s*(true|:|echo)/, `${k}: swallowed stderr and status`);
  }
  assert.match(lib, /PROBE_FAILED/);
  for (const k of ['install', 'copy']) assert.match(S[k], /exit 8/);
  assert.match(S.verify, /exit 8/);
  assert.match(lib, /\[ -z "\$v" \]/, 'an empty probe value is a refusal');
  assert.match(lib, /ctr_status\(\)/);
  assert.match(lib, /unreadable/);
});

test('the empty-database guards of install cover relations, types, routines, extensions, large objects, ledger and sessions', () => {
  const c = code(S.install);
  assert.match(c, /relkind in \('r','p','m','v','S','f'\)/);
  assert.match(c, /from pg_type t join pg_namespace/);
  assert.match(c, /from pg_proc p join pg_namespace/);
  assert.match(c, /from pg_extension where extname <> 'plpgsql'/);
  assert.match(c, /pg_largeobject_metadata/);
  assert.match(c, /to_regclass\('public\._prisma_migrations'\) is not null/);
  assert.match(c, /pg_stat_activity/);
  assert.doesNotMatch(c, /information_schema\.tables/);
  assert.ok(c.indexOf('exit 7') < c.indexOf('kx_secret_get'), 'guards run before the secret is read');
});

test('install pin is fail closed (hash of the manifest in the existing release image, exit 6) and the result is proved from the catalog', () => {
  assert.match(tf, /mp_b2_install_sha = "c8d4805695bf5a8863e810069e17ca000b466f9a1f30b814cc6a2bed49c7eeec"/);
  assert.match(S.install, /--entrypoint prisma/);
  assert.match(S.install, /migrate deploy --config \/tmp\/mp-baseline\.config\.mjs/);
  assert.match(S.install, /migrations: \{ path: '\/repo\/apps\/api\/prisma\/split\/baseline\/marketplace\/migrations' \}/);
  assert.doesNotMatch(code(S.install), /marketplace-baseline-install|-marketplace-migrate/);
  assert.match(S.install, /@@INSTALL_SHA@@/);
  assert.match(S.install, /exit 6/);
  assert.match(S.install, /comm -3 "\$have" "\$EXPECT"/);
  assert.match(S.install, /b2_install=FAILED/);
  assert.match(S.install, /tool_exit=\$rc/);
  assert.match(S.install, /\[ "\$rc" = 0 \] \|\| \{ echo "b2_install=FAILED/);
});

test('copy copies only the listed tables, never a replicated or Pay table, in one snapshot and one transaction; sequences realigned; triggers proved enabled', () => {
  const c = code(S.copy);
  assert.match(c, /args\+=\(-t "public\.\\"\$t\\""\)/);
  assert.match(c, /--disable-triggers/);
  assert.match(c, /tgenabled = 'D'/);
  assert.match(c, /setval/);
  assert.match(c, /copy\.state/);
  assert.doesNotMatch(c, /OutboxEvent"[^\n]*insert|pg_dump[^\n]*\bOutboxEvent\b/i);
  assert.match(c, /g target_listed_tables_with_rows "\$\(nonempty_sql "\$LIST"\)" 0/);
  assert.match(c, /g ledger_entries_ok/);
  assert.match(c, /gv target_table_set_differences/);
  assert.match(c, /gv listed_tables_that_are_pay_ledger/);
  assert.ok(c.indexOf('exit 7') < c.indexOf('pg_dump'), 'every guard before the dump');
});

test('no secret value, account id, principal or shell tracing; terraform interpolation not used in scripts', () => {
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  assert.doesNotMatch(lib + S.install + S.copy + S.verify, /set -x|echo[^\n]*\$pwm\b|echo[^\n]*\$pg\b|echo[^\n]*DATABASE_URL/);
  assert.doesNotMatch(all, /private-product-name/i);
  const strip = (s) => s.replace(/\$\{(KX_[A-Z_]+):-[^}]*\}/g, '');
  for (const s of [lib, ...Object.values(S)]) assert.doesNotMatch(strip(s), /\$\{(?!\w+[\[#%:]|\w+\})/);
});

test('runbook: window numbering, run sheet, rolecheck gate, open points, non-claims', () => {
  for (const w of ['skipped_table_absent=0', 'b2-install', 'b2-copy', 'b2-verify', 'view=restore', 'rolesplit', 'DR-1', 'INERT', 'NOT_RUN', 'UNVERIFIED', 'Window numbering', 'outbox-types', 'DRIFT']) assert.match(runbook, new RegExp(w));
  assert.doesNotMatch(runbook, /\b\d{12}\b|arn:aws/);
});

// ---------------- behavioural, stub docker ----------------
function harness(script, params, { rules, render: rr = render, state = {}, kx = {}, flock = 'exit 0', realExec = '' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'mpb2-'));
  const bin = join(root, 'bin'); mkdirSync(bin); mkdirSync(join(root, 'run')); mkdirSync(join(root, 'state'), { recursive: true });
  const put = (n, body) => { writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`); chmodSync(join(bin, n), 0o755); };
  put('flock', flock);
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const cases = rules.map((r) => `if [[ "$args" == *${q(r.m)}* ]]; then ${r.sh ? `${r.sh}; ` : ''}${r.in ? 'cat >/dev/null; ' : ''}${r.out !== undefined ? `printf '%s\\n' ${q(r.out)}; ` : ''}${r.err ? `printf '%s\\n' ${q(r.err)} >&2; ` : ''}exit ${r.rc ?? 0}; fi`).join('\n');
  put('docker', `args="$*"\necho "$args" >> "${root}/docker.log"\n${realExec ? `if [ "$1" = exec ]; then exec ${q(realExec)} "$@"; fi\n` : ''}${cases}\nexit 0`);
  writeFileSync(join(root, 'kxlib.sh'), `KX_ENV=test; KX_DB_MODE=host; KX_REGISTRY_URL=registry.invalid\nkx_secret_get() { printf '%s' '{"kiorly_marketplace_migrator_password":"x"}'; }\nkx_registry_login() { echo kx_registry_login >> "${root}/docker.log"; [ -z "\${KX_TEST_LOGIN_FAIL:-}" ]; }\n`);
  for (const [f, body] of Object.entries(state)) writeFileSync(join(root, 'state', f), body);
  let t = rr(script);
  for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], { encoding: 'utf8', input: '', env: { PATH: `${bin}:${process.env.PATH}`, KX_LIB: join(root, 'kxlib.sh'), KX_LOCK: join(root, 'lock'), KX_RUN: join(root, 'run'), KX_MARKETPLACE_B2_STATE: join(root, 'state'), KX_PG_CONTAINER: 'stub', KX_DOCKER: join(bin, 'docker'), ...kx } });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  const stateOut = {}; for (const f of ['copy.state', 'restore-verify.pass']) if (existsSync(join(root, 'state', f))) stateOut[f] = readFileSync(join(root, 'state', f), 'utf8');
  const runLeft = readdirSync(join(root, 'run'));
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, log, state: stateOut, runLeft };
}
const expectTables = [...tables, ...REPL].sort().join('\n');
const countsOut = (srcMore = 0) => tables.map((t) => `${t}|${t === tables[0] ? 3 + srcMore : 1}`).join('\n');
// healthy base for the copy: ledger ok, table sets equal, target empty, no session, container absent. First matching rule wins, so specific rules go before the base.
const base = (extra = []) => [
  ...extra,
  { m: 'inspect -f', out: '', err: 'Error: No such object: kx-test-platform-marketplace-1', rc: 1 },
  { m: 'count(*) from pg_database where datname', out: '1' },
  { m: 'finished_at is not null', out: '2' },
  { m: 'count(*) from _prisma_migrations', out: '2' },
  { m: "c.relname from pg_class c join pg_namespace n", out: expectTables },
  { m: 'from (select 1 from public.', out: '0' },
  { m: 'count(*) from pg_stat_activity', out: '0' },
  { m: 'select count(*) as n from', out: '0' },
  { m: `select '${tables[0]}' as t`, out: countsOut() },
  { m: 'to_char(clock_timestamp()', out: '2026-12-28 10:00:00.000' },
  { m: 'pg_dump', out: 'DUMPBYTES' },
  { m: 'pg_restore', in: true, out: '' },
  { m: 'tgenabled', out: '0' },
];

test('copy: a non-empty target is refused (exit 7), nothing dumped or restored', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'from (select 1 from public.', out: '5' }]) });
  assert.equal(r.status, 7, r.out);
  assert.match(r.out, /guard target_listed_tables_with_rows value=5 expected=0/);
  assert.match(r.out, /b2_copy=REFUSED/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
});

test('copy: a probe that cannot run is a refusal (exit 8), never a pass', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'from (select 1 from public.', out: '', err: 'psql: error: connection failed', rc: 2 }]) });
  assert.equal(r.status, 8, r.out);
  assert.match(r.out, /guard target_listed_tables_with_rows value=PROBE_FAILED/);
  assert.doesNotMatch(r.out, /b2_copy=APPLIED/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
});

test('copy: an unreadable container state (docker inspect failing for any reason but "No such object") refuses', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'inspect -f', out: '', err: 'Cannot connect to the Docker daemon', rc: 1 }]) });
  assert.equal(r.status, 8, r.out);
  assert.match(r.out, /guard marketplace_container_running value=PROBE_FAILED/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
});

test('copy: both spellings of the docker "no such object" message mean absent (case differs between docker versions)', () => {
  for (const msg of ['Error: No such object: kx-test-platform-marketplace-1', 'error: no such object: kx-test-platform-marketplace-1', 'Error response from daemon: No such container: kx-test-platform-marketplace-1']) {
    const r = harness(S.copy, { action: 'dry' }, { rules: base([{ m: 'inspect -f', out: '', err: msg, rc: 1 }]) });
    assert.equal(r.status, 0, `${msg}: ${r.out}`);
    assert.match(r.out, /guard marketplace_container_running value=no expected=no/);
  }
});

test('copy: a running Marketplace container is refused (exit 7)', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'inspect -f', out: 'running' }]) });
  assert.equal(r.status, 7, r.out);
  assert.match(r.out, /guard marketplace_container_running value=yes expected=no/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
});

test('copy: a drifted installed table set (one table missing) and a wrong ledger each refuse', () => {
  const miss = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'c.relname from pg_class c join pg_namespace n', out: expectTables.split('\n').slice(1).join('\n') }]) });
  assert.equal(miss.status, 7, miss.out);
  assert.doesNotMatch(miss.out, /guard target_table_set_differences value=0/);
  assert.doesNotMatch(miss.log, /pg_dump/);
  const led = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'finished_at is not null', out: '1' }]) });
  assert.equal(led.status, 7, led.out);
  assert.match(led.out, /guard ledger_entries_ok value=1 expected=2/);
  assert.doesNotMatch(led.log, /pg_dump/);
});

test('copy: a tampered list hash or count refuses before any database call (exit 6)', () => {
  const r1 = harness(S.copy, { action: 'apply' }, { rules: base(), render: (s) => render(s, { listSha: '1'.repeat(64) }) });
  assert.equal(r1.status, 6, r1.out);
  const r2 = harness(S.copy, { action: 'apply' }, { rules: base(), render: (s) => render(s, { listCount: 300 }) });
  assert.equal(r2.status, 6, r2.out);
  assert.equal(r1.log, ''); assert.equal(r2.log, '');
});

test('copy dry: ready, writes nothing', () => {
  const r = harness(S.copy, { action: 'dry' }, { rules: base() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /b2_copy=DRY_READY/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
  assert.deepEqual(r.state, {});
});

test('copy apply: dumps exactly the listed tables (never a replicated or Pay table), one transaction, records state, dump file removed', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base() });
  assert.equal(r.status, 0, r.out);
  assert.deepEqual(r.runLeft, [], 'no dump or temp file left in the run directory');
  assert.match(r.out, /b2_copy=APPLIED/);
  const dumpLine = r.log.split('\n').find((l) => l.includes('pg_dump'));
  const ts = [...dumpLine.matchAll(/-t public\.\"([A-Za-z0-9_]+)\"/g)].map((m) => m[1]);
  assert.deepEqual(ts, tables);
  for (const t of [...REPL, ...PAY]) assert.ok(!ts.includes(t), t);
  assert.match(dumpLine, /-d platform .*--data-only .*--serializable-deferrable/);
  assert.match(r.log, /pg_restore -U postgres -d kiorly_marketplace --data-only --single-transaction --exit-on-error --disable-triggers/);
  assert.doesNotMatch(r.log, /-d platform[^\n]*(create|insert|update|delete|drop)/i);
  assert.match(r.state['copy.state'], /^dump_sha256=[0-9a-f]{64}$/m);
  assert.match(r.state['copy.state'], /^target_counts_sha256=[0-9a-f]{64}$/m);
});

test('copy: a second apply is refused (copy.state present), and a failing restore leaves no success line and no state', () => {
  const again = harness(S.copy, { action: 'apply' }, { rules: base(), state: { 'copy.state': 'x=1\n' } });
  assert.equal(again.status, 7, again.out);
  assert.match(again.out, /guard earlier_copy_state value=present expected=absent/);
  const bad = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'pg_restore', in: true, err: 'pg_restore: error: simulated failure', rc: 1 }]) });
  assert.notEqual(bad.status, 0, bad.out);
  assert.doesNotMatch(bad.out, /b2_copy=APPLIED/);
  assert.deepEqual(bad.state, {});
});

test('copy outbox-types: read only; a failing read refuses', () => {
  const ok = harness(S.copy, { action: 'outbox-types' }, { rules: base([{ m: '"sentAt" is null', out: 'booking|2' }]) });
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /booking\|2/);
  assert.doesNotMatch(ok.log, /pg_dump|pg_restore/);
  const bad = harness(S.copy, { action: 'outbox-types' }, { rules: base([{ m: '"sentAt" is null', err: 'ERROR: relation does not exist', rc: 1 }]) });
  assert.equal(bad.status, 8, bad.out);
  assert.doesNotMatch(bad.out, /b2_copy_outbox_types=LISTED/);
});

// ---------------- A8z: the declared absent-in-source exception set (GrowthTouchQuarantine only) ----------------
const SRC_LIST = 'platform -X -A -t -v ON_ERROR_STOP=1 -c select c.relname from pg_class c';
const TGT_LIST = 'kiorly_marketplace -X -A -t -v ON_ERROR_STOP=1 -c select c.relname from pg_class c';
const without = (names) => expectTables.split('\n').filter((t) => !names.includes(t)).join('\n');
const srcWithout = (names) => ({ m: SRC_LIST, out: without(names) });
const renderLib = (tr) => (script) => { const l = tr(lib).replace('@@TABLES@@', () => tablesRaw.replace(/\n$/, '')).replace('@@TABLES_SHA@@', sha(tablesRaw)).replace('@@TABLES_COUNT@@', String(tables.length)); return `${l}\n${script.replace('@@INSTALL_SHA@@', '0'.repeat(64))}`; };
test('A8z list and exception set: the list holds GrowthTouchQuarantine (309), the exception set is exactly that one name, pinned by hash and a subset of the list', () => {
  assert.ok(tables.includes('GrowthTouchQuarantine'));
  assert.deepEqual(ABSENT_OK.filter((t) => !tables.includes(t)), []);
  assert.match(lib, /printf '%s\\n' GrowthTouchQuarantine > "\$ABSENT_OK"/);
  assert.match(lib, new RegExp(`= "${sha(`${ABSENT_OK.join('\n')}\n`)}" \\]`));
  assert.match(lib, /comm -23 "\$ABSENT_OK" "\$LIST"/);
  assert.equal([...lib.matchAll(/ABSENT_OK="\$\(mkt\)"; printf/g)].length, 1);
});
test('A8z copy dry: a source without GrowthTouchQuarantine is accepted, skipped and named (absent_in_source), 308 tables copied', () => {
  const r = harness(S.copy, { action: 'dry' }, { rules: base([srcWithout(ABSENT_OK)]) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /absent_in_source=GrowthTouchQuarantine copy_tables=308/);
  assert.match(r.out, /guard listed_tables_missing_in_source_undeclared value=0 expected=0/);
  assert.match(r.out, /would_dump_tables=308/);
  assert.match(r.out, /b2_copy=DRY_READY/);
});
test('A8z copy dry: a source holding the table copies all 309 and records absent_in_source=none', () => {
  const r = harness(S.copy, { action: 'dry' }, { rules: base() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /absent_in_source=none copy_tables=309/);
});
test('A8z copy apply: the absent table is not dumped, the target is still the full 315 set, state records absent_in_source and 308 tables', () => {
  const r = harness(S.copy, { action: 'apply' }, { rules: base([srcWithout(ABSENT_OK)]) });
  assert.equal(r.status, 0, r.out);
  const dumpLine = r.log.split('\n').find((l) => l.includes('pg_dump'));
  const ts = [...dumpLine.matchAll(/-t public\.\"([A-Za-z0-9_]+)\"/g)].map((m) => m[1]);
  assert.deepEqual(ts, tables.filter((t) => !ABSENT_OK.includes(t)));
  assert.match(r.state['copy.state'], /^absent_in_source=GrowthTouchQuarantine$/m);
  assert.match(r.state['copy.state'], /^tables=308$/m);
  assert.ok(!r.log.split('\n').some((l) => /-d platform/.test(l) && /GrowthTouchQuarantine/.test(l)), 'the shared database is never asked about the absent table');
});
test('A8z negative: ANY other table absent in the source refuses (exit 7), alone or together with the declared one; nothing dumped', () => {
  for (const names of [[tables[5]], [tables[5], 'GrowthTouchQuarantine'], ['Account'].filter((t) => tables.includes(t)).concat(tables[100])]) {
    const r = harness(S.copy, { action: 'apply' }, { rules: base([srcWithout(names)]) });
    assert.equal(r.status, 7, `${names}: ${r.out}`);
    assert.match(r.out, /guard listed_tables_missing_in_source_undeclared value=(1|2) expected=0/);
    assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
  }
});
test('A8z negative: an EXTRA table in the target, or the declared table missing in the target, refuses (exit 7)', () => {
  const extra = harness(S.copy, { action: 'apply' }, { rules: base([{ m: TGT_LIST, out: `${expectTables}\nZzExtraTable` }]) });
  assert.equal(extra.status, 7, extra.out);
  assert.match(extra.out, /guard target_table_set_differences value=1 expected=0/);
  assert.doesNotMatch(extra.log, /pg_dump/);
  const miss = harness(S.copy, { action: 'apply' }, { rules: base([srcWithout(ABSENT_OK), { m: TGT_LIST, out: without(ABSENT_OK) }]) });
  assert.equal(miss.status, 7, miss.out);
  assert.match(miss.out, /guard target_table_set_differences value=1 expected=0/);
  assert.doesNotMatch(miss.log, /pg_dump/);
});
test('A8z negative: a widened, edited or non-listed exception set refuses with exit 6 before any database call (copy and verify)', () => {
  const widened = (l) => l.replace("printf '%s\\n' GrowthTouchQuarantine >", "printf '%s\\n' GrowthTouchQuarantine GrowthEvent >");
  const swapped = (l) => l.replace("printf '%s\\n' GrowthTouchQuarantine >", "printf '%s\\n' GrowthEvent >");
  const notListed = (l) => l.replace("printf '%s\\n' GrowthTouchQuarantine >", "printf '%s\\n' NotATable >").replace(sha(`${ABSENT_OK[0]}\n`), sha('NotATable\n'));
  for (const [name, tr] of [['widened', widened], ['swapped', swapped], ['not listed (hash updated too)', notListed]]) {
    for (const [sc, p] of [[S.copy, { action: 'apply' }], [S.verify, { view: 'counts' }]]) {
      const r = harness(sc, p, { rules: base(), render: renderLib(tr) });
      assert.equal(r.status, 6, `${name}: ${r.out}`);
      assert.match(r.out, /exception set/);
      assert.equal(r.log, '', `${name}: no database call`);
    }
  }
  // sanity: the transforms really changed the library
  for (const tr of [widened, swapped, notListed]) assert.notEqual(tr(lib), lib);
});
const stateSha308 = sha(`${tables.filter((t) => !ABSENT_OK.includes(t)).map((t) => `${t}|${t === tables[0] ? 3 : 1}`).sort().join('\n')}\n`);
test('A8z verify counts: with the table absent in the source the 308 others are compared, the absent one must have 0 target rows, any other missing table fails', () => {
  const vc = (extra, st = { 'copy.state': `target_counts_sha256=${stateSha308}\nabsent_in_source=GrowthTouchQuarantine\n` }) => harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcWithout(ABSENT_OK), ...extra, { m: '-d platform', out: countsOut().split('\n').filter((l) => !l.startsWith('GrowthTouchQuarantine|')).join('\n') }, { m: '-d kiorly_marketplace', out: countsOut().split('\n').filter((l) => !l.startsWith('GrowthTouchQuarantine|')).join('\n') }]), state: st });
  const ok = vc([{ m: 'from public."GrowthTouchQuarantine"', out: '0' }]);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /absent_in_source=GrowthTouchQuarantine compared_tables=308/);
  assert.match(ok.out, /tables_equal=308 source_ahead=0 target_ahead=0/);
  assert.match(ok.out, /guard absent_in_source_equals_copy_state value=GrowthTouchQuarantine expected=GrowthTouchQuarantine/);
  const rows = vc([{ m: 'from public."GrowthTouchQuarantine"', out: '1' }]);
  assert.equal(rows.status, 1, rows.out);
  assert.match(rows.out, /guard declared_absent_tables_with_target_rows value=1 expected=0/);
  const other = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcWithout([tables[5]]), { m: 'from (select 1 from public.', out: '0' }, { m: '-d platform', out: countsOut().split('\n').filter((l) => !l.startsWith(`${tables[5]}|`)).join('\n') }, { m: '-d kiorly_marketplace', out: countsOut().split('\n').filter((l) => !l.startsWith(`${tables[5]}|`)).join('\n') }]) });
  assert.equal(other.status, 1, other.out);
  assert.match(other.out, /guard listed_tables_missing_in_source_undeclared value=1 expected=0/);
  const drift = vc([{ m: 'from public."GrowthTouchQuarantine"', out: '0' }], { 'copy.state': `target_counts_sha256=${stateSha308}\nabsent_in_source=none\n` });
  assert.equal(drift.status, 1, drift.out);
  assert.match(drift.out, /guard absent_in_source_equals_copy_state value=GrowthTouchQuarantine expected=none/);
});

// install
const IID = `sha256:${'e'.repeat(64)}`;
const instBase = (extra = []) => [
  ...extra,
  { m: 'count(*) from pg_database where datname', out: '1' },
  { m: 'inspect -f', out: '', err: 'Error: No such object: kx-test-platform-marketplace-1', rc: 1 },
  { m: 'image inspect', out: IID },
  { m: 'to_regclass', out: 'f' },
  { m: 'pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind', out: '0' },
  { m: 'from pg_type t', out: '0' }, { m: 'from pg_proc p', out: '0' }, { m: 'from pg_extension', out: '0' }, { m: 'pg_largeobject_metadata', out: '0' }, { m: 'pg_stat_activity', out: '0' },
];
test('install: apply refuses a database holding any non-relation object (enum, function, extension) or a view, nothing pulled', () => {
  for (const [name, marker, guard, val] of [['materialized view', 'pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind', 'user_relations', '1'], ['enum', 'from pg_type t', 'user_types', '1'], ['function', 'from pg_proc p', 'user_routines', '1'], ['extension', 'from pg_extension', 'user_extensions', '1'], ['large object', 'pg_largeobject_metadata', 'large_objects', '2'], ['other session', 'pg_stat_activity', 'other_sessions', '1']]) {
    const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: instBase([{ m: marker, out: val }]) });
    assert.equal(r.status, 7, `${name}: ${r.out}`);
    assert.match(r.out, new RegExp(`guard ${guard} value=${val} expected=0`));
    assert.doesNotMatch(r.log, / pull | run /, name);
  }
});
test('install: a failing guard probe refuses (exit 8), a present ledger refuses (exit 7)', () => {
  const p = harness(S.install, { action: 'apply', tag: TAG }, { rules: instBase([{ m: 'from pg_proc p', err: 'ERROR: boom', rc: 1 }]) });
  assert.equal(p.status, 8, p.out);
  assert.match(p.out, /guard user_routines value=PROBE_FAILED/);
  const l = harness(S.install, { action: 'apply', tag: TAG }, { rules: instBase([{ m: 'to_regclass', out: 't' }]) });
  assert.equal(l.status, 7, l.out);
  assert.doesNotMatch(l.log, / pull | run /);
});
test('install: an empty database with the unreviewed (all-zero) pin refuses with exit 6 and never runs the tool', () => {
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: [...instBase(), { m: '--entrypoint sha256sum', out: 'a'.repeat(64) + '  prisma/split/baseline/marketplace.manifest.json' }] });
  assert.equal(r.status, 6, r.out);
  assert.doesNotMatch(r.log, /migrate deploy/);
  assert.deepEqual(r.runLeft, [], 'the env file holding the migrator password is removed on a refusal too');
});
test('install: a bad image tag refuses; status is read only', () => {
  const t = harness(S.install, { action: 'apply', tag: 'latest' }, { rules: instBase() });
  assert.equal(t.status, 2, t.out);
  for (const bad of ['abcdef1234567890abcdef1234567890abcdef12', 'ABCDEF12', 'abcdef1', 'abcdef123', 'abcdeg12', 'abcdef12-marketplace']) {
    const b = harness(S.install, { action: 'dry', tag: bad }, { rules: instBase() });
    assert.equal(b.status, 2, `${bad}: ${b.out}`);
    assert.doesNotMatch(b.log, / pull /);
  }
  const s = harness(S.install, { action: 'status', tag: '' }, { rules: [...instBase(), { m: 'select case when to_regclass', out: 'absent' }, { m: "c.relname from pg_class c join pg_namespace n", out: '' }] });
  assert.equal(s.status, 0, s.out);
  assert.doesNotMatch(s.log, / pull | run |pg_dump/);
});
test('install: the container-up and unreadable states refuse', () => {
  const up = harness(S.install, { action: 'dry', tag: TAG }, { rules: instBase([{ m: 'inspect -f', out: 'running' }]) });
  assert.equal(up.status, 7, up.out);
  const un = harness(S.install, { action: 'dry', tag: TAG }, { rules: instBase([{ m: 'inspect -f', err: 'Cannot connect to the Docker daemon', rc: 1 }]) });
  assert.equal(un.status, 8, un.out);
});

// verify
const verBase = (extra = []) => [
  ...extra,
  { m: 'count(*) from pg_database where datname', out: '0' },
  { m: 'finished_at is not null', out: '2' }, { m: 'count(*) from _prisma_migrations', out: '2' },
  { m: "c.relname from pg_class c join pg_namespace n", out: expectTables },
  { m: 'tgenabled', out: '0' }, { m: 'indisvalid', out: '0' }, { m: 'pg_get_userbyid(c.relowner)', out: '0' }, { m: 'not convalidated', out: '1' },
];
const dbExists = { m: "where datname='kiorly_marketplace'", out: '1' };
test('verify counts: equal passes, source ahead is DRIFT (exit 20), target ahead fails (exit 1), a failing count query is exit 8', () => {
  const srcRows = (n) => ({ m: '-d platform', out: countsOut(n) });
  const srcList = { m: 'platform -X -A -t -v ON_ERROR_STOP=1 -c select c.relname from pg_class c', out: expectTables };
  const tgtRows = (n) => ({ m: '-d kiorly_marketplace', out: countsOut(n) });
  const stateSha = sha(`${countsOut(0).split('\n').sort().join('\n')}\n`);
  const st = { 'copy.state': `target_counts_sha256=${stateSha}\n` };
  const eq = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcList, srcRows(0), tgtRows(0)]), state: st });
  assert.equal(eq.status, 0, eq.out);
  assert.match(eq.out, /tables_equal=309 source_ahead=0 target_ahead=0/);
  assert.match(eq.out, /target_unchanged_since_copy=yes/);
  const drift = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcList, srcRows(2), tgtRows(0)]), state: st });
  assert.equal(drift.status, 20, drift.out);
  assert.match(drift.out, /b2_verify=DRIFT/);
  const ahead = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcList, srcRows(0), tgtRows(2)]), state: st });
  assert.equal(ahead.status, 1, ahead.out);
  assert.match(ahead.out, /guard target_ahead_tables value=1 expected=0/);
  const bad = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcList, { m: '-d kiorly_marketplace', err: 'ERROR: boom', rc: 1 }, srcRows(0)]), state: st });
  assert.equal(bad.status, 8, bad.out);
  assert.doesNotMatch(bad.out, /b2_verify=PASS/);
  const nostate = harness(S.verify, { view: 'counts' }, { rules: verBase([dbExists, srcList, srcRows(0), tgtRows(0)]) });
  assert.equal(nostate.status, 1, nostate.out);
  assert.match(nostate.out, /copy_state=absent/);
});
test('verify fk: orphans fail, a garbage or failing answer is exit 8, never a pass', () => {
  const fk = (out, rc = 0, err) => harness(S.verify, { view: 'fk' }, { rules: verBase([dbExists, { m: 'query_to_xml', out, err, rc }]) });
  assert.equal(fk('44|0|0').status, 0);
  const o = fk('44|2|7'); assert.equal(o.status, 1, o.out); assert.match(o.out, /orphan_rows value=7 expected=0/);
  const g = fk('nonsense'); assert.equal(g.status, 8, g.out);
  const f = fk('', 1, 'ERROR: boom'); assert.equal(f.status, 8, f.out);
  const z = fk('0|0|0'); assert.equal(z.status, 1, z.out); assert.match(z.out, /foreign_keys_checked_nonzero value=no/);
});
test('verify roles: jobs grants on exactly OutboxEvent and InboxEvent; any other table or a missing grant fails; a failing probe is exit 8', () => {
  const R = (extra) => harness(S.verify, { view: 'roles' }, { rules: [...extra, dbExists, { m: 'string_agg(c.relname', out: 'InboxEvent OutboxEvent' }, { m: 'filter (where not (has_table_privilege', out: '0' }, { m: "c.relname in ('OutboxEvent','InboxEvent')", out: '2' }, { m: 'has_table_privilege', out: '0' }] });
  const ok = R([]);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /guard jobs_tables_with_dml value=InboxEvent OutboxEvent expected=InboxEvent OutboxEvent/);
  const extra = R([{ m: 'string_agg(c.relname', out: 'InboxEvent OutboxEvent Account' }]);
  assert.equal(extra.status, 1, extra.out);
  const probe = R([{ m: 'string_agg(c.relname', err: 'ERROR: boom', rc: 1 }]);
  assert.equal(probe.status, 8, probe.out);
});
test('verify restore: an existing scratch database is refused and never dropped', () => {
  const r = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: "where datname='kx_b2_restore_scratch'", out: '1' }, dbExists]) });
  assert.equal(r.status, 7, r.out);
  assert.doesNotMatch(r.log, /create database|DROP DATABASE|pg_dump/);
});
test('verify restore: happy path exits 0, drops the scratch it created, writes the marker only after the drop; a failing restore still drops it and fails', () => {
  const rows = { m: `select '${tables[0]}' as t`, out: countsOut() };
  const ledger = { m: 'from public._prisma_migrations', out: '2' };
  const scr = { m: "where datname='kx_b2_restore_scratch'", out: '0' };
  const okRules = (extra = []) => verBase([...extra, ledger, scr, dbExists, rows, { m: 'pg_dump', out: 'DUMP' }, { m: 'pg_restore', in: true, out: '' }, { m: 'create database', out: '' }, { m: 'DROP DATABASE', out: '' }]);
  const ok = harness(S.verify, { view: 'restore' }, { rules: okRules() });
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /scratch_dropped=yes/);
  assert.match(ok.out, /restore_verify_marker=written/);
  assert.match(ok.out, /b2_verify_restore=PASS/);
  assert.match(ok.out, /b2_verify=PASS/);
  assert.ok(ok.state['restore-verify.pass'], 'marker file written');
  assert.deepEqual(ok.runLeft, [], 'restore drill leaves no dump or temp file');
  assert.ok(ok.out.indexOf('scratch_dropped=yes') < ok.out.indexOf('restore_verify_marker=written'), 'drop before marker');
  assert.match(ok.log, /create database kx_b2_restore_scratch/);
  assert.match(ok.log, /DROP DATABASE IF EXISTS kx_b2_restore_scratch WITH \(FORCE\)/);
  assert.doesNotMatch(ok.log, /DROP DATABASE[^\n]*(kiorly_marketplace|platform)/);
  const bad = harness(S.verify, { view: 'restore' }, { rules: verBase([scr, dbExists, rows, { m: 'pg_dump', out: 'DUMP' }, { m: 'pg_restore', in: true, err: 'pg_restore: error: simulated', rc: 1 }, { m: 'create database', out: '' }, { m: 'DROP DATABASE', out: '' }]) });
  assert.notEqual(bad.status, 0, bad.out);
  assert.match(bad.log, /DROP DATABASE IF EXISTS kx_b2_restore_scratch/);
  assert.deepEqual(bad.state, {});
  assert.deepEqual(bad.runLeft, [], 'a failing restore drill leaves no dump or temp file');
});
test('verify restore (F1): a failed CREATE DATABASE never drops a scratch database this run did not create', () => {
  const r = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: 'create database', err: 'ERROR: database "kx_b2_restore_scratch" already exists', rc: 1 }, { m: "where datname='kx_b2_restore_scratch'", out: '0' }, dbExists, { m: `select '${tables[0]}' as t`, out: countsOut() }, { m: 'pg_dump', out: 'DUMP' }, { m: 'DROP DATABASE', out: '' }]) });
  assert.notEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.log, /DROP DATABASE/);
  assert.doesNotMatch(r.out, /scratch_dropped=yes|b2_verify=PASS/);
  assert.deepEqual(r.state, {});
});
test('verify restore (F2): a failed scratch DROP is a nonzero exit with no PASS and no marker', () => {
  const r = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: 'DROP DATABASE', err: 'ERROR: cannot drop', rc: 1 }, { m: 'from public._prisma_migrations', out: '2' }, { m: "where datname='kx_b2_restore_scratch'", out: '0' }, dbExists, { m: `select '${tables[0]}' as t`, out: countsOut() }, { m: 'pg_dump', out: 'DUMP' }, { m: 'pg_restore', in: true, out: '' }, { m: 'create database', out: '' }]) });
  assert.notEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /b2_verify(_restore)?=PASS|restore_verify_marker=written|scratch_dropped=yes/);
  assert.deepEqual(r.state, {});
});
test('F4/F5: a failing database probe is exit 8, a docker failure on image cleanup is exit 8, not a pass', () => {
  const p = harness(S.verify, { view: 'counts' }, { rules: verBase([{ m: 'count(*) from pg_database where datname', err: 'psql: boom', rc: 2 }]) });
  assert.equal(p.status, 8, p.out);
  const c = harness(S.install, { action: 'cleanup', tag: TAG }, { rules: [{ m: 'count(*) from pg_database where datname', out: '1' }, { m: 'image inspect', err: 'Cannot connect to the Docker daemon', rc: 1 }] });
  assert.equal(c.status, 8, c.out);
  const a = harness(S.install, { action: 'cleanup', tag: TAG }, { rules: [{ m: 'count(*) from pg_database where datname', out: '1' }, { m: 'image inspect', err: 'Error: No such image: x', rc: 1 }] });
  assert.equal(a.status, 0, a.out);
  assert.match(a.out, /image not present/);
});

// ---------------- review F1 (independent review of afde7c6c): no temp file, dump or env file may survive a run ----------------
test('F1: the run directory is empty after copy apply, verify restore, install apply (env file written) and after failing runs', () => {
  const okCopy = harness(S.copy, { action: 'apply' }, { rules: base() });
  assert.equal(okCopy.status, 0, okCopy.out);
  assert.match(okCopy.log, /pg_dump/);
  assert.deepEqual(okCopy.runLeft, [], 'copy apply left files in the run dir');
  const badCopy = harness(S.copy, { action: 'apply' }, { rules: base([{ m: 'pg_restore', in: true, err: 'pg_restore: error: simulated failure', rc: 1 }]) });
  assert.notEqual(badCopy.status, 0);
  assert.deepEqual(badCopy.runLeft, [], 'failing copy left files in the run dir');
  const refused = harness(S.copy, { action: 'apply' }, { rules: base(), state: { 'copy.state': 'x=1\n' } });
  assert.equal(refused.status, 7);
  assert.deepEqual(refused.runLeft, [], 'refused copy left files in the run dir');

  const rows = { m: `select '${tables[0]}' as t`, out: countsOut() };
  const vr = [{ m: 'from public._prisma_migrations', out: '2' }, { m: "where datname='kx_b2_restore_scratch'", out: '0' }, dbExists, rows, { m: 'pg_dump', out: 'DUMP' }, { m: 'pg_restore', in: true, out: '' }, { m: 'create database', out: '' }, { m: 'DROP DATABASE', out: '' }];
  const okV = harness(S.verify, { view: 'restore' }, { rules: verBase(vr) });
  assert.equal(okV.status, 0, okV.out);
  assert.deepEqual(okV.runLeft, [], 'restore drill left its dump in the run dir');
  const badV = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: 'pg_restore', in: true, err: 'pg_restore: error: simulated', rc: 1 }, ...vr]) });
  assert.notEqual(badV.status, 0);
  assert.deepEqual(badV.runLeft, [], 'failing restore drill left files in the run dir');

  // install apply with a render whose pin matches, so the env file holding the migrator password is really written
  const pinned = (script) => render(script).replace(`0`.repeat(64), 'a'.repeat(64));
  const inst = harness(S.install, { action: 'apply', tag: TAG }, { render: pinned, rules: [...instBase(), { m: '--entrypoint node', out: 'manifest_files_match' }, { m: '--entrypoint sha256sum', out: 'a'.repeat(64) + '  x' }, { m: 'network ls', out: 'kx-test_default' }, { m: 'inspect -f', out: '', err: 'Error: No such object: kx-test-platform-marketplace-1', rc: 1 }] });
  assert.match(inst.log, /--env-file/, `env file was never created: ${inst.out}`);
  assert.deepEqual(inst.runLeft, [], 'install left the env file (migrator password) in the run dir');
});

test('F1: temp files are created below ONE 0700 run directory, no list kept in a subshell', () => {
  assert.match(lib, /WORK="\$\(mktemp -d "\$RUNDIR\/kx-b2\.XXXXXX"\)"/);
  assert.match(lib, /rm -rf "\$WORK"/);
  assert.doesNotMatch(lib, /TMPS/);
});

test('F1 disk guard counts the filesystem of the run directory too', () => {
  assert.match(lib, /df -Pk "\$WORK"/);
});

test('N1: install status with a failing table probe is exit 8, never user_tables=0 with exit 0', () => {
  const r = harness(S.install, { action: 'status', tag: '' }, { rules: [{ m: 'count(*) from pg_database where datname', out: '1' }, { m: 'select case when to_regclass', out: 'absent' }, { m: 'c.relname from pg_class c join pg_namespace n', err: 'ERROR: boom', rc: 1 }] });
  assert.equal(r.status, 8, r.out);
  assert.doesNotMatch(r.out, /user_tables=0/);
});

test('N2: a deploy-lock probe that cannot run is exit 8; a held lock is exit 75 (copy dry, verify restore, install)', () => {
  const heldRules = base();
  const c = harness(S.copy, { action: 'dry' }, { rules: heldRules, flock: 'exit 3' });
  assert.equal(c.status, 8, c.out);
  assert.match(c.out, /guard deploy_lock_free value=PROBE_FAILED/);
  const held = harness(S.copy, { action: 'dry' }, { rules: heldRules, flock: 'exit 75' });
  assert.equal(held.status, 7, held.out);
  assert.match(held.out, /guard deploy_lock_free value=no/);
  const v = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: "where datname='kx_b2_restore_scratch'", out: '0' }, dbExists]), flock: 'exit 3' });
  assert.equal(v.status, 8, v.out);
  const vh = harness(S.verify, { view: 'restore' }, { rules: verBase([{ m: "where datname='kx_b2_restore_scratch'", out: '0' }, dbExists]), flock: 'exit 75' });
  assert.equal(vh.status, 75, vh.out);
});

// ---- Q-228: defects found by the Q-147 scratch dry-run (G1 list, G2 migrator CREATE, G3 status, G4 outbox-types) ----
test('G1 table list: the seven Assistant tables of the Marketplace manifest are listed and the committed baseline count is 309 plus the six replicated', () => {
  for (const t of ['AssistantConfirmation', 'AssistantCostDimDaily', 'AssistantEscalation', 'AssistantLink', 'AssistantSession', 'AssistantToolCall', 'AssistantTurn']) assert.ok(tables.includes(t), t);
  assert.equal(tables.length + REPL.length, 315);
});

const installRules = (extra = []) => [
  ...extra,
  { m: 'image inspect', out: IID },
  { m: 'inspect -f', out: '', err: 'Error: No such object: kx-test-platform-marketplace-1', rc: 1 },
  { m: 'count(*) from pg_database where datname', out: '1' },
  { m: "to_regclass('public._prisma_migrations') is not null", out: 'f' },
  { m: 'from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in', out: '0' },
  { m: 'from pg_type t join pg_namespace', out: '0' },
  { m: 'from pg_proc p join pg_namespace', out: '0' },
  { m: 'from pg_extension', out: '0' },
  { m: 'pg_largeobject_metadata', out: '0' },
  { m: 'count(*) from pg_stat_activity', out: '0' },
  { m: '--entrypoint node', out: 'manifest_files_match' },
  { m: '--entrypoint sha256sum', out: `${'0'.repeat(64)}  scripts/marketplace-baseline-install.mjs` },
  { m: 'network ls', out: 'kx-test_default' },
  { m: 'finished_at is not null', out: '2' },
  { m: 'count(*) from public._prisma_migrations', out: '2' },
  { m: 'c.relname from pg_class c join pg_namespace n', out: expectTables },
];

test('G3 install status: the empty B1 database prints ledger_rows=absent (the ledger table is probed first, never counted in the same query)', () => {
  const r = harness(S.install, { action: 'status', tag: '' }, { rules: installRules() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ledger_rows=absent/);
  assert.match(r.out, /user_tables=\d+/);
  assert.doesNotMatch(r.log, /select count\(\*\) from public\._prisma_migrations/, 'no count when the table is absent');
  assert.doesNotMatch(code(S.install), /case when to_regclass/);
});
test('G3 install status: an existing ledger is counted', () => {
  const r = harness(S.install, { action: 'status', tag: '' }, { rules: installRules([{ m: "to_regclass('public._prisma_migrations') is not null", out: 't' }]) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ledger_rows=2/);
});
test('G3 install status: a failing or odd ledger probe is a refusal (exit 8)', () => {
  const bad = harness(S.install, { action: 'status', tag: '' }, { rules: installRules([{ m: "to_regclass('public._prisma_migrations') is not null", out: '', err: 'psql: error', rc: 2 }]) });
  assert.equal(bad.status, 8, bad.out);
  const odd = harness(S.install, { action: 'status', tag: '' }, { rules: installRules([{ m: "to_regclass('public._prisma_migrations') is not null", out: 'maybe' }]) });
  assert.equal(odd.status, 8, odd.out);
  assert.doesNotMatch(odd.out, /ledger_rows=/);
});

test('G4 copy outbox-types: groups by the column (an aggregate cannot be a GROUP BY position) and lists the types', () => {
  assert.doesNotMatch(code(S.copy), /group by 1\b/);
  assert.match(code(S.copy), /group by \\"aggregateType\\" order by \\"aggregateType\\"/, "inner quotes escaped inside the bash string");
  const r = harness(S.copy, { action: 'outbox-types' }, { rules: base([{ m: 'from public."OutboxEvent"', out: 'order|2' }]) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /order\|2/);
  assert.match(r.out, /b2_copy_outbox_types=LISTED/);
  assert.doesNotMatch(r.log, /pg_dump|pg_restore/);
  // the SQL psql actually receives (after bash expansion) keeps the double quotes: an unquoted aggregateType folds to lower case and fails
  assert.match(r.log, /group by "aggregateType" order by "aggregateType"/);
  assert.doesNotMatch(r.log, /group by aggregateType/);
});

test('G2 install apply: CREATE on the one database is granted to the migrator only for the install and revoked right after the tool exits, before the catalog proof', () => {
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', out: 'applied' }]) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /migrator_database_create=granted_for_install/);
  assert.match(r.out, /migrator_database_create=revoked/);
  assert.match(r.out, /b2_install=APPLIED/);
  const lines = r.log.split('\n');
  const at = (re) => lines.findIndex((l) => re.test(l));
  const g = at(/grant create on database "kiorly_marketplace" to kiorly_marketplace_migrator/), run = at(/migrate deploy/), rv = at(/revoke create on database "kiorly_marketplace" from kiorly_marketplace_migrator/);
  assert.ok(g > 0 && run > g && rv > run, `grant ${g} < run ${run} < revoke ${rv}`);
  assert.equal(lines.filter((l) => /grant create|revoke create/.test(l)).length, 2);
});
test('G2 install apply: a failing install tool still revokes the grant (exit 4)', () => {
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', out: 'boom', rc: 1 }]) });
  assert.equal(r.status, 4, r.out);
  assert.match(r.out, /migrator_database_create=revoked/);
  assert.match(r.out, /b2_install=FAILED/);
  assert.match(r.log, /revoke create on database "kiorly_marketplace" from kiorly_marketplace_migrator/);
});
test('G2 install dry and every refusal before the tool never grant anything', () => {
  const dry = harness(S.install, { action: 'dry', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', out: 'must not run' }]) });
  assert.equal(dry.status, 0, dry.out);
  assert.doesNotMatch(dry.log, /grant create|revoke create/);
  const refused = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: '--entrypoint sha256sum', out: `${'1'.repeat(64)}  x` }]) });
  assert.equal(refused.status, 6, refused.out);
  assert.doesNotMatch(refused.log, /grant create|revoke create/);
});
test('G2 the grant is scoped: one fixed database, one fixed role, no PUBLIC, no superuser, no role attribute change', () => {
  const c = code(S.install);
  assert.equal((c.match(/grant create on database/g) ?? []).length, 1);
  assert.equal((c.match(/revoke create on database/g) ?? []).length, 1);
  assert.doesNotMatch(c, /to public|superuser|alter role|createdb|createrole/i);
});

// ---- Q-228 round 2: interrupt safety of the temporary grant, and the behaviour executed on a real PostgreSQL ----
test('G2 install apply: a TERM or INT between the grant and the explicit revoke still revokes (EXIT trap on_exit), exit 143 or 130, nothing left over', () => {
  for (const [sig, code_] of [['TERM', 143], ['INT', 130]]) {
    const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', sh: `kill -${sig} $PPID`, out: '' }]) });
    assert.equal(r.status, code_, `${sig}: ${r.out}`);
    assert.match(r.out, /migrator_database_create=revoked_on_exit/);
    assert.equal(r.log.split('\n').filter((l) => /revoke create/.test(l)).length, 1, `${sig}: one revoke`);
    assert.doesNotMatch(r.out, /b2_install=APPLIED/);
    assert.deepEqual(r.runLeft, [], 'the run directory is removed too');
  }
});
test('G2 install apply: a failing revoke on exit is reported (cleanup_failed, never a silent success)', () => {
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'revoke create', out: '', err: 'psql: error', rc: 1 }, { m: 'migrate deploy', sh: 'kill -TERM $PPID', out: '' }]) });
  assert.notEqual(r.status, 0, r.out);
  assert.match(r.out, /could not be revoked/);
  assert.match(r.out, /cleanup_failed=yes/);
});
test('G2 on_exit does nothing for status, dry or a refusal before the grant', () => {
  assert.match(S.install, /^on_exit\(\)/m);
  for (const a of ['status', 'dry']) {
    const r = harness(S.install, { action: a, tag: a === 'dry' ? TAG : '' }, { rules: installRules([{ m: 'migrate deploy', out: 'must not run' }]) });
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.log, /revoke create/);
  }
});

// Real PostgreSQL, opt-in (as the B1 test): KX_TEST_PG_CONTAINER=<private scratch container, psql as user postgres>; synthetic objects only; databases and roles created and dropped here.
const pgC = process.env.KX_TEST_PG_CONTAINER;
const realPg = { skip: !pgC && 'set KX_TEST_PG_CONTAINER to a private scratch PostgreSQL container' };
const sh = (cmd) => spawnSync('bash', ['-c', cmd], { encoding: 'utf8' });
const psqlR = (db, sql) => { const r = spawnSync('docker', ['exec', '-i', pgC, 'psql', '-U', 'postgres', '-d', db, '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' }); assert.equal(r.status, 0, `${sql}: ${r.stderr}`); return r.stdout.trim(); };
const dockerPath = () => sh('command -v docker').stdout.trim();
function withScratchDbs(fn) {
  for (const d of ['platform', 'kiorly_marketplace']) psqlR('postgres', `drop database if exists ${d} with (force)`);
  psqlR('postgres', 'drop role if exists kiorly_marketplace_migrator'); psqlR('postgres', 'create role kiorly_marketplace_migrator login');
  for (const d of ['platform', 'kiorly_marketplace']) psqlR('postgres', `create database ${d}`);
  try { return fn(); } finally {
    for (const d of ['platform', 'kiorly_marketplace']) psqlR('postgres', `drop database if exists ${d} with (force)`);
    psqlR('postgres', 'drop role if exists kiorly_marketplace_migrator');
  }
}
const realRules = (extra = []) => [...extra, { m: 'inspect -f', out: '', err: 'Error: No such object: kx-test-platform-marketplace-1', rc: 1 }];
test('G4 on a real PostgreSQL: outbox-types executes the query and lists the open aggregate types', realPg, () => withScratchDbs(() => {
  psqlR('platform', `create table public."OutboxEvent"("aggregateType" text, "sentAt" timestamptz); insert into public."OutboxEvent" values ('order',null),('order',null),('visit',null),('done',now())`);
  const r = harness(S.copy, { action: 'outbox-types' }, { rules: realRules(), realExec: dockerPath(), kx: { KX_PG_CONTAINER: pgC } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^order\|2$/m);
  assert.match(r.out, /^visit\|1$/m);
  assert.doesNotMatch(r.out, /^done\|/m);
  assert.match(r.out, /b2_copy_outbox_types=LISTED/);
}));
test('G3 on a real PostgreSQL: install status prints ledger_rows=absent on an empty database and the count once the ledger exists', realPg, () => withScratchDbs(() => {
  const run = () => harness(S.install, { action: 'status', tag: '' }, { rules: realRules(), realExec: dockerPath(), kx: { KX_PG_CONTAINER: pgC } });
  const a = run(); assert.equal(a.status, 0, a.out); assert.match(a.out, /ledger_rows=absent/);
  psqlR('kiorly_marketplace', 'create table public._prisma_migrations(i int); insert into public._prisma_migrations values (1),(2)');
  const b = run(); assert.equal(b.status, 0, b.out); assert.match(b.out, /ledger_rows=2/);
}));
test('G2 on a real PostgreSQL: after an interrupt in the middle of apply the migrator has no CREATE on the database, and the install tool ran with it', realPg, () => withScratchDbs(() => {
  const has = () => psqlR('postgres', `select has_database_privilege('kiorly_marketplace_migrator','kiorly_marketplace','CREATE')`);
  assert.equal(has(), 'f');
  const probe = `echo "during_run_create=$(docker exec -i ${pgC} psql -U postgres -d postgres -X -A -t -c "select has_database_privilege('kiorly_marketplace_migrator','kiorly_marketplace','CREATE')")" >> "$(dirname "$0")/../docker.log"; kill -TERM $PPID`;
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', sh: probe, out: '' }, { m: 'c.relname from pg_class c join pg_namespace n', out: '' }]), realExec: dockerPath(), kx: { KX_PG_CONTAINER: pgC } });
  assert.equal(r.status, 143, r.out);
  assert.match(r.log, /during_run_create=t/, 'the grant really existed while the tool ran');
  assert.match(r.out, /migrator_database_create=revoked_on_exit/);
  assert.equal(has(), 'f', 'the grant is gone after the interrupt');
}));

test('A8b install pulls platform:<sha8> (not marketplace:<sha>) from the registry', () => {
  const r = harness(S.install, { action: 'dry', tag: TAG }, { rules: installRules() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.log, /pull -q registry\.invalid\/platform:abcdef12\n/);
  assert.doesNotMatch(r.log, /\/marketplace:/);
});
test('A8b install resolves the pulled tag to the image id once and every run uses the id, never the tag', () => {
  const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', out: 'applied' }]) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /image_id_pinned=yes/);
  const runs = r.log.split('\n').filter((l) => /^run /.test(l));
  assert.ok(runs.length >= 3, runs.join('\n'));
  for (const l of runs) { assert.match(l, new RegExp(IID.replace(':', ':')), l); assert.doesNotMatch(l, /platform:abcdef12/, l); }
});
test('A8b install refuses (exit 8, nothing run) when the pulled image id cannot be read or has an odd form', () => {
  for (const out of ['', 'abcdef', 'sha256:xyz']) {
    const r = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'image inspect', out }]) });
    assert.equal(r.status, 8, `${out}: ${r.out}`);
    assert.doesNotMatch(r.log, /^run /m);
    assert.doesNotMatch(r.log, /grant create/);
  }
});
test('A8b install: the in-image file check reporting manifest_files_differ refuses with exit 6 and runs no tool (kills the skipped-recomputation mutant)', () => {
  const pinnedOk = (script) => render(script).replace('0'.repeat(64), 'a'.repeat(64));
  const rules = (chk) => [{ m: '--entrypoint node', out: chk }, { m: '--entrypoint sha256sum', out: `${'a'.repeat(64)}  x` }, ...installRules([{ m: 'migrate deploy', out: 'must not run' }])];
  const ok = harness(S.install, { action: 'dry', tag: TAG }, { render: pinnedOk, rules: rules('manifest_files_match') });
  assert.equal(ok.status, 0, ok.out);
  for (const action of ['dry', 'apply']) {
    const r = harness(S.install, { action, tag: TAG }, { render: pinnedOk, rules: rules('manifest_files_differ') });
    assert.equal(r.status, 6, r.out);
    assert.match(r.out, /differ from the manifest/);
    assert.doesNotMatch(r.out, /baseline_files_match_manifest=yes/);
    assert.doesNotMatch(r.log, /migrate deploy|grant create/);
  }
  // the check itself is present in the document and recomputes the file hashes
  assert.match(S.install, /createHash\("sha256"\)/);
});

test('A8b install: the registry login happens before the pull; a failed login refuses (exit 3) with no pull, no grant, no run', () => {
  const ok = harness(S.install, { action: 'dry', tag: TAG }, { rules: installRules() });
  assert.equal(ok.status, 0, ok.out);
  const lines = ok.log.split('\n');
  const li = lines.findIndex((l) => l === 'kx_registry_login'), pu = lines.findIndex((l) => /^pull /.test(l));
  assert.ok(li >= 0 && pu > li, `login ${li} < pull ${pu}`);
  const bad = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'migrate deploy', out: 'must not run' }]), kx: { KX_TEST_LOGIN_FAIL: '1' } });
  assert.equal(bad.status, 3, bad.out);
  assert.match(bad.out, /refused: the registry login failed/);
  assert.doesNotMatch(bad.log, /^pull |^run |grant create|revoke create/m);
  const pf = harness(S.install, { action: 'apply', tag: TAG }, { rules: installRules([{ m: 'pull -q', err: 'denied', rc: 1 }]) });
  assert.equal(pf.status, 3, pf.out);
  assert.match(pf.out, /refused: the image could not be pulled/);
  assert.doesNotMatch(pf.log, /^run |grant create/m);
});
