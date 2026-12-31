import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkG5VerificationPlan, formatReport, isAddr, ROLE_ADDRESS, POLICY_ADDRESS, PASS_PREFIX } from './g5-verification-plan-check.mjs';
import { ROLE_NAME, buildPermissionPolicy, buildTrustPolicy } from './g5-option-q-authz-probe.mjs';

const SHA = 'c'.repeat(64);
const ACC = '0'.repeat(12);
const D = dirname(fileURLToPath(import.meta.url));
const roleRc = (o = {}) => ({ address: ROLE_ADDRESS, mode: 'managed', type: 'aws_iam_role', change: { actions: ['create'], before: null, after: { name: ROLE_NAME, assume_role_policy: JSON.stringify(buildTrustPolicy(ACC)), max_session_duration: 3600, permissions_boundary: null, ...o }, after_unknown: { managed_policy_arns: true, arn: true }, after_sensitive: {} } });
const polRc = (o = {}) => ({ address: POLICY_ADDRESS, mode: 'managed', type: 'aws_iam_role_policy', change: { actions: ['create'], before: null, after: { policy: JSON.stringify(buildPermissionPolicy(ACC)), ...o }, after_unknown: { role: true }, after_sensitive: {} } });
const good = () => [roleRc(), polRc()];
const run = (changes, top = {}, o = {}) => checkG5VerificationPlan(JSON.stringify({ format_version: '1.2', resource_changes: changes, ...top }), { planSha256: SHA, accountId: ACC, ...o });
const codes = (r) => r.violations.map((x) => x.code);
const other = (address, type, actions, extra = {}) => ({ address, mode: 'managed', type, change: { actions, before: {}, after: {}, ...extra } });

