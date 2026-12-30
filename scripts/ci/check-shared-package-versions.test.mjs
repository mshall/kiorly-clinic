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
  assert.ok(codes(a).includes('ERROR:BAD_VERSION')); assert.ok(codes(b).includes('ERROR:PIN_VERSION_MISMATCH')); assert.ok(codes(b).includes('ERROR:PIN_NOT_ON_MAIN'));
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
  for (const s of ['ahead', 'diverged', undefined, null]) assert.ok(codes(checkConsumerPin({ ...base, compareStatus: s })).includes('ERROR:PIN_NOT_ON_MAIN'), String(s));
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
