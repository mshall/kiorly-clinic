// GitHub access through the existing `gh` login, READ ONLY by default. Writes (commit status) only through reporter.mjs, only with a
// dedicated least-privilege token in KCI_STATUS_TOKEN, never with the broad interactive login. `run` is injectable for tests.
import { sh } from './util.mjs';

export const ghRun = (args, env) => sh('gh', args, env ? { env: { ...process.env, ...env } } : {});
export function ghJson(args, run = ghRun, env) {
  const r = run(args, env);
  if (r.status !== 0) throw new Error(`gh ${args[0]} ${args[1] ?? ''} failed (exit ${r.status}): ${String(r.stderr).split('\n')[0].slice(0, 160)}`);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}
export const listOpenPrs = (repo, run) => ghJson(['api', `repos/${repo}/pulls?state=open&per_page=100`, '--jq', '[.[]|{number,draft,author:.user.login,head:.head.sha,headRepo:.head.repo.full_name,baseRepo:.base.repo.full_name,baseRef:.base.ref,title:null}]'], run);
export const branchTip = (repo, branch, run) => ghJson(['api', `repos/${repo}/branches/${branch}`, '--jq', '{sha:.commit.sha}'], run).sha;
export const prLive = (repo, n, run) => ghJson(['api', `repos/${repo}/pulls/${n}`, '--jq', '{state,merged,head:.head.sha,baseRef:.base.ref,author:.user.login,headRepo:.head.repo.full_name,baseRepo:.base.repo.full_name}'], run);
export const actionsRunTotal = (repo, run) => ghJson(['api', `repos/${repo}/actions/runs?per_page=1`, '--jq', '.total_count'], run);
export const repoVisibility = (repo, run) => ghJson(['api', `repos/${repo}`, '--jq', '{private,visibility}'], run);
/** Fresh read of one pull request for the merge plan. */
export const prState = (repo, n, run) => ghJson(['api', `repos/${repo}/pulls/${n}`, '--jq', '{state,head:.head.sha,draft,mergeable,baseRef:.base.ref,author:.user.login}'], run);
/** Distinct approving reviewers other than the author, counting only each reviewer's LAST review (an approval later dismissed or changed does not count). */
export const approvalCount = (repo, n, author, run) => {
  const rs = ghJson(['api', `repos/${repo}/pulls/${n}/reviews?per_page=100`, '--jq', '[.[]|{u:.user.login,s:.state}]'], run) ?? [];
  const last = new Map(); for (const r of rs) if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.s)) last.set(r.u, r.s);
  return [...last].filter(([u, s]) => s === 'APPROVED' && u !== author).length;
};
