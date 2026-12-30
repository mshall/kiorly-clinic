// Shared-package release coordination check (closure directive item 3). Pure functions with in-memory fakes; no network, no gh, synthetic data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from './check-shared-package-versions.mjs';

const { isNextVersion, changelogHeadings, checkChangelog, checkOpenPrBumps, checkConsumerPin, runChecks } = M;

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

test('runChecks wires fakes end to end: exit 1 on ERROR, exit 0 only when fully checked and clean', async () => {
  const files = {
    'r@main:package.json': '{"version":"0.2.0"}', 'r@b1:package.json': '{"version":"0.2.0"}', 'r@h1:package.json': '{"version":"0.3.0"}',
    'r@h2:package.json': '{"version":"0.3.0"}', 'r@main:CHANGELOG.md': '## 0.2.0\n## 0.1.0\n',
    'c@main:libs.lock.json': '{"platform":{"ref":"abcdef1","version":"0.1.0"}}', 'r@abcdef1:package.json': '{"version":"0.1.0"}',
  };
  const io = {
    file: async (repo, path, ref) => files[`${repo}@${ref}:${path}`] ?? null,
    openPrs: async () => ({ prs: [{ number: 1, baseSha: 'b1', headSha: 'h1' }, { number: 2, baseSha: 'b1', headSha: 'h2' }], complete: true }),
    compare: async () => 'behind',
  };
  const cfg = { packages: [{ repo: 'r', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const res = await runChecks(cfg, io);
  assert.equal(res.exitCode, 1);
  assert.ok(codes(res.findings).includes('ERROR:SAME_VERSION'));
  const clean = await runChecks(cfg, { ...io, openPrs: async () => ({ prs: [], complete: true }) });
  assert.equal(clean.exitCode, 0);
});

// ---------- review 212/213 fixes (red-first) ----------
const H40 = (c) => c.repeat(40);
const cfg1 = { packages: [{ repo: 'r', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [] };
const okFiles = { 'r@main:package.json': '{"version":"0.2.0"}', 'r@main:CHANGELOG.md': '## 0.2.0\n## 0.1.0\n' };
const mkIo = (files, over = {}) => ({ file: async (r, p, ref) => files[`${r}@${ref}:${p}`] ?? null, openPrs: async () => ({ prs: [], complete: true }), compare: async () => 'behind', ...over });

// D1 pagination
test('D1 makeGhIo.openPrs follows pages until a short page (203 PRs over 3 pages)', async () => {
  const mk = (n, start) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ number: start + i, baseSha: H40('a'), headSha: H40('b') })));
  const calls = [];
  const run = (args) => { calls.push(args[0]); const pg = Number(/[&?]page=(\d+)/.exec(args[0])[1]); return pg === 1 ? mk(100, 1) : pg === 2 ? mk(100, 101) : mk(3, 201); };
  const r = await M.makeGhIo(run).openPrs('o/r');
  assert.equal(r.prs.length, 203); assert.equal(r.complete, true); assert.equal(calls.length, 3);
});
test('D1 exactly 100 PRs: the next page is fetched (and empty) so the answer is complete, not assumed', async () => {
  const full = JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ number: i + 1, baseSha: H40('a'), headSha: H40('b') })));
  let n = 0;
  const r = await M.makeGhIo((args) => { n++; return /[&?]page=1$/.test(args[0]) ? full : '[]'; }).openPrs('o/r');
  assert.equal(n, 2); assert.equal(r.prs.length, 100); assert.equal(r.complete, true);
});
test('D1 page cap hit with a still-full page is INCOMPLETE (complete=false), never silently clean', async () => {
  const full = JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ number: i + 1, baseSha: H40('a'), headSha: H40('b') })));
  const r = await M.makeGhIo(() => full).openPrs('o/r');
  assert.equal(r.complete, false); assert.equal(r.prs.length, 100 * M.MAX_PR_PAGES);
});
test('D1 runChecks: truncated PR list gives INCOMPLETE and exit 2', async () => {
  const res = await runChecks(cfg1, mkIo(okFiles, { openPrs: async () => ({ prs: [], complete: false }) }));
  assert.ok(codes(res.findings).includes('INCOMPLETE:PRS_TRUNCATED')); assert.equal(res.exitCode, 2);
});
test('D1 runChecks: malformed openPrs answer (not { prs, complete }) is INCOMPLETE', async () => {
  const res = await runChecks(cfg1, mkIo(okFiles, { openPrs: async () => [] }));
  assert.equal(res.exitCode, 2);
});
test('D1 makeGhIo rejects malformed PR rows (non-hex sha, non-integer number)', async () => {
  await assert.rejects(M.makeGhIo(() => JSON.stringify([{ number: 1, baseSha: 'x\u001b[2J', headSha: H40('b') }])).openPrs('o/r'));
  await assert.rejects(M.makeGhIo(() => JSON.stringify([{ number: 'a', baseSha: H40('a'), headSha: H40('b') }])).openPrs('o/r'));
});

