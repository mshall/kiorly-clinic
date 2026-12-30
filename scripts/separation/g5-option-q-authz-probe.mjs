#!/usr/bin/env node
// Q-880 G5 Option Q: offline least-privilege permission and GitHub OIDC trust probe for the dedicated TEST verification principal.
// Reuses runProbe/globMatch from agent-roles-authz-probe.mjs (PR 1044) and strictParse from g2-policy-build.mjs (PR 1065). No network, no AWS, no child_process.
// Policy design source: _docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md (Option Q of class D card; privileged apply in sitting only).
//
// Usage:
//   node g5-option-q-authz-probe.mjs [--json]                  -> run all offline identity (runProbe) and OIDC trust cases; exit 0 all met, 1 any unmet, 2 internal
//   node g5-option-q-authz-probe.mjs --check <file> <trust|permission>  -> exact canonical allow-list lint; exit 0 OK, 1 findings, 2 usage/read error
//   node g5-option-q-authz-probe.mjs --hash <trust|permission> [--account <12 digits>]  -> semantic policy sha256 (placeholder <ACCOUNT> if --account omitted)
//   <trust json>  | node g5-option-q-authz-probe.mjs --verify-live revoked  -> same output, compared with REVOCATION_TRUST_DOCUMENT
//   <policy json> | node g5-option-q-authz-probe.mjs --verify-live <trust|permission> [--account <12 digits>]  -> prints MATCH (exit 0) or MISMATCH (exit 1), or INVALID_POLICY_INPUT (exit 2); never prints policy content
import { readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runProbe, globMatch } from './agent-roles-authz-probe.mjs';
import { strictParse } from './g2-policy-build.mjs';

export const ROLE_NAME = 'kiorly-test-g5-j2-verification';
export const ENVIRONMENT_NAME = 'demo-direct-site';
export const WORKFLOW_REF = 'mshall/kiorly-clinic/.github/workflows/demo-direct-site.yml@refs/heads/main';
// This repository emits GitHub's immutable subject (use_immutable_subject: true); see infra/tofu/bootstrap/variables.tf subject_prefix.
export const SUBJECT_PREFIX = 'repo:mshall@2468189/kiorly-clinic@1228186725';
export const SUBJECT = `${SUBJECT_PREFIX}:environment:demo-direct-site`;
export const AUDIENCE = 'sts.amazonaws.com';
export const MAX_SESSION_DURATION = 3600; // IAM minimum for a role (CreateRole accepts 3600..43200)
export const WORKFLOW_SESSION_DURATION = 1800; // workflow role-duration-seconds: exceeds job timeout-minutes 20 with margin
export const OIDC_PROVIDER_SUFFIX = 'oidc-provider/token.actions.githubusercontent.com';
export const PRINCIPAL_LABEL = 'g5-option-q-verification-model';

// IAM role trust policy for REVOCATION ONLY (never an Allow). IAM forbids `Resource`/`NotResource` in role trust documents.
export const REVOCATION_TRUST_DOCUMENT = Object.freeze({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'DisabledByRevocation',
      Effect: 'Deny',
      Action: 'sts:AssumeRoleWithWebIdentity',
      Principal: '*',
    },
  ],
});

export function lintTrustDocumentForResource(doc) {
  const errors = [];
  if (!isObj(doc) || !Array.isArray(doc.Statement) || doc.Statement.length === 0) return ['trust document must be an object with non-empty Statement array'];
  for (const st of doc.Statement) {
    if (!isObj(st)) { errors.push('statement not object'); continue; }
    for (const badKey of ['Resource', 'NotResource', 'NotPrincipal', 'NotAction']) if (badKey in st) errors.push(`trust statement contains forbidden key ${badKey}`);
  }
  return errors;
}

export function buildPermissionPolicy(account = '<ACCOUNT>') {
  return {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'DemoSeedLambdaConfigAndInvoke',
        Effect: 'Allow',
        Action: ['lambda:InvokeFunction', 'lambda:GetFunctionConfiguration'],
        Resource: `arn:aws:lambda:eu-central-1:${account}:function:kiorly-clinics-management-demo-DbSeedFn*`,
      },
      {
        Sid: 'DemoStackDescribe',
        Effect: 'Allow',
        Action: 'cloudformation:DescribeStacks',
        Resource: `arn:aws:cloudformation:eu-central-1:${account}:stack/kiorly-clinics-management-demo/*`,
      },
    ],
  };
}

