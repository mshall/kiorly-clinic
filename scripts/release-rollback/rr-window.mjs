#!/usr/bin/env node
// G13 TEST window executor (W263). Runs the plan of window-plan.mjs step by step, resumable and idempotent. DRY-RUN BY DEFAULT: nothing touches TEST unless the gate below passes.
//   rr-window.mjs [--dry-run] [--window | --case <id>]          print the steps, the rendered first line of each command and the missing environment; exit 0
//   rr-window.mjs --local                                       run only the local window steps that need no TEST evidence (W.1 plan integrity, W.2 local dry-run of deploy.sh)
//   rr-window.mjs --execute (--window | --case <id>)            run steps in order; stops at a manual step (exit 10) or a failure (exit 1)
//   rr-window.mjs --done <step> --note "<text or run URL>"      record a manual step; --fail <step> --note ... records a failed one; --retry <step> clears a FAILED step
//   rr-window.mjs --rollback <case> | --cleanup <case>          run the rollback block / cleanup steps of a case (allowed after a failure inside a granted window)
//   rr-window.mjs --status                                      print state.json progress
// Gate for any TEST-scope execution (exit 3): not in CI; RR_ACK_TEST_ONLY=yes; FI_ENV_LABEL=TEST; RR_OUT set; RR_WINDOW_APPROVAL is an existing file that contains RR_WINDOW_ID;
// BUILD_ID_URL and *_READY_URL are https on a .test. host. Missing variables a step uses: exit 4 with the names. Exit codes: 0 ok, 1 step failed, 2 usage, 3 refused, 4 missing environment, 10 waiting for a manual step.
// Profile (W484, Business without Marketplace): RR_PROFILE=business-only or --profile business-only. A deployment that has no Marketplace cannot supply MKT_* inputs, so a case whose commands
// need a Marketplace input, repository or hold is reported SKIPPED_NO_MARKETPLACE with the exact inputs as the reason (exit 0, recorded in state.json, listed by --dry-run). Nothing is removed from the plan,
// the default profile is unchanged, no gate is weakened, and a skipped case is never counted as passed evidence. The plan is a Marketplace/Provider independence drill: there is no Business-only release case yet.
// Case steps need every window step (W.*) DONE first. Evidence label: BUILT, FIXTURE_TESTED (rr-window.test.mjs); never run against TEST by its author.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPlan, PREAMBLE } from './window-plan.mjs';
import { allSteps, varsUsed } from './rr-plan.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUN_URL = /^https:\/\/github\.com\/mshall\/[^/\s]+\/actions\/runs\/\d+/;
const INTERNAL = new Set(['RR_CASE_DIR', 'RR_CASE', 'HOME', 'PATH', 'HOSTX', 'WIN', 'BIZ_TAG']);
const sha = (t) => createHash('sha256').update(t).digest('hex');
const now = () => new Date().toISOString();

export function loadState(out) { const p = join(out, 'state.json'); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { schemaVersion: 1, steps: {} }; }
export function saveState(out, st) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'state.json'), `${JSON.stringify(st, null, 2)}\n`); }
export const isBusinessOnly = (env, argv = []) => (argv.includes('--profile') ? argv[argv.indexOf('--profile') + 1] === 'business-only' : (env.RR_PROFILE ?? '') === 'business-only');
const MKT_VAR = /^(MKT_|MARKETPLACE_CHECKOUT$|FAIL_REF$)/;
/** Marketplace inputs a command step needs (variable names), plus a marker when it targets the Marketplace repository or the Marketplace hold. */
export const marketplaceInputs = (s) => s.kind !== 'cmd' ? [] : [...new Set([...varsUsed(s.run ?? '').filter((v) => MKT_VAR.test(v)), ...(/kiorly-marketplace/.test(s.run ?? '') ? ['repo:kiorly-marketplace'] : []), ...(/marketplace hold/.test(s.run ?? '') ? ['workflow:marketplace-hold'] : [])])].sort();
/** Business-only: why a whole case cannot run without a Marketplace (null when it can). Steps, cleanup and rollback are judged together so no partial chain is left behind. */
export const businessOnlySkip = (c) => { const all = [...(c.steps ?? []), ...(c.cleanup ?? []), ...(c.rollback ?? [])]; const inputs = [...new Set(all.flatMap(marketplaceInputs))].sort(); return inputs.length ? `SKIPPED_NO_MARKETPLACE: case ${c.id} needs ${inputs.join(', ')} and a business-only deployment has no Marketplace` : null; };
export const missingVars = (steps, env) => [...new Set(steps.filter((s) => s.kind === 'cmd').flatMap((s) => varsUsed(s.run)))].filter((v) => !INTERNAL.has(v) && !(env[v] ?? '').trim()).sort();

