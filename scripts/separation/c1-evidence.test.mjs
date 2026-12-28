// Unit tests for c1-evidence.mjs (AH-C2 criterion 1 converter, queue Q-371). FIXTURE_TESTED only: every line under fixtures/c1 is invented
// in the exact format of the two switch-verify documents; no TEST host, no window, no AWS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync, symlinkSync, copyFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateRecord } from './ah-c2-evidence-record.mjs';
import { derive, main } from './c1-evidence.mjs';

const FIX = new URL('./fixtures/c1/', import.meta.url);
const fx = (name) => new URL(name, FIX).pathname;
const text = (name) => readFileSync(fx(name), 'utf8');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const STAMP = '20261228T1500Z';

function run(argv, env = {}) {
  const out = []; const err = [];
  const saved = {};
  for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; process.env[k] = v; }
  try {
    const code = main(argv, { out: (s) => out.push(s), err: (s) => err.push(s) });
    return { code, out: out.join(''), err: err.join('') };
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}
const tmp = () => mkdtempSync(join(tmpdir(), 'c1-evidence-'));
const cli = (dir, provider, marketplace, extra = []) => run(['--provider', fx(provider), '--marketplace', fx(marketplace), '--out-dir', dir, '--stamp', STAMP, ...extra]);
const noFile = (dir) => assert.deepEqual(readdirSync(dir), [], 'no file may be written on a refusal');