export function buildTrustPolicy(account = '<ACCOUNT>') {
  // Shape emitted by infra/tofu/modules/aws/ci-oidc (StringEquals on aud/sub; StringLike on exact job_workflow_ref without wildcards)
  return {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Action: 'sts:AssumeRoleWithWebIdentity',
        Principal: { Federated: `arn:aws:iam::${account}:${OIDC_PROVIDER_SUFFIX}` },
        Condition: {
          StringEquals: {
            'token.actions.githubusercontent.com:aud': AUDIENCE,
            'token.actions.githubusercontent.com:sub': SUBJECT,
          },
          StringLike: {
            'token.actions.githubusercontent.com:job_workflow_ref': WORKFLOW_REF,
          },
        },
      },
    ],
  };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const canon = (v) => (Array.isArray(v) ? v.map(canon) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);

// Semantic canonical form for comparing against live IAM / OpenTofu readback: normalizes scalar vs single-element arrays and
// AWS key order, sorts Action/Resource/Condition-value lists, drops non-authorizing Sid labels and sorts Statement array.
export function canonicalPolicyForm(doc) {
  if (!isObj(doc) || !Array.isArray(doc.Statement)) return canon(doc);
  const normPrincipal = (p) => {
    if (!isObj(p)) return p;
    return Object.fromEntries(Object.keys(p).sort().map((k) => [k, arr(p[k]).map(String).sort()]));
  };
  const normCond = (c) => {
    if (!isObj(c)) return c;
    return Object.fromEntries(Object.keys(c).sort().map((op) => {
      const m = isObj(c[op]) ? c[op] : null;
      if (!m) return [op, c[op]];
      return [op, Object.fromEntries(Object.keys(m).sort().map((k) => [k, arr(m[k]).map(String).sort()]))];
    }));
  };
  const statements = doc.Statement.map((s) => {
    if (!isObj(s)) return s;
    const out = {};
    if ('Effect' in s) out.Effect = s.Effect;
    if ('Action' in s) out.Action = arr(s.Action).map(String).sort();
    if ('Resource' in s) out.Resource = arr(s.Resource).map(String).sort();
    if ('Principal' in s) out.Principal = normPrincipal(s.Principal);
    if ('NotPrincipal' in s) out.NotPrincipal = isObj(s.NotPrincipal) ? normPrincipal(s.NotPrincipal) : s.NotPrincipal;
    if ('NotAction' in s) out.NotAction = arr(s.NotAction).map(String).sort();
    if ('NotResource' in s) out.NotResource = arr(s.NotResource).map(String).sort();
    if ('Condition' in s) out.Condition = normCond(s.Condition);
    for (const k of Object.keys(s)) if (k !== 'Sid' && !Object.hasOwn(out, k)) out[k] = s[k];
    return out;
  }).map((s) => JSON.stringify(canon(s))).sort();
  const extraTop = {};
  for (const k of Object.keys(doc)) if (k !== 'Version' && k !== 'Statement') extraTop[k] = doc[k];
  return { ...extraTop, Version: 'Version' in doc ? doc.Version : null, Statement: statements.map((x) => JSON.parse(x)) };
}

export function policySha256(doc) {
  return createHash('sha256').update(JSON.stringify(canon(canonicalPolicyForm(doc)))).digest('hex');
}

// Exact file lint (offline artifact): strict JSON (rejects duplicate keys / __proto__) then structural equality with canonical builder.
export function lintPolicyText(text, kind, account = '<ACCOUNT>') {
  if (kind !== 'trust' && kind !== 'permission') return ['unknown policy kind (expected trust or permission)'];
  let parsed;
  try { parsed = strictParse(text); } catch { return ['invalid strict JSON (syntax, duplicate key, __proto__ or trailing content rejected)']; }
  const want = kind === 'trust' ? buildTrustPolicy(account) : buildPermissionPolicy(account);
  if (JSON.stringify(canon(parsed)) !== JSON.stringify(canon(want))) return ['policy differs from canonical Q-880 builder output (exact statement, action, resource, condition and Sid equality required)'];
  return [];
}

