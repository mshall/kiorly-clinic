// S04 / C12 equivalence tool, round 9 (part 3): the synthetic-placeholder guard, ON (the command line in a child process). Exact thresholds and anchors. FIXTURE_TESTED.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rowDigest, ROW_IDS } from './test-env-equivalence.mjs';
import { fixtureSide, realistic } from './test-env-equivalence.fixture.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const dir = mkdtempSync(join(tmpdir(), 'teq9c-')); process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const bind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
/** CLI verdict of row `id` after `mut(row, side)` on a realistic (non-placeholder) pair; returns { code, verdict, reasons }. */
const cliRow = (id, mut) => {
  const t = realistic(fixtureSide('TEST', new Date())); const d = realistic(fixtureSide('DEMO', new Date())); mut(t.rows[id], 'TEST'); mut(d.rows[id], 'DEMO'); bind(t); bind(d);
  const a = join(dir, `t${n}.json`); const b = join(dir, `d${n++}.json`); writeFileSync(a, JSON.stringify(t)); writeFileSync(b, JSON.stringify(d));
  const r = spawnSync(process.execPath, [SCRIPT, '--test', a, '--demo', b, '--json'], { encoding: 'utf8' }); const rep = JSON.parse(r.stdout); const row = rep.rows.find((x) => x.id === id);
  return { code: r.status, verdict: row.verdict, synth: row.reasons.filter((x) => /SYNTHETIC/.test(x)).length, rep };
};
const flagged = (id, mut) => { const x = cliRow(id, mut); return x.synth > 0; };
const side = (mut) => (r, s) => { if (s === 'TEST') mut(r); }; // apply to one side only is not enough for the host rows (self comparison): both sides differ by prefix below

test('baseline: the realistic pair is accepted (exit 0), so every flag below is caused by the single changed value', () => {
  const x = cliRow('Q1', () => {}); assert.equal(x.code, 0); assert.equal(x.verdict, 'EQUIVALENT'); assert.equal(x.rep.syntheticAllowed, false);
});
test('low entropy: at most three distinct characters is synthetic, four is not (sha, image digest, code hash); the code hash is judged on its first 43 characters', () => {
  const sha = (v) => flagged('Q1', (r) => { r.sha = v; });
  assert.equal(sha('a'.repeat(40)), true); assert.equal(sha('ab'.repeat(20)), true); assert.equal(sha('abc'.repeat(13) + 'a'), true); assert.equal(sha('abcd'.repeat(10)), false); assert.equal(sha('0123456789abcdef0123456789abcdef01234567'), false);
  const dg = (v) => flagged('Q2', (r) => { r.imageDigest = `sha256:${v}`; });
  assert.equal(dg('a'.repeat(64)), true); assert.equal(dg('ab'.repeat(32)), true); assert.equal(dg('abc'.repeat(21) + 'a'), true); assert.equal(dg('abcd'.repeat(16)), false);
  const cs = (v) => flagged('Q3', (r) => { r.codeSha256 = v; });
  assert.equal(cs(`${'A'.repeat(43)}=`), true); assert.equal(cs(`${'Ab'.repeat(21)}A=`), true); assert.equal(cs(`${'Abc'.repeat(14)}A=`), true); assert.equal(cs(`${'AbcD'.repeat(10)}AbC=`), false);
  assert.equal(cs(`${'Abc'.repeat(14)}A/`.replace('/', '=')), true); // the final '=' is not counted
  assert.equal(cs(`D${'abc'.repeat(14)}=`), false); // the FIRST character is counted: it is the 4th distinct one
  assert.equal(cs(`${'abc'.repeat(14)}D=`), false); // so is the 43rd
  assert.equal(cs(`${'abc'.repeat(14)}a=`.replace('a=', 'D=')), false); // a fourth distinct character INSIDE the first 43 characters
});
test('reserved and example hosts are synthetic only by last label or as example.com/org/net at a label boundary', () => {
  const host = (v) => flagged('Q1', (r, s) => { r.host = s === 'TEST' ? `t.${v}` : `d.${v}`; });
  for (const h of ['kiorly.test', 'kiorly.example', 'kiorly.invalid', 'kiorly.localhost', 'example.com', 'example.org', 'example.net', 'x.example.com']) assert.equal(host(h), true, h);
  for (const h of ['kiorly.com', 'notexample.com', 'examples.com', 'example.co', 'kiorly.contest', 'kiorly.testing', 'example.community', 'kiorly.test.com']) assert.equal(host(h), false, h);
  const single = (v) => flagged('Q1', (r, s) => { r.host = `${s === 'TEST' ? 'a' : 'b'}-${v}`.replace(/^a-|^b-/, s === 'TEST' ? 'a.' : 'b.'); });
  void single;
  const bare = (v) => flagged('Q1', (r, s) => { r.host = s === 'TEST' ? v : `x-${v}`; });
  assert.equal(bare('test'), true); assert.equal(bare('localhost'), true); assert.equal(bare('example.com'), true);
});
test('origins: ANY synthetic origin in the list flags the row, wherever it sits', () => {
  const ori = (list) => flagged('Q8', (r) => { r.cloudfrontOrigins = list; });
  assert.equal(ori(['a.kiorly.com', 'o.example.test']), true); assert.equal(ori(['o.example.test', 'a.kiorly.com']), true); assert.equal(ori(['a.kiorly.com', 'b.kiorly.com']), false); assert.equal(ori(['notexample.com']), false);
});
test('reviewer and builder names: an `example` prefix is synthetic, a suffix or infix is not; any builder counts', () => {
  const rev = (v) => flagged('Q10', (r) => { r.reviewer = v; r.builders = ['builder-x']; });
  assert.equal(rev('example'), true); assert.equal(rev('example-reviewer'), true); assert.equal(rev('examplereviewer'), true); assert.equal(rev('my-example'), false); assert.equal(rev('xexample'), false);
  const bld = (list) => flagged('Q10', (r) => { r.builders = list; });
  assert.equal(bld(['builder-a', 'example-b']), true); assert.equal(bld(['example-a', 'builder-b']), true); assert.equal(bld(['builder-a', 'builder-b']), false);
});

test('command line messages are exact: a flag without a value, a missing option, no options, an unknown token', () => {
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
  for (const a of [['--test'], ['--demo'], ['--test', 'x', '--demo'], ['--demo', 'x', '--test'], ['--json', '--test']]) { const r = run(...a); assert.equal(r.status, 2, a.join(' ')); assert.equal(r.stderr, 'INVALID_ARGUMENT\n', a.join(' ')); assert.equal(r.stdout, ''); }
  for (const a of [[], ['--json'], ['--test', 'x'], ['--demo', 'x'], ['--test', 'x', '--json']]) { const r = run(...a); assert.equal(r.status, 2, a.join(' ')); assert.equal(r.stderr, 'usage: test-env-equivalence.mjs --test test.json --demo demo.json [--json]\n', a.join(' ')); assert.equal(r.stdout, ''); }
  assert.equal(run('--now', 'x', '--test', 'a', '--demo', 'b').stderr, 'INVALID_ARGUMENT\n');
});
