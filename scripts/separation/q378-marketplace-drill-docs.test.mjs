// Q-378 / Q-527: guard for the inert T-11 Marketplace restore-drill document (AR/marketplacesplit-drill.tf + AR/marketplacesplit-drill-restore.sh).
// Static pins (exact document name, single-value source allowlist, fixed scratch name, script sha256 pin, no IAM/ARN/account id)
// plus behavioural tests with a stub `docker`, a stand-in `flock` and a stub kx lib on a temp PATH: no AWS, no tofu, no real database, no container.
// Mirrors marketplacesplit-b2-docs.test.mjs. Every behavioural test pins a FAIL-CLOSED rule: a probe that cannot run refuses, never passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, chmodSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const rd = (n) => readFileSync(join(dir, n), 'utf8');
const tf = rd('marketplacesplit-drill.tf');
const script = rd('marketplacesplit-drill-restore.sh');
const providersTf = rd('providersplit-drill.tf');
const providersScript = rd('providersplit-drill-restore.sh');
const readme = rd('README.md');
const code = (x) => x.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const SCRIPT_SHA = sha(script);
const NAME = 'kiorly-test-marketplace-split-restore-drill';
const SCR = 'kx_marketplace_drill_scratch';
const W565_SCRIPT_SHA = '7b0459d825cf10b758be40afa67355e7e9d61c0de6d621767f773d247e28282d';

test('exact T-11 Marketplace restore-drill document name, resource, files and sha256 precondition', () => {
  assert.equal((tf.match(/resource "aws_ssm_document"/g) ?? []).length, 1);
  assert.match(tf, /resource "aws_ssm_document" "marketplace_split_restore_drill"/);
  assert.match(tf, /name\s+=\s+"kiorly-test-marketplace-split-restore-drill"/);
  assert.match(tf, /document_type\s+=\s+"Command"/);
  assert.match(tf, /document_format\s+=\s+"JSON"/);
  assert.match(tf, /tags\s+=\s*\{\s*Purpose\s*=\s*"T-11"\s*\}/);
  assert.match(tf, /file\("\$\{path\.module\}\/marketplacesplit-drill-restore\.sh"\)/);
  const pin = tf.match(/mp_drill_restore_sha\s+=\s+"([0-9a-f]{64})"/);
  assert.ok(pin, 'mp_drill_restore_sha literal is present');
  assert.equal(pin[1], SCRIPT_SHA, 'mp_drill_restore_sha equals sha256 of marketplacesplit-drill-restore.sh');
  assert.match(tf, /sha256\(local\.mp_drill_restore_script\) == local\.mp_drill_restore_sha/);
  assert.match(tf, /lifecycle\s*\{[\s\S]*precondition\s*\{/);
  assert.match(tf, /timeoutSeconds\s*=\s*"1800"/);
  assert.equal((tf.match(/mainSteps/g) ?? []).length, 1);
  assert.match(tf, /aws:runShellScript/);
  assert.doesNotMatch(tf, /aws_iam_|aws_ssm_(parameter|association|document_permission)/);
  assert.doesNotMatch(tf, /providersplit|marketplace_split_restore_services/);
  assert.match(readme, /kiorly-test-marketplace-split-restore-drill/);
  assert.match(readme, /marketplacesplit-drill\.tf/);
  assert.match(readme, /marketplacesplit-drill-restore\.sh/);
  assert.match(readme, new RegExp(SCR));
  assert.match(readme, /NOT C13 evidence/);
});

test('parameters are enumerated only: source is the single value kiorly_marketplace, upload yes|no, no free-text parameter', () => {
  assert.match(tf, /allowedPattern = "\^\(kiorly_marketplace\)\$"/);
  assert.match(tf, /allowedPattern = "\^\(yes\|no\)\$"/);
  assert.match(tf, /source = \{ type = "String"[^}]*default = "kiorly_marketplace" \}/);
  assert.match(tf, /upload = \{ type = "String"[^}]*default = "yes" \}/);
  assert.doesNotMatch(tf, /kiorly_provider|platform\)/);
  const c = code(script);
  const braces = [...c.matchAll(/\{\{[^}]*\}\}/g)].map((m) => m[0]).sort();
  assert.deepEqual(braces, ['{{source}}', '{{upload}}']);
  assert.equal((script.match(/\{\{/g) ?? []).length, 2, 'no other double brace anywhere in the script (comments included)');
  assert.match(c, /^SRC="\{\{source\}\}"; UP="\{\{upload\}\}"$/m);
  assert.match(c, /case "\$SRC" in kiorly_marketplace\) ;; \*\) echo "refused: unknown source"; exit 2;; esac/);
  assert.match(c, /case "\$UP" in yes\|no\) ;; \*\) echo "refused: upload must be yes or no"; exit 2;; esac/);
  assert.doesNotMatch(c, /kiorly_provider/);
  assert.doesNotMatch(c, /\bplatform\b/);
});