/** The gate for TEST-scope execution. @returns {{ok: boolean, code: number, reason?: string}} */
export function gate(env) {
  if (env.CI || env.GITHUB_ACTIONS) return { ok: false, code: 3, reason: 'never run from CI' };
  if (env.RR_ACK_TEST_ONLY !== 'yes') return { ok: false, code: 3, reason: 'RR_ACK_TEST_ONLY=yes is required' };
  if (env.FI_ENV_LABEL !== 'TEST') return { ok: false, code: 3, reason: 'FI_ENV_LABEL=TEST is required' };
  if (!env.RR_OUT) return { ok: false, code: 3, reason: 'RR_OUT (evidence directory) is required' };
  if (!/^[A-Za-z0-9-]{3,60}$/.test(env.RR_WINDOW_ID ?? '')) return { ok: false, code: 3, reason: 'RR_WINDOW_ID is required (letters, digits, dash)' };
  if (!env.RR_WINDOW_APPROVAL || !existsSync(env.RR_WINDOW_APPROVAL) || !readFileSync(env.RR_WINDOW_APPROVAL, 'utf8').includes(env.RR_WINDOW_ID)) return { ok: false, code: 3, reason: 'RR_WINDOW_APPROVAL must be an existing coordinator grant that names RR_WINDOW_ID' };
  for (const k of ['BUILD_ID_URL', 'MKT_READY_URL', 'PROV_READY_URL']) {
    if (!env[k]) continue;
    try { const u = new URL(env[k]); if (u.protocol !== 'https:' || !/\.test\./.test(u.hostname)) return { ok: false, code: 3, reason: `${k} must be https on a .test. host` }; } catch { return { ok: false, code: 3, reason: `${k} is not a URL` }; }
  }
  return { ok: true, code: 0 };
}

