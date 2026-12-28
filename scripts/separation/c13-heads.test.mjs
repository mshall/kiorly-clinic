import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildHeads, parseSpec, main, gitResolve, row13Repos } from './c13-heads.mjs';

const REPOS = ['clinic', 'marketplace', 'provider-services'];
const A = 'a1'.repeat(20); const B = 'b2'.repeat(20); const C = 'c3'.repeat(20);
const fake = (map) => (dir, ref) => map[`${dir}:${ref}`] ?? null;
const specs = () => [{ repo: 'clinic', dir: 'c', ref: 'x' }, { repo: 'marketplace', dir: 'm', ref: 'x' }, { repo: 'provider-services', dir: 'p', ref: 'x' }];
const map = { 'c:x': A, 'm:x': B, 'p:x': C };

test('resolves every row 13 repo, in manifest order', () => {
  const r = buildHeads(specs(), REPOS, fake(map));
  assert.deepEqual(r, { ok: true, heads: { clinic: A, marketplace: B, 'provider-services': C } });
});

test('fail closed: missing repo, unknown repo, duplicate, unresolved ref, placeholder sha, short sha', () => {
  const codes = (s, m) => buildHeads(s, REPOS, fake(m)).refusals?.map((x) => x.code) ?? [];
  assert.ok(codes(specs().slice(0, 2), map).includes('REPO_MISSING'));
  assert.ok(codes([...specs(), { repo: 'backend-components', dir: 'b', ref: 'x' }], map).includes('UNKNOWN_REPO'));
  assert.ok(codes([...specs(), specs()[0]], map).includes('DUPLICATE_REPO'));
  assert.ok(codes(specs(), { ...map, 'm:x': null }).includes('REF_UNRESOLVED'));
  assert.ok(codes(specs(), { ...map, 'm:x': 'f'.repeat(40) }).includes('REF_UNRESOLVED'));
  assert.ok(codes(specs(), { ...map, 'm:x': 'abc123' }).includes('REF_UNRESOLVED'));
});

test('parseSpec', () => {
  assert.deepEqual(parseSpec('clinic=/a/b:origin/main'), { repo: 'clinic', dir: '/a/b', ref: 'origin/main' });
  assert.equal(parseSpec('clinic'), null);
});

test('CLI writes once, never overwrites, writes nothing on refusal, rejects bad usage', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13h-'));
  const out = join(dir, 'heads.json');
  const io = { out: () => {}, err: () => {} };
  const argv = ['--spec', 'clinic=c:x', '--spec', 'marketplace=m:x', '--spec', 'provider-services=p:x', '--out', out];
  assert.equal(main(argv.slice(0, 4).concat(['--out', out]), io, fake(map)), 1);
  assert.equal(existsSync(out), false);
  assert.equal(main(argv, io, fake(map)), 0);
  assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')), { clinic: A, marketplace: B, 'provider-services': C });
  assert.equal(main(argv, io, fake(map)), 1);
  assert.equal(main([], io), 2);
  assert.equal(main(['--bogus', 'x'], io), 2);
  assert.equal(main(['--spec', 'nope', '--out', out], io), 2);
});

test('real git refs: resolves HEAD of a scratch repo, refuses a missing ref and an option-looking ref', () => {
  const dir = mkdtempSync(join(tmpdir(), 'c13g-'));
  const g = (...a) => spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  g('init', '-q'); writeFileSync(join(dir, 'f'), '1');
  g('add', 'f'); g('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x');
  assert.match(gitResolve(dir, 'HEAD'), /^[0-9a-f]{40}$/);
  assert.equal(gitResolve(dir, 'no-such-ref'), null);
  assert.equal(gitResolve(dir, '--all'), null);
});

test('row13Repos reads the real manifest', () => {
  const m = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(row13Repos(m), REPOS);
});