// Pure model of the OIDC trust conditions on buildTrustPolicy shape (reused for negative tests on mutated trust docs too).
// Returns 'allow' or 'deny' only; fail closed on unknown operator, condition key without OIDC prefix, or malformed values.
const OIDC_PREFIX = 'token.actions.githubusercontent.com:';
function statementMatches(s, claims, expectedProviderArn) {
  if (!isObj(s) || typeof expectedProviderArn !== 'string' || expectedProviderArn.length < 20 || /[*?]/.test(expectedProviderArn)) return false;
  if (s.NotAction !== undefined || s.NotPrincipal !== undefined || s.NotResource !== undefined) return false;
  const actions = arr(s.Action);
  const actHit = actions.some((a) => typeof a === 'string' && (s.Effect === 'Deny' ? globMatch(a, 'sts:AssumeRoleWithWebIdentity', false) : a === 'sts:AssumeRoleWithWebIdentity'));
  if (!actHit) return false;
  if (s.Effect === 'Deny' && s.Principal === '*') {
    // explicit Deny wildcard principal matches any federated caller; handled alongside Principal.Federated below
  } else {
    if (!isObj(s.Principal) || Object.keys(s.Principal).some((k) => k !== 'Federated')) return false;
    if (s.Effect === 'Allow' && !arr(s.Principal.Federated).some((p) => p === expectedProviderArn)) return false;
    if (s.Effect === 'Deny' && !arr(s.Principal.Federated).some((p) => p === '*' || p === expectedProviderArn)) return false;
  }
  if (s.Condition !== undefined) {
    if (!isObj(s.Condition)) return false;
    for (const [op, body] of Object.entries(s.Condition)) {
      if (op !== 'StringEquals' && op !== 'StringLike') return false;
      if (!isObj(body)) return false;
      for (const [k, vals] of Object.entries(body)) {
        if (!k.startsWith(OIDC_PREFIX)) return false;
        const claimName = k.slice(OIDC_PREFIX.length);
        const cv = claims[claimName];
        if (typeof cv !== 'string') return false;
        const list = arr(vals);
        if (!list.every((v) => typeof v === 'string')) return false;
        const ok = op === 'StringEquals' ? list.some((v) => cv === v) : list.some((v) => globMatch(v, cv, false));
        if (!ok) return false;
      }
    }
  }
  return true;
}

export function evaluateTrust(trustDoc, claims, expectedProviderArn = trustDoc?.Statement?.[0]?.Principal?.Federated) {
  if (!isObj(trustDoc) || !Array.isArray(trustDoc.Statement) || !isObj(claims)) return 'deny';
  for (const s of trustDoc.Statement) {
    if (!isObj(s) || (s.Effect !== 'Allow' && s.Effect !== 'Deny')) return 'deny';
    if (s.Effect === 'Deny' && (s.NotAction !== undefined || s.NotPrincipal !== undefined || s.NotResource !== undefined)) return 'deny';
    if (s.Condition !== undefined && isObj(s.Condition)) {
      for (const [op, body] of Object.entries(s.Condition)) {
        if ((op !== 'StringEquals' && op !== 'StringLike') || !isObj(body)) return 'deny';
        for (const [k, vals] of Object.entries(body)) if (!k.startsWith(OIDC_PREFIX) || !arr(vals).every((v) => typeof v === 'string')) return 'deny';
      }
    }
  }
  for (const s of trustDoc.Statement) if (s.Effect === 'Deny' && statementMatches(s, claims, expectedProviderArn)) return 'deny';
  for (const s of trustDoc.Statement) if (s.Effect === 'Allow' && statementMatches(s, claims, expectedProviderArn)) return 'allow';
  return 'deny';
}

