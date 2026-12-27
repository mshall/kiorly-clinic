// V22.3 E+8 (W893): tests for scripts/ci/shared-pin-check.mjs. Synthetic repositories in temp dirs, real tarball bytes, real git for --base-ref.
// Offline: nothing here touches the network or `gh`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bumpClass, buildRecord, isUnbounded, main, parseSpec, releaseImpact, runChecks, satisfies, DEFAULT_RECORD } from './shared-pin-check.mjs';

const SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), 'shared-pin-check.mjs');
const sri = (buf) => 'sha512-' + createHash('sha512').update(buf).digest('base64');

// Builds a consumer repo: root + apps/api (pins contracts 2.0.0 and engines 1.0.0 as tarballs) + apps/web (pins nothing).
function fixture(opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'w893-'));
  const w = (rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), typeof text === 'string' || Buffer.isBuffer(text) ? text : JSON.stringify(text, null, 2)); };
  const tgz = { contracts: Buffer.from('contracts-2.0.0-bytes'), engines: Buffer.from('engines-1.0.0-bytes') };
  w('vendor/kiorly-contracts-2.0.0.tgz', tgz.contracts);
  w('vendor/kiorly-engines-1.0.0.tgz', tgz.engines);
  const apiDeps = opts.apiDeps ?? { '@kiorly/contracts': 'file:../../vendor/kiorly-contracts-2.0.0.tgz', '@kiorly/engines': 'file:../../vendor/kiorly-engines-1.0.0.tgz' };
  w('package.json', { name: 'consumer', private: true, workspaces: ['apps/api', 'apps/web'] });
  w('apps/api/package.json', { name: 'api', version: '0.1.0', dependencies: apiDeps });
  w('apps/web/package.json', { name: 'web', version: '0.1.0', dependencies: {} });
  w('apps/api/src/a.ts', "import { x } from '@kiorly/contracts';\nimport e from '@kiorly/engines/sub';\nexport const y = x;\n");
  const lock = {
    lockfileVersion: 3,
    packages: {
      '': { name: 'consumer', workspaces: ['apps/api', 'apps/web'] },
      'apps/api': { name: 'api', version: '0.1.0', dependencies: apiDeps },
      'apps/web': { name: 'web', version: '0.1.0' },
      'node_modules/@kiorly/contracts': { version: '2.0.0', resolved: 'file:vendor/kiorly-contracts-2.0.0.tgz', integrity: sri(tgz.contracts) },
      'node_modules/@kiorly/engines': { version: '1.0.0', resolved: 'file:vendor/kiorly-engines-1.0.0.tgz', integrity: sri(tgz.engines), peerDependencies: { '@kiorly/contracts': '^2.0.0' } },
    },
  };
  w('package-lock.json', lock);
  const ctx = { dir, w, lock, tgz, rewriteLock: () => w('package-lock.json', ctx.lock), rec: () => { const r = runChecks(dir, { recordPath: DEFAULT_RECORD }); return buildRecord(r.pins); } };
  if (!opts.noRecord) w(DEFAULT_RECORD, ctx.rec());
  return ctx;
}
const codes = (res) => res.findings.map((f) => f.code).sort();
const errs = (res) => res.findings.filter((f) => f.severity === 'error').map((f) => f.code).sort();
const run = (ctx, o = {}) => runChecks(ctx.dir, { recordPath: DEFAULT_RECORD, ...o });
const clean = (ctx) => rmSync(ctx.dir, { recursive: true, force: true });

test('baseline: exact tarball pins, matching lock, record and imports pass with no findings', () => {
  const c = fixture(); try { assert.deepEqual(codes(run(c)), []); } finally { clean(c); }
});

