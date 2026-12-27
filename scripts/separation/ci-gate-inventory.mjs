#!/usr/bin/env node
// AH-C2 criterion 14 measuring script ("CI passes without unjustified bypasses"). Built by claude (queue3 builder) as the
// reassigned L7 task. FIXTURE_TESTED only: the gh-dependent collection has never run against live repositories (UNVERIFIED).
//
// Two layers, so the arithmetic is testable with no network:
//   measure(input, opts)  PURE. input = { declared, observed, now } -> the four metrics + the evidence JSON in the exact
//                         evaluator schema (`ah-c2-verify.mjs` evaluateRow, criterion 14, kind MEASURED, skipped 0).
//   collect(spec, run)    reads the four repos through an injected `run(cmd, args)` (gh or git). Tests inject a fake.
// Fail closed: if any repo's data is incomplete the tool refuses to emit evidence (exit 3); it never reports a clean 0 for
// something it could not read. It never adds, widens or edits an exclusion or allowlist: declared exclusions come only from
// the declared file, and every exclusion the collector finds that is not declared is COUNTED, never ignored.
//
// Metrics (all thresholds `== 0`, from `_docs/separation/ah-c2-manifest.json` row 14):
//   required_checks_failing   declared required check absent, not `success`, or not run at the exact candidate head
//   undeclared_exclusions     observed bypass (continue-on-error, pull_request-only job, ...) not in the declared list,
//                             plus declared ones with no exit condition
//   new_direct_code_pushes    commits after the start commit with no PR, touching non-docs paths, not in the declared
//                             accepted list (a coordinator ruling with a reason; the script never decides acceptance)
//   negative_controls_not_red declared negative control whose run is missing, not at the head, or not `failure`
//
// Usage (offline measure from files):
//   node ci-gate-inventory.mjs --input observed.json --declared declared.json [--now ISO] [--out evidence.json]
// Usage (collect with gh, then measure; the runner needs a token that is not rate limited):
//   node ci-gate-inventory.mjs --collect --declared declared.json --heads heads.json --starts starts.json
//        --controls controls.json [--local clinic=/path/to/checkout] [--now ISO] [--out evidence.json]
// Exit: 0 all four metrics are 0, 1 measured but nonzero (evidence still written, honest NOT_MET), 2 bad input, 3 incomplete data.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const TOOL_VERSION = 'ci-gate-inventory/0.1.0';
export const REPO_KEYS = ['clinic', 'marketplace', 'provider-services', 'backend-components'];
export const GITHUB_REPOS = {
  clinic: 'mshall/kiorly-clinic', marketplace: 'mshall/kiorly-marketplace',
  'provider-services': 'mshall/kiorly-provider-services', 'backend-components': 'mshall/kiorly-backend-components',
};
export const VALIDITY_HOURS = 72; // manifest policy.maxEvidenceAgeHours
const HEX40 = /^[0-9a-f]{40}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

// Docs-only rule for direct pushes (fixed, recorded in the evidence `inputs`; a path outside it makes the commit "code").
export const DOCS_ONLY_RULE = 'every changed path is under _docs/ or ends in .md';
export const isDocsOnlyPath = (p) => p.startsWith('_docs/') || p.endsWith('.md');

export class IncompleteData extends Error {
  constructor(problems) { super(`incomplete data: ${problems.join('; ')}`); this.problems = problems; }
}

