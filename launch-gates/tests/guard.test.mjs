import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { decide } from '../launch-guard.mjs';
import { goodManifest, NOW } from './fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const policy = JSON.parse(readFileSync(join(HERE, '..', 'guard-policy.json'), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'lgg-'));
const write = (name, m) => { const p = join(dir, name); writeFileSync(p, JSON.stringify(m)); return p; };
const SHA = '0'.repeat(40);
const approvedManifest = () => { const m = goodManifest(); m.founderApproval = { approved: true, approvedBy: 'founder', approvedAtUtc: NOW, expiresAtUtc: '2026-12-21T00:00:00Z', candidateId: m.candidate.id, targets: ['tofu-prod'], repoShas: { 'kiorly-clinic': SHA } }; return m; };
const d = (o) => decide({ policy, now: NOW, ...o });

test('TEST allow-list: kx-test resources are allowed without a manifest', async () => {
  const r = await d({ target: 'kx-test:pharmacy', repo: 'kiorly-pharmacy', resources: ['990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test', 'kx-test-site-kiorly-pharmacies-990597228737'], manifestSrc: '/nonexistent' });
  assert.equal(r.allowed, true);
});
test('TEST allow-list: the synthetic Demo stack is allowed, the pilot stack name is not', async () => {
  assert.equal((await d({ target: 'clinic-demo-test', repo: 'kiorly-clinic', resources: ['kiorly-clinics-management-demo'] })).allowed, true);
  assert.equal((await d({ target: 'clinic-demo-test', repo: 'kiorly-clinic', resources: ['kiorly-clinics-management'] })).allowed, false);
});
test('NEGATIVE TEST target pointed at a production-looking or non-test resource is refused', async () => {
  for (const res of ['kx-prod-site-bucket', 'kx-test-live-bucket', 'prod-kx-test', 'some-other-bucket']) {
    assert.equal((await d({ target: 'kx-test:lab', repo: 'kiorly-lab', resources: [res] })).allowed, false, res);
  }
  assert.equal((await d({ target: 'kx-test:lab', repo: 'kiorly-lab', resources: [] })).allowed, false, 'resources are mandatory');
});
test('NEGATIVE a repo that is not registered for the TEST target is refused', async () => {
  assert.equal((await d({ target: 'kx-test:lab', repo: 'kiorly-dental', resources: ['kx-test'] })).allowed, false);
});
test('TEST allow-list: provider-sites snapshot image goes to the kx-test registry only, from its own repo only', async () => {
  const ecr = '990597228737.dkr.ecr.eu-central-1.amazonaws.com/kx-test';
  assert.equal((await d({ target: 'kx-test:provider-sites', repo: 'kiorly-provider-sites', resources: [ecr], manifestSrc: '/nonexistent' })).allowed, true);
  assert.equal((await d({ target: 'kx-test:provider-sites', repo: 'kiorly-provider-services', resources: [ecr] })).allowed, false, 'another repo may not use the target');
  assert.equal((await d({ target: 'kx-test:provider-sites', repo: 'kiorly-provider-sites', resources: ['kx-prod-site-bucket'] })).allowed, false, 'a non-test resource is refused');
});
test('NEGATIVE unknown and gated targets are refused when the manifest is not ELIGIBLE (current real manifest)', async () => {
  const real = join(HERE, '..', 'launch-manifest.json');
  for (const target of ['clinic-live-pilot', 'tofu-prod', 'tofu-staging', 'package-publish', 'made-up-target', '']) {
    const r = await d({ target, repo: 'kiorly-clinic', sha: SHA, manifestSrc: real });
    assert.equal(r.allowed, false, target);
  }
});
test('NEGATIVE unreadable or unreachable manifest fails closed', async () => {
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: join(dir, 'missing.json') })).allowed, false);
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: 'https://127.0.0.1:9/none.json' })).allowed, false);
});
test('NEGATIVE evaluator NO_GO refuses even with a recorded founder approval', async () => {
  const m = approvedManifest(); m.gates[0].status = 'FAIL';
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('a.json', m) })).allowed, false);
});
test('ELIGIBLE alone is not enough: no approval, wrong target, wrong sha, expired approval, other candidate', async () => {
  const none = goodManifest();
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('n.json', none) })).allowed, false);
  const tgt = approvedManifest(); tgt.founderApproval.targets = ['tofu-staging'];
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('t.json', tgt) })).allowed, false);
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: 'a'.repeat(40), manifestSrc: write('s.json', approvedManifest()) })).allowed, false);
  const exp = approvedManifest(); exp.founderApproval.expiresAtUtc = '2026-12-20T11:00:00Z';
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('e.json', exp) })).allowed, false);
  const cand = approvedManifest(); cand.founderApproval.candidateId = 'other';
  assert.equal((await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('c.json', cand) })).allowed, false);
});
test('control: eligible evaluator verdict plus a matching, unexpired approval for this exact target/repo/sha is the ONLY way through', async () => {
  const r = await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: write('ok.json', approvedManifest()) });
  assert.equal(r.allowed, true); assert.equal(r.mode, 'GATED_APPROVED');
});
test('there is no override: LAUNCH_GUARD_* variables are ignored and reported', async () => {
  const r = await d({ target: 'tofu-prod', repo: 'kiorly-clinic', sha: SHA, manifestSrc: join(HERE, '..', 'launch-manifest.json'), env: { LAUNCH_GUARD_OVERRIDE: '1', LAUNCH_GUARD_DISABLE: 'true' } });
  assert.equal(r.allowed, false); assert.equal(r.notes.length, 2);
});
test('CLI: exits 1 for the live-pilot target against the real manifest and 0 for an allow-listed TEST target', () => {
  const g = join(HERE, '..', 'launch-guard.mjs'), real = join(HERE, '..', 'launch-manifest.json');
  const refused = spawnSync('node', [g, '--target', 'clinic-live-pilot', '--repo', 'kiorly-clinic', '--sha', SHA, '--manifest', real], { encoding: 'utf8', env: { ...process.env, LAUNCH_GUARD_OVERRIDE: '1' } });
  assert.equal(refused.status, 1); assert.match(refused.stdout, /REFUSED/);
  const ok = spawnSync('node', [g, '--target', 'kx-test:platform', '--repo', 'kiorly-marketplace', '--resources', 'kx-test-site-x-990597228737'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout);
  assert.equal(spawnSync('node', [g, '--target', 'tofu-prod'], { encoding: 'utf8' }).status, 1, 'missing --repo');
  assert.equal(spawnSync('node', [g, '--target', 'kx-test:lab', '--repo', 'kiorly-lab', '--resources', 'kx-test', '--policy', join(dir, 'nope.json')], { encoding: 'utf8' }).status, 2, 'missing policy');
});

test('guard run through a symlinked directory still decides (never a silent exit 0)', async () => {
  const { symlinkSync, mkdtempSync: mk, realpathSync: rp } = await import('node:fs');
  const dir = mk(join(rp(tmpdir()), 'lg-link-')); const link = join(dir, 'link');
  symlinkSync(dirname(fileURLToPath(import.meta.url)).replace(/tests$/, ''), link);
  const r = spawnSync('node', [join(link, 'launch-guard.mjs'), '--target', 'tofu-prod', '--repo', 'kiorly-clinic', '--sha', 'x', '--manifest', join(dir, 'missing.json')], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /LAUNCH BLOCK: REFUSED/);
});
