// Sanitized GitHub commit status. The payload carries ONLY: state, a fixed context, a fixed description. No step names, no logs,
// no paths, no findings, no URL. Posting needs KCI_STATUS_TOKEN (fine-grained, statuses:write on that one repo). Without it: BLOCKED.
import { ghRun, ghJson } from './github.mjs';
import { getSecret } from './credstore.mjs';
import { verifySanitized } from './sanitized.mjs';
const DESC = { pending: 'Local CI queued or running', success: 'Local CI passed for this exact commit', failure: 'Local CI failed', error: 'Local CI could not qualify this commit' };
export function buildStatus({ state, cls }) {
  if (!DESC[state]) throw new Error(`bad status state ${state}`);
  if (!/^[A-Z_]+$/.test(cls)) throw new Error('bad class');
  return { state, context: `kiorly-local-ci/${cls.toLowerCase()}`, description: DESC[state] };
}
export function postStatus({ repo, sha, state, cls, dryRun = true, run = ghRun, env = process.env, secRun }) {
  const payload = buildStatus({ state, cls });
  if (dryRun) return { posted: false, mode: 'DRY_RUN', payload };
  const token = env.KCI_STATUS_TOKEN || getSecret('status', repo, secRun);
  if (!token) return { posted: false, mode: 'BLOCKED', reason: 'no least-privilege status token (Keychain item for the status role, or KCI_STATUS_TOKEN): the broad interactive gh login is never used for writes', payload };
  ghJson(['api', '-X', 'POST', `repos/${repo}/statuses/${sha}`, '-f', `state=${payload.state}`, '-f', `context=${payload.context}`, '-f', `description=${payload.description}`], run, { GH_TOKEN: token });
  return { posted: true, mode: 'POSTED', payload };
}

/**
 * Statuses for ONE exact commit, derived from its SANITIZED evidence and only from that. One status per class the evidence names
 * (success or failure of that class) plus an aggregate `kiorly-local-ci/required`: success ONLY when the whole document verifies
 * (signature, this exact commit, fresh, every required class PASSED); failure when a required class failed; error when the evidence
 * is missing, malformed, unsigned, stale or for another commit. Nothing but state, a fixed context and a fixed text is ever sent.
 */
export function statusesFromEvidence({ doc, repo, sha, registry, now, requiredClasses, maxAgeMs }) {
  const v = verifySanitized(doc, { registry, now, expect: { repo, head: sha }, requiredClasses, maxAgeMs });
  const agg = (state) => buildStatus({ state, cls: 'REQUIRED' });
  if (v.allow) return { verdict: v, payloads: [...doc.classes.map((c) => buildStatus({ state: 'success', cls: c.class })), agg('success')] };
  const authentic = !v.problems.some((p) => /^(MALFORMED|NOT_SANITIZED|EVIDENCE_(UNSIGNED|UNKNOWN_DEVICE|DEVICE_REVOKED|SIGNATURE_INVALID|KEY_MISMATCH|WRONG_|NO_|STALE|EXPIRED|FROM_FUTURE|BAD_EXPIRY|INCONSISTENT|PROFILE)|NO_)/.test(p));
  const failed = authentic && v.problems.some((p) => p.startsWith('EVIDENCE_FAILED'));
  // only an authentic document may say anything per class; otherwise the single aggregate carries the bad news
  const perClass = authentic ? doc.classes.map((c) => buildStatus({ state: c.result === 'PASSED' ? 'success' : 'failure', cls: c.class })) : [];
  return { verdict: v, payloads: [...perClass, agg(failed ? 'failure' : 'error')] };
}
/** Post (or dry-run) a list of payloads for one commit. Real posting needs the status-role credential; without it: BLOCKED, nothing sent. */
export function publishPayloads({ repo, sha, payloads, dryRun = true, run = ghRun, env = process.env, secRun }) {
  if (dryRun) return { posted: false, mode: 'DRY_RUN', payloads };
  const token = env.KCI_STATUS_TOKEN || getSecret('status', repo, secRun);
  if (!token) return { posted: false, mode: 'BLOCKED', reason: 'no least-privilege status token (Keychain item for the status role, or KCI_STATUS_TOKEN): the broad interactive gh login is never used for writes', payloads };
  for (const pl of payloads) ghJson(['api', '-X', 'POST', `repos/${repo}/statuses/${sha}`, '-f', `state=${pl.state}`, '-f', `context=${pl.context}`, '-f', `description=${pl.description}`], run, { GH_TOKEN: token });
  return { posted: true, mode: 'POSTED', payloads };
}