/** Validate the shape of the declared file and the observed input; returns problems (empty means usable). */
export function validateInput(declared, observed) {
  const p = [];
  if (!isObj(declared) || !isObj(declared.repos)) p.push('declared.repos missing');
  if (!isObj(observed) || !isObj(observed.repos)) p.push('observed.repos missing');
  if (p.length) return p;
  for (const k of REPO_KEYS) {
    const d = declared.repos[k]; const o = observed.repos[k];
    if (!isObj(d) || !Array.isArray(d.requiredChecks) || !d.requiredChecks.every(isStr) || d.requiredChecks.length === 0) p.push(`${k}: declared.requiredChecks must be a non-empty string array`);
    if (isObj(d) && d.exclusions !== undefined && !(Array.isArray(d.exclusions) && d.exclusions.every((e) => isObj(e) && isStr(e.id)))) p.push(`${k}: declared.exclusions malformed`);
    if (isObj(d) && d.acceptedDirectPushes !== undefined && !(Array.isArray(d.acceptedDirectPushes) && d.acceptedDirectPushes.every((e) => isObj(e) && HEX40.test(e.sha ?? '') && isStr(e.ruling)))) p.push(`${k}: declared.acceptedDirectPushes entries need a 40 hex sha and a ruling`);
    if (!isObj(o)) { p.push(`${k}: no observed data`); continue; }
    if (!HEX40.test(o.sha ?? '')) p.push(`${k}: observed.sha must be 40 hex`);
    if (!Array.isArray(o.checkRuns)) p.push(`${k}: observed.checkRuns missing`);
    if (!Array.isArray(o.exclusions)) p.push(`${k}: observed.exclusions missing`);
    if (!Array.isArray(o.commits)) p.push(`${k}: observed.commits missing`);
    else for (const c of o.commits) if (!isObj(c) || !HEX40.test(c.sha ?? '') || !Array.isArray(c.prNumbers) || !Array.isArray(c.paths)) { p.push(`${k}: observed.commits entry malformed`); break; }
    if (o.complete !== true) p.push(`${k}: collector did not mark the data complete`);
  }
  if (!Array.isArray(declared.negativeControls)) p.push('declared.negativeControls must be an array');
  else for (const c of declared.negativeControls) if (!isObj(c) || !isStr(c.id) || !REPO_KEYS.includes(c.repo) || !isStr(c.command)) { p.push('declared.negativeControls entry needs id, repo and command'); break; }
  if (!Array.isArray(observed.negativeControlRuns)) p.push('observed.negativeControlRuns missing');
  return p;
}

/** PURE measurement. Returns { measured, details }. Throws IncompleteData; never returns a number it could not compute. */
export function computeMetrics(declared, observed) {
  const problems = validateInput(declared, observed);
  if (problems.length) throw new IncompleteData(problems);
  const details = { requiredChecksFailing: [], undeclaredExclusions: [], newDirectCodePushes: [], negativeControlsNotRed: [] };
  for (const k of REPO_KEYS) {
    const d = declared.repos[k]; const o = observed.repos[k];
    for (const name of d.requiredChecks) {
      const runs = o.checkRuns.filter((r) => r.name === name && r.headSha === o.sha);
      const ok = runs.length > 0 && runs.every((r) => r.conclusion === 'success');
      if (!ok) details.requiredChecksFailing.push({ repo: k, check: name, why: runs.length === 0 ? 'no run at the candidate head' : `conclusion ${runs.map((r) => r.conclusion).join(',')}` });
    }
    const declaredEx = new Map((d.exclusions ?? []).map((e) => [e.id, e]));
    for (const e of o.exclusions) {
      if (!declaredEx.has(e.id)) details.undeclaredExclusions.push({ repo: k, id: e.id, why: 'observed but not declared' });
    }
    for (const e of declaredEx.values()) {
      if (!isStr(e.exitCondition)) details.undeclaredExclusions.push({ repo: k, id: e.id, why: 'declared without an exit condition' });
    }
    const accepted = new Set((d.acceptedDirectPushes ?? []).map((e) => e.sha));
    for (const c of o.commits) {
      const isCode = c.paths.some((p) => !isDocsOnlyPath(p));
      if (c.prNumbers.length === 0 && isCode && !accepted.has(c.sha)) details.newDirectCodePushes.push({ repo: k, sha: c.sha, why: 'no PR, touches code, no accepted ruling' });
    }
  }
  for (const c of declared.negativeControls) {
    const head = observed.repos[c.repo].sha;
    const runs = observed.negativeControlRuns.filter((r) => r.id === c.id && r.repo === c.repo);
    const red = runs.length > 0 && runs.every((r) => r.headSha === head && r.conclusion === 'failure' && isStr(String(r.runId ?? '')));
    if (!red) details.negativeControlsNotRed.push({ repo: c.repo, id: c.id, why: runs.length === 0 ? 'no run recorded' : 'run missing, wrong head or not failure' });
  }
  return {
    measured: {
      required_checks_failing: details.requiredChecksFailing.length,
      undeclared_exclusions: details.undeclaredExclusions.length,
      new_direct_code_pushes: details.newDirectCodePushes.length,
      negative_controls_not_red: details.negativeControlsNotRed.length,
    },
    details,
  };
}

