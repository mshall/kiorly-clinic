import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkG5VerificationPlan, formatReport, isAddr, configState, addressType, runCli, PASS_PREFIX } from './g5-verification-plan-check.mjs';
import { SHA, ACC, DIR, ROLE_ADDRESS, POLICY_ADDRESS, ROLE_NAME, buildPermissionPolicy, buildTrustPolicy, roleRc, polRc, good, other, run, codes, loadReal, roleConfig, planText } from './g5-verification-plan-check.fixtures.mjs';

const D = DIR;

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
    writeFileSync(okJ, planText(good())); writeFileSync(badJ, planText([roleRc()])); writeFileSync(f, 'plan-bytes');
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

// ---- realistic `tofu show -json` layer (genuine OpenTofu 1.13.9 / aws 6.75.0 output, see fixtures/g5-verification-plan/README.md) ----
const real = () => loadReal();
const runReal = (plan) => checkG5VerificationPlan(JSON.stringify(plan), { planSha256: SHA, accountId: ACC });
const realRole = (plan) => plan.resource_changes.find((r) => r.type === 'aws_iam_role');
const realRoleCfg = (plan) => plan.configuration.root_module.module_calls.g5_option_q_verification_principal.module.resources.find((r) => r.type === 'aws_iam_role');

test('REAL the genuine tofu plan of the committed root passes, via the library and via the CLI with the same exit code', () => {
  const r = runReal(real()); assert.equal(r.verdict, 'PASS', JSON.stringify(r.violations)); assert.deepEqual(r.counts, { add: 2, change: 0, destroy: 0, noop: 0, other: 0 });
  const c = spawnSync(process.execPath, [join(D, 'g5-verification-plan-check.mjs'), '--plan-json', join(D, 'fixtures/g5-verification-plan/real-tofu-1.13.9-aws-6.75.0-2add.plan.json'), '--plan-sha256', SHA, '--account-id', ACC], { encoding: 'utf8' });
  assert.equal(c.status, 0, c.stdout); assert.ok(c.stdout.startsWith(PASS_PREFIX));
});
test('REAL shape facts the checker relies on (guards the fixture itself)', () => {
  const p = real(); const role = realRole(p);
  assert.equal(role.change.after.managed_policy_arns, undefined, 'provider plans managed_policy_arns as unknown: absent from after');
  assert.equal(role.change.after_unknown.managed_policy_arns, true); assert.equal(role.change.after_unknown.inline_policy, true);
  assert.equal(role.change.after.permissions_boundary, null); assert.equal(role.index, ROLE_NAME);
  assert.equal(configState(p, 'g5_option_q_verification_principal', 'aws_iam_role', 'this', 'managed_policy_arns'), 'absent');
  assert.equal(configState(p, 'g5_option_q_verification_principal', 'aws_iam_role', 'this', 'inline_policy'), 'absent');
  assert.ok(!p.resource_changes.some((r) => r.mode === 'data'), 'data sources of a fresh plan live in prior_state, not resource_changes');
});
test('REAL managed_policy_arns unknown + configuration absent: tolerated (provider computes it)', () => { assert.equal(runReal(real()).verdict, 'PASS'); });
test('REAL managed_policy_arns unknown but the role resource configures it to a non-empty or non-constant value: stops', () => {
  for (const expr of [{ references: ['var.extra'] }, { constant_value: ['arn:aws:iam::aws:policy/AdministratorAccess'] }]) {
    const p = real(); realRoleCfg(p).expressions.managed_policy_arns = expr; const r = runReal(p);
    assert.equal(r.verdict, 'STOP'); assert.deepEqual(codes(r), ['MANAGED_POLICY_UNVERIFIABLE']);
  }
});
test('REAL managed_policy_arns unknown and configured as constant empty list: tolerated', () => {
  const p = real(); realRoleCfg(p).expressions.managed_policy_arns = { constant_value: [] }; assert.equal(runReal(p).verdict, 'PASS');
});
test('REAL managed_policy_arns unknown and configuration section missing or the module not found: fail closed', () => {
  const a = real(); delete a.configuration; assert.deepEqual(codes(runReal(a)).sort(), ['INLINE_POLICY_ON_ROLE_UNVERIFIABLE', 'MANAGED_POLICY_UNVERIFIABLE']);
  const b = real(); b.configuration.root_module.module_calls = {}; assert.equal(runReal(b).verdict, 'STOP');
  const c = real(); c.configuration.root_module.module_calls.g5_option_q_verification_principal.module.resources = realRoleCfg(c) ? [realRoleCfg(c), realRoleCfg(c)] : []; assert.equal(runReal(c).verdict, 'STOP', 'ambiguous (duplicate) role resource config');
});
test('REAL managed_policy_arns absent from after with NO unknown marker: fail closed (not a provider-computed value)', () => {
  const p = real(); delete realRole(p).change.after_unknown.managed_policy_arns; const r = runReal(p);
  assert.equal(r.verdict, 'STOP'); assert.deepEqual(codes(r), ['MANAGED_POLICY_UNVERIFIABLE']);
});
test('REAL managed_policy_arns known: non-empty stops, empty list and null pass', () => {
  for (const [val, want] of [[['arn:aws:iam::aws:policy/ReadOnlyAccess'], 'MANAGED_POLICY'], [[], null], [null, null]]) {
    const p = real(); const ch = realRole(p).change; ch.after.managed_policy_arns = val; delete ch.after_unknown.managed_policy_arns;
    const r = runReal(p); if (want) { assert.equal(r.verdict, 'STOP'); assert.deepEqual(codes(r), [want]); } else assert.equal(r.verdict, 'PASS', JSON.stringify(r.violations));
  }
});
test('REAL inline_policy block on the role: configured, known non-empty and unverifiable each stop; known empty passes', () => {
  const a = real(); realRoleCfg(a).expressions.inline_policy = [{ name: { constant_value: 'x' } }]; assert.deepEqual(codes(runReal(a)), ['INLINE_POLICY_ON_ROLE_UNVERIFIABLE']);
  const b = real(); const ch = realRole(b).change; ch.after.inline_policy = [{ name: 'x', policy: '{}' }]; delete ch.after_unknown.inline_policy; assert.deepEqual(codes(runReal(b)), ['INLINE_POLICY_ON_ROLE']);
  const c = real(); const cc = realRole(c).change; cc.after.inline_policy = []; delete cc.after_unknown.inline_policy; assert.equal(runReal(c).verdict, 'PASS');
});
test('REAL permissions_boundary: set, or planned unknown, stops; null passes', () => {
  const a = real(); realRole(a).change.after.permissions_boundary = 'arn:aws:iam::000000000000:policy/x'; assert.deepEqual(codes(runReal(a)), ['PERMISSIONS_BOUNDARY']);
  const b = real(); delete realRole(b).change.after.permissions_boundary; realRole(b).change.after_unknown.permissions_boundary = true; assert.deepEqual(codes(runReal(b)), ['PERMISSIONS_BOUNDARY']);
});
test('REAL the genuine plan with a tampered inline policy, a widened trust, or an extra attachment stops with the specific code', () => {
  const a = real(); const pol = a.resource_changes.find((r) => r.type === 'aws_iam_role_policy'); const doc = JSON.parse(pol.change.after.policy); doc.Statement[0].Action.push('lambda:*'); pol.change.after.policy = JSON.stringify(doc);
  assert.deepEqual(codes(runReal(a)), ['POLICY_MISMATCH']);
  const b = real(); const tr = JSON.parse(realRole(b).change.after.assume_role_policy); tr.Statement[0].Condition.StringLike['token.actions.githubusercontent.com:job_workflow_ref'] = '*'; realRole(b).change.after.assume_role_policy = JSON.stringify(tr);
  assert.deepEqual(codes(runReal(b)), ['POLICY_MISMATCH']);
  const c = real(); c.resource_changes.push({ address: 'module.g5_option_q_verification_principal.aws_iam_role_policy_attachment.managed["x|y"]', module_address: 'module.g5_option_q_verification_principal', mode: 'managed', type: 'aws_iam_role_policy_attachment', change: { actions: ['create'], before: null, after: {}, after_unknown: {}, after_sensitive: {} } });
  const rc = runReal(c); assert.equal(rc.verdict, 'STOP'); assert.ok(codes(rc).includes('MALFORMED_ENTRY'), 'a real attachment key (role|arn) is outside the R5 address charset: stops as unprintable');
  c.resource_changes.at(-1).address = 'module.g5_option_q_verification_principal.aws_iam_role_policy_attachment.managed["x"]';
  const rd = runReal(c); assert.ok(codes(rd).includes('POLICY_CHANGE')); assert.ok(codes(rd).includes('COUNT_MISMATCH'));
});

