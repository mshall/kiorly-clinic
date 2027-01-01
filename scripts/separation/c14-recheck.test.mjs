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
  const bind = { candidate: { repos: Object.fromEntries(REPO_KEYS.map((k) => [k, { sha: heads[k] }])) }, remoteHeads: current };
  return { root, heads, current, inputs, bSha, bind };
}
function realReport(w) {
  const out = path.join(w.root, 'real.json'); const q = console.error; console.error = () => {};
  try { assert.equal(classify(['--heads', w.inputs.heads, '--starts', w.inputs.starts, '--git-dirs', w.inputs.gitDirs, '--current', w.inputs.current, '--attr-cache', w.inputs.attrCache, '--no-gh', '--out', out]), 0); } finally { console.error = q; }
  return fs.readFileSync(out, 'utf8');
}
const rec = (text, over = {}) => {
  const p = JSON.parse(text).prospective.per; const s = (c) => REPO_KEYS.reduce((n, k) => n + p[k][c], 0);
  return { measured: { direct_push_class_a: s('A'), direct_push_class_b: s('B'), direct_push_class_c: s('C') }, notes: `classifier baseline ${JSON.parse(text).baseline.baselineId} rules ${JSON.parse(text).baseline.rulesDigest} report ${sha256(text)}; direct 1; B/C (repo:sha:class:path, dispositioned marked): none`, ...over };
};
const forge = (text) => { const j = JSON.parse(text); for (const k of REPO_KEYS) for (const c of ['direct', 'A', 'B', 'C']) j.prospective.per[k][c] = 0; j.prospective.violations = []; j.prospective.prospective_unauthorized_direct_code_pushes = 0; j.prospective.met = true; return JSON.stringify(j, null, 1); };

test('R-0 control: the honest record (real report hash and counts, class B = 1) rechecks clean', () => {
  const w = world(); const text = realReport(w); const ev = rec(text);
  assert.equal(ev.measured.direct_push_class_b, 1, 'fixture must contain a real class-B push');
  assert.deepEqual(c14RecheckErrors(ev, w.inputs, undefined, w.bind), []);
});
test('R-1: a forged, internally consistent ALL-ZERO report (real starts.json has a class-B push) is refused', () => {
  const w = world(); const z = forge(realReport(w)); const ev = rec(z);
  assert.deepEqual(ev.measured, { direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 });
  const e = c14RecheckErrors(ev, w.inputs, undefined, w.bind);
  assert.ok(e.some((m) => /report hash/.test(m)) && e.some((m) => /class B/.test(m)), e.join(';'));
});
test('R-2: tampered counts (report hash right) are refused', () => {
  const w = world(); const ev = rec(realReport(w)); ev.measured.direct_push_class_b = 0;
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, w.bind).some((m) => /class B recomputed 1 differs/.test(m)));
});
test('R-3: tampered report hash (counts right) is refused', () => {
  const w = world(); const ev = rec(realReport(w)); ev.notes = ev.notes.replace(/report [0-9a-f]{64}/, `report ${'9'.repeat(64)}`);
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, w.bind).some((m) => /report hash/.test(m)));
});
test('R-4: missing starts.json (or any input, or no inputs) fails closed', () => {
  const w = world(); const ev = rec(realReport(w));
  assert.ok(c14RecheckErrors(ev, { ...w.inputs, starts: path.join(w.root, 'nope.json') }, undefined, w.bind).some((m) => /starts/.test(m)));
  assert.ok(c14RecheckErrors(ev, { ...w.inputs, current: undefined }, undefined, w.bind).length > 0);
  assert.ok(c14RecheckErrors(ev, null, undefined, w.bind).length > 0);
});
test('R-5: unreadable repo (bad git dir) is an error, not a pass', () => {
  const w = world(); const ev = rec(realReport(w));
  const gd = JSON.parse(fs.readFileSync(w.inputs.gitDirs, 'utf8')); gd.clinic = path.join(w.root, 'missing', '.git'); fs.writeFileSync(w.inputs.gitDirs, JSON.stringify(gd));
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, w.bind).some((m) => /recheck:/.test(m)));
});
test('R-6: classifier throws, or exits non-zero, is an error', () => {
  const w = world(); const ev = rec(realReport(w));
  assert.ok(c14RecheckErrors(ev, w.inputs, () => { throw new Error('boom'); }, w.bind).some((m) => /boom/.test(m)));
  assert.ok(c14RecheckErrors(ev, w.inputs, () => 2, w.bind).some((m) => /exited 2/.test(m)));
});
test('R-7: a record with no report hash in its notes is refused', () => {
  const w = world(); assert.ok(c14RecheckErrors({ measured: {}, notes: 'x' }, w.inputs, undefined, w.bind).length > 0);
});

