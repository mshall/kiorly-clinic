// H3 red-first: verify-time recheck re-runs the REAL classifier on a real git fixture (class-B direct push after the candidate).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { main as classify, REPO_KEYS } from './c14-direct-push-classifier.mjs';
import { c14RecheckErrors } from './c14-recheck.mjs';

const env = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const sha256 = (t) => createHash('sha256').update(t).digest('hex');
function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'c14rc-'));
  const heads = {}; const current = {}; const gitDirs = {}; let bSha;
  for (const k of REPO_KEYS) {
    const d = path.join(root, k); fs.mkdirSync(d);
    const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
    g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(d, 'README.md'), 'x'); g('add', '-A'); g('commit', '-q', '-m', 'start');
    heads[k] = g('rev-parse', 'HEAD'); current[k] = heads[k]; gitDirs[k] = path.join(d, '.git');
    if (k === 'clinic') { fs.mkdirSync(path.join(d, '_docs/governance'), { recursive: true }); fs.writeFileSync(path.join(d, '_docs/governance/x.md'), 'gov'); g('add', '-A'); g('commit', '-q', '-m', 'direct push'); bSha = g('rev-parse', 'HEAD'); current[k] = bSha; }
  }
  const cache = path.join(root, 'cache'); fs.mkdirSync(cache);
  fs.writeFileSync(path.join(cache, `attr-clinic-${heads.clinic.slice(0, 12)}-${bSha.slice(0, 12)}.json`), JSON.stringify({ [bSha]: [] }));
  const f = (n, v) => { const p = path.join(root, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const inputs = { heads: f('heads.json', heads), starts: f('starts.json', heads), gitDirs: f('gitdirs.json', gitDirs), current: f('current.json', current), attrCache: cache };
  return { root, heads, inputs, bSha };
}
function realReport(w) {
  const out = path.join(w.root, 'real.json'); const q = console.error; console.error = () => {};
  try { assert.equal(classify(['--heads', w.inputs.heads, '--starts', w.inputs.starts, '--git-dirs', w.inputs.gitDirs, '--current', w.inputs.current, '--attr-cache', w.inputs.attrCache, '--no-gh', '--out', out]), 0); } finally { console.error = q; }
  return fs.readFileSync(out, 'utf8');
}
const rec = (text, over = {}) => {
  const p = JSON.parse(text).prospective.per; const s = (c) => REPO_KEYS.reduce((n, k) => n + p[k][c], 0);
  return { measured: { direct_push_class_a: s('A'), direct_push_class_b: s('B'), direct_push_class_c: s('C') }, notes: `classifier baseline ${'1'.repeat(64)} rules ${'2'.repeat(64)} report ${sha256(text)}; direct 1; B/C (repo:sha:class:path, dispositioned marked): none`, ...over };
};
const forge = (text) => { const j = JSON.parse(text); for (const k of REPO_KEYS) for (const c of ['direct', 'A', 'B', 'C']) j.prospective.per[k][c] = 0; j.prospective.violations = []; j.prospective.prospective_unauthorized_direct_code_pushes = 0; j.prospective.met = true; return JSON.stringify(j, null, 1); };

test('R-0 control: the honest record (real report hash and counts, class B = 1) rechecks clean', () => {
  const w = world(); const text = realReport(w); const ev = rec(text);
  assert.equal(ev.measured.direct_push_class_b, 1, 'fixture must contain a real class-B push');
  assert.deepEqual(c14RecheckErrors(ev, w.inputs), []);
});
test('R-1: a forged, internally consistent ALL-ZERO report (real starts.json has a class-B push) is refused', () => {
  const w = world(); const z = forge(realReport(w)); const ev = rec(z);
  assert.deepEqual(ev.measured, { direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 });
  const e = c14RecheckErrors(ev, w.inputs);
  assert.ok(e.some((m) => /report hash/.test(m)) && e.some((m) => /class B/.test(m)), e.join(';'));
});
test('R-2: tampered counts (report hash right) are refused', () => {
  const w = world(); const ev = rec(realReport(w)); ev.measured.direct_push_class_b = 0;
  assert.ok(c14RecheckErrors(ev, w.inputs).some((m) => /class B recomputed 1 differs/.test(m)));
});
test('R-3: tampered report hash (counts right) is refused', () => {
  const w = world(); const ev = rec(realReport(w)); ev.notes = ev.notes.replace(/report [0-9a-f]{64}/, `report ${'9'.repeat(64)}`);
  assert.ok(c14RecheckErrors(ev, w.inputs).some((m) => /report hash/.test(m)));
});
test('R-4: missing starts.json (or any input, or no inputs) fails closed', () => {
  const w = world(); const ev = rec(realReport(w));
  assert.ok(c14RecheckErrors(ev, { ...w.inputs, starts: path.join(w.root, 'nope.json') }).some((m) => /starts/.test(m)));
  assert.ok(c14RecheckErrors(ev, { ...w.inputs, current: undefined }).length > 0);
  assert.ok(c14RecheckErrors(ev, null).length > 0);
});
test('R-5: unreadable repo (bad git dir) is an error, not a pass', () => {
  const w = world(); const ev = rec(realReport(w));
  const gd = JSON.parse(fs.readFileSync(w.inputs.gitDirs, 'utf8')); gd.clinic = path.join(w.root, 'missing', '.git'); fs.writeFileSync(w.inputs.gitDirs, JSON.stringify(gd));
  assert.ok(c14RecheckErrors(ev, w.inputs).some((m) => /recheck:/.test(m)));
});
test('R-6: classifier throws, or exits non-zero, is an error', () => {
  const w = world(); const ev = rec(realReport(w));
  assert.ok(c14RecheckErrors(ev, w.inputs, () => { throw new Error('boom'); }).some((m) => /boom/.test(m)));
  assert.ok(c14RecheckErrors(ev, w.inputs, () => 2).some((m) => /exited 2/.test(m)));
});
test('R-7: a record with no report hash in its notes is refused', () => {
  const w = world(); assert.ok(c14RecheckErrors({ measured: {}, notes: 'x' }, w.inputs).length > 0);
});