test('NEGATIVE floating range: a caret range in a manifest is an error', () => {
  const c = fixture({ apiDeps: { '@kiorly/contracts': '^2.0.0', '@kiorly/engines': 'file:../../vendor/kiorly-engines-1.0.0.tgz' } }); try {
    assert.ok(errs(run(c)).includes('floating-pin'));
  } finally { clean(c); }
});
test('NEGATIVE floating: latest, star, x-range, tilde, git branch and file: without a version are all errors', () => {
  for (const spec of ['latest', '*', '2.x', '~2.0.0', '>=2.0.0', 'github:org/repo', 'git+https://h/r.git#main', 'file:../../vendor/contracts.tgz', '']) {
    const c = fixture({ apiDeps: { '@kiorly/contracts': spec } }); try {
      const e = errs(run(c));
      assert.ok(e.includes('floating-pin') || e.includes('unversioned-file-pin'), `${JSON.stringify(spec)} -> ${e}`);
    } finally { clean(c); }
  }
});
test('exact registry version and a full-sha git pin classify as pins, not floating', () => {
  assert.equal(parseSpec('1.2.3').kind, 'exact');
  assert.equal(parseSpec('0.9.0-rc.2').kind, 'exact');
  assert.equal(parseSpec('git+https://h/r.git#' + 'a'.repeat(40)).kind, 'git-sha');
  assert.equal(parseSpec('file:../../vendor/kiorly-x-1.2.3.tgz').version, '1.2.3');
});

test('NEGATIVE missing pin: an import with no declaration in its own or the root manifest is an error', () => {
  const c = fixture(); try {
    c.w('apps/web/src/b.ts', "import { z } from '@kiorly/ui-components';\n");
    const r = run(c);
    assert.deepEqual(errs(r), ['missing-pin']);
    assert.match(r.findings.find((f) => f.code === 'missing-pin').message, /ui-components/);
  } finally { clean(c); }
});
test('missing pin: dynamic import() and require() count; a fixture string containing an import does not', () => {
  const c = fixture(); try {
    const DYN = 'imp' + 'ort(', REQ = 'requ' + 'ire('; // built by concatenation so this very file is not scanned as a consumer of these names
    c.w('apps/web/src/c.ts', `const m = await ${DYN}'@kiorly/lazy');\nconst n = ${REQ}'@kiorly/cjs');\nconst fx = [\"import { A } from '@kiorly/fixture-only';\"];\n// import q from '@kiorly/commented';\n`);
    const msgs = run(c).findings.filter((f) => f.code === 'missing-pin').map((f) => f.message).join('\n');
    assert.match(msgs, /@kiorly\/lazy/); assert.match(msgs, /@kiorly\/cjs/);
    assert.doesNotMatch(msgs, /fixture-only/); assert.doesNotMatch(msgs, /commented/);
  } finally { clean(c); }
});
test('a waiver needs a reason, is matched per file, and an unused waiver is a warning', () => {
  const c = fixture(); try {
    c.w('apps/web/src/b.ts', "import { z } from '@kiorly/ui-components';\n");
    const rec = c.rec();
    rec.allowances = [{ package: '@kiorly/ui-components', file: 'apps/web/src/b.ts', reason: 'optional private delivery, tracked elsewhere' }, { package: '@kiorly/gone', file: 'apps/web/src/zz.ts', reason: 'stale waiver for a removed import here' }];
    c.w(DEFAULT_RECORD, rec);
    const r = run(c);
    assert.deepEqual(errs(r), []);
    assert.deepEqual(codes(r), ['allowance-unused']);
    rec.allowances = [{ package: '@kiorly/ui-components', file: 'apps/web/src/b.ts', reason: 'short' }];
    c.w(DEFAULT_RECORD, rec);
    assert.ok(errs(run(c)).includes('allowance-no-reason'));
    assert.ok(errs(run(c)).includes('missing-pin'));
  } finally { clean(c); }
});

