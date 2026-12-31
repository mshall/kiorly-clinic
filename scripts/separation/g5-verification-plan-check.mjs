#!/usr/bin/env node
/**
 * Read-only plan checker for the g5-verification stack (infra/tofu/live/staging/frankfurt/g5-verification), spec R1 to R9 of the
 * mailbox ANSWER `20261231T0620Z-...-ANSWER-s12-target-conflict-and-g5v-plan-checker-spec.md` section B.2. Pattern: agent-roles-plan-check.mjs.
 *
 * Offline and pure: no network, no child process, no write, no state or secret read. It reads the JSON of `tofu show -json <saved plan>`
 * plus the sha256 of the saved plan file and prints PASS or STOP. Output carries addresses, action names, codes and hashes only, never a value
 * (the account id is an argument, is used to build the expected policy documents and is never printed).
 *
 * Expected plan: exactly two creates, the verification role and its single inline policy, nothing else (the OIDC provider and managed
 * attachments are not created by this root). Policy documents are pinned by the same canonical sha256 as g5-option-q-authz-probe.mjs.
 *
 * Cannot verify (state this at the sitting): that the apply used this plan (G-6 procedure), that agents cannot assume the role (needs the
 * live negative checks after apply), what SCPs or the founder profile permit, the live state, and that the JSON belongs to the plan file
 * (the founder produces both from the same saved file in the same shell; the reviewer gets the file sha256 before the JSON).
 *
 * Usage: node scripts/separation/g5-verification-plan-check.mjs --plan-json plan.json (--plan-file plan.tfplan | --plan-sha256 <64-hex>)
 *          --account-id <12 digits> [--json]
 * Exit: 0 PASS (clean), 1 STOP (findings), 2 could not check (usage, unreadable or malformed input).
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROLE_NAME, MAX_SESSION_DURATION, buildPermissionPolicy, buildTrustPolicy, policySha256 } from './g5-option-q-authz-probe.mjs';

const MODULE = 'module.g5_option_q_verification_principal';
export const ROLE_ADDRESS = `${MODULE}.aws_iam_role.this["${ROLE_NAME}"]`;
export const POLICY_ADDRESS = `${MODULE}.aws_iam_role_policy.inline["${ROLE_NAME}"]`;
export const EXPECTED_ADDRESSES = Object.freeze([ROLE_ADDRESS, POLICY_ADDRESS]);
const ALLOWED_DATA = Object.freeze(['data.aws_caller_identity.current', `${MODULE}.data.aws_iam_policy_document.trust["${ROLE_NAME}"]`]);
const ALLOWED_TYPES = new Set(['aws_iam_role', 'aws_iam_role_policy']);
const ACCESS_TYPE = /^aws_(iam_|kms_|s3_bucket|sns_topic_policy|sqs_queue_policy|secretsmanager_|ssm_parameter|organizations_|ram_|lambda_permission|lambda_function_url|sso)/;
export const PASS_PREFIX = 'PASS g5-verification plan: 2 add, 0 change, 0 destroy, only aws_iam_role and aws_iam_role_policy;';

const HEX64 = /^[0-9a-f]{64}$/i;
const ACCOUNT = /^[0-9]{12}$/;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// R5: accepts the for_each key (quote, brackets, hyphen); rejects control characters, whitespace, other punctuation and over 300 chars.
export const isAddr = (a) => typeof a === 'string' && a.length > 0 && a.length <= 300 && /^[A-Za-z0-9_.\[\]"-]+$/.test(a);
const show = (a) => (isAddr(a) ? a : '(unprintable address)');

function stop(planSha256, code, note) {
  return { verdict: 'STOP', planSha256, counts: { add: 0, change: 0, destroy: 0, noop: 0, other: 0 }, found: [], violations: [{ code, address: null, note }] };
}
const norm = (t) => { try { return policySha256(JSON.parse(t)); } catch { return null; } };

/** Pure check of one `tofu show -json` string. Throws on unusable input (exit 2); returns a verdict otherwise. */
export function checkG5VerificationPlan(text, opts) {
  if (typeof text !== 'string') throw new Error('plan JSON is required as a string');
  if (!opts || typeof opts.planSha256 !== 'string' || !HEX64.test(opts.planSha256)) throw new Error('planSha256 must be 64 hex characters (sha256 of the saved plan file)');
  if (typeof opts.accountId !== 'string' || !ACCOUNT.test(opts.accountId)) throw new Error('accountId must be 12 digits');
  const planSha256 = opts.planSha256.toLowerCase();
  let plan;
  try { plan = JSON.parse(text); } catch { throw new Error('plan JSON is not readable: expected the output of tofu show -json <saved plan>'); }
  if (!isObj(plan) || !Array.isArray(plan.resource_changes)) return { verdict: 'INVALID', reason: 'no resource_changes array', planSha256, violations: [] };
  if (typeof plan.format_version !== 'string' || plan.format_version.length === 0) return { verdict: 'INVALID', reason: 'no format_version (not tofu show -json output)', planSha256, violations: [] };
  if (plan.errored === true) return stop(planSha256, 'PLAN_ERRORED', 'plan is errored');
  if (plan.complete === false) return stop(planSha256, 'PLAN_INCOMPLETE', 'plan is incomplete');
  if (plan.deferred_changes !== undefined && plan.deferred_changes !== null && (!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)) return stop(planSha256, 'DEFERRED_CHANGES', 'plan has deferred changes');

  const want = { trust: policySha256(buildTrustPolicy(opts.accountId)), perm: policySha256(buildPermissionPolicy(opts.accountId)) };
  const counts = { add: 0, change: 0, destroy: 0, noop: 0, other: 0 };
  const violations = []; const seen = new Set(); const found = [];
  const v = (code, address, note) => violations.push({ code, address: address === null ? null : show(address), ...(note ? { note } : {}) });

  for (const rc of plan.resource_changes) {
    if (!isObj(rc) || !isAddr(rc.address) || !isObj(rc.change) || !Array.isArray(rc.change.actions) || rc.change.actions.length === 0 || !rc.change.actions.every((a) => typeof a === 'string')) {
      counts.other++; v('MALFORMED_ENTRY', isObj(rc) ? rc.address : null); continue;
    }
    const address = rc.address; const ch = rc.change; const key = ch.actions.map((a) => a.toLowerCase()).join('+');
    const type = typeof rc.type === 'string' ? rc.type : address.split('.').find((s) => s.startsWith('aws_')) ?? '';
    if ((ch.importing ?? null) !== null || (rc.previous_address ?? null) !== null || (ch.previous_address ?? null) !== null) { counts.other++; v('STATE_CHANGE', address); continue; }
    if (key === 'no-op' || key === 'read') {
      // R4: never ignored. Only the two named data sources may appear; any no-op resource in a fresh state means the state is not new.
      counts.noop++;
      if (!(rc.mode === 'data' && ALLOWED_DATA.includes(address))) v(ACCESS_TYPE.test(type) ? 'NOOP_ACCESS_RESOURCE' : 'NOOP_OUTSIDE_SET', address, key);
      continue;
    }
    if (key === 'delete' || key === 'delete+create' || key === 'create+delete') { counts.destroy++; v(key === 'delete' ? 'DESTROY' : 'REPLACE', address); continue; }
    if (key === 'forget') { counts.other++; v('FORGET', address); continue; }
    if (key === 'update') { counts.change++; v('UPDATE', address); continue; }
    if (key !== 'create') { counts.other++; v('OTHER_ACTION', address, key); continue; }
    counts.add++;
    if (!ALLOWED_TYPES.has(type)) { v(ACCESS_TYPE.test(type) ? 'POLICY_CHANGE' : 'OUTSIDE_SET', address); continue; }
    if (!EXPECTED_ADDRESSES.includes(address)) { v('OUTSIDE_SET', address); continue; }
    if (seen.has(address)) { v('DUPLICATE', address); continue; }
    seen.add(address); found.push(address);
    const after = isObj(ch.after) ? ch.after : null; const unk = isObj(ch.after_unknown) ? ch.after_unknown : {}; const sens = isObj(ch.after_sensitive) ? ch.after_sensitive : {};
    if (!after) { v('POLICY_UNREADABLE', address, 'no after object'); continue; }
    // R6: policy documents pinned by canonical sha256 (printed only as codes, never as a value or hash of a value).
    const pin = (attr, expected) => {
      if (unk[attr] === true) return v('POLICY_UNKNOWN', address, attr);
      if (sens[attr] === true) return v('POLICY_SENSITIVE', address, attr);
      if (typeof after[attr] !== 'string') return v('POLICY_UNREADABLE', address, attr);
      const h = norm(after[attr]);
      if (h === null) return v('POLICY_UNREADABLE', address, attr);
      if (h !== expected) v('POLICY_MISMATCH', address, attr);
    };
    if (address === ROLE_ADDRESS) {
      pin('assume_role_policy', want.trust);
      if (after.name !== ROLE_NAME) v('ROLE_NAME_MISMATCH', address);
      // R7: values compared, never printed. managed_policy_arns is Optional+Computed in the provider, so unknown/absent is tolerated, a non-empty list is not.
      if (after.max_session_duration !== MAX_SESSION_DURATION) v('SESSION_DURATION', address);
      if (Array.isArray(after.managed_policy_arns) && after.managed_policy_arns.length > 0) v('MANAGED_POLICY', address);
      if (after.managed_policy_arns !== undefined && after.managed_policy_arns !== null && !Array.isArray(after.managed_policy_arns)) v('MANAGED_POLICY', address);
      if (after.permissions_boundary !== undefined && after.permissions_boundary !== null && after.permissions_boundary !== '') v('PERMISSIONS_BOUNDARY', address);
      if (unk.permissions_boundary !== undefined && unk.permissions_boundary !== false) v('PERMISSIONS_BOUNDARY', address);
      if (after.inline_policy !== undefined && after.inline_policy !== null && (!Array.isArray(after.inline_policy) || after.inline_policy.length > 0)) v('INLINE_POLICY_ON_ROLE', address);
    } else pin('policy', want.perm);
  }
  const missing = EXPECTED_ADDRESSES.filter((a) => !seen.has(a));
  if (missing.length > 0) violations.push({ code: 'MISSING_EXPECTED', address: null, note: `${missing.length} expected address(es) absent` });
  if (counts.add !== 2) violations.push({ code: 'COUNT_MISMATCH', address: null, note: `expected add 2 change 0 destroy 0; got add ${counts.add} change ${counts.change} destroy ${counts.destroy}` });
  return { verdict: violations.length > 0 ? 'STOP' : 'PASS', planSha256, counts, found: found.sort(), violations };
}