// ---- R9 doc-guard against the existing design text (the only stable sitting text on main) ----
test('R9 doc-guard: the design doc step 3 expectation equals what the checker enforces; the doc does not yet name the checker (not invented here)', () => {
  const doc = readFileSync(join(D, '..', '..', '_docs', 'separation', 'G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md'), 'utf8');
  assert.ok(doc.includes('expected: 1 role, 1 inline policy, 0 OIDC providers, 0 managed attachments'), 'design step 3 marker changed: re-pin this guard to the new sitting text');
  const r = runReal(real()); assert.equal(r.verdict, 'PASS');
  assert.equal(r.counts.add, 2); assert.deepEqual(r.found.map((a) => a.split('.').slice(-2)[0]), ['aws_iam_role', 'aws_iam_role_policy']);
  assert.ok(!doc.includes('g5-verification-plan-check'), 'the doc now names the checker: replace this assertion with a guard that the quoted PASS line equals PASS_PREFIX');
});

// ---- review 283/284 round: B1 policy role pin, B2 INVALID exit contract, and the non-blocking findings ----
const realPol = (plan) => plan.resource_changes.find((r) => r.type === 'aws_iam_role_policy');
const cli = (...a) => spawnSync(process.execPath, [join(D, 'g5-verification-plan-check.mjs'), ...a], { encoding: 'utf8' });