test('NEGATIVE lockfile drift: manifest spec differs from the lockfile record of that manifest', () => {
  const c = fixture(); try {
    c.lock.packages['apps/api'].dependencies['@kiorly/engines'] = 'file:../../vendor/kiorly-engines-0.9.0.tgz';
    c.rewriteLock();
    assert.ok(errs(run(c)).includes('lock-drift'));
  } finally { clean(c); }
});
test('NEGATIVE lockfile drift: resolved version or file differs from the pin', () => {
  const c = fixture(); try {
    c.lock.packages['node_modules/@kiorly/contracts'].version = '2.0.1';
    c.lock.packages['node_modules/@kiorly/engines'].resolved = 'file:vendor/kiorly-engines-0.9.0.tgz';
    c.rewriteLock();
    const m = run(c).findings.filter((f) => f.code === 'lock-drift').map((f) => f.message).join('\n');
    assert.match(m, /pinned 2\.0\.0 but lockfile resolved 2\.0\.1/); assert.match(m, /expected file:vendor\/kiorly-engines-1\.0\.0\.tgz/);
  } finally { clean(c); }
});
test('NEGATIVE lockfile drift: a pinned package missing from the lock, and a lockfile that is gone', () => {
  const c = fixture(); try {
    delete c.lock.packages['node_modules/@kiorly/engines']; c.rewriteLock();
    assert.ok(errs(run(c)).includes('lock-drift'));
    rmSync(join(c.dir, 'package-lock.json'));
    assert.ok(errs(run(c)).includes('lockfile-missing'));
  } finally { clean(c); }
});
test('NEGATIVE integrity: tarball bytes changed under the same file name and version', () => {
  const c = fixture(); try {
    c.w('vendor/kiorly-contracts-2.0.0.tgz', Buffer.from('tampered or republished bytes'));
    assert.ok(errs(run(c)).includes('integrity-mismatch'));
  } finally { clean(c); }
});
test('NEGATIVE sidecar and missing artifact', () => {
  const c = fixture(); try {
    c.w('vendor/kiorly-contracts-2.0.0.tgz.sha256', 'f'.repeat(64) + '  kiorly-contracts-2.0.0.tgz\n');
    assert.ok(errs(run(c)).includes('sidecar-mismatch'));
    rmSync(join(c.dir, 'vendor/kiorly-engines-1.0.0.tgz'));
    assert.ok(errs(run(c)).includes('missing-artifact'));
  } finally { clean(c); }
});
test('NEGATIVE pin conflict: two workspaces pin different releases of one package', () => {
  const c = fixture(); try {
    c.w('apps/web/package.json', { name: 'web', version: '0.1.0', dependencies: { '@kiorly/contracts': 'file:../../vendor/kiorly-contracts-2.1.0.tgz' } });
    assert.ok(errs(run(c)).includes('pin-conflict'));
  } finally { clean(c); }
});
test('NEGATIVE nested copy: a second, different release of a pinned package inside the lock', () => {
  const c = fixture(); try {
    c.lock.packages['node_modules/foo/node_modules/@kiorly/contracts'] = { version: '1.9.0' }; c.rewriteLock();
    assert.ok(errs(run(c)).includes('nested-copy'));
  } finally { clean(c); }
});

test('graph: a released package whose range excludes the consumer pin is an error; an unbounded range is a warning; a missing peer is an error', () => {
  const c = fixture(); try {
    c.lock.packages['node_modules/@kiorly/engines'].peerDependencies = { '@kiorly/contracts': '^3.0.0' }; c.rewriteLock();
    assert.ok(errs(run(c)).includes('graph-incompatible'));
    c.lock.packages['node_modules/@kiorly/engines'].peerDependencies = { '@kiorly/contracts': '*' }; c.rewriteLock();
    const r = run(c); assert.deepEqual(errs(r), []); assert.ok(codes(r).includes('graph-unbounded-range'));
    c.lock.packages['node_modules/@kiorly/engines'].peerDependencies = { '@kiorly/barcode': '^1.0.0' }; c.rewriteLock();
    assert.ok(errs(run(c)).includes('graph-missing-peer'));
    c.lock.packages['node_modules/@kiorly/engines'].peerDependencies = { '@kiorly/contracts': '2.0.0 - 3.0.0' }; c.rewriteLock();
    assert.ok(codes(run(c)).includes('graph-range-unparseable'));
  } finally { clean(c); }
});

test('NEGATIVE record: absent record and drifted record are errors', () => {
  const c = fixture({ noRecord: true }); try {
    assert.ok(errs(run(c)).includes('missing-record'));
    const rec = c.rec(); rec.pins['@kiorly/engines'].version = '9.9.9'; c.w(DEFAULT_RECORD, rec);
    assert.ok(errs(run(c)).includes('record-drift'));
  } finally { clean(c); }
});

