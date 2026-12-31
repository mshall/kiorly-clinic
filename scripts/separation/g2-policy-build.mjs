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
import { EXPECTED_ADD, EXPECTED_CHANGE, EXPECTED_COUNTS, DEFERRED_N7 } from './agent-roles-plan-check.mjs';

const docName = (n) => `kiorly-test-${n.replaceAll('_', '-')}`;
// Derived from the plan checker sets (single source of truth; never copied or widened here); db_split_read keeps its historic last position.
export const DOC_NAMES = Object.freeze([
  ...EXPECTED_ADD, ...EXPECTED_CHANGE.filter((n) => !n.startsWith('db_')), ...EXPECTED_CHANGE.filter((n) => n.startsWith('db_')),
].map(docName));
// The two N7 documents (A6) are deliberately NOT planned documents: N7 apply is founder-only after H0 and needs a separate reviewed private-policy change (see the sitting prep doc), never widened here.
export const N7_DOC_NAMES = Object.freeze(DEFERRED_N7.map(docName));
const NOT_IN_PLAN = ['kiorly-test-db-split-append-host-list', 'kiorly-test-db-split-create-db', 'kiorly-test-platform-split-rolecheck-x', ...N7_DOC_NAMES];
if (DOC_NAMES.length !== EXPECTED_COUNTS.documents) throw new Error(`DOC_NAMES has ${DOC_NAMES.length} names, expected ${EXPECTED_COUNTS.documents} (plan checker EXPECTED_COUNTS)`);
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

// Strict JSON parser: rejects duplicate keys (any depth), __proto__, BOM, trailing junk. Throws on any surprise (fail closed).
export function strictParse(text) {
  if (typeof text !== 'string' || text.length === 0) throw new Error('empty input');
  let i = 0;
  const fail = (m) => { throw new Error(`${m} at ${i}`); };
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  const str = () => {
    const start = i; if (text[i] !== '"') fail('string expected'); i++;
    while (i < text.length && text[i] !== '"') { if (text[i] === '\\') i++; if (text.charCodeAt(i) < 0x20) fail('control char'); i++; }
    if (i >= text.length) fail('unterminated string'); i++;
    return JSON.parse(text.slice(start, i));
  };
  const val = () => {
    ws(); const c = text[i];
    if (c === '{') {
      i++; const o = Object.create(null); ws();
      if (text[i] === '}') { i++; return o; }
      for (;;) {
        ws(); const k = str(); if (k === '__proto__') fail('__proto__ key'); if (Object.hasOwn(o, k)) fail(`duplicate key ${k}`);
        ws(); if (text[i++] !== ':') fail('colon expected'); o[k] = val(); ws();
        if (text[i] === ',') { i++; continue; } if (text[i] === '}') { i++; return o; } fail('comma or } expected');
      }
    }
    if (c === '[') {
      i++; const a = []; ws(); if (text[i] === ']') { i++; return a; }
      for (;;) { a.push(val()); ws(); if (text[i] === ',') { i++; continue; } if (text[i] === ']') { i++; return a; } fail('comma or ] expected'); }
    }
    if (c === '"') return str();
    const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i));
    if (!m) fail('unexpected token'); i += m[0].length; return JSON.parse(m[0]);
  };
  const v = val(); ws(); if (i !== text.length) fail('trailing content');
  return JSON.parse(JSON.stringify(v)); // plain-prototype copy (keys already proven unique)
}

