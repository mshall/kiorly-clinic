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
 * managed_policy_arns / inline_policy on the role are provider-computed (unknown at create): tolerated only when the plan's own `configuration` section shows the role
 * resource does not set them; every other case stops (*_UNVERIFIABLE). Shape checked against genuine tofu output: fixtures/g5-verification-plan/.
 *
 * RESIDUAL (stated, pinned by a test): a wholly unknown dynamic list (`after_unknown.inline_policy === true`, no `after` value, nothing in configuration) is
 * indistinguishable from the genuine provider-computed case. Therefore the module source review is the real control for dynamic blocks (the ci-oidc module sets no
 * inline_policy or managed_policy_arns on the role); any other unknown-marker shape (array or object, also beside a known empty list or null) is refused here.
 *
 * Dynamic `inline_policy` blocks are NOT listed in the plan's configuration expressions (genuine tofu output); they appear as a known non-empty `after.inline_policy`
 * with an array-shaped after_unknown marker, so the known-list rule and the strict `after_unknown === true` rule are what stop them.
 * Also pinned: the policy's `role` (unknown, or the pinned role name), role path and force_detach_policies, policy name, address/type/mode/provider of the two
 * creates, strict boolean errored/complete, no resource_drift, no managed resource in prior_state. Deliberately NOT pinned: tags, tags_all, description (they carry
 * the sitting's review date and grant nothing), module_address, index, action_reason, deposed and the top-level applyable (none can move a create off the two pinned
 * addresses, types, provider and documents). Policy documents are parsed strictly (duplicate keys refused: POLICY_DUPLICATE_KEY). Any uncaught failure exits 2 (could not check), never node's default 1.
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
import { strictParse } from './g2-policy-build.mjs';

const MODULE_NAME = 'g5_option_q_verification_principal';
const MODULE = `module.${MODULE_NAME}`;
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


/**
 * What the plan's `configuration` section says about one attribute of a resource inside the named module call:
 * 'absent' (attribute not in the resource's expressions), 'empty' (constant empty list or nothing), 'configured' (anything else), 'unreadable' (module or resource not found).
 */
export function configState(plan, moduleName, type, name, attr) {
  const mod = plan?.configuration?.root_module?.module_calls?.[moduleName]?.module;
  if (!isObj(mod) || !Array.isArray(mod.resources)) return 'unreadable';
  const res = mod.resources.filter((r) => isObj(r) && r.mode === 'managed' && r.type === type && r.name === name);
  if (res.length !== 1 || !isObj(res[0].expressions)) return 'unreadable';
  const ex = res[0].expressions;
  if (!Object.prototype.hasOwnProperty.call(ex, attr)) return 'absent';
  const e = ex[attr];
  if (isObj(e) && Array.isArray(e.constant_value) && e.constant_value.length === 0) return 'empty';
  if (Array.isArray(e) && e.length === 0) return 'empty';
  return 'configured';
}

/** True when a state values module (or any child module) holds a managed resource; data sources are tolerated. Unreadable shapes count as holding one (fail closed). */
function hasManagedResource(mod, depth = 0) {
  if (mod === undefined || mod === null) return false;
  if (!isObj(mod) || depth > 20) return true;
  const res = mod.resources ?? []; const kids = mod.child_modules ?? [];
  if (!Array.isArray(res) || !Array.isArray(kids)) return true;
  return res.some((r) => !isObj(r) || r.mode !== 'data') || kids.some((k) => hasManagedResource(k, depth + 1));
}
/** The resource type encoded in a plan address (last aws_* segment before the name and optional index), or null. */
export const addressType = (a) => { const m = /(?:^|\.)(aws_[a-z0-9_]+)\.[A-Za-z0-9_-]+(?:\[[^\]]*\])?$/.exec(a); return m ? m[1] : null; };

