import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  buildPermissionPolicy, buildTrustPolicy, canonicalPolicyForm, policySha256, lintPolicyText,
  evaluateTrust, runOfflineProbe, main, SUBJECT, WORKFLOW_REF, AUDIENCE, MAX_SESSION_DURATION, ROLE_NAME, ENVIRONMENT_NAME, OIDC_PROVIDER_SUFFIX,
} from './g5-option-q-authz-probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = realpathSync(join(HERE, 'g5-option-q-authz-probe.mjs'));
const SUB_ACCT = '000000000000';

function cli(args = [], input) {
  const r = spawnSync('node', [SCRIPT, ...args], { input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

test('constants and role/environment/workflow pins are exact literal strings (catches builder constant drift)', () => {
  assert.equal(SUBJECT, 'repo:mshall/kiorly-clinic:environment:demo-direct-site');
  assert.equal(WORKFLOW_REF, 'mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main');
  assert.equal(AUDIENCE, 'sts.amazonaws.com');
  assert.equal(MAX_SESSION_DURATION, 1800);
  assert.equal(ROLE_NAME, 'kiorly-test-g5-j2-verification');
  assert.equal(ENVIRONMENT_NAME, 'demo-direct-site');
});

test('permission policy shape: exact 3 actions in 2 statements, narrow resources with wildcard only on suffix segments, no Condition', () => {
  const p = buildPermissionPolicy('<ACCOUNT>');
  assert.equal(p.Version, '2012-10-17');
  assert.equal(p.Statement.length, 2);
  assert.deepEqual(p.Statement.map((s) => s.Sid), ['DemoSeedLambdaConfigAndInvoke', 'DemoStackDescribe']);
  const acts = p.Statement.flatMap((s) => [s.Action].flat());
  assert.deepEqual(acts.sort(), ['cloudformation:DescribeStacks', 'lambda:GetFunctionConfiguration', 'lambda:InvokeFunction']);
  assert.equal(p.Statement[0].Resource, 'arn:aws:lambda:eu-central-1:<ACCOUNT>:function:kiorly-clinics-management-demo-DbSeedFn*');
  assert.equal(p.Statement[1].Resource, 'arn:aws:cloudformation:eu-central-1:<ACCOUNT>:stack/kiorly-clinics-management-demo/*');
  for (const s of p.Statement) {
    assert.equal(s.Effect, 'Allow');
    assert.ok(!('Condition' in s));
    assert.notEqual(s.Resource, '*');
    assert.ok(!s.Resource.includes('function:*') && !s.Resource.includes('stack/*'));
  }
  assert.ok(!JSON.stringify(p).includes('secretsmanager') && !JSON.stringify(p).includes('ssm:') && !JSON.stringify(p).includes('iam:'));
});

test('trust policy shape: exact sub/aud StringEquals, exact no-wildcard job_workflow_ref StringLike, no wildcard sub/aud/ref', () => {
  const t = buildTrustPolicy('<ACCOUNT>');
  assert.equal(t.Statement.length, 1);
  const s = t.Statement[0];
  assert.equal(s.Effect, 'Allow');
  assert.equal(s.Action, 'sts:AssumeRoleWithWebIdentity');
  assert.equal(s.Principal.Federated, 'arn:aws:iam::<ACCOUNT>:oidc-provider/token.actions.githubusercontent.com');
  assert.equal(s.Condition.StringEquals['token.actions.githubusercontent.com:sub'], 'repo:mshall/kiorly-clinic:environment:demo-direct-site');
  assert.equal(s.Condition.StringEquals['token.actions.githubusercontent.com:aud'], 'sts.amazonaws.com');
  assert.equal(s.Condition.StringLike['token.actions.githubusercontent.com:job_workflow_ref'], 'mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main');
  for (const v of Object.values(s.Condition.StringEquals)) assert.ok(!/[*?]/.test(v));
  for (const v of Object.values(s.Condition.StringLike)) assert.ok(!/[*?]/.test(v));
});

test('offline probe passes all identity and OIDC cases (counts pinned to 39 identity + 21 trust)', () => {
  const r = runOfflineProbe();
  assert.equal(r.identityTotal, 39, JSON.stringify(r));
  assert.equal(r.trustTotal, 21, JSON.stringify(r));
  assert.equal(r.identityMet, 39);
  assert.equal(r.trustMet, 21);
  assert.equal(r.ok, true);
  assert.deepEqual(r.identityFailedIds, []);
  assert.deepEqual(r.trustFailedIds, []);
});

test('lintPolicyText accepts exact canonical policy and rejects wildcard/action/resource/condition mutations', () => {
  for (const kind of ['trust', 'permission']) {
    const b = kind === 'trust' ? buildTrustPolicy('<ACCOUNT>') : buildPermissionPolicy('<ACCOUNT>');
    assert.deepEqual(lintPolicyText(JSON.stringify(b, null, 2), kind), []);
  }
  const perm = buildPermissionPolicy('<ACCOUNT>');
  const mutants = [];
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const m1 = clone(perm); m1.Statement[0].Action.push('lambda:*'); mutants.push(['add lambda:*', JSON.stringify(m1)]);
  const m2 = clone(perm); m2.Statement[0].Resource = '*'; mutants.push(['resource star', JSON.stringify(m2)]);
  const m3 = clone(perm); m3.Statement[0].Resource = 'arn:aws:lambda:eu-central-1:<ACCOUNT>:function:*'; mutants.push(['lambda function star', JSON.stringify(m3)]);
  const m4 = clone(perm); m4.Statement.push({ Sid: 'ExtraSm', Effect: 'Allow', Action: 'secretsmanager:GetSecretValue', Resource: '*' }); mutants.push(['add secret read', JSON.stringify(m4)]);
  const m5 = clone(perm); m5.Statement[1].Resource = 'arn:aws:cloudformation:eu-central-1:<ACCOUNT>:stack/*/*'; mutants.push(['any stack name', JSON.stringify(m5)]);
  const m6 = clone(perm); m6.Statement[0].Action = 'lambda:InvokeFunction'; mutants.push(['drop GetFunctionConfiguration', JSON.stringify(m6)]);

  const tr = buildTrustPolicy('<ACCOUNT>');
  const t1 = clone(tr); t1.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = 'repo:mshall/*'; mutants.push(['wildcard sub', JSON.stringify(t1)]);
  const t2 = clone(tr); t2.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = 'repo:mshall/kiorly-clinic:ref:refs/heads/main'; mutants.push(['branch-only sub', JSON.stringify(t2)]);
  const t3 = clone(tr); t3.Statement[0].Condition.StringLike['token.actions.githubusercontent.com:job_workflow_ref'] = 'mshall/kiorly-clinic/.github/workflows/*.yml@refs/heads/*'; mutants.push(['wildcard workflow ref', JSON.stringify(t3)]);
  const t4 = clone(tr); delete t4.Statement[0].Condition.StringLike; mutants.push(['drop branch workflow pin', JSON.stringify(t4)]);
  const t5 = clone(tr); t5.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:aud'] = 'other'; mutants.push(['wrong aud', JSON.stringify(t5)]);
  const t6 = clone(tr); t6.Statement[0].Principal = { AWS: '*' }; mutants.push(['wildcard principal', JSON.stringify(t6)]);
  mutants.push(['duplicate key raw json', JSON.stringify(tr).replace('"Effect":', '"Effect":"Allow","Effect":')]);

  for (const [name, text] of mutants) {
    const kind = text.includes('AssumeRoleWithWebIdentity') || text.includes('token.actions') || name.includes('sub') ? 'trust' : 'permission';
    const f = lintPolicyText(text, kind);
    assert.ok(f.length > 0, `lint should reject mutant ${name}`);
  }
  // Cross-kind application also rejected
  assert.ok(lintPolicyText(JSON.stringify(tr), 'permission').length > 0);
  assert.ok(lintPolicyText('{ "bad": 1, __proto__: { "x": 1 } }', 'trust').length > 0 || lintPolicyText('{"__proto__":1}', 'trust').length > 0);
});

test('lint failure strings never echo canary key names from hostile JSON', () => {
  const canary = 'CANARY_KEY_NAME_LEAK_ATTEMPT_777';
  const bad = '{"Version":"2012-10-17","Statement":[],"' + canary + '":1,"' + canary + '":2}';
  const f = lintPolicyText(bad, 'trust');
  assert.ok(f.length > 0);
  assert.ok(!JSON.stringify(f).includes(canary));
  const c = cli(['--check', writeTemp(bad), 'trust']);
  assert.equal(c.status, 1);
  assert.ok(!(c.stdout + c.stderr).includes(canary));
});

function writeTemp(text) {
  const d = mkdtempSync(join(tmpdir(), 'q880-test-'));
  const p = join(d, 'p.json');
  writeFileSync(p, text);
  return p;
}

test('evaluateTrust rejects unknown operators, non-OIDC keys and wildcard allow principals (fail closed)', () => {
  const base = { aud: AUDIENCE, sub: SUBJECT, job_workflow_ref: WORKFLOW_REF };
  const t = buildTrustPolicy('000000000000');
  const prov = `arn:aws:iam::000000000000:${OIDC_PROVIDER_SUFFIX}`;
  assert.equal(evaluateTrust(t, base, prov), 'allow');
  for (const op of ['ForAllValues:StringEquals', 'StringNotEquals', 'Bool', 'DateGreaterThan']) {
    const m = JSON.parse(JSON.stringify(t));
    m.Statement[0].Condition = { [op]: { [`${'token.actions.githubusercontent.com:'}sub`]: SUBJECT } };
    assert.equal(evaluateTrust(m, base, prov), 'deny', op);
  }
  const k = JSON.parse(JSON.stringify(t));
  k.Statement[0].Condition.StringEquals['aws:PrincipalTag/x'] = 'x';
  assert.equal(evaluateTrust(k, base, prov), 'deny');
  const wp = JSON.parse(JSON.stringify(t));
  wp.Statement[0].Principal = '*';
  assert.equal(evaluateTrust(wp, base, prov), 'deny');
});

test('policySha256 normalization: scalar vs 1-element array, Sid presence and statement order differences hash identically; semantic change differs', () => {
  const perm = buildPermissionPolicy('000000000000');
  const reordered = JSON.parse(JSON.stringify(perm));
  reordered.Statement.reverse();
  reordered.Statement[1].Action = ['lambda:GetFunctionConfiguration', 'lambda:InvokeFunction'];
  reordered.Statement[0].Action = 'cloudformation:DescribeStacks'; // scalar instead of string in original (original already string) -> change second to test array order
  reordered.Statement.forEach((s, i) => { s.Sid = 'RenamedByIam' + i; });
  assert.equal(policySha256(reordered), policySha256(perm));

  const trust = buildTrustPolicy('000000000000');
  const trScalarArr = JSON.parse(JSON.stringify(trust));
  trScalarArr.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = [SUBJECT];
  assert.equal(policySha256(trScalarArr), policySha256(trust));

  const sem = JSON.parse(JSON.stringify(perm));
  sem.Statement[0].Action.push('lambda:ListFunctions');
  assert.notEqual(policySha256(sem), policySha256(perm));
});

test('CLI default, --json and --hash modes work and report exact summary lines and hashes', () => {
  const d = cli();
  assert.equal(d.status, 0, d.stderr);
  assert.match(d.stdout, /identity expectations 39\/39 met/);
  assert.match(d.stdout, /oidc trust cases 21\/21 met/);
  const j = JSON.parse(cli(['--json']).stdout);
  assert.equal(j.ok, true);
  assert.equal(j.identityMet, 39);
  assert.equal(j.trustMet, 21);
  assert.equal(j.trustSha256, policySha256(buildTrustPolicy('<ACCOUNT>')));
  assert.equal(j.permissionSha256, policySha256(buildPermissionPolicy('<ACCOUNT>')));
  assert.match(cli(['--hash', 'trust']).stdout.trim(), /^policy-sha256=[0-9a-f]{64}$/);
  const h = cli(['--hash', 'permission', '--account', SUB_ACCT]);
  assert.equal(h.status, 0);
  assert.equal(h.stdout.trim(), `policy-sha256=${policySha256(buildPermissionPolicy(SUB_ACCT))}`);
  assert.equal(cli(['--hash', 'trust', '--account', '123']).status, 2);
});

test('CLI --verify-live compares live tofu/IAM-shaped readback hashes without printing policy body or account id', () => {
  // Simulate aws_iam_policy_document normalization: no Sid, scalar strings for single values, reordered Lambda Action array
  const tofuTrust = {
    Statement: [{
      Principal: { Federated: `arn:aws:iam::${SUB_ACCT}:${OIDC_PROVIDER_SUFFIX}` },
      Action: 'sts:AssumeRoleWithWebIdentity',
      Effect: 'Allow',
      Condition: {
        StringLike: { 'token.actions.githubusercontent.com:job_workflow_ref': WORKFLOW_REF },
        StringEquals: { 'token.actions.githubusercontent.com:sub': SUBJECT, 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
      },
    }],
    Version: '2012-10-17',
  };
  const c1 = cli(['--verify-live', 'trust', '--account', SUB_ACCT], encodeURIComponent(JSON.stringify(tofuTrust)));
  assert.equal(c1.status, 0, c1.stderr);
  assert.equal(c1.stdout, 'MATCH\n');

  const badSub = JSON.parse(JSON.stringify(tofuTrust));
  badSub.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'] = 'repo:mshall/kiorly-clinic:ref:refs/heads/main';
  const c2 = cli(['--verify-live', 'trust', '--account', SUB_ACCT], JSON.stringify(badSub));
  assert.equal(c2.status, 1);
  assert.equal(c2.stdout, 'MISMATCH\n');

  const perm = buildPermissionPolicy(SUB_ACCT);
  const reorderedPerm = JSON.parse(JSON.stringify(perm));
  reorderedPerm.Statement.reverse();
  reorderedPerm.Statement.forEach((s) => { delete s.Sid; });
  const p1 = cli(['--verify-live', 'permission', '--account', SUB_ACCT], JSON.stringify(reorderedPerm));
  assert.equal(p1.status, 0);
  assert.equal(p1.stdout, 'MATCH\n');

  const canary = 'CANARY_SECRET_LOOKING_VALUE_IN_STDIN_999';
  const badIn = cli(['--verify-live', 'trust', '--account', SUB_ACCT], `not json ${canary} {"x":`);
  assert.equal(badIn.status, 2);
  assert.equal(badIn.stdout, '');
  assert.ok(!(badIn.stdout + badIn.stderr).includes(canary));
  assert.ok(!JSON.stringify(c1).includes(SUB_ACCT));
});

test('probe module is offline pure (no child_process, no fetch or http client calls)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  assert.ok(!/from\s+['"]node:child_process['"]/.test(src));
  assert.ok(!src.includes('fetch('));
  assert.ok(!/from\s+['"]node:https?['"]/.test(src));
});

test('CLI --print emits exact builder JSON that passes --check (roundtrip) and is rejected if mutated', () => {
  for (const kind of ['trust', 'permission']) {
    const pr = cli(['--print', kind]);
    assert.equal(pr.status, 0);
    const f = writeTemp(pr.stdout);
    const ck = cli(['--check', f, kind]);
    assert.equal(ck.status, 0, ck.stdout + ck.stderr);
    assert.match(ck.stdout, /^OK placeholder-form policy sha256=[0-9a-f]{64}\n$/);
  }
  const badPrint = cli(['--print', 'bogus']);
  assert.equal(badPrint.status, 2);
});

test('module entry point check works when invoked through symlink-free real path (pathToFileURL sanity)', () => {
  assert.ok(SCRIPT.startsWith('/'));
  assert.equal(typeof pathToFileURL(SCRIPT).href, 'string');
});
