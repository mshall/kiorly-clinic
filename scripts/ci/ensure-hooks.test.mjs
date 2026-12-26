// W636: reproduces the W599/W626 failure (a worktree whose shared core.hooksPath points to a dispatcher that chains to the STALE shared main checkout's
// hook, so `git push origin HEAD:main` of code is not guarded) and proves scripts/ci/ensure-hooks.sh fixes it. Real git, real hook, real guard,
// a bare LOCAL remote in a temp dir. Never touches GitHub, the real repo config or ~/.cursor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { realpathSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, chmodSync, symlinkSync, existsSync, statSync } from 'node:fs';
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

// ---- W651 review fixes (PR 735 CHANGES_REQUESTED): restore text content, per-worktree override restore, quoting, non-executable hook ----
const restoreOf = (out) => { const m = /\(restore: (.*)\)\s*$/m.exec(out); assert.ok(m, `no restore text in: ${out}`); return m[1]; };
const NASTY = ["/x/it's", '/x/with space', '/x/$(touch PWNED)/b', "/x/`touch PWNED2`"];

test('shared overwrite prints the old value and a restore command that really restores it (quotes, spaces, $(...), backticks) without executing anything', () => {
  for (const old of NASTY) {
    const f = fixture(); const wt = f.addWt('wt1');
    git(f.shared, 'config', 'core.hooksPath', old);
    const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr);
    assert.ok(fix.stdout.includes('-> \'.githooks\''));
    const restore = restoreOf(fix.stdout);
    assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').trim(), '.githooks');
    const r = run(wt, 'bash', ['-c', restore]); assert.equal(r.status, 0, r.stderr);
    assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').replace(/\n$/, ''), old, `restore must give back ${old}`);
    assert.ok(!existsSync(join(wt, 'PWNED')) && !existsSync(join(wt, 'PWNED2')), 'restore text must not execute substitutions');
  }
});

test('shared overwrite when core.hooksPath was UNSET prints "<unset>" and restore is --unset (not an empty value)', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  git(f.shared, 'config', '--unset', 'core.hooksPath');
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr);
  assert.match(fix.stdout, /<unset> -> '\.githooks'/);
  const restore = restoreOf(fix.stdout);
  assert.match(restore, /--unset core\.hooksPath/); assert.doesNotMatch(restore, /core\.hooksPath ''/);
  assert.equal(run(wt, 'bash', ['-c', restore]).status, 0);
  const g = spawnSync('git', ['-C', f.shared, 'config', '--local', '--get', 'core.hooksPath'], { encoding: 'utf8', env: ENV });
  assert.equal(g.status, 1, 'restored to unset');
});

test('per-worktree override repair prints the old value and a restore command that gives it back (nasty values too)', () => {
  for (const old of [f0 => f0.disp, ...NASTY.map(v => () => v)]) {
    const f = fixture(); const wt = f.addWt('wt1');
    run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']);
    const oldVal = old(f);
    git(wt, 'config', '--worktree', 'core.hooksPath', oldVal);
    const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr);
    const line = fix.stdout.split('\n').find(l => /worktree override repaired/.test(l)); assert.ok(line, fix.stdout);
    assert.ok(line.includes(wt), 'names the worktree'); assert.ok(line.includes("'" + oldVal + "' -> "), 'prints the old value'); assert.ok(line.includes("-> '.githooks'"));
    assert.equal(git(wt, 'config', '--worktree', '--get', 'core.hooksPath').trim(), '.githooks');
    const r = run(wt, 'bash', ['-c', restoreOf(line)]); assert.equal(r.status, 0, r.stderr);
    assert.equal(git(wt, 'config', '--worktree', '--get', 'core.hooksPath').replace(/\n$/, ''), oldVal);
    assert.ok(!existsSync(join(wt, 'PWNED')) && !existsSync(join(wt, 'PWNED2')));
  }
});

test('--check leaves a per-worktree override untouched and prints no restore text', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']);
  git(wt, 'config', '--worktree', 'core.hooksPath', f.disp);
  const chk = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  assert.equal(chk.status, 1); assert.doesNotMatch(chk.stdout + chk.stderr, /restore:/);
  assert.equal(git(wt, 'config', '--worktree', '--get', 'core.hooksPath').trim(), f.disp);
});

