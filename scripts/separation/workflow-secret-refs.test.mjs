import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanWorkflowSecrets, judgeWorkflowSecrets, WF_EXIT } from './workflow-secret-refs.mjs';

// Synthetic names only. Closes the "GitHub workflow secrets" part of foreign-secret-audit NOT_PARSED (C02 task 5), additive, offline.
const CFG = {
  owners: ['clinic', 'marketplace', 'platform'],
  secretOwners: { MP_OWN_KEY: 'marketplace', PLAT_KEY: 'platform', CLINIC_KEY: 'clinic' },
  sharedSecrets: [{ name: 'PORT_PAIR', owners: ['platform', 'marketplace'], reason: 'fixture' }],
};
const wf = (body) => `name: x\non: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n        env:\n${body}\n`;

test('scan finds dot and bracket refs, ignores GITHUB_TOKEN, flags dynamic and inherit', () => {
  const r = scanWorkflowSecrets(wf('          A: ${{ secrets.MP_OWN_KEY }}\n          B: ${{ secrets[\'PLAT_KEY\'] }}\n          C: ${{ secrets.GITHUB_TOKEN }}'));
  assert.deepEqual(r.names, ['MP_OWN_KEY', 'PLAT_KEY']);
  assert.equal(r.unknown.length, 0);
  assert.ok(scanWorkflowSecrets(wf('          A: ${{ secrets[matrix.k] }}')).unknown.length > 0);
  assert.ok(scanWorkflowSecrets('jobs:\n  a:\n    uses: ./x.yml\n    secrets: inherit\n').unknown.length > 0);
});

test('own secret passes (exit 0)', () => {
  const r = judgeWorkflowSecrets(scanWorkflowSecrets(wf('          A: ${{ secrets.MP_OWN_KEY }}')), 'marketplace', CFG);
  assert.equal(r.exit, WF_EXIT.OK); assert.equal(r.foreign.length, 0);
});

test('foreign secret in a workflow exits 1 (negative control)', () => {
  const r = judgeWorkflowSecrets(scanWorkflowSecrets(wf('          A: ${{ secrets.PLAT_KEY }}')), 'marketplace', CFG);
  assert.equal(r.exit, WF_EXIT.FOREIGN); assert.deepEqual(r.foreign, ['PLAT_KEY']);
});

test('unmapped name is unclassified, exit 3 (fail closed), never 0', () => {
  const r = judgeWorkflowSecrets(scanWorkflowSecrets(wf('          A: ${{ secrets.MYSTERY }}')), 'marketplace', CFG);
  assert.equal(r.exit, WF_EXIT.UNKNOWN); assert.deepEqual(r.unclassified, ['MYSTERY']);
});

test('shared secret allowed only for listed owners', () => {
  const s = scanWorkflowSecrets(wf('          A: ${{ secrets.PORT_PAIR }}'));
  assert.equal(judgeWorkflowSecrets(s, 'marketplace', CFG).exit, WF_EXIT.OK);
  assert.equal(judgeWorkflowSecrets(s, 'clinic', CFG).exit, WF_EXIT.FOREIGN);
});

test('dynamic ref or inherit gives exit 3 even with no names; foreign wins over unknown; bad owner throws', () => {
  assert.equal(judgeWorkflowSecrets(scanWorkflowSecrets(wf('          A: ${{ secrets[x] }}')), 'marketplace', CFG).exit, WF_EXIT.UNKNOWN);
  const mixed = scanWorkflowSecrets(wf('          A: ${{ secrets.PLAT_KEY }}\n          B: ${{ secrets[x] }}'));
  assert.equal(judgeWorkflowSecrets(mixed, 'marketplace', CFG).exit, WF_EXIT.FOREIGN);
  assert.throws(() => judgeWorkflowSecrets({ names: [], unknown: [] }, 'nobody', CFG));
  assert.throws(() => scanWorkflowSecrets(42));
});

test('C02 fix: bare secrets and toJSON(secrets) enumerate all secrets, exit 3', () => {
  for (const e of ['${{ secrets }}', '${{ toJSON(secrets) }}']) {
    const s = scanWorkflowSecrets(wf(`          A: ${e}`));
    assert.ok(s.unknown.includes('ENUMERATE_SECRETS'));
    assert.equal(judgeWorkflowSecrets(s, 'marketplace', CFG).exit, WF_EXIT.UNKNOWN);
  }
});

test('C02 fix: secrets.X inside format() with braces is found', () => {
  const s = scanWorkflowSecrets(wf("          A: ${{ format('{0}', secrets.PLAT_KEY) }}"));
  assert.deepEqual(s.names, ['PLAT_KEY']);
  assert.equal(judgeWorkflowSecrets(s, 'marketplace', CFG).exit, WF_EXIT.FOREIGN);
  assert.deepEqual(scanWorkflowSecrets(wf("          A: ${{ format('secrets.NOPE {0}', 1) }}")).names, []);
});

test('C02 fix: secrets inherit in any quoting form is reported', () => {
  for (const v of ['inherit', '"inherit"', "'inherit'", '&a inherit', '&a "inherit"']) {
    assert.ok(scanWorkflowSecrets(`jobs:\n  a:\n    uses: ./x.yml\n    secrets: ${v}\n`).unknown.includes('SECRETS_INHERIT'), v);
  }
  assert.ok(scanWorkflowSecrets('jobs:\n  a:\n    "secrets": "inherit"\n').unknown.includes('SECRETS_INHERIT'));
});

test('C02 fix: unparseable input fails closed (exit 3)', () => {
  for (const bad of ['', 'not: [yaml', 'jobs:\n  a: ${{ secrets.X ']) {
    const s = scanWorkflowSecrets(bad);
    assert.ok(s.unknown.length > 0, JSON.stringify(bad));
    assert.notEqual(judgeWorkflowSecrets(s, 'marketplace', CFG).exit, WF_EXIT.OK);
  }
});

test('case-insensitive secrets context: SECRETS.X, Secrets.X, SECRETS[\'X\'] are found; bare SECRETS is ENUMERATE', () => {
  for (const e of ['SECRETS.MP_OWN_KEY', 'Secrets.MP_OWN_KEY', "SECRETS['MP_OWN_KEY']", 'sEcReTs.MP_OWN_KEY']) {
    const s = scanWorkflowSecrets(wf(`          K: \${{ ${e} }}`));
    assert.deepEqual(s.names, ['MP_OWN_KEY'], e);
    assert.equal(judgeWorkflowSecrets(s, 'clinic', CFG).exit, WF_EXIT.FOREIGN, e);
  }
  assert.deepEqual(scanWorkflowSecrets(wf('          K: ${{ toJSON(SECRETS) }}')).unknown, ['ENUMERATE_SECRETS']);
  assert.deepEqual(scanWorkflowSecrets(wf('          K: ${{ SECRETS }}')).unknown, ['ENUMERATE_SECRETS']);
  assert.deepEqual(scanWorkflowSecrets(wf('          K: ${{ Secrets[format(\'{0}\', env.X)] }}')).unknown, ['DYNAMIC_SECRET_REF']);
});
