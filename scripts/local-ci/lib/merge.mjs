// `kci merge`: the governed merge path. PHASE 2 of D-AN: the gate and the plan are built and tested; REAL merging stays disabled until
// (1) a separate merge credential exists in the approved credential store, (2) the founder switches `mergePolicy.executeEnabled` on in
// the device config, and (3) a human confirms at an interactive terminal. There is NO unattended mode. This is local governance, NOT
// GitHub server-side branch protection (unavailable for private repos on this plan): see LOCAL_CI_CREDENTIALS_AND_MERGE.md.
import { isSha } from './util.mjs';
import { getSecret } from './credstore.mjs';

const DEFAULT_POLICY = { executeEnabled: false, method: 'squash', minApprovals: 0, requireNoDraft: true };
export const policyFor = (prof) => ({ ...DEFAULT_POLICY, ...(prof.mergePolicy ?? {}) });

/**
 * Pure. Everything the merge needs to be allowed, all fail closed.
 * gate: result of evaluateGate ({res, live, required}); state: fresh read of the PR ({head, draft, mergeable, baseRef, state});
 * approvals: distinct non-author approving reviewers (count) read at the same moment.
 */
export function planMerge({ repo, pr, gate, state, approvals, prof }) {
  const policy = policyFor(prof); const p = [];
  if (!gate?.res?.allow) p.push(...(gate?.res?.problems ?? ['GATE_UNAVAILABLE']).map((x) => `GATE: ${x}`));
  if (!state) p.push('PR_STATE_UNAVAILABLE: cannot read the live pull request');
  else {
    if (!isSha(state.head) || state.head !== gate?.live?.head) p.push('HEAD_MOVED: the head changed after the gate was evaluated');
    if (state.state !== 'open') p.push(`PR_NOT_OPEN: ${state.state}`);
    if (policy.requireNoDraft && state.draft) p.push('PR_IS_DRAFT');
    if (state.baseRef !== (prof.baseBranch ?? 'main')) p.push(`WRONG_BASE_BRANCH: ${state.baseRef}`);
    if (state.mergeable !== true) p.push(`NOT_MERGEABLE: ${state.mergeable}`);
  }
  if (!Number.isInteger(approvals) || approvals < policy.minApprovals) p.push(`APPROVALS_MISSING: need ${policy.minApprovals}, have ${Number.isInteger(approvals) ? approvals : 'unknown'}`);
  if (!['squash', 'merge', 'rebase'].includes(policy.method)) p.push('BAD_MERGE_METHOD');
  return p.length ? { allow: false, problems: p } : { allow: true, problems: [], request: { repo, pr, sha: gate.live.head, method: policy.method } };
}

/**
 * Carry out (or refuse) a planned merge. Default is a DRY RUN that sends nothing. Real execution additionally needs: the policy switch,
 * the merge-role credential, an interactive terminal, and the operator typing the short commit id. The API call pins the exact head
 * (`sha`): GitHub itself rejects the merge with 409 if the head moved. The token goes only into the environment of that one call.
 */
export function executeMerge({ plan, prof, execute = false, isTTY = false, confirm = () => '', run, secRun }) {
  if (!plan.allow) return { merged: false, mode: 'DENIED', problems: plan.problems };
  const { repo, pr, sha, method } = plan.request;
  if (!execute) return { merged: false, mode: 'DRY_RUN', would: `merge ${repo}#${pr} (${method}) pinned to ${sha.slice(0, 8)}` };
  if (!policyFor(prof).executeEnabled) return { merged: false, mode: 'DISABLED', problems: ['MERGE_EXECUTION_DISABLED: mergePolicy.executeEnabled is not set in the device config (founder decision)'] };
  if (!isTTY) return { merged: false, mode: 'DISABLED', problems: ['NO_UNATTENDED_MERGE: an interactive terminal and a human confirmation are required'] };
  const token = getSecret('merge', repo, secRun);
  if (!token) return { merged: false, mode: 'BLOCKED', problems: ['NO_MERGE_CREDENTIAL: no merge-role credential in the credential store; the broad interactive login is never used to merge'] };
  if (String(confirm(`type the first 8 characters of the commit to merge ${repo}#${pr}: `)).trim() !== sha.slice(0, 8)) return { merged: false, mode: 'DENIED', problems: ['NOT_CONFIRMED'] };
  const r = run(['api', '-X', 'PUT', `repos/${repo}/pulls/${pr}/merge`, '-f', `sha=${sha}`, '-f', `merge_method=${method}`], { GH_TOKEN: token });
  return r.status === 0 ? { merged: true, mode: 'MERGED', sha } : { merged: false, mode: 'REJECTED', problems: [`MERGE_REJECTED: github answered exit ${r.status}`] };
}
