import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { analyse, triggersOf } from '../tools/audit-deploy-paths.mjs';
import { fingerprints } from '../tools/fingerprint.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEPLOY = `name: x\non:\n  workflow_dispatch:\n  # push:\n  #   branches: [main]\njobs:\n  d:\n    steps:\n      - uses: aws-actions/configure-aws-credentials@v6\n`;

test('audit: commented-out triggers do not count; live triggers do', () => {
  assert.deepEqual(triggersOf(DEPLOY), ['workflow_dispatch']);
  assert.deepEqual(triggersOf(`on:\n  push:\n    branches: [main]\n  workflow_dispatch:\n`), ['push', 'workflow_dispatch']);
});
test('audit: an unguarded deploy-capable workflow is a RISK, a guarded one is not', () => {
  assert.ok(analyse('r', 'a.yml', DEPLOY).problems.length > 0);
  assert.equal(analyse('r', 'a.yml', DEPLOY.replace('      - uses: aws', '      - run: node x/launch-guard.mjs --target t\n      - uses: aws')).problems.length, 0);
});
test('audit: an automatic push trigger on a non-TEST deploy is flagged even when guarded', () => {
  const y = `on:\n  push:\n    branches: [main]\njobs:\n  d:\n    steps:\n      - run: node launch-guard.mjs\n      - uses: aws-actions/configure-aws-credentials@v6\n`;
  assert.ok(analyse('r', 'p.yml', y).problems.some((p) => /automatic trigger/.test(p)));
});
test('audit: comment lines and paths filters are not mistaken for deploy steps', () => {
  const y = `on:\n  pull_request:\n    paths:\n      - "scripts/cicd-deploy.sh"\n# aws-actions/configure-aws-credentials\njobs:\n  s:\n    steps:\n      - run: npm run synth\n`;
  assert.equal(analyse('r', 's.yml', y).deployCapable, false);
});
test('audit CLI: exits 1 when a directory of workflows has an unguarded deploy path', () => {
  const root = mkdtempSync(join(tmpdir(), 'aud-')); mkdirSync(join(root, 'repoA'));
  writeFileSync(join(root, 'repoA', 'deploy.yml'), DEPLOY);
  const r = spawnSync('node', [join(HERE, '..', 'tools', 'audit-deploy-paths.mjs'), '--dir', root, '--repos', 'repoA'], { encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stdout, /RISK repoA\/deploy.yml/);
  writeFileSync(join(root, 'repoA', 'deploy.yml'), DEPLOY.replace('      - uses: aws', '      - run: node s/launch-guard.mjs\n      - uses: aws'));
  assert.equal(spawnSync('node', [join(HERE, '..', 'tools', 'audit-deploy-paths.mjs'), '--dir', root, '--repos', 'repoA']).status, 0);
});
test('fingerprint: changes when a migration, flag registry, config or workflow file changes; stable otherwise', () => {
  const repo = mkdtempSync(join(tmpdir(), 'fp-')); const git = (...a) => spawnSync('git', ['-C', repo, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { encoding: 'utf8' });
  git('init', '-q'); mkdirSync(join(repo, 'prisma/migrations/1'), { recursive: true }); mkdirSync(join(repo, '.github/workflows'), { recursive: true });
  writeFileSync(join(repo, 'prisma/migrations/1/m.sql'), 'select 1;'); writeFileSync(join(repo, '.github/workflows/d.yml'), 'a'); writeFileSync(join(repo, 'README.md'), 'x');
  git('add', '.'); git('commit', '-qm', 'one'); const a = git('rev-parse', 'HEAD').stdout.trim();
  writeFileSync(join(repo, 'README.md'), 'y'); git('commit', '-qam', 'doc'); const b = git('rev-parse', 'HEAD').stdout.trim();
  writeFileSync(join(repo, 'prisma/migrations/1/m.sql'), 'select 2;'); git('commit', '-qam', 'mig'); const c = git('rev-parse', 'HEAD').stdout.trim();
  const fa = fingerprints([{ name: 'r', dir: repo, sha: a }]), fb = fingerprints([{ name: 'r', dir: repo, sha: b }]), fc = fingerprints([{ name: 'r', dir: repo, sha: c }]);
  assert.deepEqual(fa, fb, 'README change must not stale anything'); assert.notEqual(fa.migrations, fc.migrations); assert.equal(fa.infrastructure, fc.infrastructure);
});

test('audit: a docker build that never pushes and has no credentials is CI, a build with an input-driven push is deploy-capable', () => {
  const ci = 'on:\n  push:\n    branches: [main]\njobs:\n  image:\n    steps:\n      - uses: docker/build-push-action@v6\n        with:\n          push: false\n';
  assert.equal(analyse('r', 'ci.yml', ci).deployCapable, false);
  const dep = ci.replace('push: false', 'push: ${{ inputs.push }}');
  assert.equal(analyse('r', 'd.yml', dep).deployCapable, true);
  assert.equal(analyse('r', 'e.yml', ci + '      - uses: aws-actions/configure-aws-credentials@v6\n').deployCapable, true);
});

test('audit: a routine-LIVE release workflow must never have an automatic trigger, even though it mentions kx-test for its TEST evidence', () => {
  const live = (on) => `${on}\njobs:\n  release:\n    steps:\n      - run: node workspace/scripts/launch-block/live-evidence.mjs collect --test-environment kx-test\n      - run: node workspace/scripts/launch-block/launch-guard.mjs --target "$TARGET" --phase preflight\n      - uses: aws-actions/configure-aws-credentials@v6\n`;
  const ok = analyse('r', 'live-release.yml', live('on:\n  workflow_dispatch:\n  workflow_call:'));
  assert.equal(ok.deployCapable, true); assert.deepEqual(ok.problems, []);
  for (const trig of ['on:\n  push:\n    branches: [main]', 'on:\n  schedule:\n    - cron: "0 3 * * *"', 'on:\n  workflow_run:\n    workflows: [CI]']) {
    assert.ok(analyse('r', 'live-release.yml', live(trig)).problems.some((p) => /automatic trigger/.test(p)), trig);
  }
  const noGuard = live('on:\n  workflow_dispatch:').replace('launch-guard.mjs', 'something.mjs');
  assert.ok(analyse('r', 'live-release.yml', noGuard).problems.some((p) => /without launch guard/.test(p)));
});