const isPlain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const canonLowerActions = () => new Set(buildPolicy().Statement.flatMap((s) => [s.Action].flat()).map((a) => a.toLowerCase()));
const walk = (x, f, path = '$') => { f(x, path); if (Array.isArray(x)) x.forEach((v, k) => walk(v, f, `${path}[${k}]`)); else if (isPlain(x)) for (const [k, v] of Object.entries(x)) walk(v, f, `${path}.${k}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// EXACT ALLOW-LIST: the document must equal the canonical built policy structurally (statement count and ORDER, each statement's
// Sid/Effect/Action/Resource/Condition including array order, key set, Version). Order is deliberately strict: the reviewed sha256 is
// over the canonical text, so any reorder is a different artifact. The diagnostics only explain WHY; the final equality is the gate.
export function validatePolicy(p) {
  if (!isPlain(p)) return ['policy: not a JSON object'];
  const e = [];
  const canon = buildPolicy();
  const lower = canonLowerActions();
  for (const k of Object.keys(p)) if (!['Version', 'Statement'].includes(k)) e.push(`unknown top-level key ${k}`);
  if (p.Version !== canon.Version) e.push('Version must be 2012-10-17');
  if (!Array.isArray(p.Statement)) return [...e, 'Statement must be an array'];
  if (p.Statement.length !== canon.Statement.length) e.push(`statement count ${p.Statement.length} != ${canon.Statement.length}`);
  const known = new Map(canon.Statement.map((s) => [s.Sid, s]));
  const seen = new Set();
  const KEYS = ['Sid', 'Effect', 'Action', 'Resource', 'Condition'];
  p.Statement.forEach((s, n) => {
    if (!isPlain(s)) return e.push(`statement[${n}]: not an object`);
    const w = `statement ${s.Sid ?? `[${n}]`}`;
    for (const k of Object.keys(s)) if (!KEYS.includes(k)) e.push(`${w}: key ${k} not allowed (NotAction/NotResource/Principal/unknown)`);
    if (typeof s.Sid !== 'string' || !known.has(s.Sid)) return e.push(`${w}: Sid not in the canonical policy (extra statement)`);
    if (seen.has(s.Sid)) e.push(`${w}: duplicated`); seen.add(s.Sid);
    const c = known.get(s.Sid);
    if (s.Effect !== c.Effect) e.push(`${w}: Effect must be exactly ${c.Effect}`);
    for (const a of [s.Action ?? []].flat()) {
      if (typeof a !== 'string') { e.push(`${w}: non-string action`); continue; }
      if (!lower.has(a.toLowerCase())) e.push(`${w}: action ${a} is outside the canonical set`);
      else if (![c.Action].flat().includes(a)) e.push(`${w}: action ${a} is not the canonical spelling/placement (case variants rejected)`);
      if (s.Effect !== 'Deny' && /[*?]/.test(a)) e.push(`${w}: wildcard Allow action ${a}`);
    }
    for (const r of [s.Resource ?? []].flat()) if (s.Effect !== 'Deny' && /[*?]/.test(String(r)) && !s.Condition) e.push(`${w}: wildcard Allow resource ${r}`);
    if (!same(s.Action, c.Action)) e.push(`${w}: Action differs from the canonical row`);
    if (!same(s.Resource, c.Resource)) e.push(`${w}: Resource differs from the canonical row`);
    if (!same(s.Condition, c.Condition)) e.push(`${w}: Condition differs from the canonical row (missing or altered)`);
  });
  for (const sid of known.keys()) if (!seen.has(sid)) e.push(`statement ${sid} missing`);
  const lockTrap = p.Statement.some((s) => isPlain(s) && s.Effect === 'Deny' && [s.Action ?? []].flat().some((a) => ['s3:deleteobject', 's3:*', '*'].includes(String(a).toLowerCase())) && [s.Resource ?? []].flat().some((r) => r === '*' || r === `${STATE_ARN}.tflock` || r === `${BUCKET_ARN}/*`));
  if (lockTrap) e.push('a Deny of s3:DeleteObject can match the lock object and would break lock release');
  walk(p, (x, path) => { if (isPlain(x)) for (const k of ['NotAction', 'NotResource', 'NotPrincipal', 'Principal']) if (k in x) e.push(`${path}.${k} not allowed`); });
  if (!same(p, canon)) e.push('policy does not equal the canonical built policy (exact allow-list: order, spelling and key set included)');
  return e;
}

// Text entry point: strict parse then the exact allow-list. Any throw is a finding (fail closed).
export function lintPolicyText(text) {
  let doc;
  try { doc = strictParse(text); } catch (err) { return [`not strict JSON: ${err.message}`]; }
  try { return validatePolicy(doc); } catch (err) { return [`linter error (fail closed): ${err.message}`]; }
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
  for (const n of ['kiorly-test-provider-split-rolesplit', 'kiorly-test-provider-split-rolecheck', 'kiorly-test-marketplace-split-rolecheck', 'kiorly-test-platform-split-rolecheck']) for (const a of ['ssm:UpdateDocument', 'ssm:CreateDocument', 'ssm:DescribeDocument']) add(`pos-doc-${a}-${n}`, a, doc(n), 'allow', 'allow');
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
    let text; try { text = readFileSync(a[1], 'utf8'); } catch { process.stderr.write('cannot read the file\n'); return 2; }
    const f = lintPolicyText(text);
    if (f.length) { process.stdout.write(f.map((x) => `FINDING ${x}`).join('\n') + '\n'); return 1; }
    process.stdout.write(`OK placeholder-form policy equals the canonical policy; policy-sha256=${policySha256(strictParse(text))}\n`);
    return 0;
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
