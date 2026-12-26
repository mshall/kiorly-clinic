// W636: reproduces the W599/W626 failure (a worktree whose shared core.hooksPath points to a dispatcher that chains to the STALE shared main checkout's
// hook, so `git push origin HEAD:main` of code is not guarded) and proves scripts/ci/ensure-hooks.sh fixes it. Real git, real hook, real guard,
// a bare LOCAL remote in a temp dir. Never touches GitHub, the real repo config or ~/.cursor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, chmodSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
delete ENV.CI; delete ENV.ENSURE_HOOKS_SKIP;
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: ENV });
const run = (cwd, cmd, args = [], env = {}) => spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...ENV, ...env } });
const put = (root, rel, text, mode) => { const p = join(root, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); if (mode) chmodSync(p, mode); };

// Fixture: bare origin; `shared` = the never-edited main checkout, STALE (old hook, no guard); origin/main then moves on and gets the guard + this script.
// Cursor-style dispatcher dir: shared config core.hooksPath -> dispatcher, which chains to the ABSOLUTE path shared/.githooks (the real failure).
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'w636-'));
  const origin = join(root, 'origin.git'); const shared = join(root, 'shared'); const seed = join(root, 'seed'); const disp = join(root, 'dispatcher');
  git(root, 'init', '-q', '--bare', '-b', 'main', origin);
  git(root, 'clone', '-q', origin, seed);
  put(seed, '.githooks/pre-push', '#!/usr/bin/env bash\necho "old hook: no guard" >&2\nexit 0\n', 0o755);
  put(seed, 'README.md', '# x\n');
  git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'old'); git(seed, 'push', '-q', 'origin', 'main');
  git(root, 'clone', '-q', origin, shared); // stale main checkout
  copyFileSync(join(REPO_ROOT, '.githooks/pre-push'), join(seed, '.githooks/pre-push')); chmodSync(join(seed, '.githooks/pre-push'), 0o755);
  mkdirSync(join(seed, 'scripts/ci'), { recursive: true });
  for (const f of ['main-push-guard.sh', 'ensure-hooks.sh']) { copyFileSync(join(REPO_ROOT, 'scripts/ci', f), join(seed, 'scripts/ci', f)); }
  git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'guard'); git(seed, 'push', '-q', 'origin', 'main');
  mkdirSync(disp); // dispatcher mimics ~/.cursor/agent-hooks: runs "<original hooks path>/<hook>" with stdin passed through
  put(disp, '.dispatcher', `#!/bin/bash\nset -e\nD="$(cd "$(dirname "$0")" && pwd)"; N="$(basename "$0")"; IN="$(cat)"\nO="$(cat "$D/.cursor-original-hooks-path")"\n[ -x "$O/$N" ] && printf '%s\\n' "$IN" | "$O/$N" "$@"\nexit 0\n`, 0o755);
  symlinkSync('.dispatcher', join(disp, 'pre-push'));
  writeFileSync(join(disp, '.cursor-original-hooks-path'), join(shared, '.githooks'));
  git(shared, 'config', 'core.hooksPath', disp); git(shared, 'config', 'extensions.worktreeConfig', 'true');
  return { root, origin, shared, disp, addWt: (name) => { git(shared, 'fetch', '-q', 'origin'); const wt = join(root, name); git(shared, 'worktree', 'add', '-q', '-b', `agent/${name}`, wt, 'origin/main'); return wt; } };
}
const commit = (wt, file, text, msg) => { put(wt, file, text); git(wt, 'add', '-A'); git(wt, 'commit', '-q', '-m', msg); };
const push = (wt, ...refspec) => run(wt, 'git', ['push', ...refspec]);

