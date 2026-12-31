#!/usr/bin/env node
/**
 * CP-23 step 3 read-only plan checker for the agent-roles stack
 * (infra/tofu/live/staging/frankfurt/agent-roles). Pattern: provider-edge-plan-check.mjs (Q-736).
 *
 * NEVER applies, never calls a cloud API, never reads state or a secret. It reads the JSON of `tofu show -json <saved plan>` plus the
 * sha256 of the saved plan file and prints PASS or STOP. Output carries addresses, action names and top-level key NAMES only, never values.
 *
 * STOP on: any delete or replace; any create/update outside the allowed aws_ssm_document set; any IAM, KMS, S3 bucket policy, SNS or other
 * non-document change (IAM/KMS/bucket-policy ones are labelled POLICY_CHANGE); import or moved state; an errored, incomplete or deferred plan;
 * and (unless --loose-counts) a count that differs from the code-derived expectation (ADD 19, CHANGE 17, DESTROY 0, 36 documents; see
 * _docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md section 1). Q-835 (PR 1056, merged 30 Dec 13:03Z) added
 * `marketplace_split_b4_verify` in `marketplacesplit-b4-verify.tf`, so the expected add set was 15 documents / 29 targets
 * (the pre-1056 derivation was 14 add / 28 documents). Clinic PR 1096 added `platform_split_rolecheck` (kiorly-test-platform-split-rolecheck), so the expected add set was 16 documents / 30 targets;
 * A5 (PR 1115) then added 3 platform switch documents (19 add / 14 change / 33 targets), and A7 round 1 found 3 more in-place changes (provider_split_run, _delta, _replay: A4) giving 19 add / 17 change / 36 targets. A6 (PR 1116) added 2 N7 documents that are
 * deliberately outside the sitting set (see DEFERRED_N7). The 19 / 17 / 36 figures are STATICALLY DERIVED from the .tf sources, not from a plan;
 * a stale count is a STOP to re-derive, never silently accepted. The expectation is derived from code, not from state: a different
 * count is a STOP to re-derive, not a licence to apply.
 *
 * Usage:
 *   node scripts/separation/agent-roles-plan-check.mjs --plan-json plan.json (--plan-file plan.tfplan | --plan-sha256 <64-hex>) [--json] [--loose-counts]
 *   node scripts/separation/agent-roles-plan-check.mjs --print-targets      (the 36 -target flags for the saved plan)
 * Exit: 0 PASS, 1 STOP, 2 INVALID/USAGE.
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Documents expected to be created (files added after the last recorded state write, 26 Dec 2026 10:16Z). */
export const EXPECTED_ADD = Object.freeze([
  'marketplace_split_b1_rollback', 'marketplace_split_rolesplit', 'marketplace_split_rolecheck',
  'marketplace_split_b2_install', 'marketplace_split_b2_copy', 'marketplace_split_b2_verify',
  'marketplace_split_b4_verify',
  'marketplace_split_switch_snapshot', 'marketplace_split_switch_freeze', 'marketplace_split_switch_write_env',
  'marketplace_split_switch_remove_env', 'marketplace_split_switch_verify', 'marketplace_split_restore_drill',
  'platform_split_migrate', 'platform_split_rolesplit', 'platform_split_rolecheck',
  // A5 (Clinic PR 1115, merged 0dff6093a): platform switch documents in platformsplit-switch.tf.
  'platform_split_switch_write_env', 'platform_split_switch_remove_env', 'platform_split_switch_verify',
]);
/**
 * N7 legacy-login documents (A6, Clinic PR 1116, merged 0015370b2, n7-legacy-login.tf). They are DELIBERATELY NOT in the sitting set:
 * N7 apply is a C15 prerequisite run only by the founder after H0, never part of the H0 sitting, and `--print-targets` never emits them.
 * A saved plan that creates or changes either one is STOP (OUTSIDE_SET). Listed here once so a test can prove every stack document is classified.
 */
export const DEFERRED_N7 = Object.freeze(['n7_legacy_login_retire', 'n7_legacy_login_restore']);
/** Exact expected counts, written as literals on purpose: changing a list without changing these (or the reverse) fails the unit tests. */
export const EXPECTED_COUNTS = Object.freeze({ add: 19, change: 17, destroy: 0, documents: 36 });
/** Documents expected to change in place (embedded script, SQL or pinned library changed after that state write). */
export const EXPECTED_CHANGE = Object.freeze([
  'db_split_read', 'provider_split_rolesplit', 'provider_split_rolecheck',
  'provider_split_parity', 'provider_split_restart', 'provider_split_logs_outbox',
  'provider_split_p5', 'provider_split_mpenv', 'provider_split_p5a',
  'provider_split_switch_preflight', 'provider_split_switch_freeze', 'provider_split_switch_write_env',
  'provider_split_switch_remove_env', 'provider_split_switch_verify',
  // A4 (5fdaa3e25, 31 Dec): independent logins changed the rendered content of these three after the 26 Dec state write (A7 round 1, reviewer 304).
  'provider_split_run', 'provider_split_delta', 'provider_split_replay',
]);
const TYPE = 'aws_ssm_document';
const ADDR = (n) => `${TYPE}.${n}`;
export const printTargets = () => [...EXPECTED_ADD, ...EXPECTED_CHANGE].map((n) => `-target=${ADDR(n)}`);

