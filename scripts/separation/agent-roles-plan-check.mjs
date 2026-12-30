#!/usr/bin/env node
/**
 * Q-732 / D2-G1 (CP-23 step 3) — read-only plan checker for the agent-roles stack save/apply gate.
 *
 * This script NEVER applies anything, never calls a cloud API, never reads a secret or a state file: it only reads the
 * JSON produced by `tofu show -json <saved plan>` plus the sha256 of the saved plan file, and prints PASS or STOP.
 *
 * CP-23 step 3 rule (FOUNDER_ACTION_CHECKLIST_2026-12-30.md, item 7, 31 Dec block): the old "1 add / 0 change / 0 destroy"
 * expectation is STALE and the plan must be recomputed. The rule that does not move: **0 destroy, and every add or change
 * is a named `aws_ssm_document`; any other resource type stops the apply.** So this checker does NOT hardcode an expected
 * address list: it lists every named document add / in-place update for the coordinator and founder to review, and it
 * refuses:
 *   - any delete, any replace (delete+create / create+delete), any other action, any errored / incomplete / deferred plan;
 *   - any create or update whose resource type is not `aws_ssm_document` (IAM role/policy/attachment, SSM association,
 *     CloudWatch event rule/target, SNS topic policy, ...);
 *   - any import or moved state (`change.importing`, `previous_address`) on ANY entry;
 *   - a no-op entry is ignored (data-source reads are ignored too); a no-op plan is a PASS with 0 adds / 0 changes.
 * For an in-place update only the top-level keys that change are reported, never any before/after value.
 *
 * Founder commands to save, hash and check the plan are in
 * _docs/separation/Q732_AGENT_ROLES_PLAN_CHECK_AND_D2_STEP3_EVIDENCE_2026-12-31.md. The rollback path is the checklist item 7
 * rollback (the documents are inert until a coordinator window invokes them; reverse with a previous plan or leave unused;
 * never run a document with action=apply as a test).
 *
 * Usage:
 *   node scripts/separation/agent-roles-plan-check.mjs --plan-json plan.json --plan-file plan.tfplan [--json]
 *   node scripts/separation/agent-roles-plan-check.mjs --plan-json plan.json --plan-sha256 <64-hex> [--json]
 * Exit codes: 0 PASS, 1 STOP (plan refused), 2 INVALID/USAGE (unreadable input or bad arguments).
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** The only managed resource type CP-23 step 3 allows to be added or changed. */
export const ALLOWED_CHANGE_TYPE = 'aws_ssm_document';

const HEX64 = /^[0-9a-f]{64}$/i;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Same address charset as the Q-736 checker: a safe, printable Terraform address, never a value. */
const isManagedAddress = (a) => typeof a === 'string' && a.length > 0 && a.length <= 300 && /^[A-Za-z0-9_.\[\]"'-]+$/.test(a);

function normalizeSha(v) {
  if (typeof v !== 'string' || !HEX64.test(v)) throw new Error('planSha256 must be 64 hex characters (the sha256 of the saved plan file)');
  return v.toLowerCase();
}

const SAFE_KEY = /^[A-Za-z0-9_.:-]{1,80}$/;
const safeKey = (k) => (SAFE_KEY.test(k) ? k : '(unprintable key)');
const SAFE_ACTION = /^[a-z][a-z0-9_-]{0,31}$/;
const safeActions = (actions) => (actions.every((a) => SAFE_ACTION.test(a)) ? actions : ['invalid']);

/** `change.resource.type` when present and printable, else the `aws_*` type token of the address, else '(unknown)'. */
function resourceType(rc, change, address) {
  const t = change.resource && change.resource.type;
  if (typeof t === 'string' && /^[a-z][a-z0-9_]{1,60}$/.test(t)) return t;
  const m = /(^|\.)(aws_[a-z0-9_]+)\./.exec(address ?? '');
  return m ? m[2] : '(unknown)';
}

function changedKeys(before, after) {
  if (!isObj(before) || !isObj(after)) return [];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...new Set([...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])).map(safeKey))].sort();
}

function zeroCounts() {
  return { create: 0, noop: 0, update: 0, delete: 0, replace: 0, other: 0, destroy: 0, dataReads: 0, total: 0 };
}

function planLevelStop(planSha256, code, note) {
  return {
    verdict: 'STOP',
    planSha256,
    counts: { ...zeroCounts(), adds: 0, updates: 0, violations: 1 },
    adds: [],
    updates: [],
    violations: [{ code, address: null, type: null, actions: [], impact: { note } }],
    rollback: null,
  };
}

/**
 * Check one agent-roles plan JSON string. Pure: no filesystem write, no network, no secret, no apply.
 * @param {string} planJsonText
 * @param {{ planSha256: string }} opts
 */