test('B1 REAL the inline policy must attach to the pinned role: another known role name stops with POLICY_ROLE_MISMATCH', () => {
  const p = real(); const ch = realPol(p).change; assert.equal(ch.after_unknown.role, true, 'genuine plan: role is unknown');
  assert.equal(runReal(p).verdict, 'PASS');
  ch.after.role = 'some-other-existing-role'; delete ch.after_unknown.role;
  const r = runReal(p); assert.equal(r.verdict, 'STOP'); assert.deepEqual(codes(r), ['POLICY_ROLE_MISMATCH']);
  const q = real(); const c2 = realPol(q).change; c2.after.role = ROLE_NAME; delete c2.after_unknown.role; assert.equal(runReal(q).verdict, 'PASS', 'known and equal to the pinned name is accepted');
  const m = real(); const c3 = realPol(m).change; delete c3.after_unknown.role; assert.deepEqual(codes(runReal(m)), ['POLICY_ROLE_MISMATCH'], 'absent without an unknown marker stops');
  const n = real(); const c4 = realPol(n).change; c4.after.role = ROLE_NAME.toUpperCase(); delete c4.after_unknown.role; assert.deepEqual(codes(runReal(n)), ['POLICY_ROLE_MISMATCH'], 'exact, case-sensitive');
});
test('allowlisted attributes: role path, force_detach_policies and policy name; tags are deliberately not pinned', () => {
  const a = real(); realRole(a).change.after.path = '/evil/'; assert.deepEqual(codes(runReal(a)), ['ROLE_PATH_MISMATCH']);
  const b = real(); realRole(b).change.after.force_detach_policies = true; assert.deepEqual(codes(runReal(b)), ['ROLE_DETACH_MISMATCH']);
  const c = real(); realPol(c).change.after.name = 'other'; assert.deepEqual(codes(runReal(c)), ['POLICY_NAME_MISMATCH']);
  const d = real(); realRole(d).change.after.tags = { Anything: 'goes' }; assert.equal(runReal(d).verdict, 'PASS', 'tags carry the sitting review date and grant nothing: documented as not pinned');
});
test('B2 CLI: every INVALID input class exits 2 with an INVALID line on stdout; resource_changes [] is STOP exit 1', () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-inv-'));
  try {
    const cases = { array: '[]', null: 'null', string: '"x"', number: '5', 'no resource_changes': '{"format_version":"1.2"}', 'resource_changes null': '{"format_version":"1.2","resource_changes":null}', 'resource_changes object': '{"format_version":"1.2","resource_changes":{}}', 'no format_version': '{"resource_changes":[]}', 'empty format_version': '{"format_version":"","resource_changes":[]}' };
    for (const [name, body] of Object.entries(cases)) {
      const f = join(d, `${name.replace(/ /g, '_')}.json`); writeFileSync(f, body);
      const r = cli('--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC);
      assert.equal(r.status, 2, `${name}: exit code, stdout=${r.stdout}`); assert.match(r.stdout, /^INVALID g5-verification plan: /, name);
      const j = cli('--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC, '--json'); assert.equal(j.status, 2, `${name} --json`);
    }
    const e = join(d, 'empty.json'); writeFileSync(e, JSON.stringify({ format_version: '1.2', resource_changes: [], configuration: roleConfig() }));
    const r = cli('--plan-json', e, '--plan-sha256', SHA, '--account-id', ACC); assert.equal(r.status, 1); assert.match(r.stdout, /^STOP g5-verification plan/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('N3 strict types: errored/complete must be booleans; uppercase and non-string actions are malformed', () => {
  for (const [k, val] of [['errored', 'true'], ['errored', null], ['errored', 0], ['complete', 'false'], ['complete', null], ['complete', 1]]) assert.deepEqual(codes(run(good(), { [k]: val })), ['PLAN_FLAG_INVALID'], `${k}=${JSON.stringify(val)}`);
  assert.equal(run(good(), { errored: false, complete: true }).verdict, 'PASS');
  const up = roleRc(); up.change.actions = ['CREATE']; assert.ok(codes(run([up, polRc()])).includes('MALFORMED_ENTRY'));
  const ns = roleRc(); ns.change.actions = [1]; assert.ok(codes(run([ns, polRc()])).includes('MALFORMED_ENTRY'));
});
test('N1 resource_drift and managed prior_state resources stop; data sources in prior_state (genuine plan) pass', () => {
  const a = real(); a.resource_drift = [{ address: 'aws_iam_role.old' }]; assert.deepEqual(codes(runReal(a)), ['RESOURCE_DRIFT']);
  const e = real(); e.resource_drift = []; assert.equal(runReal(e).verdict, 'PASS');
  const b = real(); b.prior_state.values.root_module.child_modules[0].resources.push({ address: 'aws_iam_role.old', mode: 'managed', type: 'aws_iam_role' }); assert.deepEqual(codes(runReal(b)), ['PRIOR_STATE_RESOURCE']);
  const c = real(); c.prior_state.values.root_module.resources = [{ address: 'aws_iam_role.root', mode: 'managed' }]; assert.deepEqual(codes(runReal(c)), ['PRIOR_STATE_RESOURCE']);
  const d = real(); d.prior_state.values.root_module = 'x'; assert.deepEqual(codes(runReal(d)), ['PRIOR_STATE_RESOURCE'], 'unreadable shape fails closed');
  assert.ok(real().prior_state.values.root_module.child_modules[0].resources.every((r) => r.mode === 'data'), 'fixture guard');
});
test('N2 identity of the two creates: type, mode and provider are cross-checked against the address; rc.type disagreeing with the address stops', () => {
  const a = real(); realRole(a).provider_name = 'registry.opentofu.org/evil/aws'; assert.ok(codes(runReal(a)).includes('RESOURCE_IDENTITY_MISMATCH'));
  const b = real(); delete realRole(b).provider_name; assert.ok(codes(runReal(b)).includes('RESOURCE_IDENTITY_MISMATCH'));
  const c = real(); realRole(c).mode = 'data'; assert.ok(codes(runReal(c)).includes('RESOURCE_IDENTITY_MISMATCH'));
  const d = real(); delete realRole(d).type; assert.ok(!codes(runReal(d)).includes('TYPE_ADDRESS_MISMATCH') && codes(runReal(d)).length > 0, 'missing type on an expected create stops (identity)');
  const e = real(); realRole(e).type = 'aws_iam_role_policy'; assert.ok(codes(runReal(e)).includes('TYPE_ADDRESS_MISMATCH'));
  const f = real(); f.resource_changes.push({ address: 'aws_iam_user.x', mode: 'managed', type: 'aws_sqs_queue', change: { actions: ['create'], before: null, after: {} } }); assert.ok(codes(runReal(f)).includes('TYPE_ADDRESS_MISMATCH'), 'a benign rc.type cannot hide an IAM address');
  assert.equal(addressType('module.m.aws_iam_role.this["a-b"]'), 'aws_iam_role'); assert.equal(addressType('data.aws_caller_identity.current'), 'aws_caller_identity'); assert.equal(addressType('nonsense'), null);
});
test('survivors pinned: upper-case sha is normalised, destroy and change counts are reported', () => {
  const r = checkG5VerificationPlan(planText(good()), { planSha256: 'ABCDEF0123456789'.repeat(4), accountId: ACC }); assert.equal(r.planSha256, 'abcdef0123456789'.repeat(4)); assert.match(formatReport(r), /plan-sha256=abcdef0123456789/);
  const d = run([...good(), other('aws_iam_role.z', 'aws_iam_role', ['delete'])]); assert.equal(d.counts.destroy, 1); const u = run([...good(), other('aws_iam_role.y', 'aws_iam_role', ['update'])]); assert.equal(u.counts.change, 1);
});
test('configState filters: decoy resources in the module configuration (data, other type, other name) do not change the verdict', () => {
  const p = real(); const mod = p.configuration.root_module.module_calls.g5_option_q_verification_principal.module; const bad = { managed_policy_arns: { references: ['var.x'] }, inline_policy: [{}] };
  mod.resources.push({ address: 'data.aws_iam_role.this', mode: 'data', type: 'aws_iam_role', name: 'this', expressions: bad },
    { address: 'aws_iam_role_policy.this', mode: 'managed', type: 'aws_iam_role_policy', name: 'this', expressions: bad },
    { address: 'aws_iam_role.other', mode: 'managed', type: 'aws_iam_role', name: 'other', expressions: bad });
  assert.equal(runReal(p).verdict, 'PASS');
  const q = real(); realRoleCfg(q).expressions.managed_policy_arns = null; assert.deepEqual(codes(runReal(q)), ['MANAGED_POLICY_UNVERIFIABLE'], 'a present key with a falsy value is configured, not absent');
});
test('REAL dynamic "inline_policy" block (genuine tofu 1.13.9 / aws 6.75.0 output of a scratch role, see README): the block is absent from configuration expressions, so the known after list and the array-shaped unknown marker are what stop it', () => {
  const p = real(); const ch = realRole(p).change;
  ch.after.inline_policy = [{ name: 'a', policy: '' }]; ch.after_unknown.inline_policy = [{}];
  assert.deepEqual(codes(runReal(p)), ['INLINE_POLICY_ON_ROLE']);
  const q = real(); const c2 = realRole(q).change; delete c2.after.inline_policy; c2.after_unknown.inline_policy = [{}];
  assert.deepEqual(codes(runReal(q)), ['INLINE_POLICY_ON_ROLE_UNVERIFIABLE'], 'array-shaped unknown marker is not the provider-computed `true`');
});
test('CLI: duplicate flags exit 2; runCli turns an unexpected throw into exit 2, not node default 1', () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-dup-'));
  try {
    const f = join(d, 'ok.json'); writeFileSync(f, planText(good()));
    for (const args of [['--plan-json', f, '--plan-json', f], ['--account-id', ACC, '--account-id', ACC], ['--plan-sha256', SHA, '--plan-sha256', SHA], ['--json', '--json']]) assert.equal(cli(...[...args, ...(args.includes('--plan-json') ? [] : ['--plan-json', f]), ...(args.includes('--plan-sha256') ? [] : ['--plan-sha256', SHA]), ...(args.includes('--account-id') ? [] : ['--account-id', ACC])]).status, 2, JSON.stringify(args));
    assert.equal(cli('--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC).status, 0);
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.equal(runCli(undefined), 2); assert.equal(runCli(null), 2);
});

// ---- Hardening 3 (reviews 285 N-A, N-B, N-D and 286 N1, N2): strict policy parsing, stricter unknown markers, boundary pins. ----
const dupFirst = (obj) => JSON.stringify(obj).replace('{', '{"Version":"1999-01-01",'); // bad key FIRST, pinned value last: JSON.parse would keep the pinned one
const dupLast = (obj) => JSON.stringify(obj).replace(/\}$/, ',"Version":"1999-01-01"}');
test('N-B duplicate keys in a policy document stop with POLICY_DUPLICATE_KEY, whichever duplicate comes first (permission and trust documents, nested too)', () => {
  const perm = buildPermissionPolicy(ACC); const trust = buildTrustPolicy(ACC);
  assert.equal(JSON.parse(dupFirst(perm)).Version, '2012-10-17', 'the pre-fix JSON.parse would have read the pinned value (last wins)');
  for (const [name, plan] of [['perm first', [roleRc(), polRc({ policy: dupFirst(perm) })]], ['perm last', [roleRc(), polRc({ policy: dupLast(perm) })]], ['trust first', [roleRc({ assume_role_policy: dupFirst(trust) }), polRc()]], ['trust last', [roleRc({ assume_role_policy: dupLast(trust) }), polRc()]]]) {
    const r = run(plan); assert.equal(r.verdict, 'STOP', name); assert.ok(codes(r).includes('POLICY_DUPLICATE_KEY'), `${name}: ${codes(r)}`);
    assert.doesNotMatch(formatReport(r), /Version|1999/, 'the key name and value are never printed');
  }
  const nested = JSON.stringify(perm).replace('"Effect":"Allow"', '"Effect":"Deny","Effect":"Allow"');
  assert.notEqual(nested, JSON.stringify(perm)); assert.ok(codes(run([roleRc(), polRc({ policy: nested })])).includes('POLICY_DUPLICATE_KEY'));
});
test('N-B other non-strict documents stay POLICY_UNREADABLE: __proto__ key, trailing content, control character, BOM, empty, non-string', () => {
  const p = JSON.stringify(buildPermissionPolicy(ACC));
  for (const [name, doc] of [['__proto__', p.replace('{', '{"__proto__":{},')], ['trailing', `${p} x`], ['control char', p.replace('Allow', 'Al\u0001low')], ['bom', `\uFEFF${p}`], ['empty', ''], ['syntax', '{not json']]) {
    const r = run([roleRc(), polRc({ policy: doc })]); assert.equal(r.verdict, 'STOP', name); assert.ok(codes(r).includes('POLICY_UNREADABLE'), `${name}: ${codes(r)}`);
  }
  assert.ok(codes(run([roleRc(), polRc({ policy: 5 })])).includes('POLICY_UNREADABLE'));
  assert.equal(run([roleRc(), polRc({ policy: JSON.stringify(buildPermissionPolicy(ACC), null, 2) })]).verdict, 'PASS', 'whitespace and layout differences are not duplicates');
});
test('N-B CLI: a duplicate-key policy document is STOP, exit 1, with the specific code on stdout', () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-dup-'));
  try {
    const f = join(d, 'dup.json'); writeFileSync(f, planText([roleRc(), polRc({ policy: dupFirst(buildPermissionPolicy(ACC)) })]));
    const r = cli('--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC); assert.equal(r.status, 1); assert.match(r.stdout, /^STOP g5-verification plan/); assert.match(r.stdout, /- policy_duplicate_key \S+ policy\n/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('N1 any unknown marker that is not strictly true stops for inline_policy and managed_policy_arns, also beside a known empty list or null', () => {
  for (const attr of ['inline_policy', 'managed_policy_arns']) {
    const code = attr === 'inline_policy' ? 'INLINE_POLICY_ON_ROLE_UNVERIFIABLE' : 'MANAGED_POLICY_UNVERIFIABLE';
    for (const known of [[], null, undefined]) for (const marker of [[{}], {}, [], [true], 'true', 1, null]) {
      const r = run([roleRc({ [attr]: known, ...(known === undefined ? {} : {}) }), polRc()].map((x, i) => { if (i === 0) { x.change.after_unknown[attr] = marker; if (known === undefined) delete x.change.after[attr]; } return x; }));
      assert.equal(r.verdict, 'STOP', `${attr} known=${JSON.stringify(known)} marker=${JSON.stringify(marker)}`); assert.ok(codes(r).includes(code), `${attr} ${JSON.stringify(known)} ${JSON.stringify(marker)}: ${codes(r)}`);
    }
  }
});
test('N1 the genuine shapes still pass: marker true with no value, marker absent or false beside a known empty list or null', () => {
  assert.equal(run(good()).verdict, 'PASS');
  for (const known of [[], null]) { const rc = roleRc({ inline_policy: known }); delete rc.change.after_unknown.inline_policy; assert.equal(run([rc, polRc()]).verdict, 'PASS', JSON.stringify(known)); const f = roleRc({ inline_policy: known }); f.change.after_unknown.inline_policy = false; assert.equal(run([f, polRc()]).verdict, 'PASS', `false ${JSON.stringify(known)}`); }
});
test('N1 RESIDUAL pinned explicitly: a wholly unknown dynamic list (marker true, no value, nothing in configuration) is indistinguishable from the genuine provider-computed case and passes; the module source review is the control', () => {
  const r = run(good()); assert.equal(r.verdict, 'PASS');
  const rc = roleRc(); assert.equal(rc.change.after_unknown.inline_policy, true); assert.equal(rc.change.after.inline_policy, undefined); assert.equal(configState(JSON.parse(planText([rc, polRc()])), 'g5_option_q_verification_principal', 'aws_iam_role', 'this', 'inline_policy'), 'absent');
  assert.equal(runReal(real()).verdict, 'PASS', 'the genuine fixture has exactly this shape');
  assert.match(readFileSync(join(D, 'g5-verification-plan-check.mjs'), 'utf8'), /module source review is the real control for dynamic blocks/, 'the header states the residual');
});

test('N-A policy role: an unknown marker must come with no after.role; other marker shapes ({}, [], false, 1) never read as unknown', () => {
  const withRole = (role, marker) => { const p = polRc({ role }); if (role === undefined) delete p.change.after.role; p.change.after_unknown.role = marker; return run([roleRc(), p]); };
  for (const marker of [{}, [], false, 1, 'true', null, undefined]) { const r = withRole('some-other-role', marker); assert.ok(codes(r).includes('POLICY_ROLE_MISMATCH'), `other role, marker ${JSON.stringify(marker)}`); const u = withRole(undefined, marker); assert.ok(codes(u).includes('POLICY_ROLE_MISMATCH'), `absent role, marker ${JSON.stringify(marker)}`); }
  assert.ok(codes(withRole('some-other-role', true)).includes('POLICY_ROLE_MISMATCH'), 'contradictory: unknown yet a known other role');
  assert.ok(codes(withRole(ROLE_NAME, true)).includes('POLICY_ROLE_MISMATCH'), 'contradictory: unknown yet a known value');
  assert.equal(withRole(undefined, true).verdict, 'PASS'); assert.equal(withRole(ROLE_NAME, false).verdict, 'PASS'); assert.equal(withRole(ROLE_NAME, undefined).verdict, 'PASS');
});

test('N2 provider anchors: awscc, a prefixed namespace, a suffix, a non-string and an absent provider are all RESOURCE_IDENTITY_MISMATCH', () => {
  for (const prov of ['registry.opentofu.org/hashicorp/awscc', 'registry.opentofu.org/hashicorp/aws2', 'registry.opentofu.org/evilhashicorp/aws', 'registry.opentofu.org/hashicorp/aws/', 'registry.opentofu.org/hashicorp/aws ', 'aws', '', 5, null, undefined]) {
    for (const which of [0, 1]) { const pair = good(); pair[which].provider_name = prov; if (prov === undefined) delete pair[which].provider_name; const r = run(pair); assert.equal(r.verdict, 'STOP', `${JSON.stringify(prov)} ${which}`); assert.ok(codes(r).includes('RESOURCE_IDENTITY_MISMATCH'), `${JSON.stringify(prov)} ${which}: ${codes(r)}`); }
  }
  for (const prov of ['registry.opentofu.org/hashicorp/aws', 'registry.terraform.io/hashicorp/aws']) { const pair = good(); pair[0].provider_name = prov; assert.equal(run(pair).verdict, 'PASS', prov); }
});
test('N2 mode and type of the two creates: a data or missing mode, and a wrong rc.type, are RESOURCE_IDENTITY_MISMATCH or TYPE_ADDRESS_MISMATCH', () => {
  for (const mode of ['data', 'Managed', undefined, 5]) { const pair = good(); if (mode === undefined) delete pair[0].mode; else pair[0].mode = mode; assert.ok(codes(run(pair)).includes('RESOURCE_IDENTITY_MISMATCH'), String(mode)); }
  const t = good(); t[1].type = 'aws_iam_role'; assert.ok(codes(run(t)).includes('TYPE_ADDRESS_MISMATCH'));
});
test('N2 prior_state: a resource without a mode, with another mode, or in a child module is a managed resource; data-only state passes', () => {
  const st = (resources, kids) => ({ values: { root_module: { resources, ...(kids ? { child_modules: kids } : {}) } } });
  for (const [name, ps] of [['no mode', st([{ address: 'aws_iam_role.x', type: 'aws_iam_role' }])], ['managed', st([{ address: 'aws_iam_role.x', mode: 'managed' }])], ['other mode', st([{ address: 'x', mode: 'ephemeral' }])], ['non-object entry', st([5])], ['child module', st([], [{ resources: [{ mode: 'managed' }] }])], ['nested child', st([], [{ resources: [], child_modules: [{ resources: [{ type: 'aws_s3_bucket' }] }] }])], ['resources not a list', st('x')], ['child_modules not a list', st([], 'x')]]) {
    const r = run(good(), { prior_state: ps }); assert.equal(r.verdict, 'STOP', name); assert.ok(codes(r).includes('PRIOR_STATE_RESOURCE'), name);
  }
  assert.equal(run(good(), { prior_state: st([{ address: 'data.aws_caller_identity.current', mode: 'data' }], [{ resources: [{ mode: 'data' }] }]) }).verdict, 'PASS');
  assert.equal(run(good(), { prior_state: { format_version: '1.0' } }).verdict, 'PASS'); assert.equal(run(good(), { prior_state: null }).verdict, 'PASS');
});
test('N2 names: trailing space, other case and prefix or suffix of the role name and the policy name are mismatches', () => {
  for (const n of [`${ROLE_NAME} `, ` ${ROLE_NAME}`, ROLE_NAME.toUpperCase(), `${ROLE_NAME}2`, ROLE_NAME.slice(1), '', 5, undefined]) { const rc = roleRc({ name: n }); if (n === undefined) delete rc.change.after.name; assert.ok(codes(run([rc, polRc()])).includes('ROLE_NAME_MISMATCH'), JSON.stringify(n)); }
  for (const n of ['inline ', ' inline', 'Inline', 'INLINE', 'inline2', 'inlin', '', 5, undefined]) { const p = polRc({ name: n }); if (n === undefined) delete p.change.after.name; assert.ok(codes(run([roleRc(), p])).includes('POLICY_NAME_MISMATCH'), JSON.stringify(n)); }
});
test('N2 no-op data addresses are matched exactly: a prefix, a suffix, another index or a managed mode is not the allowed data source', () => {
  const data = (address, mode = 'data', actions = ['read']) => ({ address, mode, type: address.includes('policy_document') ? 'aws_iam_policy_document' : 'aws_caller_identity', change: { actions } });
  const trust = `module.g5_option_q_verification_principal.data.aws_iam_policy_document.trust["${ROLE_NAME}"]`;
  for (const a of ['data.aws_caller_identity.current2', 'data.aws_caller_identity.curren', 'data.aws_caller_identity.current[0]', `${trust}x`, `${trust.replace(ROLE_NAME, 'other')}`, `x${trust}`]) {
    for (const act of [['read'], ['no-op']]) assert.ok(codes(run([...good(), data(a, 'data', act)])).some((c) => c === 'NOOP_OUTSIDE_SET' || c === 'NOOP_ACCESS_RESOURCE'), `${a} ${act}`);
  }
  assert.equal(run([...good(), data('data.aws_caller_identity.current'), data(trust)]).verdict, 'PASS');
  assert.ok(codes(run([...good(), data('data.aws_caller_identity.current', 'managed')])).includes('NOOP_OUTSIDE_SET'));
});
test('N2 sha and account arguments are anchored: extra leading or trailing characters, 63 or 65 hex, 11 or 13 digits all throw (exit 2 through the CLI)', () => {
  const t = planText(good());
  for (const sha of [`x${SHA}`, `${SHA}x`, `${SHA}\n`, `\n${SHA}`, `${SHA}a`, SHA.slice(1), '', ' '.repeat(64), SHA.replace(/c/, 'g')]) assert.throws(() => checkG5VerificationPlan(t, { planSha256: sha, accountId: ACC }), /planSha256/, JSON.stringify(sha));
  for (const acc of [`1${ACC}`, `${ACC}1`, `a${ACC}`, `${ACC}\n`, `\n${ACC}`, ACC.slice(1), '', 'abcdefghijkl', '00000000000 ']) assert.throws(() => checkG5VerificationPlan(t, { planSha256: SHA, accountId: acc }), /accountId/, JSON.stringify(acc));
  assert.equal(checkG5VerificationPlan(t, { planSha256: SHA.toUpperCase(), accountId: ACC }).verdict, 'PASS', 'upper-case hex is accepted and printed lower-case');
  const d = mkdtempSync(join(tmpdir(), 'g5v-anc-'));
  try {
    const f = join(d, 'p.json'); writeFileSync(f, t);
    for (const [flag, v] of [['--plan-sha256', `x${SHA}`], ['--plan-sha256', `${SHA}0`], ['--account-id', `1${ACC}`], ['--account-id', `a${ACC}`]]) {
      const a = ['--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC]; a[a.indexOf(flag) + 1] = v; const r = cli(...a); assert.equal(r.status, 2, `${flag} ${v}`); assert.match(r.stdout, /^INVALID g5-verification plan: /);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('N-D previous_address under change (not only on the entry) is STATE_CHANGE; so is a non-null value of any type', () => {
  for (const v of ['a.b', 5, true, {}, []]) { const r = roleRc(); r.change.previous_address = v; assert.ok(codes(run([r, polRc()])).includes('STATE_CHANGE'), JSON.stringify(v)); }
  const n = roleRc(); n.change.previous_address = null; assert.equal(run([n, polRc()]).verdict, 'PASS'); const p = polRc(); p.change.importing = null; assert.equal(run([roleRc(), p]).verdict, 'PASS');
});
test('N-D deferred_changes and resource_drift: any non-array value (object, string, number, false) or a non-empty array stops; null, absent and [] pass', () => {
  for (const [key, code] of [['deferred_changes', 'DEFERRED_CHANGES'], ['resource_drift', 'RESOURCE_DRIFT']]) {
    for (const v of [{ a: 1 }, {}, 'x', '', 0, 1, false, true, [{}], [0], ['x']]) assert.ok(codes(run(good(), { [key]: v })).includes(code), `${key} ${JSON.stringify(v)}`);
    for (const v of [undefined, null, []]) assert.equal(run(good(), { [key]: v }).verdict, 'PASS', `${key} ${JSON.stringify(v)}`);
  }
});
test('N-D CLI: an unknown flag stops with exit 2 even when every required argument is valid, before any file is read', () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-flag-'));
  try {
    const f = join(d, 'p.json'); writeFileSync(f, planText(good())); const ok = ['--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC];
    assert.equal(cli(...ok).status, 0);
    for (const extra of [['--bogus'], ['--bogus', 'x'], ['--Json'], ['--plan-sha256x', SHA], ['-j'], ['stray']]) { const r = cli(...ok, ...extra); assert.equal(r.status, 2, extra.join(' ')); assert.match(r.stderr, /unknown argument/); assert.equal(r.stdout, '', 'nothing on stdout, so no PASS line can be mistaken'); }
    const before = cli('--bogus', ...ok); assert.equal(before.status, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('N-D the stdout error handler: a reader that closes early on a large STOP report ends in exit 2, never node\'s uncaught-error exit 1 or a silent 0', async () => {
  const d = mkdtempSync(join(tmpdir(), 'g5v-epipe-'));
  try {
    const f = join(d, 'big.json'); const junk = Array.from({ length: 30000 }, (_, i) => other(`aws_sqs_queue.q${i}`, 'aws_sqs_queue', ['update']));
    writeFileSync(f, planText([...good(), ...junk]));
    const { spawn } = await import('node:child_process');
    const code = await new Promise((resolve, reject) => {
      const c = spawn(process.execPath, [join(D, 'g5-verification-plan-check.mjs'), '--plan-json', f, '--plan-sha256', SHA, '--account-id', ACC], { stdio: ['ignore', 'pipe', 'ignore'] });
      let got = false; c.stdout.on('data', () => { if (!got) { got = true; c.stdout.destroy(); } });
      c.on('error', reject); c.on('close', (status) => resolve(status));
    });
    assert.equal(code, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
