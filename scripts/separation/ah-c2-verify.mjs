#!/usr/bin/env node
// AH-C2 closure verifier, criterion 15 (independent verification). Skeleton built by W644 from the W639 design
// (`_docs/separation/AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 5). FIXTURE_TESTED only; nothing is VERIFIED.
//
// Offline and read-only: inputs are JSON files (manifest, evidence files, review records, remote heads). No network,
// no AWS, no database, no process spawn, nothing is written; the report goes to stdout. Fail closed: anything the
// tool cannot prove is not MET, and a manifest it cannot validate is INVALID_MANIFEST (exit 2).
//
// This is a sibling of launch-gates/launch-eval.mjs (that directory is guarded and untouched). The few rules reused
// from it (skipped counts as failure, mock-only is blocked, evidence bound to candidate SHAs, expiry) are copied, and
// the reviewer rule is strengthened: identity AND family AND session, not a string compare of two names.
//
// Row state is COMPUTED (MET | NOT_MET | BLOCKED | STALE | NOT_RUN); a typed status key in the manifest is invalid.
// Criterion 15 can never be MET: its best result is ELIGIBLE_FOR_FOUNDER_SIGNATURE and only the founder signs.
//
// Usage: node ah-c2-verify.mjs [--manifest path] [--reviews file.json] [--remote-heads file.json] [--registration-chain file.json] [--c14-recheck inputs.json] [--now ISO]
//                              [--json | --quiet] | --self-test
// Exit: 0 ELIGIBLE_FOR_FOUNDER_SIGNATURE, 1 NO_GO, 2 INVALID_MANIFEST or bad input.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EVIDENCE_CLASSES, validateEvidenceClass } from './ah-c2-evidence-class.mjs';
import { clinicDescendantAccepted } from './ah-c2-registration-chain.mjs';
import { checkProvenance } from './ah-c2-record-provenance.mjs';
import { c14ClassifierErrors } from './c14-classifier-evidence.mjs';
import { makeRecheck } from './c14-recheck.mjs';

export { validateEvidenceClass };

export const TOOL_VERSION = 'ah-c2-verify/0.1.0-skeleton';
export const VERDICT_ELIGIBLE = 'ELIGIBLE_FOR_FOUNDER_SIGNATURE';
export const VERDICT_NO_GO = 'NO_GO';
export const VERDICT_INVALID = 'INVALID_MANIFEST';
export const CRITERIA = Array.from({ length: 15 }, (_, i) => i + 1);
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const RANK = { MET: 0, NOT_RUN: 1, STALE: 2, BLOCKED: 3, NOT_MET: 4 }; // worst wins
const FORBIDDEN_ROW_KEYS = ['status', 'state', 'declared', 'result', 'met', 'verdict', 'computed'];
const ROW_KEYS = new Set(['id', 'title', 'risk', 'planState', 'knownGap', 'evidenceSource', 'threshold', 'requiredEvidenceKinds',
  'allowedEnvironments', 'applicableRepos', 'authors', 'rowAuthor', 'docEditors', 'verifierRequirement', 'reducedIndependence',
  'evidence', 'verifiers', 'blocker', 'founderGate']);
const MANIFEST_KEYS = new Set(['schemaVersion', 'tool', 'description', 'policy', 'candidate', 'rows', 'c15Prerequisites']);
const OPS = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b };
// Rows whose evidence must carry an evidenceClass (C9 ledger and C10 identity, loopback restore, Q-476 / ruling R7). A hand-written
// unclassed record is refused there; on every other row a class is optional but, when present, must validate.
const CLASS_REQUIRED_ROWS = new Set([9, 10]);
// Q-901 (open definition D-b, class A): criterion 7 accepts only a tool-written, unclassed, MEASURED, LOCAL record; a
// FIXTURE_TESTED entry may only supplement. Fixed messages only: nothing from the record is ever echoed.
export const C07_ROW = 7;
export const C07_MESSAGES = Object.freeze({
  C07_ENV_NOT_LOCAL: 'row 7 accepts only LOCAL scratch evidence (open definition D-b)',
  C07_CLASS_NOT_ALLOWED: 'row 7 evidence is the unclassed record: no evidenceClass key is allowed (open definition D-b)',
  C07_PROVENANCE_MISSING: 'row 7 evidence must be tool-written: provenance block missing',
  C07_PROVENANCE_MALFORMED: 'row 7 evidence provenance block is malformed or odd-typed',
  C07_PROVENANCE_DIGEST_MISMATCH: 'row 7 evidence was edited after the tool stamped it (body digest differs)',
  C07_RESTORED_DUMP: 'row 7 scratch evidence must not come from a restored dump',
  C07_TEST_OR_LIVE_CONTACT: 'row 7 scratch evidence must have no TEST or LIVE contact',
  C07_SCRATCH_NOT_FRESH: 'row 7 scratch database must be fresh and empty per run',
  C07_TOO_FEW_RUNS: 'row 7 needs at least 3 runs on each of the 4 databases',
  C07_RECORD_TOO_COMPLEX: 'row 7 evidence record is nested too deeply or is too large to canonicalise (limit 64 levels, 50000 values); it cannot be checked',
  C07_NO_TOOL_WRITTEN_MEASURED_RECORD: 'row 7 needs at least one tool-written MEASURED LOCAL record; FIXTURE_TESTED may only supplement',
});
// SEP-N7-H0 Option 2 (founder decision, 31 Dec 2026): N7 (old login role retirement) is no longer a C02 blocker or an H0
// prerequisite; it is a mandatory C15 final-closure prerequisite, enforced HERE (code), not by manifest text alone. The check
// list and the evidence class are pinned in code so a manifest edit cannot shrink them. Verdict stays NO_GO and criterion 15
// becomes BLOCKED with N7_PREREQUISITE_UNMET unless a valid, head-bound, independently verified N7 record is present.
export const N7_ID = 'N7';
export const N7_UNMET = 'N7_PREREQUISITE_UNMET';
export const N7_REQUIRED_CHECKS = Object.freeze(['revocationExecuted', 'legacyRoleCannotAuthenticate', 'independentServicesOperational',
  'noUnauthorizedCrossDatabaseAccess', 'rollbackPrepared', 'runtimeEvidenceRecorded', 'dependenciesVerifiedBeforeRevocation']);