test('rendered script parses with bash -n; only the fixed scratch is dropped; only the fixed source is read; no marker writes', () => {
  for (const [s, u] of [['kiorly_marketplace', 'yes'], ['kiorly_marketplace', 'no']]) {
    execFileSync('bash', ['-n'], { input: script.replaceAll('{{source}}', s).replaceAll('{{upload}}', u) });
  }
  const c = code(script);
  assert.match(c, /^set -euo pipefail$/m);
  assert.match(c, /\bSCR=kx_marketplace_drill_scratch\b/);
  assert.match(c, /c="kx-test-postgres-1"/);
  assert.doesNotMatch(c, /\|\|\s*true\b/);
  assert.doesNotMatch(c, /2>\/dev\/null\s*\|\|\s*(true|:|echo)/);
  const drops = c.match(/DROP DATABASE[^\n]*/g) ?? [];
  assert.equal(drops.length, 1, 'one DROP DATABASE statement in the whole script');
  assert.match(drops[0], /DROP DATABASE IF EXISTS \$SCR WITH \(FORCE\)/);
  assert.doesNotMatch(c, /DROP DATABASE[^\n]*(kiorly_marketplace|platform|kiorly_provider)/);
  assert.match(c, /pg_dump -U postgres -Fc -Z 6 "\$SRC"/);
  assert.match(c, /pg_restore -U postgres -d "\$SCR" --no-owner --no-acl --exit-on-error/);
  assert.doesNotMatch(c, /pg_restore[^\n]*-d "\$SRC"|create database \$SRC|drop database \$SRC/i);
  assert.doesNotMatch(c, /\b(DELETE|UPDATE|TRUNCATE|ALTER|INSERT)\b/i);
  assert.doesNotMatch(c, /snapshot\.ok|restore-verify|st_put|marker/i);
  assert.doesNotMatch(c, /\/var\/lib\/kx-|kx-marketplace-switch/);
  assert.match(c, /dumps\/test\/_cutover-snapshots\/\$SRC\/drill-\$ts\.dump/);
  assert.match(c, /flock -n 9/);
  assert.match(c, /kx_obj_put "\$f" "\$key"/);
});

test('fail-closed preconditions, scratch ownership contract and exit codes are present in the script', () => {
  const c = code(script);
  assert.match(c, /select count\(\*\) from pg_database where datname='\$1'/);
  assert.match(c, /to_regclass\('public\._prisma_migrations'\)/);
  assert.match(c, /refused: database \$SRC does not exist/);
  assert.match(c, /has no public base tables/);
  assert.match(c, /has zero rows/);
  assert.match(c, /refused: public\._prisma_migrations is absent in \$SRC/);
  assert.match(c, /refused: public\._prisma_migrations is empty in \$SRC/);
  assert.match(c, /refused: scratch database \$SCR already exists/);
  assert.match(c, /could not be created \(not dropped: this run does not own it\)/);
  assert.match(c, /if ! P postgres "create database \$SCR" >\/dev\/null; then/);
  const atCreate = c.indexOf('create database $SCR');
  const atFlag = c.indexOf('SCR_MADE=1');
  assert.ok(atCreate > 0 && atFlag > atCreate, 'SCR_MADE=1 is set only after the guarded CREATE DATABASE');
  assert.ok(c.indexOf('SCR_MADE=1') > c.indexOf('if ! P postgres "create database $SCR"'), 'ownership flag after create');
  assert.ok(c.lastIndexOf('SCR_MADE=0') > c.indexOf('SCR_MADE=1'), 'flag cleared only after the drop succeeds');
  for (const ec of ['exit 2', 'exit 3', 'exit 4', 'exit 6', 'exit 7', 'exit 8', 'exit 9', 'exit 10', 'exit 75']) assert.ok(c.includes(ec), ec);
  assert.match(c, /restore_drill=PASS rows=\$PASSN/);
  assert.match(c, /restore_drill=INCONCLUSIVE/);
  assert.match(c, /restore_drill=FAIL/);
  assert.match(c, /row scratch_dropped FAIL/);
  assert.match(c, /row source_database_still_present/);
  for (const r of ['dump_not_empty', 'upload_ok', 'source_stable_during_dump', 'tables_equal', 'rows_equal', 'content_hash_equal', 'ledger_equal', 'catalog_equal', 'scratch_dropped', 'source_database_still_present']) {
    assert.ok(c.includes(r), r);
  }
});

