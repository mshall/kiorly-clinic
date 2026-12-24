import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { enroll, revoke, signRecord, readRegistry } from '../lib/evidence.mjs';
import { buildSanitized } from '../lib/sanitized.mjs';
import { statusesFromEvidence, publishPayloads, postStatus } from '../lib/reporter.mjs';
import { serviceName, getSecret } from '../lib/credstore.mjs';
import { planMerge, executeMerge, policyFor } from '../lib/merge.mjs';

const H = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', TREE = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432', REPO = 'owner/private-repo';
const NOW = Date.parse('2026-12-26T10:00:00.000Z');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kci-gov-'));
function world(steps = [{ name: 'typecheck', status: 'PASS', ms: 5, exit: 0 }]) {
  const h = tmp(); const { id } = enroll({ h, label: 't' });
  const rec = signRecord({ schema: 1, kciVersion: '0.1.0', repo: REPO, kind: 'branch', pr: null, head: H, base: '', mergeTree: TREE, class: 'FAST_PR_VALIDATION', selected: ['FAST_PR_VALIDATION'], selectMode: 'full', configVersion: 'cafebabe12345678', toolchain: { node: 'v24.15.0' },
    worker: { deviceClass: 'DEVELOPMENT_WORKSTATION', os: 'darwin-27', arch: 'arm64', cpus: 4 }, steps, result: steps.every((s) => s.status === 'PASS') ? 'PASSED' : 'FAILED', treeClean: true, startedAt: '2026-12-26T09:00:00.000Z', finishedAt: '2026-12-26T09:30:00.000Z', checksums: {} }, id, h);
  return { h, id, doc: buildSanitized({ records: [rec], profileId: 'p', h }), reg: readRegistry(h) };
}
const st = (w, o = {}) => statusesFromEvidence({ doc: w.doc, repo: REPO, sha: H, registry: w.reg, now: NOW, requiredClasses: ['FAST_PR_VALIDATION'], maxAgeMs: 24 * 3600e3, ...o });

test('credential store: names are fixed and per role and repo; missing, locked or empty secrets are null; the value never leaves getSecret', () => {
  assert.equal(serviceName('status', REPO), 'kiorly-local-ci.status.owner.private-repo'); assert.equal(serviceName('merge', REPO), 'kiorly-local-ci.merge.owner.private-repo');
  assert.throws(() => serviceName('deploy', REPO)); assert.throws(() => serviceName('status', 'no-slash')); assert.throws(() => serviceName('status', 'a/b; rm -rf'));
  const calls = []; const ok = (c, a) => { calls.push([c, a]); return { status: 0, stdout: 'tok-value\n' }; };
  assert.equal(getSecret('status', REPO, ok), 'tok-value'); assert.deepEqual(calls[0][1].slice(0, 5), ['find-generic-password', '-a', 'kci', '-s', 'kiorly-local-ci.status.owner.private-repo']);
  for (const r of [{ status: 44, stdout: '' }, { status: 0, stdout: '\n' }, { status: 51, stdout: 'x' }]) assert.equal(getSecret('status', REPO, () => r), null);
  assert.equal(getSecret('nope', REPO, ok), null); assert.equal(getSecret('status', '../x', ok), null);
});
test('status publication: verified evidence gives per-class and aggregate success, only fixed keys and fixed text', () => {
  const w = world(); const { verdict, payloads } = st(w); assert.equal(verdict.allow, true);
  assert.deepEqual(payloads.map((p) => [p.context, p.state]), [['kiorly-local-ci/fast_pr_validation', 'success'], ['kiorly-local-ci/required', 'success']]);
  for (const p of payloads) { assert.deepEqual(Object.keys(p).sort(), ['context', 'description', 'state']); assert.doesNotMatch(JSON.stringify(p), /typecheck|\/Users|http|owner|a1b2c3/); }
});
test('status publication never says success for a failed, stale, unsigned, wrong-commit, revoked or missing document', () => {
  const agg = (r) => r.payloads.find((p) => p.context === 'kiorly-local-ci/required').state;
  const failed = world([{ name: 'typecheck', status: 'FAIL', ms: 1, exit: 1 }]); assert.equal(agg(st(failed)), 'failure');
  const w = world();
  assert.equal(agg(st(w, { now: NOW + 30 * 3600e3 })), 'error'); assert.equal(agg(st(w, { sha: '2'.repeat(40) })), 'error');
  const { signature, ...unsigned } = w.doc; assert.equal(agg(st(w, { doc: unsigned })), 'error'); assert.equal(agg(st(w, { doc: null })), 'error'); assert.equal(agg(st(w, { doc: { ...w.doc, head: '3'.repeat(40) } })), 'error');
  revoke(w.id, { h: w.h }); assert.equal(agg(st(w, { registry: readRegistry(w.h) })), 'error');
  assert.equal(agg(st(w, { requiredClasses: ['FAST_PR_VALIDATION', 'SECURITY_SCAN'], registry: w.reg })), 'error', 'incomplete is an error, not success');
  const bad = st(w, { doc: { ...w.doc, checks: [] } }); assert.ok(bad.payloads.every((p) => p.state !== 'success'), 'an unauthentic document contributes no per-class success');
});
test('status posting: dry run sends nothing; no credential is BLOCKED and sends nothing; the token goes only into the environment of the call', () => {
  const w = world(); const { payloads } = st(w); const calls = [];
  const run = (a, env) => { calls.push({ a, env }); return { status: 0, stdout: '' }; };
  assert.equal(publishPayloads({ repo: REPO, sha: H, payloads }).mode, 'DRY_RUN');
  const none = publishPayloads({ repo: REPO, sha: H, payloads, dryRun: false, env: {}, secRun: () => ({ status: 44, stdout: '' }), run }); assert.equal(none.mode, 'BLOCKED'); assert.equal(calls.length, 0);
  const ok = publishPayloads({ repo: REPO, sha: H, payloads, dryRun: false, env: {}, secRun: () => ({ status: 0, stdout: 'SECRET-TOKEN\n' }), run });
  assert.equal(ok.mode, 'POSTED'); assert.equal(calls.length, payloads.length);
  for (const c of calls) { assert.equal(c.env.GH_TOKEN, 'SECRET-TOKEN'); assert.ok(!JSON.stringify(c.a).includes('SECRET-TOKEN')); assert.ok(c.a.includes(`repos/${REPO}/statuses/${H}`)); }
  assert.ok(!JSON.stringify(ok).includes('SECRET-TOKEN'));
  assert.equal(postStatus({ repo: REPO, sha: H, state: 'success', cls: 'A', dryRun: false, env: {}, secRun: () => ({ status: 44, stdout: '' }), run }).mode, 'BLOCKED');
});