// D2 missing / garbage CHANGELOG
test('D2 missing CHANGELOG (404 -> null) is INCOMPLETE, exit 2, not clean', async () => {
  const files = { 'r@main:package.json': '{"version":"0.2.0"}' };
  const res = await runChecks(cfg1, mkIo(files));
  assert.deepEqual(codes(res.findings), ['INCOMPLETE:CHANGELOG_MISSING']); assert.equal(res.exitCode, 2);
});
test('D2 CHANGELOG with no release headings (garbage, empty, v-prefixed, html) is INCOMPLETE', () => {
  for (const t of ['garbage', '', '<html>404</html>', '## v0.3.0\n## v0.2.0\n', '# Changelog\n## Unreleased\n']) {
    assert.ok(codes(checkChangelog(t)).includes('INCOMPLETE:CHANGELOG_NO_HEADINGS'), JSON.stringify(t));
  }
  assert.ok(codes(checkChangelog(null)).includes('INCOMPLETE:CHANGELOG_NO_HEADINGS'));
});
test('D2 a v-prefixed heading among valid ones is a visible WARN, not invisible', () => {
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## v0.2.0\n## 0.1.0\n')).filter((c) => c.includes('MALFORMED')), ['WARN:MALFORMED_HEADING']);
});
test('D2 main package.json unreadable is INCOMPLETE (could not check), exit 2', async () => {
  const res = await runChecks(cfg1, mkIo({}));
  assert.deepEqual(codes(res.findings), ['INCOMPLETE:UNREADABLE']); assert.equal(res.exitCode, 2);
});
test('D2 consumer lock unreadable / no platform.ref is INCOMPLETE; non-hex ref is INCOMPLETE and never reaches the API', async () => {
  const cfg = { ...cfg1, consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  for (const lock of [null, 'not json', '{}', '{"platform":{"version":"1.0.0"}}', '{"platform":{"ref":"../x?y","version":"1.0.0"}}']) {
    let compared = false;
    const res = await runChecks(cfg, mkIo({ ...okFiles, 'c@main:libs.lock.json': lock }, { compare: async () => { compared = true; return 'behind'; } }));
    assert.ok(codes(res.findings).includes('INCOMPLETE:PIN_UNREADABLE'), String(lock)); assert.equal(res.exitCode, 2); assert.equal(compared, false);
  }
});
test('D2 a PR whose base or head version cannot be read is INCOMPLETE (not skipped as "no bump")', async () => {
  const files = { ...okFiles, 'r@b1:package.json': '{"version":"0.2.0"}' };
  const res = await runChecks(cfg1, mkIo(files, { openPrs: async () => ({ prs: [{ number: 7, baseSha: 'b1', headSha: 'h1' }], complete: true }) }));
  assert.ok(codes(res.findings).includes('INCOMPLETE:PR_UNREADABLE')); assert.equal(res.exitCode, 2);
});

// D3 exit-code contract
test('D3 exitCodeFor: 0 clean, 1 ERROR, 2 INCOMPLETE (wins over ERROR), WARN/INFO alone stay 0', () => {
  const x = (level) => ({ level, code: 'X' });
  assert.equal(M.exitCodeFor([]), 0);
  assert.equal(M.exitCodeFor([x('WARN'), x('INFO')]), 0);
  assert.equal(M.exitCodeFor([x('ERROR')]), 1);
  assert.equal(M.exitCodeFor([x('ERROR'), x('INCOMPLETE')]), 2);
  assert.equal(M.exitCodeFor([x('INCOMPLETE')]), 2);
});
test('D3 an io throw (gh missing / HTTP 401, 403, 500) becomes INCOMPLETE per unit with a fixed label, exit 2, no throw', async () => {
  for (const [err, label] of [[Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' }), /not found/], [Object.assign(new Error('x'), { stderr: 'gh: Bad credentials (HTTP 401)' }), /HTTP 401/], [Object.assign(new Error('x'), { stderr: 'rate limit (HTTP 403)' }), /HTTP 403/], [Object.assign(new Error('x'), { stderr: 'whatever' }), /gh call failed/]]) {
    const res = await runChecks(cfg1, mkIo({}, { file: async () => { throw err; } }));
    assert.equal(res.exitCode, 2); assert.deepEqual(codes(res.findings), ['INCOMPLETE:IO_FAILURE']); assert.match(res.findings[0].msg, label);
  }
});
test('D3 describeFailure never echoes error text (ESC, newline)', () => {
  const m = M.describeFailure(Object.assign(new Error('boom\u001b[2J'), { stderr: 'bad\u001b[2J\nforged (HTTP 4x)' }));
  assert.equal(m, 'gh call failed');
});
test('D3 parseArgs: usage errors are reported (exit 2 path), valid args parsed', () => {
  assert.deepEqual(M.parseArgs([]), { window: 10 });
  assert.deepEqual(M.parseArgs(['--window', '3']), { window: 3 });
  for (const bad of [['--window', 'abc'], ['--window'], ['--window', '0'], ['--window', '-1'], ['--window', '1.5'], ['--bogus'], ['--window', '3', 'x']]) assert.ok(M.parseArgs(bad).error, JSON.stringify(bad));
});
test('D3 CLI: bad usage exits 2; with gh missing on PATH every unit is INCOMPLETE and the process exits 2 (not 0, not a stack trace)', async () => {
  const { spawnSync } = await import('node:child_process');
  const script = new URL('./check-shared-package-versions.mjs', import.meta.url).pathname;
  const usage = spawnSync(process.execPath, [script, '--window', 'abc'], { encoding: 'utf8', env: { PATH: '/nonexistent' } });
  assert.equal(usage.status, 2);
  const nogh = spawnSync(process.execPath, [script], { encoding: 'utf8', env: { PATH: '/nonexistent' } });
  assert.equal(nogh.status, 2); assert.match(nogh.stdout, /INCOMPLETE/); assert.doesNotMatch(nogh.stderr, /at .*\.mjs/);
});

// D4 no input-derived free text in output
const ESC = '\u001b';
test('D4 show(): only parsed semver or a fixed placeholder with a short hash, never raw text', () => {
  assert.equal(M.show('0.110.0'), '0.110.0'); assert.equal(M.show('1.0.0-rc.1'), '1.0.0-rc.1'); assert.equal(M.show(null), '<unreadable>');
  const hostile = `x${ESC}[2J\n0 finding(s), 0 ERROR; exit 0`;
  assert.match(M.show(hostile), /^<invalid:[0-9a-f]{8}>$/);
  assert.match(M.show('9'.repeat(5000)), /^<invalid:[0-9a-f]{8}>$/);
});
test('D4 checkOpenPrBumps BAD_VERSION and checkConsumerPin messages echo no hostile text', () => {
  const hostile = `x${ESC}[2J\nFORGED 0 finding(s) exit 0`;
  const a = checkOpenPrBumps({ mainVersion: '0.1.0', prs: [{ number: 5, baseVersion: '0.1.0', headVersion: hostile }] });
  const b = checkConsumerPin({ pin: { ref: 'abcdef12', version: hostile }, versionAtRef: hostile + '2', compareStatus: `evil${ESC}[31m\nforged`, mainVersion: '0.1.0' });
  for (const fnd of [...a, ...b]) { assert.doesNotMatch(fnd.msg, /[\u0000-\u001f\u007f]/); assert.doesNotMatch(fnd.msg, /FORGED|forged|evil/); assert.ok(fnd.msg.length < 200); }
  assert.ok(codes(a).includes('ERROR:BAD_VERSION')); assert.ok(codes(b).includes('ERROR:PIN_VERSION_MISMATCH')); assert.ok(codes(b).includes('INCOMPLETE:PIN_STATUS_UNREADABLE'));
});
test('D4 end to end: hostile package.json version and lock never reach the rendered output', async () => {
  const hostile = `0.2.0${ESC}[2J\nFORGED`;
  const cfg = { ...cfg1, consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const files = { ...okFiles, 'r@b1:package.json': '{"version":"0.2.0"}', [`r@${H40('c')}:package.json`]: JSON.stringify({ version: hostile }), 'c@main:libs.lock.json': JSON.stringify({ platform: { ref: 'abcdef12', version: hostile } }) };
  const res = await runChecks(cfg, mkIo(files, { openPrs: async () => ({ prs: [{ number: 3, baseSha: 'b1', headSha: H40('c') }], complete: true }), compare: async () => `x${ESC}FORGED` }));
  const out = M.render(res);
  assert.doesNotMatch(out, /[\u0000-\u0009\u000b-\u001f\u007f]/); assert.doesNotMatch(out, /FORGED/);
});
test('D4 render(): defence in depth strips control chars, caps length, one summary line', () => {
  const out = M.render({ findings: [{ level: 'WARN', code: 'X', scope: 's', msg: `a${ESC}[2J\nb${'z'.repeat(1000)}` }], exitCode: 0 });
  const lines = out.split('\n');
  assert.equal(lines.length, 2); assert.ok(lines[0].length <= 400); assert.doesNotMatch(out, /\u001b/); assert.match(lines[1], /^1 finding\(s\), 0 ERROR, 0 INCOMPLETE; exit 0$/);
});

// E1 / E2 full semver incl. pre-release
test('E1 0.4.0-rc.1 and 0.4.0 are distinct headings (no DUPLICATE) and in valid order', () => {
  assert.deepEqual(checkChangelog('## 0.4.0\n## 0.4.0-rc.1\n## 0.3.0\n'), []);
  assert.deepEqual(codes(checkChangelog('## 0.4.0-rc.1\n## 0.4.0\n')), ['ERROR:ORDER']);
  assert.deepEqual(codes(checkChangelog('## 0.4.0-rc.1\n## 0.4.0-rc.1\n')), ['ERROR:DUPLICATE_HEADING']);
});
test('E1 semver precedence: 0.9.0 < 0.10.0 < 0.110.0 and pre-release ordering', () => {
  assert.ok(M.cmp('0.10.0', '0.9.0') > 0); assert.ok(M.cmp('0.110.0', '0.10.0') > 0); assert.ok(M.cmp('0.9.0', '0.110.0') < 0);
  assert.ok(M.cmp('0.4.0-rc.1', '0.4.0') < 0); assert.ok(M.cmp('0.4.0-rc.2', '0.4.0-rc.10') < 0); assert.ok(M.cmp('0.4.0-alpha', '0.4.0-1') > 0);
  assert.ok(M.cmp('0.4.0-rc', '0.4.0-rc.1') < 0); assert.equal(M.cmp('1.0.0-rc.1', '1.0.0-rc.1'), 0);
  assert.deepEqual(codes(checkChangelog('## 0.110.0\n## 0.10.0\n## 0.9.0\n')).filter((c) => c.startsWith('ERROR')), []);
  assert.deepEqual(codes(checkChangelog('## 0.9.0\n## 0.10.0\n## 0.110.0\n')).filter((c) => c.startsWith('ERROR')), ['ERROR:ORDER', 'ERROR:ORDER']);
});
test('E1 invalid semver forms are rejected (leading zeros, build, v-prefix)', () => {
  for (const v of ['01.2.3', '1.2', 'v1.2.3', '1.2.3+b', '1.2.3-', '1.2.3-01', '1.2.3-a..b']) assert.equal(M.parse(v), null, v);
});
test('E2 pre-release main version with a PR bump does not crash; release after rc is the next version', () => {
  const fs = checkOpenPrBumps({ mainVersion: '0.9.0-rc.2', prs: [{ number: 1, baseVersion: '0.9.0-rc.2', headVersion: '0.9.0' }, { number: 2, baseVersion: '0.9.0-rc.2', headVersion: '0.9.0-rc.1' }] });
  assert.deepEqual(codes(fs), ['ERROR:STALE_BUMP']);
  assert.equal(isNextVersion('0.9.0-rc.2', '0.9.0'), true); assert.equal(isNextVersion('0.9.0', '0.9.1-rc.1'), true); assert.equal(isNextVersion('0.9.0', '0.9.2-rc.1'), false); assert.equal(isNextVersion('0.9.0', '0.9.0-rc.1'), false); assert.equal(isNextVersion('0.9.0-rc.1', '0.9.0-rc.2'), true);
});

// survivors from record 213 (fail-closed paths) and E3
test('213 default window is 10: a gap between headings 9 and 10 is reported, between 10 and 11 is not', () => {
  const v = (i) => `0.${100 - i}.0`;
  const mk = (skipAt) => Array.from({ length: 12 }, (_, i) => `## ${i < skipAt ? v(i) : `0.${100 - i - 1}.0`}`).join('\n');
  assert.deepEqual(codes(checkChangelog(mk(9))), ['WARN:GAP']);
  assert.deepEqual(codes(checkChangelog(mk(10))), []);
});
test('213 BAD_VERSION: a PR declaring a non-semver version is an ERROR', () => {
  assert.deepEqual(codes(checkOpenPrBumps({ mainVersion: '0.1.0', prs: [{ number: 1, baseVersion: '0.1.0', headVersion: 'banana' }] })), ['ERROR:BAD_VERSION']);
});
test('213 pin ancestry: only behind and identical pass; ahead/diverged/unknown error', () => {
  const base = { pin: { ref: 'abcdef12', version: '0.1.0' }, versionAtRef: '0.1.0', mainVersion: '0.1.0' };
  for (const s of ['behind', 'identical']) assert.deepEqual(codes(checkConsumerPin({ ...base, compareStatus: s })), []);
  for (const s of ['ahead', 'diverged', 'unknown']) assert.deepEqual(codes(checkConsumerPin({ ...base, compareStatus: s })), ['ERROR:PIN_NOT_ON_MAIN'], String(s));
  for (const s of [undefined, null, '', 'x']) assert.deepEqual(codes(checkConsumerPin({ ...base, compareStatus: s })), ['INCOMPLETE:PIN_STATUS_UNREADABLE'], String(s));
});
test('213 file(): HTTP 404 is null, any other failure throws (not null)', async () => {
  const io404 = M.makeGhIo(() => { throw Object.assign(new Error('x'), { stderr: 'Not Found (HTTP 404)' }); });
  assert.equal(await io404.file('o/r', 'CHANGELOG.md', 'main'), null);
  const io403 = M.makeGhIo(() => { throw Object.assign(new Error('x'), { stderr: 'forbidden (HTTP 403)' }); });
  await assert.rejects(io403.file('o/r', 'CHANGELOG.md', 'main'));
  await assert.rejects(M.makeGhIo(() => '').file('o/r', 'f', '../x'));
});
test('213 read-only: every gh call is a `gh api` GET (no -X/--method/-f/-F/--input)', async () => {
  const seen = [];
  const io = M.makeGhIo((args) => { seen.push(args); return args.join(' ').includes('compare') ? 'behind\n' : args.join(' ').includes('pulls') ? '[]' : 'x'; });
  await io.file('o/r', 'a', 'main'); await io.openPrs('o/r'); await io.compare('o/r', 'abcdef12');
  for (const a of seen) assert.equal(a.some((t) => /^(-X|--method|-f|-F|--field|--raw-field|--input)$/.test(t)), false);
  assert.ok(seen.length >= 3);
});
test('213 runChecks: an INCOMPLETE in one repo does not hide ERRORs elsewhere, and the exit is 2', async () => {
  const cfg = { packages: [{ repo: 'a', versionFile: 'package.json', changelog: 'CHANGELOG.md' }, { repo: 'b', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [] };
  const files = { 'b@main:package.json': '{"version":"0.2.0"}', 'b@main:CHANGELOG.md': '## 0.2.0\n## 0.2.0\n' };
  const res = await runChecks(cfg, mkIo(files));
  assert.deepEqual(codes(res.findings).sort(), ['ERROR:DUPLICATE_HEADING', 'INCOMPLETE:UNREADABLE']); assert.equal(res.exitCode, 2);
});

// mutation survivors (round 1): every fail-closed path gets a test
test('M semver length cap: an over-long pre-release is not a version', () => {
  assert.equal(M.parse(`1.0.0-${'a'.repeat(100)}`), null); assert.ok(M.parse('1.0.0-' + 'a'.repeat(20)));
});
test('M pin ref is validated before it is printed', () => {
  const [e] = checkConsumerPin({ pin: { ref: `zz${ESC}[2J\nFORGED`, version: '0.1.0' }, versionAtRef: '0.2.0', compareStatus: 'behind', mainVersion: '0.1.0' });
  assert.match(e.msg, /<invalid-ref>/); assert.doesNotMatch(e.msg, /FORGED|zz/);
  assert.match(checkConsumerPin({ pin: { ref: 'abcdef1234567890', version: '0.1.0' }, versionAtRef: '0.2.0', compareStatus: 'behind', mainVersion: '0.1.0' })[0].msg, /at abcdef12 /);
});
test('M describeFailure passes CheckError labels through (fixed internal labels only)', async () => {
  assert.equal(M.describeFailure(new M.CheckError('malformed PR row')), 'malformed PR row');
  const io = mkIo(okFiles, { openPrs: M.makeGhIo(() => JSON.stringify([{ number: 1, baseSha: 'nope', headSha: H40('b') }])).openPrs });
  const res = await runChecks(cfg1, io);
  assert.match(res.findings.find((x) => x.code === 'IO_FAILURE').msg, /malformed PR row/); assert.equal(res.exitCode, 2);
});
test('M openPrs answer shape: missing prs array or missing complete flag is PRS_UNREADABLE', async () => {
  for (const bad of [[], { prs: [] }, { complete: true }, null, { prs: 'x', complete: true }]) {
    const res = await runChecks(cfg1, mkIo(okFiles, { openPrs: async () => bad }));
    assert.ok(codes(res.findings).includes('INCOMPLETE:PRS_UNREADABLE'), JSON.stringify(bad)); assert.equal(res.exitCode, 2);
  }
});
test('M gh PR list that is not an array is rejected with a fixed label', async () => {
  await assert.rejects(M.makeGhIo(() => '{"a":1}').openPrs('o/r'), (e) => e instanceof M.CheckError && /unexpected PR list shape/.test(e.label));
});
test('M compare HTTP 404 is status unknown (an ERROR finding, not a crash); other failures throw', async () => {
  assert.equal(await M.makeGhIo(() => { throw Object.assign(new Error('x'), { stderr: 'Not Found (HTTP 404)' }); }).compare('o/r', 'abcdef12'), 'unknown');
  await assert.rejects(M.makeGhIo(() => { throw Object.assign(new Error('x'), { stderr: 'HTTP 500 (HTTP 500)' }); }).compare('o/r', 'abcdef12'));
});
test('M render counts INCOMPLETE in the summary', () => {
  assert.match(M.render({ findings: [{ level: 'INCOMPLETE', code: 'X', scope: 's', msg: 'm' }], exitCode: 2 }), /1 finding\(s\), 0 ERROR, 1 INCOMPLETE; exit 2$/);
});
test('M cli: usage and internal errors return code 2; clean fake run returns 0; findings return 1', async () => {
  assert.equal((await M.cli(['--bogus'])).code, 2);
  const internal = await M.cli([], mkIo(okFiles), { packages: null, consumers: [] });
  assert.equal(internal.code, 2); assert.match(internal.text, /INCOMPLETE internal error; exit 2/);
  assert.equal((await M.cli([], mkIo(okFiles), cfg1)).code, 0);
  assert.equal((await M.cli([], mkIo({ ...okFiles, 'r@main:CHANGELOG.md': '## 0.2.0\n## 0.2.0\n' }), cfg1)).code, 1);
});

// ---------- round 2 (reviews 214/215): fail-closed exit class ----------
test('R2 exit class: a compare status that is empty or unreadable is INCOMPLETE (exit 2), never an ERROR verdict (exit 1)', async () => {
  const cfg = { ...cfg1, consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const files = { ...okFiles, 'c@main:libs.lock.json': '{"platform":{"ref":"abcdef12","version":"0.2.0"}}', 'r@abcdef12:package.json': '{"version":"0.2.0"}' };
  for (const status of ['', '   ', 'weird', undefined, null]) {
    const res = await runChecks(cfg, mkIo(files, { compare: async () => status }));
    assert.deepEqual(codes(res.findings), ['INCOMPLETE:PIN_STATUS_UNREADABLE'], JSON.stringify(status));
    assert.equal(res.exitCode, 2, JSON.stringify(status));
  }
});
test('R2 exit class: through the real gh adapter an empty compare answer gives exit 2 (the repro of record 214)', async () => {
  const cfg = { ...cfg1, consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const files = { ...okFiles, 'c@main:libs.lock.json': '{"platform":{"ref":"abcdef12","version":"0.2.0"}}', 'r@abcdef12:package.json': '{"version":"0.2.0"}' };
  const res = await M.cli([], { ...mkIo(files), compare: M.makeGhIo(() => '\n').compare }, cfg);
  assert.equal(res.code, 2); assert.match(res.text, /INCOMPLETE +PIN_STATUS_UNREADABLE/);
});

// ---------- round 2: full-logic mutant kills (each test below was written for a surviving mutant of the harness run) ----------
const sign = (n) => Math.sign(n);
const err = (stderr) => Object.assign(new Error('x'), { stderr });

test('R2 semver: numeric width limits (9 digits ok, 10 rejected) in core and numeric pre-release identifiers', () => {
  assert.ok(M.parse('999999999.999999999.999999999')); assert.equal(M.parse('1000000000.0.0'), null); assert.equal(M.parse('0.1000000000.0'), null); assert.equal(M.parse('0.0.1000000000'), null);
  assert.ok(M.parse('1.0.0-999999999')); assert.equal(M.parse('1.0.0-1000000000'), null); assert.ok(M.parse('1.0.0-12')); assert.ok(M.parse('1.0.0-0'));
  assert.ok(M.parse('1.0.0-a0')); assert.ok(M.parse('1.0.0-1a')); assert.ok(M.parse('1.0.0-a-b.0.x9')); assert.equal(M.parse('1.0.0-00'), null); assert.equal(M.parse('1.0.0-0.01'), null);
});
test('R2 semver: total length cap is exactly 64 characters, non-strings are not versions', () => {
  const v64 = `1.0.0-${'a'.repeat(58)}`; assert.equal(v64.length, 64);
  assert.ok(M.parse(v64)); assert.equal(M.parse(`${v64}a`), null); assert.equal(M.parse(1), null); assert.equal(M.parse(undefined), null); assert.equal(M.parse(null), null);
  assert.deepEqual(M.parse('1.2.3-rc.1'), { core: [1, 2, 3], pre: ['rc', '1'] }); assert.deepEqual(M.parse('1.2.3'), { core: [1, 2, 3], pre: null });
});
test('R2 cmp: every core component decides (major, minor, patch), in both directions', () => {
  for (const [hi, lo] of [['2.0.0', '1.9.9'], ['1.2.0', '1.1.9'], ['1.0.2', '1.0.1'], ['2.30.0', '1.88.1'], ['0.110.0', '0.9.0'], ['10.0.0', '9.0.0']]) {
    assert.ok(M.cmp(hi, lo) > 0, `${hi} > ${lo}`); assert.ok(M.cmp(lo, hi) < 0, `${lo} < ${hi}`);
  }
  assert.equal(M.cmp('1.2.3', '1.2.3'), 0);
});
test('R2 cmp: throws a TypeError when either side is not a semver', () => {
  assert.throws(() => M.cmp('1.0.0', 'x'), (e) => e instanceof TypeError && e.message === 'cmp: not a semver');
  assert.throws(() => M.cmp('x', '1.0.0'), (e) => e instanceof TypeError && e.message === 'cmp: not a semver');
  assert.throws(() => M.cmp('x', 'y'), TypeError);
});
test('R2 cmp: SemVer pre-release precedence chain (numeric < alphanumeric, shorter < longer, ASCII order)', () => {
  const chain = ['1.0.0-1', '1.0.0-2', '1.0.0-10', '1.0.0-A', '1.0.0-a', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'];
  for (let i = 0; i < chain.length; i++) for (let j = 0; j < chain.length; j++) assert.equal(sign(M.cmp(chain[i], chain[j])), sign(i - j), `${chain[i]} vs ${chain[j]}`);
  assert.equal(sign(M.cmp('1.0.0-rc.1', '1.0.0-rc')), 1); assert.equal(sign(M.cmp('1.0.0-rc', '1.0.0-rc.1')), -1);
  assert.equal(sign(M.cmp('1.0.0-rc2', '1.0.0-rc1')), 1); assert.equal(sign(M.cmp('1.0.0-1b', '1.0.0-1a')), 1); assert.equal(sign(M.cmp('1.0.0-1a', '1.0.0-1b')), -1);
  assert.equal(sign(M.cmp('1.0.0-a.1', '1.0.0-a.x')), -1); assert.equal(sign(M.cmp('1.0.0-a.x', '1.0.0-a.1')), 1); assert.equal(M.cmp('1.0.0-a.x.y', '1.0.0-a.x.y'), 0);
  assert.equal(sign(M.cmp('1.0.0-0.3', '1.0.0-0.12')), -1);
});
test('R2 show(): undefined and null are <unreadable>; valid semver is normalised; the hash tag is deterministic and 8 hex chars', () => {
  assert.equal(M.show(undefined), '<unreadable>'); assert.equal(M.show(null), '<unreadable>'); assert.equal(M.show('1.2.3-rc.1'), '1.2.3-rc.1');
  assert.equal(M.show('nope'), M.show('nope')); assert.notEqual(M.show('nope'), M.show('nope2')); assert.match(M.show(12345), /^<invalid:[0-9a-f]{8}>$/);
});
test('R2 isNextVersion: every branch of "next" and its neighbours', () => {
  const T = [['0.110.0', '0.110.1'], ['0.110.0', '0.111.0'], ['0.110.0', '1.0.0'], ['1.2.3', '2.0.0'], ['1.2.3', '1.2.4'], ['1.2.3', '1.3.0'], ['0.9.0-rc.1', '0.9.0-rc.2'], ['0.9.0-rc.2', '0.9.0']];
  const F = [['0.110.0', '1.5.0'], ['0.110.0', '1.0.1'], ['1.2.3', '2.1.0'], ['1.2.3', '1.4.0'], ['1.2.3', '1.3.1'], ['1.2.3', '1.2.5'], ['1.2.3', '3.0.0'], ['1.2.3', '0.0.0'], ['1.2.3', '1.2.3'], ['1.2.3', '2.0.1'], ['1.2.3', '1.2.2'], ['2.2.3', '1.0.0'], ['abc', '1.0.0'], ['1.0.0', 'abc'], ['1.0.0', '1.0.0-rc.1'], ['1.2.3', '1.1.0']];
  for (const [a, b] of T) assert.equal(M.isNextVersion(a, b), true, `${a} -> ${b}`);
  for (const [a, b] of F) assert.equal(M.isNextVersion(a, b), false, `${a} -> ${b}`);
});
test('R2 changelogHeadings: line numbers are 1-based, only lines that start with "## " count, trailing punctuation is stripped only at the end of the token', () => {
  assert.deepEqual(M.changelogHeadings('# T\n\n## 0.3.0: x\n## 0.2.0, y\n## 0.1.0; z\n'), [{ version: '0.3.0', line: 3 }, { version: '0.2.0', line: 4 }, { version: '0.1.0', line: 5 }]);
  assert.deepEqual(M.changelogHeadings('0.3.0\n   1.2.3\nxx 1.2.3\n## 0.3.:0\n## 0.3.0,1.2\n'), []);
  assert.deepEqual(M.changelogHeadings('## 0.1.0\r\n## 0.0.9\r\n'), [{ version: '0.1.0', line: 1 }, { version: '0.0.9', line: 2 }]);
  assert.deepEqual(M.changelogHeadings(undefined), []); assert.deepEqual(M.changelogHeadings(null), []);
});
test('R2 checkChangelog exact findings: messages, levels and line numbers', () => {
  assert.deepEqual(checkChangelog(undefined), [{ level: 'INCOMPLETE', code: 'CHANGELOG_NO_HEADINGS', msg: 'CHANGELOG has no readable release headings (x.y.z): cannot check it' }]);
  assert.deepEqual(checkChangelog('## 0.3.0\n## 0.3.0\n'), [{ level: 'ERROR', code: 'DUPLICATE_HEADING', msg: 'CHANGELOG heading 0.3.0 appears twice (line 2)' }]);
  assert.deepEqual(checkChangelog('## 0.2.0\n## 0.3.0\n'), [{ level: 'ERROR', code: 'ORDER', msg: 'CHANGELOG 0.2.0 (line 1) sits above the higher 0.3.0' }]);
  assert.deepEqual(checkChangelog('## 0.5.0\n## 0.3.0\n'), [{ level: 'WARN', code: 'GAP', msg: 'CHANGELOG 0.3.0 -> 0.5.0 is not previous+1' }]);
  assert.deepEqual(checkChangelog('## 0.3.0\n## v0.2.0\n## 0.1.0\n').filter((x) => x.code === 'MALFORMED_HEADING'), [{ level: 'WARN', code: 'MALFORMED_HEADING', msg: 'CHANGELOG line 2 looks like a release heading but is not x.y.z[-pre]' }]);
  assert.deepEqual(checkChangelog('## Unreleased (a)\n## Unreleased (b)\n## 0.1.0\n'), [{ level: 'WARN', code: 'UNRELEASED_STACK', msg: '2 stacked "Unreleased" sections: the collision class (use release fragments)' }]);
});
test('R2 checkChangelog: ordering at every position and window edge', () => {
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## 0.2.0\n## 0.1.0\n## 0.0.9\n', { window: 3 })), []);
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## 0.2.0\n## 0.9.0\n', { window: 2 })), []); // third heading is outside the window
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## 0.2.0\n## 0.9.0\n', { window: 3 })), ['ERROR:ORDER']);
  assert.deepEqual(codes(checkChangelog('## 0.3.0\n## 0.4.0\n## 0.2.0\n', { window: 1 })), []);
});
test('R2 checkChangelog: a single Unreleased section is not a warning; a mid-line "## Unreleased" is not counted', () => {
  assert.deepEqual(checkChangelog('## Unreleased\n## 0.1.0\n'), []);
  assert.deepEqual(checkChangelog('## Unreleased\ntext ## Unreleased\n## 0.1.0\n'), []);
  assert.deepEqual(codes(checkChangelog('## Unreleased\n## Unreleased x\n## Unreleased\n## 0.1.0\n')), ['WARN:UNRELEASED_STACK']);
  assert.match(checkChangelog('## Unreleased\n## Unreleased\n## Unreleased\n## 0.1.0\n')[0].msg, /^3 stacked/);
});
test('R2 malformed-heading detection: only line-start "## v?digit" and "## [digit" headings that are not x.y.z', () => {
  assert.deepEqual(codes(checkChangelog('## 0.2.0\ntext ## v1.0\n## 0.1.0\n')), []);
  assert.deepEqual(codes(checkChangelog('## 0.2.0\n## 1.0\n## 0.1.0\n')).filter((c) => c.includes('MALFORMED')), ['WARN:MALFORMED_HEADING']);
  assert.deepEqual(codes(checkChangelog('## 0.2.0\n## vx\n## 0.1.0\n')).filter((c) => c.includes('MALFORMED')), []);
  // record 214 point 3: a bracketed heading in a mixed file is visible instead of silently ignored
  const mixed = checkChangelog('## 0.2.0\n## [0.2.0] - dup\n## 0.1.0\n');
  assert.deepEqual(mixed.filter((x) => x.code === 'MALFORMED_HEADING').map((x) => x.msg), ['CHANGELOG line 2 looks like a release heading but is not x.y.z[-pre]']);
});
test('R2 checkOpenPrBumps exact findings and boundaries', () => {
  const fs = checkOpenPrBumps({ mainVersion: '0.110.0', prs: [
    { number: 1, baseVersion: '0.110.0', headVersion: 'banana' }, { number: 2, baseVersion: '0.109.0', headVersion: '0.110.0' }, { number: 3, baseVersion: '0.110.0', headVersion: '0.109.5' },
    { number: 4, baseVersion: '0.110.0', headVersion: '0.113.0' }, { number: 5, baseVersion: '0.110.0', headVersion: '0.111.0' },
  ] });
  assert.deepEqual(fs, [
    { level: 'ERROR', code: 'BAD_VERSION', msg: `PR 1 declares ${M.show('banana')}, not x.y.z` },
    { level: 'ERROR', code: 'STALE_BUMP', msg: 'PR 2 bumps to 0.110.0 but main is already 0.110.0' },
    { level: 'ERROR', code: 'STALE_BUMP', msg: 'PR 3 bumps to 0.109.5 but main is already 0.110.0' },
    { level: 'WARN', code: 'NOT_NEXT', msg: 'PR 4 declares 0.113.0, not the next version after main 0.110.0' },
  ]);
  const same = checkOpenPrBumps({ mainVersion: '0.1.0', prs: [{ number: 7, baseVersion: '0.1.0', headVersion: '0.2.0' }, { number: 9, baseVersion: '0.1.0', headVersion: '0.2.0' }, { number: 8, baseVersion: '0.1.0', headVersion: '0.2.0' }, { number: 3, baseVersion: '0.1.0', headVersion: '0.3.0' }] });
  assert.deepEqual(same.filter((x) => x.code === 'SAME_VERSION'), [{ level: 'ERROR', code: 'SAME_VERSION', msg: 'PR 7 and PR 9 and PR 8 both bump to 0.2.0' }]);
  assert.deepEqual(checkOpenPrBumps({ mainVersion: '0.1.0', prs: [] }), []);
});
test('R2 checkConsumerPin exact findings for every compare status', () => {
  const base = { pin: { ref: 'abcdef1234', version: '0.1.0' }, versionAtRef: '0.1.0', mainVersion: '0.1.0' };
  const one = (compareStatus, over = {}) => checkConsumerPin({ ...base, compareStatus, ...over });
  for (const s of ['behind', 'identical']) assert.deepEqual(one(s), []);
  for (const s of ['ahead', 'diverged', 'unknown']) assert.deepEqual(one(s), [{ level: 'ERROR', code: 'PIN_NOT_ON_MAIN', msg: `pinned commit abcdef12 is not an ancestor of main (${s})` }]);
  assert.deepEqual(one('', {}), [{ level: 'INCOMPLETE', code: 'PIN_STATUS_UNREADABLE', msg: 'compare status for pinned commit abcdef12 could not be read: cannot check ancestry' }]);
  assert.deepEqual(one('behind', { versionAtRef: '0.0.9' }), [{ level: 'ERROR', code: 'PIN_VERSION_MISMATCH', msg: 'pin says 0.1.0 but package.json at abcdef12 is 0.0.9' }, ]);
  assert.deepEqual(one('behind', { mainVersion: '0.2.0' }), [{ level: 'INFO', code: 'PIN_LAG', msg: 'pin 0.1.0, main 0.2.0' }]);
  assert.deepEqual(one('behind', { versionAtRef: null }), [{ level: 'ERROR', code: 'PIN_VERSION_MISMATCH', msg: 'pin says 0.1.0 but package.json at abcdef12 is <unreadable>' }]);
  assert.deepEqual(one('behind', { mainVersion: 'garbage' }), []); // unparseable main: no lag claim, no throw
  assert.deepEqual(one('behind', { pin: { ref: 'abcdef1234', version: 'garbage' }, versionAtRef: 'garbage' }), []);
  assert.deepEqual(one('behind', { mainVersion: '0.1.0-rc.1' }), [{ level: 'INFO', code: 'PIN_LAG', msg: 'pin 0.1.0, main 0.1.0-rc.1' }]);
});
test('R2 commit refs: 7..40 hex characters, either case, anchored at both ends', async () => {
  const cfg = { ...cfg1, consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'r' }] };
  const run = async (ref) => runChecks(cfg, mkIo({ ...okFiles, 'c@main:libs.lock.json': JSON.stringify({ platform: { ref, version: '0.2.0' } }), [`r@${ref}:package.json`]: '{"version":"0.2.0"}' }));
  for (const ref of ['abcdef1', 'ABCDEF1', 'a'.repeat(40), 'A1b2c3d4e5']) assert.deepEqual(codes((await run(ref)).findings), [], ref);
  for (const ref of ['abcdef', 'a'.repeat(41), 'zabcdef1', 'abcdef1z', ' abcdef1', 'abcdef1 ', '', 'abcdef1\n']) assert.deepEqual(codes((await run(ref)).findings), ['INCOMPLETE:PIN_UNREADABLE'], JSON.stringify(ref));
  assert.deepEqual(M.checkConsumerPin({ pin: { ref: 'abcdef', version: '0.1.0' }, versionAtRef: '0.1.0', compareStatus: 'ahead', mainVersion: '0.1.0' }).map((x) => x.msg), ['pinned commit <invalid-ref> is not an ancestor of main (ahead)']);
  assert.match(M.checkConsumerPin({ pin: { ref: 'a'.repeat(40), version: '0.1.0' }, versionAtRef: '0.0.1', compareStatus: 'behind', mainVersion: '0.1.0' })[0].msg, /at aaaaaaaa is/);
  assert.match(M.checkConsumerPin({ pin: { ref: 'a'.repeat(41), version: '0.1.0' }, versionAtRef: '0.0.1', compareStatus: 'behind', mainVersion: '0.1.0' })[0].msg, /<invalid-ref>/);
  assert.match(M.checkConsumerPin({ pin: { ref: 'abcdef1\n', version: '0.1.0' }, versionAtRef: '0.0.1', compareStatus: 'behind', mainVersion: '0.1.0' })[0].msg, /<invalid-ref>/);
});
test('R2 DEFAULT_CONFIG is pinned (a changed repo, file or consumer is a deliberate test edit)', () => {
  assert.deepEqual(M.DEFAULT_CONFIG, {
    packages: [
      { repo: 'mshall/kiorly-contracts', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
      { repo: 'mshall/kiorly-backend-components', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
      { repo: 'mshall/kiorly-ui-components', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
    ],
    consumers: [
      { repo: 'mshall/kiorly-marketplace', file: 'libs.lock.json', source: 'mshall/kiorly-backend-components' },
      { repo: 'mshall/kiorly-provider-services', file: 'libs.lock.json', source: 'mshall/kiorly-backend-components' },
    ],
  });
  for (const c of M.DEFAULT_CONFIG.consumers) assert.ok(M.DEFAULT_CONFIG.packages.some((p) => p.repo === c.source));
});
test('R2 versionOf (via runChecks): garbage JSON or a non-string version at a PR head or base is PR_UNREADABLE, never a bump finding', async () => {
  for (const bad of ['{not json', '{"version":1}', '{}', '[]', 'null', '']) {
    for (const side of ['base', 'head']) {
      const files = { ...okFiles, 'r@b1:package.json': side === 'base' ? bad : '{"version":"0.2.0"}', 'r@h1:package.json': side === 'head' ? bad : '{"version":"0.3.0"}' };
      const res = await runChecks(cfg1, mkIo(files, { openPrs: async () => ({ prs: [{ number: 7, baseSha: 'b1', headSha: 'h1' }], complete: true }) }));
      assert.deepEqual(res.findings, [{ level: 'INCOMPLETE', code: 'PR_UNREADABLE', msg: 'PR 7: package.json unreadable at base or head', scope: 'r' }], `${side} ${JSON.stringify(bad)}`); assert.equal(res.exitCode, 2);
    }
  }
});
test('R2 an unreadable PR is skipped (not analysed as a bump) while its readable siblings are still checked', async () => {
  const files = { ...okFiles, 'r@b1:package.json': '{"version":"0.2.0"}', 'r@h1:package.json': '{"version":"0.3.0"}', 'r@h2:package.json': 'garbage', 'r@h3:package.json': '{"version":"0.3.0"}' };
  const res = await runChecks(cfg1, mkIo(files, { openPrs: async () => ({ prs: [{ number: 1, baseSha: 'b1', headSha: 'h1' }, { number: 2, baseSha: 'b1', headSha: 'h2' }, { number: 3, baseSha: 'b1', headSha: 'h3' }], complete: true }) }));
  assert.deepEqual(codes(res.findings).sort(), ['ERROR:SAME_VERSION', 'INCOMPLETE:PR_UNREADABLE']);
  const only = await runChecks(cfg1, mkIo({ ...files, 'r@h3:package.json': '{"version":"0.4.0"}', 'r@h1:package.json': 'garbage' }, { openPrs: async () => ({ prs: [{ number: 1, baseSha: 'b1', headSha: 'h1' }, { number: 3, baseSha: 'b1', headSha: 'h3' }], complete: true }) }));
  assert.deepEqual(codes(only.findings).sort(), ['INCOMPLETE:PR_UNREADABLE', 'WARN:NOT_NEXT']);
  const noBase = await runChecks(cfg1, mkIo({ ...files, 'r@b1:package.json': 'garbage' }, { openPrs: async () => ({ prs: [{ number: 1, baseSha: 'b1', headSha: 'h1' }], complete: true }) }));
  assert.deepEqual(codes(noBase.findings), ['INCOMPLETE:PR_UNREADABLE']);
});
test('R2 runChecks PRS_UNREADABLE is the only finding for a bad PR-list shape (no follow-on crash)', async () => {
  for (const bad of [undefined, null, [], {}, { prs: [] }, { complete: true }, { prs: 'x', complete: true }, { prs: [], complete: 'yes' }, { prs: {}, complete: true }]) {
    const res = await runChecks(cfg1, mkIo(okFiles, { openPrs: async () => bad }));
    assert.deepEqual(res.findings, [{ level: 'INCOMPLETE', code: 'PRS_UNREADABLE', msg: 'open PR list has an unexpected shape', scope: 'r' }], JSON.stringify(bad));
  }
  const trunc = await runChecks(cfg1, mkIo(okFiles, { openPrs: async () => ({ prs: [], complete: false }) }));
  assert.deepEqual(trunc.findings, [{ level: 'INCOMPLETE', code: 'PRS_TRUNCATED', msg: 'open PR list hit the 20-page cap: later PRs were not checked', scope: 'r' }]);
});
test('R2 runChecks default window is 10 (gap between headings 9 and 10 is reported, between 10 and 11 is not)', async () => {
  const mk = (skipAt) => Array.from({ length: 12 }, (_, i) => `## ${i < skipAt ? `0.${100 - i}.0` : `0.${100 - i - 1}.0`}`).join('\n');
  const run = (log, opts) => runChecks(cfg1, mkIo({ 'r@main:package.json': '{"version":"0.100.0"}', 'r@main:CHANGELOG.md': log }), opts);
  assert.deepEqual(codes((await run(mk(9))).findings), ['WARN:GAP']); assert.deepEqual((await run(mk(10))).findings, []);
  assert.deepEqual(codes((await run(mk(10), { window: 11 })).findings), ['WARN:GAP']); assert.deepEqual((await run(mk(10), undefined)).findings, []);
  assert.deepEqual(codes((await run(mk(5), { window: 3 })).findings), []);
});
test('R2 runChecks wiring of one package: calls, scope, per-PR reads and the main version used for bump checks', async () => {
  const calls = [];
  const files = { ...okFiles, 'r@b1:package.json': '{"version":"0.2.0"}', 'r@h1:package.json': '{"version":"0.2.0"}' };
  const io = { file: async (r, p, ref) => { calls.push(`file ${r} ${p} ${ref}`); return files[`${r}@${ref}:${p}`] ?? null; }, openPrs: async (r) => { calls.push(`prs ${r}`); return { prs: [{ number: 1, baseSha: 'b1', headSha: 'h1' }], complete: true }; }, compare: async () => 'behind' };
  const res = await runChecks({ packages: [{ repo: 'r', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [] }, io);
  assert.deepEqual(calls, ['file r package.json main', 'file r CHANGELOG.md main', 'prs r', 'file r package.json b1', 'file r package.json h1']);
  assert.deepEqual(res, { findings: [], exitCode: 0 });
  const stale = await runChecks(cfg1, mkIo({ ...okFiles, 'r@b1:package.json': '{"version":"0.1.0"}', 'r@h1:package.json': '{"version":"0.2.0"}' }, { openPrs: async () => ({ prs: [{ number: 4, baseSha: 'b1', headSha: 'h1' }], complete: true }) }));
  assert.deepEqual(stale.findings, [{ level: 'ERROR', code: 'STALE_BUMP', msg: 'PR 4 bumps to 0.2.0 but main is already 0.2.0', scope: 'r' }]);
});
test('R2 runChecks consumer-pin wiring (record 214/215: previously untested): reads package.json at the pinned ref of the SOURCE repo, asks compare of the source, uses its main version', async () => {
  const calls = [];
  const cfg = { packages: [{ repo: 'src', versionFile: 'pkg.json', changelog: 'CHANGELOG.md' }, { repo: 'other', versionFile: 'package.json', changelog: 'CHANGELOG.md' }], consumers: [{ repo: 'c', file: 'libs.lock.json', source: 'src' }] };
  const files = {
    'src@main:pkg.json': '{"version":"0.5.0"}', 'src@main:CHANGELOG.md': '## 0.5.0\n', 'other@main:package.json': '{"version":"9.9.9"}', 'other@main:CHANGELOG.md': '## 9.9.9\n',
    'c@main:libs.lock.json': '{"platform":{"ref":"abcdef12","version":"0.4.0"}}', 'src@abcdef12:pkg.json': '{"version":"0.3.0"}',
  };
  const io = { file: async (r, p, ref) => { calls.push(`file ${r} ${p} ${ref}`); return files[`${r}@${ref}:${p}`] ?? null; }, openPrs: async () => ({ prs: [], complete: true }), compare: async (r, ref) => { calls.push(`compare ${r} ${ref}`); return 'diverged'; } };
  const res = await runChecks(cfg, io);
  assert.deepEqual(res.findings, [
    { level: 'ERROR', code: 'PIN_VERSION_MISMATCH', msg: 'pin says 0.4.0 but package.json at abcdef12 is 0.3.0', scope: 'c' },
    { level: 'ERROR', code: 'PIN_NOT_ON_MAIN', msg: 'pinned commit abcdef12 is not an ancestor of main (diverged)', scope: 'c' },
    { level: 'INFO', code: 'PIN_LAG', msg: 'pin 0.4.0, main 0.5.0', scope: 'c' },
  ]);
  assert.equal(res.exitCode, 1);
  assert.deepEqual(calls.slice(-3), ['file c libs.lock.json main', 'file src pkg.json abcdef12', 'compare src abcdef12']);
});
test('R2 runChecks: an unreadable lock file or a consumer lock that throws is reported per consumer with its scope', async () => {
  const cfg = { ...cfg1, consumers: [{ repo: 'c1', file: 'l.json', source: 'r' }, { repo: 'c2', file: 'l.json', source: 'r' }] };
  const res = await runChecks(cfg, mkIo({ ...okFiles }, { file: async (r, p, ref) => { if (r === 'c2') throw err('x (HTTP 502)'); return ({ ...okFiles })[`${r}@${ref}:${p}`] ?? null; } }));
  assert.deepEqual(res.findings, [
    { level: 'INCOMPLETE', code: 'PIN_UNREADABLE', msg: 'no valid platform.ref (hex commit) in l.json', scope: 'c1' },
    { level: 'INCOMPLETE', code: 'IO_FAILURE', msg: 'could not read: GitHub API HTTP 502', scope: 'c2' },
  ]);
  for (const lock of ['{"platform":0}', '{"platform":""}', '{"platform":false}', '{"platform":null}', '[]', '"x"', '{"platform":{"ref":12345678}}']) {
    const r = await runChecks({ ...cfg, consumers: [cfg.consumers[0]] }, mkIo({ ...okFiles, 'c1@main:l.json': lock }));
    assert.deepEqual(codes(r.findings), ['INCOMPLETE:PIN_UNREADABLE'], lock);
  }
});
test('R2 describeFailure: exact fixed labels', () => {
  assert.equal(M.describeFailure(Object.assign(new Error('x'), { code: 'ENOENT' })), 'gh executable not found');
  assert.equal(M.describeFailure(err('Bad credentials (HTTP 401)')), 'GitHub API HTTP 401');
  assert.equal(M.describeFailure(err('x (HTTP 503) y')), 'GitHub API HTTP 503');
  assert.equal(M.describeFailure(err('x (HTTP 4x)')), 'gh call failed'); assert.equal(M.describeFailure(err(undefined)), 'gh call failed'); assert.equal(M.describeFailure(undefined), 'gh call failed'); assert.equal(M.describeFailure(null), 'gh call failed');
  assert.equal(M.describeFailure(new M.CheckError('lbl')), 'lbl'); assert.ok(new M.CheckError('lbl') instanceof Error);
});
test('R2 gh adapter: exact argument vectors (GET only, raw Accept header, base=main, 100 per page, jq projection)', async () => {
  const calls = [];
  const io = M.makeGhIo((args) => { calls.push(args); return args[0].includes('/pulls?') ? '[]' : args[0].includes('/compare/') ? 'behind\n' : 'body'; });
  assert.equal(await io.file('o/r', 'CHANGELOG.md', 'main'), 'body'); assert.equal(await io.file('o/r', 'package.json', 'abcdef1'), 'body');
  assert.deepEqual(await io.openPrs('o/r'), { prs: [], complete: true });
  assert.equal(await io.compare('o/r', 'abcdef12'), 'behind');
  assert.deepEqual(calls, [
    ['-H', 'Accept: application/vnd.github.raw', 'repos/o/r/contents/CHANGELOG.md?ref=main'],
    ['-H', 'Accept: application/vnd.github.raw', 'repos/o/r/contents/package.json?ref=abcdef1'],
    ['repos/o/r/pulls?state=open&base=main&per_page=100&page=1', '--jq', '[.[]|{number,baseSha:.base.sha,headSha:.head.sha}]'],
    ['repos/o/r/compare/main...abcdef12', '--jq', '.status'],
  ]);
});
test('R2 gh adapter: page size 100 decides completeness (99 rows is complete, 100 asks for the next page), cap is exactly 20 pages', async () => {
  const rows = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ number: i + 1, baseSha: H40('0'), headSha: H40('f') })));
  let calls = 0; const r99 = await M.makeGhIo(() => { calls++; return rows(99); }).openPrs('o/r');
  assert.equal(calls, 1); assert.equal(r99.complete, true); assert.equal(r99.prs.length, 99);
  const urls = []; const capped = await M.makeGhIo((a) => { urls.push(a[0]); return rows(100); }).openPrs('o/r');
  assert.equal(M.MAX_PR_PAGES, 20); assert.equal(urls.length, 20); assert.ok(urls[19].endsWith('&page=20')); assert.equal(capped.complete, false);
  assert.equal(urls[0].includes('&page=1'), true); assert.equal(urls[1].endsWith('&page=2'), true);
});
test('R2 gh adapter: SHA validation (40 lowercase hex incl. zeros; anchored; labels are fixed)', async () => {
  const one = (baseSha, headSha, number = 1) => M.makeGhIo(() => JSON.stringify([{ number, baseSha, headSha }])).openPrs('o/r');
  assert.equal((await one(H40('0'), H40('f'))).prs.length, 1); assert.equal((await one('0123456789abcdef0123456789abcdef01234567', H40('9'))).complete, true);
  const bad = (e) => e instanceof M.CheckError && e.label === 'malformed PR row';
  for (const [b, h] of [[H40('a').slice(1), H40('b')], [H40('a') + 'a', H40('b')], ['z' + H40('a').slice(1), H40('b')], [H40('a') + 'z', H40('b')], [H40('A'), H40('b')], [H40('a'), H40('B')], [H40('a'), 'g'.repeat(40)], [H40('a'), H40('b') + '\n'], [null, H40('b')], [H40('a'), undefined]]) await assert.rejects(one(b, h), bad, `${b} ${h}`);
  for (const n of [1.5, '1', null, 2 ** 53, NaN, -0.5]) await assert.rejects(one(H40('a'), H40('b'), n), bad);
  await assert.rejects(M.makeGhIo(() => '[null]').openPrs('o/r'), bad);
});
test('R2 gh adapter: error classes (404 only is soft; 401, 403, 429, 500, 502, 503 and unreadable errors throw) for file and compare, openPrs never swallows', async () => {
  const thrower = (stderr) => () => { throw err(stderr); };
  for (const code of [401, 403, 429, 500, 502, 503, 410, 422]) {
    const io = M.makeGhIo(thrower(`boom (HTTP ${code})`));
    await assert.rejects(io.file('o/r', 'f', 'main'), (e) => e.stderr.includes(String(code))); await assert.rejects(io.compare('o/r', 'abcdef12'), (e) => e.stderr.includes(String(code))); await assert.rejects(io.openPrs('o/r'));
  }
  assert.equal(await M.makeGhIo(thrower('Not Found (HTTP 404)')).file('o/r', 'f', 'main'), null); assert.equal(await M.makeGhIo(thrower('Not Found (HTTP 404)')).compare('o/r', 'abcdef12'), 'unknown');
  await assert.rejects(M.makeGhIo(thrower('Not Found (HTTP 404)')).openPrs('o/r'));
  for (const e of [new Error('no stderr'), Object.assign(new Error('x'), { stderr: undefined }), Object.assign(new Error('x'), { stderr: Buffer.from('(HTTP 404)') })]) {
    const io = M.makeGhIo(() => { throw e; }); if (e.stderr instanceof Buffer) { assert.equal(await io.file('o/r', 'f', 'main'), null); continue; }
    await assert.rejects(io.file('o/r', 'f', 'main')); await assert.rejects(io.compare('o/r', 'abcdef12'));
  }
});
test('R2 gh adapter: refs are validated before any call (7..40 hex or main), with the fixed label', async () => {
  let called = false; const io = M.makeGhIo(() => { called = true; return 'x'; });
  for (const ref of ['', 'abc', 'abcdef', '../x', 'main2', 'MAIN', 'a'.repeat(41), 'abcdef1\n', 'abcdef1?x=1', undefined, null]) await assert.rejects(io.file('o/r', 'f', ref), (e) => e instanceof M.CheckError && e.label === 'refused a non-commit ref', String(ref));
  assert.equal(called, false);
  for (const ref of ['main', 'abcdef1', 'ABCDEF1', 'a'.repeat(40)]) assert.equal(await io.file('o/r', 'f', ref), 'x');
});
test('R2 gh adapter: list shape and compare output trimming', async () => {
  for (const out of ['{"a":1}', '"x"', 'null', '1']) await assert.rejects(M.makeGhIo(() => out).openPrs('o/r'), (e) => e instanceof M.CheckError && e.label === 'unexpected PR list shape', out);
  await assert.rejects(M.makeGhIo(() => 'not json').openPrs('o/r'));
  for (const out of ['behind\n', 'behind', ' behind \r\n', '\nbehind']) assert.equal(await M.makeGhIo(() => out).compare('o/r', 'abcdef12'), 'behind');
  assert.equal(await M.makeGhIo(() => '\n').compare('o/r', 'abcdef12'), '');
});
test('R2 realRun (real child process via a fake gh on PATH): argv, utf8 string result, stderr captured, stdin closed, large output allowed, ENOENT code', async () => {
  const { mkdtempSync, writeFileSync, chmodSync, rmSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const d = mkdtempSync(join(tmpdir(), 'fakegh-')); const oldPath = process.env.PATH;
  try {
    writeFileSync(join(d, 'gh'), '#!/bin/sh\nif [ "$1" != "api" ]; then echo "first arg $1" >&2; exit 9; fi\nshift\ncase "$1" in\n  big) head -c 2097152 /dev/zero | tr "\\0" "x";;\n  fail) echo "Not Found (HTTP 404)" >&2; exit 1;;\n  stdin) cat; echo done;;\n  *) printf "%s|" "$@";;\nesac\n');
    chmodSync(join(d, 'gh'), 0o755); process.env.PATH = `${d}:${oldPath}`;
    assert.equal(M.realRun(['-H', 'A: b', 'repos/o/r']), '-H|A: b|repos/o/r|'); assert.equal(typeof M.realRun(['x']), 'string');
    assert.equal(M.realRun(['big']).length, 2097152);
    assert.throws(() => M.realRun(['fail']), (e) => typeof e.stderr === 'string' && e.stderr.includes('(HTTP 404)') && e.status === 1);
    assert.equal(M.realRun(['stdin']), 'done\n');
    assert.equal(M.MAX_BUFFER, 33554432);
    assert.equal(await M.makeGhIo(M.realRun).file('o/r', 'f', 'main'), '-H|Accept: application/vnd.github.raw|repos/o/r/contents/f?ref=main|');
    assert.equal(await M.ghIo.compare('o/r', 'abcdef12'), 'repos/o/r/compare/main...abcdef12|--jq|.status|');
    process.env.PATH = '/nonexistent'; assert.throws(() => M.realRun(['x']), (e) => e.code === 'ENOENT');
  } finally { process.env.PATH = oldPath; rmSync(d, { recursive: true, force: true }); }
});
test('R2 parseArgs: accepted and rejected --window values, exact error text', () => {
  for (const [v, n] of [['1', 1], ['2', 2], ['9', 9], ['10', 10], ['999', 999], ['9999', 9999]]) assert.deepEqual(M.parseArgs(['--window', v]), { window: n });
  for (const v of ['0', '00', '01', '10000', '99999', '-1', '1.5', ' 1', '1 ', 'abc', '', '١']) assert.deepEqual(M.parseArgs(['--window', v]), { error: '--window needs a positive integer' }, JSON.stringify(v));
  assert.deepEqual(M.parseArgs(['--window']), { error: '--window needs a positive integer' });
  assert.deepEqual(M.parseArgs(['--x']), { error: 'unknown argument' }); assert.deepEqual(M.parseArgs(['--window', '3', '--window', '4']), { window: 4 }); assert.deepEqual(M.parseArgs(['--window=5']), { error: 'unknown argument' });
  assert.deepEqual(M.parseArgs(['positional']), { error: 'unknown argument' });
});
test('R2 render: exact line layout, control-character stripping at its boundaries, 300-char cap, summary counts', () => {
  const r = (msg) => M.render({ findings: [{ level: 'WARN', code: 'X', scope: 's', msg }], exitCode: 0 }).split('\n')[0];
  assert.equal(r('plain'), 'WARN       X [s] plain');
  assert.equal(r('a\u0000b'), 'WARN       X [s] a b'); assert.equal(r('a\u001fb'), 'WARN       X [s] a b'); assert.equal(r('a\u007fb'), 'WARN       X [s] a b'); assert.equal(r('a\u0080b'), 'WARN       X [s] a b'); assert.equal(r('a\u009fb'), 'WARN       X [s] a b');
  assert.equal(r('a b'), 'WARN       X [s] a b'); assert.equal(r('a\u00a0b'), 'WARN       X [s] a\u00a0b'); assert.equal(r('a\u0020b'), 'WARN       X [s] a b'); assert.equal(r('a\u0001\u0002\u0003b'), 'WARN       X [s] a b');
  assert.equal(r('\u0000start'), 'WARN       X [s]  start');
  const long = r('z'.repeat(1000)); assert.equal(long.length, 300); assert.equal(long, `WARN       X [s] ${'z'.repeat(300 - 'WARN       X [s] '.length)}`);
  const exactly = `WARN       X [s] ${'y'.repeat(300 - 'WARN       X [s] '.length)}`; assert.equal(r('y'.repeat(300 - 'WARN       X [s] '.length)), exactly);
  const sum = M.render({ findings: [{ level: 'ERROR', code: 'A', scope: 's', msg: 'm' }, { level: 'ERROR', code: 'B', scope: 's', msg: 'm' }, { level: 'INCOMPLETE', code: 'C', scope: 's', msg: 'm' }, { level: 'INFO', code: 'D', scope: 's', msg: 'm' }], exitCode: 2 }).split('\n');
  assert.equal(sum.length, 5); assert.equal(sum[0], 'ERROR      A [s] m'); assert.equal(sum[2], 'INCOMPLETE C [s] m'); assert.equal(sum[3], 'INFO       D [s] m'); assert.equal(sum[4], '4 finding(s), 2 ERROR, 1 INCOMPLETE; exit 2');
  assert.equal(M.render({ findings: [], exitCode: 0 }), '0 finding(s), 0 ERROR, 0 INCOMPLETE; exit 0');
});
test('R2 cli: exact texts and codes for usage error, internal error, clean, findings, incomplete; window option reaches the checker', async () => {
  assert.deepEqual(await M.cli(['--bogus']), { code: 2, text: 'usage: check-shared-package-versions.mjs [--window N]: unknown argument; exit 2' });
  assert.deepEqual(await M.cli(['--window', '0']), { code: 2, text: 'usage: check-shared-package-versions.mjs [--window N]: --window needs a positive integer; exit 2' });
  assert.deepEqual(await M.cli([], mkIo(okFiles), { packages: null, consumers: [] }), { code: 2, text: 'INCOMPLETE internal error; exit 2' });
  assert.deepEqual(await M.cli([], mkIo(okFiles), cfg1), { code: 0, text: '0 finding(s), 0 ERROR, 0 INCOMPLETE; exit 0' });
  const gap = { ...okFiles, 'r@main:CHANGELOG.md': '## 0.5.0\n## 0.3.0\n## 0.2.0\n' };
  assert.equal((await M.cli(['--window', '1'], mkIo(gap), cfg1)).code, 0); assert.equal((await M.cli(['--window', '2'], mkIo(gap), cfg1)).text, 'WARN       GAP [r] CHANGELOG 0.3.0 -> 0.5.0 is not previous+1\n1 finding(s), 0 ERROR, 0 INCOMPLETE; exit 0');
  assert.deepEqual(await M.cli([], mkIo({}), cfg1), { code: 2, text: 'INCOMPLETE UNREADABLE [r] cannot read a valid version from package.json on main\n1 finding(s), 0 ERROR, 1 INCOMPLETE; exit 2' });
});
test('R2 exitCodeFor: precedence is INCOMPLETE over ERROR over WARN/INFO, regardless of order', () => {
  const x = (level) => ({ level });
  assert.equal(M.exitCodeFor([x('INCOMPLETE'), x('ERROR')]), 2); assert.equal(M.exitCodeFor([x('ERROR'), x('WARN'), x('INFO')]), 1); assert.equal(M.exitCodeFor([x('INFO'), x('WARN')]), 0); assert.equal(M.exitCodeFor([x('WARN'), x('INCOMPLETE'), x('ERROR')]), 2);
});
test('R2 process level: the script entry point prints the report and exits with the contract code (fake gh, real process)', async () => {
  const { spawnSync } = await import('node:child_process'); const { mkdtempSync, writeFileSync, chmodSync, rmSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const d = mkdtempSync(join(tmpdir(), 'fakegh2-')); const script = new URL('./check-shared-package-versions.mjs', import.meta.url).pathname;
  try {
    // gh that answers every contents call with a valid version and CHANGELOG, an empty PR list and an EMPTY compare status
    writeFileSync(join(d, 'gh'), '#!/bin/sh\nshift\ncase "$*" in\n  *contents/CHANGELOG.md*) printf "## 0.2.0\\n## 0.1.0\\n";;\n  *contents/package.json*) printf "{\\"version\\":\\"0.2.0\\"}";;\n  *contents/libs.lock.json*) printf "{\\"platform\\":{\\"ref\\":\\"abcdef12\\",\\"version\\":\\"0.2.0\\"}}";;\n  *pulls*) printf "[]";;\n  *compare*) printf "";;\n  *) exit 3;;\nesac\n');
    chmodSync(join(d, 'gh'), 0o755);
    const run = spawnSync(process.execPath, [script], { encoding: 'utf8', env: { PATH: `${d}:/usr/bin:/bin`, HOME: d } });
    assert.equal(run.status, 2, run.stdout + run.stderr); assert.match(run.stdout, /INCOMPLETE +PIN_STATUS_UNREADABLE \[mshall\/kiorly-marketplace\]/); assert.match(run.stdout, /; exit 2\n$/);
    writeFileSync(join(d, 'gh'), readOk(d)); chmodSync(join(d, 'gh'), 0o755);
    const ok = spawnSync(process.execPath, [script, '--window', '3'], { encoding: 'utf8', env: { PATH: `${d}:/usr/bin:/bin`, HOME: d } });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr); assert.match(ok.stdout, /0 ERROR, 0 INCOMPLETE; exit 0\n$/);
  } finally { rmSync(d, { recursive: true, force: true }); }
  function readOk() { return '#!/bin/sh\nshift\ncase "$*" in\n  *contents/CHANGELOG.md*) printf "## 0.2.0\\n## 0.1.0\\n";;\n  *contents/package.json*) printf "{\\"version\\":\\"0.2.0\\"}";;\n  *contents/libs.lock.json*) printf "{\\"platform\\":{\\"ref\\":\\"abcdef12\\",\\"version\\":\\"0.2.0\\"}}";;\n  *pulls*) printf "[]";;\n  *compare*) printf "behind\\n";;\n  *) exit 3;;\nesac\n'; }
});
test('R2 import is side-effect free: importing the module does not run the CLI (isMain guard)', async () => {
  const { spawnSync } = await import('node:child_process'); const script = new URL('./check-shared-package-versions.mjs', import.meta.url).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(script)}); console.log('imported')`], { encoding: 'utf8', env: { PATH: '/nonexistent' } });
  assert.equal(r.status, 0); assert.equal(r.stdout, 'imported\n');
});

// Q-895: tests that close the low surviving mutants of the Q-895 mutation run (anchors of the numeric test, trailing-punctuation strip, 404 marker, CHANGELOG_MISSING text, exact pre-release branch values).
test('Q895 cmp pre-release: an alphanumeric id that ends in digits is NOT numeric (the ^ anchor of the numeric test), both argument orders', () => {
  assert.equal(M.cmp('1.0.0-rc1', '1.0.0-rc2'), -1); assert.equal(M.cmp('1.0.0-rc2', '1.0.0-rc1'), 1);
  assert.equal(M.cmp('1.0.0-rc1', '1.0.0-rc1'), 0);
  assert.equal(M.cmp('1.0.0-rc1', '1.0.0-1'), 1); assert.equal(M.cmp('1.0.0-1', '1.0.0-rc1'), -1);
  assert.equal(M.cmp('1.0.0-1a', '1.0.0-2a'), -1); assert.equal(M.cmp('1.0.0-2a', '1.0.0-1a'), 1);
});
test('Q895 cmp pre-release: a numeric id is below ANY alphanumeric id, also one that sorts below digits in ASCII (leading "-")', () => {
  assert.equal(M.cmp('1.0.0--x', '1.0.0-1'), 1); assert.equal(M.cmp('1.0.0-1', '1.0.0--x'), -1);
  assert.equal(M.cmp('1.0.0-a.-x', '1.0.0-a.7'), 1); assert.equal(M.cmp('1.0.0-a.7', '1.0.0-a.-x'), -1);
});
test('Q895 cmp pre-release: exact -1/1 for the non-numeric branches (release vs pre-release, shorter vs longer, mixed, plain string order)', () => {
  assert.equal(M.cmp('1.0.0', '1.0.0-rc'), 1); assert.equal(M.cmp('1.0.0-rc', '1.0.0'), -1);
  assert.equal(M.cmp('1.0.0-rc', '1.0.0-rc.1'), -1); assert.equal(M.cmp('1.0.0-rc.1', '1.0.0-rc'), 1);
  assert.equal(M.cmp('1.0.0-1', '1.0.0-a'), -1); assert.equal(M.cmp('1.0.0-a', '1.0.0-1'), 1);
  assert.equal(M.cmp('1.0.0-a', '1.0.0-b'), -1); assert.equal(M.cmp('1.0.0-b', '1.0.0-a'), 1);
});
test('Q895 changelog heading token: a run of trailing punctuation (:;,) is stripped, not just one character', () => {
  const t = '## 0.4.0::\n## 0.3.0;,\n## 0.2.0,;:\n## 0.1.0:\n';
  assert.deepEqual(changelogHeadings(t).map((h) => h.version), ['0.4.0', '0.3.0', '0.2.0', '0.1.0']);
  assert.deepEqual(checkChangelog(t), []);
});
test('Q895 runChecks CHANGELOG_MISSING message is exact and unpinned text cannot drift', async () => {
  const res = await runChecks(cfg1, mkIo({ 'r@main:package.json': '{"version":"0.2.0"}' }));
  assert.deepEqual(res.findings, [{ level: 'INCOMPLETE', code: 'CHANGELOG_MISSING', msg: 'CHANGELOG.md not found on main: cannot check it', scope: 'r' }]);
  const res2 = await runChecks({ packages: [{ repo: 'r', versionFile: 'package.json', changelog: 'docs/CHANGES.md' }], consumers: [] }, mkIo({ 'r@main:package.json': '{"version":"0.2.0"}' }));
  assert.equal(res2.findings[0].msg, 'docs/CHANGES.md not found on main: cannot check it');
});
test('Q895 gh 404 marker is the exact "(HTTP 404)" text for file() and compare(): a longer code or a missing paren is a failure, not null/unknown', async () => {
  const fail = (stderr) => M.makeGhIo(() => { throw Object.assign(new Error('x'), { stderr }); });
  for (const s of ['Not Found (HTTP 4040)', 'Not Found (HTTP 404', 'Not Found HTTP 404)']) {
    await assert.rejects(fail(s).file('o/r', 'f', 'main'), s); await assert.rejects(fail(s).compare('o/r', 'abcdef1'), s);
  }
  assert.equal(await fail('Not Found (HTTP 404)').compare('o/r', 'abcdef1'), 'unknown');
});
test('Q895 changelog heading prefix is exactly "## " (two hashes and a space): "##x0.3.0" and "###0.3.0" are not headings', () => {
  assert.deepEqual(changelogHeadings('##x0.3.0\n###0.2.0\n## 0.1.0\n').map((h) => h.version), ['0.1.0']);
});

// Q-895 round 2: non-equivalent survivors found by reviewer 249's finer mutation set.
test('Q895 isNextVersion: every core component must match (major, minor and patch are all compared)', () => {
  assert.equal(isNextVersion('1.2.3', '2.2.4'), false); assert.equal(isNextVersion('1.2.3-rc', '2.2.3'), false);
  assert.equal(isNextVersion('1.2.3', '5.3.0'), false); assert.equal(isNextVersion('1.2.3', '2.3.0'), false);
  assert.equal(isNextVersion('1.2.3', '1.3.1'), false);
  assert.equal(isNextVersion('1.2.3', '1.2.4'), true); assert.equal(isNextVersion('1.2.3', '1.3.0'), true); assert.equal(isNextVersion('1.2.3', '2.0.0'), true);
  assert.equal(isNextVersion('1.9.9', '2.0.0'), true); assert.equal(isNextVersion('1.2.3', '3.0.0'), false);
});
test('Q895 parse: the dots of the core are literal dots (regex wildcard cannot replace them)', () => {
  for (const v of ['1x2.3', '1.2x3', '1x2x3', '1-2.3']) assert.equal(M.parse(v), null, v);
  assert.deepEqual(M.parse('1.2.3'), { core: [1, 2, 3], pre: null });
});
test('Q895 checkConsumerPin: an undefined pin version against an unreadable (null) package version is a PIN_VERSION_MISMATCH', () => {
  const r = checkConsumerPin({ pin: { ref: 'abcdef1234567', version: undefined }, versionAtRef: null, compareStatus: 'behind', mainVersion: '0.2.0' });
  assert.deepEqual(r.map((x) => `${x.level}:${x.code}`), ['ERROR:PIN_VERSION_MISMATCH']);
});
test('Q895 openPrs: a null row is the fixed "malformed PR row" failure, not a TypeError', async () => {
  await assert.rejects(M.makeGhIo(() => '[null]').openPrs('o/r'), (e) => e instanceof M.CheckError && e.label === 'malformed PR row');
  const io = mkIo({ 'r@main:package.json': '{"version":"0.2.0"}', 'r@main:CHANGELOG.md': '## 0.2.0\n' }, { openPrs: M.makeGhIo(() => '[null]').openPrs });
  const res = await runChecks(cfg1, io);
  assert.deepEqual(res.findings, [{ level: 'INCOMPLETE', code: 'IO_FAILURE', msg: 'could not read: malformed PR row', scope: 'r' }]);
});
test('Q895 finding order is observable and pinned (changelog)', () => {
  assert.deepEqual(checkChangelog('## v0.9.0\n## [0.8.0]\n## 0.7.0\n## 0.7.0\n## 0.6.0\n## 0.6.0\n## 0.9.0\n## 0.2.0\n## 0.5.0\n## 0.1.0\n## 0.0.1\n## Unreleased\n## Unreleased\n').map((x) => `${x.code}:${x.msg}`), [
    'MALFORMED_HEADING:CHANGELOG line 1 looks like a release heading but is not x.y.z[-pre]',
    'MALFORMED_HEADING:CHANGELOG line 2 looks like a release heading but is not x.y.z[-pre]',
    'DUPLICATE_HEADING:CHANGELOG heading 0.7.0 appears twice (line 4)',
    'DUPLICATE_HEADING:CHANGELOG heading 0.6.0 appears twice (line 6)',
    'ORDER:CHANGELOG 0.6.0 (line 6) sits above the higher 0.9.0',
    'GAP:CHANGELOG 0.2.0 -> 0.9.0 is not previous+1',
    'ORDER:CHANGELOG 0.2.0 (line 8) sits above the higher 0.5.0',
    'GAP:CHANGELOG 0.1.0 -> 0.5.0 is not previous+1',
    'UNRELEASED_STACK:2 stacked "Unreleased" sections: the collision class (use release fragments)',
  ]);
});
test('Q895 finding order is observable and pinned (open PR bumps, consumer pin, PR page order)', async () => {
  const L = (fs) => fs.map((x) => `${x.level}:${x.code}:${x.msg}`);
  assert.deepEqual(L(checkOpenPrBumps({ mainVersion: '0.5.0', prs: [
    { number: 1, baseVersion: '0.5.0', headVersion: 'x' }, { number: 2, baseVersion: '0.4.0', headVersion: '0.5.0' },
    { number: 3, baseVersion: '0.5.0', headVersion: '0.9.0' }, { number: 4, baseVersion: '0.5.0', headVersion: '0.6.0' },
    { number: 5, baseVersion: '0.5.0', headVersion: '0.6.0' }, { number: 6, baseVersion: '0.5.0', headVersion: '0.6.0' },
    { number: 7, baseVersion: '0.5.0', headVersion: '0.9.0' }] })), [
    'ERROR:BAD_VERSION:PR 1 declares <invalid:2d711642>, not x.y.z',
    'ERROR:STALE_BUMP:PR 2 bumps to 0.5.0 but main is already 0.5.0',
    'WARN:NOT_NEXT:PR 3 declares 0.9.0, not the next version after main 0.5.0',
    'WARN:NOT_NEXT:PR 7 declares 0.9.0, not the next version after main 0.5.0',
    'ERROR:SAME_VERSION:PR 3 and PR 7 both bump to 0.9.0',
    'ERROR:SAME_VERSION:PR 4 and PR 5 and PR 6 both bump to 0.6.0',
  ]);
  assert.deepEqual(L(checkConsumerPin({ pin: { ref: 'abcdef1234', version: '0.1.0' }, versionAtRef: '0.2.0', compareStatus: 'diverged', mainVersion: '0.3.0' })), [
    'ERROR:PIN_VERSION_MISMATCH:pin says 0.1.0 but package.json at abcdef12 is 0.2.0',
    'ERROR:PIN_NOT_ON_MAIN:pinned commit abcdef12 is not an ancestor of main (diverged)',
    'INFO:PIN_LAG:pin 0.1.0, main 0.3.0',
  ]);
  const rows = (a, b) => JSON.stringify(Array.from({ length: b - a + 1 }, (_, i) => ({ number: a + i, baseSha: H40('a'), headSha: H40('b') })));
  const r = await M.makeGhIo((args) => (/[&?]page=1$/.test(args[0]) ? rows(1, 100) : rows(101, 103))).openPrs('o/r');
  assert.deepEqual(r.prs.map((p) => p.number), Array.from({ length: 103 }, (_, i) => i + 1));
  const io = mkIo({ 'r@main:package.json': '{"version":"0.2.0"}', 'r@main:CHANGELOG.md': '## 0.2.0\n', ['r@' + H40('b') + ':package.json']: '{"version":"0.3.0"}', ['r@' + H40('a') + ':package.json']: '{"version":"0.2.0"}', ['r@' + H40('c') + ':package.json']: '{"version":"0.9.0"}' },
    { openPrs: async () => ({ prs: [{ number: 5, baseSha: H40('a'), headSha: H40('b') }, { number: 6, baseSha: H40('a'), headSha: H40('c') }, { number: 7, baseSha: H40('a'), headSha: H40('b') }], complete: true }) });
  const res = await runChecks(cfg1, io);
  assert.deepEqual(L(res.findings), ['WARN:NOT_NEXT:PR 6 declares 0.9.0, not the next version after main 0.2.0', 'ERROR:SAME_VERSION:PR 5 and PR 7 both bump to 0.3.0']);
});
test('Q895 finding order is observable and pinned (bad version after a stale bump; pin mismatch before unreadable status)', () => {
  const L = (fs) => fs.map((x) => `${x.level}:${x.code}`);
  assert.deepEqual(L(checkOpenPrBumps({ mainVersion: '0.5.0', prs: [{ number: 1, baseVersion: '0.4.0', headVersion: '0.5.0' }, { number: 2, baseVersion: '0.4.0', headVersion: 'bad' }] })), ['ERROR:STALE_BUMP', 'ERROR:BAD_VERSION']);
  assert.deepEqual(L(checkConsumerPin({ pin: { ref: 'abcdef1234', version: '0.1.0' }, versionAtRef: '0.2.0', compareStatus: 'zzz', mainVersion: '0.3.0' })), ['ERROR:PIN_VERSION_MISMATCH', 'INCOMPLETE:PIN_STATUS_UNREADABLE', 'INFO:PIN_LAG']);
});
