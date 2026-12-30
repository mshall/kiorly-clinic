import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateRequest, evaluateAssume, runProbe, ProbeInputError, globMatch } from './agent-roles-authz-probe.mjs';
import { fixturePolicies, fixtureExpectations, ARN } from './agent-roles-authz-probe.fixtures.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), 'agent-roles-authz-probe.mjs');
const req = (pol, principal, action, resource) => evaluateRequest(pol, { principal, action, resource }).decision;
const doc = (...Statement) => ({ Version: '2012-10-17', Statement });
const mini = (identity, boundary = null, resourcePolicies = []) => ({
  account: '000000000000',
  principals: { r: { trustPolicy: doc(), identityPolicies: [identity], permissionBoundary: boundary } },
  resourcePolicies,
});

test('globMatch: wildcards, ? and case rules', () => {
  assert.equal(globMatch('s3:Get*', 's3:getobject', true), true);
  assert.equal(globMatch('arn:aws:s3:::b/*', 'arn:aws:s3:::b/k/x', false), true);
  assert.equal(globMatch('arn:aws:s3:::b/*', 'arn:aws:s3:::B/k', false), false);
  assert.equal(globMatch('a?c', 'abc', false), true);
  assert.equal(globMatch('a.c', 'abc', false), false);
});

test('allow cases from the fixture are allowed', () => {
  const r = runProbe(fixturePolicies(), fixtureExpectations());
  for (const x of r.results.filter((y) => y.category === 'allow')) assert.equal(x.actual, 'allow', x.id);
});

test('every expected-deny category is denied; whole fixture passes', () => {
  const r = runProbe(fixturePolicies(), fixtureExpectations());
  assert.equal(r.ok, true, JSON.stringify(r.results.filter((x) => !x.pass).map((x) => [x.id, x.actual, x.reasons])));
  const cats = new Set(r.results.filter((x) => x.expect === 'deny').map((x) => x.category));
  for (const c of ['state-bucket-write-outside-scope', 'kms-decrypt-foreign-key', 'iam-escalation', 'cross-service-db', 'role-assumption-unlisted']) {
    assert.ok(cats.has(c), c);
  }
});

test('explicit Deny overrides a broader Allow (identity)', () => {
  const p = mini(doc(
    { Effect: 'Allow', Action: 's3:*', Resource: '*' },
    { Effect: 'Deny', Action: 's3:PutObject', Resource: 'arn:aws:s3:::b/locked/*' }));
  assert.equal(req(p, 'r', 's3:GetObject', 'arn:aws:s3:::b/locked/x'), 'allow');
  const e = evaluateRequest(p, { principal: 'r', action: 's3:PutObject', resource: 'arn:aws:s3:::b/locked/x' });
  assert.equal(e.decision, 'deny');
  assert.ok(e.reasons.some((x) => x.startsWith('explicit-deny')));
});

test('explicit Deny in a resource policy overrides identity Allow', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }), null, [{
    resource: 'arn:aws:s3:::b/*', kind: 's3-bucket',
    policy: doc({ Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: 'arn:aws:s3:::b/*' }),
  }]);
  assert.equal(req(p, 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'deny');
});