test('REPRO: worktree under the dispatcher pushes a CODE commit HEAD:main unguarded (the W599/W626 failure)', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  assert.equal(git(wt, 'config', '--get', 'core.hooksPath').trim(), f.disp); // hooksPath IS set, to the dispatcher
  commit(wt, 'apps/api/x.ts', 'export {}\n', 'feat: code');
  const r = push(wt, 'origin', 'HEAD:main');
  assert.equal(r.status, 0, r.stderr); // not refused
  assert.match(r.stderr, /old hook: no guard/); // the stale shared hook ran, not the guard
  assert.doesNotMatch(r.stderr, /REFUSED/);
});

test('FIX: ensure-hooks.sh once from any worktree blocks code HEAD:main in old and NEW worktrees; docs-only and feature pushes still pass', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  const chk0 = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  assert.equal(chk0.status, 1, 'before the fix, --check reports the dispatcher as the effective hooksPath');
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']);
  assert.equal(fix.status, 0, fix.stderr);
  assert.match(fix.stdout, /-> '\.githooks'/);
  assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').trim(), '.githooks'); // shared config, one value for all
  const wt2 = f.addWt('wt2'); // created AFTER the fix: nothing manual
  for (const w of [wt, wt2]) {
    git(w, 'fetch', '-q', 'origin'); git(w, 'reset', '-q', '--hard', 'origin/main');
    commit(w, 'apps/api/y.ts', 'export {}\n', 'feat: code');
    const r = push(w, 'origin', 'HEAD:main');
    assert.notEqual(r.status, 0); assert.match(r.stderr, /pre-push REFUSED: code commit\(s\) to main/);
    const feat = push(w, 'origin', 'HEAD:refs/heads/agent/feature-' + w.slice(-3)); assert.equal(feat.status, 0, feat.stderr);
    git(w, 'reset', '-q', '--hard', 'origin/main');
    commit(w, `_docs/agent-mailbox/${w.slice(-3)}.md`, 'hi\n', 'docs(mailbox): hi [skip ci]');
    const d = push(w, 'origin', 'HEAD:main'); assert.equal(d.status, 0, d.stderr); assert.match(d.stderr, /docs-only push to main/);
    git(w, 'fetch', '-q', 'origin');
  }
  assert.equal(run(wt2, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']).status, 0);
  const again = run(wt2, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']); assert.equal(again.status, 0); assert.equal(again.stdout, ''); // idempotent
});

test('--check exits 1 when a per-worktree override (extensions.worktreeConfig) beats the shared value; fix mode repairs it', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']);
  git(wt, 'config', '--worktree', 'core.hooksPath', f.disp);
  const chk = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  assert.equal(chk.status, 1); assert.match(chk.stderr, /PROBLEM .*effective core\.hooksPath is/);
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr); assert.match(fix.stdout, /worktree override repaired/);
  commit(wt, 'apps/api/z.ts', 'export {}\n', 'feat: code');
  assert.notEqual(push(wt, 'origin', 'HEAD:main').status, 0);
});

test('--check exits 1 when the shared value is something else (dispatcher via absolute path) and changes nothing', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  const chk = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  // The dispatcher points at an absolute dir, so effective value != '.githooks'.
  assert.equal(chk.status, 1, 'check must fail while the dispatcher is the effective hooksPath');
  assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').trim(), f.disp); // unchanged
});

test('no-ops: outside a git work tree, with CI=true, with ENSURE_HOOKS_SKIP=1; bad flag exits 2; the guard file is untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'w636-nogit-'));
  const s = join(REPO_ROOT, 'scripts/ci/ensure-hooks.sh');
  assert.equal(run(dir, 'bash', [s]).status, 0);
  const f = fixture(); const wt = f.addWt('wt1');
  assert.equal(run(wt, 'bash', ['scripts/ci/ensure-hooks.sh'], { CI: 'true' }).status, 0);
  assert.equal(run(wt, 'bash', ['scripts/ci/ensure-hooks.sh'], { ENSURE_HOOKS_SKIP: '1' }).status, 0);
  assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').trim(), f.disp); // neither changed anything
  assert.equal(run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--nope']).status, 2);
  assert.ok(existsSync(join(REPO_ROOT, 'scripts/ci/main-push-guard.sh')));
});
