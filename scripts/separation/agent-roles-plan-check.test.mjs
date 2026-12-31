import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { EXPECTED_ADD, EXPECTED_CHANGE, checkAgentRolesPlan, formatReport, printTargets } from './agent-roles-plan-check.mjs';

const SHA = 'b'.repeat(64);
const D = dirname(fileURLToPath(import.meta.url));
const rc = (name, actions, type = 'aws_ssm_document', extra = {}) => ({ address: `${type}.${name}`, type, change: { actions, before: {}, after: {}, ...extra } });
const good = () => [...EXPECTED_ADD.map((n) => rc(n, ['create'])), ...EXPECTED_CHANGE.map((n) => rc(n, ['update'])), rc('other_doc', ['no-op'])];
const run = (changes, o = {}, top = {}) => checkAgentRolesPlan(JSON.stringify({ resource_changes: changes, ...top }), { planSha256: SHA, ...o });
const codes = (r) => r.violations.map((x) => x.code);

test('expected set: 16 add + 14 change, unique, 30 targets (includes b4-verify from PR 1056 and the platform rolecheck from PR 1096)', () => {
  assert.equal(EXPECTED_ADD.length, 16); assert.equal(EXPECTED_CHANGE.length, 14);
  assert.equal(new Set([...EXPECTED_ADD, ...EXPECTED_CHANGE]).size, 30);
  assert.equal(printTargets().length, 30);
  assert.ok(EXPECTED_ADD.includes('marketplace_split_b4_verify'), 'Q-835 b4-verify document must be in the add set');
  assert.ok(printTargets().includes('-target=aws_ssm_document.marketplace_split_b4_verify'));
});
test('the platform rolecheck document (PR 1096) is KNOWN: in the add set, in the targets, exact name resolves; a plan without it stops and a plan creating it passes', () => {
  assert.ok(EXPECTED_ADD.includes('platform_split_rolecheck') && !EXPECTED_CHANGE.includes('platform_split_rolecheck'));
  assert.ok(printTargets().includes('-target=aws_ssm_document.platform_split_rolecheck'));
  assert.equal(run(good()).verdict, 'PASS'); assert.ok(run(good()).adds.includes('aws_ssm_document.platform_split_rolecheck'));
  const without = good().filter((x) => x.address !== 'aws_ssm_document.platform_split_rolecheck');
  const r = run(without); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH')); assert.deepEqual(r.missing, ['aws_ssm_document.platform_split_rolecheck']);
  assert.equal(run([...without, rc('platform_split_rolecheck', ['update'])]).verdict, 'STOP', 'created as an in-place change is refused');
  assert.equal(run([...good(), rc('platform_split_rolecheck', ['delete'])]).verdict, 'STOP', 'the zero destroy rule still applies to it');
  assert.equal(run([...good(), rc('platform_split_rolecheck', ['delete', 'create'])], { looseCounts: true }).verdict, 'STOP', 'replace is refused even with --loose-counts');
  assert.equal(run([...good(), rc('platform_split_rolecheck_x', ['create'])]).verdict, 'STOP', 'a sibling name is not widened in');
});
test('a plan that omits b4-verify (the stale 14 add / 28) stops on count and missing', () => {
  const stale = good().filter((x) => x.address !== 'aws_ssm_document.marketplace_split_b4_verify');
  const r = run(stale); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH'));
  assert.deepEqual(r.missing, ['aws_ssm_document.marketplace_split_b4_verify']);
});
test('exact 16 add / 14 change / 0 destroy passes; no-op ignored', () => {
  const r = run(good()); assert.equal(r.verdict, 'PASS'); assert.deepEqual(r.counts, { add: 16, change: 14, destroy: 0, noop: 1, other: 0 });
  assert.match(formatReport(r), /^PASS agent-roles plan: 16 add, 14 change/);
});
test('the stale "1 add" plan stops on count', () => {
  const r = run([rc('platform_split_rolesplit', ['create'])]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('COUNT_MISMATCH'));
});
test('any destroy or replace stops', () => {
  assert.ok(codes(run([...good(), rc('db_split_read', ['delete'])])).includes('DESTROY'));
  assert.ok(codes(run([...good(), rc('db_split_read', ['delete', 'create'])])).includes('REPLACE'));
  assert.equal(run([...good(), rc('db_split_read', ['create', 'delete'])]).verdict, 'STOP');
});
test('a document outside the allowed set stops', () => {
  const r = run([...good(), rc('db_split_create_db', ['update'])]); assert.equal(r.verdict, 'STOP'); assert.ok(codes(r).includes('OUTSIDE_SET'));
});
test('IAM, KMS and bucket policy changes are POLICY_CHANGE and stop', () => {
  for (const t of ['aws_iam_role', 'aws_iam_policy', 'aws_kms_key_policy', 'aws_s3_bucket_policy', 'aws_iam_role_policy_attachment']) {
    const r = run([...good(), rc('x', ['update'], t)]); assert.equal(r.verdict, 'STOP', t); assert.ok(codes(r).includes('POLICY_CHANGE'), t);
  }
  assert.ok(codes(run([...good(), rc('x', ['create'], 'aws_sns_topic_policy')])).includes('POLICY_CHANGE'));
});
test('other non-document resources stop as OUTSIDE_SET', () => {
  assert.ok(codes(run([...good(), rc('x', ['create'], 'aws_ssm_association')])).includes('OUTSIDE_SET'));
});
test('create/update confusion and missing documents stop', () => {
  const swapped = good().map((x) => (x.address.endsWith('.db_split_read') ? rc('db_split_read', ['create']) : x));
  assert.ok(codes(run(swapped)).includes('CREATE_EXPECTED_AS_CHANGE'));
  assert.equal(run(good().slice(1)).verdict, 'STOP');
});
test('import, moved state, errored, incomplete, deferred stop', () => {
  assert.ok(codes(run([...good(), rc('x', ['no-op'], 'aws_ssm_document', { importing: { id: 'x' } })])).includes('STATE_CHANGE'));
  assert.ok(codes(run([...good(), { ...rc('x', ['no-op']), previous_address: 'a.b' }])).includes('STATE_CHANGE'));
  assert.equal(run(good(), {}, { errored: true }).verdict, 'STOP');
  assert.equal(run(good(), {}, { complete: false }).verdict, 'STOP');
  assert.equal(run(good(), {}, { deferred_changes: [{}] }).verdict, 'STOP');
});
test('a malformed entry beside 30 good ones stops, also with --loose-counts', () => {
  const bad = [
    { address: 'aws_ssm_document.db_split_read', type: 'aws_ssm_document', change: { actions: [] } },
    { address: 'aws_ssm_document.db_split_read', type: 'aws_ssm_document', change: { actions: [1] } },
    { address: 'aws_ssm_document.has space', type: 'aws_ssm_document', change: { actions: ['update'] } },
    { address: 42, change: { actions: ['update'] } },
    { address: 'aws_ssm_document.x' },
    null,
    'text',
  ];
  for (const m of bad) {
    for (const o of [{}, { looseCounts: true }]) {
      const r = run([...good(), m], o);
      assert.equal(r.verdict, 'STOP', JSON.stringify(m));
      assert.ok(codes(r).includes('MALFORMED_ENTRY'), JSON.stringify(m));
      assert.ok(r.counts.other >= 1, JSON.stringify(m));
    }
  }
});
test('--loose-counts relaxes only the count, never destroy or policy', () => {
  assert.equal(run(good().slice(1), { looseCounts: true }).verdict, 'PASS');
  assert.equal(run([...good(), rc('db_split_read', ['delete'])], { looseCounts: true }).verdict, 'STOP');
  assert.equal(run([...good(), rc('r', ['update'], 'aws_iam_role')], { looseCounts: true }).verdict, 'STOP');
});
test('--loose-counts never widens the exact names: sibling, prefix and suffix names of known documents stay OUTSIDE_SET and hard (review 277 G1)', () => {
  for (const name of ['platform_split_rolecheck_x', 'platform_split_rolecheck2', 'platform_split_rolechec', 'xplatform_split_rolecheck', 'platform_split_rolesplit_x', 'marketplace_split_b4_verify_x']) {
    const r = run([...good(), rc(name, ['create'])], { looseCounts: true }); assert.equal(r.verdict, 'STOP', name); assert.ok(codes(r).includes('OUTSIDE_SET'), `${name}: ${codes(r)}`);
    const u = run([...good(), rc(name, ['update'])], { looseCounts: true }); assert.equal(u.verdict, 'STOP', `update ${name}`); assert.ok(codes(u).includes('OUTSIDE_SET'), `update ${name}: ${codes(u)}`);
  }
  assert.equal(run([...good().filter((x) => x.address !== 'aws_ssm_document.platform_split_rolecheck'), rc('platform_split_rolecheck_x', ['create'])], { looseCounts: true }).verdict, 'STOP', 'a sibling cannot stand in for the missing document');
  assert.equal(run(good(), { looseCounts: true }).verdict, 'PASS');
});
test('report never prints values; invalid input rejected', () => {
  const r = run([...good(), { address: 'aws_iam_role.r', type: 'aws_iam_role', change: { actions: ['update'], before: { secret: 'S3CRET' }, after: { secret: 'T0P' } } }]);
  assert.ok(!formatReport(r).includes('S3CRET') && !formatReport(r).includes('T0P'));
  assert.throws(() => checkAgentRolesPlan('{}', { planSha256: 'x' }));
  assert.throws(() => checkAgentRolesPlan('not json', { planSha256: SHA }));
  assert.equal(checkAgentRolesPlan('{}', { planSha256: SHA }).verdict, 'INVALID');
});
test('CLI: exit codes 0, 1, 2 and --print-targets', () => {
  const d = mkdtempSync(join(tmpdir(), 'arpc-'));
  try {
    const ok = join(d, 'ok.json'); const bad = join(d, 'bad.json');
    writeFileSync(ok, JSON.stringify({ resource_changes: good() })); writeFileSync(bad, JSON.stringify({ resource_changes: [...good(), rc('r', ['delete'], 'aws_iam_role')] }));
    const S = join(D, 'agent-roles-plan-check.mjs');
    assert.equal(spawnSync('node', [S, '--plan-json', ok, '--plan-sha256', SHA]).status, 0);
    assert.equal(spawnSync('node', [S, '--plan-json', bad, '--plan-sha256', SHA]).status, 1);
    assert.equal(spawnSync('node', [S, '--plan-json', ok]).status, 2);
    const t = spawnSync('node', [S, '--print-targets'], { encoding: 'utf8' });
    assert.equal(t.status, 0); assert.equal(t.stdout.trim().split('\n').length, 30);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