const HEX64 = /^[0-9a-f]{64}$/i;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isAddr = (a) => typeof a === 'string' && a.length > 0 && a.length <= 300 && /^[A-Za-z0-9_.\[\]"'-]+$/.test(a);
const SAFE_KEY = /^[A-Za-z0-9_.:-]{1,80}$/;
const safeKey = (k) => (SAFE_KEY.test(k) ? k : '(unprintable key)');
const POLICY_TYPE = /^aws_(iam_|kms_|s3_bucket|sns_topic_policy|sqs_queue_policy|secretsmanager_|ssm_parameter)/;
const changedKeys = (b, a) => (isObj(b) && isObj(a)
  ? [...new Set([...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).map(safeKey))].sort() : []);

function stop(planSha256, code, note) {
  return { verdict: 'STOP', planSha256, counts: { add: 0, change: 0, destroy: 0, noop: 0, other: 0 }, adds: [], changes: [], violations: [{ code, address: null, note }] };
}

/** Pure check of one `tofu show -json` string. */
export function checkAgentRolesPlan(text, opts) {
  if (typeof text !== 'string') throw new Error('plan JSON is required as a string');
  if (!opts || typeof opts.planSha256 !== 'string' || !HEX64.test(opts.planSha256)) throw new Error('planSha256 must be 64 hex characters (sha256 of the saved plan file)');
  const planSha256 = opts.planSha256.toLowerCase();
  let plan;
  try { plan = JSON.parse(text); } catch { throw new Error('plan JSON is not readable: expected the output of tofu show -json <saved plan>'); }
  if (!isObj(plan) || !Array.isArray(plan.resource_changes)) return { verdict: 'INVALID', reason: 'no resource_changes array', planSha256, violations: [] };
  if (plan.errored === true) return stop(planSha256, 'PLAN_ERRORED', 'plan is errored');
  if (plan.complete === false) return stop(planSha256, 'PLAN_INCOMPLETE', 'plan is incomplete');
  if (plan.deferred_changes !== undefined && plan.deferred_changes !== null && (!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)) return stop(planSha256, 'DEFERRED_CHANGES', 'plan has deferred changes');

  const add = new Set(EXPECTED_ADD.map(ADDR)); const chg = new Set(EXPECTED_CHANGE.map(ADDR));
  const counts = { add: 0, change: 0, destroy: 0, noop: 0, other: 0 };
  const adds = []; const changes = []; const violations = []; const seen = new Set();
  const v = (code, address, extra = {}) => violations.push({ code, address, ...extra });

  for (const rc of plan.resource_changes) {
    if (!isObj(rc) || !isAddr(rc.address) || !isObj(rc.change) || !Array.isArray(rc.change.actions) || rc.change.actions.length === 0 || !rc.change.actions.every((a) => typeof a === 'string')) {
      counts.other++; v('MALFORMED_ENTRY', isObj(rc) && isAddr(rc.address) ? rc.address : null); continue;
    }
    const address = rc.address; const key = rc.change.actions.map((a) => a.toLowerCase()).join('+');
    const type = typeof rc.type === 'string' ? rc.type : address.split('.')[0];
    if ((rc.change.importing ?? null) !== null || (rc.previous_address ?? null) !== null || (rc.change.previous_address ?? null) !== null) { counts.other++; v('STATE_CHANGE', address); continue; }
    if (key === 'no-op' || key === 'read') { counts.noop++; continue; }
    if (key === 'delete' || key === 'delete+create' || key === 'create+delete') { counts.destroy++; v(key === 'delete' ? 'DESTROY' : 'REPLACE', address); continue; }
    if (type !== TYPE) { counts.other++; v(POLICY_TYPE.test(type) ? 'POLICY_CHANGE' : 'OUTSIDE_SET', address, { actions: [key] }); continue; }
    if (key === 'create') {
      counts.add++;
      if (!add.has(address)) v(chg.has(address) ? 'CREATE_EXPECTED_AS_CHANGE' : 'OUTSIDE_SET', address);
      else if (seen.has(address)) v('DUPLICATE', address); else { seen.add(address); adds.push(address); }
      continue;
    }
    if (key === 'update') {
      counts.change++;
      if (!chg.has(address)) v(add.has(address) ? 'CHANGE_EXPECTED_AS_CREATE' : 'OUTSIDE_SET', address, { changedKeys: changedKeys(rc.change.before, rc.change.after) });
      else if (seen.has(address)) v('DUPLICATE', address); else { seen.add(address); changes.push(address); }
      continue;
    }
    counts.other++; v('OTHER_ACTION', address, { actions: [key] });
  }
  const countMismatch = counts.add !== EXPECTED_COUNTS.add || counts.change !== EXPECTED_COUNTS.change || counts.destroy !== EXPECTED_COUNTS.destroy;
  const missing = [...add, ...chg].filter((a) => !seen.has(a));
  // An empty plan (nothing to add or change) is never a sitting plan, with or without --loose-counts (A7 round 1).
  if (counts.add + counts.change === 0) violations.push({ code: 'EMPTY_PLAN', address: null, note: 'plan has no add or change' });
  const hard = violations.length > 0 || counts.destroy > 0 || counts.other > 0;
  const soft = !opts.looseCounts && (countMismatch || missing.length > 0);
  if (soft) violations.push({ code: 'COUNT_MISMATCH', address: null, note: `expected add ${EXPECTED_COUNTS.add} change ${EXPECTED_COUNTS.change} destroy ${EXPECTED_COUNTS.destroy}; got add ${counts.add} change ${counts.change} destroy ${counts.destroy}; missing ${missing.length}` });
  return { verdict: hard || soft ? 'STOP' : 'PASS', planSha256, counts, adds: adds.sort(), changes: changes.sort(), missing: missing.sort(), violations };
}

export function formatReport(r) {
  if (r.verdict === 'INVALID') return `INVALID agent-roles plan: ${r.reason}; plan-sha256=${r.planSha256}\n`;
  const c = r.counts;
  if (r.verdict === 'PASS') return `PASS agent-roles plan: ${c.add} add, ${c.change} change (in place), 0 destroy, only aws_ssm_document; plan-sha256=${r.planSha256}\nno-op entries ignored: ${c.noop}\n`;
  const lines = [`STOP agent-roles plan: ${c.add} add, ${c.change} change, ${c.destroy} destroy, ${c.other} other; plan-sha256=${r.planSha256}`];
  for (const x of r.violations) lines.push(`- ${x.code.toLowerCase()} ${x.address ?? '(plan)'}${x.note ? ' ' + x.note : ''}${x.changedKeys && x.changedKeys.length ? ' changed keys: ' + x.changedKeys.join(', ') : ''}`);
  lines.push('This plan is refused. Do not apply it.', '');
  return lines.join('\n');
}

export function main(argv) {
  const a = { planJson: null, planFile: null, sha: null, json: false, loose: false };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--json') a.json = true; else if (t === '--loose-counts') a.loose = true;
    else if (t === '--plan-json') a.planJson = argv[++i] ?? null; else if (t === '--plan-file') a.planFile = argv[++i] ?? null; else if (t === '--plan-sha256') a.sha = argv[++i] ?? null;
    else if (t === '--print-targets') { process.stdout.write(printTargets().join('\n') + '\n'); return 0; }
    else { process.stderr.write(`unknown argument: ${t}\n`); return 2; }
  }
  if (!a.planJson || !!a.planFile === !!a.sha) { process.stderr.write('usage: agent-roles-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <hex>) [--json] [--loose-counts] | --print-targets\n'); return 2; }
  let sha; let text;
  try {
    if (a.planFile) { const b = readFileSync(a.planFile); if (!b.length) throw new Error('plan file is empty'); sha = createHash('sha256').update(b).digest('hex'); } else sha = a.sha;
    text = readFileSync(a.planJson, 'utf8');
  } catch (e) { process.stdout.write(`INVALID agent-roles plan: input invalid: ${e.message}\n`); return 2; }
  let r;
  try { r = checkAgentRolesPlan(text, { planSha256: sha, looseCounts: a.loose }); } catch (e) { process.stdout.write(`INVALID agent-roles plan: ${e.message}\n`); return 2; }
  process.stdout.write(a.json ? JSON.stringify(r, null, 2) + '\n' : formatReport(r));
  return r.verdict === 'PASS' ? 0 : r.verdict === 'STOP' ? 1 : 2;
}

const isMain = (() => { try { return !!process.argv[1] && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) process.exitCode = main(process.argv.slice(2));
