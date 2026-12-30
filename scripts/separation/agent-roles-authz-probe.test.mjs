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

test('conditional Allow is not counted as a grant; conditional Deny is not trusted as a block (both indeterminate)', () => {
  const a = mini(doc({ Effect: 'Allow', Action: 's3:GetObject', Resource: '*', Condition: { StringEquals: { 'aws:x': 'y' } } }));
  const ea = evaluateRequest(a, { principal: 'r', action: 's3:GetObject', resource: 'arn:aws:s3:::b/x' });
  assert.equal(ea.decision, 'indeterminate');
  assert.ok(ea.reasons.includes('conditional-allow-may-grant'));
  const d = mini(doc({ Effect: 'Allow', Action: '*', Resource: '*' }, { Effect: 'Deny', Action: 's3:*', Resource: '*', Condition: { Bool: { 'aws:x': 'true' } } }));
  assert.equal(req(d, 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'indeterminate');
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

// Q-788 review-28 P2: a conditional statement must never let an `expect: deny` pass (fail-closed on negative expectations).
const COND = { StringEquals: { 'aws:RequestedRegion': 'eu-central-1' } };
const decide = (pol, a, r) => evaluateRequest(pol, { principal: 'r', action: a, resource: r });
const probeDeny = (pol, a, r) => runProbe(pol, [{ id: 'x', principal: 'r', action: a, resource: r, expect: 'deny' }]).results[0];

test('conditional Allow can never satisfy expect deny (identity): indeterminate, not deny', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 'iam:*', Resource: '*', Condition: COND }));
  const e = decide(p, 'iam:CreateRole', 'arn:aws:iam::000000000000:role/x');
  assert.equal(e.decision, 'indeterminate');
  assert.ok(e.reasons.includes('conditional-allow-may-grant'));
  assert.equal(probeDeny(p, 'iam:CreateRole', 'arn:aws:iam::000000000000:role/x').pass, false);
});

test('conditional Allow via NotAction / NotResource also taints a deny expectation', () => {
  const na = mini(doc({ Effect: 'Allow', NotAction: 'iam:Get*', Resource: '*', Condition: COND }));
  assert.equal(probeDeny(na, 'iam:CreateRole', 'arn:aws:iam::000000000000:role/x').pass, false);
  const nr = mini(doc({ Effect: 'Allow', Action: 's3:*', NotResource: 'arn:aws:s3:::other/*', Condition: COND }));
  assert.equal(probeDeny(nr, 's3:GetObject', 'arn:aws:s3:::b/x').pass, false);
  const outside = probeDeny(nr, 's3:GetObject', 'arn:aws:s3:::other/x');
  assert.equal(outside.actual, 'deny');
  assert.equal(outside.pass, true);
});

test('unrelated conditional Allow does not taint a genuine deny', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:GetObject', Resource: '*', Condition: COND }));
  assert.equal(probeDeny(p, 'iam:CreateRole', 'arn:aws:iam::000000000000:role/x').pass, true);
});

test('conditional Allow in a permission boundary (identity Allow unconditional) taints a deny expectation', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }), doc({ Effect: 'Allow', Action: 's3:*', Resource: '*', Condition: COND }));
  assert.equal(decide(p, 's3:GetObject', 'arn:aws:s3:::b/x').decision, 'indeterminate');
  assert.equal(probeDeny(p, 's3:GetObject', 'arn:aws:s3:::b/x').pass, false);
});

test('conditional Deny cannot satisfy expect deny when an Allow exists; an unconditional Deny still can', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }, { Effect: 'Deny', Action: 's3:*', Resource: 'arn:aws:s3:::b/*', Condition: COND }));
  const e = decide(p, 's3:GetObject', 'arn:aws:s3:::b/x');
  assert.equal(e.decision, 'indeterminate');
  assert.ok(e.reasons.includes('conditional-deny-may-not-apply'));
  assert.equal(probeDeny(p, 's3:GetObject', 'arn:aws:s3:::b/x').pass, false);
  const q = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }, { Effect: 'Deny', Action: 's3:*', Resource: 'arn:aws:s3:::b/*' }));
  assert.equal(probeDeny(q, 's3:GetObject', 'arn:aws:s3:::b/x').pass, true);
});

test('conditional Deny does not let expect allow pass either', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }, { Effect: 'Deny', Action: 's3:*', Resource: '*', Condition: COND }));
  const r = runProbe(p, [{ id: 'a', principal: 'r', action: 's3:GetObject', resource: 'arn:aws:s3:::b/x', expect: 'allow' }]).results[0];
  assert.equal(r.pass, false);
});