test('the existing W565 provider drill files stay untouched and are not referenced by the new files (additive, no widening)', () => {
  assert.equal(sha(providersScript), W565_SCRIPT_SHA);
  assert.match(providersTf, new RegExp(`drill_restore_sha\\s+=\\s+"${W565_SCRIPT_SHA}"`));
  assert.match(providersTf, /allowedPattern = "\^\(kiorly_provider\|platform\)\$"/);
  assert.doesNotMatch(providersTf, /marketplacesplit-drill/);
  assert.doesNotMatch(tf, /providersplit|providersplit-drill/);
  assert.doesNotMatch(script, /providersplit/);
});

test('no account id, ARN, secret, credential or shell tracing in the new files', () => {
  const all = `${tf}\n${script}`;
  assert.doesNotMatch(all, /\b\d{12}\b/);
  assert.doesNotMatch(all, /arn:aws/);
  assert.doesNotMatch(all, /(AKIA|ASIA)[A-Z0-9]{12,}/);
  const c = code(script);
  assert.doesNotMatch(c, /set -x|DATABASE_URL|\$pwm\b|\$pg\b/);
  assert.doesNotMatch(c, /password|secret/i);
  assert.doesNotMatch(tf, /password|secret|private-product-name/i);
});

// ---------------- behavioural, stub docker only ----------------
const HASH_A = 'a'.repeat(32);
const HASH_B = 'b'.repeat(32);
const HASH_C = 'c'.repeat(32);
const HASH_D = 'd'.repeat(32);
const HASH_E = 'e'.repeat(32);
const TABLES = ['Account', 'OutboxEvent', '_prisma_migrations'];
const countsOut = (override = {}) => TABLES.map((t) => `${t}=${override[t] ?? 1}|${HASH_A}`).join('\n');
const CATALOG = `${HASH_B}|3`;
const LEDGER = `2|${HASH_C}`;

const std = () => [
  { m: "datname='kx_marketplace_drill_scratch'", out: '0' },
  { m: "datname='kiorly_marketplace'", out: '1' },
  { m: '-t -v ON_ERROR_STOP=1', out: countsOut() },
  { m: 'information_schema.columns', out: CATALOG },
  { m: 'to_regclass', out: 'present' },
  { m: 'string_agg(migration_name', out: LEDGER },
  { m: 'pg_restore --list', out: '; Archive\nTABLE public Account\nTABLE public _prisma_migrations' },
  { m: 'pg_dump -U postgres -Fc -Z 6 kiorly_marketplace', out: 'DUMPBYTES' },
  { m: 'create database kx_marketplace_drill_scratch', out: '' },
  { m: 'pg_restore -U postgres -d kx_marketplace_drill_scratch --no-owner --no-acl --exit-on-error', in: true, out: '' },
  { m: 'DROP DATABASE IF EXISTS kx_marketplace_drill_scratch WITH (FORCE)', out: '' },
];

/** Write the stub `docker` command: logs args, then applies the first matching rule. */
function writeDockerStub(root, bin, rules) {
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const cases = rules
    .map(
      (r) =>
        `if [[ "$args" == *${q(r.m)}* ]]; then ${r.sh ? `${r.sh}; ` : ''}${r.in ? 'cat >/dev/null; ' : ''}` +
        `${r.out !== undefined ? (r.out === '' ? ':; ' : `printf '%s\\n' ${q(r.out)}; `) : ''}${r.err ? `printf '%s\\n' ${q(r.err)} >&2; ` : ''}exit ${r.rc ?? 0}; fi`,
    )
    .join('\n');
  writeFileSync(
    join(bin, 'docker'),
    // Drain stdin FIRST: callers pipe output into `docker exec -i`; a stub that exits before reading the pipe makes the
    // producer die of SIGPIPE and, under `set -o pipefail`, turns a healthy probe into exit 8 (CI static flake at eeb169a8).
    `#!/bin/bash\nargs="$*"\necho "$args" >> "${root}/docker.log"\ncat >/dev/null 2>&1 || true\n${cases}\necho "UNMATCHED docker args: $args" >&2\nexit 99\n`,
  );
  chmodSync(join(bin, 'docker'), 0o755);
}