export function buildExpectations() {
  const sub = '000000000000';
  const fnA = `arn:aws:lambda:eu-central-1:${sub}:function:kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ`;
  const fnB = `arn:aws:lambda:eu-central-1:${sub}:function:kiorly-clinics-management-demo-DbSeedFnZZZ999-Ab12Cd`;
  const prodFn = `arn:aws:lambda:eu-central-1:${sub}:function:kiorly-clinics-management-prod-DbSeedFnAbC123-XyZ`;
  const pilotFn = `arn:aws:lambda:eu-central-1:${sub}:function:kiorly-clinics-management-pilot-DbSeedFnAbC123-XyZ`;
  const otherFn = `arn:aws:lambda:eu-central-1:${sub}:function:other-seed-function`;
  const stackA = `arn:aws:cloudformation:eu-central-1:${sub}:stack/kiorly-clinics-management-demo/11111111-2222-3333-4444-555555555555`;
  const stackA2 = `arn:aws:cloudformation:eu-central-1:${sub}:stack/kiorly-clinics-management-demo/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee`;
  const otherStack = `arn:aws:cloudformation:eu-central-1:${sub}:stack/platform-split-stack/11111111-2222-3333-4444-555555555555`;
  const prodStack = `arn:aws:cloudformation:eu-central-1:${sub}:stack/kiorly-clinics-management-prod/11111111-2222-3333-4444-555555555555`;
  const x = [];
  const add = (id, action, resource, expect) => x.push({ id, principal: PRINCIPAL_LABEL, action, resource, expect, category: expect });
  add('allow-invoke-demo-fn', 'lambda:InvokeFunction', fnA, 'allow');
  add('allow-config-demo-fn', 'lambda:GetFunctionConfiguration', fnA, 'allow');
  add('allow-config-demo-fn-other-suffix', 'lambda:GetFunctionConfiguration', fnB, 'allow');
  add('allow-describe-demo-stack-1', 'cloudformation:DescribeStacks', stackA, 'allow');
  add('allow-describe-demo-stack-2', 'cloudformation:DescribeStacks', stackA2, 'allow');
  add('allow-invoke-demo-fn-qualified-version', 'lambda:InvokeFunction', `${fnA}:1`, 'allow');
  add('allow-invoke-demo-fn-qualified-alias', 'lambda:InvokeFunction', `${fnA}:current`, 'allow');
  add('allow-config-demo-fn-qualified-version', 'lambda:GetFunctionConfiguration', `${fnA}:1`, 'allow');
  for (const [nm, f] of [['other', otherFn], ['prod', prodFn], ['pilot', pilotFn]]) {
    add(`deny-invoke-${nm}-fn`, 'lambda:InvokeFunction', f, 'deny');
    add(`deny-config-${nm}-fn`, 'lambda:GetFunctionConfiguration', f, 'deny');
  }
  for (const a of ['lambda:UpdateFunctionCode', 'lambda:UpdateFunctionConfiguration', 'lambda:CreateFunction', 'lambda:DeleteFunction', 'lambda:PublishVersion', 'lambda:AddPermission', 'lambda:RemovePermission']) add(`deny-${a}`, a, fnA, 'deny');
  add('deny-list-functions', 'lambda:ListFunctions', fnA, 'deny');
  add('deny-describe-other-stack', 'cloudformation:DescribeStacks', otherStack, 'deny');
  add('deny-describe-prod-stack', 'cloudformation:DescribeStacks', prodStack, 'deny');
  add('deny-describe-demo-name-no-stack-id', 'cloudformation:DescribeStacks', `arn:aws:cloudformation:eu-central-1:${sub}:stack/kiorly-clinics-management-demo`, 'deny');
  add('deny-describe-cross-account-demo-name', 'cloudformation:DescribeStacks', `arn:aws:cloudformation:eu-central-1:999999999999:stack/kiorly-clinics-management-demo/11111111-2222-3333-4444-555555555555`, 'deny');
  for (const a of ['cloudformation:CreateStack', 'cloudformation:UpdateStack', 'cloudformation:DeleteStack']) add(`deny-${a}`, a, stackA, 'deny');
  add('deny-ssm-sendcommand', 'ssm:SendCommand', 'arn:aws:ssm:eu-central-1:000000000000:document/AWS-RunShellScript', 'deny');
  add('deny-ssm-getparam', 'ssm:GetParameter', 'arn:aws:ssm:eu-central-1:000000000000:parameter/test/x', 'deny');
  add('deny-iam-passrole', 'iam:PassRole', `arn:aws:iam::${sub}:role/some-other-role`, 'deny');
  add('deny-iam-createrole', 'iam:CreateRole', `arn:aws:iam::${sub}:role/another-role`, 'deny');
  add('deny-s3-getobject', 's3:GetObject', 'arn:aws:s3:::synthetic-bucket/releases/x', 'deny');
  add('deny-s3-listbucket', 's3:ListBucket', 'arn:aws:s3:::synthetic-bucket', 'deny');
  add('deny-sm-getsecret', 'secretsmanager:GetSecretValue', `arn:aws:secretsmanager:eu-central-1:${sub}:secret:test/bag-AbCdEf`, 'deny');
  add('deny-kms-decrypt', 'kms:Decrypt', `arn:aws:kms:eu-central-1:${sub}:key/11111111-2222-3333-4444-555555555555`, 'deny');
  add('deny-kms-generatedatakey', 'kms:GenerateDataKey', `arn:aws:kms:eu-central-1:${sub}:key/11111111-2222-3333-4444-555555555555`, 'deny');
  add('deny-sts-assumerole-other', 'sts:AssumeRole', `arn:aws:iam::${sub}:role/other-role`, 'deny');
  add('deny-ec2-describe', 'ec2:DescribeInstances', `arn:aws:ec2:eu-central-1:${sub}:instance/i-0123456789abcdef0`, 'deny');
  add('deny-ecs-runtask', 'ecs:RunTask', `arn:aws:ecs:eu-central-1:${sub}:cluster/demo-cluster`, 'deny');
  add('deny-apprunner-startdeploy', 'apprunner:StartDeployment', `arn:aws:apprunner:eu-central-1:${sub}:service/other/svc1`, 'deny');
  add('deny-lambda-updatealias', 'lambda:UpdateAlias', fnA, 'deny');
  add('deny-lambda-putfunctionconcurrency', 'lambda:PutFunctionConcurrency', fnA, 'deny');
  add('deny-lambda-setreservedconcurrency', 'lambda:SetReservedConcurrency', fnA, 'deny');
  add('deny-lambda-invokeasync', 'lambda:InvokeAsync', fnA, 'deny');
  add('deny-invoke-demo-fn-other-region', 'lambda:InvokeFunction', `arn:aws:lambda:eu-west-1:${sub}:function:kiorly-clinics-management-demo-DbSeedFnAbC123-XyZ`, 'deny');
  add('deny-describe-sibling-prefix-stack-demo2', 'cloudformation:DescribeStacks', `arn:aws:cloudformation:eu-central-1:${sub}:stack/kiorly-clinics-management-demo2/11111111-2222-3333-4444-555555555555`, 'deny');
  add('deny-describe-stack-resources-demo', 'cloudformation:DescribeStackResources', stackA, 'deny');
  add('deny-iam-putrolepolicy', 'iam:PutRolePolicy', `arn:aws:iam::${sub}:role/some-other-role`, 'deny');
  add('deny-iam-attachrolepolicy', 'iam:AttachRolePolicy', `arn:aws:iam::${sub}:role/some-other-role`, 'deny');
  add('deny-iam-updateassumerolepolicy', 'iam:UpdateAssumeRolePolicy', `arn:aws:iam::${sub}:role/some-other-role`, 'deny');
  add('deny-iam-createaccesskey', 'iam:CreateAccessKey', `arn:aws:iam::${sub}:user/synthetic-user`, 'deny');
  add('deny-iam-deleterole', 'iam:DeleteRole', `arn:aws:iam::${sub}:role/some-other-role`, 'deny');
  add('deny-sm-putsecretvalue', 'secretsmanager:PutSecretValue', `arn:aws:secretsmanager:eu-central-1:${sub}:secret:test/bag-AbCdEf`, 'deny');
  add('deny-sm-createsecret', 'secretsmanager:CreateSecret', `arn:aws:secretsmanager:eu-central-1:${sub}:secret:test/new-bag-AbCdEf`, 'deny');
  add('deny-s3-putobject', 's3:PutObject', 'arn:aws:s3:::synthetic-bucket/releases/x', 'deny');
  add('deny-s3-deleteobject', 's3:DeleteObject', 'arn:aws:s3:::synthetic-bucket/releases/x', 'deny');
  add('deny-dynamodb-getitem', 'dynamodb:GetItem', `arn:aws:dynamodb:eu-central-1:${sub}:table/synthetic-table`, 'deny');
  add('deny-rds-describeinstances', 'rds:DescribeDBInstances', `arn:aws:rds:eu-central-1:${sub}:db:synthetic-instance`, 'deny');
  add('deny-logs-filterlogevents', 'logs:FilterLogEvents', `arn:aws:logs:eu-central-1:${sub}:log-group:/aws/lambda/other`, 'deny');
  add('deny-logs-putlogevents', 'logs:PutLogEvents', `arn:aws:logs:eu-central-1:${sub}:log-group:/aws/lambda/other`, 'deny');
  add('deny-kms-encrypt', 'kms:Encrypt', `arn:aws:kms:eu-central-1:${sub}:key/11111111-2222-3333-4444-555555555555`, 'deny');
  add('deny-ssm-getparameters', 'ssm:GetParameters', `arn:aws:ssm:eu-central-1:${sub}:parameter/test/x`, 'deny');
  add('deny-ec2-runinstances', 'ec2:RunInstances', `arn:aws:ec2:eu-central-1:${sub}:instance/i-0123456789abcdef0`, 'deny');
  return x;
}

