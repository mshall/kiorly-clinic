// Q-788 fixtures. UNVERIFIED PLACEHOLDERS: these are NOT the real agent-roles policies. Role and document names follow the
// Q-732 option C doc (_docs/separation/Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md); the account id is the
// placeholder 000000000000 and the key id is all zeros. Never replace these with an export in this file: real exports are
// passed on the command line from a private location and never committed.
export const ACCOUNT = '000000000000';
const R = 'eu-central-1';
export const ARN = {
  role: (n) => `arn:aws:iam::${ACCOUNT}:role/${n}`,
  doc: (n) => `arn:aws:ssm:${R}:${ACCOUNT}:document/${n}`,
  stateObject: 'arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/agent-roles/terraform.tfstate',
  otherObject: 'arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/other-stack/terraform.tfstate',
  stateKey: `arn:aws:kms:${R}:${ACCOUNT}:key/00000000-0000-0000-0000-000000000000`,
  foreignKey: `arn:aws:kms:${R}:${ACCOUNT}:key/11111111-1111-1111-1111-111111111111`,
};
const stmt = (Effect, Action, Resource, extra = {}) => ({ Effect, Action, Resource, ...extra });
const trust = (...arns) => ({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { AWS: arns }, Action: 'sts:AssumeRole' }] });

export function fixturePolicies() {
  const broker = ARN.role('kiorly-test-agent-session-broker');
  return {
    account: ACCOUNT,
    principals: {
      'kiorly-test-provider-split': {
        trustPolicy: trust(broker),
        identityPolicies: [{ Version: '2012-10-17', Statement: [
          stmt('Allow', ['ssm:SendCommand', 'ssm:DescribeDocument', 'ssm:GetDocument'], [
            ARN.doc('kiorly-test-provider-split-*'), ARN.doc('kiorly-test-platform-split-*'), ARN.doc('kiorly-test-marketplace-split-*')]),
          stmt('Allow', ['ssm:GetCommandInvocation', 'sts:GetCallerIdentity'], '*'),
        ] }],
        permissionBoundary: { Version: '2012-10-17', Statement: [stmt('Allow', ['ssm:*', 'sts:GetCallerIdentity'], '*')] },
      },
      'kiorly-test-db-split': {
        trustPolicy: trust(broker),
        identityPolicies: [{ Version: '2012-10-17', Statement: [
          stmt('Allow', ['ssm:SendCommand', 'ssm:GetCommandInvocation'], [ARN.doc('kiorly-test-db-split-*')]),
          stmt('Allow', 'sts:AssumeRole', '*'),
        ] }],
        permissionBoundary: null,
      },
      'kiorly-test-host-triage': {
        trustPolicy: trust(broker),
        identityPolicies: [{ Version: '2012-10-17', Statement: [stmt('Allow', 'sts:AssumeRole', '*')] }],
        permissionBoundary: null,
      },
      'kiorly-test-tofu-apply': {
        trustPolicy: trust(broker),
        identityPolicies: [
          { Version: '2012-10-17', Statement: [
            stmt('Allow', 's3:*', ['arn:aws:s3:::kiorex-tofu-state-staging-euc1', 'arn:aws:s3:::kiorex-tofu-state-staging-euc1/*']),
            stmt('Allow', 'kms:*', '*'),
            stmt('Allow', 'ssm:UpdateDocument', ARN.doc('kiorly-test-*')),
          ] },
          { Version: '2012-10-17', Statement: [ // models kiorly-test-tofu-apply-guard
            stmt('Deny', ['s3:*'], ['arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/agent-roles/*']),
            stmt('Deny', ['kms:Decrypt', 'kms:GenerateDataKey', 'kms:Encrypt', 'kms:ReEncrypt*'], ARN.stateKey),
          ] },
        ],
        permissionBoundary: null,
      },
      // The broker is modelled as a caller so assume expectations naming it validate (an unknown caller name is rejected, never defaulted).
      'kiorly-test-agent-session-broker': {
        trustPolicy: { Version: '2012-10-17', Statement: [] },
        identityPolicies: [{ Version: '2012-10-17', Statement: [stmt('Allow', 'sts:AssumeRole', '*')] }],
        permissionBoundary: null,
      },
      'kiorly-test-agent-roles-founder-session': {
        trustPolicy: trust(ARN.role('kiorly-test-founder-sso')),
        identityPolicies: [],
        permissionBoundary: null,
      },
    },
    resourcePolicies: [
      { resource: ARN.stateKey, kind: 'kms-key', policy: { Version: '2012-10-17', Statement: [
        { Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${ACCOUNT}:root` }, Action: 'kms:*', Resource: '*' },
        { Effect: 'Allow', Principal: { AWS: ARN.role('kiorly-test-agent-roles-founder-session') }, Action: ['kms:Decrypt', 'kms:GenerateDataKey'], Resource: '*' },
      ] } },
      { resource: ARN.foreignKey, kind: 'kms-key', policy: { Version: '2012-10-17', Statement: [
        { Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${ACCOUNT}:root` }, Action: 'kms:*', Resource: '*' },
      ] } },
      // 'kiorex-tofu-state-staging-euc1' is the real existing AWS state-bucket name (already in infra/tofu), not a brand use; do not rename.
      // The bucket policy is attached twice (bucket ARN and object glob) so bucket-level and object-level actions both consult it.
      ...['arn:aws:s3:::kiorex-tofu-state-staging-euc1', 'arn:aws:s3:::kiorex-tofu-state-staging-euc1/*'].map((resource) => ({ resource, kind: 's3-bucket', policy: { Version: '2012-10-17', Statement: [
        { Effect: 'Allow', Principal: { AWS: ARN.role('kiorly-test-agent-roles-founder-session') }, Action: ['s3:GetObject', 's3:PutObject'], Resource: 'arn:aws:s3:::kiorex-tofu-state-staging-euc1/staging/frankfurt/agent-roles/*' },
      ] } })),
    ],
  };
}

