#!/usr/bin/env node
/**
 * Q-792 (S10) - offline saved-plan checker for the provider-sites / `kiorly.sites` stacks.
 *
 * Input: the output file of `tofu show -json <saved plan>`. Offline only: no network, no AWS, no child process, no write.
 * It never prints a value from the plan: only validated addresses, resource types, action names and counts.
 * Unknown (`after_unknown`) and sensitive (`after_sensitive`) after-values are counted, never read into the output.
 *
 * Rules (each reported PASS/FAIL):
 *   R1 no action `delete` and no replace (create+delete / delete+create)
 *   R2 every changed address AND resource type is in the allowlist file
 *   R3 any IAM / KMS / bucket-policy-class resource that changes must be in `iamKmsPolicyAllowedAddresses` (stricter than R2)
 *   R4 every action is in the allowlist `allowedActions` (default create, no-op, read; an update is refused unless listed)
 *   R5 the plan is not errored, incomplete or deferred
 * Prints add/change/destroy counts and the sha256 of the input file. The allowlist is a PLACEHOLDER until Q-791 reconcile (see its TODO).
 *
 * Usage: node scripts/separation/s10-plan-check.mjs --plan-json plan.json [--allowlist file] [--json] [--allow-placeholder]
 * Only the reviewed repo allowlist is authoritative: a custom --allowlist needs its own independent review and status REVIEWED.
 * `allowedActions` in a reviewed S10 allowlist must never include `update`. Empty allowed sets are fail-closed (any change fails).
 * A PASS with an allowlist whose status is not REVIEWED exits 2 unless --allow-placeholder is given.
 * Exit: 0 all rules pass, 1 at least one rule fails, 2 invalid input or usage, or PASS on a non-REVIEWED allowlist without --allow-placeholder.
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ALLOWLIST = path.join(HERE, 's10-plan-check.allowlist.json');
const HEX64 = /^[0-9a-f]{64}$/i;
const SAFE_ADDR = /^[A-Za-z0-9_.\[\]-]{1,300}$/;
const SAFE_TYPE = /^[a-z][a-z0-9_]{0,100}$/;
const SAFE_ACTION = /^[a-z][a-z0-9_-]{0,31}$/;
/** Resource types whose change is access-control relevant. Matched by type name only. */
const IAM_KMS_POLICY = /^(aws_iam_|aws_kms_|aws_s3_bucket_policy$|aws_s3_bucket_public_access_block$|aws_s3_bucket_acl$|aws_s3_bucket_ownership_controls$|aws_ecr_repository_policy$|aws_ecr_registry_policy$|aws_s3_access_point_policy$|aws_s3control_.*policy$|aws_lambda_permission$|aws_cloudfront_origin_access_|aws_sns_topic_policy$|aws_sqs_queue_policy$|aws_secretsmanager_secret_policy$|.*_resource_policy$|.*_bucket_policy$|.*_key_policy$)/;
/** Fail-closed catch-all: any type naming a policy / permission / role / grant / ACL / access point is access-control class... */
const ACCESS_GENERIC = /(_policy|_permission|_permissions|_permission_set|_role|_grant|_acl|_access_point|_access_points|_trust|_principal)(_|$)/;
/** ...except these reviewed non-access CloudFront policies (caching, origin request, response headers). */
const NON_ACCESS = /^aws_cloudfront_(cache|origin_request|response_headers|continuous_deployment)_policy$/;
const isAccessClass = (t) => IAM_KMS_POLICY.test(t) || (ACCESS_GENERIC.test(t) && !NON_ACCESS.test(t));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const strList = (v, name) => {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new Error(`allowlist.${name} must be an array of strings`);
  return v;
};

export function loadAllowlist(file) {
  let a;
  try { a = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error('allowlist file is missing or not readable JSON'); }
  return validateAllowlist(a);
}
function validateAllowlist(a) {
  if (!isObj(a)) throw new Error('allowlist must be a JSON object');
  strList(a.allowedActions, 'allowedActions');
  if (a.allowedActions.some((x) => ['delete', 'forget'].includes(x.toLowerCase()))) throw new Error('allowlist.allowedActions must not contain delete or forget');
  strList(a.allowedAddresses, 'allowedAddresses');
  strList(a.allowedTypes, 'allowedTypes'); strList(a.iamKmsPolicyAllowedAddresses ?? [], 'iamKmsPolicyAllowedAddresses');
  return a;
}