function runStep(s, caseId, env, out, st) {
  const caseDir = join(out, caseId); mkdirSync(caseDir, { recursive: true });
  const rec = (st.steps[s.id] = { ...(st.steps[s.id] ?? {}), startedAt: now() });
  const r = spawnSync('bash', ['-c', `${PREAMBLE}\n${s.run}`], { cwd: REPO, env: { ...env, RR_CASE_DIR: caseDir, RR_CASE: caseId }, encoding: 'utf8', timeout: 25 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
  const stdout = r.stdout ?? '';
  writeFileSync(join(caseDir, s.evidence), stdout);
  if (r.stderr) writeFileSync(join(caseDir, `${s.evidence}.stderr`), r.stderr);
  Object.assign(rec, { endedAt: now(), exit: r.status ?? -1, status: r.status === 0 ? 'DONE' : 'FAILED', evidenceSha256: sha(stdout) });
  return rec.status === 'DONE';
}

export async function main(argv, env = process.env, plan = buildPlan()) {
  const a = argv; const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined; }; const has = (n) => a.includes(n);
  const out = env.RR_OUT ? resolve(env.RR_OUT) : null;
  const block = (id) => plan.cases.find((c) => c.id === id);
  const stepById = Object.fromEntries(allSteps(plan).map((s) => [s.id, s]));
  const say = (m) => process.stdout.write(`${m}\n`);

  if (has('--status')) { if (!out) { say('RR_OUT is required'); return 2; } const st = loadState(out); for (const s of allSteps(plan)) if (st.steps[s.id]) say(`${st.steps[s.id].status.padEnd(8)} ${s.id}`); return 0; }

  if (opt('--done') || opt('--fail') || opt('--retry')) {
    const id = opt('--done') ?? opt('--fail') ?? opt('--retry'); const s = stepById[id];
    if (!s) { say(`unknown step ${id}`); return 2; }
    const g = gate(env); if (!g.ok) { say(`REFUSED: ${g.reason}`); return 3; }
    const st = loadState(out);
    if (opt('--retry')) { if (st.steps[id]?.status !== 'FAILED') { say(`step ${id} is not FAILED`); return 2; } delete st.steps[id]; saveState(out, st); say(`cleared ${id}`); return 0; }
    if (s.kind !== 'manual') { say(`step ${id} is not a manual step`); return 2; }
    const note = opt('--note') ?? '';
    if (opt('--done') && s.needsRunUrl && !RUN_URL.test(note)) { say('REFUSED: --note must start with a GitHub Actions run URL (https://github.com/mshall/<repo>/actions/runs/<id>)'); return 3; }
    if (opt('--done') && note.trim().length < 5) { say('REFUSED: --note must say what was checked'); return 3; }
    const caseId = id.split('.')[0]; const dir = join(out, caseId); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, s.evidence), `${note}\n`);
    st.steps[id] = { status: opt('--done') ? 'DONE' : 'FAILED', note, endedAt: now(), evidenceSha256: sha(`${note}\n`) }; saveState(out, st);
    say(`${st.steps[id].status} ${id}`); return opt('--done') ? 0 : 1;
  }

  const rollbackId = opt('--rollback'); const cleanupId = opt('--cleanup');
  let steps; let caseId;
  if (rollbackId || cleanupId) { const c = block(rollbackId ?? cleanupId); if (!c) { say('unknown case'); return 2; } caseId = c.id; steps = rollbackId ? c.rollback : c.cleanup; }
  else if (has('--local')) { caseId = 'W'; steps = plan.window.filter((s) => s.scope === 'local' && s.kind === 'cmd' && !/RR_CASE_DIR/.test(s.run ?? '')); }
  else if (opt('--case')) { const c = block(opt('--case')); if (!c) { say(`unknown case ${opt('--case')}`); return 2; } caseId = c.id; steps = [...c.steps, ...c.cleanup.filter(() => false)]; }
  else { caseId = 'W'; steps = plan.window; }

  const bo = isBusinessOnly(env, a);
  if (bo && caseId !== 'W') {
    const c = block(caseId); const why = c && businessOnlySkip(c);
    if (why) {
      say(why);
      if (out && (has('--execute') || rollbackId || cleanupId)) { const st0 = loadState(out); st0.cases = { ...(st0.cases ?? {}), [caseId]: { status: 'SKIPPED_NO_MARKETPLACE', reason: why, at: now() } }; saveState(out, st0); }
      return 0;
    }
  }
  const execute = has('--execute') || has('--local') || !!rollbackId || !!cleanupId;
  if (!execute) {
    say(`DRY-RUN (default): ${steps.length} steps of ${caseId}; nothing is executed. Use --execute inside a granted window.`);
    for (const s of steps) say(`  ${s.id.padEnd(22)} ${s.scope.padEnd(5)} ${s.mutating ? 'WRITES-TEST' : '           '} ${s.kind === 'manual' ? 'MANUAL ' : ''}${s.title}`);
    if (bo && caseId === 'W') for (const c of plan.cases) { const why = businessOnlySkip(c); say(`  case ${c.id.padEnd(6)} ${why ? why : 'applies (no Marketplace input)'}`); }
    const miss = missingVars(steps, env); say(miss.length ? `missing environment (${miss.length}): ${miss.join(' ')}` : 'environment complete');
    return has('--strict') && miss.length ? 4 : 0;
  }
  if (!has('--local')) {
    const g = gate(env); if (!g.ok) { say(`REFUSED: ${g.reason}`); return g.code; }
  } else if (!out) { say('REFUSED: RR_OUT is required'); return 3; }
  const miss = missingVars(steps.filter((s) => has('--local') || s.scope === 'test' || s.kind === 'cmd'), env);
  if (miss.length) { say(`REFUSED: missing environment: ${miss.join(' ')}`); return 4; }
  const st = loadState(out);
  if (caseId !== 'W' && !rollbackId && !cleanupId) {
    const open = plan.window.filter((s) => st.steps[s.id]?.status !== 'DONE');
    if (open.length) { say(`REFUSED: window steps not DONE: ${open.map((s) => s.id).join(', ')} (run --window first; W.7 is opened by the window owner and recorded with --done)`); return 3; }
  }
  for (const s of steps) {
    const cur = st.steps[s.id];
    if (cur?.status === 'DONE') { say(`skip   ${s.id} (DONE ${cur.endedAt})`); continue; }
    if (cur?.status === 'FAILED') { say(`STOP   ${s.id} FAILED earlier (exit ${cur.exit ?? 'n/a'}); look at ${join(out, caseId)}, then --retry ${s.id} or --rollback ${caseId}`); return 1; }
    if (s.kind === 'manual') {
      const ai = s.autoDoneIf; if (ai && st.steps[ai.step]?.status === 'DONE') {
        const f = join(out, ai.step.split('.')[0], stepById[ai.step].evidence);
        if (existsSync(f) && readFileSync(f, 'utf8').includes(ai.contains)) { st.steps[s.id] = { status: 'DONE', note: `auto: ${ai.contains}`, endedAt: now() }; saveState(out, st); say(`auto   ${s.id} (${ai.contains})`); continue; }
      }
      say(`WAIT   ${s.id}: ${s.title}\n       ${s.instruction}`); saveState(out, st); return 10;
    }
    say(`run    ${s.id}${s.mutating ? ' [WRITES TEST]' : ''}: ${s.title}`);
    const ok = runStep(s, caseId, env, out, st); saveState(out, st);
    if (!ok) { say(`FAILED ${s.id} (exit ${st.steps[s.id].exit}); evidence in ${join(out, caseId)}; nothing was retried. Next: inspect, then --rollback ${caseId}${caseId === 'W' ? '' : ` and --cleanup ${caseId}`}`); return 1; }
  }
  say(`done   ${caseId}: all ${steps.length} steps DONE or skipped`); return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`rr-window: ${e.message}`); process.exit(1); });