const ZERO = 'required_checks_failing 0, undeclared_exclusions 0, new_direct_code_pushes 0, negative_controls_not_red 0';
const line = (m) => `required_checks_failing ${m.required_checks_failing}, undeclared_exclusions ${m.undeclared_exclusions}, new_direct_code_pushes ${m.new_direct_code_pushes}, negative_controls_not_red ${m.negative_controls_not_red}`;
const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Build the criterion 14 evidence file (exact evaluator schema). `now` is injected. */
export function measure({ declared, observed, now = new Date(), environment = 'LOCAL', command = 'node scripts/separation/ci-gate-inventory.mjs' }) {
  const { measured, details } = computeMetrics(declared, observed);
  const t = new Date(now);
  if (Number.isNaN(t.getTime())) throw new IncompleteData(['now is not a valid timestamp']);
  const shaSet = Object.fromEntries(REPO_KEYS.map((k) => [k, observed.repos[k].sha]));
  const evidence = {
    criterion: 14, kind: 'MEASURED', environment, mockOnly: false, skipped: 0,
    command, expected: ZERO, actual: line(measured), measured, shaSet,
    executedAtUtc: iso(t), validUntilUtc: iso(new Date(t.getTime() + VALIDITY_HOURS * 3_600_000)),
    inputs: {
      tool: TOOL_VERSION, docsOnlyRule: DOCS_ONLY_RULE,
      startCommits: Object.fromEntries(REPO_KEYS.map((k) => [k, observed.repos[k].startCommit ?? null])),
      requiredChecks: Object.fromEntries(REPO_KEYS.map((k) => [k, declared.repos[k].requiredChecks])),
      declaredExclusionIds: Object.fromEntries(REPO_KEYS.map((k) => [k, (declared.repos[k].exclusions ?? []).map((e) => e.id)])),
      acceptedDirectPushes: Object.fromEntries(REPO_KEYS.map((k) => [k, (declared.repos[k].acceptedDirectPushes ?? []).map((e) => e.sha)])),
      negativeControlRuns: observed.negativeControlRuns.map((r) => ({ id: r.id, repo: r.repo, runId: r.runId, headSha: r.headSha, conclusion: r.conclusion })),
    },
    findings: details,
  };
  return { evidence, ok: Object.values(measured).every((v) => v === 0) };
}

