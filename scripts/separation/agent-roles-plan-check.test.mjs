// Q-732 / D2-G1 (CP-23 step 3) — offline checker tests. Fixtures are in-memory plan JSON; no AWS, no state, no secret, no apply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ALLOWED_CHANGE_TYPE, checkAgentRolesPlan, formatReport } from './agent-roles-plan-check.mjs';

const D = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(D, 'agent-roles-plan-check.mjs');
const SHA = 'b'.repeat(64);

/** A managed resource_changes entry. `type` defaults to the aws_* token of the address (or pass it for a data source). */
function rc(address, actions, { mode, type, before, after, importing, previous_address } = {}) {
  const e = { address, mode: mode ?? 'managed', change: { actions, resource: { type: type ?? /(aws_[a-z0-9_]+)\./.exec(address)?.[1] ?? 'unknown' } } };
  if (before !== undefined) e.change.before = before;
  if (after !== undefined) e.change.after = after;
  if (importing !== undefined) e.change.importing = importing;
  if (previous_address !== undefined) e.previous_address = previous_address;
  return e;
}

const plan = (changes, extra = {}) => JSON.stringify({ format_version: '1.2', resource_changes: changes, ...extra });
const check = (text, sha = SHA) => checkAgentRolesPlan(text, { planSha256: sha });
const codes = (r) => r.violations.map((v) => v.code).sort();

test('Q-732 D2-G1: a plan of named aws_ssm_document adds/updates with no destroy passes and records plan sha256 + exact names', () => {
  const r = check(plan([
    rc('aws_ssm_document.provider_split_rolesplit', ['create'], { after: { name: 'kiorly-test-provider-split-rolesplit' } }),
    rc('aws_ssm_document.platform_split_rolesplit', ['create'], { after: { name: 'kiorly-test-platform-split-rolesplit' } }),
    rc('aws_ssm_document.marketplace_split_rolesplit', ['create'], { after: { name: 'kiorly-test-marketplace-split-rolesplit' } }),
    rc('aws_ssm_document.provider_split_rolecheck', ['update'], { before: { content: { hash: 'old' }, name: 'x' }, after: { content: { hash: 'new' }, name: 'x' } }),
    rc('aws_iam_role.this["apply"]', ['no-op'], { before: { name: 'kiorly-test-tofu-apply' }, after: { name: 'kiorly-test-tofu-apply' } }),
    rc('aws_iam_policy.boundary["apply"]', ['no-op']),
    rc('data.aws_iam_policy_document.trust["apply"]', ['read'], { mode: 'data' }),
  ]));
  assert.equal(r.verdict, 'PASS', formatReport(r));
  assert.equal(r.planSha256, SHA);
  assert.equal(r.counts.create, 3);
  assert.equal(r.counts.update, 1);
  assert.equal(r.counts.destroy, 0);
  assert.equal(r.counts.destroy + r.counts.replace + r.counts.delete, 0);
  assert.equal(r.counts.noop, 2);
  assert.equal(r.counts.dataReads, 1);
  assert.deepEqual(r.adds.map((a) => a.address), [
    'aws_ssm_document.marketplace_split_rolesplit',
    'aws_ssm_document.platform_split_rolesplit',
    'aws_ssm_document.provider_split_rolesplit',
  ]);
  assert.deepEqual(r.updates, [{ address: 'aws_ssm_document.provider_split_rolecheck', type: ALLOWED_CHANGE_TYPE, changedKeys: ['content'] }]);
  assert.deepEqual(r.violations, []);
  const out = formatReport(r);
  assert.match(out, /^PASS agent-roles plan: 3 named aws_ssm_document add\(s\), 1 named aws_ssm_document update\(s\), 0 destroy, 0 replace/);
  assert.match(out, /~ update aws_ssm_document\.provider_split_rolecheck changed keys: content/);
  assert.ok(!out.includes('new'), 'report must never print before/after values');
  assert.ok(!out.includes('old'));
});

test('Q-732 D2-G1: a no-op plan (nothing to change) passes with 0 adds / 0 changes / 0 destroy', () => {
  const r = check(plan([
    rc('aws_ssm_document.provider_split_rolesplit', ['no-op']),
    rc('aws_iam_role.this["apply"]', ['no-op']),
  ]));
  assert.equal(r.verdict, 'PASS');
  assert.equal(r.counts.create, 0);
  assert.equal(r.counts.update, 0);
  assert.equal(r.counts.destroy, 0);
  assert.match(formatReport(r), /0 named aws_ssm_document add\(s\), 0 named aws_ssm_document update\(s\), 0 destroy/);
});

