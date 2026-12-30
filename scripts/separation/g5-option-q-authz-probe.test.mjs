import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  buildPermissionPolicy, buildTrustPolicy, canonicalPolicyForm, policySha256, lintPolicyText,
  evaluateTrust, runOfflineProbe, main, buildExpectations, PRINCIPAL_LABEL, SUBJECT, WORKFLOW_REF, AUDIENCE, MAX_SESSION_DURATION, ROLE_NAME, ENVIRONMENT_NAME, OIDC_PROVIDER_SUFFIX,
} from './g5-option-q-authz-probe.mjs';
import * as probeNs from './g5-option-q-authz-probe.mjs';
import { runProbe, globMatch, evaluateRequest } from './agent-roles-authz-probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = realpathSync(join(HERE, 'g5-option-q-authz-probe.mjs'));
const SUB_ACCT = '000000000000';

function cli(args = [], input) {
  const r = spawnSync('node', [SCRIPT, ...args], { input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

test('constants and role/environment/workflow pins are exact literal strings (catches builder constant drift)', () => {
  assert.equal(SUBJECT, 'repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site');
  assert.equal(WORKFLOW_REF, 'mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main');
  assert.equal(AUDIENCE, 'sts.amazonaws.com');
  assert.equal(MAX_SESSION_DURATION, 3600);
  assert.equal(probeNs.WORKFLOW_SESSION_DURATION, 1800);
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
  assert.equal(s.Condition.StringEquals['token.actions.githubusercontent.com:sub'], 'repo:mshall@2468189/kiorly-clinic@1228186725:environment:demo-direct-site');
  assert.equal(s.Condition.StringEquals['token.actions.githubusercontent.com:aud'], 'sts.amazonaws.com');
  assert.equal(s.Condition.StringLike['token.actions.githubusercontent.com:job_workflow_ref'], 'mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main');
  for (const v of Object.values(s.Condition.StringEquals)) assert.ok(!/[*?]/.test(v));
  for (const v of Object.values(s.Condition.StringLike)) assert.ok(!/[*?]/.test(v));
});

test('offline probe passes all identity and OIDC cases (counts pinned to 65 identity + 23 trust)', () => {
  const r = runOfflineProbe();
  assert.equal(r.identityTotal, 65, JSON.stringify(r));
  assert.equal(r.trustTotal, 26, JSON.stringify(r));
  assert.equal(r.identityMet, 65);
  assert.equal(r.trustMet, 26);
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
  assert.match(d.stdout, /identity expectations 65\/65 met/);
  assert.match(d.stdout, /oidc trust cases 26\/26 met/);
  const j = JSON.parse(cli(['--json']).stdout);
  assert.equal(j.ok, true);
  assert.equal(j.identityMet, 65);
  assert.equal(j.trustMet, 26);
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
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/from\s+['"]node:child_process['"]/.test(codeOnly));
  assert.ok(!/\b(execSync|execFileSync|spawnSync|spawn|exec)\s*\(/.test(codeOnly));
  assert.ok(!/\bfetch\s*\(/.test(codeOnly));
  assert.ok(!/from\s+['"]node:(https?|net|dgram|child_process)['"]/.test(codeOnly));
  assert.ok(!/\brequire\s*\(\s*['"]/.test(codeOnly));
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

test('T14 revocation trust document has no Resource or Not* fields and is embedded verbatim in design doc', () => {
  const rev = probeNs.REVOCATION_TRUST_DOCUMENT;
  assert.ok(rev, 'REVOCATION_TRUST_DOCUMENT export must exist');
  assert.equal(typeof probeNs.lintTrustDocumentForResource, 'function');
  assert.deepEqual(probeNs.lintTrustDocumentForResource(rev), []);
  for (const s of rev.Statement) {
    assert.equal(s.Effect, 'Deny');
    assert.ok(!('Resource' in s) && !('NotResource' in s) && !('NotPrincipal' in s) && !('NotAction' in s));
  }
  const bad = JSON.parse(JSON.stringify(rev));
  bad.Statement[0].Resource = '*';
  assert.ok(probeNs.lintTrustDocumentForResource(bad).some((e) => e.includes('Resource')));
  const docPath = join(HERE, '../../_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md');
  const doc = readFileSync(docPath, 'utf8');
  assert.ok(doc.includes(JSON.stringify(rev, null, 2)), 'design doc must embed REVOCATION_TRUST_DOCUMENT pretty JSON verbatim');
});

test('T15 policySha256 canonical form never drops unknown keys, NotAction semantics or missing Version', () => {
  const perm = buildPermissionPolicy(SUB_ACCT);
  const baseHash = policySha256(perm);
  const withUnknownStmt = JSON.parse(JSON.stringify(perm));
  withUnknownStmt.Statement[0].ExtraUnknown = 'canary-value-1';
  assert.notEqual(policySha256(withUnknownStmt), baseHash);
  const withUnknownTop = JSON.parse(JSON.stringify(perm));
  withUnknownTop.Id = 'unexpected-policy-id';
  assert.notEqual(policySha256(withUnknownTop), baseHash);
  const noVer = JSON.parse(JSON.stringify(perm));
  delete noVer.Version;
  assert.notEqual(policySha256(noVer), baseHash);

  for (const doc of [withUnknownStmt, withUnknownTop, noVer]) {
    const r = cli(['--verify-live', 'permission', '--account', SUB_ACCT], JSON.stringify(doc));
    assert.equal(r.status, 1);
    assert.equal(r.stdout.trim(), 'MISMATCH');
  }
  // NotAction scalar vs array normalise identically; changed NotAction changes hash
  const n1 = { Version: '2012-10-17', Statement: [{ Effect: 'Deny', Action: 'lambda:*', NotAction: 's3:*', Resource: '*' }] };
  const n2 = { Version: '2012-10-17', Statement: [{ Effect: 'Deny', Action: ['lambda:*'], NotAction: ['s3:*'], Resource: ['*'] }] };
  const n3 = { Version: '2012-10-17', Statement: [{ Effect: 'Deny', Action: 'lambda:*', NotAction: 'ec2:*', Resource: '*' }] };
  assert.equal(policySha256(n1), policySha256(n2));
  assert.notEqual(policySha256(n1), policySha256(n3));
  // semantic builder equivalence still holds (Sid drop and statement order differences)
  const reordered = JSON.parse(JSON.stringify(perm));
  reordered.Statement.reverse();
  reordered.Statement.forEach((s) => { delete s.Sid; });
  assert.equal(policySha256(reordered), baseHash);
});

test('T16 evaluateTrust denies explicit Deny with wildcard Action (sts:*, *) and fails closed on Deny Not* fields', () => {
  const base = { aud: AUDIENCE, sub: SUBJECT, job_workflow_ref: WORKFLOW_REF };
  const trust = buildTrustPolicy(SUB_ACCT);
  const prov = `arn:aws:iam::${SUB_ACCT}:${OIDC_PROVIDER_SUFFIX}`;
  for (const extra of [
    { Effect: 'Deny', Action: 'sts:*', Principal: { Federated: prov } },
    { Effect: 'Deny', Action: '*', Principal: '*' },
    { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', NotPrincipal: { Federated: '*' } },
    { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', NotAction: 's3:*', Principal: { Federated: prov } },
    { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', NotResource: '*', Principal: { Federated: prov } },
  ]) {
    const doc = { ...trust, Statement: [...trust.Statement, extra] };
    assert.equal(evaluateTrust(doc, base, prov), 'deny', JSON.stringify(extra));
  }
  // Real IAM: Deny with a matching-shape condition that does NOT match claims is skipped (Allow applies)
  const nonMatchCondDeny = { ...trust, Statement: [...trust.Statement, { Effect: 'Deny', Action: 'sts:*', Principal: { Federated: prov }, Condition: { StringEquals: { 'token.actions.githubusercontent.com:sub': 'repo:other/x:ref:refs/heads/dev' } } }] };
  assert.equal(evaluateTrust(nonMatchCondDeny, base, prov), 'allow');
  // Unmodelled Deny condition operator (e.g. ArnLike) fails closed to deny rather than ignoring Deny
  const unmodelledOpDeny = { ...trust, Statement: [...trust.Statement, { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', Principal: { Federated: prov }, Condition: { ArnLike: { 'token.actions.githubusercontent.com:sub': '*' } } }] };
  assert.equal(evaluateTrust(unmodelledOpDeny, base, prov), 'deny');
});

test('T17 buildExpectations has concrete requests only and covers all named neighbouring actions and resource boundaries', () => {
  const exp = buildExpectations();
  assert.ok(exp.length >= 60);
  for (const e of exp) {
    assert.ok(!/[*?]/.test(e.action), `wildcard request action not allowed in runProbe rows: ${e.id}`);
    assert.ok(!/[*?]/.test(e.resource), `wildcard request resource not allowed in runProbe rows: ${e.id}`);
    assert.ok(e.expect === 'allow' || e.expect === 'deny');
  }
  const actions = new Set(exp.map((e) => e.action));
  const requiredActions = [
    'lambda:InvokeFunction', 'lambda:GetFunctionConfiguration', 'lambda:UpdateFunctionCode', 'lambda:UpdateFunctionConfiguration',
    'lambda:CreateFunction', 'lambda:DeleteFunction', 'lambda:PublishVersion', 'lambda:AddPermission', 'lambda:RemovePermission',
    'lambda:UpdateAlias', 'lambda:PutFunctionConcurrency', 'lambda:SetReservedConcurrency', 'lambda:InvokeAsync', 'lambda:ListFunctions',
    'cloudformation:DescribeStacks', 'cloudformation:DescribeStackResources', 'cloudformation:CreateStack', 'cloudformation:UpdateStack', 'cloudformation:DeleteStack',
    'iam:PassRole', 'iam:CreateRole', 'iam:PutRolePolicy', 'iam:AttachRolePolicy', 'iam:UpdateAssumeRolePolicy', 'iam:CreateAccessKey', 'iam:DeleteRole',
    'secretsmanager:GetSecretValue', 'secretsmanager:PutSecretValue', 'secretsmanager:CreateSecret',
    's3:GetObject', 's3:PutObject', 's3:DeleteObject', 's3:ListBucket',
    'dynamodb:GetItem', 'rds:DescribeDBInstances', 'logs:FilterLogEvents', 'logs:PutLogEvents',
    'kms:Decrypt', 'kms:Encrypt', 'kms:GenerateDataKey', 'ssm:SendCommand', 'ssm:GetParameter', 'ssm:GetParameters',
    'sts:AssumeRole', 'ec2:DescribeInstances', 'ec2:RunInstances', 'ecs:RunTask', 'apprunner:StartDeployment',
  ];
  for (const a of requiredActions) assert.ok(actions.has(a), `required action missing from buildExpectations: ${a}`);
  // named specific cases
  const ids = new Set(exp.map((e) => e.id));
  for (const id of ['allow-invoke-demo-fn-qualified-version', 'allow-invoke-demo-fn-qualified-alias', 'deny-describe-sibling-prefix-stack-demo2', 'deny-describe-demo-name-no-stack-id', 'deny-describe-cross-account-demo-name']) {
    assert.ok(ids.has(id), `missing expectation id ${id}`);
  }
  // stack resource pattern boundary via globMatch (includes string patterns stack/* style queries without wildcard request in runProbe)
  const cfnPat = buildPermissionPolicy(SUB_ACCT).Statement[1].Resource;
  assert.equal(cfnPat, `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/kiorly-clinics-management-demo/*`);
  assert.ok(globMatch(cfnPat, `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/kiorly-clinics-management-demo/some-stack-id`, false));
  assert.ok(!globMatch(cfnPat, `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/kiorly-clinics-management-demo-other/some-stack-id`, false));
  assert.ok(!globMatch(cfnPat, `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/kiorly-clinics-management-demo`, false));
  assert.ok(!globMatch(cfnPat, `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/platform-split-stack/some-id`, false));
  // shipped policy itself has NO wildcard Action and NO bare function:* or stack/* resource
  const perm = buildPermissionPolicy(SUB_ACCT);
  for (const s of perm.Statement) {
    const acts = Array.isArray(s.Action) ? s.Action : [s.Action];
    for (const a of acts) assert.ok(!/[*?]/.test(a), `policy action wildcard forbidden: ${a}`);
    const rs = Array.isArray(s.Resource) ? s.Resource : [s.Resource];
    for (const r of rs) {
      assert.ok(!r.endsWith(':function:*') && !r.endsWith(':stack/*'), `bare wildcard resource forbidden: ${r}`);
      assert.equal((r.match(/\*/g) || []).length, 1, 'exactly one trailing suffix wildcard per resource pattern');
    }
  }
});

test('T18 runProbe flags widened wildcard policy grants against deny expectations (red-positive oracle control)', () => {
  assert.equal(typeof probeNs.buildOfflinePolicies, 'function');
  const basePol = probeNs.buildOfflinePolicies(SUB_ACCT);
  const fnA = `arn:aws:lambda:eu-central-1:${SUB_ACCT}:function:kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ`;
  // wildcard policy-grant mutants must be CAUGHT by runProbe comparing against concrete deny expectations
  const widenedCases = [
    { name: 'lambda:*', mutate: (s) => { s.Statement[0].Action = 'lambda:*'; }, action: 'lambda:DeleteFunction', resource: fnA },
    { name: 'iam:*', mutate: (s) => { s.Statement.push({ Effect: 'Allow', Action: 'iam:*', Resource: '*' }); }, action: 'iam:PassRole', resource: `arn:aws:iam::${SUB_ACCT}:role/some-other-role` },
    { name: 'cloudformation:*', mutate: (s) => { s.Statement[1].Action = 'cloudformation:*'; }, action: 'cloudformation:DeleteStack', resource: `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/kiorly-clinics-management-demo/some-id` },
    { name: 'secretsmanager:*', mutate: (s) => { s.Statement.push({ Effect: 'Allow', Action: 'secretsmanager:*', Resource: '*' }); }, action: 'secretsmanager:PutSecretValue', resource: `arn:aws:secretsmanager:eu-central-1:${SUB_ACCT}:secret:test/x` },
    { name: 's3:*', mutate: (s) => { s.Statement.push({ Effect: 'Allow', Action: 's3:*', Resource: '*' }); }, action: 's3:PutObject', resource: 'arn:aws:s3:::synthetic-bucket/x' },
    { name: 'bare stack/* resource grant', mutate: (s) => { s.Statement[1].Resource = `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/*`; }, action: 'cloudformation:DescribeStacks', resource: `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/platform-split-stack/some-id` },
    { name: 'bare function:* resource grant', mutate: (s) => { s.Statement[0].Resource = `arn:aws:lambda:eu-central-1:${SUB_ACCT}:function:*`; }, action: 'lambda:InvokeFunction', resource: `arn:aws:lambda:eu-central-1:${SUB_ACCT}:function:pilot-DbSeedFn-x` },
  ];
  for (const wc of widenedCases) {
    const policies = JSON.parse(JSON.stringify(basePol));
    const polDoc = policies.principals[PRINCIPAL_LABEL].identityPolicies[0];
    wc.mutate(polDoc);
    const ex = [{ id: `wc-${wc.name}`, principal: PRINCIPAL_LABEL, action: wc.action, resource: wc.resource, expect: 'deny', category: 'deny' }];
    const r = runProbe(policies, ex);
    assert.equal(r.ok, false, `widened wildcard grant was NOT caught: ${wc.name}`);
    assert.equal(r.results[0].actual, 'allow', `oracle must show widened policy actually grants ${wc.name}`);
    // unmutated policy must still deny that exact concrete request
    const clean = runProbe(basePol, ex);
    assert.equal(clean.ok, true, `clean policy unexpectedly allowed ${wc.name}`);
    assert.equal(clean.results[0].actual, 'deny');
    // and wildcard requests themselves are explicitly indeterminate in donor evaluateRequest (never counted as verified deny)
    assert.equal(evaluateRequest(basePol, { principal: PRINCIPAL_LABEL, action: 'lambda:*', resource: fnA }).decision, 'indeterminate');
    assert.equal(evaluateRequest(basePol, { principal: PRINCIPAL_LABEL, action: 'lambda:InvokeFunction', resource: `arn:aws:cloudformation:eu-central-1:${SUB_ACCT}:stack/*` }).decision, 'indeterminate');
  }
});

function docSections456() {
  const doc = readFileSync(join(HERE, '../../_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md'), 'utf8');
  return doc.slice(doc.indexOf('### 4.2'));
}

function bashFencesOf(text) {
  const out = [];
  const re = /```bash\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text)) !== null) out.push(m[1]);
  return out;
}

test('T19 section 5 rollback is complete (steps 1-4, role deletion, tofu revert path, self-contained non-vacuous revoke sim)', () => {
  const full = readFileSync(join(HERE, '../../_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md'), 'utf8');
  const s5 = full.slice(full.indexOf('## 5. Revocation'), full.indexOf('## 6.'));
  assert.ok(s5.length > 6000, 'section 5 must be complete, not truncated');
  for (const marker of [
    'Step 1', 'Step 2', 'Step 3', 'Step 4', 'delete-role-policy', 'update-assume-role-policy', 'delete-role',
    'list-attached-role-policies', 'reviewed revert PR', 'revert PR', 'AWS_G5_VERIFICATION_ROLE_ARN',
    'demo-direct-site', 'REVOKE_SIM_FAIL_COUNT', 'REVOKE_SIM', 'tofu plan', 'tofu apply', 'saved-plan',
  ]) assert.ok(s5.toLowerCase().includes(marker.toLowerCase()), 'section 5 missing marker: ' + marker);
  const revBlocks = bashFencesOf(s5).filter((b) => b.includes('REVOKE_SIM_FAIL_COUNT'));
  assert.equal(revBlocks.length, 1, 'exactly one self-contained revoke simulation block');
  const rb = revBlocks[0];
  for (const localDef of ['ROLE_ARN=', 'DEMO_FN_ARN=', 'DEMO_STACK_ARN=', 'sim_one() {']) assert.ok(rb.includes(localDef), 'revoke block must self-define ' + localDef);
  for (const lbl of ['sim_one A01 ', 'sim_one A03 ', 'sim_one A04 ']) assert.ok(rb.includes(lbl), 'revoke block must verify formerly allowed ' + lbl.trim());
  for (const l of rb.split('\n').filter((l) => l.startsWith('sim_one '))) assert.ok(l.includes(' implicitDeny ||'), 'every revoke sim call expects implicitDeny: ' + l);
  for (const fence of bashFencesOf(s5)) assert.ok(!fence.includes('Resource'), 'no bash fence in section 5 may pass Resource in a trust policy');
  assert.ok(!s5.includes('"Resource":'), 'no JSON block in section 5 contains a Resource field');
});

test('T20 Environment readback jq avoids // on booleans and all gating commands are present with narrow queries', () => {
  const s = docSections456();
  assert.ok(!s.includes('protected_branches //'), 'jq // on protected_branches turns false into true');
  assert.ok(!s.includes('custom_branch_policies //'), 'jq // on boolean must not be used for expected-boolean checks');
  assert.ok(s.includes('REVIEWER_DISTINCT_FROM_DISPATCH'), 'exact REVIEWER_DISTINCT_FROM_DISPATCH command must be present');
  assert.ok(s.includes('ALLOWLIST_MATCH'), 'exact ALLOWLIST_MATCH command must be present');
  const allowFence = bashFencesOf(s).find((b) => b.includes('ALLOWLIST_MATCH')) || '';
  assert.ok(allowFence.includes('Environment.Variables.SEED_ALLOWED_OPERATIONS'), 'allowlist command must query single scalar SEED_ALLOWED_OPERATIONS');
  const reviewerFence = bashFencesOf(s).find((b) => b.includes('REVIEWER_DISTINCT_FROM_DISPATCH')) || '';
  assert.ok(reviewerFence.includes('gh api user') && reviewerFence.includes('reviewer.login'), 'reviewer distinct command must compare dispatch login to reviewer logins');
  assert.ok(!reviewerFence.includes("write('") || !reviewerFence.includes('DISP_LOGIN +'), 'reviewer comparison must not print logins');
  for (const fence of bashFencesOf(s)) {
    for (const line of fence.split('\n')) {
      if (line.includes('lambda get-function-configuration') || line.includes('lambda", "get-function-configuration')) {
        assert.ok(line.includes('--query'), 'every get-function-configuration line must carry a narrow --query: ' + line.slice(0, 80));
        assert.ok(!/--query\s+(['"]?)Environment\.Variables\1(\s|$)/.test(line), 'never select raw Environment.Variables object: ' + line.slice(0, 80));
      }
    }
  }
});

test('T21 all sitting bash blocks are comment-free, have no set -e and no unfilled placeholder tokens (interactive-shell safe)', () => {
  const fences = bashFencesOf(docSections456());
  assert.ok(fences.length >= 6, 'expected multiple sitting bash blocks, found ' + fences.length);
  for (const f of fences) {
    assert.ok(!f.includes('#'), 'bash block contains a # character (unsafe to paste in interactive zsh): ' + f.slice(0, 60));
    assert.ok(!/\bset\s+-[a-z]*e/.test(f), 'bash block contains set -e variant (would close interactive shell on MISMATCH)');
    assert.ok(!/__[A-Z]{3,}__/.test(f), 'bash block contains placeholder token');
  }
});

// Sitting-block execution harness: runs the design doc's own bash blocks against strict aws/gh shims.
// The shims reject what the real CLIs reject (gh 2.63.2: no --limit on `variable list`, --jq needs --json;
// IAM Role has no InstanceProfile member) so a broken command cannot pass here.
const AWS_SHIM = `#!/usr/bin/env node
const S = JSON.parse(process.env.SHIM_STATE || '{}');
const a = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf(n); return i < 0 ? undefined : a[i + 1]; };
const out = (s) => { process.stdout.write(String(s) + '\\n'); process.exit(0); };
const fail = (code, op) => { process.stderr.write('\\nAn error occurred (' + code + ') when calling the ' + op + ' operation: shim\\n'); process.exit(254); };
const q = opt('--query');
const op = a[0] + ' ' + a[1];
if (process.env.SHIM_LOG) require('node:fs').appendFileSync(process.env.SHIM_LOG, op + '\\n');
if (op === 'sts get-caller-identity') { if (S.stsError) fail('ExpiredToken', 'GetCallerIdentity'); out(S.account ?? '000000000000'); }
if (S.readError && /^iam (get|list)-/.test(op)) fail(S.readError, 'Read');
if (op === 'cloudformation describe-stacks') out(S.fnName ?? 'kiorly-clinics-management-demo-DbSeedFnShim-1');
if (op === 'iam get-role') {
  if (S.getRoleError) fail(S.getRoleError, 'GetRole');
  if (q === 'Role.AssumeRolePolicyDocument') out(JSON.stringify(S.trust ?? {}));
  if (q === 'Role.MaxSessionDuration') out(3600);
  if (q === 'Role.InstanceProfile') out('None');
}
if (op === 'iam get-role-policy') out('{}');
if (op === 'iam get-open-id-connect-provider') { if (S.noProvider) fail('NoSuchEntity', 'GetOpenIDConnectProvider'); out(S.audienceMissing ? 'False' : 'True'); }
if (op === 'iam list-instance-profiles-for-role' && q === 'length(InstanceProfiles)') out(S.instanceProfiles ?? 0);
if (op === 'iam list-role-policies') out(1);
if (op === 'iam list-attached-role-policies') out(0);
if (op === 'iam update-assume-role-policy') { if (S.updateError) fail(S.updateError, 'UpdateAssumeRolePolicy'); process.exit(0); }
if (op === 'iam delete-role-policy') { if (S.deleteError) fail(S.deleteError, 'DeleteRolePolicy'); process.exit(0); }
if (op === 'iam delete-role') { if (S.deleteError) fail(S.deleteError, 'DeleteRole'); process.exit(0); }
if (op === 'iam simulate-principal-policy') out(S.decision ?? 'implicitDeny');
process.stderr.write('aws: unsupported shim call\\n'); process.exit(252);
`;

const GH_SHIM = `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const S = JSON.parse(process.env.SHIM_STATE || '{}');
const a = process.argv.slice(2);
const bad = (m) => { process.stderr.write(m + '\\n'); process.exit(1); };
const takes = a[0] === 'variable' ? ['--repo', '--json', '--jq'] : ['--jq'];
const flags = {}; const pos = [];
for (let i = 0; i < a.length; i++) {
  if (!a[i].startsWith('--')) { pos.push(a[i]); continue; }
  if (a[i] === '--paginate' && a[0] === 'api') continue;
  if (!takes.includes(a[i])) bad('unknown flag: ' + a[i]);
  flags[a[i]] = a[++i];
}
let data;
if (pos[0] === 'variable' && pos[1] === 'list') {
  if (flags['--jq'] && !flags['--json']) bad('cannot use --jq without specifying --json');
  if (S.ghError) bad('HTTP 401');
  data = S.variables ?? [];
} else if (pos[0] === 'api') {
  if (S.ghError) bad('HTTP 401');
  if (pos[1] === 'user') data = { login: 'dispatcher' };
  else if (pos[1].endsWith('/actions/oidc/customization/sub')) data = S.oidc;
  else if (pos[1].endsWith('/deployment-branch-policies')) data = S.policies;
  else if (pos[1].endsWith('/environments')) data = { environments: (S.environments ?? []).map((name) => ({ name })) };
  else data = S.environment;
} else bad('unsupported shim call');
const r = spawnSync('jq', ['-rc', flags['--jq']], { input: JSON.stringify(data), encoding: 'utf8' });
process.stdout.write(r.stdout); process.exit(r.status);
`;

function runBlock(marker, state = {}) {
  const found = bashFencesOf(docSections456()).filter((b) => b.includes(marker));
  assert.equal(found.length, 1, `exactly one sitting block containing ${marker}, found ${found.length}`);
  return runFence(found[0], state);
}

function runFence(fence, state) {
  const dir = mkdtempSync(join(tmpdir(), 'q880-shim-'));
  writeFileSync(join(dir, 'aws'), AWS_SHIM, { mode: 0o755 });
  writeFileSync(join(dir, 'gh'), GH_SHIM, { mode: 0o755 });
  const log = join(dir, 'calls');
  writeFileSync(log, '');
  const r = spawnSync('bash', ['--noprofile', '--norc'], {
    input: fence.replaceAll('<12-digit TEST account id>', SUB_ACCT),
    cwd: join(HERE, '../..'),
    encoding: 'utf8',
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, SHIM_STATE: JSON.stringify(state), SHIM_LOG: log },
  });
  const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
  rmSync(dir, { recursive: true, force: true });
  return { out: r.stdout.trim().split('\n'), all: r.stdout + r.stderr, calls };
}

test('T22 step 4 post-rollback block prints variable count, environment presence and role absent only on NoSuchEntity', () => {
  const gone = runBlock('VARIABLE_COUNT', { getRoleError: 'NoSuchEntity' });
  assert.deepEqual(gone.out, ['VARIABLE_COUNT 0', 'ENVIRONMENT_PRESENT false', 'ROLE_ABSENT'], gone.all);
  const there = runBlock('VARIABLE_COUNT', { variables: [{ name: 'G5_J2_CLASS_D_CHOICE' }], environments: ['demo-direct-site'] });
  assert.deepEqual(there.out, ['VARIABLE_COUNT 1', 'ENVIRONMENT_PRESENT true', 'ROLE_PRESENT'], there.all);
  for (const getRoleError of ['AccessDenied', 'ExpiredToken', 'InvalidClientTokenId']) {
    assert.equal(runBlock('VARIABLE_COUNT', { getRoleError }).out[2], 'STOP_ROLE_STATE_UNKNOWN', getRoleError);
  }
  const noGh = runBlock('VARIABLE_COUNT', { ghError: true, getRoleError: 'NoSuchEntity' });
  assert.deepEqual(noGh.out.slice(0, 2), ['STOP_VARIABLE_READ_FAILED', 'STOP_ENVIRONMENT_READ_FAILED'], noGh.all);
});

test('T23 attached instance profiles are really counted (Role.InstanceProfile does not exist in the IAM API)', () => {
  assert.ok(!readFileSync(join(HERE, '../../_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md'), 'utf8').includes("--query 'Role.InstanceProfile'"));
  assert.equal(runBlock('list-instance-profiles-for-role', { instanceProfiles: 0 }).out.at(-1), '0');
  assert.equal(runBlock('list-instance-profiles-for-role', { instanceProfiles: 1 }).out.at(-1), '1');
});

test('T24 trust revocation reports the update exit status and reads the trust document back', () => {
  const ok = runBlock('update-assume-role-policy', { trust: probeNs.REVOCATION_TRUST_DOCUMENT });
  assert.deepEqual(ok.out, ['TRUST_UPDATE_OK', 'MATCH'], ok.all);
  const failed = runBlock('update-assume-role-policy', { updateError: 'AccessDenied', trust: buildTrustPolicy(SUB_ACCT) });
  assert.deepEqual(failed.out, ['STOP_TRUST_UPDATE_FAILED', 'MISMATCH'], failed.all);
});

test('T25 role deletion block never hides a failed delete', () => {
  assert.deepEqual(runBlock('iam delete-role --role-name').out, ['ROLE_DELETE_OK']);
  assert.deepEqual(runBlock('iam delete-role --role-name', { deleteError: 'NoSuchEntity' }).out, ['ROLE_ALREADY_ABSENT']);
  assert.deepEqual(runBlock('iam delete-role --role-name', { deleteError: 'AccessDenied' }).out, ['STOP_ROLE_DELETE_FAILED']);
});

test('T26 revoke simulation cannot pass vacuously when the Demo function name is unresolved', () => {
  const good = runBlock('REVOKE_SIM_FAIL_COUNT');
  assert.deepEqual(good.out, ['DEMO_FN_RESOLVED true', 'A01 PASS', 'A03 PASS', 'A04 PASS', 'REVOKE_SIM_FAIL_COUNT 0'], good.all);
  for (const fnName of ['', 'None', 'some-other-function']) {
    const r = runBlock('REVOKE_SIM_FAIL_COUNT', { fnName });
    assert.deepEqual(r.out, ['DEMO_FN_RESOLVED false', 'A01 STOP', 'A03 STOP', 'A04 STOP', 'REVOKE_SIM_FAIL_COUNT 3'], `${fnName}: ${r.all}`);
  }
});

test('T27 reviewer check refuses Team reviewers and branch policy readback shows the policy type', () => {
  const env = (reviewers) => ({ environment: { protection_rules: [{ type: 'required_reviewers', reviewers }] } });
  const user = { type: 'User', reviewer: { login: 'human' } };
  assert.deepEqual(runBlock('REVIEWER_DISTINCT_FROM_DISPATCH', env([user])).out, ['REVIEWER_DISTINCT_FROM_DISPATCH true']);
  assert.deepEqual(runBlock('REVIEWER_DISTINCT_FROM_DISPATCH', env([user, { type: 'Team', reviewer: { slug: 't' } }])).out, ['REVIEWER_DISTINCT_FROM_DISPATCH false']);
  const r = runBlock('deployment-branch-policies', { environment: { protection_rules: [], deployment_branch_policy: {} }, policies: { total_count: 1, branch_policies: [{ name: 'main', type: 'tag' }] } });
  assert.ok(r.out.at(-1).includes('"type":"tag"'), r.all);
});

test('T28 --verify-live revoked matches only the revocation trust document', () => {
  const ok = cli(['--verify-live', 'revoked'], JSON.stringify(probeNs.REVOCATION_TRUST_DOCUMENT));
  assert.equal(ok.stdout, 'MATCH\n', ok.stderr);
  const live = cli(['--verify-live', 'revoked'], JSON.stringify(buildTrustPolicy(SUB_ACCT)));
  assert.equal(live.status, 1);
  assert.equal(live.stdout, 'MISMATCH\n');
  assert.equal(cli(['--verify-live', 'revoked'], '').status, 2);
});

const awsFences = () => bashFencesOf(docSections456()).filter((f) => /\baws (iam|lambda|cloudformation|sts) /.test(f));

test('T29 every AWS block confirms the TEST account first: a wrong or unreadable account STOPs with no other AWS call', () => {
  const fences = awsFences();
  assert.ok(fences.length >= 9, `expected the sitting AWS blocks, found ${fences.length}`);
  for (const [state, label] of [[{ account: '111111111111' }, 'STOP_WRONG_ACCOUNT'], [{ stsError: true }, 'STOP_ACCOUNT_READ_FAILED']]) {
    for (const f of fences) {
      const r = runFence(f, { ...state, getRoleError: 'NoSuchEntity', deleteError: 'NoSuchEntity' });
      assert.ok(r.out.includes(label), `${label} missing: ${f.slice(0, 120)} -> ${r.all}`);
      assert.deepEqual(r.calls, ['sts get-caller-identity'], f.slice(0, 120));
      assert.ok(!/ROLE_|PASS|^MATCH|ALLOWLIST_MATCH|TRUST_UPDATE|_OK$/m.test(r.all), r.all);
      assert.ok(!r.all.includes('111111111111'), 'account id must not be printed');
    }
  }
});

test('T30 failed IAM reads print a STOP label instead of nothing', () => {
  const v = runBlock('list-instance-profiles-for-role', { readError: 'AccessDenied' }).out.slice(-4);
  assert.deepEqual(v, ['STOP_INLINE_COUNT_READ_FAILED', 'STOP_ATTACHED_COUNT_READ_FAILED', 'STOP_SESSION_DURATION_READ_FAILED', 'STOP_INSTANCE_PROFILE_READ_FAILED']);
  const d = runBlock('iam delete-role-policy', { readError: 'AccessDenied', deleteError: 'AccessDenied' });
  assert.deepEqual(d.out, ['STOP_POLICY_DELETE_FAILED', 'STOP_INLINE_COUNT_READ_FAILED', 'STOP_ATTACHED_COUNT_READ_FAILED'], d.all);
});

test('T31 administrator bypass is turned off in the UI and read back as can_admins_bypass false', () => {
  const run = (environment, extra = {}) => runBlock('can_admins_bypass', { environment, ...extra }).out;
  assert.deepEqual(run({ can_admins_bypass: false }), ['ADMIN_BYPASS_DISABLED true']);
  assert.deepEqual(run({ can_admins_bypass: true }), ['STOP_ADMIN_BYPASS_ENABLED']);
  assert.deepEqual(run({}), ['STOP_ADMIN_BYPASS_READ_FAILED']);
  assert.deepEqual(run({ can_admins_bypass: false }, { ghError: true }), ['STOP_ADMIN_BYPASS_READ_FAILED']);
  const doc = readFileSync(join(HERE, '../../_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md'), 'utf8');
  assert.ok(doc.includes('Allow administrators to bypass configured protection rules'));
  assert.ok(!doc.includes('no parameter to disable administrator bypass** of Environment protection rules (the complete'));
});

const readRepo = (p) => readFileSync(join(HERE, '../..', p), 'utf8');
const DOC_PATH = '_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md';

test('T32 trusted subject is the immutable form recorded for this repository, and nothing else', () => {
  const prefix = readRepo('infra/tofu/bootstrap/variables.tf').match(/"mshall\/kiorly-clinic"\s*=\s*\{[^}]*subject_prefix\s*=\s*"([^"]+)"/)[1];
  assert.equal(SUBJECT, `${prefix}:environment:${ENVIRONMENT_NAME}`);
  const t = buildTrustPolicy(SUB_ACCT);
  assert.equal(t.Statement[0].Condition.StringEquals['token.actions.githubusercontent.com:sub'], SUBJECT);
  const prov = `arn:aws:iam::${SUB_ACCT}:${OIDC_PROVIDER_SUFFIX}`;
  for (const sub of [
    'repo:mshall/kiorly-clinic:environment:demo-direct-site',
    SUBJECT.replace('@2468189', '@2468180'),
    SUBJECT.replace('@1228186725', '@1228186720'),
  ]) assert.equal(evaluateTrust(t, { aud: AUDIENCE, sub, job_workflow_ref: WORKFLOW_REF }, prov), 'deny', sub);
  const ids = probeNs.buildTrustCases().map((c) => c.id);
  for (const id of ['deny-name-based-sub', 'deny-other-owner-id', 'deny-other-repo-id']) assert.ok(ids.includes(id), id);
  assert.ok(readRepo(DOC_PATH).includes(`subjects             = ["${SUBJECT}"]`));
});

test('T33 sitting re-reads the OIDC subject prefix and STOPs on any difference', () => {
  const good = { use_default: true, use_immutable_subject: true, sub_claim_prefix: SUBJECT.replace(':environment:demo-direct-site', '') };
  const run = (oidc, extra = {}) => runBlock('actions/oidc/customization/sub', { oidc, ...extra }).out;
  assert.deepEqual(run(good), ['SUB_PREFIX_MATCH true']);
  for (const bad of [{ use_immutable_subject: false }, { use_default: false }, { sub_claim_prefix: 'repo:mshall/kiorly-clinic' }]) {
    assert.deepEqual(run({ ...good, ...bad }), ['STOP_SUB_PREFIX_MISMATCH'], JSON.stringify(bad));
  }
  assert.deepEqual(run(good, { ghError: true }), ['STOP_SUB_PREFIX_READ_FAILED']);
});

test('T34 role session duration is one IAM accepts, and the workflow asks for less', () => {
  assert.ok(MAX_SESSION_DURATION >= 3600 && MAX_SESSION_DURATION <= 43200, 'IAM CreateRole accepts 3600..43200 only');
  assert.ok(probeNs.WORKFLOW_SESSION_DURATION >= 900 && probeNs.WORKFLOW_SESSION_DURATION < MAX_SESSION_DURATION);
  const doc = readRepo(DOC_PATH);
  assert.ok(doc.includes(`max_session_duration = ${MAX_SESSION_DURATION}`));
  assert.ok(doc.includes(`role-duration-seconds: ${probeNs.WORKFLOW_SESSION_DURATION}`));
  assert.ok(!/MaxSessionDuration`? *=? *1800/.test(doc));
});

test('T35 account gate also confirms the GitHub OIDC provider exists in the TEST account', () => {
  const run = (state) => runBlock('TEST_ACCOUNT_CONFIRMED', state).out;
  assert.deepEqual(run({}), ['TEST_ACCOUNT_CONFIRMED', 'OIDC_PROVIDER_PRESENT true']);
  assert.deepEqual(run({ noProvider: true }), ['TEST_ACCOUNT_CONFIRMED', 'STOP_OIDC_PROVIDER_NOT_CONFIRMED']);
  assert.deepEqual(run({ audienceMissing: true }), ['TEST_ACCOUNT_CONFIRMED', 'STOP_OIDC_PROVIDER_NOT_CONFIRMED']);
});

test('T36 unknown statement keys named like prototype members still change the hash', () => {
  const perm = buildPermissionPolicy(SUB_ACCT);
  for (const k of ['constructor', 'toString', 'hasOwnProperty']) {
    const m = JSON.parse(JSON.stringify(perm));
    m.Statement[0][k] = 'x';
    assert.notEqual(policySha256(m), policySha256(perm), k);
  }
});