export function checkAgentRolesPlan(planJsonText, opts) {
  if (typeof planJsonText !== 'string') throw new Error('plan JSON is required as a string');
  if (!opts || typeof opts !== 'object' || opts.planSha256 === undefined) {
    throw new Error('planSha256 is required: pass --plan-file or --plan-sha256 (the sha256 of the saved plan file)');
  }
  const planSha256 = normalizeSha(opts.planSha256);
  let plan;
  try { plan = JSON.parse(planJsonText); } catch { throw new Error('plan JSON is not readable: expected the JSON output of tofu show -json <saved plan>'); }

  const counts = zeroCounts();
  const violations = [];
  const adds = [];
  const updates = [];
  if (!isObj(plan) || !Array.isArray(plan.resource_changes)) {
    return {
      verdict: 'INVALID',
      reason: 'plan JSON has no resource_changes array (is this the output of tofu show -json <saved plan>?)',
      planSha256,
      counts,
      adds,
      updates,
      violations: [{ code: 'INVALID_PLAN', address: null, type: null, actions: [], impact: {} }],
      rollback: null,
    };
  }

  if (plan.errored === true) return planLevelStop(planSha256, 'PLAN_ERRORED', 'plan JSON is marked errored: true; refuse it');
  if (plan.complete === false) return planLevelStop(planSha256, 'PLAN_INCOMPLETE', 'plan JSON is marked complete: false; refuse it');
  if (plan.deferred_changes !== undefined && plan.deferred_changes !== null && (!Array.isArray(plan.deferred_changes) || plan.deferred_changes.length > 0)) {
    return planLevelStop(planSha256, 'DEFERRED_CHANGES', 'plan JSON has deferred_changes; refuse a partial plan');
  }

  const changes = plan.resource_changes;
  for (let i = 0; i < changes.length; i++) {
    counts.total++;
    const rc = changes[i];
    if (!isObj(rc) || !isManagedAddress(rc.address) || !isObj(rc.change) || !Array.isArray(rc.change.actions) || rc.change.actions.length === 0 || !rc.change.actions.every((a) => typeof a === 'string')) {
      violations.push({ code: 'MALFORMED_ENTRY', address: isObj(rc) && isManagedAddress(rc.address) ? rc.address : null, type: null, actions: [], impact: { index: i } });
      counts.other++;
      continue;
    }
    const address = rc.address;
    const actions = rc.change.actions.map((a) => a.toLowerCase());
    const safe = safeActions(actions);
    const actionsKey = actions.join('+');
    const type = resourceType(rc, rc.change, address);
    if (rc.mode === 'data') { counts.dataReads++; continue; }
    // Importing or moved state is a STOP on ANY action, including no-op: it changes what a later apply/destroy owns.
    const imports = Object.prototype.hasOwnProperty.call(rc.change, 'importing') && rc.change.importing !== undefined && rc.change.importing !== null;
    const moved = (rc.previous_address !== undefined && rc.previous_address !== null)
      || (Object.prototype.hasOwnProperty.call(rc.change, 'previous_address') && rc.change.previous_address !== undefined && rc.change.previous_address !== null);
    if (imports || moved) {
      counts.other++;
      violations.push({ code: 'STATE_CHANGE', address, type, actions: safe, impact: { note: imports ? 'entry imports existing state (change.importing)' : 'entry moves state (previous_address)' } });
      continue;
    }
    if (actionsKey === 'no-op') { counts.noop++; continue; }
    if (actionsKey === 'create') {
      counts.create++;
      if (type !== ALLOWED_CHANGE_TYPE) {
        counts.other++;
        violations.push({ code: 'NON_DOCUMENT_CHANGE', address, type, actions: safe, impact: { note: `create of a ${type}; CP-23 step 3 allows only ${ALLOWED_CHANGE_TYPE} additions` } });
        continue;
      }
      adds.push({ address, type });
      continue;
    }
    if (actionsKey === 'update') {
      counts.update++;
      if (type !== ALLOWED_CHANGE_TYPE) {
        counts.other++;
        violations.push({ code: 'NON_DOCUMENT_CHANGE', address, type, actions: safe, impact: { changedKeys: changedKeys(rc.change.before, rc.change.after), note: `update of a ${type}; CP-23 step 3 allows only ${ALLOWED_CHANGE_TYPE} changes` } });
        continue;
      }
      updates.push({ address, type, changedKeys: changedKeys(rc.change.before, rc.change.after) });
      continue;
    }
    if (actionsKey === 'delete') {
      counts.delete++; counts.destroy++;
      violations.push({ code: 'DELETE', address, type, actions: safe, impact: { removedKeys: isObj(rc.change.before) ? [...new Set(Object.keys(rc.change.before).map(safeKey))].sort() : [] } });
      continue;
    }
    if (actionsKey === 'delete+create' || actionsKey === 'create+delete') {
      counts.replace++; counts.destroy++;
      violations.push({ code: 'REPLACE', address, type, actions: safe, impact: { changedKeys: changedKeys(rc.change.before, rc.change.after) } });
      continue;
    }
    counts.other++;
    violations.push({ code: 'OTHER_ACTION', address, type, actions: safe, impact: { note: 'action is neither no-op nor create/update of an aws_ssm_document' } });
  }

  const verdict = violations.length === 0 && counts.delete === 0 && counts.replace === 0 && counts.destroy === 0 && counts.other === 0 ? 'PASS' : 'STOP';
  return {
    verdict,
    planSha256,
    counts: { ...counts, adds: adds.length, updates: updates.length, violations: violations.length },
    adds: adds.sort((a, b) => a.address.localeCompare(b.address)),
    updates: updates.sort((a, b) => a.address.localeCompare(b.address)),
    violations,
    rollback: 'The SSM documents are inert until a coordinator window invokes them. Reverse with a previous saved plan or leave them unused; never run a document with action=apply as a test (FOUNDER_ACTION_CHECKLIST_2026-12-30.md item 7).',
  };
}