test('conditional resource-policy Allow / Deny taint (non-KMS and KMS)', () => {
  const rp = (st) => [{ resource: 'arn:aws:s3:::b/*', kind: 's3-bucket', policy: doc(st) }];
  const a = mini(doc({ Effect: 'Allow', Action: 'ec2:Describe*', Resource: '*' }), null,
    rp({ Effect: 'Allow', Principal: '*', Action: 's3:*', Resource: 'arn:aws:s3:::b/*', Condition: COND }));
  assert.equal(probeDeny(a, 's3:GetObject', 'arn:aws:s3:::b/x').pass, false);
  const d = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }), null,
    rp({ Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: 'arn:aws:s3:::b/*', Condition: COND }));
  assert.equal(probeDeny(d, 's3:GetObject', 'arn:aws:s3:::b/x').pass, false);
  const key = 'arn:aws:kms:eu-central-1:000000000000:key/00000000-0000-0000-0000-000000000000';
  const k = mini(doc({ Effect: 'Allow', Action: 'ec2:Describe*', Resource: '*' }), null,
    [{ resource: key, kind: 'kms-key', policy: doc({ Effect: 'Allow', Principal: '*', Action: 'kms:*', Resource: '*', Condition: COND }) }]);
  assert.equal(probeDeny(k, 'kms:Decrypt', key).pass, false);
});