test('happy path: 3 services on 3 distinct databases are derived as 3 and 3, file written, sha256 printed', () => {
  const dir = tmp();
  try {
    const r = cli(dir, 'provider-3x3.txt', 'marketplace-3x3.txt');
    assert.equal(r.code, 0, r.err);
    const file = join(dir, `c1-${STAMP}.json`);
    assert.ok(existsSync(file));
    const bytes = readFileSync(file);
    const ev = JSON.parse(bytes);
    assert.deepEqual(ev.measured, { services_own_database: 3, distinct_databases: 3 });
    assert.equal(ev.criterion, 1);
    assert.equal(ev.stamp, STAMP);
    assert.deepEqual(ev.services.map((s) => [s.service, s.container, s.database, s.counted]), [
      ['provider', 'platform-provider-1', 'kiorly_provider', true],
      ['marketplace', 'platform-marketplace-1', 'kiorly_marketplace', true],
      ['platform', 'platform-api-1', 'platform', true],
    ]);
    assert.deepEqual(ev.sources.map((s) => s.sha256), [sha(readFileSync(fx('provider-3x3.txt'))), sha(readFileSync(fx('marketplace-3x3.txt')))]);
    assert.deepEqual(ev.sources.map((s) => s.document), ['kiorly-test-provider-split-switch-verify', 'kiorly-test-marketplace-split-switch-verify']);
    assert.deepEqual(ev.advisory, [{ container: 'platform-jobs-1', state: 'running', database: 'platform' }]);
    assert.ok(r.out.includes(`sha256 ${sha(bytes)}`), r.out);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('never says MET: neither the file nor stdout carries the word, and the file is not a registrable evidence record', () => {
  const dir = tmp();
  try {
    const r = cli(dir, 'provider-3x3.txt', 'marketplace-3x3.txt');
    assert.equal(r.code, 0, r.err);
    const raw = readFileSync(join(dir, `c1-${STAMP}.json`), 'utf8');
    assert.doesNotMatch(raw, /MET/);
    assert.doesNotMatch(r.out, /MET/);
    assert.ok(validateRecord(JSON.parse(raw)).length > 0, 'the derivation must be rejected by ah-c2-evidence-record check');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('duplicate database: Marketplace on the shared platform database counts 1 own and 2 distinct, never 3', () => {
  const r = derive(text('provider-3x3.txt'), text('marketplace-shared-db.txt'));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.measured, { services_own_database: 1, distinct_databases: 2 });
  const by = Object.fromEntries(r.services.map((s) => [s.service, s]));
  assert.equal(by.provider.counted, true);
  assert.equal(by.marketplace.counted, false);
  assert.ok(by.marketplace.reasons.includes('WRONG_DATABASE'));
  assert.ok(by.marketplace.reasons.includes('SHARED_DATABASE'));
  assert.equal(by.platform.counted, false);
  assert.deepEqual(by.platform.reasons, ['SHARED_DATABASE']);
  const dir = tmp();
  try {
    const c = cli(dir, 'provider-3x3.txt', 'marketplace-shared-db.txt');
    assert.equal(c.code, 0, c.err);
    const raw = readFileSync(join(dir, `c1-${STAMP}.json`), 'utf8');
    assert.deepEqual(JSON.parse(raw).measured, { services_own_database: 1, distinct_databases: 2 });
    assert.doesNotMatch(raw + c.out, /MET/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('mismatched platform-api-1 row between the two documents: refused, exit 1, no file', () => {
  const r = derive(text('provider-3x3.txt'), text('marketplace-api-row-differs.txt'));
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'CONTAINER_ROW_DIFFERS_BETWEEN_DOCUMENTS' && x.message.includes('platform-api-1')), JSON.stringify(r.refusals));
  const dir = tmp();
  try {
    const c = cli(dir, 'provider-3x3.txt', 'marketplace-api-row-differs.txt');
    assert.equal(c.code, 1);
    assert.match(c.err, /CONTAINER_ROW_DIFFERS_BETWEEN_DOCUMENTS/);
    noFile(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('empty output (either document): refused, exit 1, no file', () => {
  for (const [p, m] of [['empty.txt', 'marketplace-3x3.txt'], ['provider-3x3.txt', 'empty.txt']]) {
    const dir = tmp();
    try {
      const c = cli(dir, p, m);
      assert.equal(c.code, 1, `${p} + ${m}`);
      assert.match(c.err, /EMPTY_OUTPUT/);
      noFile(dir);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  assert.equal(derive('   \n\n', text('marketplace-3x3.txt')).ok, false);
});

test('malformed container line (role word missing): refused, exit 1, no file', () => {
  const r = derive(text('provider-3x3.txt'), text('marketplace-malformed.txt'));
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'MALFORMED_LINE'), JSON.stringify(r.refusals));
  const dir = tmp();
  try {
    const c = cli(dir, 'provider-3x3.txt', 'marketplace-malformed.txt');
    assert.equal(c.code, 1);
    assert.match(c.err, /MALFORMED_LINE/);
    noFile(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a URL anywhere in an output is refused (names only, never the URL)', () => {
  const leaked = text('marketplace-3x3.txt').replace('database=kiorly_marketplace', 'database=postgres://u:p@h/kiorly_marketplace');
  const r = derive(text('provider-3x3.txt'), leaked);
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'URL_IN_OUTPUT'));
  assert.doesNotMatch(JSON.stringify(r.refusals), /postgres:/);
});

test('missing switch_verify=DONE (truncated output) is refused', () => {
  const r = derive(text('provider-3x3.txt').replace('switch_verify=DONE\n', ''), text('marketplace-3x3.txt'));
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'NOT_DONE'));
});

test('swapped documents are refused (each document must carry its own service container)', () => {
  const r = derive(text('marketplace-3x3.txt'), text('provider-3x3.txt'));
  assert.equal(r.ok, false);
  const codes = r.refusals.map((x) => x.code);
  assert.ok(codes.includes('MISSING_CONTAINER_LINE'));
  assert.ok(codes.includes('UNEXPECTED_CONTAINER'));
});

test('duplicate container line inside one document is refused', () => {
  const p = text('provider-3x3.txt');
  const line = p.split('\n').find((l) => l.startsWith('container=platform-provider-1'));
  const r = derive(p.replace(line, `${line}\n${line}`), text('marketplace-3x3.txt'));
  assert.equal(r.ok, false);
  assert.ok(r.refusals.some((x) => x.code === 'DUPLICATE_CONTAINER_LINE'));
});

test('Marketplace container absent (before B3): derived 2 and 2, absent container contributes nothing', () => {
  const r = derive(text('provider-3x3.txt'), text('marketplace-absent.txt'));
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.measured, { services_own_database: 2, distinct_databases: 2 });
  const mp = r.services.find((s) => s.service === 'marketplace');
  assert.equal(mp.state, 'missing');
  assert.equal(mp.database, null);
  assert.deepEqual(mp.reasons, ['NOT_RUNNING']);
});

test('unhealthy service on its own database counts toward distinct but not toward own', () => {
  const m = text('marketplace-3x3.txt').replace('container=platform-marketplace-1 state=running health=healthy', 'container=platform-marketplace-1 state=running health=unhealthy');
  const r = derive(text('provider-3x3.txt'), m);
  assert.equal(r.ok, true, JSON.stringify(r.refusals));
  assert.deepEqual(r.measured, { services_own_database: 2, distinct_databases: 3 });
  assert.deepEqual(r.services.find((s) => s.service === 'marketplace').reasons, ['NOT_HEALTHY']);
});

test('refuses to overwrite: a second run into the same directory exits 1 and leaves the first file unchanged', () => {
  const dir = tmp();
  try {
    assert.equal(cli(dir, 'provider-3x3.txt', 'marketplace-3x3.txt').code, 0);
    const file = join(dir, `c1-${STAMP}.json`);
    const before = readFileSync(file);
    writeFileSync(file, before); // same bytes, still an existing file
    const r = cli(dir, 'provider-3x3.txt', 'marketplace-shared-db.txt');
    assert.equal(r.code, 1);
    assert.match(r.err, /never overwritten/);
    assert.deepEqual(readFileSync(file), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('deterministic: three runs on the same pair into three directories give byte-identical files', () => {
  const dirs = [tmp(), tmp(), tmp()];
  try {
    const hashes = dirs.map((d) => {
      assert.equal(cli(d, 'provider-3x3.txt', 'marketplace-3x3.txt').code, 0);
      return sha(readFileSync(join(d, `c1-${STAMP}.json`)));
    });
    assert.equal(new Set(hashes).size, 1, hashes.join(' '));
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }); }
});

test('usage: missing inputs or a bad stamp exit 2 and write nothing', () => {
  const dir = tmp();
  try {
    assert.equal(run(['--provider', fx('provider-3x3.txt'), '--out-dir', dir]).code, 2);
    assert.equal(cli(dir, 'provider-3x3.txt', 'marketplace-3x3.txt', ['--stamp', '2026-12-28']).code, 2);
    assert.equal(run(['--provider', fx('provider-3x3.txt'), '--marketplace', fx('nope.txt'), '--out-dir', dir, '--stamp', STAMP]).code, 2);
    noFile(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('--now is honoured only under KIORLY_C1_EVIDENCE_TEST=1 (stamp from the clock otherwise)', () => {
  const base = (d) => ['--provider', fx('provider-3x3.txt'), '--marketplace', fx('marketplace-3x3.txt'), '--out-dir', d, '--now', '2020-01-01T15:07:42Z'];
  const a = tmp(); const b = tmp();
  try {
    const t = run(base(a), { KIORLY_C1_EVIDENCE_TEST: '1' });
    assert.equal(t.code, 0, t.err);
    assert.deepEqual(readdirSync(a), ['c1-20200101T1507Z.json']);
    const n = run(base(b), { KIORLY_C1_EVIDENCE_TEST: '0' });
    assert.equal(n.code, 0, n.err);
    assert.match(n.err, /--now ignored outside tests/);
    const [only] = readdirSync(b);
    assert.match(only, /^c1-\d{8}T\d{4}Z\.json$/);
    assert.notEqual(only, 'c1-20200101T1507Z.json');
  } finally { rmSync(a, { recursive: true, force: true }); rmSync(b, { recursive: true, force: true }); }
});

// CLI subprocess tests: the entrypoint must run main() whatever path names the script (kimi review of Clinic PR 924 at e85e0993).
const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = realpathSync(join(HERE, 'c1-evidence.mjs'));
const spawn = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...process.env, KIORLY_C1_EVIDENCE_TEST: '' } });
const cliThrough = (script) => {
  const d = tmp();
  try {
    let r = spawn(script, ['--provider', fx('provider-3x3.txt'), '--out-dir', d]);
    assert.equal(r.status, 2, `${script} missing args: ${r.stderr}`); assert.match(r.stderr, /usage: c1-evidence\.mjs/, script); noFile(d);
    r = spawn(script, ['--provider', fx('empty.txt'), '--marketplace', fx('marketplace-3x3.txt'), '--out-dir', d, '--stamp', STAMP]);
    assert.equal(r.status, 1, `${script} empty provider: ${r.stderr}`); assert.match(r.stderr, /EMPTY_OUTPUT/, script); noFile(d);
    r = spawn(script, ['--provider', fx('provider-3x3.txt'), '--marketplace', fx('marketplace-3x3.txt'), '--out-dir', d, '--stamp', STAMP]);
    assert.equal(r.status, 0, `${script} valid: ${r.stderr}`);
    assert.deepEqual(readdirSync(d), [`c1-${STAMP}.json`], script);
    assert.ok(r.stdout.includes(`sha256 ${sha(readFileSync(join(d, `c1-${STAMP}.json`)))}`), r.stdout);
  } finally { rmSync(d, { recursive: true, force: true }); }
};

test('CLI control: the realpath of the script runs main() (usage exit 2, empty provider exit 1 no file, valid exit 0 file)', () => {
  cliThrough(CLI);
});

test('CLI: a symlink file to the script still runs main() (never a silent exit 0)', () => {
  const d = mkdtempSync(join(tmpdir(), 'c1-link-'));
  try {
    const link = join(d, 'c1.mjs'); symlinkSync(CLI, link);
    cliThrough(link);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: the script through a symlinked parent directory still runs main()', () => {
  const d = mkdtempSync(join(tmpdir(), 'c1-dirlink-'));
  try {
    const dir = join(d, 'sep'); symlinkSync(dirname(CLI), dir, 'dir');
    cliThrough(join(dir, 'c1-evidence.mjs'));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: a copy under /tmp (a symlink to /private/tmp on macOS) still runs main()', { skip: existsSync('/tmp') ? false : 'no /tmp' }, () => {
  const d = mkdtempSync('/tmp/c1-copy-');
  try {
    const copy = join(d, 'c1-evidence.mjs'); copyFileSync(CLI, copy);
    cliThrough(copy);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: an unresolvable invoked path fails closed with exit 2 and a message', () => {
  const src = `process.argv[1] = ${JSON.stringify(join(tmpdir(), 'c1-no-such-dir', 'c1.mjs'))}; await import(${JSON.stringify(pathToFileURL(CLI).href)});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, ''); assert.match(r.stderr, /refused: .*script path/);
});

test('unknown flag: exit 2 usage error and no file, documented flags unchanged', () => {
  const d = tmp();
  try {
    const base = ['--provider', fx('provider-3x3.txt'), '--marketplace', fx('marketplace-3x3.txt'), '--out-dir', d, '--stamp', STAMP];
    for (const extra of [['--before', fx('provider-3x3.txt')], ['--out', d], ['--verbose'], ['--provider=x']]) {
      const r = run([...base, ...extra]);
      assert.equal(r.code, 2, JSON.stringify(extra)); assert.match(r.err, /usage error: unknown flag/, JSON.stringify(extra)); noFile(d);
      const s = spawn(CLI, [...base, ...extra]);
      assert.equal(s.status, 2, JSON.stringify(extra)); assert.match(s.stderr, /usage error: unknown flag/, JSON.stringify(extra)); noFile(d);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