const prof = { baseBranch: 'main' };
const okGate = { res: { allow: true, problems: [] }, live: { head: H } };
const okState = { state: 'open', head: H, draft: false, mergeable: true, baseRef: 'main', author: 'a' };
const plan = (o = {}) => planMerge({ repo: REPO, pr: 7, gate: okGate, state: okState, approvals: 0, prof, ...o });
test('merge plan: allowed only when gate, head, state, base branch and approvals all hold', () => {
  const p = plan(); assert.equal(p.allow, true); assert.deepEqual(p.request, { repo: REPO, pr: 7, sha: H, method: 'squash' });
});
test('merge plan denies every doubt: gate deny, moved head, closed, draft, wrong base, not mergeable, unreadable state, missing approvals, bad method', () => {
  const cases = [
    [{ gate: { res: { allow: false, problems: ['NO_EVIDENCE: X'] }, live: { head: H } } }, /GATE: NO_EVIDENCE/], [{ gate: null }, /GATE: GATE_UNAVAILABLE/],
    [{ state: { ...okState, head: 'b'.repeat(40) } }, /HEAD_MOVED/], [{ state: { ...okState, state: 'closed' } }, /PR_NOT_OPEN/], [{ state: { ...okState, draft: true } }, /PR_IS_DRAFT/],
    [{ state: { ...okState, baseRef: 'release' } }, /WRONG_BASE_BRANCH/], [{ state: { ...okState, mergeable: null } }, /NOT_MERGEABLE/], [{ state: { ...okState, mergeable: false } }, /NOT_MERGEABLE/],
    [{ state: null }, /PR_STATE_UNAVAILABLE/], [{ prof: { ...prof, mergePolicy: { minApprovals: 1 } }, approvals: 0 }, /APPROVALS_MISSING/], [{ prof: { ...prof, mergePolicy: { minApprovals: 1 } }, approvals: null }, /APPROVALS_MISSING/],
    [{ prof: { ...prof, mergePolicy: { method: 'octopus' } } }, /BAD_MERGE_METHOD/],
  ];
  for (const [o, re] of cases) { const p = plan(o); assert.equal(p.allow, false, String(re)); assert.match(p.problems.join(' | '), re); }
  assert.equal(plan({ prof: { ...prof, mergePolicy: { minApprovals: 1 } }, approvals: 1 }).allow, true);
});
test('merge execution: dry run by default; disabled by policy; never unattended; no credential is BLOCKED; confirmation required; the API call is pinned to the exact head', () => {
  const p = plan(); const calls = []; const run = (a, env) => { calls.push({ a, env }); return { status: 0, stdout: '' }; };
  assert.equal(executeMerge({ plan: p, prof, run }).mode, 'DRY_RUN'); assert.equal(calls.length, 0);
  assert.equal(executeMerge({ plan: plan({ state: null }), prof, execute: true, run }).mode, 'DENIED');
  assert.equal(executeMerge({ plan: p, prof, execute: true, isTTY: true, run }).mode, 'DISABLED', 'policy switch is off by default'); assert.equal(policyFor(prof).executeEnabled, false);
  const on = { ...prof, mergePolicy: { executeEnabled: true } };
  assert.match(executeMerge({ plan: p, prof: on, execute: true, isTTY: false, run }).problems[0], /NO_UNATTENDED_MERGE/);
  assert.equal(executeMerge({ plan: p, prof: on, execute: true, isTTY: true, run, secRun: () => ({ status: 44, stdout: '' }) }).mode, 'BLOCKED');
  const sec = () => ({ status: 0, stdout: 'MERGE-TOKEN\n' });
  assert.equal(executeMerge({ plan: p, prof: on, execute: true, isTTY: true, confirm: () => 'wrong', run, secRun: sec }).mode, 'DENIED'); assert.equal(calls.length, 0, 'nothing sent before confirmation');
  const done = executeMerge({ plan: p, prof: on, execute: true, isTTY: true, confirm: () => H.slice(0, 8), run, secRun: sec });
  assert.equal(done.mode, 'MERGED'); assert.equal(calls.length, 1); assert.ok(calls[0].a.includes(`sha=${H}`)); assert.ok(calls[0].a.includes('merge_method=squash')); assert.equal(calls[0].env.GH_TOKEN, 'MERGE-TOKEN'); assert.ok(!JSON.stringify(calls[0].a).includes('MERGE-TOKEN'));
  assert.equal(executeMerge({ plan: p, prof: on, execute: true, isTTY: true, confirm: () => H.slice(0, 8), run: () => ({ status: 1, stdout: '' }), secRun: sec }).mode, 'REJECTED');
});
