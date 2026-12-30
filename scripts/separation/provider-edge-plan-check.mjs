#!/usr/bin/env node
/**
 * Q-736 (S10-G1) — read-only plan checker for the provider-sites edge apply.
 *
 * This script NEVER applies anything, never calls a cloud API, never reads a secret or a state file: it only reads the
 * JSON produced by `tofu show -json <saved plan>` plus the sha256 of the saved plan file, and prints PASS or STOP.
 *
 * A plan PASSES only when its resource changes are EXACTLY the 11 expected creates below (the real plan addresses: the
 * `module.provider_site_edge.` prefix plus the `[0]` count index), with no update, delete or replace (a replace is
 * delete+create or create+delete) and no extra or missing address. `no-op` entries are ignored UNLESS they import or move
 * state (`change.importing` or `previous_address`), which is a STOP, and an errored, incomplete or deferred plan is a STOP.
 * Any in-place update is reported with the top-level keys that change — never with any before/after value.
 *
 * Founder commands to save, hash and check the plan are in
 * _docs/provider-domains/PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md. The rollback path is the ordered rollback in
 * _docs/provider-domains/FOUNDER_APPLY_COMMANDS.md.
 *
 * Usage:
 *   node scripts/separation/provider-edge-plan-check.mjs --plan-json plan.json --plan-file plan.tfplan [--json]
 *   node scripts/separation/provider-edge-plan-check.mjs --plan-json plan.json --plan-sha256 <64-hex> [--json]
 * Exit codes: 0 PASS, 1 STOP (plan refused), 2 INVALID/USAGE (unreadable input or bad arguments).
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** The 11 expected additions for the provider-sites edge apply (the runbook's list; order is not significant). */
export const EXPECTED_PROVIDER_EDGE_CREATES = Object.freeze([
  'module.provider_site_edge.aws_acm_certificate_validation.wildcard[0]',
  'module.provider_site_edge.aws_cloudfront_key_value_store.ingress[0]',
  'module.provider_site_edge.aws_cloudfrontkeyvaluestore_key.ingress_secret[0]',
  'module.provider_site_edge.aws_cloudfront_function.host_header[0]',
  'module.provider_site_edge.aws_cloudfront_cache_policy.per_host[0]',
  'module.provider_site_edge.aws_cloudfront_origin_request_policy.ingress_signature[0]',
  'module.provider_site_edge.aws_cloudfront_origin_request_policy.journey[0]',
  'module.provider_site_edge.aws_cloudfront_multitenant_distribution.sites[0]',
  'module.provider_site_edge.aws_cloudfront_connection_group.sites[0]',
  'module.provider_site_edge.aws_cloudfront_distribution_tenant.wildcard[0]',
  'module.provider_site_edge.aws_route53_record.wildcard[0]',
]);

