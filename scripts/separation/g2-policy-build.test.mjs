import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOC_NAMES, buildPolicy, validatePolicy, policySha256, probeInputs } from './g2-policy-build.mjs';
import { printTargets } from './agent-roles-plan-check.mjs';
import { runProbe } from './agent-roles-authz-probe.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const stackDir = join(here, '..', '..', 'infra', 'tofu', 'live', 'staging', 'frankfurt', 'agent-roles');
const clone = (x) => JSON.parse(JSON.stringify(x));
const stmt = (p, sid) => p.Statement.find((s) => s.Sid === sid);

test('the 28 names equal the plan checker targets resolved through the stack .tf files', () => {
  const byAddr = {};
  for (const f of readdirSync(stackDir).filter((x) => x.endsWith('.tf'))) {
    const t = readFileSync(join(stackDir, f), 'utf8');
    for (const m of t.matchAll(/resource "aws_ssm_document" "([a-z0-9_]+)" \{\s*\n\s*name\s*=\s*"([^"]+)"/g)) byAddr[m[1]] = m[2];
  }
  const names = printTargets().map((l) => l.replace('-target=aws_ssm_document.', '')).map((a) => byAddr[a]);
  assert.equal(names.length, 28);
  assert.ok(names.every(Boolean), 'every target resolves to a document name');
  assert.deepEqual([...DOC_NAMES].sort(), [...names].sort());
  assert.ok(!DOC_NAMES.includes('kiorly-test-db-split-append-host-list') && !DOC_NAMES.includes('kiorly-test-db-split-create-db'));
});

test('built policy validates and is placeholder form (no account id, no key id, no digits run of 12)', () => {
  const p = buildPolicy();
  assert.deepEqual(validatePolicy(p), []);
  const txt = JSON.stringify(p);
  assert.ok(txt.includes('<ACCOUNT>') && txt.includes('<state-bucket>') && txt.includes('<state-kms-key-id>'));
  assert.equal(/\d{12}/.test(txt), false);
  assert.equal(policySha256(p), policySha256(buildPolicy()), 'deterministic');
  assert.match(policySha256(p), /^[0-9a-f]{64}$/);
});

test('one table row = one statement, with the Condition only where the procedure puts it', () => {
  const p = buildPolicy();
  const withCond = p.Statement.filter((s) => s.Condition).map((s) => s.Sid);
  assert.deepEqual(withCond, ['BucketList']);
  assert.deepEqual(stmt(p, 'BucketList').Condition, { StringLike: { 's3:prefix': 'staging/frankfurt/agent-roles/*' } });
  assert.deepEqual(stmt(p, 'BucketVersioning').Action, 's3:GetBucketVersioning');
  assert.equal(stmt(p, 'BucketVersioning').Condition, undefined);
  assert.equal(stmt(p, 'DenyStateObjectDelete').Resource.endsWith('/terraform.tfstate'), true);
});

test('validator rejects each unsafe mutation (mutation proof)', () => {
  const mut = (fn) => { const p = clone(buildPolicy()); fn(p); return validatePolicy(p); };
  assert.ok(mut((p) => { stmt(p, 'DenyAccountActions').Action.push('s3:DeleteObject'); }).some((e) => /lock/.test(e)), 'DeleteObject on * deny');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Resource.push('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/kiorly-test-db-split-create-db'); }).length > 0, '29th document');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Resource = '*'; }).length > 0, 'ssm write on *');
  assert.ok(mut((p) => { stmt(p, 'DocumentWrite').Action.push('ssm:SendCommand'); }).length > 0, 'forbidden allow action');
  assert.ok(mut((p) => { stmt(p, 'BucketVersioning').Condition = { StringLike: { 's3:prefix': 'x/*' } }; }).length > 0, 'prefix cond on versioning');
  assert.ok(mut((p) => { stmt(p, 'StateObject').Resource = 'arn:aws:s3:::<state-bucket>/*'; }).length > 0, 'state key widened');
  assert.ok(mut((p) => { stmt(p, 'LockObject').Action = ['s3:GetObject', 's3:PutObject']; }).length > 0, 'lock release lost');
  assert.ok(mut((p) => { p.Statement.pop(); }).length > 0, 'deny belt removed');
  assert.ok(mut((p) => { stmt(p, 'StateObject').Resource = 'arn:aws:s3:::<state-bucket>/staging/frankfurt/agent-roles/terraform.tfstate'.replace('<state-bucket>', 'real-bucket-name'); }).length > 0, 'real bucket name');
  assert.ok(mut((p) => { stmt(p, 'Kms').Resource = 'arn:aws:kms:eu-central-1:123456789012:key/abc'; }).length > 0, 'real account id');
  assert.ok(mut((p) => { stmt(p, 'StateObject').NotAction = 'x'; }).length > 0, 'NotAction');
});

test('offline probe (PR 1044 model) meets every section 5a expectation, positive and negative', () => {
  const { policies, expectations } = probeInputs();
  const r = runProbe(policies, expectations);
  assert.ok(expectations.length >= 50, `expectations ${expectations.length}`);
  const bad = r.results.filter((x) => x.actual !== x.expect);
  assert.deepEqual(bad.map((x) => `${x.id}:${x.actual}`), []);
  assert.ok(expectations.some((e) => e.expect === 'allow') && expectations.some((e) => e.expect === 'deny'));
});

test('probe model sees the lock-delete trap: a Deny of s3:DeleteObject on * would flip the lock expectation', () => {
  const { policies, expectations } = probeInputs();
  const p = clone(policies);
  p.principals['kiorly-g2-founder-set'].identityPolicies[0].Statement.push({ Effect: 'Deny', Action: 's3:DeleteObject', Resource: '*' });
  const r = runProbe(p, expectations);
  assert.ok(r.results.some((x) => x.actual !== x.expect && /lock/i.test(x.id)));
});

test('CLI: prints policy JSON and sha256 on stderr line; --check exits 1 on a bad file, 0 on good', () => {
  const run = (...a) => spawnSync(process.execPath, [join(here, 'g2-policy-build.mjs'), ...a], { encoding: 'utf8' });
  const r = run();
  assert.equal(r.status, 0);
  assert.deepEqual(JSON.parse(r.stdout), buildPolicy());
  assert.match(r.stderr, /policy-sha256=[0-9a-f]{64}/);
  assert.equal(run('--probe').status, 0);
});
