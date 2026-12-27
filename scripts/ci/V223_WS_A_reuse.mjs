// V22.3 WS-A follow-up (W896, answers W894 review of W890 41c644050): ADDITIVE layer over the W868 candidate binding in exact-head-gate.mjs.
// Same record fields (headSha, baseSha, mergeTreeHash, repo, pr, requiredName); adds an optional `schema` and `evidenceFor` that names the real
// check run (id, completed_at, app id). The check run is the one the gate ALREADY fetched with `gh` in the same invocation; this module never
// reads a check-runs file and never calls GitHub or git. Pure functions only. Design: _docs/ci-cd/V223_WS_A_MERGE_CANDIDATE_DESIGN_2026-12-27.md
// COOPERATIVE: nothing here is enforced by GitHub (main has no branch protection). It never creates or edits a check.
import { evaluateBaseFreshness, evaluateCandidateBinding } from './exact-head-gate.mjs';

export const SCHEMA = 'kiorly.merge-candidate/2';
/** Honest class names: the record binds what the tool OBSERVED when it ran, not what CI tested (CI does not emit its merge sha yet; design section 3). */
export const CLASS_OBSERVATION_EXACT = 'OBSERVATION_EXACT';
export const CLASS_TREE_EQUIVALENT = 'TREE_EQUIVALENT';

/**
 * Evidence for a record, taken from the live check runs the gate fetched: the newest COMPLETED success run named `requiredName` on `headSha`.
 * Returns null when there is none (the caller must then refuse to write a record). `appId` is the GitHub App that produced the run.
 */
export function evidenceFor({ checkRuns, headSha, requiredName = 'ci-required' }) {
  const ok = (Array.isArray(checkRuns) ? checkRuns : []).filter((r) => r && r.name === requiredName && r.head_sha === headSha && r.status === 'completed' && r.conclusion === 'success' && Number.isInteger(r.id) && typeof r.completed_at === 'string');
  if (!ok.length) return null;
  const r = ok.sort((a, b) => Date.parse(a.completed_at) - Date.parse(b.completed_at)).at(-1);
  return { checkRunId: r.id, checkName: r.name, checkHeadSha: r.head_sha, conclusion: r.conclusion, completedAt: r.completed_at, appId: Number.isInteger(r.app?.id) ? r.app.id : null };
}

/** The recorded evidence must match a real, completed, successful run in the LIVE check runs, on the recorded head, by the same app. Fail closed. */
export function checkEvidenceAgainstLiveRuns({ record, checkRuns, requiredName = 'ci-required', expectedAppId }) {
  const e = record?.evidenceFor;
  if (!e || typeof e !== 'object') return ['record carries no check evidence (identity only): it cannot be reused; re-record after a green gate'];
  const problems = [];
  if (!Number.isInteger(e.checkRunId)) problems.push('evidence has no check run id');
  if (e.checkName !== requiredName) problems.push(`evidence is for check ${JSON.stringify(e.checkName)}, not ${requiredName}`);
  if (e.checkHeadSha !== record.headSha) problems.push('evidence head sha differs from the record head sha');
  if (!Number.isInteger(e.appId)) problems.push('evidence has no app id (the producing GitHub App is not bound)');
  if (typeof e.completedAt !== 'string' || !e.completedAt) problems.push('evidence has no completed_at');
  if (expectedAppId !== undefined && e.appId !== expectedAppId) problems.push(`evidence app id ${String(e.appId)} is not the expected ${expectedAppId}`);
  const run = (Array.isArray(checkRuns) ? checkRuns : []).find((r) => r && r.id === e.checkRunId);
  if (!run) return [...problems, `check run ${String(e.checkRunId)} not found in the live check runs (a record cannot stand in for a check)`];
  if (run.name !== requiredName) problems.push(`live check run ${run.id} is named ${JSON.stringify(run.name)}`);
  if (run.head_sha !== record.headSha) problems.push(`live check run ${run.id} belongs to head ${String(run.head_sha).slice(0, 8)}, not the recorded head`);
  if (run.status !== 'completed' || run.conclusion !== 'success') problems.push(`live check run ${run.id} is ${run.status}/${run.conclusion}, not completed/success`);
  if (run.completed_at !== e.completedAt) problems.push('live check run completion time differs from the record (rerun or substituted run)');
  if (run.app?.id !== e.appId) problems.push(`live check run ${run.id} was produced by app ${String(run.app?.id)}, the record bound app ${String(e.appId)}`);
  return problems;
}

/**
 * Reuse verdict. `checkRuns` MUST be the list the caller just fetched from GitHub (never a file the operator supplies); `prBaseSha` MUST be the PR's
 * base sha from the same API response. Order of checks: base freshness (W871 C1, closes W894 F1), then the W868 binding (head, merge tree, metadata),
 * then the live check-run evidence (F3). Classes: OBSERVATION_EXACT (same head, same base) or TREE_EQUIVALENT (base moved, same merge tree). No warn outcome.
 */
export function evaluateCandidateReuse({ record, current, checkRuns, prBaseSha, requiredName = 'ci-required', expectedAppId }) {
  const fresh = evaluateBaseFreshness({ localBaseSha: current?.baseSha, prBaseSha });
  if (!fresh.ok) return { ok: false, class: 'REJECT', problems: fresh.problems };
  const bound = evaluateCandidateBinding({ record, current });
  if (!bound.ok) return { ok: false, class: 'REJECT', problems: bound.problems };
  const problems = [];
  if (record.schema !== SCHEMA) problems.push(`unknown record schema ${JSON.stringify(record.schema)} (expected ${SCHEMA})`);
  problems.push(...checkEvidenceAgainstLiveRuns({ record, checkRuns, requiredName, expectedAppId }));
  if (problems.length) return { ok: false, class: 'REJECT', problems };
  return { ok: true, class: record.baseSha === current.baseSha ? CLASS_OBSERVATION_EXACT : CLASS_TREE_EQUIVALENT, problems: [] };
}