// ---- binding of the inputs to the manifest candidate (reviewer 346 M1/L1)
const wr = (w, n, v) => { const p = path.join(w.root, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
test('B-1 (M1): forged, internally consistent record with heads=starts=current=candidate while the remote head moved (class-B push) is refused', () => {
  const w = world(); const honest = realReport(w);
  const forgedInputs = { ...w.inputs, current: wr(w, 'cur-forged.json', w.heads) }; // window emptied: the class-B push is outside the range
  const out = path.join(w.root, 'empty.json'); const q = console.error; console.error = () => {};
  try { assert.equal(classify(['--heads', forgedInputs.heads, '--starts', forgedInputs.starts, '--git-dirs', forgedInputs.gitDirs, '--current', forgedInputs.current, '--attr-cache', w.inputs.attrCache, '--no-gh', '--out', out]), 0); } finally { console.error = q; }
  const ev = rec(fs.readFileSync(out, 'utf8')); assert.equal(ev.measured.direct_push_class_b, 0);
  const e = c14RecheckErrors(ev, forgedInputs, undefined, w.bind); // w.bind.remoteHeads = the real moved head
  assert.ok(e.some((m) => /current for clinic/.test(m)), e.join(';'));
  assert.notEqual(honest, null);
});
test('B-2: heads that differ from the manifest candidate are refused', () => {
  const w = world(); const ev = rec(realReport(w)); const other = { ...w.heads, clinic: 'a'.repeat(40) };
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, { ...w.bind, candidate: { repos: { ...w.bind.candidate.repos, clinic: { sha: other.clinic } } } }).some((m) => /heads for clinic/.test(m)));
});
test('B-3: starts that differ from the manifest candidate (or remote heads absent, or no bind) are refused', () => {
  const w = world(); const ev = rec(realReport(w));
  const bad = { ...w.inputs, starts: wr(w, 's2.json', { ...w.heads, marketplace: 'b'.repeat(40) }) };
  assert.ok(c14RecheckErrors(ev, bad, undefined, w.bind).some((m) => /starts for marketplace/.test(m)));
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, { candidate: w.bind.candidate }).length > 0);
  assert.ok(c14RecheckErrors(ev, w.inputs).length > 0);
});
test('B-4 (L1): a recorded baseline id or rules digest that differs from the re-run report is refused', () => {
  const w = world(); const text = realReport(w);
  const a = rec(text); a.notes = a.notes.replace(/baseline [0-9a-f]{64}/, `baseline ${'1'.repeat(64)}`);
  assert.ok(c14RecheckErrors(a, w.inputs, undefined, w.bind).some((m) => /baseline id/.test(m)));
  const b = rec(text); b.notes = b.notes.replace(/rules [0-9a-f]{64}/, `rules ${'2'.repeat(64)}`);
  assert.ok(c14RecheckErrors(b, w.inputs, undefined, w.bind).some((m) => /rules digest/.test(m)));
});
test('TW-R: two-window bind: starts must equal the declared pinned historicalStart, never the candidate, a late commit or a swapped repo', () => {
  const w = world(); const ev = rec(realReport(w));
  const HS = Object.fromEntries(REPO_KEYS.map((k, i) => [k, String(i + 1).repeat(40)]));
  const mk = (n, s) => ({ ...w.inputs, starts: wr(w, n, s) });
  const bindHS = { ...w.bind, historicalStart: HS };
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, bindHS).some((m) => /starts for clinic/.test(m))); // starts == candidate while a pin exists: refused
  assert.ok(c14RecheckErrors(ev, mk('late.json', { ...HS, clinic: 'f'.repeat(40) }), undefined, bindHS).some((m) => /starts for clinic/.test(m))); // late / non-declared start
  assert.ok(c14RecheckErrors(ev, mk('swap.json', { ...HS, clinic: HS.marketplace, marketplace: HS.clinic }), undefined, bindHS).some((m) => /starts for (clinic|marketplace)/.test(m))); // swapped
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, { ...w.bind, historicalStart: { ...HS, clinic: undefined } }).some((m) => /historicalStart for clinic/.test(m))); // pin missing
  assert.ok(c14RecheckErrors(ev, w.inputs, undefined, { ...w.bind, historicalStart: { ...HS, clinic: w.heads.clinic } }).some((m) => /historicalStart for clinic/.test(m))); // pin == candidate
});