// ---- base comparison: major bump needs a migration note, releases are immutable ----
function bump(c, { note = null, noteText = null, record = true } = {}) {
  const base = c.rec();
  c.w('vendor/kiorly-contracts-3.0.0.tgz', Buffer.from('contracts-3.0.0-bytes'));
  const deps = { '@kiorly/contracts': 'file:../../vendor/kiorly-contracts-3.0.0.tgz', '@kiorly/engines': 'file:../../vendor/kiorly-engines-1.0.0.tgz' };
  c.w('apps/api/package.json', { name: 'api', version: '0.1.0', dependencies: deps });
  c.lock.packages['apps/api'].dependencies = deps;
  c.lock.packages['node_modules/@kiorly/contracts'] = { version: '3.0.0', resolved: 'file:vendor/kiorly-contracts-3.0.0.tgz', integrity: sri(Buffer.from('contracts-3.0.0-bytes')) };
  c.lock.packages['node_modules/@kiorly/engines'].peerDependencies = { '@kiorly/contracts': '>=2.0.0' };
  c.rewriteLock();
  rmSync(join(c.dir, 'vendor/kiorly-contracts-2.0.0.tgz'));
  const cur = c.rec();
  if (note) cur.migrations = [{ package: '@kiorly/contracts', from: '2.0.0', to: '3.0.0', note }];
  if (noteText !== null) c.w(note ?? 'notes/m.md', noteText);
  if (record) c.w(DEFAULT_RECORD, cur);
  return base;
}
test('NEGATIVE major bump without a migration note is an error', () => {
  const c = fixture(); try {
    const base = bump(c);
    assert.deepEqual(errs(run(c, { baseRecord: base })), ['major-bump-no-migration-note']);
  } finally { clean(c); }
});
test('NEGATIVE major bump with a note that is missing, trivial, wrong versions, no rollback, or escapes the repo', () => {
  const c = fixture(); try {
    let base = bump(c, { note: 'notes/m.md' });
    assert.ok(errs(run(c, { baseRecord: base })).includes('major-bump-bad-migration-note'));
    const text = (s) => c.w('notes/m.md', s);
    text('too short'); assert.match(run(c, { baseRecord: base }).findings.find((f) => f.code === 'major-bump-bad-migration-note').message, /trivial/);
    text('Upgrade steps for the release that has changed the contract surface completely: nothing about versions here.');
    assert.match(run(c, { baseRecord: base }).findings.find((f) => f.code === 'major-bump-bad-migration-note').message, /must name both/);
    text('Upgrade 2.0.0 to 3.0.0: replace the old signing helper with the new one in every call site of the api.');
    assert.match(run(c, { baseRecord: base }).findings.find((f) => f.code === 'major-bump-bad-migration-note').message, /rollback/);
    const rec = c.rec(); rec.migrations = [{ package: '@kiorly/contracts', from: '2.0.0', to: '3.0.0', note: '../outside.md' }]; c.w(DEFAULT_RECORD, rec);
    assert.match(run(c, { baseRecord: base }).findings.find((f) => f.code === 'major-bump-bad-migration-note').message, /escapes/);
  } finally { clean(c); }
});
test('major bump with a complete migration note passes', () => {
  const c = fixture(); try {
    const base = bump(c, { note: 'notes/m.md', noteText: 'Upgrade 2.0.0 to 3.0.0: replace the old signing helper in every api call site.\nRollback: pin 2.0.0 again and restore the tarball.\n' });
    assert.deepEqual(errs(run(c, { baseRecord: base })), []);
  } finally { clean(c); }
});
test('0.x minor bump counts as breaking; patch and prerelease moves do not need a note', () => {
  assert.equal(bumpClass('0.9.0', '0.10.0'), 'breaking-0x');
  assert.equal(bumpClass('2.24.0', '3.0.0'), 'major');
  assert.equal(bumpClass('3.0.0', '2.24.0'), 'major');
  assert.equal(bumpClass('0.9.0-rc.2', '0.9.0-rc.3'), 'compatible');
  assert.equal(bumpClass('1.2.0', '1.3.4'), 'compatible');
  assert.equal(bumpClass('1.2.0', '1.2.0'), 'same');
});
test('NEGATIVE republished version: same version string, different tarball bytes versus the base record', () => {
  const c = fixture(); try {
    const base = c.rec();
    c.w('vendor/kiorly-engines-1.0.0.tgz', Buffer.from('rebuilt-with-same-version'));
    c.lock.packages['node_modules/@kiorly/engines'].integrity = sri(Buffer.from('rebuilt-with-same-version')); c.rewriteLock();
    c.w(DEFAULT_RECORD, c.rec());
    assert.deepEqual(errs(run(c, { baseRecord: base })), ['republished-version']);
  } finally { clean(c); }
});