function stop(planSha256, code, note) {
  return { verdict: 'STOP', planSha256, counts: { add: 0, change: 0, destroy: 0, noop: 0, other: 0 }, found: [], violations: [{ code, address: null, note }] };
}
// Policy documents are parsed STRICTLY (duplicate keys at any depth, __proto__, control characters and trailing content are refused), so a document whose
// first duplicate key is the bad one cannot hide behind a last-wins JSON.parse. Returns { h } or { code } (the error text is never printed: it may name a key).
const norm = (t) => { try { return { h: policySha256(strictParse(t)) }; } catch (e) { return { code: /^duplicate key/.test(String(e && e.message)) ? 'POLICY_DUPLICATE_KEY' : 'POLICY_UNREADABLE' }; } };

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
  for (const flag of ['errored', 'complete']) if (plan[flag] !== undefined && typeof plan[flag] !== 'boolean') return stop(planSha256, 'PLAN_FLAG_INVALID', `${flag} is not a boolean`);
  if (plan.errored === true) return stop(planSha256, 'PLAN_ERRORED', 'plan is errored');
  if (plan.complete === false) return stop(planSha256, 'PLAN_INCOMPLETE', 'plan is incomplete');
  if (plan.deferred_changes !== undefined && plan.deferred_changes !== null && (!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)) return stop(planSha256, 'DEFERRED_CHANGES', 'plan has deferred changes');
  if (plan.resource_drift !== undefined && plan.resource_drift !== null && (!Array.isArray(plan.resource_drift) || plan.resource_drift.length > 0)) return stop(planSha256, 'RESOURCE_DRIFT', 'plan reports resource drift');
  if (plan.prior_state !== undefined && plan.prior_state !== null && hasManagedResource(plan.prior_state?.values?.root_module)) return stop(planSha256, 'PRIOR_STATE_RESOURCE', 'prior state holds a managed resource: the state is not new');

  const want = { trust: policySha256(buildTrustPolicy(opts.accountId)), perm: policySha256(buildPermissionPolicy(opts.accountId)) };
  const counts = { add: 0, change: 0, destroy: 0, noop: 0, other: 0 };
  const violations = []; const seen = new Set(); const found = [];
  const v = (code, address, note) => violations.push({ code, address: address === null ? null : show(address), ...(note ? { note } : {}) });

  for (const rc of plan.resource_changes) {
    if (!isObj(rc) || !isAddr(rc.address) || !isObj(rc.change) || !Array.isArray(rc.change.actions) || rc.change.actions.length === 0 || !rc.change.actions.every((a) => typeof a === 'string' && a === a.toLowerCase())) {
      counts.other++; v('MALFORMED_ENTRY', isObj(rc) ? rc.address : null); continue;
    }
    const address = rc.address; const ch = rc.change; const key = ch.actions.join('+');
    const type = typeof rc.type === 'string' ? rc.type : address.split('.').find((s) => s.startsWith('aws_')) ?? '';
    if (typeof rc.type === 'string' && addressType(address) !== null && addressType(address) !== rc.type) { counts.other++; v('TYPE_ADDRESS_MISMATCH', address); continue; }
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
    // The two creates must be what their address says: managed mode, the type encoded in the address, the hashicorp aws provider.
    if (rc.mode !== 'managed' || rc.type !== addressType(address) || typeof rc.provider_name !== 'string' || !/\/hashicorp\/aws$/.test(rc.provider_name)) { v('RESOURCE_IDENTITY_MISMATCH', address); continue; }
    const after = isObj(ch.after) ? ch.after : null; const unk = isObj(ch.after_unknown) ? ch.after_unknown : {}; const sens = isObj(ch.after_sensitive) ? ch.after_sensitive : {};
    if (!after) { v('POLICY_UNREADABLE', address, 'no after object'); continue; }
    // R6: policy documents pinned by canonical sha256 (printed only as codes, never as a value or hash of a value).
    const pin = (attr, expected) => {
      if (unk[attr] === true) return v('POLICY_UNKNOWN', address, attr);
      if (sens[attr] === true) return v('POLICY_SENSITIVE', address, attr);
      if (typeof after[attr] !== 'string') return v('POLICY_UNREADABLE', address, attr);
      const n = norm(after[attr]);
      if (n.code) return v(n.code, address, attr);
      if (n.h !== expected) v('POLICY_MISMATCH', address, attr);
    };
    if (address === ROLE_ADDRESS) {
      pin('assume_role_policy', want.trust);
      if (after.name !== ROLE_NAME) v('ROLE_NAME_MISMATCH', address);
      // Fixed module defaults, allowlisted so a hand-edited plan cannot move the role to another path or change detach behaviour.
      // NOT pinned (tags, tags_all, description): they carry the sitting's review date and free text and grant nothing.
      if (after.path !== '/') v('ROLE_PATH_MISMATCH', address);
      if (after.force_detach_policies !== false) v('ROLE_DETACH_MISMATCH', address);
      // R7: values compared, never printed. managed_policy_arns and inline_policy are Optional+Computed on aws_iam_role: a fresh create plans them as
      // unknown (absent from `after`, after_unknown true). That is tolerated ONLY when the plan's own configuration section proves the role resource does
      // not set the attribute (or sets a constant empty value); any other case (list present, configured to a non-constant value, configuration
      // unreadable, attribute absent without an unknown marker) stops. Same rule for both attributes.
      if (after.max_session_duration !== MAX_SESSION_DURATION) v('SESSION_DURATION', address);
      const computedAttr = (attr, code, emptyOk) => {
        const val = after[attr];
        if (Array.isArray(val) && val.length > 0) { v(code, address); return; }
        if (val !== undefined && val !== null && !Array.isArray(val)) { v(code, address); return; }
        // Any unknown marker that is not strictly true (an array or object shape, as a dynamic block produces) is refused even beside a known empty list or null.
        if (unk[attr] !== undefined && unk[attr] !== false && unk[attr] !== true) { v(`${code}_UNVERIFIABLE`, address, 'unknown marker is not strictly true'); return; }
        if (Array.isArray(val) || val === null) return; // known empty list or null: nothing configured
        if (unk[attr] !== true) { v(`${code}_UNVERIFIABLE`, address, 'absent without unknown marker'); return; }
        const st = configState(plan, MODULE_NAME, 'aws_iam_role', 'this', attr);
        if (st === 'absent' || (st === 'empty' && emptyOk)) return;
        v(`${code}_UNVERIFIABLE`, address, `unknown in plan, configuration ${st}`);
      };
      computedAttr('managed_policy_arns', 'MANAGED_POLICY', true);
      computedAttr('inline_policy', 'INLINE_POLICY_ON_ROLE', true);
      if (after.permissions_boundary !== undefined && after.permissions_boundary !== null && after.permissions_boundary !== '') v('PERMISSIONS_BOUNDARY', address);
      if (unk.permissions_boundary !== undefined && unk.permissions_boundary !== false) v('PERMISSIONS_BOUNDARY', address);
    } else {
      pin('policy', want.perm);
      // The policy must attach to the pinned role: `role` is unknown at plan (the role id is computed) or equal to the pinned role name.
      if (unk.role === true ? after.role !== undefined : after.role !== ROLE_NAME) v('POLICY_ROLE_MISMATCH', address); // unknown role must be absent from `after` (tofu never emits both)
      if (after.name !== 'inline') v('POLICY_NAME_MISMATCH', address);
    }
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
  const seenFlags = new Set();
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (seenFlags.has(t)) { process.stderr.write(`duplicate argument: ${t}\n`); return 2; }
    seenFlags.add(t);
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
/** Top level: any uncaught failure is exit 2 ("could not check"), never node's default 1, which is the STOP code. Same contract, no conflict. */
export function runCli(argv) {
  try { return main(argv); } catch (e) { try { process.stdout.write(`INVALID g5-verification plan: unexpected failure: ${e && e.name ? e.name : 'error'}\n`); } catch { /* stdout gone */ } return 2; }
}
if (isMain) { process.stdout.on('error', () => { process.exitCode = 2; }); process.exitCode = runCli(process.argv.slice(2)); }
