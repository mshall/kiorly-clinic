#!/usr/bin/env node
// Q-816 / SSO-1 S4: build and lint the PLACEHOLDER-FORM inline policy of the G-2 option B permission set, OFFLINE.
// Source of truth for the rows: _docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md sections 1 and 2.
// No AWS call, no network, no env read, no file write. The output holds ONLY placeholders (<ACCOUNT>, <state-bucket>,
// <state-kms-key-id>); the founder substitutes them locally. The sha256 printed is over the placeholder form.
// This tool is evidence for the pre-assignment review (Q-790 P6), never an approval and never an assignment.
//
// Usage: node scripts/separation/g2-policy-build.mjs            -> policy JSON on stdout, `policy-sha256=<hex>` on stderr
//        node scripts/separation/g2-policy-build.mjs --check <file>   -> lint a placeholder-form policy file (exit 0 ok, 1 findings, 2 usage)
//        node scripts/separation/g2-policy-build.mjs --probe    -> run the section 5a expectations through the PR 1044 model (exit 0/1)
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runProbe } from './agent-roles-authz-probe.mjs';

export const DOC_NAMES = Object.freeze([
  ...['b1-rollback', 'rolesplit', 'rolecheck', 'b2-install', 'b2-copy', 'b2-verify', 'switch-snapshot', 'switch-freeze', 'switch-write-env', 'switch-remove-env', 'switch-verify', 'restore-drill'].map((n) => `kiorly-test-marketplace-split-${n}`),
  'kiorly-test-platform-split-migrate', 'kiorly-test-platform-split-rolesplit',
  ...['rolesplit', 'rolecheck', 'parity', 'restart', 'logs-outbox', 'p5', 'mpenv', 'p5a', 'switch-preflight', 'switch-freeze', 'switch-write-env', 'switch-remove-env', 'switch-verify'].map((n) => `kiorly-test-provider-split-${n}`),
  'kiorly-test-db-split-read',
]);
const NOT_IN_PLAN = ['kiorly-test-db-split-append-host-list', 'kiorly-test-db-split-create-db'];
const BUCKET = '<state-bucket>';
const BUCKET_ARN = `arn:aws:s3:::${BUCKET}`;
const KEY = 'staging/frankfurt/agent-roles/terraform.tfstate';
const STATE_ARN = `${BUCKET_ARN}/${KEY}`;
const LOCK_ARN = `${STATE_ARN}.tflock`;
const KMS_ARN = 'arn:aws:kms:eu-central-1:<ACCOUNT>:key/<state-kms-key-id>';
const docArn = (n) => `arn:aws:ssm:eu-central-1:<ACCOUNT>:document/${n}`;
const DOC_ARNS = DOC_NAMES.map(docArn);
const WRITE = ['ssm:CreateDocument', 'ssm:UpdateDocument', 'ssm:UpdateDocumentDefaultVersion', 'ssm:AddTagsToResource', 'ssm:RemoveTagsFromResource'];
const READ = ['ssm:DescribeDocument', 'ssm:GetDocument', 'ssm:ListTagsForResource', 'ssm:DescribeDocumentPermission', 'ssm:ListDocumentVersions'];
const DENY_STAR = ['ssm:DeleteDocument', 'ssm:ModifyDocumentPermission', 'ssm:SendCommand', 'ssm:StartAutomationExecution', 'iam:*', 'kms:CreateGrant', 'kms:PutKeyPolicy', 'kms:ScheduleKeyDeletion', 'kms:DisableKey'];

