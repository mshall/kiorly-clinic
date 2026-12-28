#!/usr/bin/env node
// AH-C2 criterion 14, gap G3 (queue row Q-093): read one declared negative control AT THE EXACT CANDIDATE SHA from the check runs
// of that commit, and classify it red or not. FIXTURE_TESTED only (fake gh in ci-gate-inventory-negative-control.test.mjs); it has
// never read a live run, and no control has been dispatched (UNVERIFIED).
//
// `collect()` in ci-gate-inventory.mjs calls readNegativeControl() for every declared control when no `--controls` run ids are
// given (Q-121); `collectControlRuns()` there reads hand-supplied run ids. The `run` result has the exact
// `observed.negativeControlRuns[]` shape that computeMetrics() consumes. The two modules import each other; only functions use
// the imported bindings, so either can be the entry point.
//
// Red means ALL of: a check run named `control.failingJob` whose head_sha is the candidate sha, by the declared check app, linked
// through its check suite to a workflow run of `control.workflow` with event `control.event` at the same sha, and the LATEST such
// run concluded `failure` with the declared job failed. Anything else (missing, success, other sha, job, workflow, event or app)
// is not red. Read-only: `gh api` GETs only; it never dispatches a workflow.
import { GITHUB_REPOS, IncompleteData } from './ci-gate-inventory.mjs';

const HEX40 = /^[0-9a-f]{40}$/;
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const jsonLines = (text) => String(text).split('\n').map((s) => s.trim()).filter(Boolean).map((s) => JSON.parse(s));
const workflowFile = (p) => String(p ?? '').replace(/^\.github\/workflows\//, '').replace(/@.*$/, '');

/** Pure. checkRuns [{name, headSha, conclusion, appId, checkSuiteId}], workflowRuns [{runId, checkSuiteId, headSha, path, event, conclusion}]. */
export function classifyNegativeControl({ control, sha, appId = null, checkRuns, workflowRuns }) {
  if (!control || !isStr(control.id) || !isStr(control.repo) || !isStr(control.workflow) || !isStr(control.event) || !isStr(control.failingJob)) throw new IncompleteData(['negative control needs id, repo, workflow, event, failingJob']);
  if (!HEX40.test(sha ?? '')) throw new IncompleteData([`${control.id}: candidate sha must be 40 hex`]);
  if (!Array.isArray(checkRuns) || !Array.isArray(workflowRuns)) throw new IncompleteData([`${control.id}: checkRuns and workflowRuns must be arrays`]);
  const no = (why) => ({ red: false, why, run: null });
  const named = checkRuns.filter((r) => r.name === control.failingJob);
  if (named.length === 0) return no(`no check run named ${control.failingJob} at ${sha.slice(0, 9)}`);
  const atHead = named.filter((r) => r.headSha === sha);
  if (atHead.length === 0) return no(`check run ${control.failingJob} is not at the candidate head ${sha.slice(0, 9)}`);
  const byApp = appId === null ? atHead : atHead.filter((r) => r.appId === appId);
  if (byApp.length === 0) return no(`check run ${control.failingJob} not reported by app ${appId}`);
  const linked = byApp.flatMap((cr) => workflowRuns
    .filter((w) => w.checkSuiteId === cr.checkSuiteId && w.headSha === sha && workflowFile(w.path) === control.workflow && w.event === control.event)
    .map((w) => ({ cr, w })));
  if (linked.length === 0) return no(`no ${control.event} run of the declared workflow ${control.workflow} at ${sha.slice(0, 9)} behind check run ${control.failingJob}`);
  const latest = linked.reduce((a, b) => (Number(b.w.runId) > Number(a.w.runId) ? b : a));
  const suiteRuns = byApp.filter((r) => r.checkSuiteId === latest.cr.checkSuiteId);
  const failedJobs = [...new Set(suiteRuns.filter((r) => r.conclusion === 'failure').map((r) => r.name))];
  const run = { id: control.id, repo: control.repo, runId: latest.w.runId, headSha: latest.w.headSha, conclusion: latest.w.conclusion, workflow: workflowFile(latest.w.path), event: latest.w.event, failedJobs };
  const red = latest.w.conclusion === 'failure' && latest.cr.conclusion === 'failure' && failedJobs.includes(control.failingJob);
  return { red, why: red ? `red: run ${run.runId} failed in ${control.failingJob} at ${sha.slice(0, 9)}` : `latest run ${run.runId} concluded ${latest.w.conclusion} (job ${latest.cr.conclusion}), not failure`, run };
}

/** Read one control at `sha` through an injected `run(cmd, args)` (gh api GETs only), then classify it. */
export function readNegativeControl({ control, sha, appId = null }, run) {
  const slug = GITHUB_REPOS[control?.repo];
  if (!slug) throw new IncompleteData([`unknown repo ${control?.repo}`]);
  if (!HEX40.test(sha ?? '')) throw new IncompleteData([`${control.id}: candidate sha must be 40 hex`]);
  const checkRuns = jsonLines(run('gh', ['api', `repos/${slug}/commits/${sha}/check-runs?check_name=${encodeURIComponent(control.failingJob)}&filter=all&per_page=100`, '--paginate',
    '--jq', '.check_runs[] | {name, headSha: .head_sha, conclusion, appId: .app.id, checkSuiteId: .check_suite.id}']));
  const suites = [...new Set(checkRuns.filter((r) => r.name === control.failingJob && r.headSha === sha).map((r) => r.checkSuiteId))];
  const workflowRuns = suites.flatMap((id) => jsonLines(run('gh', ['api', `repos/${slug}/actions/runs?check_suite_id=${id}&per_page=100`,
    '--jq', '.workflow_runs[] | {runId: .id, checkSuiteId: .check_suite_id, headSha: .head_sha, path, event, conclusion}'])));
  return classifyNegativeControl({ control, sha, appId, checkRuns, workflowRuns });
}