/**
 * Pure check. Throws on unreadable input (exit 2); returns { verdict: PASS|FAIL, ... } otherwise.
 * @param {string} planJsonText
 * @param {{ planSha256: string, allowlist: object }} opts
 */
export function checkS10Plan(planJsonText, opts) {
  if (typeof planJsonText !== 'string') throw new Error('plan JSON is required as a string');
  if (!opts || typeof opts.planSha256 !== 'string' || !HEX64.test(opts.planSha256)) throw new Error('planSha256 must be 64 hex characters');
  const allow = validateAllowlist(opts.allowlist);
  let plan;
  try { plan = JSON.parse(planJsonText); } catch { throw new Error('plan JSON is not readable: expected the output of tofu show -json <saved plan>'); }
  if (!isObj(plan) || !Array.isArray(plan.resource_changes)) throw new Error('plan JSON has no resource_changes array');

  const addrOk = new Set(allow.allowedAddresses);
  const typeOk = new Set(allow.allowedTypes);
  const iamOk = new Set(allow.iamKmsPolicyAllowedAddresses ?? []);
  const actOk = new Set(allow.allowedActions);
  const counts = { add: 0, change: 0, destroy: 0, replace: 0, noop: 0, total: 0 };
  const f = { R1: [], R2: [], R3: [], R4: [], R5: [] };
  let sensitiveOrUnknownEntries = 0;
  const shown = (a) => (typeof a === 'string' && SAFE_ADDR.test(a) ? a : '(unprintable address)');

  if (plan.errored === true) f.R5.push('plan is marked errored');
  if (plan.complete === false) f.R5.push('plan is marked incomplete');
  if (Array.isArray(plan.deferred_changes) ? plan.deferred_changes.length > 0 : (plan.deferred_changes != null)) f.R5.push('plan has deferred changes');

  plan.resource_changes.forEach((e, i) => {
    counts.total++;
    const ch = isObj(e) ? e.change : null;
    if (!isObj(ch) || !Array.isArray(ch.actions) || ch.actions.length === 0 || !ch.actions.every((a) => typeof a === 'string' && SAFE_ACTION.test(a.toLowerCase())) || typeof e.address !== 'string') {
      f.R4.push(`entry ${i}: malformed (address or actions unreadable)`);
      return;
    }
    const address = e.address; const a = shown(address);
    const type = typeof e.type === 'string' && SAFE_TYPE.test(e.type) ? e.type : null;
    const actions = ch.actions.map((x) => x.toLowerCase());
    const key = actions.join('+');
    for (const o of [ch.after_unknown, ch.after_sensitive]) {
      if (isObj(o) && Object.keys(o).length > 0) { sensitiveOrUnknownEntries++; break; }
    }
    if (key === 'no-op' || key === 'read') { counts.noop++; if (!actOk.has(key)) f.R4.push(`${a}: action ${key} not allowed`); return; }
    const isReplace = actions.includes('delete') && actions.includes('create');
    if (isReplace) { counts.replace++; counts.destroy++; f.R1.push(`${a}: replace [${key}]`); }
    else if (actions.includes('delete')) { counts.destroy++; f.R1.push(`${a}: delete [${key}]`); }
    else if (key === 'create') counts.add++;
    else if (key === 'update') counts.change++;
    if (!isReplace && !actions.includes('delete')) {
      if (!actions.every((x) => actOk.has(x))) f.R4.push(`${a}: action ${key} not in allowedActions`);
    }
    if (!SAFE_ADDR.test(address) || !addrOk.has(address)) f.R2.push(`${a}: address not in allowlist`);
    if (type === null || !typeOk.has(type)) f.R2.push(`${a}: resource type ${type ?? '(unprintable)'} not in allowlist`);
    if (type !== null && isAccessClass(type) && !iamOk.has(address)) f.R3.push(`${a}: IAM/KMS/policy-class change (${type}) not in iamKmsPolicyAllowedAddresses`);
    if (type === null && !iamOk.has(address) && /(^|\.)aws_(iam|kms)_|policy/.test(address)) f.R3.push(`${a}: IAM/KMS/policy-class change not in iamKmsPolicyAllowedAddresses`);
  });

  const mk = (id, title, arr) => ({ id, title, pass: arr.length === 0, findings: arr });
  const rules = [
    mk('R1-no-destroy-or-replace', 'no delete, no replace', f.R1),
    mk('R2-address-and-type-allowlist', 'addresses and types inside the allowlist', f.R2),
    mk('R3-iam-kms-policy-allowlist', 'IAM/KMS/bucket-policy changes inside their allowlist', f.R3),
    mk('R4-allowed-actions', 'only allowed actions, entries well-formed', f.R4),
    mk('R5-plan-complete', 'plan not errored, incomplete or deferred', f.R5),
  ];
  return {
    verdict: rules.every((r) => r.pass) ? 'PASS' : 'FAIL',
    planSha256: opts.planSha256.toLowerCase(),
    allowlistStatus: typeof allow.status === 'string' ? allow.status.slice(0, 40).replace(/[^A-Za-z0-9_-]/g, '?') : 'UNSET',
    counts,
    sensitiveOrUnknownEntries,
    rules,
  };
}