const HEX64 = /^[0-9a-f]{64}$/i;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isManagedAddress = (a) => typeof a === 'string' && a.length > 0 && a.length <= 300 && /^[A-Za-z0-9_.\[\]"'-]+$/.test(a);

function normalizeSha(v) {
  if (typeof v !== 'string' || !HEX64.test(v)) throw new Error('planSha256 must be 64 hex characters (the sha256 of the saved plan file)');
  return v.toLowerCase();
}

const SAFE_KEY = /^[A-Za-z0-9_.:-]{1,80}$/;
const safeKey = (k) => (SAFE_KEY.test(k) ? k : '(unprintable key)');
const SAFE_ACTION = /^[a-z][a-z0-9_-]{0,31}$/;
const safeActions = (actions) => (actions.every((a) => SAFE_ACTION.test(a)) ? actions : ['invalid']);

function changedKeys(before, after) {
  if (!isObj(before) || !isObj(after)) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...new Set([...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map(safeKey))].sort();
}

function zeroCounts() { return { create: 0, noop: 0, update: 0, delete: 0, replace: 0, other: 0, destroy: 0, total: 0 }; }

function planLevelStop(planSha256, code, note) {
  const counts = { ...zeroCounts(), extraCreates: 0, missing: 0 };
  return {
    verdict: 'STOP',
    planSha256,
    counts,
    creates: [],
    violations: [{ code, address: null, actions: [], impact: { note } }],
    rollback: null,
  };
}

/**
 * Check one plan JSON string. Pure: no filesystem write, no network, no secret, no apply.
 * @param {string} planJsonText
 * @param {{ planSha256: string }} opts
 */
export function checkProviderEdgePlan(planJsonText, opts) {
  if (typeof planJsonText !== 'string') throw new Error('plan JSON is required as a string');
  if (!opts || typeof opts !== 'object' || opts.planSha256 === undefined) throw new Error('planSha256 is required: pass --plan-file or --plan-sha256 (the sha256 of the saved plan file)');
  const planSha256 = normalizeSha(opts.planSha256);
  let plan;
  try { plan = JSON.parse(planJsonText); } catch { throw new Error('plan JSON is not readable: expected the JSON output of tofu show -json <saved plan>'); }

  const counts = zeroCounts();
  const violations = [];
  const creates = [];
  if (!isObj(plan) || !Array.isArray(plan.resource_changes)) {
    return {
      verdict: 'INVALID',
      reason: 'plan JSON has no resource_changes array (is this the output of tofu show -json <saved plan>?)',
      planSha256,
      counts,
      creates,
      violations: [{ code: 'INVALID_PLAN', address: null, actions: [], impact: {} }],
      rollback: null,
    };
  }

  if (plan.errored === true) return planLevelStop(planSha256, 'PLAN_ERRORED', 'plan JSON is marked errored: true; refuse it');
  if (plan.complete === false) return planLevelStop(planSha256, 'PLAN_INCOMPLETE', 'plan JSON is marked complete: false; refuse it');
  if (plan.deferred_changes !== undefined && plan.deferred_changes !== null && (!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)) {
    return planLevelStop(planSha256, 'DEFERRED_CHANGES', 'plan JSON has deferred_changes; refuse a partial plan');
  }

  const expected = new Set(EXPECTED_PROVIDER_EDGE_CREATES);
  const seenCreates = new Set();
  const changes = plan.resource_changes;
  for (let i = 0; i < changes.length; i++) {
    counts.total++;
    const rc = changes[i];
    if (!isObj(rc) || !isManagedAddress(rc.address) || !isObj(rc.change) || !Array.isArray(rc.change.actions) || rc.change.actions.length === 0 || !rc.change.actions.every((a) => typeof a === 'string')) {
      violations.push({ code: 'MALFORMED_ENTRY', address: isObj(rc) && isManagedAddress(rc.address) ? rc.address : null, actions: [], impact: { index: i } });
      counts.other++;
      continue;
    }
    const address = rc.address;
    const actions = rc.change.actions.map((a) => a.toLowerCase());
    const safe = safeActions(actions);
    const change = rc.change;
    const actionsKey = actions.join('+');
    // Q-736 IR follow-up: importing or moved state is a STOP on ANY action. A create carrying `change.importing` (or `previous_address`) used to pass;
    // Terraform does not emit that today, but refusing it everywhere is the cheap hardening the review asked for.
    const imports = Object.prototype.hasOwnProperty.call(change, 'importing') && change.importing !== undefined && change.importing !== null;
    const moved = (rc.previous_address !== undefined && rc.previous_address !== null)
      || (Object.prototype.hasOwnProperty.call(change, 'previous_address') && change.previous_address !== undefined && change.previous_address !== null);
    if (imports || moved) {
      counts.other++;
      violations.push({ code: 'STATE_CHANGE', address, actions: safe, impact: { note: imports ? 'entry imports existing state (change.importing)' : 'entry moves state (previous_address)' } });
      continue;
    }
    if (actionsKey === 'no-op' || actionsKey === 'read') { counts.noop++; continue; }
    if (actionsKey === 'create') {
      counts.create++;
      if (!expected.has(address)) {
        violations.push({ code: 'EXTRA_CREATE', address, actions: safe, impact: { note: 'create outside the 11 expected addresses' } });
      } else if (seenCreates.has(address)) {
        violations.push({ code: 'DUPLICATE_CREATE', address, actions: safe, impact: { note: 'expected address created more than once' } });
      } else {
        seenCreates.add(address);
        creates.push(address);
      }
      continue;
    }
    if (actionsKey === 'update') {
      counts.update++;
      violations.push({ code: 'UPDATE', address, actions: safe, impact: { changedKeys: changedKeys(change.before, change.after) } });
      continue;
    }
    if (actionsKey === 'delete') {
      counts.delete++; counts.destroy++;
      violations.push({ code: 'DELETE', address, actions: safe, impact: { removedKeys: isObj(change.before) ? [...new Set(Object.keys(change.before).map(safeKey))].sort() : [] } });
      continue;
    }
    if (actionsKey === 'delete+create' || actionsKey === 'create+delete') {
      counts.replace++; counts.destroy++;
      violations.push({ code: 'REPLACE', address, actions: safe, impact: { changedKeys: changedKeys(change.before, change.after) } });
      continue;
    }
    counts.other++;
    violations.push({ code: 'OTHER_ACTION', address, actions: safe, impact: { note: 'action is neither no-op nor one of the expected creates' } });
  }

  const missing = EXPECTED_PROVIDER_EDGE_CREATES.filter((a) => !seenCreates.has(a)).sort();
  for (const address of missing) violations.push({ code: 'MISSING', address, actions: [], impact: { note: 'expected create is absent' } });
  const extraCreates = violations.filter((v) => v.code === 'EXTRA_CREATE').length;
  const hasStop = counts.update > 0 || counts.delete > 0 || counts.replace > 0 || counts.other > 0 || extraCreates > 0 || missing.length > 0 || violations.length > 0 || counts.create !== EXPECTED_PROVIDER_EDGE_CREATES.length;
  const verdict = hasStop ? 'STOP' : 'PASS';
  return {
    verdict,
    planSha256,
    counts: { ...counts, extraCreates, missing: missing.length },
    creates: creates.sort(),
    violations,
    rollback: 'No existing resource is changed or destroyed by this plan. To undo the 11 additions use the ordered rollback in _docs/provider-domains/FOUNDER_APPLY_COMMANDS.md (route off; wildcard DNS first, certificate and alarms last).',
  };
}

/** Human-readable report: the first line is PASS/STOP/INVALID; update/delete/replace lines carry keys only, never values. */
export function formatReport(r) {
  const sha = r.planSha256;
  if (r.verdict === 'INVALID') return `INVALID provider-edge plan: ${r.reason}; plan-sha256=${sha}\n`;
  const c = r.counts;
  if (r.verdict === 'PASS') {
    return [
      `PASS provider-edge plan: ${c.create} expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=${sha}`,
      `no-op entries ignored: ${c.noop}`,
      `rollback: ${r.rollback}`,
      '',
    ].join('\n');
  }
  const lines = [
    `STOP provider-edge plan: ${c.create} creates (extra creates: ${c.extraCreates}), ${c.update} change, ${c.delete} delete, ${c.replace} replace, destroy ${c.destroy}, ${c.missing} missing; plan-sha256=${sha}`,
  ];
  for (const v of r.violations) {
    const addr = typeof v.address === 'string' && isManagedAddress(v.address) ? v.address : '(entry)';
    const keys = v.impact && (v.impact.changedKeys || v.impact.removedKeys);
    const suffix = Array.isArray(keys) && keys.length ? ` ${v.code === 'DELETE' ? 'removed keys' : 'changed keys'}: ${keys.join(', ')}` : '';
    const act = v.actions && v.actions.length ? ` [${v.actions.join(', ')}]` : '';
    if (v.code === 'UPDATE') lines.push(`- update ${addr}${act}${suffix}`);
    else if (v.code === 'DELETE') lines.push(`- delete ${addr}${act}${suffix}`);
    else if (v.code === 'REPLACE') lines.push(`- replace ${addr}${act}${suffix}`);
    else if (v.code === 'EXTRA_CREATE') lines.push(`- extra create ${addr}${act}`);
    else if (v.code === 'DUPLICATE_CREATE') lines.push(`- duplicate create ${addr}${act}`);
    else if (v.code === 'MISSING') lines.push(`- missing expected create ${addr}`);
    else if (v.code === 'STATE_CHANGE') lines.push(`- state change ${addr}${act}${v.impact && v.impact.note ? ' ' + v.impact.note : ''}`);
    else lines.push(`- ${v.code.toLowerCase()} ${addr}${act}${v.impact && v.impact.note ? ' ' + v.impact.note : ''}`);
  }
  lines.push('This plan is refused. Do not apply it: review every line above with the runbook expected plan.');
  lines.push('');
  return lines.join('\n');
}

function sha256File(file) {
  const buf = readFileSync(file);
  if (!buf || buf.length === 0) throw new Error(`plan file is empty or unreadable: ${file}`);
  return createHash('sha256').update(buf).digest('hex');
}

export function main(argv) {
  const args = { planJson: null, planFile: null, planSha256: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') args.json = true;
    else if (a === '--plan-json') args.planJson = argv[++i] ?? null;
    else if (a === '--plan-file') args.planFile = argv[++i] ?? null;
    else if (a === '--plan-sha256') args.planSha256 = argv[++i] ?? null;
    else if (a === '--help' || a === '-h') { process.stdout.write('usage: provider-edge-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <64-hex>) [--json]\n'); return 0; }
    else { process.stderr.write(`unknown argument: ${a}\n`); return 2; }
  }
  if (!args.planJson || (!!args.planFile === !!args.planSha256)) {
    process.stderr.write('usage: provider-edge-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <64-hex>) [--json]\n');
    return 2;
  }
  let sha; let text;
  try {
    sha = args.planFile ? sha256File(args.planFile) : normalizeSha(args.planSha256);
    text = readFileSync(args.planJson, 'utf8');
  } catch (e) {
    process.stdout.write(`INVALID provider-edge plan: input invalid: ${e.message}\n`);
    return 2;
  }
  let result;
  try { result = checkProviderEdgePlan(text, { planSha256: sha }); } catch (e) {
    process.stdout.write(`INVALID provider-edge plan: ${e.message}; plan-sha256=${sha}\n`);
    return 2;
  }
  if (args.json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else process.stdout.write(formatReport(result));
  return result.verdict === 'PASS' ? 0 : result.verdict === 'STOP' ? 1 : 2;
}

// Real paths on both sides: on macOS a temp dir under /var/folders is a symlink to /private/var/folders, so a raw path compare would make a
// symlinked invocation silently run nothing (exit 0). This only decides whether to run main(); the pure exports are unaffected.
const isMain = (() => {
  if (!process.argv[1]) return false;
  try { return realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
})();
if (isMain) {
  process.exitCode = main(process.argv.slice(2));
}
