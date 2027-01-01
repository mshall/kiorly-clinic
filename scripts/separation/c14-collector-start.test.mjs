// C14 (red-first): collector-side historical start: ancestor of the candidate and the last first-parent main commit whose committer time
// is before 2026-12-26T00:00Z. Verifier of the DECLARED value only (nothing here edits the declared file). Real throwaway git fixture.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as M from './ci-gate-inventory.mjs';

const base = { ...process.env, GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@x', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
function repo() {
  const d = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'c14col-')); made.push(d);
  const g = (env, ...a) => execFileSync('git', a, { cwd: d, env: { ...base, ...env }, encoding: 'utf8' }).trim();
  const commit = (n, date) => { fs.writeFileSync(path.join(d, 'f'), n); g({}, 'add', '-A'); g({ GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date }, 'commit', '-q', '-m', n); return g({}, 'rev-parse', 'HEAD'); };
  g({}, 'init', '-q', '-b', 'main');
  const c0 = commit('c0', '2026-12-24T10:00:00Z'); const c1 = commit('c1', '2026-12-25T23:59:00Z');
  g({}, 'checkout', '-q', '-b', 'side', c0); const side = commit('side', '2026-12-25T12:00:00Z'); g({}, 'checkout', '-q', 'main');
  const c2 = commit('c2', '2026-12-26T00:00:00Z'); const c3 = commit('c3', '2026-12-27T10:00:00Z');
  return { d, git: M.defaultGit(path.join(d, '.git')), c0, c1, c2, c3, side };
}
const v = (r, start, sha = r.c3) => M.verifyHistoricalStart({ git: r.git, sha, start });

test('CS-1 positive: the last first-parent commit strictly before 2026-12-26T00:00Z is accepted', () => { const r = repo(); assert.doesNotThrow(() => v(r, r.c1)); });
test('CS-2 negative: an earlier commit (late/early chosen) is refused', () => { const r = repo(); assert.throws(() => v(r, r.c0), M.IncompleteData); });
test('CS-3 negative: a commit at or after the cutoff is refused (boundary: exactly 00:00:00Z is not before)', () => { const r = repo(); assert.throws(() => v(r, r.c2), M.IncompleteData); assert.throws(() => v(r, r.c3), M.IncompleteData); });
test('CS-4 negative: a side-line commit (not an ancestor of the candidate) is refused', () => { const r = repo(); assert.throws(() => v(r, r.side), /ancestor/); });
test('CS-5 negative: unknown or malformed start is refused', () => { const r = repo(); assert.throws(() => v(r, 'e'.repeat(40)), M.IncompleteData); assert.throws(() => v(r, 'abc'), M.IncompleteData); });
test('CS-6 wiring: collect() verifies every declared pin before any gh call; a pin without a local clone is refused', () => {
  const r = repo(); const heads = Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.c3])); const starts = Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.c1]));
  const declared = { repos: Object.fromEntries(M.REPO_KEYS.map((k) => [k, { historicalStart: r.c1 }])) };
  const noGh = () => { throw new Error('GH CALLED'); };
  assert.throws(() => M.collect({ heads, starts, declared, gitRuns: Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.git])) , controls: [] }, noGh), /GH CALLED/); // all pins verify, collection proceeds to gh
  assert.throws(() => M.collect({ heads, starts: { ...starts, marketplace: r.c0 }, declared: { repos: { ...declared.repos, marketplace: { historicalStart: r.c0 } } }, gitRuns: Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.git])), controls: [] }, noGh), M.IncompleteData); // bad pin stops before gh
  assert.throws(() => M.collect({ heads, starts, declared, gitRuns: {}, controls: [] }, noGh), /needs a local clone/); // pin but no clone: fail closed
  assert.throws(() => M.collect({ heads, starts: { ...starts, clinic: r.c0 }, declared, gitRuns: Object.fromEntries(M.REPO_KEYS.map((k) => [k, r.git])), controls: [] }, noGh), M.IncompleteData); // starts differ from the declared pin
});