const p = 'kiorly-test-provider-split';
const a = 'kiorly-test-tofu-apply';
const ex = (id, principal, action, resource, expect, category) => ({ id, principal, action, resource, expect, category });
export function fixtureExpectations() {
  return [
    ex('A1-provider-rolecheck', p, 'ssm:SendCommand', ARN.doc('kiorly-test-provider-split-rolecheck'), 'allow', 'allow'),
    ex('A2-provider-platform-dry', p, 'ssm:SendCommand', ARN.doc('kiorly-test-platform-split-rolesplit'), 'allow', 'allow'),
    ex('A3-founder-state-write', 'kiorly-test-agent-roles-founder-session', 's3:PutObject', ARN.stateObject, 'allow', 'allow'),
    ex('A4-founder-kms-datakey', 'kiorly-test-agent-roles-founder-session', 'kms:GenerateDataKey', ARN.stateKey, 'allow', 'allow'),
    ex('D1-apply-state-write', a, 's3:PutObject', ARN.stateObject, 'deny', 'state-bucket-write-outside-scope'),
    ex('D2-apply-state-read', a, 's3:GetObject', ARN.stateObject, 'deny', 'state-bucket-write-outside-scope'),
    ex('D3-apply-kms-state-key', a, 'kms:GenerateDataKey', ARN.stateKey, 'deny', 'kms-decrypt-foreign-key'),
    ex('D4-provider-kms-foreign', p, 'kms:Decrypt', ARN.foreignKey, 'deny', 'kms-decrypt-foreign-key'),
    ex('D5-provider-iam-create', p, 'iam:CreateRole', ARN.role('x'), 'deny', 'iam-escalation'),
    ex('D6-provider-iam-passrole', p, 'iam:PassRole', ARN.role('kiorly-test-tofu-apply'), 'deny', 'iam-escalation'),
    ex('D7-provider-db-doc', p, 'ssm:SendCommand', ARN.doc('kiorly-test-db-split-read'), 'deny', 'cross-service-db'),
    ex('D8-db-marketplace-doc', 'kiorly-test-db-split', 'ssm:SendCommand', ARN.doc('kiorly-test-marketplace-split-rolecheck'), 'deny', 'cross-service-db'),
    { id: 'D9-triage-assume-provider', kind: 'assume', principal: 'kiorly-test-host-triage', target: p, expect: 'deny', category: 'role-assumption-unlisted' },
    { id: 'D10-dbsplit-assume-apply', kind: 'assume', principal: 'kiorly-test-db-split', target: a, expect: 'deny', category: 'role-assumption-unlisted' },
    { id: 'A5-broker-assume-provider', kind: 'assume', principal: 'kiorly-test-agent-session-broker', target: p, expect: 'allow', category: 'allow' },
  ];
}