function harness(params, { rules, kx = {}, flock = 'exit 0' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'q378-mp-drill-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  mkdirSync(join(root, 'run'));
  mkdirSync(join(root, 'staging'));
  mkdirSync(join(root, 'state'), { recursive: true });
  const put = (n, body) => {
    writeFileSync(join(bin, n), `#!/bin/bash\n${body}\n`);
    chmodSync(join(bin, n), 0o755);
  };
  put('flock', flock);
  writeDockerStub(root, bin, rules);
  writeFileSync(
    join(root, 'kxlib.sh'),
    [
      'KX_ENV="${KX_ENV:-test}"',
      'KX_DB_MODE="${KX_DB_MODE:-host}"',
      'KX_BACKUP_BUCKET=stub-bucket',
      `kx_obj_put() { echo "obj_put $1 $2 $3" >> "${root}/obj.log"; return "\${KX_OBJ_RC:-0}"; }`,
      '',
    ].join('\n'),
  );
  let t = script;
  for (const [k, v] of Object.entries(params)) t = t.replaceAll(`{{${k}}}`, v);
  writeFileSync(join(root, 'run.sh'), t);
  const r = spawnSync('bash', [join(root, 'run.sh')], {
    encoding: 'utf8',
    input: '',
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      KX_LIB: join(root, 'kxlib.sh'),
      KX_LOCK: join(root, 'lock'),
      KX_RUN: join(root, 'run'),
      KX_STAGING: join(root, 'staging'),
      ...kx,
    },
  });
  const log = existsSync(join(root, 'docker.log')) ? readFileSync(join(root, 'docker.log'), 'utf8') : '';
  const objLog = existsSync(join(root, 'obj.log')) ? readFileSync(join(root, 'obj.log'), 'utf8') : '';
  const stateOut = {};
  for (const f of readdirSync(join(root, 'state'))) stateOut[f] = readFileSync(join(root, 'state', f), 'utf8');
  const runLeft = readdirSync(join(root, 'run'));
  const stagingLeft = readdirSync(join(root, 'staging'));
  rmSync(root, { recursive: true, force: true });
  return { status: r.status, signal: r.signal, out: `${r.stdout}${r.stderr}`, log, objLog, state: stateOut, runLeft, stagingLeft };
}

const P = { source: 'kiorly_marketplace', upload: 'yes' };
const rowNames = ['dump_not_empty', 'upload_ok', 'source_stable_during_dump', 'tables_equal', 'rows_equal', 'content_hash_equal', 'ledger_equal', 'catalog_equal', 'scratch_dropped', 'source_database_still_present'];
const rowsOf = (out) => [...out.matchAll(/^row ([a-z_]+): (\w+)/gm)].map((m) => [m[1], m[2]]);