test('the exact two creates with pinned policies pass; no value printed', () => {
  const r = run(good()); assert.equal(r.verdict, 'PASS'); assert.deepEqual(r.counts, { add: 2, change: 0, destroy: 0, noop: 0, other: 0 });
  const out = formatReport(r); assert.ok(out.startsWith(PASS_PREFIX)); assert.match(out, new RegExp(`plan-sha256=${SHA}`));
  assert.doesNotMatch(out, /arn:|0{12}|lambda|cloudformation/);
});
test('R1 quoted for_each address is accepted; control chars, spaces and long addresses are not', () => {
  assert.ok(isAddr(ROLE_ADDRESS)); assert.ok(!isAddr('a\nb')); assert.ok(!isAddr('a b')); assert.ok(!isAddr('a'.repeat(301))); assert.ok(!isAddr(''));
  const r = run([...good(), other('x\u0001y', 'aws_iam_role', ['create'])]); assert.equal(r.verdict, 'STOP');
  assert.ok(r.violations.some((x) => x.code === 'MALFORMED_ENTRY' && x.address === '(unprintable address)'));
});
test('R1 missing either expected address stops (no loose mode)', () => {
  for (const keep of [[roleRc()], [polRc()], []]) { const r = run(keep); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('MISSING_EXPECTED')); assert.ok(codes(r).includes('COUNT_MISMATCH')); }
});
test('R1 an extra create (same type, other key) stops as OUTSIDE_SET', () => {
  const r = run([...good(), other(`${ROLE_ADDRESS.replace(ROLE_NAME, 'other')}`, 'aws_iam_role', ['create'])]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('OUTSIDE_SET'));
});
test('R1 duplicate address stops', () => { const r = run([...good(), roleRc()]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('DUPLICATE')); });
test('R2 update, delete, replace, forget each stop', () => {
  for (const [a, c] of [[['update'], 'UPDATE'], [['delete'], 'DESTROY'], [['delete', 'create'], 'REPLACE'], [['create', 'delete'], 'REPLACE'], [['forget'], 'FORGET']]) {
    const r = run([...good(), other('aws_iam_role.z', 'aws_iam_role', a)]); assert.equal(r.verdict, 'STOP', c); assert.ok(codes(r).includes(c), c);
  }
});
test('R2 the expected role as update or replace stops', () => {
  const u = roleRc(); u.change.actions = ['update']; assert.equal(run([u, polRc()]).verdict, 'STOP');
  const p = polRc(); p.change.actions = ['delete', 'create']; assert.ok(codes(run([roleRc(), p])).includes('REPLACE'));
});
test('R2 import, previous_address, errored, incomplete, deferred stop', () => {
  const imp = roleRc(); imp.change.importing = { id: 'x' }; assert.ok(codes(run([imp, polRc()])).includes('STATE_CHANGE'));
  const mv = polRc(); mv.previous_address = 'a.b'; assert.ok(codes(run([roleRc(), mv])).includes('STATE_CHANGE'));
  assert.ok(codes(run(good(), { errored: true })).includes('PLAN_ERRORED'));
  assert.ok(codes(run(good(), { complete: false })).includes('PLAN_INCOMPLETE'));
  assert.ok(codes(run(good(), { deferred_changes: [{}] })).includes('DEFERRED_CHANGES'));
  assert.ok(codes(run(good(), { deferred_changes: 'x' })).includes('DEFERRED_CHANGES'));
  assert.equal(run(good(), { deferred_changes: [] }).verdict, 'PASS');
});
test('R3 forbidden types stop with a policy code: provider, attachment, KMS, bucket policy, SNS, secrets, parameter, other', () => {
  for (const t of ['aws_iam_openid_connect_provider', 'aws_iam_role_policy_attachment', 'aws_kms_key', 'aws_kms_alias', 'aws_kms_grant', 'aws_s3_bucket_policy', 'aws_sns_topic_policy', 'aws_sqs_queue_policy', 'aws_secretsmanager_secret', 'aws_ssm_parameter', 'aws_iam_policy']) {
    const r = run([...good(), other(`${t}.x`, t, ['create'])]); assert.equal(r.verdict, 'STOP', t); assert.ok(codes(r).includes('POLICY_CHANGE'), t);
  }
  assert.ok(codes(run([...good(), other('aws_s3_bucket.x', 'aws_s3_bucket', ['create'])])).includes('POLICY_CHANGE'));
  assert.ok(codes(run([...good(), other('aws_sqs_queue.x', 'aws_sqs_queue', ['create'])])).includes('OUTSIDE_SET'));
});
test('R4 no-op IAM entry and unknown no-op entries stop; the two named data sources are tolerated', () => {
  assert.ok(codes(run([...good(), other('aws_iam_role.old', 'aws_iam_role', ['no-op'])])).includes('NOOP_ACCESS_RESOURCE'));
  assert.ok(codes(run([...good(), other('aws_sqs_queue.q', 'aws_sqs_queue', ['no-op'])])).includes('NOOP_OUTSIDE_SET'));
  assert.ok(codes(run([...good(), other('aws_iam_role.old', 'aws_iam_role', ['read'])])).includes('NOOP_ACCESS_RESOURCE'));
  assert.ok(codes(run([...good(), { address: 'data.aws_iam_policy_document.evil', mode: 'data', type: 'aws_iam_policy_document', change: { actions: ['read'] } }])).includes('NOOP_ACCESS_RESOURCE'));
  const ok = [{ address: 'data.aws_caller_identity.current', mode: 'data', type: 'aws_caller_identity', change: { actions: ['read'] } },
    { address: `module.g5_option_q_verification_principal.data.aws_iam_policy_document.trust["${ROLE_NAME}"]`, mode: 'data', type: 'aws_iam_policy_document', change: { actions: ['read'] } }];
  const r = run([...good(), ...ok]); assert.equal(r.verdict, 'PASS'); assert.equal(r.counts.noop, 2);
  assert.ok(codes(run([...good(), { ...ok[0], mode: 'managed' }])).length > 0, 'same address as a managed resource is not the data source');
});
test('R6 tampered or widened policies stop; scalar/array and Sid differences do not', () => {
  const widened = buildPermissionPolicy(ACC); widened.Statement[0].Action.push('lambda:*');
  assert.ok(codes(run([roleRc(), polRc({ policy: JSON.stringify(widened) })])).includes('POLICY_MISMATCH'));
  const star = buildPermissionPolicy(ACC); star.Statement[1].Resource = '*'; assert.ok(codes(run([roleRc(), polRc({ policy: JSON.stringify(star) })])).includes('POLICY_MISMATCH'));
  const trust = buildTrustPolicy(ACC); trust.Statement[0].Condition.StringLike['token.actions.githubusercontent.com:job_workflow_ref'] = '*';
  assert.ok(codes(run([roleRc({ assume_role_policy: JSON.stringify(trust) }), polRc()])).includes('POLICY_MISMATCH'));
  const sidless = buildPermissionPolicy(ACC); for (const s of sidless.Statement) { delete s.Sid; if (Array.isArray(s.Action) && s.Action.length === 1) s.Action = s.Action[0]; }
  sidless.Statement[1].Action = [sidless.Statement[1].Action];
  assert.equal(run([roleRc(), polRc({ policy: JSON.stringify(sidless) })]).verdict, 'PASS');
  const wrongAccount = buildPermissionPolicy('1'.repeat(12)); assert.ok(codes(run([roleRc(), polRc({ policy: JSON.stringify(wrongAccount) })])).includes('POLICY_MISMATCH'));
});
test('R6 unknown, sensitive, missing or unparsable policy are distinct stops', () => {
  const u = roleRc(); u.change.after_unknown.assume_role_policy = true; assert.ok(codes(run([u, polRc()])).includes('POLICY_UNKNOWN'));
  const p = polRc(); p.change.after_unknown.policy = true; assert.ok(codes(run([roleRc(), p])).includes('POLICY_UNKNOWN'));
  const s = polRc(); s.change.after_sensitive.policy = true; assert.ok(codes(run([roleRc(), s])).includes('POLICY_SENSITIVE'));
  assert.ok(codes(run([roleRc(), polRc({ policy: '{not json' })])).includes('POLICY_UNREADABLE'));
  assert.ok(codes(run([roleRc({ assume_role_policy: undefined }), polRc()])).includes('POLICY_UNREADABLE'));
  const n = polRc(); n.change.after = null; assert.ok(codes(run([roleRc(), n])).includes('POLICY_UNREADABLE'));
});
test('R7 session duration, managed policies, boundary, inline_policy block, role name', () => {
  assert.ok(codes(run([roleRc({ max_session_duration: 43200 }), polRc()])).includes('SESSION_DURATION'));
  assert.ok(codes(run([roleRc({ max_session_duration: undefined }), polRc()])).includes('SESSION_DURATION'));
  assert.ok(codes(run([roleRc({ managed_policy_arns: ['arn:aws:iam::aws:policy/AdministratorAccess'] }), polRc()])).includes('MANAGED_POLICY'));
  assert.ok(codes(run([roleRc({ managed_policy_arns: 'x' }), polRc()])).includes('MANAGED_POLICY'));
  assert.equal(run([roleRc({ managed_policy_arns: [] }), polRc()]).verdict, 'PASS');
  assert.ok(codes(run([roleRc({ permissions_boundary: 'x' }), polRc()])).includes('PERMISSIONS_BOUNDARY'));
  const pb = roleRc(); pb.change.after_unknown.permissions_boundary = true; assert.ok(codes(run([pb, polRc()])).includes('PERMISSIONS_BOUNDARY'));
  assert.ok(codes(run([roleRc({ inline_policy: [{ name: 'x' }] }), polRc()])).includes('INLINE_POLICY_ON_ROLE'));
  assert.equal(run([roleRc({ inline_policy: [] }), polRc()]).verdict, 'PASS');
  assert.ok(codes(run([roleRc({ name: 'other' }), polRc()])).includes('ROLE_NAME_MISMATCH'));
});
test('input contract: unusable input throws (exit 2), malformed entries stop', () => {
  assert.throws(() => checkG5VerificationPlan('{', { planSha256: SHA, accountId: ACC }));
  assert.throws(() => checkG5VerificationPlan('{}', { planSha256: 'short', accountId: ACC }));
  assert.throws(() => checkG5VerificationPlan('{}', { planSha256: SHA, accountId: '123' }));
  assert.throws(() => checkG5VerificationPlan('{}', { planSha256: SHA }));
  assert.equal(checkG5VerificationPlan('{}', { planSha256: SHA, accountId: ACC }).verdict, 'INVALID');
  assert.equal(checkG5VerificationPlan(JSON.stringify({ resource_changes: good() }), { planSha256: SHA, accountId: ACC }).verdict, 'INVALID', 'no format_version');
  assert.ok(codes(run([...good(), { address: 'x', change: { actions: [] } }])).includes('MALFORMED_ENTRY'));
  assert.ok(codes(run([...good(), null])).includes('MALFORMED_ENTRY'));
  assert.ok(codes(run([...good(), other('aws_iam_role.w', 'aws_iam_role', ['weird'])])).includes('OTHER_ACTION'));
});
test('CLI exit-code contract 0 / 1 / 2 and sha binding', () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-'));
  try {
    const okJ = join(d, 'ok.json'); const badJ = join(d, 'bad.json'); const f = join(d, 'p.tfplan');
    writeFileSync(okJ, JSON.stringify({ format_version: '1.2', resource_changes: good() })); writeFileSync(badJ, JSON.stringify({ format_version: '1.2', resource_changes: [roleRc()] })); writeFileSync(f, 'plan-bytes');
    const cli = (...a) => spawnSync(process.execPath, [join(D, 'g5-verification-plan-check.mjs'), ...a], { encoding: 'utf8' });
    const base = ['--account-id', ACC];
    const a = cli('--plan-json', okJ, '--plan-file', f, ...base); assert.equal(a.status, 0, a.stdout + a.stderr); assert.match(a.stdout, /^PASS g5-verification plan/); assert.match(a.stdout, /plan-sha256=[0-9a-f]{64}/);
    assert.equal(cli('--plan-json', badJ, '--plan-sha256', SHA, ...base).status, 1);
    assert.equal(cli('--plan-json', okJ, '--plan-sha256', SHA, '--json', ...base).status, 0);
    for (const args of [[], ['--plan-json', okJ, ...base], ['--plan-json', okJ, '--plan-file', f, '--plan-sha256', SHA, ...base], ['--plan-json', okJ, '--plan-sha256', SHA], ['--bogus'], ['--plan-json', join(d, 'nope.json'), '--plan-sha256', SHA, ...base], ['--plan-json', okJ, '--plan-file', join(d, 'nope'), ...base]]) assert.equal(cli(...args).status, 2, JSON.stringify(args));
    const empty = join(d, 'empty'); writeFileSync(empty, ''); assert.equal(cli('--plan-json', okJ, '--plan-file', empty, ...base).status, 2);
    writeFileSync(join(d, 'junk.json'), 'nope'); assert.equal(cli('--plan-json', join(d, 'junk.json'), '--plan-sha256', SHA, ...base).status, 2);
    assert.equal(cli('--plan-json', okJ, '--plan-sha256', SHA, '--account-id', 'abc').status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('R9 offline purity: no network, child process or write APIs in the tool source', () => {
  const src = readFileSync(join(D, 'g5-verification-plan-check.mjs'), 'utf8');
  for (const bad of [/node:child_process/, /node:net\b/, /node:http/, /node:dns/, /\bfetch\(/, /writeFile/, /appendFile/, /\bunlink/, /process\.env/]) assert.doesNotMatch(src, bad, String(bad));
  assert.doesNotMatch(src, /\b\d{12}\b/, 'no account id literal');
  assert.doesNotMatch(src, /arn:aws:[a-z]*:[a-z0-9-]*:\d/, 'no ARN literal');
});
test('R8 the account id is never echoed', () => {
  const acc = '123456789012';
  const rcs = [roleRc({ assume_role_policy: JSON.stringify(buildTrustPolicy('9'.repeat(12))) }), polRc()];
  const r = checkG5VerificationPlan(JSON.stringify({ format_version: '1', resource_changes: rcs }), { planSha256: SHA, accountId: acc });
  assert.equal(r.verdict, 'STOP'); assert.ok(!formatReport(r).includes(acc)); assert.ok(!JSON.stringify(r).includes(acc)); assert.ok(!JSON.stringify(r).includes('9'.repeat(12)));
});