// ---- producer side ----
test('releaseImpact: pinned consumers are unaffected until they change a pin; a consumer with no record is an error', () => {
  const rec = (v) => ({ pins: { '@kiorly/contracts': { version: v } } });
  const r = releaseImpact({ pkg: '@kiorly/contracts', version: '3.0.0', records: [{ consumer: 'clinic', record: rec('2.24.0') }, { consumer: 'lab', record: rec('3.0.0') }, { consumer: 'misc', record: { pins: {} } }], expectedConsumers: ['clinic', 'lab', 'misc', 'dental'] });
  const by = Object.fromEntries(r.rows.map((x) => [x.consumer, x]));
  assert.equal(by.clinic.status, 'UNAFFECTED_UNTIL_PIN_CHANGES'); assert.equal(by.clinic.needsMigrationNote, true);
  assert.equal(by.lab.status, 'ALREADY_ON_RELEASE'); assert.equal(by.misc.status, 'NOT_A_CONSUMER'); assert.equal(by.dental.status, 'UNKNOWN');
  assert.deepEqual(r.findings.map((f) => f.code), ['consumer-record-missing']);
});

// ---- semver ----
test('satisfies: ranges used in lockfile peer maps', () => {
  const t = [['2.24.0', '^2.0.0', true], ['3.0.0', '^2.0.0', false], ['0.6.0', '^0.6.0', true], ['0.7.0', '^0.6.0', false], ['1.2.3', '~1.2.0', true], ['1.3.0', '~1.2.0', false],
    ['1.10.0', '>=1.0.0 <2', true], ['2.0.0', '>=1.0.0 <2', false], ['2.0.0', '1 || 2', true], ['9.0.0', '*', true], ['1.0.0-rc.1', '*', false], ['0.9.0-rc.2', '>=0.9.0-rc.1', true],
    ['1.2.3', '1.x', true], ['1.2.3', '=1.2.3', true], ['1.2.4', '1.2.3', false]];
  for (const [v, r, want] of t) assert.equal(satisfies(v, r), want, `${v} vs ${r}`);
  assert.equal(satisfies('1.0.0', '1.0.0 - 2.0.0'), null); assert.equal(satisfies('1.0.0', 'latest'), null); assert.equal(satisfies('x', '1'), null);
  assert.ok(isUnbounded('*') && isUnbounded('') && isUnbounded('>=0') && !isUnbounded('^1.0.0'));
});

