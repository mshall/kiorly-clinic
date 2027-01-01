// H3 CLI wiring: --c14-recheck inputs.json -> makeRecheck -> evaluateRow row 14 -> verdict. Real git repos, real classifier, no stubs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main as classify, REPO_KEYS } from './c14-direct-push-classifier.mjs';
import { buildPositive, evidenceBody, hex40 } from './ah-c2-verify.fixtures.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), 'ah-c2-verify.mjs');
const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const sha256 = (t) => createHash('sha256').update(t).digest('hex');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'c14cli-'));
  const heads = {}; const gitDirs = {};
  for (const k of REPO_KEYS) {
    const d = path.join(dir, 'repos', k); fs.mkdirSync(d, { recursive: true });
    const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'README.md'), k); g('add', '-A'); g('commit', '-q', '-m', 'start');
    heads[k] = g('rev-parse', 'HEAD'); gitDirs[k] = path.join(d, '.git');
  }
  const put = (n, v) => { const p = path.join(dir, n); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
  fs.mkdirSync(path.join(dir, 'cache'));
  const inputs = { heads: 'heads.json', starts: 'starts.json', gitDirs: 'gitdirs.json', current: 'current.json', attrCache: 'cache' };
  put('heads.json', heads); put('starts.json', heads); put('gitdirs.json', gitDirs); put('current.json', heads);
  const q = console.error; const errs = []; console.error = (m) => errs.push(m);
  try { assert.equal(classify(['--heads', 'heads.json', '--starts', 'starts.json', '--git-dirs', 'gitdirs.json', '--current', 'current.json', '--attr-cache', 'cache', '--out', 'report.json'].map((x) => (x.startsWith('--') ? x : path.join(dir, x))).concat('--no-gh')), 0, errs.join(' ')); } finally { console.error = q; }
  const report = fs.readFileSync(path.join(dir, 'report.json'), 'utf8');
  // the positive fixture, re-pinned to the real repo heads, row 14 carrying the real report hash / baseline / rules digest
  const c = buildPositive();
  let blob = JSON.stringify({ manifest: c.manifest, files: c.files, reviews: c.reviews, remoteHeads: c.remoteHeads });
  for (const k of REPO_KEYS) blob = blob.split(hex40(k)).join(heads[k]);
  const x = JSON.parse(blob);
  const b = JSON.parse(report).baseline;
  const r14 = x.manifest.rows.find((r) => r.id === 14); const f14 = r14.evidence[0].file;
  const body = JSON.parse(x.files[f14]); body.notes = `classifier baseline ${b.baselineId} rules ${b.rulesDigest} report ${sha256(report)}; direct 0; B/C (repo:sha:class:path, dispositioned marked): none`;
  x.files[f14] = JSON.stringify(body);
  const r7 = x.manifest.rows.find((r) => r.id === 7); x.files[r7.evidence[0].file] = JSON.stringify(evidenceBody(r7, x.manifest.candidate)); // row 7 is tool-stamped: re-stamp at the real heads
  for (const r of [...x.manifest.rows, ...x.manifest.c15Prerequisites]) for (const e of r.evidence ?? []) e.sha256 = sha256(x.files[e.file]);
  fs.mkdirSync(path.join(dir, 'evidence'));
  for (const [f, t] of Object.entries(x.files)) fs.writeFileSync(path.join(dir, f), t);
  const args = (extra = []) => [SRC, '--manifest', put('manifest.json', x.manifest), '--reviews', put('reviews.json', x.reviews), '--remote-heads', put('remote.json', x.remoteHeads), '--now', c.now, '--json', ...extra];
  return { dir, put, inputs, heads, args };
}
const run = (a) => spawnSync(process.execPath, a, { encoding: 'utf8' });
const reasons14 = (o) => JSON.parse(o.stdout).rows.find((r) => r.id === 14).reasons;

test('CLI: --c14-recheck with a real, bound recheck fixture reaches ELIGIBLE_FOR_FOUNDER_SIGNATURE (exit 0)', () => {
  const s = setup();
  try {
    const f = s.put('inputs.json', s.inputs);
    const r = run(s.args(['--c14-recheck', f]));
    assert.equal(r.status, 0, JSON.stringify(JSON.parse(r.stdout).rows.filter((x) => x.state !== 'MET').map((x) => [x.id, x.state, x.reasons.map((y) => y.code + ':' + y.message)])) + r.stderr);
    assert.equal(JSON.parse(r.stdout).verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  } finally { fs.rmSync(s.dir, { recursive: true, force: true }); }
});
test('CLI: a mismatching input file (starts not the candidate) or a bad file is NO_GO with C14_RECHECK_MISMATCH', () => {
  const s = setup();
  try {
    s.put('starts.json', { ...s.heads, clinic: 'c'.repeat(40) });
    const r = run(s.args(['--c14-recheck', s.put('inputs.json', s.inputs)]));
    assert.equal(r.status, 1);
    assert.ok(reasons14(r).some((x) => x.code === 'C14_RECHECK_MISMATCH' && /starts for clinic/.test(x.message)), JSON.stringify(reasons14(r)));
    const bad = run(s.args(['--c14-recheck', s.put('garbage.json', '{not json')]));
    assert.equal(bad.status, 1);
    assert.ok(reasons14(bad).some((x) => x.code === 'C14_RECHECK_MISMATCH'));
  } finally { fs.rmSync(s.dir, { recursive: true, force: true }); }
});
test('CLI: with the flag and the N7 evidence removed the verdict stays NO_GO and N7 is the unmet prerequisite', () => {
  const s = setup();
  try {
    const a = s.args(['--c14-recheck', s.put('inputs.json', s.inputs)]);
    const m = JSON.parse(fs.readFileSync(path.join(s.dir, 'manifest.json'), 'utf8')); m.c15Prerequisites[0].evidence = [];
    a[a.indexOf('--manifest') + 1] = s.put('manifest2.json', m);
    const r = run(a);
    assert.equal(r.status, 1);
    assert.ok(JSON.parse(r.stdout).rows.find((x) => x.id === 15).reasons.some((x) => x.code === 'N7_PREREQUISITE_UNMET'));
  } finally { fs.rmSync(s.dir, { recursive: true, force: true }); }
});