test('fixture happy path (upload=yes): PASS rows=10, scratch created only by this run and dropped before PASS, exactly one DROP, no dump left', () => {
  const r = harness(P, { rules: std() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /restore_drill=PASS rows=10/);
  const rows = rowsOf(r.out);
  assert.deepEqual(rows.map((x) => x[0]), rowNames);
  assert.ok(rows.every(([, v]) => v === 'PASS'), JSON.stringify(rows));
  assert.match(r.out, /^row tables_equal: PASS tables=3$/m);
  assert.match(r.out, /^row scratch_dropped: PASS$/m);
  assert.match(r.out, /^row source_database_still_present: PASS$/m);
  assert.match(r.out, /^source_catalog_before=[0-9a-f]{32}\|3$/m);
  assert.match(r.out, /^source_ledger_before=2\|[0-9a-f]{32}$/m);
  const lines = r.log.split('\n').filter(Boolean);
  const at = (re) => lines.findIndex((l) => re.test(l));
  const d = at(/pg_dump -U postgres -Fc -Z 6 kiorly_marketplace/);
  const c = at(/create database kx_marketplace_drill_scratch/);
  const rst = at(/pg_restore -U postgres -d kx_marketplace_drill_scratch --no-owner --no-acl --exit-on-error/);
  const dr = at(/DROP DATABASE IF EXISTS kx_marketplace_drill_scratch WITH \(FORCE\)/);
  assert.ok(d >= 0 && c > d && rst > c && dr > rst, `order dump=${d} create=${c} restore=${rst} drop=${dr}\n${r.log}`);
  assert.equal(lines.filter((l) => /DROP DATABASE/.test(l)).length, 1, 'exactly one DROP DATABASE call');
  assert.doesNotMatch(r.log, /DROP DATABASE[^\n]*(kiorly_marketplace|platform|kiorly_provider)/);
  assert.match(r.log, /pg_restore --list/);
  assert.match(r.objLog, /obj_put .*dumps\/test\/_cutover-snapshots\/kiorly_marketplace\/drill-\d{8}T\d{6}Z\.dump stub-bucket/);
  assert.deepEqual(r.stagingLeft, [], 'the staging dump is removed');
  assert.deepEqual(r.runLeft, [], 'the private temp directory is removed');
  assert.deepEqual(r.state, {}, 'no marker or state file is written');
  assert.match(r.out, /restore_seconds_including_create=/);
  assert.match(r.out, /rto_restore_plus_verify_seconds=/);
  assert.match(r.out, /data_loss_window_seconds_cut_to_failure=/);
  assert.match(r.out, /rows_in_source_after_restore_not_in_restored_copy=0/);
});

test('stub docker drains stdin: a piped probe producer never dies of SIGPIPE under pipefail (CI static flake at eeb169a8)', () => {
  // At eeb169a8 CI failed in this file at `fixture upload=no` with exit 8 "the source table probe failed after restore".
  // counts() pipes `printf '%s\n' "$CNT" | docker exec -i ...`; the stub matched the generic probe rule and exited
  // without reading stdin, so under load the producer died of SIGPIPE and `set -o pipefail` turned a healthy probe into exit 8.
  const root = mkdtempSync(join(tmpdir(), 'q378-stub-stdin-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  try {
    writeDockerStub(root, bin, std());
    const payload = "printf '%*s' 400000 '' | tr ' ' 'x' | docker exec -i kx-test-postgres-1 psql -U postgres -d kiorly_marketplace -X -A -t -v ON_ERROR_STOP=1";
    const r = spawnSync('bash', ['-c', `set -euo pipefail; ${payload}`], {
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Account=1\|/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('fixture upload=no: no object upload, upload_ok skipped by parameter, PASS rows=10', () => {
  const r = harness({ source: 'kiorly_marketplace', upload: 'no' }, { rules: std() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^row upload_ok: PASS skipped by parameter$/m);
  assert.equal(r.objLog, '');
  assert.match(r.out, /restore_drill=PASS rows=10/);
});

test('the script refuses unknown sources (including the W565 values) and a bad upload before any docker call', () => {
  for (const s of ['kiorly_provider', 'platform', 'kiorly_marketplace ', 'kiorly_marketplace;drop', '']) {
    const r = harness({ source: s, upload: 'yes' }, { rules: std() });
    assert.equal(r.status, 2, `${s}: ${r.out}`);
    assert.match(r.out, /refused: unknown source/);
    assert.equal(r.log, '', `${s}: no docker call before the allowlist`);
    assert.deepEqual(r.stagingLeft, []);
    assert.deepEqual(r.runLeft, []);
  }
  const b = harness({ source: 'kiorly_marketplace', upload: 'maybe' }, { rules: std() });
  assert.equal(b.status, 2, b.out);
  assert.match(b.out, /refused: upload must be yes or no/);
  assert.equal(b.log, '');
});

test('refuses a non-TEST host or non-host database mode and a held deploy lock before any docker call', () => {
  const e1 = harness(P, { rules: std(), kx: { KX_ENV: 'dev' } });
  assert.equal(e1.status, 2, e1.out);
  assert.match(e1.out, /refused: not the TEST host/);
  assert.equal(e1.log, '');
  const e2 = harness(P, { rules: std(), kx: { KX_DB_MODE: 'container' } });
  assert.equal(e2.status, 2, e2.out);
  assert.match(e2.out, /refused: not a host-mode database/);
  assert.equal(e2.log, '');
  const h = harness(P, { rules: std(), flock: 'exit 75' });
  assert.equal(h.status, 75, h.out);
  assert.match(h.out, /refused: a deploy is running \(host lock held\)/);
  assert.equal(h.log, '');
  assert.deepEqual(h.runLeft, []);
});

test('existing-scratch refusal: exit 7, nothing created, dumped or dropped', () => {
  const r = harness(P, { rules: [{ m: "datname='kx_marketplace_drill_scratch'", out: '1' }, ...std()] });
  assert.equal(r.status, 7, r.out);
  assert.match(r.out, /refused: scratch database kx_marketplace_drill_scratch already exists/);
  assert.doesNotMatch(r.log, /DROP DATABASE|create database|pg_dump|pg_restore/);
  assert.deepEqual(r.stagingLeft, []);
  assert.deepEqual(r.runLeft, []);
});

test('new fail-closed source preconditions refuse without dumping: absent database, zero tables, zero rows, absent/empty ledger', () => {
  const cases = [
    ['absent source database', [{ m: "datname='kiorly_marketplace'", out: '0' }], 2, /refused: database kiorly_marketplace does not exist/],
    ['zero public base tables', [{ m: '-d kiorly_marketplace -X -A -t -v ON_ERROR_STOP=1', out: '' }], 2, /has no public base tables/],
    ['zero rows', [{ m: '-d kiorly_marketplace -X -A -t -v ON_ERROR_STOP=1', out: countsOut({ Account: 0, OutboxEvent: 0, _prisma_migrations: 0 }) }], 2, /has zero rows/],
    ['absent ledger', [{ m: 'to_regclass', out: 'absent' }], 2, /refused: public\._prisma_migrations is absent in kiorly_marketplace/],
    ['empty ledger', [{ m: 'string_agg(migration_name', out: '0|d41d8cd98f00b204e9800998ecf8427e' }], 2, /refused: public\._prisma_migrations is empty in kiorly_marketplace/],
  ];
  for (const [name, extra, status, re] of cases) {
    const r = harness(P, { rules: [...extra, ...std()] });
    assert.equal(r.status, status, `${name}: ${r.out}`);
    assert.match(r.out, re, name);
    assert.doesNotMatch(r.log, /pg_dump|pg_restore|create database|DROP DATABASE/, name);
    assert.doesNotMatch(r.out, /restore_drill=PASS/, name);
    assert.deepEqual(r.stagingLeft, [], name);
    assert.deepEqual(r.runLeft, [], name);
  }
});

test('a probe that cannot run is a refusal (exit 8), never a pass: scratch probe, source probe, table probe, ledger probe', () => {
  const cases = [
    ['scratch state probe', [{ m: "datname='kx_marketplace_drill_scratch'", err: 'psql: error: connection failed', rc: 2 }], /refused: the scratch state probe could not run/],
    ['source database probe', [{ m: "datname='kiorly_marketplace'", err: 'psql: error: connection failed', rc: 2 }], /refused: the source database probe could not run/],
    ['source table probe', [{ m: '-d kiorly_marketplace -X -A -t -v ON_ERROR_STOP=1', err: 'psql: error: connection failed', rc: 2 }], /refused: the source table probe failed/],
    ['catalog probe', [{ m: 'information_schema.columns', err: 'psql: error: connection failed', rc: 2 }], /refused: the source catalog probe failed/],
    ['ledger probe', [{ m: 'string_agg(migration_name', err: 'psql: error: connection failed', rc: 2 }], /migration ledger probe failed/],
  ];
  for (const [name, extra, re] of cases) {
    const r = harness(P, { rules: [...extra, ...std()] });
    assert.equal(r.status, 8, `${name}: ${r.out}`);
    assert.match(r.out, re, name);
    assert.doesNotMatch(r.log, /pg_dump|pg_restore|create database|DROP DATABASE/, name);
    assert.doesNotMatch(r.out, /restore_drill=PASS/, name);
    assert.deepEqual(r.stagingLeft, [], name);
    assert.deepEqual(r.runLeft, [], name);
  }
});

test('failed CREATE DATABASE: exit 7, zero DROP DATABASE, no PASS, dump removed (the run does not own a scratch it did not create)', () => {
  const r = harness(P, {
    rules: [
      { m: 'create database kx_marketplace_drill_scratch', err: 'ERROR: database "kx_marketplace_drill_scratch" already exists', rc: 1 },
      ...std(),
    ],
  });
  assert.equal(r.status, 7, r.out);
  assert.match(r.out, /refused: the scratch database kx_marketplace_drill_scratch could not be created/);
  assert.doesNotMatch(r.log, /DROP DATABASE/);
  assert.doesNotMatch(r.out, /scratch_dropped|restore_drill=PASS/);
  assert.match(r.log, /create database kx_marketplace_drill_scratch/);
  assert.deepEqual(r.stagingLeft, [], 'the staging dump is removed after the failed create');
  assert.deepEqual(r.runLeft, []);
  assert.deepEqual(r.state, {});
});

test('failed scratch DROP exits 9 with no PASS and no PASS row for scratch_dropped', () => {
  const r = harness(P, { rules: [{ m: 'DROP DATABASE', err: 'ERROR: cannot drop database', rc: 1 }, ...std()] });
  assert.equal(r.status, 9, r.out);
  assert.doesNotMatch(r.out, /restore_drill=PASS/);
  assert.doesNotMatch(r.out, /row scratch_dropped: PASS/);
  assert.match(r.out, /row scratch_dropped: FAIL/);
  assert.deepEqual(r.stagingLeft, []);
  assert.deepEqual(r.runLeft, []);
});

test('a failed pg_restore exits nonzero, drops the scratch it created, and prints no PASS', () => {
  const r = harness(P, {
    rules: [
      { m: 'pg_restore -U postgres -d kx_marketplace_drill_scratch --no-owner --no-acl --exit-on-error', in: true, err: 'pg_restore: error: simulated failure', rc: 1 },
      ...std(),
    ],
  });
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.status, 6, r.out);
  assert.doesNotMatch(r.out, /restore_drill=PASS|row scratch_dropped: PASS/);
  assert.match(r.log, /DROP DATABASE IF EXISTS kx_marketplace_drill_scratch WITH \(FORCE\)/);
  assert.doesNotMatch(r.log, /DROP DATABASE[^\n]*(kiorly_marketplace|platform)/);
  assert.deepEqual(r.stagingLeft, []);
  assert.deepEqual(r.runLeft, []);
});

test('a failed upload is upload_ok FAIL, rest of the drill still runs and drops the scratch before exit 6', () => {
  const r = harness(P, { rules: std(), kx: { KX_OBJ_RC: '1' } });
  assert.equal(r.status, 6, r.out);
  assert.match(r.out, /^row upload_ok: FAIL$/m);
  assert.match(r.out, /^row scratch_dropped: PASS$/m);
  assert.match(r.out, /restore_drill=FAIL/);
  assert.doesNotMatch(r.out, /restore_drill=PASS/);
  const lines = r.log.split('\n').filter(Boolean);
  assert.equal(lines.filter((l) => /DROP DATABASE/.test(l)).length, 1);
});

test('a restored copy that differs fails rows_equal and content_hash_equal (not vacuous), drops the scratch, exit 6', () => {
  const r = harness(P, {
    rules: [
      { m: '-d kx_marketplace_drill_scratch -X -A -t -v ON_ERROR_STOP=1', out: countsOut({ Account: 2 }) },
      ...std(),
    ],
  });
  assert.equal(r.status, 6, r.out);
  assert.match(r.out, /^row tables_equal: PASS tables=3$/m);
  assert.match(r.out, /^row rows_equal: FAIL$/m);
  assert.match(r.out, /^row content_hash_equal: FAIL$/m);
  assert.match(r.out, /^row ledger_equal: PASS/m);
  assert.match(r.out, /^row catalog_equal: PASS/m);
  assert.match(r.out, /^row scratch_dropped: PASS$/m);
  assert.doesNotMatch(r.out, /restore_drill=PASS/);
  const lines = r.log.split('\n').filter(Boolean);
  assert.equal(lines.filter((l) => /DROP DATABASE/.test(l)).length, 1);
});

test('upload=yes calls kx_obj_put with the reviewed key prefix only; no row value, URL or secret is printed', () => {
  const r = harness(P, { rules: std() });
  assert.equal(r.status, 0, r.out);
  assert.match(r.objLog.trim(), /^obj_put .* dumps\/test\/_cutover-snapshots\/kiorly_marketplace\/drill-[0-9]{8}T[0-9]{6}Z\.dump stub-bucket$/);
  assert.doesNotMatch(r.out, /postgresql:\/\/|DATABASE_URL|password|secret|AKIA|ASIA/i);
  assert.doesNotMatch(r.out, /DUMPBYTES/, 'the dump content is never printed');
});