// ---- CLI, with real git for --base-ref ----
function cli(c, args) { return spawnSync(process.execPath, [SCRIPT, '--root', c.dir, ...args], { encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } }); }
test('CLI: exit 0 on a clean repo, 1 on an error finding, 2 on usage error; --json is parseable', () => {
  const c = fixture(); try {
    assert.equal(cli(c, []).status, 0);
    const j = JSON.parse(cli(c, ['--json']).stdout); assert.equal(j.errors, 0); assert.ok(j.pins['@kiorly/contracts']);
    assert.equal(cli(c, ['--bogus']).status, 2);
    assert.equal(cli(c, ['--base-ref', 'a;b']).status, 2);
    c.w('apps/web/src/b.ts', "import { z } from '@kiorly/ui-components';\n");
    assert.equal(cli(c, []).status, 1);
  } finally { clean(c); }
});
test('CLI: --strict-warn turns a warning into a failure', () => {
  const c = fixture(); try {
    c.w('vendor/kiorly-old-0.1.0.tgz', 'x');
    assert.equal(cli(c, []).status, 0);
    assert.equal(cli(c, ['--strict-warn']).status, 1);
  } finally { clean(c); }
});
test('CLI: --write-record refuses to bless broken pins, then writes a record that passes', () => {
  const c = fixture({ noRecord: true }); try {
    assert.equal(cli(c, []).status, 1);
    assert.equal(cli(c, ['--write-record']).status, 0);
    assert.equal(cli(c, []).status, 0);
    c.w('apps/api/package.json', { name: 'api', version: '0.1.0', dependencies: { '@kiorly/contracts': '^2.0.0' } });
    assert.equal(cli(c, ['--write-record']).status, 1);
  } finally { clean(c); }
});
test('CLI: --base-ref reads the record from git and catches a major bump without a note; first adoption (no base record) is not an error', () => {
  const c = fixture(); try {
    const git = (...a) => spawnSync('git', ['-C', c.dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'base');
    assert.equal(cli(c, ['--base-ref', 'main']).status, 0);
    bump(c);
    const r = cli(c, ['--base-ref', 'main']);
    assert.equal(r.status, 1); assert.match(r.stdout, /major-bump-no-migration-note/);
    const first = fixture({ noRecord: true }); try {
      spawnSync('git', ['-C', first.dir, 'init', '-q', '-b', 'main']);
      spawnSync('git', ['-C', first.dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'x']);
      cli(first, ['--write-record']);
      assert.equal(cli(first, ['--base-ref', 'main']).status, 0);
    } finally { clean(first); }
  } finally { clean(c); }
});
test('CLI: --impact prints per-consumer status from a records directory', () => {
  const c = fixture(); try {
    c.w('records/clinic.json', { pins: { '@kiorly/contracts': { version: '2.24.0' } } });
    const r = cli(c, ['--impact', '@kiorly/contracts@3.0.0', '--records-dir', join(c.dir, 'records'), '--consumers', 'clinic,lab', '--json']);
    assert.equal(r.status, 1);
    assert.equal(JSON.parse(r.stdout).rows.find((x) => x.consumer === 'lab').status, 'UNKNOWN');
  } finally { clean(c); }
});
test('the module has no network or process-spawn surface beyond git show for --base-ref', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(SCRIPT, 'utf8');
  assert.doesNotMatch(src, /\bfetch\(|node:https?|node:net|node:dns|\bgh\b['"]/);
  assert.deepEqual([...new Set([...src.matchAll(/spawnSync\(\s*'([a-z]+)'/g)].map((m) => m[1]))], ['git']);
});

function gitRepo(c) {
  const git = (...a) => spawnSync('git', ['-C', c.dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'base');
  return git;
}
test('NEGATIVE --base-ref: a typo or a ref missing from a shallow checkout exits 2 and never skips the base comparisons', () => {
  const c = fixture(); try {
    gitRepo(c);
    for (const ref of ['mian', 'origin/main']) { // origin/main does not exist here: the shape of a shallow CI checkout
      const r = cli(c, ['--base-ref', ref]);
      assert.equal(r.status, 2, ref); assert.match(r.stderr, /does not resolve to a commit/);
    }
  } finally { clean(c); }
});
test('--base-ref: a resolvable ref with no record at that path is logged first adoption; a present record logs its sha', () => {
  const c = fixture({ noRecord: true }); try {
    const git = gitRepo(c); cli(c, ['--write-record']);
    const r = cli(c, ['--base-ref', 'main']);
    assert.equal(r.status, 0); assert.match(r.stdout, /base record: none \(first adoption; .* is absent at [0-9a-f]{12}\)/);
    git('add', '-A'); git('commit', '-q', '-m', 'rec');
    assert.match(cli(c, ['--base-ref', 'main']).stdout, /base record: [0-9a-f]{40}/);
  } finally { clean(c); }
});
test('NEGATIVE --base-ref starting with a dash is rejected as a usage error', () => {
  const c = fixture(); try {
    gitRepo(c);
    for (const ref of ['-x', '--output=/tmp/x']) { const r = cli(c, ['--base-ref', ref]); assert.equal(r.status, 2, ref); assert.match(r.stderr, /must not start with "-"/); }
  } finally { clean(c); }
});
test('import scan: commented dynamic imports are not hits; a multi-line dynamic import() is a hit; a string holding import() text stays a known false positive', () => {
  const c = fixture(); try {
    const D = 'imp' + 'ort(', R = 'requ' + 'ire(';
    c.w('apps/web/src/d.ts', `// const a = await ${D}'@kiorly/line-comment');\n/* ${R}'@kiorly/block-comment') */\nconst ok = await ${D}\n  '@kiorly/multi-line',\n);\nconst s = "${D}'@kiorly/in-string')";\nconst t = 'it\\'s'; // ${D}'@kiorly/after-escape')\n`);
    const msgs = run(c).findings.filter((f) => f.code === 'missing-pin').map((f) => f.message).join('\n');
    assert.match(msgs, /@kiorly\/multi-line/);
    assert.match(msgs, /@kiorly\/in-string/); // documented limit: strings are not parsed out
    assert.doesNotMatch(msgs, /line-comment|block-comment|after-escape/);
  } finally { clean(c); }
});