export function buildTrustCases() {
  const base = { aud: AUDIENCE, sub: SUBJECT, job_workflow_ref: WORKFLOW_REF };
  const cases = [
    { id: 'allow-exact-repo-env-main-workflow', claims: base, expect: 'allow' },
    { id: 'deny-branch-dev', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('@refs/heads/main', '@refs/heads/dev') }, expect: 'deny' },
    { id: 'deny-branch-release', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('@refs/heads/main', '@refs/heads/release/1') }, expect: 'deny' },
    { id: 'deny-branch-main-suffix', claims: { ...base, job_workflow_ref: WORKFLOW_REF + '-other' }, expect: 'deny' },
    { id: 'deny-tag-ref', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('@refs/heads/main', '@refs/tags/v1') }, expect: 'deny' },
    { id: 'deny-pull-request-ref', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('@refs/heads/main', '@refs/pull/1/merge') }, expect: 'deny' },
    { id: 'deny-other-workflow-file', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('demo-direct-site.yml', 'deploy-aws-demo.yml') }, expect: 'deny' },
    { id: 'deny-reusable-workflow-suffix-format', claims: { ...base, job_workflow_ref: WORKFLOW_REF + '/../other.yml@refs/heads/main' }, expect: 'deny' },
    { id: 'deny-other-repo-marketplace', claims: { ...base, job_workflow_ref: WORKFLOW_REF.replace('mshall/kiorly-clinic', 'mshall/kiorly-marketplace') }, expect: 'deny' },
    { id: 'deny-other-org-sub', claims: { ...base, sub: SUBJECT.replace('repo:mshall@', 'repo:other-org@') }, expect: 'deny' },
    { id: 'deny-other-env-production', claims: { ...base, sub: `${SUBJECT_PREFIX}:environment:production` }, expect: 'deny' },
    { id: 'deny-other-env-staging', claims: { ...base, sub: `${SUBJECT_PREFIX}:environment:staging` }, expect: 'deny' },
    { id: 'deny-branch-only-sub-no-environment', claims: { ...base, sub: `${SUBJECT_PREFIX}:ref:refs/heads/main` }, expect: 'deny' },
    { id: 'deny-env-name-prefix-only', claims: { ...base, sub: SUBJECT + '-extra' }, expect: 'deny' },
    { id: 'deny-name-based-sub', claims: { ...base, sub: 'repo:mshall/kiorly-clinic:environment:demo-direct-site' }, expect: 'deny' },
    { id: 'deny-other-owner-id', claims: { ...base, sub: SUBJECT.replace('@2468189', '@2468180') }, expect: 'deny' },
    { id: 'deny-other-repo-id', claims: { ...base, sub: SUBJECT.replace('@1228186725', '@1228186720') }, expect: 'deny' },
    { id: 'deny-wrong-audience', claims: { ...base, aud: 'not-sts.amazonaws.com' }, expect: 'deny' },
    { id: 'deny-missing-sub', claims: { aud: AUDIENCE, job_workflow_ref: WORKFLOW_REF }, expect: 'deny' },
    { id: 'deny-missing-job-workflow-ref', claims: { aud: AUDIENCE, sub: SUBJECT }, expect: 'deny' },
    { id: 'deny-array-aud-claim', claims: { ...base, aud: [AUDIENCE] }, expect: 'deny' },
    { id: 'deny-numeric-sub-claim', claims: { ...base, sub: 12345 }, expect: 'deny' },
  ];
  return cases;
}