export const N7_EVIDENCE_CLASS = 'TEST_RUNTIME_VERIFIED';
// Pinned in code: N7 is bound to ALL four candidate repos (a manifest cannot narrow it) and keeps its full requirement text.
export const N7_APPLICABLE_REPOS = Object.freeze(['backend-components', 'clinic', 'marketplace', 'provider-services']);
export const N7_MIN_REQUIREMENTS = 7;
const N7_ENTRY_KEYS = new Set(['id', 'title', 'decision', 'requirements', 'requiredChecks', 'requiredEvidenceKinds', 'allowedEnvironments',
  'requiredEvidenceClass', 'applicableRepos', 'evidence']);
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isSameSet = (a, b) => a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Risk floors the manifest may not weaken (V22: risk 3 needs 2 independent verifiers with a different family,
// risk 4 needs 2 qualified verifiers both of a different family).
export function floorFor(risk) {
  if (risk >= 4) return { minVerifiers: 2, minForeignFamily: 2 };
  if (risk === 3) return { minVerifiers: 2, minForeignFamily: 1 };
  return { minVerifiers: 1, minForeignFamily: 0 };
}

// ---------------------------------------------------------------- validation (fail closed)
export function validateManifest(m) {
  const errs = [];
  if (!isObj(m)) return ['manifest must be an object'];
  if (m.schemaVersion !== 1) errs.push('schemaVersion must be 1');
  const p = m.policy;
  if (!isObj(p)) errs.push('policy missing');
  else {
    if (!(Number.isFinite(p.maxEvidenceAgeHours) && p.maxEvidenceAgeHours > 0)) errs.push('policy.maxEvidenceAgeHours must be a positive number');
    if (!Array.isArray(p.families) || p.families.length === 0) errs.push('policy.families must be a non-empty array');
    else for (const f of p.families) {
      if (!isObj(f) || !isStr(f.family) || !Array.isArray(f.prefixes) || f.prefixes.length === 0 || typeof f.reviewerEligible !== 'boolean') errs.push('policy.families entry malformed');
    }
    if (!isStr(p.trustedReviewSource)) errs.push('policy.trustedReviewSource missing');
  }
  const repos = m.candidate?.repos;
  if (!isObj(repos) || Object.keys(repos).length === 0) errs.push('candidate.repos must be a non-empty object');
  else for (const [r, v] of Object.entries(repos)) {
    if (!isObj(v) || !(v.sha === null || HEX40.test(v.sha ?? ''))) errs.push(`candidate.repos.${r}.sha must be null or 40 hex`);
  }
  for (const k of Object.keys(m)) if (!MANIFEST_KEYS.has(k)) errs.push(`unknown manifest key "${k}"`);
  errs.push(...validateC15Prerequisites(m.c15Prerequisites, repos));
  if (!Array.isArray(m.rows)) { errs.push('rows must be an array'); return errs; }
  if (m.rows.length !== 15) errs.push(`rows must have exactly 15 entries, found ${m.rows.length}`);
  const seen = new Set();
  for (const row of m.rows) {
    const at = `row ${row?.id}`;
    if (!isObj(row)) { errs.push('row must be an object'); continue; }
    for (const k of Object.keys(row)) {
      if (FORBIDDEN_ROW_KEYS.includes(k)) errs.push(`${at}: key "${k}" is forbidden, status is computed never typed`);
      else if (!ROW_KEYS.has(k)) errs.push(`${at}: unknown key "${k}"`);
    }
    if (!Number.isInteger(row.id) || row.id < 1 || row.id > 15) errs.push(`${at}: id must be an integer 1..15`);
    else if (seen.has(row.id)) errs.push(`${at}: duplicate id`);
    else seen.add(row.id);
    if (!isStr(row.title)) errs.push(`${at}: title missing`);
    if (!Number.isInteger(row.risk) || row.risk < 1 || row.risk > 4) errs.push(`${at}: risk must be 1..4`);
    const t = row.threshold;
    if (!isObj(t) || !isStr(t.text) || !Array.isArray(t.checks) || t.checks.length === 0) errs.push(`${at}: threshold needs text and checks`);
    else for (const c of t.checks) {
      if (!isObj(c) || !isStr(c.metric) || !(c.op in OPS) || !Number.isFinite(c.value)) errs.push(`${at}: threshold check malformed`);
    }
    for (const k of ['requiredEvidenceKinds', 'allowedEnvironments', 'applicableRepos']) {
      if (!Array.isArray(row[k]) || row[k].length === 0 || !row[k].every(isStr)) errs.push(`${at}: ${k} must be a non-empty string array`);
    }
    if (Array.isArray(row.applicableRepos) && isObj(repos)) for (const r of row.applicableRepos) if (!(r in repos)) errs.push(`${at}: applicableRepos names unknown repo ${r}`);
    if (!Array.isArray(row.authors) || !row.authors.every((a) => isObj(a) && isStr(a.agent) && (a.session === null || isStr(a.session)))) errs.push(`${at}: authors malformed`);
    if (!isStr(row.rowAuthor)) errs.push(`${at}: rowAuthor missing`);
    if (!Array.isArray(row.docEditors) || !row.docEditors.every(isStr)) errs.push(`${at}: docEditors must be a string array`);
    const vr = row.verifierRequirement;
    if (!isObj(vr) || !Number.isInteger(vr.minVerifiers) || !Number.isInteger(vr.minForeignFamily)) errs.push(`${at}: verifierRequirement malformed`);
    else if (Number.isInteger(row.risk)) {
      const f = floorFor(row.risk);
      if (vr.minVerifiers < f.minVerifiers || vr.minForeignFamily < f.minForeignFamily) errs.push(`${at}: verifierRequirement is below the risk ${row.risk} floor`);
    }
    if (typeof row.reducedIndependence !== 'boolean') errs.push(`${at}: reducedIndependence must be boolean`);
    if (typeof row.founderGate !== 'boolean') errs.push(`${at}: founderGate must be boolean`);
    if (!Array.isArray(row.evidence)) errs.push(`${at}: evidence must be an array`);
    else for (const e of row.evidence) {
      if (!isObj(e) || !isStr(e.file) || !HEX64.test(e.sha256 ?? '')) { errs.push(`${at}: evidence ref needs file and 64 hex sha256`); continue; }
      if (isAbsolute(e.file) || e.file.split(/[\\/]/).includes('..')) errs.push(`${at}: evidence path must be relative and inside the manifest directory`);
    }
    if (!Array.isArray(row.verifiers) || !row.verifiers.every((v) => isObj(v) && isStr(v.agent) && isStr(v.session))) errs.push(`${at}: verifiers malformed`);
  }
  for (const id of CRITERIA) if (!seen.has(id)) errs.push(`criterion ${id} has no row`);
  // N7 left row 2 as a blocker (SEP-N7-H0 Option 2): row 2 must keep naming it in knownGap, never silently drop the requirement.
  const r2 = m.rows.find((r) => isObj(r) && r.id === 2);
  if (r2 && !(isStr(r2.knownGap) && /N7/.test(r2.knownGap) && /C15/.test(r2.knownGap))) errs.push('row 2: knownGap must keep naming N7 and its C15 prerequisite (N7 is mandatory, never dropped)');
  return errs;
}

// c15Prerequisites: exactly one entry, id N7, with the code-pinned checks, class and kind. Fail closed: a manifest without it is INVALID.
export function validateC15Prerequisites(list, repos) {
  const errs = [];
  if (!Array.isArray(list) || list.length !== 1) return ['c15Prerequisites must be an array with exactly one entry (N7)'];
  const e = list[0];
  if (!isObj(e)) return ['c15Prerequisites entry must be an object'];
  for (const k of Object.keys(e)) if (!N7_ENTRY_KEYS.has(k)) errs.push(`c15Prerequisites.N7: unknown key "${k}"`);
  if (e.id !== N7_ID) errs.push(`c15Prerequisites entry id must be ${N7_ID}`);
  if (!isStr(e.title)) errs.push('c15Prerequisites.N7: title missing');
  if (!isStr(e.decision)) errs.push('c15Prerequisites.N7: decision missing');
  if (!Array.isArray(e.requirements) || e.requirements.length < N7_MIN_REQUIREMENTS || !e.requirements.every(isStr)) errs.push(`c15Prerequisites.N7: requirements must be a string array of at least ${N7_MIN_REQUIREMENTS} entries (the decision text is not shortened)`);
  if (!Array.isArray(e.requiredChecks) || e.requiredChecks.length !== N7_REQUIRED_CHECKS.length || !N7_REQUIRED_CHECKS.every((c) => e.requiredChecks.includes(c))) errs.push(`c15Prerequisites.N7: requiredChecks must be exactly ${N7_REQUIRED_CHECKS.join(', ')}`);
  if (!Array.isArray(e.requiredEvidenceKinds) || e.requiredEvidenceKinds.length !== 1 || e.requiredEvidenceKinds[0] !== 'MEASURED') errs.push('c15Prerequisites.N7: requiredEvidenceKinds must be [MEASURED]');
  if (!Array.isArray(e.allowedEnvironments) || e.allowedEnvironments.length !== 1 || e.allowedEnvironments[0] !== 'TEST') errs.push('c15Prerequisites.N7: allowedEnvironments must be [TEST]');
  if (e.requiredEvidenceClass !== N7_EVIDENCE_CLASS) errs.push(`c15Prerequisites.N7: requiredEvidenceClass must be ${N7_EVIDENCE_CLASS}`);
  if (/*mut:n7Repos:begin*/ !Array.isArray(e.applicableRepos) || !isSameSet(e.applicableRepos, N7_APPLICABLE_REPOS) /*mut:n7Repos:end*/) errs.push(`c15Prerequisites.N7: applicableRepos must be exactly ${N7_APPLICABLE_REPOS.join(', ')}`);
  else if (isObj(repos)) for (const r of e.applicableRepos) if (!(r in repos)) errs.push(`c15Prerequisites.N7: applicableRepos names unknown repo ${r}`);
  if (!Array.isArray(e.evidence) || e.evidence.length > 1) errs.push('c15Prerequisites.N7: evidence must be an array of at most one reference');
  else for (const r of e.evidence) {
    if (!isObj(r) || !isStr(r.file) || !HEX64.test(r.sha256 ?? '')) errs.push('c15Prerequisites.N7: evidence ref needs file and 64 hex sha256');
    else if (isAbsolute(r.file) || r.file.split(/[\\/]/).includes('..')) errs.push('c15Prerequisites.N7: evidence path must be relative and inside the manifest directory');
  }
  return errs;
}

// ---------------------------------------------------------------- family and independence helpers
export function familyOf(agent, policy) {
  for (const f of policy.families) {
    if (f.prefixes.some((pre) => agent === pre || agent.startsWith(`${pre}-`))) return f;
  }
  return null;
}

function latestRecord(reviews, row, v, repo) {
  const mine = reviews.filter((r) => r && r.criterion === row.id && r['review-reviewer'] === v.agent && r['review-session'] === v.session && r['review-repo'] === repo);
  let best = null;
  for (const r of mine) if (best === null || String(r.at) >= String(best.at)) best = r; // latest wins, later position breaks a tie
  return best;
}

// One MEASURED item of row 7 against the D-b clauses: null state when it is a tool-written, unclassed, LOCAL record.
export function checkC07Item(ev) {
  if (ev.environment !== 'LOCAL') return { state: 'NOT_MET', code: 'C07_ENV_NOT_LOCAL' };
  if (Object.hasOwn(ev, 'evidenceClass')) return { state: 'NOT_MET', code: 'C07_CLASS_NOT_ALLOWED' };
  return checkProvenance(ev);
}

// ---------------------------------------------------------------- one criterion
export function evaluateRow(row, ctx) {
  const out = { id: row.id, title: row.title, planState: row.planState ?? null, state: 'MET', reasons: [] };
  const add = (state, code, message) => {
    if (RANK[state] > RANK[out.state]) out.state = state;
    out.reasons.push({ code, message });
  };
  const { candidate, policy, now } = ctx;

  if (row.evidence.length === 0) {
    add('NOT_RUN', 'NO_EVIDENCE', row.planState === 'NO_EVIDENCE' ? 'no evidence of the criterion itself' : 'no evidence file in the manifest');
    return out;
  }
  if (isStr(row.blocker)) add('BLOCKED', 'BLOCKER_RECORDED', `blocker recorded: ${row.blocker}`);

  // ---- evidence items
  let c07Measured = false; // a MEASURED item was seen on row 7: each is judged by the D-b clauses below
  for (const ref of row.evidence) {
    const raw = ctx.readEvidence(ref.file);
    if (raw === null || raw === undefined) { /*mut:evidenceMissing:begin*/ add('NOT_RUN', 'EVIDENCE_FILE_MISSING', `${ref.file} not found`); /*mut:evidenceMissing:end*/ continue; }
    if (/*mut:hashMismatch:begin*/ sha256Hex(raw) !== ref.sha256 /*mut:hashMismatch:end*/) { add('NOT_MET', 'HASH_MISMATCH', `${ref.file} does not hash to the manifest value`); continue; }
    let ev;
    try { ev = JSON.parse(String(raw)); } catch { /*mut:evidenceUnreadable:begin*/ add('NOT_MET', 'EVIDENCE_UNREADABLE', `${ref.file} is not JSON`); /*mut:evidenceUnreadable:end*/ continue; }
    if (!isObj(ev) || ev.criterion !== row.id) { add('NOT_MET', 'WRONG_CRITERION', `${ref.file} is not evidence of criterion ${row.id}`); continue; }

    if (row.id === C07_ROW && ev.kind === 'MEASURED') {
      const item = checkC07Item(ev);
      c07Measured = true;
      if (item.state !== null) add(item.state, item.code, C07_MESSAGES[item.code]);
    } else if (row.id === C07_ROW && ev.environment !== 'LOCAL') add('NOT_MET', 'C07_ENV_NOT_LOCAL', C07_MESSAGES.C07_ENV_NOT_LOCAL); // a supplement is LOCAL too
    if (ev.mockOnly === true || ev.kind === 'MOCK') /*mut:mockOnly:begin*/ add('BLOCKED', 'MOCK_ONLY', 'mock-only evidence cannot support a real-world claim'); /*mut:mockOnly:end*/
    else if (!row.requiredEvidenceKinds.includes(ev.kind)) add('BLOCKED', 'KIND_NOT_ACCEPTED', `evidence kind not accepted (needs ${row.requiredEvidenceKinds.join('|')})`);
    if (!row.allowedEnvironments.includes(ev.environment)) add('NOT_MET', 'ENV_NOT_ALLOWED', `environment not allowed (${row.allowedEnvironments.join('|')})`);
    // evidence class (shared table, one module): required on rows 9 and 10, validated wherever present
    if (CLASS_REQUIRED_ROWS.has(row.id) && !Object.hasOwn(ev, 'evidenceClass')) add('NOT_MET', 'EVIDENCE_CLASS_MISSING', `row ${row.id} evidence needs an evidenceClass (${Object.keys(EVIDENCE_CLASSES).join('|')}); a hand-written unclassed record is refused`);
    else {
      const classErrs = validateEvidenceClass(ev);
      if (classErrs.length > 0) add('NOT_MET', 'EVIDENCE_CLASS_INVALID', classErrs.join('; '));
      else if (Object.hasOwn(ev, 'evidenceClass') && !EVIDENCE_CLASSES[ev.evidenceClass].criterionEvidence) add('NOT_MET', 'EVIDENCE_CLASS_NOT_CRITERION', `evidenceClass ${ev.evidenceClass} is never criterion evidence`);
    }
    if (!Number.isInteger(ev.skipped) || ev.skipped < 0) add('NOT_MET', 'SKIPPED_UNKNOWN', 'skipped count missing');
    else if (/*mut:skipped:begin*/ ev.skipped > 0 /*mut:skipped:end*/) add('NOT_MET', 'SKIPPED', `${ev.skipped} skipped step(s); skipped evidence does not count`);
    if (!isStr(ev.command)) add('NOT_MET', 'NO_COMMAND', 'evidence names no command');
    if (!isStr(ev.expected) || ev.expected !== ev.actual) add('NOT_MET', 'ACTUAL_DIFFERS', 'actual result differs from expected');

    // threshold re-derived from the measured numbers, never from a declared pass
    for (const c of row.threshold.checks) {
      const v = isObj(ev.measured) ? ev.measured[c.metric] : undefined;
      if (typeof v !== 'number' || !Number.isFinite(v)) add('NOT_MET', 'MEASURED_MISSING', `metric ${c.metric} missing`);
      else if (!OPS[c.op](v, c.value)) add('NOT_MET', 'THRESHOLD_NOT_MET', `${c.metric} ${v} fails ${c.op} ${c.value}`);
    }

    if (row.id === 14) for (const m of c14ClassifierErrors(ev)) add('NOT_MET', 'C14_CLASSIFIER_INCOMPLETE', m); // D7b: the classifier result must be in the record, consistent
    if (row.id === 14) { // H3: the classifier is re-run at verify time; no recheck function, a throw or any mismatch is NOT_MET (never skipped)
      let errs; try { errs = typeof ctx.c14Recheck === 'function' ? ctx.c14Recheck(ev, { candidate, remoteHeads: ctx.remoteHeads }) : ['recheck: not configured (pass --c14-recheck)']; } catch { errs = ['recheck: threw']; }
      if (!Array.isArray(errs)) errs = ['recheck: returned no result'];
      for (const m of errs) add('NOT_MET', 'C14_RECHECK_MISMATCH', m);
    }

    // heads: evidence against candidate, then candidate against the current remote heads
    for (const repo of row.applicableRepos) {
      const want = candidate.repos[repo]?.sha ?? null;
      const have = isObj(ev.shaSet) ? ev.shaSet[repo] : undefined;
      if (!want) add('STALE', 'CANDIDATE_HEAD_UNSET', `candidate head for ${repo} is not fixed`);
      else if (!have) add('STALE', 'STALE_HEAD', `evidence has no sha for ${repo}`);
      else if (/*mut:staleHead:begin*/ have !== want /*mut:staleHead:end*/) add('STALE', 'STALE_HEAD', `evidence sha for ${repo} differs from the candidate`);
      if (ctx.remoteHeads === null || ctx.remoteHeads === undefined || !ctx.remoteHeads[repo]) add('STALE', 'REMOTE_HEAD_UNCHECKED', `no current remote head supplied for ${repo}; offline tool cannot prove it has not moved`);
      else if (/*mut:movedRemote:begin*/ want && ctx.remoteHeads[repo] !== want /*mut:movedRemote:end*/) {
        // R1 (Q-476): only the Clinic head may be a registration-only descendant of the candidate, proved by a chain file.
        // The three other repos and STALE_HEAD stay strict equality.
        const desc = repo === 'clinic' && ctx.registrationChain
          ? clinicDescendantAccepted({ chain: ctx.registrationChain, candidateSha: want, remoteHead: ctx.remoteHeads[repo], manifest: ctx.manifest })
          : { ok: false, message: '' };
        if (!desc.ok) add('STALE', 'MOVED_REMOTE', `remote head of ${repo} moved after the candidate was fixed${desc.message ? ` (registration chain refused: ${desc.message})` : ''}`);
      }
    }

    // time (the clock is injected, no real waiting)
    const executed = Date.parse(ev.executedAtUtc);
    const until = Date.parse(ev.validUntilUtc);
    if (Number.isNaN(executed) || Number.isNaN(until)) add('NOT_MET', 'BAD_TIMESTAMP', 'executedAtUtc or validUntilUtc unreadable');
    else {
      if (executed > now.getTime()) add('NOT_MET', 'FUTURE_TIMESTAMP', 'evidence timestamp is in the future');
      if (/*mut:expired:begin*/ until <= now.getTime() || (now.getTime() - executed) / 3_600_000 > policy.maxEvidenceAgeHours /*mut:expired:end*/) add('STALE', 'EXPIRED', `evidence expired or older than ${policy.maxEvidenceAgeHours}h`);
    }
  }

  if (row.id === C07_ROW && !c07Measured) add('NOT_MET', 'C07_NO_TOOL_WRITTEN_MEASURED_RECORD', C07_MESSAGES.C07_NO_TOOL_WRITTEN_MEASURED_RECORD);

  // ---- independence
  if (row.authors.length === 0) add('BLOCKED', 'NO_AUTHORS', 'no author recorded, independence cannot be judged');
  const authorAgents = new Set([...row.authors.map((a) => a.agent), row.rowAuthor, ...row.docEditors]);
  const authorSessions = new Set(row.authors.map((a) => a.session).filter(Boolean));
  const authorFamilies = new Set();
  for (const a of row.authors) {
    const f = familyOf(a.agent, policy);
    if (f === null) add('BLOCKED', 'UNKNOWN_FAMILY', `author ${a.agent} has no family`); else authorFamilies.add(f.family);
  }
  if (/*mut:reducedIndependence:begin*/ row.reducedIndependence /*mut:reducedIndependence:end*/) add('NOT_MET', 'REDUCED_INDEPENDENCE', 'reduced independence is a lower rung and never closes a criterion alone');

  if (row.verifiers.length === 0) { add('NOT_RUN', 'NO_VERIFIER', 'no verifier recorded'); return out; }
  const qualifying = [];
  for (const v of row.verifiers) {
    const fam = familyOf(v.agent, policy);
    if (fam === null) { add('BLOCKED', 'UNKNOWN_FAMILY', `verifier ${v.agent} has no family`); continue; }
    if (!fam.reviewerEligible) { add('NOT_MET', 'VERIFIER_NOT_ELIGIBLE', `${v.agent} (${fam.family}) is never a reviewer of record`); continue; }
    if (/*mut:selfApproval:begin*/ authorAgents.has(v.agent) /*mut:selfApproval:end*/) { add('NOT_MET', 'SELF_APPROVAL', `${v.agent} authored or edited this criterion`); continue; }
    if (authorSessions.has(v.session)) { add('NOT_MET', 'SAME_SESSION_AS_AUTHOR', `${v.agent} shares a session with an author`); continue; }
    qualifying.push({ v, family: fam.family });
  }
  const seenSessions = new Set();
  const seenAgents = new Set();
  const distinct = [];
  for (const q of qualifying) {
    if (/*mut:sameSession:begin*/ seenSessions.has(q.v.session) || seenAgents.has(q.v.agent) /*mut:sameSession:end*/) {
      add('NOT_MET', 'SAME_SESSION', `${q.v.agent} repeats a session or identity already counted; aliases of one session count once`);
      continue;
    }
    seenSessions.add(q.v.session);
    seenAgents.add(q.v.agent);
    distinct.push(q);
  }
  const foreign = distinct.filter((q) => !authorFamilies.has(q.family));
  // Reduced independence is DERIVED from the data (a counted verifier of the same model family as an author), never
  // trusted from a typed manifest boolean. Informational at risk 1 to 2 (floor minForeignFamily 0): it does not change the
  // state by itself, but the row is labelled; at risk 3 to 4 the SAME_FAMILY floor already blocks the shortfall.
  const sameFamily = distinct.filter((q) => authorFamilies.has(q.family));
  if (/*mut:derivedReduced:begin*/ sameFamily.length > 0 /*mut:derivedReduced:end*/) {
    out.reducedIndependenceDerived = true;
    out.reasons.push({ code: 'SAME_FAMILY_REDUCED_INDEPENDENCE', message: `${sameFamily.map((q) => q.v.agent).join(', ')} share a model family with an author; independence is reduced (derived, not typed)` });
  }
  const req = row.verifierRequirement;
  if (distinct.length < req.minVerifiers) add('NOT_MET', 'TOO_FEW_VERIFIERS', `${distinct.length} qualifying verifier(s), need ${req.minVerifiers}`);
  if (/*mut:sameFamily:begin*/ foreign.length < req.minForeignFamily /*mut:sameFamily:end*/) add('NOT_MET', 'SAME_FAMILY', `${foreign.length} verifier(s) of a family different from every author, need ${req.minForeignFamily}`);

  // ---- review records: from the trusted base, bound to the exact candidate head, latest per reviewer decides
  for (const q of distinct) {
    for (const repo of row.applicableRepos) {
      const rec = latestRecord(ctx.reviews, row, q.v, repo);
      if (/*mut:noReview:begin*/ !rec /*mut:noReview:end*/) { add('BLOCKED', 'NO_REVIEW_RECORD', `no review record of ${q.v.agent} for ${repo}`); continue; }
      if (rec.source !== policy.trustedReviewSource) add('BLOCKED', 'UNTRUSTED_REVIEW_SOURCE', `review record of ${q.v.agent} is not from ${policy.trustedReviewSource}`);
      if (rec['review-verdict'] !== 'APPROVE') add('NOT_MET', 'REVIEW_NOT_APPROVED', `latest review of ${q.v.agent} for ${repo} is ${rec['review-verdict']}`);
      const want = candidate.repos[repo]?.sha ?? null;
      if (/*mut:oldReviewHead:begin*/ !want || rec['review-head'] !== want /*mut:oldReviewHead:end*/) add('STALE', 'OLD_REVIEW_HEAD', `review of ${q.v.agent} for ${repo} is bound to another head`);
    }
  }
  if (out.state === 'MET') out.reasons.push({ code: 'CURRENT_MET', message: 'evidence current, verifiers independent, review records bound to the candidate head' });
  return out;
}

// ---------------------------------------------------------------- C15 prerequisite N7 (SEP-N7-H0 Option 2)
// A valid N7 record: tool-class MEASURED TEST_RUNTIME_VERIFIED evidence, every required check exactly true, bound to the candidate
// heads, fresh, executed by one agent and verified by a different agent+session of a reviewer-eligible family other than the
// executor's and not an author of C02, with an APPROVE review record from the trusted base bound to the same heads.
export function evaluateN7Prerequisite(pr, ctx, c02) {
  const out = { id: N7_ID, state: 'MET', reasons: [] };
  const bad = (code, message) => { out.state = N7_UNMET; out.reasons.push({ code, message }); };
  const { candidate, policy, now } = ctx;
  if (!c02 || c02.state !== 'MET') bad('N7_C02_NOT_MET', 'C02 must itself be MET on its own credential-isolation evidence (N7 never substitutes for it)');
  if (pr.evidence.length === 0) { bad('N7_RECORD_MISSING', 'no N7 evidence record in the manifest'); return out; }
  const ref = pr.evidence[0];
  const raw = ctx.readEvidence(ref.file);
  if (raw === null || raw === undefined) { bad('N7_RECORD_MISSING', `${ref.file} not found`); return out; }
  if (sha256Hex(raw) !== ref.sha256) { bad('N7_HASH_MISMATCH', `${ref.file} does not hash to the manifest value`); return out; }
  let ev;
  try { ev = JSON.parse(String(raw)); } catch { bad('N7_RECORD_UNREADABLE', `${ref.file} is not JSON`); return out; }
  if (!isObj(ev) || ev.prerequisite !== N7_ID) { bad('N7_WRONG_RECORD', `${ref.file} is not an N7 record`); return out; }
  if (!pr.requiredEvidenceKinds.includes(ev.kind) || ev.mockOnly === true) bad('N7_KIND_NOT_ACCEPTED', 'N7 needs MEASURED, not mock, evidence');
  if (!pr.allowedEnvironments.includes(ev.environment)) bad('N7_ENV_NOT_ALLOWED', `environment not allowed (${pr.allowedEnvironments.join('|')})`);
  const classErrs = validateEvidenceClass(ev);
  if (classErrs.length > 0 || ev.evidenceClass !== pr.requiredEvidenceClass) bad('N7_EVIDENCE_CLASS', `N7 needs a valid ${pr.requiredEvidenceClass} record${classErrs.length ? `: ${classErrs.join('; ')}` : ''}`);
  if (!Number.isInteger(ev.skipped) || ev.skipped !== 0) bad('N7_SKIPPED', 'skipped count missing or above 0');
  if (!isStr(ev.command)) bad('N7_NO_COMMAND', 'N7 record names no command');
  if (!isStr(ev.expected) || ev.expected !== ev.actual) bad('N7_ACTUAL_DIFFERS', 'actual result differs from expected');
  // every required check is the literal boolean true (a flipped, missing, partial or truthy-string field is refused)
  for (const c of N7_REQUIRED_CHECKS) {
    if (/*mut:n7Checks:begin*/ !isObj(ev.checks) || ev.checks[c] !== true /*mut:n7Checks:end*/) bad('N7_CHECK_NOT_TRUE', `N7 check ${c} is not true`);
  }
  // heads
  for (const repo of N7_APPLICABLE_REPOS) {
    const want = candidate.repos[repo]?.sha ?? null;
    const have = isObj(ev.shaSet) ? ev.shaSet[repo] : undefined;
    if (!want) bad('N7_CANDIDATE_HEAD_UNSET', `candidate head for ${repo} is not fixed`);
    else if (/*mut:n7Head:begin*/ have !== want /*mut:n7Head:end*/) bad('N7_STALE_HEAD', `N7 record sha for ${repo} differs from the candidate`);
  }
  // time
  const executed = Date.parse(ev.executedAtUtc);
  const until = Date.parse(ev.validUntilUtc);
  if (Number.isNaN(executed) || Number.isNaN(until)) bad('N7_BAD_TIMESTAMP', 'executedAtUtc or validUntilUtc unreadable');
  else {
    if (executed > now.getTime()) bad('N7_FUTURE_TIMESTAMP', 'N7 record timestamp is in the future');
    if (/*mut:n7Expired:begin*/ until <= now.getTime() || (now.getTime() - executed) / 3_600_000 > policy.maxEvidenceAgeHours /*mut:n7Expired:end*/) bad('N7_EXPIRED', `N7 record expired or older than ${policy.maxEvidenceAgeHours}h`);
  }
  // independence
  const ex = ev.executedBy;
  const vf = ev.verifiedBy;
  if (!isObj(ex) || !isStr(ex.agent) || !isStr(ex.session) || !isObj(vf) || !isStr(vf.agent) || !isStr(vf.session)) { bad('N7_NO_INDEPENDENT_VERIFIER', 'N7 record needs executedBy and verifiedBy (agent and session)'); return out; }
  const vfam = familyOf(vf.agent, policy);
  const efam = familyOf(ex.agent, policy);
  const c02Row = ctx.manifest.rows.find((r) => r.id === 2);
  const c02Agents = new Set([...c02Row.authors.map((a) => a.agent), c02Row.rowAuthor, ...c02Row.docEditors]);
  const c02Sessions = new Set(c02Row.authors.map((a) => a.session).filter(Boolean));
  if (/*mut:n7Verifier:begin*/ vfam === null || !vfam.reviewerEligible || vf.agent === ex.agent || vf.session === ex.session || efam === null || efam.family === vfam.family || c02Agents.has(vf.agent) || c02Sessions.has(vf.session) /*mut:n7Verifier:end*/) bad('N7_NO_INDEPENDENT_VERIFIER', 'N7 verifier must be reviewer-eligible, a different agent, session and family from the executor, and not an author of C02');
  else {
    for (const repo of N7_APPLICABLE_REPOS) {
      const rec = latestRecord(ctx.reviews, { id: N7_ID }, vf, repo);
      const want = candidate.repos[repo]?.sha ?? null;
      if (!rec) bad('N7_NO_REVIEW_RECORD', `no N7 review record of ${vf.agent} for ${repo}`);
      else if (rec.source !== policy.trustedReviewSource || rec['review-verdict'] !== 'APPROVE' || !want || rec['review-head'] !== want) bad('N7_REVIEW_NOT_VALID', `N7 review record of ${vf.agent} for ${repo} is untrusted, not APPROVE, or bound to another head`);
    }
  }
  return out;
}

// ---------------------------------------------------------------- whole manifest
export function evaluate(manifest, opts = {}) {
  const errors = validateManifest(manifest);
  const base = { tool: TOOL_VERSION, manifestSha256: opts.manifestSha256 ?? null };
  if (errors.length > 0) return { ...base, verdict: VERDICT_INVALID, exitCode: 2, errors, rows: [], summary: null };
  const now = new Date(opts.now ?? Date.now());
  if (Number.isNaN(now.getTime())) return { ...base, verdict: VERDICT_INVALID, exitCode: 2, errors: ['--now is not a valid timestamp'], rows: [], summary: null };
  const ctx = {
    manifest, candidate: manifest.candidate, policy: manifest.policy, now, registrationChain: opts.registrationChain ?? null,
    readEvidence: opts.readEvidence ?? (() => null),
    reviews: opts.reviews ?? [], remoteHeads: opts.remoteHeads ?? null, c14Recheck: opts.c14Recheck ?? null,
  };
  const rows = [...manifest.rows].sort((a, b) => a.id - b.id).map((r) => evaluateRow(r, ctx));
  const first14 = rows.filter((r) => r.id <= 14);
  const r15 = rows.find((r) => r.id === 15);
  const c15Prerequisites = manifest.c15Prerequisites.map((p) => evaluateN7Prerequisite(p, ctx, rows.find((r) => r.id === 2)));
  if (r15.state === 'MET') {
    if (/*mut:row15deps:begin*/ first14.some((r) => r.state !== 'MET') /*mut:row15deps:end*/) {
      r15.state = 'NOT_MET';
      r15.reasons.push({ code: 'CRITERIA_1_14_NOT_ALL_MET', message: 'criterion 15 needs criteria 1 to 14 all MET' });
    } else if (/*mut:n7Gate:begin*/ c15Prerequisites.some((p) => p.state !== 'MET') /*mut:n7Gate:end*/) {
      r15.state = 'BLOCKED'; // worse than eligible: N7 is a mandatory C15 prerequisite (SEP-N7-H0 Option 2)
      r15.reasons.push({ code: N7_UNMET, message: 'C15 and SEPARATION_CLOSED stay blocked until N7 (old login role retirement) is completed and independently verified' });
    } else {
      r15.state = VERDICT_ELIGIBLE; // never MET: the founder signs outside the tool
    }
  }
  const counts = { MET: 0, NOT_MET: 0, BLOCKED: 0, STALE: 0, NOT_RUN: 0 };
  for (const r of first14) counts[r.state] += 1;
  const eligible = r15.state === VERDICT_ELIGIBLE;
  // Exit 2 = could not check: a record the tool refuses to canonicalise (too deep or too large). The report is still
  // complete and the verdict is never ELIGIBLE; the field is added only when it applies.
  const couldNotCheck = rows.some((r) => r.reasons.some((x) => x.code === 'C07_RECORD_TOO_COMPLEX')) ? ['C07_RECORD_TOO_COMPLEX'] : null;
  return {
    ...base, evaluatedAtUtc: now.toISOString(),
    verdict: eligible ? VERDICT_ELIGIBLE : VERDICT_NO_GO, exitCode: couldNotCheck ? 2 : eligible ? 0 : 1,
    ...(couldNotCheck ? { couldNotCheck } : {}),
    rows, c15Prerequisites, summary: { metOf14: counts.MET, ...counts, criteria: 15 },
  };
}

// ---------------------------------------------------------------- CLI (reads files, writes only to stdout/stderr)
function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
function readJson(path, label) {
  if (!existsSync(path)) throw new Error(`${label} not found`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.includes('--self-test')) {
    const { runBattery } = await import(pathToFileURL(join(HERE, 'ah-c2-verify.fixtures.mjs')).href);
    const mod = await import(import.meta.url);
    const results = await runBattery(mod);
    const bad = results.filter((r) => !r.ok);
    const pos = results.filter((r) => r.kind === 'positive');
    const neg = results.filter((r) => r.kind === 'negative');
    for (const r of bad) console.log(`FAIL ${r.name}: ${r.detail}`);
    console.log(`self-test: ${pos.filter((r) => r.ok).length} of ${pos.length} positive green, ${neg.filter((r) => r.ok).length} of ${neg.length} negative red, ${results.length - pos.length - neg.length} extra`);
    return bad.length === 0 ? 0 : 1;
  }
  const manifestPath = resolve(arg('--manifest', argv) ?? DEFAULT_MANIFEST);
  let manifest, manifestBytes, reviews = [], remoteHeads = null, registrationChain = null, c14Recheck = null;
  try {
    manifestBytes = readFileSync(manifestPath);
    manifest = JSON.parse(String(manifestBytes));
    const rf = arg('--reviews', argv);
    if (rf) {
      const j = readJson(resolve(rf), 'reviews file');
      reviews = Array.isArray(j) ? j : j.records;
      if (!Array.isArray(reviews)) throw new Error('reviews file must be an array or {records:[]}');
    }
    const hf = arg('--remote-heads', argv);
    if (hf) remoteHeads = readJson(resolve(hf), 'remote heads file');
    const rk = arg('--c14-recheck', argv);
    if (rk) c14Recheck = makeRecheck(resolve(rk));
    const cf = arg('--registration-chain', argv);
    if (cf) registrationChain = readJson(resolve(cf), 'registration chain file');
  } catch (e) {
    console.error(`${VERDICT_INVALID}: ${e.message}`);
    return 2;
  }
  const dir = dirname(manifestPath);
  const readEvidence = (file) => {
    const p = resolve(dir, file);
    if (!(p === dir || p.startsWith(dir + sep)) || !existsSync(p)) return null;
    return readFileSync(p);
  };
  let report;
  try {
    report = evaluate(manifest, { now: arg('--now', argv), readEvidence, reviews, remoteHeads, registrationChain, c14Recheck, manifestSha256: sha256Hex(manifestBytes) });
  } catch {
    console.error('COULD_NOT_CHECK: evaluation failed (no verdict)'); // fixed text: nothing from the input, no stack trace
    return 2;
  }
  if (report.verdict === VERDICT_INVALID) {
    console.error(`${VERDICT_INVALID}: ${report.errors.join('; ')}`);
    return 2;
  }
  if (argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else if (argv.includes('--quiet')) console.log(report.verdict);
  else {
    console.log(`AH-C2 closure verification at ${report.evaluatedAtUtc} (manifest ${report.manifestSha256.slice(0, 12)})`);
    for (const r of report.rows) console.log(`  C${String(r.id).padStart(2, '0')}  ${r.state.padEnd(28)} ${r.reasons[0]?.code ?? ''}`);
    console.log(`summary: ${JSON.stringify(report.summary)}`);
    console.log(`VERDICT: ${report.verdict}${report.verdict === VERDICT_ELIGIBLE ? ' (the founder signs outside this tool; it never signs)' : ''}`);
  }
  return report.exitCode;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((c) => { process.exitCode = c; });