test('non-executable .githooks/pre-push: --check reports a problem (exit 1) and changes nothing; fix mode makes it executable', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']);
  const hook = join(wt, '.githooks/pre-push'); chmodSync(hook, 0o644);
  const chk = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  assert.equal(chk.status, 1); assert.match(chk.stderr, /pre-push is not executable/);
  assert.equal(statSync(hook).mode & 0o111, 0, '--check must not chmod');
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr);
  assert.notEqual(statSync(hook).mode & 0o100, 0, 'fix mode makes the hook executable');
});

test('install-git-hooks.sh does not claim "Git hooks installed" when ensure-hooks did nothing (CI=true / ENSURE_HOOKS_SKIP=1) and claims it when it applied', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  copyFileSync(join(REPO_ROOT, 'scripts/install-git-hooks.sh'), join(wt, 'scripts/install-git-hooks.sh'));
  for (const env of [{ CI: 'true' }, { ENSURE_HOOKS_SKIP: '1' }]) {
    const r = run(wt, 'bash', ['scripts/install-git-hooks.sh'], env); assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /Git hooks installed/); assert.match(r.stdout, /skipped/i);
    assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath').trim(), f.disp);
  }
  const ok = run(wt, 'bash', ['scripts/install-git-hooks.sh']); assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Git hooks installed/);
});

// ───────── W678 follow-ups from the W677 review of PR 744 ─────────
test('W678 idempotency is not vacuous: a second NON-quiet run prints exactly one OK line and no change line (no "->", "repaired" or "restore:")', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  const first = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /-> '\.githooks'/); // the first run really changed something (so the second assertion compares against a non-empty baseline)
  const second = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(second.status, 0, second.stderr);
  const lines = second.stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 1, second.stdout); assert.match(lines[0], /^ensure-hooks: OK: \d+ worktree\(s\) run their own/);
  assert.doesNotMatch(second.stdout, /->|repaired|restore:/);
});

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
test('W678 --check flags a worktree whose .githooks/pre-push lacks main-push-guard as STALE (stderr, named, changes nothing); a worktree with the guard is not flagged; fix mode flags it too', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']);
  const before = git(f.shared, 'config', '--get', 'core.hooksPath');
  const chk = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']);
  assert.match(chk.stderr, new RegExp(`STALE ${esc(realpathSync(f.shared))}: \\.githooks/pre-push does not call main-push-guard`)); // the stale shared main checkout
  assert.doesNotMatch(chk.stderr, new RegExp(`STALE ${esc(realpathSync(wt))}:`)); // the up-to-date worktree is not flagged
  assert.equal(git(f.shared, 'config', '--get', 'core.hooksPath'), before); // --check changed nothing
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--quiet']); assert.match(fix.stderr, /STALE .*main-push-guard/);
  // once the stale checkout is brought up to date the flag disappears
  git(f.shared, 'pull', '-q', '--ff-only', 'origin', 'main');
  const chk2 = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh', '--check']); assert.equal(chk2.status, 0, chk2.stderr); assert.doesNotMatch(chk2.stderr, /STALE/);
});

test('W678 repair output says a Cursor dispatcher hook path is being replaced and how to restore it; a non-Cursor old value gets no such sentence; per-worktree overrides too', () => {
  const f = fixture(); const wt = f.addWt('wt1');
  const fix = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix.status, 0, fix.stderr);
  assert.match(fix.stdout, /NOTE: '.*' is a Cursor dispatcher hook path and it is being replaced by '\.githooks'/);
  assert.match(fix.stdout, /to put the dispatcher back run the restore command above/);
  assert.match(fix.stdout, /\(restore: git config --local core\.hooksPath /); // the restore command itself is on the change line just above
  // a worktree override that is the dispatcher again (Cursor re-pointed it): same sentence on repair
  git(wt, 'config', '--worktree', 'core.hooksPath', f.disp);
  const fix2 = run(wt, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.match(fix2.stdout, /worktree override repaired/); assert.match(fix2.stdout, /Cursor dispatcher hook path/);
  // a plain non-Cursor old value: repaired, no Cursor sentence
  const g = fixture(); git(g.shared, 'config', 'core.hooksPath', '/some/other/hooks'); const wt3 = g.addWt('wt1');
  const fix3 = run(wt3, 'bash', ['scripts/ci/ensure-hooks.sh']); assert.equal(fix3.status, 0, fix3.stderr);
  assert.match(fix3.stdout, /-> '\.githooks'/); assert.doesNotMatch(fix3.stdout, /Cursor/);
});