export function buildOfflinePolicies(account = '000000000000') {
  const sub = account;
  const pol = buildPermissionPolicy(sub);
  return {
    account: sub,
    principals: { [PRINCIPAL_LABEL]: { arn: `arn:aws:iam::${sub}:role/${ROLE_NAME}`, trustPolicy: { Version: '2012-10-17', Statement: [] }, identityPolicies: [pol], permissionBoundary: null } },
    resourcePolicies: [{ resource: `arn:aws:kms:eu-central-1:${sub}:key/*`, kind: 'kms-key', policy: { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${sub}:root` }, Action: 'kms:*', Resource: '*' }] } }],
  };
}

export function runOfflineProbe() {
  const sub = '000000000000';
  const policies = buildOfflinePolicies(sub);
  const expectations = buildExpectations();
  const identity = runProbe(policies, expectations);
  const trustDoc = buildTrustPolicy(sub);
  const providerArn = `arn:aws:iam::${sub}:${OIDC_PROVIDER_SUFFIX}`;
  const trustCases = buildTrustCases().map((c) => {
    const actual = evaluateTrust(trustDoc, c.claims, providerArn);
    return { id: c.id, expect: c.expect, pass: actual === c.expect };
  });
  // Structural negative cases on trust shape itself (never relax buildTrustPolicy; evaluated on mutated in-memory copies)
  const extraDeny = { id: 'deny-explicit-deny-precedence', expect: 'deny', pass: evaluateTrust({ ...trustDoc, Statement: [...trustDoc.Statement, { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', Principal: { Federated: `*` }, Condition: { StringEquals: { [`${OIDC_PREFIX}sub`]: SUBJECT } } }] }, { ...buildTrustCases()[0].claims }, providerArn) === 'deny' };
  const badPrincipal = { id: 'deny-wildcard-principal-never-allow', expect: 'deny', pass: (() => { const m = JSON.parse(JSON.stringify(trustDoc)); m.Statement[0].Principal.Federated = '*'; return evaluateTrust(m, { ...buildTrustCases()[0].claims }, '*') === 'deny'; })() };
  const denyStarAction = { id: 'deny-action-sts-wildcard-precedence', expect: 'deny', pass: evaluateTrust({ ...trustDoc, Statement: [...trustDoc.Statement, { Effect: 'Deny', Action: 'sts:*', Principal: { Federated: `arn:aws:iam::${sub}:${OIDC_PROVIDER_SUFFIX}` } }] }, { ...buildTrustCases()[0].claims }, providerArn) === 'deny' };
  const denyNotPrincipal = { id: 'deny-notprincipal-fails-closed', expect: 'deny', pass: evaluateTrust({ ...trustDoc, Statement: [...trustDoc.Statement, { Effect: 'Deny', Action: 'sts:AssumeRoleWithWebIdentity', NotPrincipal: { Federated: 'arn:aws:iam::123456789012:role/nobody' }, Condition: { StringEquals: { [`${OIDC_PREFIX}sub`]: 'repo:someone/other:ref:refs/heads/main' } } }] }, { ...buildTrustCases()[0].claims }, providerArn) === 'deny' };
  const allTrust = [...trustCases, extraDeny, badPrincipal, denyStarAction, denyNotPrincipal];
  return {
    ok: identity.ok && allTrust.every((t) => t.pass),
    identityMet: identity.results.filter((r) => r.pass).length,
    identityTotal: expectations.length,
    identityFailedIds: identity.results.filter((r) => !r.pass).map((r) => r.id),
    trustMet: allTrust.filter((t) => t.pass).length,
    trustTotal: allTrust.length,
    trustFailedIds: allTrust.filter((t) => !t.pass).map((t) => t.id),
  };
}

function readStdin() { return readFileSync(0, 'utf8'); }
function parsePolicyStdin(text) {
  const t = String(text ?? '').trim();
  for (const cand of [t, safeDecode(t)]) {
    if (cand === undefined) continue;
    try { return strictParse(cand); } catch { /* try next */ }
  }
  return undefined;
}
function safeDecode(s) { try { return decodeURIComponent(s); } catch { return undefined; } }

export function main(argv) {
  const a = argv.slice(2);
  const acctIdx = a.indexOf('--account');
  let account = '<ACCOUNT>';
  if (acctIdx >= 0) {
    account = a[acctIdx + 1] ?? '';
    if (!/^[0-9]{12}$/.test(account)) { process.stderr.write('INVALID_ACCOUNT_ARG\n'); return 2; }
  }
  if (a[0] === '--check' && a.length >= 3) {
    let text;
    try { text = readFileSync(a[1], 'utf8'); } catch { process.stderr.write('POLICY_FILE_UNREADABLE\n'); return 2; }
    const kind = a[2];
    if (kind !== 'trust' && kind !== 'permission') { process.stderr.write('USAGE_CHECK_KIND\n'); return 2; }
    const findings = lintPolicyText(text, kind, account);
    if (findings.length) { for (const f of findings) process.stdout.write(`FINDING ${f}\n`); return 1; }
    const want = kind === 'trust' ? buildTrustPolicy(account) : buildPermissionPolicy(account);
    process.stdout.write(`OK placeholder-form policy sha256=${policySha256(want)}\n`);
    return 0;
  }
  if (a[0] === '--print' && a.length >= 2) {
    const kind = a[1];
    if (kind !== 'trust' && kind !== 'permission') { process.stderr.write('USAGE_PRINT_KIND\n'); return 2; }
    process.stdout.write(JSON.stringify(kind === 'trust' ? buildTrustPolicy(account) : buildPermissionPolicy(account), null, 2) + '\n');
    return 0;
  }
  if (a[0] === '--hash' && a.length >= 2) {
    const kind = a[1];
    if (kind !== 'trust' && kind !== 'permission') { process.stderr.write('USAGE_HASH_KIND\n'); return 2; }
    process.stdout.write(`policy-sha256=${policySha256(kind === 'trust' ? buildTrustPolicy(account) : buildPermissionPolicy(account))}\n`);
    return 0;
  }
  if (a[0] === '--verify-live' && a.length >= 2) {
    const kind = a[1];
    if (kind !== 'trust' && kind !== 'permission' && kind !== 'revoked') { process.stderr.write('USAGE_VERIFY_KIND\n'); return 2; }
    const parsed = parsePolicyStdin(readStdin());
    if (!parsed) { process.stderr.write('INVALID_POLICY_INPUT\n'); return 2; }
    const want = policySha256(kind === 'revoked' ? REVOCATION_TRUST_DOCUMENT : kind === 'trust' ? buildTrustPolicy(account) : buildPermissionPolicy(account));
    const match = policySha256(parsed) === want;
    process.stdout.write(match ? 'MATCH\n' : 'MISMATCH\n');
    return match ? 0 : 1;
  }
  if (a.length === 0 || (a.length === 1 && a[0] === '--json')) {
    const r = runOfflineProbe();
    if (a[0] === '--json') {
      process.stdout.write(JSON.stringify({ ok: r.ok, identityMet: r.identityMet, identityTotal: r.identityTotal, trustMet: r.trustMet, trustTotal: r.trustTotal, trustSha256: policySha256(buildTrustPolicy('<ACCOUNT>')), permissionSha256: policySha256(buildPermissionPolicy('<ACCOUNT>')), failedIds: [...r.identityFailedIds, ...r.trustFailedIds] }) + '\n');
    } else {
      process.stdout.write(`identity expectations ${r.identityMet}/${r.identityTotal} met\noidc trust cases ${r.trustMet}/${r.trustTotal} met\noverall: ${r.ok ? 'ALL MET (offline model)' : 'MISMATCH'}\n`);
      for (const id of [...r.identityFailedIds, ...r.trustFailedIds]) process.stdout.write(`UNMET ${id}\n`);
    }
    return r.ok ? 0 : 1;
  }
  process.stderr.write('USAGE\n');
  return 2;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv);
