// Shared-package release coordination check (closure directive item 3). Pure functions with in-memory fakes; no network, no gh, synthetic data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isNextVersion, changelogHeadings, checkChangelog, checkOpenPrBumps, checkConsumerPin, runChecks,
} from './check-shared-package-versions.mjs';

const codes = (fs) => fs.map((f) => `${f.level}:${f.code}`);

test('isNextVersion accepts patch+1, minor+1 (patch 0), major+1 (0.0) only', () => {
  assert.equal(isNextVersion('0.110.0', '0.111.0'), true);
  assert.equal(isNextVersion('0.110.0', '0.110.1'), true);
  assert.equal(isNextVersion('0.110.3', '0.111.0'), true);
  assert.equal(isNextVersion('2.30.0', '3.0.0'), true);
  assert.equal(isNextVersion('0.110.0', '0.112.0'), false);
  assert.equal(isNextVersion('0.110.0', '0.110.0'), false);
  assert.equal(isNextVersion('0.110.0', '0.111.1'), false);
  assert.equal(isNextVersion('0.110.0', 'abc'), false);
});

test('changelogHeadings reads release headings, ignores Unreleased and prose', () => {
  const t = '# Changelog\n\n## Unreleased (x)\n\n## 0.110.0 (minor)\ntext ## 9.9.9\n## 0.109.0\n';
  assert.deepEqual(changelogHeadings(t).map((h) => h.version), ['0.110.0', '0.109.0']);
});

test('checkChangelog: clean consecutive history has no findings', () => {
  assert.deepEqual(checkChangelog('## 0.3.0\n## 0.2.0\n## 0.1.0\n'), []);
});

test('checkChangelog: duplicate heading is an ERROR', () => {
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## 0.3.0\n## 0.2.0\n')), ['ERROR:DUPLICATE_HEADING']);
});

test('checkChangelog: out-of-order heading is an ERROR', () => {
  assert.ok(codes(checkChangelog('## 0.2.0\n## 0.3.0\n')).includes('ERROR:ORDER'));
});

test('checkChangelog: a gap inside the window is a WARN, outside the window is ignored', () => {
  assert.deepEqual(codes(checkChangelog('## 0.5.0\n## 0.3.0\n')), ['WARN:GAP']);
  assert.deepEqual(checkChangelog('## 0.5.0\n## 0.4.0\n## 0.2.0\n', { window: 2 }), []);
});

test('checkChangelog: stacked Unreleased sections are a WARN', () => {
  assert.deepEqual(codes(checkChangelog('## Unreleased (a)\n## Unreleased (b)\n## 0.1.0\n')), ['WARN:UNRELEASED_STACK']);
});

test('checkOpenPrBumps: two PRs bumping to the same version collide', () => {
  const fs = checkOpenPrBumps({ mainVersion: '0.110.0', prs: [
    { number: 1, baseVersion: '0.110.0', headVersion: '0.111.0' },
    { number: 2, baseVersion: '0.110.0', headVersion: '0.111.0' },
  ] });
  assert.deepEqual(codes(fs), ['ERROR:SAME_VERSION']);
  assert.match(fs[0].msg, /1.*2|PR 1.*PR 2/);
});

test('checkOpenPrBumps: PR without a bump is ignored; bump already on main is stale; skipped slot warns', () => {
  const fs = checkOpenPrBumps({ mainVersion: '0.110.0', prs: [
    { number: 1, baseVersion: '0.110.0', headVersion: '0.110.0' },
    { number: 2, baseVersion: '0.109.0', headVersion: '0.110.0' },
    { number: 3, baseVersion: '0.110.0', headVersion: '0.113.0' },
    { number: 4, baseVersion: '0.110.0', headVersion: '0.111.0' },
  ] });
  assert.deepEqual(codes(fs).sort(), ['ERROR:STALE_BUMP', 'WARN:NOT_NEXT'].sort());
});

test('checkConsumerPin: version at pinned ref must equal declared version and the ref must be on main', () => {
  const ok = { pin: { ref: 'a', version: '0.101.0' }, versionAtRef: '0.101.0', compareStatus: 'behind', mainVersion: '0.110.0' };
  assert.deepEqual(codes(checkConsumerPin(ok)), ['INFO:PIN_LAG']);
  assert.ok(codes(checkConsumerPin({ ...ok, versionAtRef: '0.100.0' })).includes('ERROR:PIN_VERSION_MISMATCH'));
  assert.ok(codes(checkConsumerPin({ ...ok, compareStatus: 'diverged' })).includes('ERROR:PIN_NOT_ON_MAIN'));
  assert.deepEqual(codes(checkConsumerPin({ ...ok, pin: { ref: 'a', version: '0.110.0' }, versionAtRef: '0.110.0', compareStatus: 'identical' })), []);
});

test('runChecks wires fakes end to end and fails (exit 1) only on ERROR', async () => {
  const files = {
    'r@main:package.json': '{"version":"0.2.0"}', 'r@b1:package.json': '{"version":"0.2.0"}', 'r@h1:package.json': '{"version":"0.3.0"}',
    'r@h2:package.json': '{"version":"0.3.0"}', 'r@main:CHANGELOG.md': '## 0.2.0\n## 0.1.0\n',
    'c@main:libs.lock.json': '{"platform":{"ref":"p1","version":"0.1.0"}}', 'r@p1:package.json': '{"version":"0.1.0"}',
  };
  const io = {
    file: async (repo, path, ref) => files[`${repo}@${ref}:${path}`] ?? null,
    openPrs: async () => [{ number: 1, baseSha: 'b1', headSha: 'h1' }, { number: 2, baseSha: 'b1', headSha: 'h2' }],
    compare: async () => 'behind',
  };
  const cfg = { packages: [{ repo: 'r', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const res = await runChecks(cfg, io);
  assert.equal(res.exitCode, 1);
  assert.ok(codes(res.findings).includes('ERROR:SAME_VERSION'));
  const clean = await runChecks(cfg, { ...io, openPrs: async () => [] });
  assert.equal(clean.exitCode, 0);
});
