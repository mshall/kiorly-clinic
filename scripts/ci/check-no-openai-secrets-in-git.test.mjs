// Q-081: scripts/check-no-openai-secrets-in-git.sh must detect provider-key shapes in tracked files and fail closed when
// its search cannot run. Fixtures are throwaway git repos; every key-shaped value is assembled at runtime and obviously fake.
// ci-required's aggregate self-test checks out only scripts/ci (sparse); the script lives in scripts/. Full-checkout jobs
// (CI test / static) run every case; the sparse aggregate job skips them cleanly via the repo's sparse-skip idiom.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, chmodSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'check-no-openai-secrets-in-git.sh');
const SPARSE_OK = existsSync(SCRIPT);

const SK = ['s', 'k'].join('');
const ENV = ['OPENAI', 'API', 'KEY'].join('_');
const FAKE = 'FAKEq081FAKE';
const envKey = () => [SK, '-', FAKE.repeat(3)].join('');
const projKey = () => [SK, '-proj-', FAKE.repeat(3)].join('');
const antKey = () => [SK, '-ant-', 'api03-', FAKE.repeat(3)].join('');
const placeholder = () => [SK, '-your-key-here'].join('');

function which(bin) {
  const r = spawnSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${bin} not found on PATH`);
  return r.stdout.trim();
}

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed (${r.status}): ${r.stderr}`);
}

function fixtureRepo(t, files = {}) {
  const work = mkdtempSync(join(tmpdir(), 'q081-repo-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  git(work, ['init', '-q']);
  git(work, ['config', 'user.email', 'q081@example.test']);
  git(work, ['config', 'user.name', 'Q081 Test']);
  git(work, ['config', 'commit.gpgsign', 'false']);
  // The script under test stays untracked so only the fixture files are scanned.
  mkdirSync(join(work, 'scripts'), { recursive: true });
  copyFileSync(SCRIPT, join(work, 'scripts', 'check-no-openai-secrets-in-git.sh'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(work, name)), { recursive: true });
    writeFileSync(join(work, name), text);
    git(work, ['add', '--', name]);
  }
  if (Object.keys(files).length > 0) git(work, ['commit', '-q', '-m', 'fixture']);
  return work;
}

function run(work, env = {}) {
  const r = spawnSync(which('bash'), [join(work, 'scripts', 'check-no-openai-secrets-in-git.sh')], {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function assertNoLeak(out, secret) {
  assert.ok(!out.includes(secret), 'output must not contain the full key value');
  for (let i = 8; i + 12 <= secret.length; i += 6) {
    assert.ok(!out.includes(secret.slice(i, i + 12)), 'output must not contain a long contiguous key fragment');
  }
}

function shimDir(t, scripts) {
  const dir = mkdtempSync(join(tmpdir(), 'q081-shim-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(scripts)) {
    writeFileSync(join(dir, name), body);
    chmodSync(join(dir, name), 0o755);
  }
  return dir;
}

describe('check-no-openai-secrets-in-git.sh (Q-081)', { skip: !SPARSE_OK && 'script outside sparse scripts/ci checkout' }, () => {
  it('flags an OPENAI_API_KEY assignment and masks the value', (t) => {
    const key = envKey();
    const work = fixtureRepo(t, { 'config/app.env': `# fixture\n${ENV}=${key}\n` });
    const r = run(work);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /config\/app\.env:2/);
    assert.match(r.out, /openai-env-assignment/);
    assertNoLeak(r.out, key);
  });

  it('flags an assignment with spaces around the equals sign', (t) => {
    const work = fixtureRepo(t, { 'a.md': `x ${ENV} = ${envKey()} y\n` });
    assert.equal(run(work).status, 1);
  });

  it('flags a bare OpenAI project key', (t) => {
    const key = projKey();
    const work = fixtureRepo(t, { 'src/client.ts': `const k = "${key}";\n` });
    const r = run(work);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /src\/client\.ts:1/);
    assert.match(r.out, /openai-project-key/);
    assertNoLeak(r.out, key);
  });

  it('flags an Anthropic key', (t) => {
    const key = antKey();
    const work = fixtureRepo(t, { 'notes/run.md': `line one\nline two\nkey: ${key}\n` });
    const r = run(work);
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /notes\/run\.md:3/);
    assert.match(r.out, /anthropic-api-key/);
    assertNoLeak(r.out, key);
  });

  it('accepts the documented placeholder', (t) => {
    const work = fixtureRepo(t, { 'Docs/setup.md': `${ENV}=${placeholder()}\n${ENV} = ${placeholder()}\n` });
    const r = run(work);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /^OK/m);
  });

  it('still flags a real key on the same line as the placeholder', (t) => {
    const work = fixtureRepo(t, { 'mixed.env': `${ENV}=${placeholder()} ${ENV}=${envKey()}\n` });
    assert.equal(run(work).status, 1);
  });

  it('passes a clean repo and a repo with no tracked files', (t) => {
    assert.equal(run(fixtureRepo(t, { 'README.md': 'nothing to see\n' })).status, 0);
    assert.equal(run(fixtureRepo(t)).status, 0);
  });

  it('scans tracked files only', (t) => {
    const work = fixtureRepo(t, { 'README.md': 'clean\n' });
    writeFileSync(join(work, 'untracked.env'), `${ENV}=${envKey()}\n`);
    assert.equal(run(work).status, 0);
  });

  it('fails closed when the search itself errors', (t) => {
    const realGit = which('git');
    const work = fixtureRepo(t, { 'README.md': 'clean\n' });
    for (const code of [2, 128]) {
      const shim = shimDir(t, {
        git: `#!/bin/sh\nfor a in "$@"; do [ "$a" = grep ] && { echo "shim: forced grep failure" >&2; exit ${code}; }; done\nexec "${realGit}" "$@"\n`,
      });
      const r = run(work, { PATH: `${shim}:${process.env.PATH}` });
      assert.notEqual(r.status, 0, `grep exit ${code} must not read as clean: ${r.out}`);
      assert.doesNotMatch(r.out, /^OK/m);
    }
  });

  it('fails closed when git is not on PATH', (t) => {
    const work = fixtureRepo(t, { 'README.md': 'clean\n' });
    const bin = shimDir(t, {});
    symlinkSync(which('dirname'), join(bin, 'dirname'));
    const r = run(work, { PATH: bin });
    assert.notEqual(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /^OK/m);
  });
});