test('permission boundary narrows (intersection)', () => {
  const identity = doc({ Effect: 'Allow', Action: ['s3:GetObject', 'ssm:SendCommand'], Resource: '*' });
  const withB = mini(identity, doc({ Effect: 'Allow', Action: 'ssm:*', Resource: '*' }));
  assert.equal(req(withB, 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'deny');
  assert.equal(req(withB, 'r', 'ssm:SendCommand', 'arn:aws:ssm:eu-central-1:000000000000:document/d'), 'allow');
  assert.equal(req(mini(identity), 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'allow');
});

test('NotAction and NotResource are honoured', () => {
  const p = mini(doc({ Effect: 'Allow', NotAction: 'iam:*', Resource: '*' }));
  assert.equal(req(p, 'r', 'ssm:SendCommand', 'x'), 'allow');
  assert.equal(req(p, 'r', 'iam:CreateRole', 'x'), 'deny');
  const q = mini(doc({ Effect: 'Allow', Action: '*', NotResource: 'arn:aws:s3:::locked/*' }));
  assert.equal(req(q, 'r', 's3:GetObject', 'arn:aws:s3:::open/x'), 'allow');
  assert.equal(req(q, 'r', 's3:GetObject', 'arn:aws:s3:::locked/x'), 'deny');
});

test('conditional Allow is not counted; conditional Deny is applied (conservative)', () => {
  const a = mini(doc({ Effect: 'Allow', Action: 's3:GetObject', Resource: '*', Condition: { StringEquals: { 'aws:x': 'y' } } }));
  const ea = evaluateRequest(a, { principal: 'r', action: 's3:GetObject', resource: 'arn:aws:s3:::b/x' });
  assert.equal(ea.decision, 'deny');
  assert.ok(ea.reasons.includes('conditional-allow-ignored'));
  const d = mini(doc({ Effect: 'Allow', Action: '*', Resource: '*' }, { Effect: 'Deny', Action: 's3:*', Resource: '*', Condition: { Bool: { 'aws:x': 'true' } } }));
  assert.equal(req(d, 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'deny');
});

test('KMS: key policy must grant; identity alone is not enough; missing key policy is indeterminate', () => {
  const identity = doc({ Effect: 'Allow', Action: 'kms:*', Resource: '*' });
  const key = 'arn:aws:kms:eu-central-1:000000000000:key/abc';
  assert.equal(req(mini(identity), 'r', 'kms:Decrypt', key), 'indeterminate');
  const rootPol = doc({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:root' }, Action: 'kms:*', Resource: '*' });
  const rootOnly = mini(identity, null, [{ resource: key, kind: 'kms-key', policy: rootPol }]);
  assert.equal(req(rootOnly, 'r', 'kms:Decrypt', key), 'allow');
  const none = mini(doc(), null, rootOnly.resourcePolicies);
  assert.equal(req(none, 'r', 'kms:Decrypt', key), 'deny');
  const direct = mini(doc(), null, [{ resource: key, kind: 'kms-key', policy: doc({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:role/r' }, Action: 'kms:Decrypt', Resource: '*' }) }]);
  assert.equal(req(direct, 'r', 'kms:Decrypt', key), 'allow');
  const other = mini(doc(), null, [{ resource: key, kind: 'kms-key', policy: doc({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:role/someone-else' }, Action: 'kms:Decrypt', Resource: '*' }) }]);
  assert.equal(req(other, 'r', 'kms:Decrypt', key), 'deny');
});

test('role assumption: listed principal allowed, unlisted denied even with identity sts:AssumeRole *', () => {
  const pol = fixturePolicies();
  assert.equal(evaluateAssume(pol, { principal: 'kiorly-test-agent-session-broker', target: 'kiorly-test-provider-split' }).decision, 'allow');
  const e = evaluateAssume(pol, { principal: 'kiorly-test-host-triage', target: 'kiorly-test-provider-split' });
  assert.equal(e.decision, 'deny');
  assert.ok(e.reasons.includes('not-in-trust-policy'));
});

test('role assumption: explicit Deny in caller identity wins over a trust that lists the caller', () => {
  const pol = fixturePolicies();
  pol.principals['kiorly-test-db-split'].identityPolicies.push(doc({ Effect: 'Deny', Action: 'sts:AssumeRole', Resource: '*' }));
  pol.principals['kiorly-test-provider-split'].trustPolicy = doc({ Effect: 'Allow', Principal: { AWS: ARN.role('kiorly-test-db-split') }, Action: 'sts:AssumeRole' });
  assert.equal(evaluateAssume(pol, { principal: 'kiorly-test-db-split', target: 'kiorly-test-provider-split' }).decision, 'deny');
});

test('a wrongly widened policy turns an expected-deny red (probe can fail)', () => {
  const pol = fixturePolicies();
  pol.principals['kiorly-test-provider-split'].permissionBoundary = null;
  pol.principals['kiorly-test-provider-split'].identityPolicies[0].Statement.push({ Effect: 'Allow', Action: 'iam:*', Resource: '*' });
  const r = runProbe(pol, fixtureExpectations());
  assert.equal(r.ok, false);
  assert.ok(r.results.filter((x) => !x.pass).some((x) => x.id === 'D5-provider-iam-create'));
});

test('indeterminate never satisfies an expectation', () => {
  const pol = fixturePolicies();
  pol.resourcePolicies = pol.resourcePolicies.filter((x) => x.kind !== 'kms-key');
  const r = runProbe(pol, fixtureExpectations());
  assert.equal(r.ok, false);
  assert.equal(r.results.find((x) => x.id === 'D4-provider-kms-foreign').pass, false);
});

test('malformed inputs throw ProbeInputError', () => {
  const ex = fixtureExpectations();
  assert.throws(() => runProbe(null, ex), ProbeInputError);
  assert.throws(() => runProbe(fixturePolicies(), []), ProbeInputError);
  assert.throws(() => runProbe(fixturePolicies(), [{ id: 'a', principal: 'nope', action: 'x:y', resource: '*', expect: 'allow' }]), ProbeInputError);
  assert.throws(() => runProbe(fixturePolicies(), [{ ...ex[0] }, { ...ex[0] }]), ProbeInputError);
  assert.throws(() => runProbe(fixturePolicies(), [{ ...ex[0], expect: 'maybe' }]), ProbeInputError);
  const bad = fixturePolicies();
  bad.principals['kiorly-test-provider-split'].identityPolicies[0].Statement[0].Effect = 'Permit';
  assert.throws(() => runProbe(bad, ex), ProbeInputError);
  const noRes = fixturePolicies();
  delete noRes.principals['kiorly-test-provider-split'].identityPolicies[0].Statement[0].Resource;
  assert.throws(() => runProbe(noRes, ex), ProbeInputError);
});

test('secret-looking material in the input is refused', () => {
  const pol = fixturePolicies();
  pol.note = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  assert.throws(() => runProbe(pol, fixtureExpectations()), ProbeInputError);
});

function cli(files, args = []) {
  const dir = mkdtempSync(join(tmpdir(), 'q788-'));
  try {
    const paths = {};
    for (const [k, v] of Object.entries(files)) {
      paths[k] = join(dir, k + '.json');
      writeFileSync(paths[k], typeof v === 'string' ? v : JSON.stringify(v));
    }
    const a = [];
    if (paths.policies) a.push('--policies', paths.policies);
    if (paths.expectations) a.push('--expectations', paths.expectations);
    return spawnSync(process.execPath, [script, ...a, ...args], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('CLI exit 0 on the fixture, 1 on mismatch, 2 on malformed/usage', () => {
  const ok = cli({ policies: fixturePolicies(), expectations: fixtureExpectations() });
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /PASS agent-roles authz probe: \d+ expectations/);
  const pol = fixturePolicies();
  pol.principals['kiorly-test-provider-split'].permissionBoundary = null;
  pol.principals['kiorly-test-provider-split'].identityPolicies[0].Statement.push({ Effect: 'Allow', Action: 'iam:*', Resource: '*' });
  const bad = cli({ policies: pol, expectations: fixtureExpectations() });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /FAIL D5-provider-iam-create/);
  assert.equal(cli({ policies: '{not json', expectations: fixtureExpectations() }).status, 2);
  assert.equal(cli({ expectations: fixtureExpectations() }).status, 2);
  assert.equal(cli({ policies: fixturePolicies(), expectations: [] }).status, 2);
  assert.equal(cli({ policies: fixturePolicies(), expectations: fixtureExpectations() }, ['--bogus']).status, 2);
});

test('no value leakage: canary strings in Sid, Condition, extra fields and malformed input never reach output', () => {
  const canary = 'CANARY-VALUE-7f3a9';
  const pol = fixturePolicies();
  const s = pol.principals['kiorly-test-provider-split'].identityPolicies[0].Statement;
  s[0].Sid = canary + '-sid';
  s.push({ Effect: 'Deny', Action: 's3:*', Resource: '*', Condition: { StringEquals: { 'aws:PrincipalTag/x': canary + '-cond' } } });
  pol.principals['kiorly-test-provider-split'].extra = canary + '-extra';
  const r = cli({ policies: pol, expectations: fixtureExpectations() }, ['--json']);
  assert.ok(!(r.stdout + r.stderr).includes('CANARY'), 'canary leaked');
  assert.equal(JSON.parse(r.stdout).ok, true);
  const mal = cli({ policies: '{"a":"' + canary + '"', expectations: fixtureExpectations() });
  assert.equal(mal.status, 2);
  assert.ok(!(mal.stdout + mal.stderr).includes('CANARY'));
  const badEffect = fixturePolicies();
  badEffect.principals['kiorly-test-provider-split'].identityPolicies[0].Statement[0].Effect = canary;
  const m2 = cli({ policies: badEffect, expectations: fixtureExpectations() });
  assert.equal(m2.status, 2);
  assert.ok(!(m2.stdout + m2.stderr).includes('CANARY'));
});

test('CLI run through a symlinked script path still evaluates (never a silent exit 0)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q788-link-'));
  try {
    const link = join(dir, 'probe-link.mjs');
    symlinkSync(script, link);
    const bad = spawnSync(process.execPath, [link, '--policies', '/dev/null', '--expectations', '/dev/null'], { encoding: 'utf8' });
    assert.equal(bad.status, 2, bad.stdout + bad.stderr);
    assert.match(bad.stderr, /ERROR agent-roles authz probe/);
    const pf = join(dir, 'p.json'); const ef = join(dir, 'e.json');
    writeFileSync(pf, JSON.stringify(fixturePolicies())); writeFileSync(ef, JSON.stringify(fixtureExpectations()));
    const ok = spawnSync(process.execPath, [link, '--policies', pf, '--expectations', ef], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /PASS agent-roles authz probe/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--json output carries the offline-model caveat', () => {
  const r = cli({ policies: fixturePolicies(), expectations: fixtureExpectations() }, ['--json']);
  assert.equal(JSON.parse(r.stdout).model, 'offline-unverified');
});