/** Human-readable report: first line PASS/STOP/INVALID; adds/updates are addresses; updates carry keys only, never values. */
export function formatReport(r) {
  const sha = r.planSha256;
  if (r.verdict === 'INVALID') return `INVALID agent-roles plan: ${r.reason}; plan-sha256=${sha}\n`;
  const c = r.counts;
  if (r.verdict === 'PASS') {
    const lines = [
      `PASS agent-roles plan: ${c.create} named ${ALLOWED_CHANGE_TYPE} add(s), ${c.update} named ${ALLOWED_CHANGE_TYPE} update(s), 0 destroy, 0 replace; plan-sha256=${sha}`,
      `no-op entries ignored: ${c.noop}; data reads ignored: ${c.dataReads}`,
    ];
    for (const a of r.adds) lines.push(`+ add ${a.address}`);
    for (const u of r.updates) lines.push(`~ update ${u.address}${u.changedKeys.length ? ` changed keys: ${u.changedKeys.join(', ')}` : ''}`);
    lines.push('The adds/updates above are the full change set (0 destroy, 0 replace, documents only); review the names with the runbook expected documents before apply.');
    lines.push(`rollback: ${r.rollback}`);
    lines.push('');
    return lines.join('\n');
  }
  const lines = [
    `STOP agent-roles plan: ${c.create} create (${c.adds} document add(s)), ${c.update} update (${c.updates} document update(s)), ${c.delete} delete, ${c.replace} replace, destroy ${c.destroy}, other ${c.other}; plan-sha256=${sha}`,
  ];
  for (const v of r.violations) {
    const addr = typeof v.address === 'string' && isManagedAddress(v.address) ? v.address : '(entry)';
    const keys = v.impact && (v.impact.changedKeys || v.impact.removedKeys);
    const suffix = Array.isArray(keys) && keys.length ? ` ${v.code === 'DELETE' ? 'removed keys' : 'changed keys'}: ${keys.join(', ')}` : '';
    const act = v.actions && v.actions.length ? ` [${v.actions.join(', ')}]` : '';
    const ty = v.type ? ` (${v.type})` : '';
    if (v.code === 'UPDATE' || v.code === 'NON_DOCUMENT_CHANGE') lines.push(`- ${v.code === 'UPDATE' ? 'update' : 'non-document change'} ${addr}${ty}${act}${suffix}`);
    else if (v.code === 'DELETE') lines.push(`- delete ${addr}${ty}${act}${suffix}`);
    else if (v.code === 'REPLACE') lines.push(`- replace ${addr}${ty}${act}${suffix}`);
    else if (v.code === 'STATE_CHANGE') lines.push(`- state change ${addr}${ty}${act}${v.impact && v.impact.note ? ' ' + v.impact.note : ''}`);
    else lines.push(`- ${v.code.toLowerCase()} ${addr}${ty}${act}${v.impact && v.impact.note ? ' ' + v.impact.note : ''}`);
  }
  lines.push('This plan is refused. Do not apply it: CP-23 step 3 allows only adds/updates of named aws_ssm_document resources with 0 destroy; any other resource type change stops the apply.');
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
    else if (a === '--help' || a === '-h') { process.stdout.write('usage: agent-roles-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <64-hex>) [--json]\n'); return 0; }
    else { process.stderr.write(`unknown argument: ${a}\n`); return 2; }
  }
  if (!args.planJson || (!!args.planFile === !!args.planSha256)) {
    process.stderr.write('usage: agent-roles-plan-check.mjs --plan-json <plan.json> (--plan-file <plan.tfplan> | --plan-sha256 <64-hex>) [--json]\n');
    return 2;
  }
  let sha; let text;
  try {
    sha = args.planFile ? sha256File(args.planFile) : normalizeSha(args.planSha256);
    text = readFileSync(args.planJson, 'utf8');
  } catch (e) {
    process.stdout.write(`INVALID agent-roles plan: input invalid: ${e.message}\n`);
    return 2;
  }
  let result;
  try { result = checkAgentRolesPlan(text, { planSha256: sha }); } catch (e) {
    process.stdout.write(`INVALID agent-roles plan: ${e.message}; plan-sha256=${sha}\n`);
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
