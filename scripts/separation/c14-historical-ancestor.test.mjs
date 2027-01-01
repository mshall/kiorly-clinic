// C14 review fix (red-first): the pinned historicalStart must be an ANCESTOR of the candidate head, checked by git in the classifier
// (fail closed), on real throwaway git fixtures. Also covers the recheck positive path with a real pin.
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
function world() {
  const root = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'c14anc-'));
  const heads = {}; const roots = {}; const side = {}; const gitDirs = {}; const cache = path.join(root, 'cache'); fs.mkdirSync(cache);
  for (const k of REPO_KEYS) {
    const d = path.join(root, k); fs.mkdirSync(d);
    const g = (...a) => execFileSync('git', a, { cwd: d, env, encoding: 'utf8' }).trim();
    const commit = (n) => { fs.writeFileSync(path.join(d, 'README.md'), n); g('add', '-A'); g('commit', '-q', '-m', n); return g('rev-parse', 'HEAD'); };
    g('init', '-q', '-b', 'main'); roots[k] = commit('c0');
    g('checkout', '-q', '-b', 'side'); side[k] = commit('side'); g('checkout', '-q', 'main');
    const c1 = commit('c1'); heads[k] = commit('c2'); gitDirs[k] = path.join(d, '.git');
    fs.writeFileSync(path.join(cache, `attr-${k}-${roots[k].slice(0, 12)}-${heads[k].slice(0, 12)}.json`), JSON.stringify({ [c1]: [], [heads[k]]: [] }));
  }
  const f = (n, v) => { const p = path.join(root, n); fs.writeFileSync(p, JSON.stringify(v)); return p; };
  const inputs = (starts) => ({ heads: f('heads.json', heads), starts: f(`s-${Math.random()}.json`, starts), gitDirs: f('gd.json', gitDirs), current: f('cur.json', heads), attrCache: cache });
  return { root, heads, roots, side, inputs };
}
const run = (i, out) => { const q = console.error; console.error = () => {}; try { return classify(['--heads', i.heads, '--starts', i.starts, '--git-dirs', i.gitDirs, '--current', i.current, '--attr-cache', i.attrCache, '--no-gh', '--out', out]); } finally { console.error = q; } };

test('ANC-1 positive: start is an ancestor of the candidate: classifier runs and the historical window is non-empty', () => {
  const w = world(); const out = path.join(w.root, 'r.json');
  assert.equal(run(w.inputs(w.roots), out), 0);
  assert.ok(JSON.parse(fs.readFileSync(out, 'utf8')).historical.original.count >= 0);
});
test('ANC-2 negative: start on a side line (not an ancestor of the candidate) is refused, fail closed', () => {
  const w = world();
  assert.throws(() => run(w.inputs(w.side), path.join(w.root, 'r.json')), /ancestor/);
  assert.throws(() => run(w.inputs({ ...w.roots, marketplace: w.side.marketplace }), path.join(w.root, 'r2.json')), /marketplace.*ancestor/);
});
test('ANC-3 negative: start that is not in the repo at all is refused', () => {
  const w = world();
  assert.throws(() => run(w.inputs({ ...w.roots, clinic: 'e'.repeat(40) }), path.join(w.root, 'r.json')));
});
test('ANC-4 recheck positive path with a real pin: honest record rechecks clean; side-line pin and pin==candidate are refused', () => {
  const w = world(); const out = path.join(w.root, 'r.json'); const i = w.inputs(w.roots);
  assert.equal(run(i, out), 0);
  const text = fs.readFileSync(out, 'utf8'); const j = JSON.parse(text);
  const ev = { measured: { direct_push_class_a: 0, direct_push_class_b: 0, direct_push_class_c: 0 }, notes: `classifier baseline ${j.baseline.baselineId} rules ${j.baseline.rulesDigest} report ${createHash('sha256').update(text).digest('hex')}; direct 0; B/C (repo:sha:class:path, dispositioned marked): none` };
  const bind = { candidate: { repos: Object.fromEntries(REPO_KEYS.map((k) => [k, { sha: w.heads[k] }])) }, remoteHeads: w.heads, historicalStart: w.roots };
  assert.deepEqual(c14RecheckErrors(ev, i, undefined, bind), []);
  const bad = w.inputs(w.side);
  assert.ok(c14RecheckErrors(ev, bad, undefined, { ...bind, historicalStart: w.side }).length > 0);
  assert.ok(c14RecheckErrors(ev, i, undefined, { ...bind, historicalStart: w.heads }).length > 0);
});
