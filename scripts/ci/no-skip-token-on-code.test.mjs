// W658: scripts/ci/no-skip-token-on-code.sh refuses a CI-skip token on a commit that touches code. Real git repos, the real script, and (when the
// full checkout is present) the real .githooks/commit-msg through a real `git commit`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'ci', 'no-skip-token-on-code.sh');
const HOOK = join(REPO_ROOT, '.githooks', 'commit-msg');
const HOOK_PRESENT = existsSync(HOOK);
const TOKEN = '[' + 'skip ci' + ']'; // never a literal in this file
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'w658-'));
  const git = (...a) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', env: ENV });
  git('init', '-q', '-b', 'main');
  const put = (rel, text = 'x\n') => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); git('add', '--', rel); };
  const check = (message) => { const f = join(dir, '.git', 'MSG'); writeFileSync(f, message); return spawnSync('bash', [SCRIPT, f], { cwd: dir, encoding: 'utf8', env: ENV }); };
  return { dir, git, put, check, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const refused = (r) => r.status === 1 && /REFUSED/.test(r.stderr);

test('code + token is refused, and the message names the cause and the remedy', () => {
  const r = repo(); try {
    r.put('apps/api/src/a.ts');
    const out = r.check(`feat: a ${TOKEN}\n`);
    assert.ok(refused(out), out.stderr);
    assert.match(out.stderr, /apps\/api\/src\/a\.ts/);
    assert.match(out.stderr, /Reword the message without the token/);
  } finally { r.done(); }
});
test('code + clean message passes', () => { const r = repo(); try { r.put('apps/api/src/a.ts'); assert.equal(r.check('feat: a\n').status, 0); } finally { r.done(); } });
test('docs-only (_docs/** and *.md) + token passes', () => {
  const r = repo(); try { r.put('_docs/x/y.txt'); r.put('README.md'); assert.equal(r.check(`docs: x ${TOKEN}\n`).status, 0); } finally { r.done(); }
});
test('docs mixed with one code path + token is refused', () => {
  const r = repo(); try { r.put('_docs/x.md'); r.put('scripts/a.sh'); assert.ok(refused(r.check(`mixed ${TOKEN}\n`))); } finally { r.done(); }
});
test('every token spelling the gate knows is refused on code', () => {
  const r = repo(); try {
    r.put('a.ts');
    for (const t of ['[skip ci]', '[CI SKIP]', '[skip actions]', '[actions skip]', '[no ci]', 'x\n\nskip-checks: true']) assert.ok(refused(r.check(`m ${t}\n`)), t);
  } finally { r.done(); }
});
test('a token on a `#` line is NOT ignored: git only strips comment lines when it opens an editor, `-m` and `-F` keep them (W719)', () => {
  const r = repo(); try {
    r.put('a.ts');
    // This replaced "a token only in a git comment line is ignored (git strips it)": that held for editor commits only (cleanup=strip).
    // With `-m`/`-F` (cleanup=whitespace) git stores the `#` line verbatim, so the token reaches the commit and suppresses CI on the head.
    for (const m of [`feat: a\n# ${TOKEN} from the template\n`, `fix\n\n# ${TOKEN}`, `feat: a\n   # ${TOKEN}\n`, `feat: a\n#${TOKEN}\n`, `# ${TOKEN}\nfeat: a\n`, 'x\n\nskip-checks: true\n# trailing comment\n']) {
      const out = r.check(m); assert.ok(refused(out), JSON.stringify(m)); assert.match(out.stderr, /Reword the message without the token/);
    }
    assert.equal(r.check('feat: a\n# Please enter the commit message for your changes.\n#\n').status, 0, 'a `#` line without a token is still fine');
  } finally { r.done(); }
});
test('a `#` line with the token on a docs-only commit still passes (docs may carry the token)', () => {
  const r = repo(); try { r.put('_docs/a.md'); assert.equal(r.check(`docs: a\n# ${TOKEN}\n`).status, 0); } finally { r.done(); }
});
test('a rename away from a code path to a docs path still counts as code (old name is checked)', () => {
  const r = repo(); try {
    r.put('lib/a.ts'); r.git('commit', '-q', '-m', 'base');
    r.git('mv', 'lib/a.ts', '_docs/a.md');
    assert.ok(refused(r.check(`move ${TOKEN}\n`)));
  } finally { r.done(); }
});
test('the first commit of a repository (no HEAD) is checked from the index', () => {
  const r = repo(); try { r.put('src/a.ts'); assert.ok(refused(r.check(`init ${TOKEN}\n`))); } finally { r.done(); }
});
test('a message-only amend of a code commit with the token is refused (empty staged diff, HEAD is code)', () => {
  const r = repo(); try { r.put('src/a.ts'); r.git('commit', '-q', '-m', 'code'); assert.ok(refused(r.check(`reworded ${TOKEN}\n`))); } finally { r.done(); }
});
test('an empty commit on top of docs stays allowed with the token', () => {
  const r = repo(); try { r.put('_docs/a.md'); r.git('commit', '-q', '-m', 'docs'); assert.equal(r.check(`docs ${TOKEN}\n`).status, 0); } finally { r.done(); }
});
test('--commit inspects an existing commit: code + token refused, docs + token and clean code pass', () => {
  const r = repo(); try {
    r.put('a.ts'); r.git('commit', '-q', '-m', `bad ${TOKEN}`);
    r.put('b.ts'); r.git('commit', '-q', '-m', 'good');
    r.put('_docs/c.md'); r.git('commit', '-q', '-m', `docs ${TOKEN}`);
    const run = (rev) => spawnSync('bash', [SCRIPT, '--commit', rev], { cwd: r.dir, encoding: 'utf8', env: ENV });
    assert.ok(refused(run('HEAD~2')));
    assert.equal(run('HEAD~1').status, 0);
    assert.equal(run('HEAD').status, 0);
  } finally { r.done(); }
});
test('fails closed: no argument, unreadable message file, bad rev, not a git repository', () => {
  const r = repo(); try {
    const run = (...a) => spawnSync('bash', [SCRIPT, ...a], { cwd: r.dir, encoding: 'utf8', env: ENV });
    assert.ok(refused(run()));
    assert.ok(refused(run(join(r.dir, 'missing'))));
    assert.ok(refused(run('--commit', 'nope')));
    const outside = mkdtempSync(join(tmpdir(), 'w658-nogit-'));
    try { assert.ok(refused(spawnSync('bash', [SCRIPT, join(r.dir, 'x')], { cwd: outside, encoding: 'utf8', env: { ...ENV, GIT_CEILING_DIRECTORIES: tmpdir() } }))); } finally { rmSync(outside, { recursive: true, force: true }); }
  } finally { r.done(); }
});

test('fails closed when the staged paths cannot be read (corrupt index), even though the message carries the token', () => {
  const r = repo(); try {
    r.put('_docs/a.md');
    writeFileSync(join(r.dir, '.git', 'index'), 'not a git index');
    const out = r.check(`docs ${TOKEN}\n`);
    assert.ok(refused(out), out.stderr);
    assert.match(out.stderr, /cannot read the staged paths/);
  } finally { r.done(); }
});
test('a nested `_docs` folder or a `.md` look-alike is code, not docs (prefix and suffix rules are anchored)', () => {
  const r = repo(); try {
    r.put('apps/api/_docs/x.ts'); assert.ok(refused(r.check(`m ${TOKEN}\n`)), 'nested _docs/');
    r.git('reset', '-q'); r.put('notes.md.ts'); assert.ok(refused(r.check(`m ${TOKEN}\n`)), '.md.ts');
  } finally { r.done(); }
});

function hooked() {
  const r = repo();
  mkdirSync(join(r.dir, '.githooks'), { recursive: true });
  mkdirSync(join(r.dir, 'scripts', 'ci'), { recursive: true });
  copyFileSync(HOOK, join(r.dir, '.githooks', 'commit-msg')); chmodSync(join(r.dir, '.githooks', 'commit-msg'), 0o755);
  copyFileSync(SCRIPT, join(r.dir, 'scripts', 'ci', 'no-skip-token-on-code.sh'));
  r.git('config', 'core.hooksPath', '.githooks');
  const commit = (...a) => r.git('commit', ...a);
  return { ...r, commit };
}
test('hook: a real `git commit` with code + token is refused and nothing is committed; docs + token and clean code commit', { skip: !HOOK_PRESENT && 'real .githooks/commit-msg not in this sparse checkout' }, () => {
  const r = hooked(); try {
    r.put('src/a.ts'); r.put('_docs/n.md');
    const bad = r.commit('-q', '-m', `feat ${TOKEN}`);
    assert.equal(bad.status, 1); assert.match(bad.stderr, /REFUSED/);
    assert.notEqual(r.git('rev-parse', '-q', '--verify', 'HEAD').status, 0, 'no commit was created');
    assert.equal(r.commit('-q', '-m', 'feat: clean').status, 0);
    r.put('_docs/m.md'); assert.equal(r.commit('-q', '-m', `docs ${TOKEN}`).status, 0);
  } finally { r.done(); }
});
test('hook: `git commit --amend -m` adding the token to a code commit is refused (amend path detection)', { skip: !HOOK_PRESENT && 'real hook absent' }, () => {
  const r = hooked(); try {
    r.put('src/a.ts'); r.put('_docs/n.md'); assert.equal(r.commit('-q', '-m', 'feat: clean').status, 0);
    r.put('_docs/z.md'); // staged change is docs-only; the amended commit still has code
    const bad = r.commit('-q', '--amend', '-m', `feat ${TOKEN}`);
    assert.equal(bad.status, 1, bad.stderr);
  } finally { r.done(); }
});
test('hook: the hook fails closed when the script is missing', { skip: !HOOK_PRESENT && 'real hook absent' }, () => {
  const r = hooked(); try {
    rmSync(join(r.dir, 'scripts', 'ci', 'no-skip-token-on-code.sh'));
    r.put('_docs/a.md');
    const out = r.commit('-q', '-m', 'docs');
    assert.equal(out.status, 1); assert.match(out.stderr, /is missing/);
  } finally { r.done(); }
});
test('hook: --no-verify bypasses the client-side check (documented limit; the exact-head gate is the backstop)', { skip: !HOOK_PRESENT && 'real hook absent' }, () => {
  const r = hooked(); try { r.put('src/a.ts'); assert.equal(r.commit('-q', '--no-verify', '-m', `feat ${TOKEN}`).status, 0); } finally { r.done(); }
});
test('hook (W719): a real `git commit -m` and `git commit -F file` with the token on a `#` line are refused on code, nothing is committed', { skip: !HOOK_PRESENT && 'real hook absent' }, () => {
  const r = hooked(); try {
    r.put('src/a.ts');
    const viaM = r.commit('-q', '-m', `fix\n\n# ${TOKEN}`);
    assert.equal(viaM.status, 1, viaM.stderr); assert.match(viaM.stderr, /REFUSED/);
    const f = join(r.dir, 'msg.txt'); writeFileSync(f, `fix\n\n# ${TOKEN}\n`);
    const viaF = r.commit('-q', '-F', f);
    assert.equal(viaF.status, 1, viaF.stderr); assert.match(viaF.stderr, /REFUSED/);
    assert.notEqual(r.git('rev-parse', '-q', '--verify', 'HEAD').status, 0, 'no commit was created');
    assert.equal(r.commit('-q', '-m', 'fix\n\n# an ordinary comment').status, 0);
  } finally { r.done(); }
});
test('hook (W719): the same `#` token line on a docs-only `git commit -m` is allowed', { skip: !HOOK_PRESENT && 'real hook absent' }, () => {
  const r = hooked(); try { r.put('_docs/a.md'); assert.equal(r.commit('-q', '-m', `docs\n\n# ${TOKEN}`).status, 0); } finally { r.done(); }
});