export function formatReport(r) {
  const c = r.counts;
  const lines = [
    `${r.verdict} s10-plan-check: add=${c.add} change=${c.change} destroy=${c.destroy} replace=${c.replace} no-op=${c.noop} total=${c.total}`,
    `plan-sha256=${r.planSha256}`,
    `entries with unknown/sensitive after-values (values not read): ${r.sensitiveOrUnknownEntries}`,
  ];
  for (const x of r.rules) {
    lines.push(`${x.pass ? 'PASS' : 'FAIL'} ${x.id}: ${x.title}`);
    for (const m of x.findings) lines.push(`  - ${m}`);
  }
  if (r.allowlistStatus !== 'REVIEWED') lines.push(`WARNING: allowlist status is ${r.allowlistStatus}: addresses are UNVERIFIED until Q-791 reconcile and an independent review.`);
  if (r.verdict === 'FAIL') lines.push('Do not apply this plan.');
  return lines.join('\n') + '\n';
}

const USAGE = 'usage: s10-plan-check.mjs --plan-json <tofu-show-json-file> [--allowlist <file>] [--json] [--allow-placeholder]\n';

export function main(argv) {
  const args = { planJson: null, allowlist: DEFAULT_ALLOWLIST, json: false, allowPlaceholder: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--allow-placeholder') args.allowPlaceholder = true;
    else if (a === '--plan-json') args.planJson = argv[++i] ?? null;
    else if (a === '--allowlist') args.allowlist = argv[++i] ?? null;
    else if (a === '--help' || a === '-h') { process.stdout.write(USAGE); return 0; }
    else { process.stderr.write(`unknown argument\n${USAGE}`); return 2; }
  }
  if (!args.planJson || !args.allowlist) { process.stderr.write(USAGE); return 2; }
  let buf; let allowlist;
  try {
    buf = readFileSync(args.planJson);
    if (buf.length === 0) throw new Error('plan file is empty');
    allowlist = loadAllowlist(args.allowlist);
  } catch (e) {
    process.stdout.write(`INVALID s10-plan-check: ${e.code === 'ENOENT' ? 'input file not found' : e.message}\n`);
    return 2;
  }
  const planSha256 = createHash('sha256').update(buf).digest('hex');
  let result;
  try { result = checkS10Plan(buf.toString('utf8'), { planSha256, allowlist }); } catch (e) {
    process.stdout.write(`INVALID s10-plan-check: ${e.message}; plan-sha256=${planSha256}\n`);
    return 2;
  }
  process.stdout.write(args.json ? JSON.stringify(result, null, 2) + '\n' : formatReport(result));
  if (result.verdict !== 'PASS') return 1;
  if (result.allowlistStatus !== 'REVIEWED' && !args.allowPlaceholder) {
    process.stdout.write(`INVALID s10-plan-check: allowlist status is ${result.allowlistStatus}, not REVIEWED; a PASS is not an approval. Re-run with --allow-placeholder only to inspect.\n`);
    return 2;
  }
  return 0;
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try { return realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) process.exitCode = main(process.argv.slice(2));