test('Q-732 D2-G1: any delete is a STOP and counted as destroy', () => {
  const r = check(plan([
    rc('aws_ssm_document.provider_split_rolesplit', ['create']),
    rc('aws_ssm_document.old_doc', ['delete'], { before: { name: 'kiorly-test-provider-split-old' } }),
  ]));
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.delete, 1);
  assert.equal(r.counts.destroy, 1);
  assert.deepEqual(codes(r), ['DELETE']);
  assert.match(formatReport(r), /STOP agent-roles plan: .*1 delete, 0 replace, destroy 1/);
});

test('Q-732 D2-G1: a replace (delete+create or create+delete) is a STOP and counted as destroy', () => {
  for (const actions of [['delete', 'create'], ['create', 'delete']]) {
    const r = check(plan([rc('aws_ssm_document.provider_split_rolesplit', actions, { before: { a: 1 }, after: { a: 2 } })]));
    assert.equal(r.verdict, 'STOP');
    assert.equal(r.counts.replace, 1);
    assert.equal(r.counts.destroy, 1);
    assert.deepEqual(codes(r), ['REPLACE']);
  }
});

test('Q-732 D2-G1: a create of any resource type other than aws_ssm_document is a STOP (IAM role, policy, association, event rule, SNS policy)', () => {
  const cases = [
    ['aws_iam_role.this["apply"]', 'aws_iam_role'],
    ['aws_iam_policy.attached["apply.core"]', 'aws_iam_policy'],
    ['aws_iam_role_policy_attachment.this["apply.core"]', 'aws_iam_role_policy_attachment'],
    ['aws_ssm_association.host_diskwatch', 'aws_ssm_association'],
    ['aws_cloudwatch_event_rule.diskwatch_failed', 'aws_cloudwatch_event_rule'],
    ['aws_sns_topic_policy.test_alerts_events', 'aws_sns_topic_policy'],
  ];
  for (const [address, type] of cases) {
    const r = check(plan([rc(address, ['create'])]));
    assert.equal(r.verdict, 'STOP', address);
    assert.deepEqual(codes(r), ['NON_DOCUMENT_CHANGE'], address);
    assert.equal(r.violations[0].type, type);
    assert.equal(r.counts.create, 1, 'it is still counted as a create, and refused');
    assert.equal(r.counts.other, 1);
    assert.match(formatReport(r), new RegExp(`non-document change ${address.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(${type}\\)`));
  }
});

test('Q-732 D2-G1: an update of any resource type other than aws_ssm_document is a STOP and reports changed keys only', () => {
  const r = check(plan([rc('aws_iam_policy.attached["apply.guard"]', ['update'], { before: { policy: 'old-secretish', tags: { a: '1' } }, after: { policy: 'new-secretish', tags: { a: '2' } } })]));
  assert.equal(r.verdict, 'STOP');
  assert.deepEqual(codes(r), ['NON_DOCUMENT_CHANGE']);
  assert.deepEqual(r.violations[0].impact.changedKeys, ['policy', 'tags']);
  assert.equal(r.counts.update, 1);
  const out = formatReport(r);
  assert.match(out, /non-document change aws_iam_policy\.attached\["apply\.guard"\] \(aws_iam_policy\) \[update\] changed keys: policy, tags/);
  assert.ok(!out.includes('old-secretish') && !out.includes('new-secretish'), 'values must never be printed');
});

test('Q-732 D2-G1: a mixed plan with a document add plus ANY non-document change or destroy is refused entirely', () => {
  const r = check(plan([
    rc('aws_ssm_document.provider_split_rolesplit', ['create']),
    rc('aws_iam_role.this["apply"]', ['update'], { before: { a: 1 }, after: { a: 2 } }),
  ]));
  assert.equal(r.verdict, 'STOP');
  assert.equal(r.counts.create, 1);
  assert.equal(r.counts.adds, 1);
  assert.deepEqual(codes(r), ['NON_DOCUMENT_CHANGE']);
});

test('Q-732 D2-G1: state import or moved state on ANY entry is a STOP, including on a no-op or a document create', () => {
  const moved = check(plan([rc('aws_ssm_document.provider_split_rolesplit', ['no-op'], { previous_address: 'aws_ssm_document.old' })]));
  assert.equal(moved.verdict, 'STOP');
  assert.deepEqual(codes(moved), ['STATE_CHANGE']);
  const imported = check(plan([rc('aws_ssm_document.provider_split_rolesplit', ['create'], { importing: { id: 'i-1' } })]));
  assert.equal(imported.verdict, 'STOP');
  assert.deepEqual(codes(imported), ['STATE_CHANGE']);
  assert.equal(imported.counts.other, 1);
});

