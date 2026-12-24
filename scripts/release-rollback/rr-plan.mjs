#!/usr/bin/env node
// G13 rehearsal plan: validate the data in window-plan.mjs against case-matrix.json, render _docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md, and keep both in step (W263).
//   node scripts/release-rollback/rr-plan.mjs --check      exit 1 if the plan is invalid or the committed document differs from the rendering
//   node scripts/release-rollback/rr-plan.mjs --write      write the document
//   node scripts/release-rollback/rr-plan.mjs --json       print the plan as JSON
// Evidence label: BUILT, FIXTURE_TESTED (rr-window.test.mjs). No network, no AWS.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMatrix, VERIFICATION_KEYS } from './rr-lib.mjs';
import { buildPlan, ENV_VARS, INTERNAL_VARS } from './window-plan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DOC_PATH = resolve(HERE, '../../_docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md');
const SHELL_LOCALS = ['HOSTX', 'WIN', 'BIZ_TAG'];
const FORBIDDEN = [[/\bdeploy\.sh\b[^\n]*--rollback|kx-deploy\b[^\n]*--rollback/, 'deploy.sh --rollback undoes the last release of ANY product (R1); roll back by re-release'], [/\b(prod|pilot|huawei)\b/i, 'only TEST is in scope'], [/\b\d{12}\b/, 'no account ids in a public repository'], [/\blatest\b/, 'no floating tags']];