test('conditional trust-policy Allow / Deny taint an assume deny expectation', () => {
  const mk = (st) => ({ account: '000000000000', principals: {
    caller: { identityPolicies: [doc({ Effect: 'Allow', Action: 'sts:AssumeRole', Resource: '*' })], permissionBoundary: null },
    tgt: { trustPolicy: doc(st), identityPolicies: [], permissionBoundary: null } } });
  const ex = [{ id: 'as', kind: 'assume', principal: 'caller', target: 'tgt', expect: 'deny' }];
  const a = mk({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:role/caller' }, Action: 'sts:AssumeRole', Condition: COND });
  assert.equal(runProbe(a, ex).results[0].pass, false);
  const dd = mk({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:role/caller' }, Action: 'sts:AssumeRole' });
  dd.principals.tgt.trustPolicy.Statement.push({ Effect: 'Deny', Principal: { AWS: 'arn:aws:iam::000000000000:role/caller' }, Action: 'sts:AssumeRole', Condition: COND });
  assert.equal(evaluateAssume(dd, { principal: 'caller', target: 'tgt' }).decision, 'indeterminate');
  assert.equal(runProbe(dd, ex).results[0].pass, false);
});

test('text output prints reasons on ok lines (operator sees why)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arp-r-'));
  try {
    const pf = join(dir, 'p.json'); const ef = join(dir, 'e.json');
    writeFileSync(pf, JSON.stringify(mini(doc({ Effect: 'Allow', Action: 's3:GetObject', Resource: '*' }))));
    writeFileSync(ef, JSON.stringify([{ id: 'n1', principal: 'r', action: 'iam:CreateRole', resource: 'arn:aws:iam::000000000000:role/x', expect: 'deny' }]));
    const out = spawnSync(process.execPath, [script, '--policies', pf, '--expectations', ef], { encoding: 'utf8' }).stdout;
    assert.match(out, /ok\s+n1 .*reasons=no-allow/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('prototype-chain names are not valid principals (Object.hasOwn)', () => {
  const p = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }));
  assert.throws(() => runProbe(p, [{ id: 'x', principal: 'constructor', action: 's3:GetObject', resource: '*', expect: 'deny' }]), ProbeInputError);
  assert.throws(() => runProbe(p, [{ id: 'y', kind: 'assume', principal: 'r', target: 'toString', expect: 'deny' }]), ProbeInputError);
});

test('globMatch: runs of * do not blow up (linear time)', () => {
  const t0 = Date.now();
  assert.equal(globMatch('*'.repeat(40) + 'z', 'a'.repeat(300), false), false);
  assert.ok(Date.now() - t0 < 1000);
});

const WILD = [
  ['action wildcard *', 'iam:*', 'arn:aws:iam::000000000000:role/x'],
  ['action wildcard ?', 'iam:CreateRol?', 'arn:aws:iam::000000000000:role/x'],
  ['resource wildcard *', 's3:GetObject', '*'],
  ['resource wildcard in arn', 's3:GetObject', 'arn:aws:s3:::b/*'],
  ['resource wildcard ?', 's3:GetObject', 'arn:aws:s3:::b/k?'],
];
for (const [name, action, resource] of WILD) {
  test(`wildcard request (${name}) is indeterminate and never satisfies deny or allow`, () => {
    const p = mini(doc({ Effect: 'Allow', Action: ['iam:CreateRole', 's3:GetObject'], Resource: ['arn:aws:iam::000000000000:role/x', 'arn:aws:s3:::b/k1'] }));
    assert.equal(req(p, 'r', action, resource), 'indeterminate');
    for (const expect of ['deny', 'allow']) {
      const r = runProbe(p, [{ id: 'w', principal: 'r', action, resource, expect }]).results[0];
      assert.equal(r.pass, false);
      assert.ok(r.reasons.includes('wildcard-request-not-modelled'));
    }
  });
}

test('assume expectation requires a known principal (typo cannot pass a deny expectation)', () => {
  const p = { account: '000000000000', principals: {
    caller: { identityPolicies: [doc({ Effect: 'Allow', Action: 'sts:AssumeRole', Resource: '*' })], permissionBoundary: null },
    tgt: { trustPolicy: doc({ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:role/caller' }, Action: 'sts:AssumeRole' }), identityPolicies: [], permissionBoundary: null } } };
  assert.throws(() => runProbe(p, [{ id: 't', kind: 'assume', principal: 'typo-role', target: 'tgt', expect: 'deny' }]), ProbeInputError);
  assert.throws(() => runProbe(p, [{ id: 't', kind: 'assume', principal: 'constructor', target: 'tgt', expect: 'deny' }]), ProbeInputError);
  assert.equal(runProbe(p, [{ id: 't', kind: 'assume', principal: 'caller', target: 'tgt', expect: 'allow' }]).ok, true);
});

test('conditional resource-policy Deny turns expect allow into indeterminate (non-KMS and KMS; kills M5)', () => {
  const rp = (res, kind, st) => [{ resource: res, kind, policy: doc(st) }];
  const d = mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }), null,
    rp('arn:aws:s3:::b/*', 's3-bucket', { Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: 'arn:aws:s3:::b/*', Condition: COND }));
  assert.equal(req(d, 'r', 's3:GetObject', 'arn:aws:s3:::b/x'), 'indeterminate');
  const key = 'arn:aws:kms:eu-central-1:000000000000:key/00000000-0000-0000-0000-000000000000';
  const k = mini(doc({ Effect: 'Allow', Action: 'kms:*', Resource: '*' }), null, [{ resource: key, kind: 'kms-key', policy: doc(
    { Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::000000000000:root' }, Action: 'kms:*', Resource: '*' },
    { Effect: 'Deny', Principal: '*', Action: 'kms:*', Resource: '*', Condition: COND }) }]);
  assert.equal(req(k, 'r', 'kms:Decrypt', key), 'indeterminate');
});

test('identity and boundary documents must not carry Principal', () => {
  const st = { Effect: 'Allow', Principal: '*', Action: 's3:*', Resource: '*' };
  assert.throws(() => runProbe(mini(doc(st)), [{ id: 'p', principal: 'r', action: 's3:GetObject', resource: 'arn:aws:s3:::b/k', expect: 'allow' }]), ProbeInputError);
  assert.throws(() => runProbe(mini(doc({ Effect: 'Allow', Action: 's3:*', Resource: '*' }), doc(st)), [{ id: 'p', principal: 'r', action: 's3:GetObject', resource: 'arn:aws:s3:::b/k', expect: 'allow' }]), ProbeInputError);
});

test('fixture bucket policy is attached to the bucket ARN and the object glob (bucket-level actions consult it)', () => {
  const attached = fixturePolicies().resourcePolicies.filter((r) => r.kind === 's3-bucket').map((r) => r.resource);
  assert.ok(attached.includes('arn:aws:s3:::kiorex-tofu-state-staging-euc1'));
  assert.ok(attached.includes('arn:aws:s3:::kiorex-tofu-state-staging-euc1/*'));
  const pol = fixturePolicies();
  pol.resourcePolicies.find((r) => r.resource === 'arn:aws:s3:::kiorex-tofu-state-staging-euc1').policy.Statement.push(
    { Effect: 'Deny', Principal: '*', Action: 's3:ListBucket', Resource: 'arn:aws:s3:::kiorex-tofu-state-staging-euc1' });
  assert.equal(req(pol, 'kiorly-test-agent-roles-founder-session', 's3:ListBucket', 'arn:aws:s3:::kiorex-tofu-state-staging-euc1'), 'deny');
});