test('Q-732 D2-G1: errored, incomplete and deferred plans are STOP; a missing resource_changes is INVALID', () => {
  const normal = [rc('aws_ssm_document.provider_split_rolesplit', ['create'])];
  for (const [extra, code] of [[{ errored: true }, 'PLAN_ERRORED'], [{ complete: false }, 'PLAN_INCOMPLETE'], [{ deferred_changes: [{ a: 1 }] }, 'DEFERRED_CHANGES']]) {
    const r = check(plan(normal, extra));
    assert.equal(r.verdict, 'STOP', code);
    assert.deepEqual(codes(r), [code]);
  }
  const r = check(JSON.stringify({ format_version: '1.2' }));
  assert.equal(r.verdict, 'INVALID');
  assert.equal(r.counts.destroy, 0);
});

test('Q-732 D2-G1: malformed entries, unknown actions and a bad plan sha256 fail closed', () => {
  const malformed = check(JSON.stringify({ resource_changes: [{ address: 'aws_ssm_document.x' }, { address: 'bad address with spaces', change: { actions: ['create'] } }] }));
  assert.equal(malformed.verdict, 'STOP');
  assert.deepEqual(codes(malformed), ['MALFORMED_ENTRY', 'MALFORMED_ENTRY']);
  const forget = check(plan([rc('aws_ssm_document.provider_split_rolesplit', ['forget'])]));
  assert.equal(forget.verdict, 'STOP');
  assert.deepEqual(codes(forget), ['OTHER_ACTION']);
  assert.throws(() => check(plan([]), 'not-a-hash'), /planSha256 must be 64 hex/);
  assert.throws(() => checkAgentRolesPlan('{not json', { planSha256: SHA }), /plan JSON is not readable/);
});

test('Q-732 D2-G1: all failure modes are detected as a set (mutants: each single-change plan is refused; the clean plan passes)', () => {
  const clean = [rc('aws_ssm_document.provider_split_rolesplit', ['create']), rc('aws_ssm_document.provider_split_rolecheck', ['update'], { before: { a: 1 }, after: { a: 2 } })];
  assert.equal(check(plan(clean)).verdict, 'PASS');
  const mutants = [
    [...clean, rc('aws_iam_role.this["apply"]', ['create'])],
    [...clean, rc('aws_ssm_document.old', ['delete'])],
    [...clean, rc('aws_ssm_document.repl', ['delete', 'create'])],
    [...clean, rc('aws_iam_policy.attached["apply.core"]', ['update'], { before: { a: 1 }, after: { a: 2 } })],
    [...clean, rc('aws_ssm_document.moved', ['no-op'], { previous_address: 'aws_ssm_document.was' })],
  ];
  for (const m of mutants) assert.equal(check(plan(m)).verdict, 'STOP');
});

test('Q-732 D2-G1 CLI: exit 0 PASS, 1 STOP, 2 INVALID; --plan-file hashes the saved plan; --json echoes counts without values', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agent-roles-plan-check-'));
  try {
    const planPath = join(dir, 'plan.json');
    const planFile = join(dir, 'plan.tfplan');
    writeFileSync(planPath, plan([rc('aws_ssm_document.provider_split_rolesplit', ['create']), rc('aws_ssm_document.provider_split_rolecheck', ['update'], { before: { k: 'SECRET_OLD' }, after: { k: 'SECRET_NEW' } })]));
    writeFileSync(planFile, Buffer.from('saved-plan-fixture-bytes'));
    const sha = createHash('sha256').update(Buffer.from('saved-plan-fixture-bytes')).digest('hex');
    const ok = spawnSync(process.execPath, [SCRIPT, '--plan-json', planPath, '--plan-file', planFile], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, new RegExp(`^PASS agent-roles plan: 1 named aws_ssm_document add\\(s\\), 1 named aws_ssm_document update\\(s\\), 0 destroy, 0 replace; plan-sha256=${sha}`));
    assert.ok(!ok.stdout.includes('SECRET_OLD') && !ok.stdout.includes('SECRET_NEW'));

    const stopPath = join(dir, 'stop.json');
    writeFileSync(stopPath, plan([rc('aws_iam_role.this["apply"]', ['create'])]));
    const stop = spawnSync(process.execPath, [SCRIPT, '--plan-json', stopPath, '--plan-sha256', SHA, '--json'], { encoding: 'utf8' });
    assert.equal(stop.status, 1);
    const parsed = JSON.parse(stop.stdout);
    assert.equal(parsed.verdict, 'STOP');
    assert.equal(parsed.planSha256, SHA);
    assert.deepEqual(parsed.violations.map((v) => v.code), ['NON_DOCUMENT_CHANGE']);

    const bad = spawnSync(process.execPath, [SCRIPT, '--plan-json', join(dir, 'missing.json'), '--plan-sha256', SHA], { encoding: 'utf8' });
    assert.equal(bad.status, 2);
    assert.match(bad.stdout, /^INVALID agent-roles plan: input invalid/);
    const usage = spawnSync(process.execPath, [SCRIPT, '--plan-json', planPath], { encoding: 'utf8' });
    assert.equal(usage.status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