export const varsUsed = (run) => {
  const r = String(run); const v = new Set([...r.matchAll(/\$\{?([A-Z][A-Z0-9_]*)\}?/g)].map((m) => m[1]));
  // variables the PREAMBLE helpers read: ledger() needs MIGRATE_IMAGE, anything through $HOSTX needs the TEST host and label
  if (/\bledger "/.test(r)) v.add('MIGRATE_IMAGE');
  if (/\bledger "|\$HOSTX/.test(r)) { v.add('FI_INSTANCE_ID'); v.add('FI_ENV_LABEL'); }
  return [...v];
};

export function allSteps(plan) {
  return [...plan.window.map((s) => ({ ...s, case: 'W' })), ...plan.cases.flatMap((c) => [...c.steps, ...c.cleanup, ...c.rollback].map((s) => ({ ...s, case: c.id })))];
}

/** @returns {string[]} problems (empty = valid) */
export function checkPlan(plan, matrix = loadMatrix()) {
  const errs = []; const seen = new Set();
  const want = [...matrix.cases.map((c) => c.id), ...(matrix.extras ?? []).map((x) => x.id)];
  for (const id of want) if (!plan.cases.some((c) => c.id === id)) errs.push(`case ${id} is missing from the plan`);
  if (plan.windowOrder.join(',') !== plan.cases.map((c) => c.id).join(',')) errs.push('windowOrder does not match the case blocks');
  for (const s of allSteps(plan)) {
    if (seen.has(s.id)) errs.push(`duplicate step id ${s.id}`); seen.add(s.id);
    if (!['local', 'test'].includes(s.scope)) errs.push(`${s.id}: scope must be local or test`);
    if (!['cmd', 'manual'].includes(s.kind)) errs.push(`${s.id}: kind must be cmd or manual`);
    if (!s.title) errs.push(`${s.id}: title missing`);
    if (!s.evidence) errs.push(`${s.id}: evidence file missing`);
    if (s.mutating && s.scope !== 'test') errs.push(`${s.id}: a mutating step must have scope test`);
    if (s.kind === 'manual' && !s.instruction) errs.push(`${s.id}: manual step needs an instruction`);
    if (s.kind === 'cmd') {
      if (!s.run) errs.push(`${s.id}: run missing`);
      for (const v of varsUsed(s.run)) if (!ENV_VARS[v] && !INTERNAL_VARS.includes(v) && !SHELL_LOCALS.includes(v)) errs.push(`${s.id}: uses $${v}, which is not in ENV_VARS`);
      for (const [re, why] of FORBIDDEN) if (re.test(s.run)) errs.push(`${s.id}: forbidden pattern (${why})`);
    }
  }
  for (const c of plan.cases) {
    const m = [...matrix.cases, ...(matrix.extras ?? [])].find((x) => x.id === c.id);
    if (!m) { errs.push(`case ${c.id} is not in the matrix`); continue; }
    if (m.steps?.length && !c.rollback.length) errs.push(`case ${c.id}: no rollback block`);
    if (!['PARTIAL', 'TEST_ONLY', 'EMULATED_LOCAL'].includes(c.local?.status)) errs.push(`case ${c.id}: local emulation status missing`);
    if (c.local?.status !== 'EMULATED_LOCAL' && !c.local?.onlyOnTest) errs.push(`case ${c.id}: must say what can only be proven on TEST`);
    if (!c.expectedEvidence.length) errs.push(`case ${c.id}: no expected evidence`);
    const releases = m.steps?.filter((s) => s.op === 'release').length ?? 0;
    const dispatches = c.steps.filter((s) => /-dispatch$/.test(s.id) && /^s\d+/.test(s.id.split('.')[1] ?? '')).length;
    if (releases !== dispatches) errs.push(`case ${c.id}: ${releases} release steps in the matrix, ${dispatches} dispatch steps in the plan`);
    if (m.verification) for (const k of VERIFICATION_KEYS) if (!m.verification[k]) errs.push(`case ${c.id}: matrix verification.${k} missing`);
  }
  const needsRun = allSteps(plan).filter((s) => s.mutating && s.kind === 'cmd' && /gh workflow run/.test(s.run) && s.case !== 'W').length;
  if (needsRun === 0) errs.push('no release dispatch step found (plan is empty)');
  return errs;
}

const esc = (t) => String(t).replace(/\|/g, '\\|');
const row = (s) => `| \`${s.id}\` | ${s.scope} | ${s.mutating ? 'yes' : 'no'} | ${s.kind === 'manual' ? 'MANUAL: ' : ''}${esc(s.title)} | \`${s.evidence}\` |`;
const table = (steps) => ['| Step | Scope | Writes TEST | What | Evidence file |', '|---|---|---|---|---|', ...steps.map(row)].join('\n');
export function coverage(c) {
  const by = {}; for (const s of [...c.steps, ...c.cleanup]) for (const k of s.verifies ?? []) (by[k] ??= []).push(s.id);
  return VERIFICATION_KEYS.map((k) => `| ${k} | ${by[k] ? by[k].map((x) => `\`${x}\``).join(', ') : 'operator-recorded in the results file'} | ${esc(c.verification?.[k]?.check ?? c.verification?.[k]?.reason ?? '(extra check: see assertions)')} |`);
}

export function render(plan, matrix = loadMatrix()) {
  const L = [];
  L.push('# G13 TEST rehearsal plan, cases A-H (executable, idempotent)', '', '<!-- GENERATED by scripts/release-rollback/rr-plan.mjs --write from window-plan.mjs and case-matrix.json. Do not edit by hand: `npm run rr:plan:check` fails on drift. -->', '');
  L.push('Prepared by W263 (26 Dec 2026). **Nothing here was run on TEST.** Evidence labels: BUILT, FIXTURE_TESTED (local, private Postgres 18), UNVERIFIED (everything that needs the window). A case is never PASS from this document: it needs a REAL_TEST results file and `rr-evidence.mjs` (`RELEASE_ROLLBACK_MATRIX_A-H.md` section 6).', '');
  L.push('## How the plan is run', '', '- Data: `scripts/release-rollback/window-plan.mjs` (built from `case-matrix.json`, so it cannot drift from the dry-run harness; `rr-plan.mjs --check` and `rr.test.mjs` fail on drift). Executor: `scripts/release-rollback/rr-window.mjs`.', '- Modes: `--dry-run` (default: prints every step and the missing environment, touches nothing), `--local` (runs only the local, no-TEST steps), `--execute --case <id>` (needs the coordinator grant, see gate below), `--rollback <id>` and `--cleanup <id>` (always allowed after a failure inside a granted window).', '- **Idempotent and resumable**: `$RR_OUT/state.json` records every step; a re-run skips DONE steps; a mutating step that FAILED is never re-dispatched silently (`--retry <id>` after the operator looked); a release that is already at its target tag is detected from the captured `release.env` (`ALREADY_AT_TARGET`) and not dispatched again.', '- **Gate** (exit 3 otherwise): not in CI; `RR_ACK_TEST_ONLY=yes`; `FI_ENV_LABEL=TEST`; `RR_WINDOW_APPROVAL` is a file that names `RR_WINDOW_ID`; every probed or build URL is https on a `.test.` host; every variable a step uses is set (exit 4 lists them). It never deploys by itself outside that gate; one window at a time, coordinator-granted (SEPARATION_WAVE_RULES 2).', '- Manual steps (workflow runs finished, run URLs): `rr-window.mjs --done <id> --note "<run URL>"` or `--fail <id> --note ...`. No polling loop: one `gh run list` every five minutes at most.', '- Rollback is always a re-release of the previous pinned tag (R1: never `deploy.sh --rollback`, which undoes the last release of any product). No schema down-migration exists; recovery of data is a snapshot restore, a founder-gated infrastructure action, not part of this plan.', '');
  L.push('## Window order and gates', '', `Order: ${plan.windowOrder.map((i) => `\`${i}\``).join(', ')}. Marketplace-stopped cases (F, H-x1) run last, and their \`unhold\` cleanup runs on every exit path.`, '', table(plan.window), '');
  L.push('## Environment the window owner supplies (never committed)', '', '| Variable | Meaning |', '|---|---|', ...Object.entries(plan.env).map(([k, v]) => `| \`${k}\` | ${esc(v)} |`), '');
  L.push('## What can be emulated locally and what only TEST can prove', '', '| Case | Local status | Local proof (FIXTURE_TESTED) | Only a TEST window can prove |', '|---|---|---|---|', ...plan.cases.map((c) => `| ${c.id} | ${c.local.status} | ${esc(c.local.via)} | ${esc(c.local.onlyOnTest)} |`), '');
  L.push('`PARTIAL` = the database or tag-isolation half runs locally (rr-dryrun against the real `deploy.sh` and a fake object store; the B6 ledger emulation of G and H on a private Postgres 18 container); the runtime half is window-only. `TEST_ONLY` = nothing meaningful can be emulated. Locally nothing earns a case status beyond FIXTURE_TESTED.', '');
  for (const c of plan.cases) {
    const m = [...matrix.cases, ...(matrix.extras ?? [])].find((x) => x.id === c.id);
    L.push(`## Case ${c.id}${c.extra ? ' (extra)' : ''}: ${esc(c.title)}`, '');
    if (c.founderText) L.push(`Founder text (D-P): ${c.founderText}.`, '');
    L.push(`Status: **UNVERIFIED** (no REAL_TEST record). Blockers: ${c.blockedBy.length ? c.blockedBy.map((b) => `\`${b}\` ${c.blockerStates[b]}`).join(', ') : 'none'}.`, '');
    L.push('**Preconditions**', '', ...c.preconditions.map((p) => `- ${p}`), '');
    L.push('**Steps**', '', table(c.steps), '');
    if (c.cleanup.length) L.push('**Cleanup (always, also after a failure)**', '', table(c.cleanup), '');
    L.push('**Expected evidence** (assertions of the case, each recorded in the results file):', '', ...c.assertions.map((a) => `- ${a}`), '', `Evidence files under \`$RR_OUT/<case>/\`: ${c.expectedEvidence.map((e) => `\`${e}\``).join(', ')}.`, '');
    if (c.verification) L.push('**Seven verification points**', '', '| Point | Produced by | What must hold |', '|---|---|---|', ...coverage(c), '');
    L.push('**Rollback** (re-release of the baseline pins; verified against the window baseline)', '', c.rollback.length ? table(c.rollback) : 'none (no release in this block)', '');
    if (m?.expectChangedKeys) L.push(`End state: ${m.expectChangedKeys.length ? `only ${m.expectChangedKeys.map((k) => `\`${k}\``).join(', ')} differs from T0` : 'release.env tag keys equal T0'}.`, '');
  }
  return `${L.join('\n')}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2); const plan = buildPlan(); const errs = checkPlan(plan);
  if (errs.length) { for (const e of errs) console.error(`rr-plan: ${e}`); process.exit(1); }
  if (a.includes('--json')) { process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`); process.exit(0); }
  const doc = render(plan);
  if (a.includes('--write')) { writeFileSync(DOC_PATH, doc); console.log(`wrote ${DOC_PATH}`); process.exit(0); }
  if (a.includes('--check')) { let cur = ''; try { cur = readFileSync(DOC_PATH, 'utf8'); } catch { /* missing */ } if (cur !== doc) { console.error('rr-plan: _docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md is out of date: run node scripts/release-rollback/rr-plan.mjs --write'); process.exit(1); } console.log('rr-plan: plan valid, document in step'); process.exit(0); }
  console.log('usage: rr-plan.mjs --check | --write | --json'); process.exit(2);
}