export function buildPolicy() {
  const A = (Sid, Action, Resource, Condition) => ({ Sid, Effect: 'Allow', Action, Resource, ...(Condition ? { Condition } : {}) });
  return {
    Version: '2012-10-17',
    Statement: [
      A('StateObject', ['s3:GetObject', 's3:PutObject'], STATE_ARN),
      A('LockObject', ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'], LOCK_ARN),
      A('BucketList', ['s3:ListBucket', 's3:ListBucketVersions'], BUCKET_ARN, { StringLike: { 's3:prefix': 'staging/frankfurt/agent-roles/*' } }),
      A('BucketVersioning', 's3:GetBucketVersioning', BUCKET_ARN),
      A('StateObjectVersion', 's3:GetObjectVersion', STATE_ARN),
      A('Kms', ['kms:Decrypt', 'kms:GenerateDataKey', 'kms:DescribeKey'], KMS_ARN),
      A('DocumentWrite', [...WRITE], [...DOC_ARNS]),
      A('DocumentRead', [...READ], [...DOC_ARNS]),
      { Sid: 'DenyAccountActions', Effect: 'Deny', Action: [...DENY_STAR], Resource: '*' },
      { Sid: 'DenyBucketActions', Effect: 'Deny', Action: ['s3:PutBucketPolicy', 's3:DeleteBucket'], Resource: BUCKET_ARN },
      { Sid: 'DenyStateObjectDelete', Effect: 'Deny', Action: 's3:DeleteObject', Resource: STATE_ARN },
    ],
  };
}

export const policySha256 = (p) => createHash('sha256').update(JSON.stringify(p)).digest('hex');
const arr = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export function validatePolicy(p) {
  const e = [];
  const st = arr(p && p.Statement);
  if (!p || p.Version !== '2012-10-17' || st.length === 0) return ['policy: Version/Statement missing'];
  const sids = st.map((s) => s.Sid);
  if (new Set(sids).size !== sids.length || sids.some((s) => !s)) e.push('Sid missing or duplicated (one row = one statement)');
  const txt = JSON.stringify(p);
  if (/\d{12}/.test(txt)) e.push('placeholder form: a 12-digit run (account id) is present');
  for (const m of txt.matchAll(/arn:aws:(?:s3|kms|ssm)[^"]*/g)) {
    const a = m[0];
    if (a.startsWith('arn:aws:s3:::') && !a.startsWith(`arn:aws:s3:::${BUCKET}`)) e.push(`placeholder form: bucket is not ${BUCKET}: ${a}`);
    if (a.startsWith('arn:aws:kms:') && a !== KMS_ARN) e.push(`placeholder form: KMS ARN is not the placeholder key: ${a}`);
    if (a.startsWith('arn:aws:ssm:') && !a.startsWith('arn:aws:ssm:eu-central-1:<ACCOUNT>:document/')) e.push(`placeholder form / region: ${a}`);
  }
  const by = Object.fromEntries(st.map((s) => [s.Sid, s]));
  for (const s of st) {
    const w = `statement ${s.Sid}`;
    if (s.NotAction !== undefined || s.NotResource !== undefined || s.Principal !== undefined || s.NotPrincipal !== undefined) e.push(`${w}: NotAction/NotResource/Principal not allowed`);
    if (s.Effect === 'Allow') {
      for (const a of arr(s.Action)) {
        if (/\*|\?/.test(a)) e.push(`${w}: wildcard Allow action ${a}`);
        if (/^(iam|secretsmanager|ec2|rds|lambda):/.test(a) || ['ssm:DeleteDocument', 'ssm:SendCommand', 'ssm:ModifyDocumentPermission', 'ssm:StartAutomationExecution', 'ssm:ListDocuments'].includes(a)) e.push(`${w}: forbidden Allow action ${a}`);
      }
      for (const r of arr(s.Resource)) if (r === '*' || /\*|\?/.test(r)) e.push(`${w}: wildcard Allow resource ${r}`);
      if (s.Resource === undefined) e.push(`${w}: Allow without Resource`);
    }
    if (s.Condition) {
      const pre = JSON.stringify(s.Condition).includes('s3:prefix');
      const listOnly = arr(s.Action).every((a) => ['s3:ListBucket', 's3:ListBucketVersions'].includes(a));
      if (pre && !listOnly) e.push(`${w}: s3:prefix condition on a non-list action`);
      if (s.Effect === 'Deny') e.push(`${w}: Deny with a Condition cannot be pasted into the offline probe`);
    }
  }
  const need = (sid, actions, resource) => {
    const s = by[sid];
    if (!s) return e.push(`statement ${sid} missing`);
    if (!sameSet(arr(s.Action), actions)) e.push(`statement ${sid}: actions differ from the procedure row`);
    if (!sameSet(arr(s.Resource), arr(resource))) e.push(`statement ${sid}: resource differs from the procedure row`);
  };
  need('StateObject', ['s3:GetObject', 's3:PutObject'], STATE_ARN);
  need('LockObject', ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'], LOCK_ARN); // lock release needs DeleteObject (explicit Deny overrides Allow)
  need('BucketList', ['s3:ListBucket', 's3:ListBucketVersions'], BUCKET_ARN);
  need('BucketVersioning', ['s3:GetBucketVersioning'], BUCKET_ARN);
  need('StateObjectVersion', ['s3:GetObjectVersion'], STATE_ARN);
  need('Kms', ['kms:Decrypt', 'kms:GenerateDataKey', 'kms:DescribeKey'], KMS_ARN);
  need('DocumentWrite', WRITE, DOC_ARNS);
  need('DocumentRead', READ, DOC_ARNS);
  need('DenyAccountActions', DENY_STAR, '*');
  need('DenyBucketActions', ['s3:PutBucketPolicy', 's3:DeleteBucket'], BUCKET_ARN);
  need('DenyStateObjectDelete', ['s3:DeleteObject'], STATE_ARN);
  const cond = by.BucketList && JSON.stringify(by.BucketList.Condition);
  if (cond !== JSON.stringify({ StringLike: { 's3:prefix': 'staging/frankfurt/agent-roles/*' } })) e.push('statement BucketList: condition must be StringLike s3:prefix = staging/frankfurt/agent-roles/*');
  if (by.BucketVersioning && by.BucketVersioning.Condition) e.push('statement BucketVersioning: must carry no Condition');
  for (const n of NOT_IN_PLAN) if (txt.includes(n)) e.push(`document not in the plan is present: ${n}`);
  // lock-delete trap: any Deny of s3:DeleteObject whose resource can match the lock key
  for (const s of st) {
    if (s.Effect !== 'Deny') continue;
    if (arr(s.Action).some((a) => ['s3:DeleteObject', 's3:*', '*'].includes(a)) && arr(s.Resource).some((r) => r === '*' || r === LOCK_ARN || r === `${BUCKET_ARN}/*` || r === `${STATE_ARN}*`)) e.push(`statement ${s.Sid}: Deny of s3:DeleteObject can match the lock object and would break lock release`);
  }
  return e;
}

const ACCT = '000000000000';
const PRINCIPAL = 'kiorly-g2-founder-set';
const sub = (s) => s.replaceAll('<ACCOUNT>', ACCT).replaceAll('<state-kms-key-id>', 'key-state-0001').replaceAll(BUCKET, 'state-bucket-x');

// Probe copy: placeholders substituted with fixed fake values; Allow statements with a Condition dropped (the model never counts them).
export function probeInputs() {
  const pol = JSON.parse(sub(JSON.stringify(buildPolicy())));
  pol.Statement = pol.Statement.filter((s) => !(s.Effect === 'Allow' && s.Condition));
  const bucket = 'arn:aws:s3:::state-bucket-x';
  const state = `${bucket}/${KEY}`; const lock = `${state}.tflock`;
  const kms = `arn:aws:kms:eu-central-1:${ACCT}:key/key-state-0001`;
  const doc = (n) => `arn:aws:ssm:eu-central-1:${ACCT}:document/${n}`;
  const root = { Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${ACCT}:root` }, Action: 'kms:*', Resource: '*' }] };
  const policies = {
    account: ACCT,
    principals: { [PRINCIPAL]: { trustPolicy: { Version: '2012-10-17', Statement: [] }, identityPolicies: [pol], permissionBoundary: null } },
    resourcePolicies: [{ resource: `arn:aws:kms:eu-central-1:${ACCT}:key/*`, kind: 'kms-key', policy: root }],
  };
  const x = []; const add = (id, action, resource, expect, category) => x.push({ id, principal: PRINCIPAL, action, resource, expect, category });
  for (const a of ['s3:GetObject', 's3:PutObject', 's3:GetObjectVersion']) add(`pos-state-${a}`, a, state, 'allow', 'allow');
  for (const a of ['s3:GetObject', 's3:PutObject', 's3:DeleteObject']) add(`pos-lock-${a}`, a, lock, 'allow', 'allow');
  add('pos-bucket-versioning', 's3:GetBucketVersioning', bucket, 'allow', 'allow');
  for (const a of ['kms:Decrypt', 'kms:GenerateDataKey', 'kms:DescribeKey']) add(`pos-kms-${a}`, a, kms, 'allow', 'allow');
  for (const n of ['kiorly-test-provider-split-rolesplit', 'kiorly-test-provider-split-rolecheck', 'kiorly-test-marketplace-split-rolecheck']) for (const a of ['ssm:UpdateDocument', 'ssm:CreateDocument', 'ssm:DescribeDocument']) add(`pos-doc-${a}-${n}`, a, doc(n), 'allow', 'allow');
  for (const n of DOC_NAMES) add(`neg-delete-doc-${n}`, 'ssm:DeleteDocument', doc(n), 'deny', 'deny');
  for (const n of NOT_IN_PLAN) add(`neg-update-${n}`, 'ssm:UpdateDocument', doc(n), 'deny', 'deny');
  add('neg-sendcommand', 'ssm:SendCommand', doc('kiorly-test-provider-split-rolecheck'), 'deny', 'deny');
  add('neg-modify-doc-permission', 'ssm:ModifyDocumentPermission', doc('kiorly-test-provider-split-rolecheck'), 'deny', 'deny');
  add('neg-state-key-delete', 's3:DeleteObject', state, 'deny', 'deny');
  add('neg-other-key-get', 's3:GetObject', `${bucket}/other/key`, 'deny', 'deny');
  add('neg-other-bucket-get', 's3:GetObject', 'arn:aws:s3:::other-bucket/staging/frankfurt/agent-roles/terraform.tfstate', 'deny', 'deny');
  add('neg-other-kms-key', 'kms:Decrypt', `arn:aws:kms:eu-central-1:${ACCT}:key/key-other-0002`, 'deny', 'deny');
  for (const a of ['iam:CreateRole', 'iam:PutRolePolicy', 'iam:PassRole', 'iam:AttachRolePolicy']) add(`neg-${a}`, a, `arn:aws:iam::${ACCT}:role/any`, 'deny', 'deny');
  add('neg-secret-get', 'secretsmanager:GetSecretValue', `arn:aws:secretsmanager:eu-central-1:${ACCT}:secret:/kx/test/sites`, 'deny', 'deny');
  add('neg-bucket-policy', 's3:PutBucketPolicy', bucket, 'deny', 'deny');
  add('neg-delete-bucket', 's3:DeleteBucket', bucket, 'deny', 'deny');
  return { policies, expectations: x };
}

export function main(argv) {
  const a = argv.slice(2);
  if (a.length === 0) {
    const p = buildPolicy(); const f = validatePolicy(p);
    if (f.length) { process.stderr.write(f.join('\n') + '\n'); return 1; }
    process.stdout.write(JSON.stringify(p, null, 2) + '\n');
    process.stderr.write(`policy-sha256=${policySha256(p)} (placeholder form, over JSON.stringify of the compact document)\n`);
    return 0;
  }
  if (a[0] === '--check' && a[1]) {
    let doc; try { doc = JSON.parse(readFileSync(a[1], 'utf8')); } catch { process.stderr.write('cannot read or parse the file\n'); return 2; }
    const f = validatePolicy(doc);
    process.stdout.write(f.length ? f.map((x) => `FINDING ${x}`).join('\n') + '\n' : `OK placeholder-form policy valid; policy-sha256=${policySha256(doc)}\n`);
    return f.length ? 1 : 0;
  }
  if (a[0] === '--probe') {
    const { policies, expectations } = probeInputs();
    const r = runProbe(policies, expectations);
    const bad = r.results.filter((x) => x.actual !== x.expect);
    process.stdout.write(`probe expectations ${expectations.length - bad.length}/${expectations.length} met\n`);
    for (const b of bad) process.stdout.write(`MISMATCH ${b.id} expect=${b.expect} actual=${b.actual}\n`);
    return bad.length ? 1 : 0;
  }
  process.stderr.write('usage: g2-policy-build.mjs [--check <file> | --probe]\n');
  return 2;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv);