// ---------------------------------------------------------------- collection (injected runner; UNVERIFIED against live repos)
const jsonLines = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => JSON.parse(s));
const PR_IN_MESSAGE = /\(#(\d+)\)\s*$|^Merge pull request #(\d+)/m;

/** Find bypass-shaped constructs in workflow YAML text: continue-on-error and pull_request-only jobs. Heuristic by design:
 * a construct it finds that is not declared is COUNTED, so a miss can only under-report; the declared file is the contract. */
export function scanWorkflowExclusions(file, text) {
  const out = [];
  let job = null;
  let inJobs = false;
  for (const raw of text.split('\n')) {
    if (/^jobs:\s*$/.test(raw)) { inJobs = true; continue; }
    if (/^\S/.test(raw)) inJobs = false;
    const j = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(raw);
    if (inJobs && j) { job = j[1]; continue; }
    if (!inJobs || !job) continue;
    if (/^\s+continue-on-error:\s*true\b/.test(raw)) out.push({ id: `${file}#${job}:continue-on-error`, kind: 'continue-on-error' });
    if (/^ {4}if:.*github\.event_name\s*==\s*'pull_request'/.test(raw) && !/\|\|/.test(raw)) out.push({ id: `${file}#${job}:pull_request-only`, kind: 'pull_request-only' });
  }
  return out;
}

/** Collect one repo through `run(cmd, args)` (stdout text). spec = { repo, sha, startCommit, localPath? }. Marks `complete`
 * only if every read succeeded; any throw propagates so the caller reports incomplete data rather than a clean zero. */
export function collectRepo(spec, run) {
  const slug = GITHUB_REPOS[spec.repo];
  const checkRuns = jsonLines(run('gh', ['api', `repos/${slug}/commits/${spec.sha}/check-runs?per_page=100`, '--paginate',
    '--jq', '.check_runs[] | {name, conclusion, headSha: .head_sha}']));
  const wfNames = run('gh', ['api', `repos/${slug}/contents/.github/workflows?ref=${spec.sha}`, '--jq', '.[].name']).split('\n').map((s) => s.trim()).filter((n) => /\.ya?ml$/.test(n));
  const exclusions = [];
  for (const n of wfNames) {
    const text = run('gh', ['api', `repos/${slug}/contents/.github/workflows/${n}?ref=${spec.sha}`, '-H', 'Accept: application/vnd.github.raw']);
    exclusions.push(...scanWorkflowExclusions(n, text));
  }
  const commits = [];
  if (spec.localPath) {
    const shas = run('git', ['-C', spec.localPath, 'log', '--format=%H', `${spec.startCommit}..${spec.sha}`]).split('\n').map((s) => s.trim()).filter(Boolean);
    for (const sha of shas) {
      const msg = run('git', ['-C', spec.localPath, 'log', '-1', '--format=%B', sha]);
      const m = PR_IN_MESSAGE.exec(msg);
      const paths = run('git', ['-C', spec.localPath, 'diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha]).split('\n').map((s) => s.trim()).filter(Boolean);
      commits.push({ sha, prNumbers: m ? [Number(m[1] ?? m[2])] : [], paths });
    }
  } else {
    const shas = run('gh', ['api', `repos/${slug}/compare/${spec.startCommit}...${spec.sha}`, '--paginate', '--jq', '.commits[].sha']).split('\n').map((s) => s.trim()).filter(Boolean);
    const prs = {};
    for (let i = 0; i < shas.length; i += 50) { // one GraphQL call per 50 commits
      const batch = shas.slice(i, i + 50);
      const q = `query { repository(owner:"${slug.split('/')[0]}", name:"${slug.split('/')[1]}") { ${batch.map((s, j) => `c${j}: object(oid:"${s}") { ... on Commit { associatedPullRequests(first:5) { nodes { number } } } }`).join(' ')} } }`;
      const res = JSON.parse(run('gh', ['api', 'graphql', '-f', `query=${q}`]));
      batch.forEach((s, j) => { prs[s] = (res.data.repository[`c${j}`]?.associatedPullRequests?.nodes ?? []).map((n) => n.number); });
    }
    for (const sha of shas) {
      // paths are only needed to classify a commit that has no PR (cheap: usually few)
      const paths = prs[sha].length === 0 ? JSON.parse(run('gh', ['api', `repos/${slug}/commits/${sha}`, '--jq', '[.files[].filename]'])) : [];
      commits.push({ sha, prNumbers: prs[sha], paths });
    }
  }
  return { sha: spec.sha, startCommit: spec.startCommit, checkRuns, exclusions, commits, complete: true };
}

/** Collect the negative-control runs named in `controls` = [{id, repo, runId}] (run ids recorded when CI or a scratch run executed them). */
export function collectControlRuns(controls, run) {
  return controls.map((c) => {
    const r = JSON.parse(run('gh', ['api', `repos/${GITHUB_REPOS[c.repo]}/actions/runs/${c.runId}`, '--jq', '{headSha: .head_sha, conclusion}']));
    return { id: c.id, repo: c.repo, runId: c.runId, headSha: r.headSha, conclusion: r.conclusion };
  });
}

export function collect({ heads, starts, controls, locals = {} }, run) {
  const repos = {};
  for (const k of REPO_KEYS) repos[k] = collectRepo({ repo: k, sha: heads[k], startCommit: starts[k], localPath: locals[k] }, run);
  return { repos, negativeControlRuns: collectControlRuns(controls, run) };
}

// ---------------------------------------------------------------- CLI
const arg = (name, argv) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export async function main(argv = process.argv.slice(2), io = { run: (c, a) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), out: (s) => process.stdout.write(s) }) {
  try {
    const declaredPath = arg('--declared', argv);
    if (!declaredPath) { console.error('--declared is required'); return 2; }
    const declared = readJson(declaredPath);
    const now = new Date(arg('--now', argv) ?? Date.now());
    let observed;
    if (argv.includes('--collect')) {
      const heads = readJson(arg('--heads', argv)); const starts = readJson(arg('--starts', argv)); const controls = readJson(arg('--controls', argv));
      const locals = Object.fromEntries(argv.flatMap((a, i) => (a === '--local' ? [argv[i + 1].split('=')] : [])));
      for (const k of REPO_KEYS) if (!HEX40.test(heads[k] ?? '') || !isStr(starts[k])) { console.error(`heads/starts need ${k}`); return 2; }
      try { observed = collect({ heads, starts, controls, locals }, io.run); } catch (e) { console.error(`collection failed, no evidence emitted: ${String(e.message).split('\n')[0]}`); return 3; }
    } else {
      const inp = arg('--input', argv);
      if (!inp) { console.error('--input or --collect is required'); return 2; }
      observed = readJson(inp);
    }
    const { evidence, ok } = measure({ declared, observed, now, command: `node scripts/separation/ci-gate-inventory.mjs ${argv.includes('--collect') ? '--collect ' : ''}--declared ${declaredPath}` });
    const text = `${JSON.stringify(evidence, null, 2)}\n`;
    const out = arg('--out', argv);
    if (out) writeFileSync(out, text); else io.out(text);
    return ok ? 0 : 1;
  } catch (e) {
    if (e instanceof IncompleteData) { console.error(e.message); return 3; }
    console.error(`bad input: ${e.message}`); return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().then((c) => process.exit(c));