export function formatReport(r) {
  if (r.verdict === 'INVALID') return `INVALID g5-verification plan: ${r.reason}; plan-sha256=${r.planSha256}\n`;
  if (r.verdict === 'PASS') return `${PASS_PREFIX} plan-sha256=${r.planSha256}\nno-op entries: ${r.counts.noop}\n`;
  const c = r.counts;
  const lines = [`STOP g5-verification plan: ${c.add} add, ${c.change} change, ${c.destroy} destroy, ${c.other} other; plan-sha256=${r.planSha256}`];
  for (const x of r.violations) lines.push(`- ${x.code.toLowerCase()} ${x.address ?? '(plan)'}${x.note ? ' ' + x.note : ''}`);
  lines.push('This plan is refused. Do not apply it.', '');
  return lines.join('\n');
}

export function main(argv) {
  const a = { planJson: null, planFile: null, sha: null, account: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--json') a.json = true;
    else if (t === '--plan-json') a.planJson = argv[++i] ?? null; else if (t === '--plan-file') a.planFile = argv[++i] ?? null;
    else if (t === '--plan-sha256') a.sha = argv[++i] ?? null; else if (t === '--account-id') a.account = argv[++i] ?? null;
    else { process.stderr.write(`unknown argument: ${t}\n`); return 2; }
  }
  if (!a.planJson || !a.account || !!a.planFile === !!a.sha) { process.stderr.write('usage: g5-verification-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <hex>) --account-id <12 digits> [--json]\n'); return 2; }
  let sha; let text;
  try {
    if (a.planFile) { const b = readFileSync(a.planFile); if (!b.length) throw new Error('plan file is empty'); sha = createHash('sha256').update(b).digest('hex'); } else sha = a.sha;
    text = readFileSync(a.planJson, 'utf8');
  } catch (e) { process.stdout.write(`INVALID g5-verification plan: input invalid: ${e.message}\n`); return 2; }
  let r;
  try { r = checkG5VerificationPlan(text, { planSha256: sha, accountId: a.account }); } catch (e) { process.stdout.write(`INVALID g5-verification plan: ${e.message}\n`); return 2; }
  process.stdout.write(a.json ? JSON.stringify(r, null, 2) + '\n' : formatReport(r));
  return r.verdict === 'PASS' ? 0 : r.verdict === 'STOP' ? 1 : 2;
}

const isMain = (() => { try { return !!process.argv[1] && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) process.exitCode = main(process.argv.slice(2));
