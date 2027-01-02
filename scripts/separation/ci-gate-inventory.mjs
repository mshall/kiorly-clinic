#!/usr/bin/env node
// AH-C2 criterion 14 measuring script ("CI passes without unjustified bypasses"). FIXTURE_TESTED only: the gh-dependent
// collection has never run against live repositories (UNVERIFIED).
//
// Two layers, so the arithmetic is testable with no network:
//   measure(input)   PURE. input = { declared, observed, now, environment } -> the four metrics + the evidence JSON in the
//                    exact evaluator schema (`ah-c2-verify.mjs`, criterion 14, kind MEASURED, skipped 0).
//   collect(spec,run) reads the four repos through an injected `run(cmd, args)` (gh only). Tests inject a fake.
// Fail closed everywhere: anything the tool cannot parse or prove (unparseable workflow, missing or empty data, a commit
// whose paths it cannot list, stale or future collection time, moved heads) throws IncompleteData and exit 3, with no
// evidence file. The scan is deliberately over-inclusive: every bypass-shaped construct it recognises is COUNTED unless the
// declared file names it; a workflow shape it does not recognise is a parse failure, never a zero.
// It never adds, widens or edits an exclusion or allowlist; declared data comes only from the declared file.
//
// Metrics (thresholds `== 0`, manifest row 14):
//   required_checks_failing   declared required check (name AND app id) absent or not `success` at the exact candidate head
//   undeclared_exclusions     observed bypass not in the declared list, plus declared ones with no exit condition
//   new_direct_code_pushes    commits after the start commit that are not the merge commit of a MERGED PR, touch code
//                             (old and new path of a rename), and are not in the declared accepted list (coordinator ruling)
//   negative_controls_not_red declared control whose run is missing, not the declared workflow/event/head, did not fail in
//                             the declared job, or whose id/run id is duplicated
//
// Scan model (default deny): `on:` accepts only plain event names/lists, empty event headers, `branches|types|workflows: [words]`,
// bare list items and cron items; anything else throws. `if:` is safe only as a &&/|| combination of reviewed atoms
// (always/success/failure/cancelled/!cancelled, github.event_name == 'x', github.ref == 'refs/heads/main', needs.j.result == 'x');
// anything else is counted `if-unreviewed` or `if-false`. `run` text is counted for `||`, `; true`, `; :`, `exit 0`, `set +e`;
// `shell:` other than bash/pwsh/sh/python/cmd/powershell is counted `shell-override`. NOT scanned (bounded, stated): a bypass
// built from a script file the workflow calls, pipes that merely swallow output status (`| tee out`, `| cat`) without pipefail, composite actions, `exit $((0))`-style obfuscation, and `env` driven behaviour;
// those need the declared file or review. The scan is an over-inclusive floor, not a proof of absence.
//
// Files the scanner throws on (a real `paths:` or `tags:` filter, a flow shape it will not guess) complete only through
// declared.repos.<k>.reviewedWorkflows = [{ file, blobSha, reason, exitCondition }], pinned to the git blob sha of the exact file content
// (any edit re-opens it). A matching file is recorded as exclusion `<file>#unscannable-reviewed`, declared by that entry; anything
// else still exits 3 and prints the blob sha to review. The scanner is validated against shapes taken from the real workflows of
// all four repos (fixtures in the test), so "throws on everything real" cannot return unnoticed.
//
// Negative controls (intended shape): a control is a workflow_dispatch run of the declared workflow executed AT THE CANDIDATE MAIN
// HEAD that must FAIL in the declared job. A control run on a PR branch or at another sha never matches (headSha must equal
// the candidate head), so the declared file must describe a dispatch control at that sha.
// Q-121: `--collect` reads every declared control itself (ci-negative-control-reader.mjs: check runs of the declared job at the
// repo's candidate head, by the declared checkAppId, linked to the declared workflow/event), so no run id is supplied by hand.
// `--controls` (explicit run ids) stays as an override and is then the only source; only an absent flag selects the reader, and
// a present file that is not a JSON array (null included) is incomplete data, exit 3, as before. A control with no run is simply not
// recorded, so computeMetrics() counts it not red (unchanged rule). A READER FAILURE (gh error, unreadable reply) is incomplete
// data, exit 3 with no evidence: the control is one of the four metric inputs, so a failed read is an unknown value, and the
// tool never writes an unknown as a measured count (unlike the informational G8 listing below, which never touches the evidence).
//
// Provenance: only `--collect` output is labelled environment LOCAL (usable by the evaluator). `--input` output is labelled
// FIXTURE, which the evaluator rejects (ENV_NOT_ALLOWED), so a hand-written observed file can never become criterion evidence.
// executedAtUtc is the observed collection time, never --now; validUntilUtc is that plus 72 h.
//
// G8 (per-merge CI): Clinic squash titles carry `[skip ci]`, so main has no push run and the proof that a merge passed CI is
// the `ci-required` run at its PR head. `--collect` also lists every merged PR in start...head with that result
// (mergedPrCiRequired, pure) and prints it to stderr as a separate block, collected only AFTER the evidence is written and in
// its own try: a listing failure is the stderr note `merged-pr listing unavailable: <reason>`. It is informational: it never
// changes measure(), the four metrics, the evidence file or the exit code. `--merged-prs` runs only that listing (JSON on
// stdout); with `--declared` every requested repo must declare an integer checkAppId, else exit 2.
//
// Cost (E2): merged-PR attribution is already batched (GraphQL, 50 commits per query). The per-commit REST GET is only for
// commits with no merged-PR attribution (mailbox and direct pushes), which is thousands on the real Clinic window and does not
// fit the 5000/hour core limit. GraphQL cannot list a commit's files, so `--git-dirs map.json` ({repoKey: path of a full local
// clone}) answers those paths from the clone (`git diff-tree`, first parent, renames split into old and new path; a shallow clone
// is refused, as is a clone with info/grafts or refs/replace/*, or whose `origin` is not exactly ONE url (`--get-all`) of the repo, or with any
// url.<base>.insteadOf/pushInsteadOf rule; git runs with a scrubbed environment (PATH, HOME, GIT_NO_REPLACE_OBJECTS only), replace refs
// off and a 120 s timeout; a sha the clone lacks falls back to REST). Same classification either way. stderr lists per repo how many
// commits local git answered vs REST (also in the evidence, inputs.pathSources; a mapped repo with REST fallbacks is warned about; `--require-local` makes that exit 2). `--max-requests N` first spends ONE gh call (counted in the budget)
// on `gh api rate_limit` and refuses to start when it shows fewer than N core calls left (exit 2: the operator threshold is N, e.g. 600) and stops with exit 2, no evidence, the moment call N+1 would
// be needed; a secondary rate limit is retried up to 3 attempts honouring Retry-After (capped). Without these flags nothing changes.
// E3 (empty merge): a commit with no merged-PR attribution, 2+ parents and an EMPTY diff against its first parent (local git: rev-list
// parents; REST: `parents` length with zero files) is recorded `{paths: [], emptyMerge: true}` and counted (stderr `empty merge commits`,
// evidence inputs.emptyMergeCommits). Any other commit with no PR and no paths still exits 3; the REST 300-file guard is unchanged.
// E1 (opt-in `--allow-docs-only-descendant`, needs a clinic `--git-dirs` clone; Clinic only): when `main` is not the candidate sha, the head
// is accepted only if the registration chain rule (ah-c2-registration-chain.mjs buildChain + chainOk: ancestor, every changed path under
// _docs/, none a verifier input such as _docs/separation/*, mailbox additions only, manifest skeleton equal) says it is a registration-only
// descendant. Check runs and workflows are still read at the CANDIDATE sha. The output records candidateSha, observedHead and
// descendantPaths (observed.repos.clinic.descendant, evidence inputs.acceptedDescendants, stderr). Without the flag the head must equal the candidate.
// Usage: node ci-gate-inventory.mjs --collect --declared declared.json --heads heads.json --starts starts.json
//             [--git-dirs map.json [--require-local]] [--allow-docs-only-descendant] [--max-requests N] [--controls controls.json] [--now ISO] [--out evidence.json] [--registrable-out record.json]
//        node ci-gate-inventory.mjs --input observed.json --declared declared.json [--now ISO] [--out evidence.json]   (FIXTURE)
//        node ci-gate-inventory.mjs --merged-prs --heads heads.json --starts starts.json [--repo clinic] [--declared declared.json]
// Exit: 0 all four metrics 0, 1 measured but nonzero (evidence still written), 2 bad input or could not check (request budget exhausted anywhere, including the negative-control reader; --require-local fallback; collect flags with --input), 3 incomplete data (no evidence).
// --merged-prs exit: 0 every merged PR has a PR-head success, 1 some do not, 2 bad input, 3 incomplete data.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve as resolvePath } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { classify as classifyDocs } from '../ci/docs-only/allowlist.mjs';
import { readNegativeControl } from './ci-negative-control-reader.mjs';
import { buildChain, chainOk, scrubbedGitEnv } from './ah-c2-registration-chain.mjs';
import { verifyBaseline, CLASSIFIER_VERSION, REGISTRATION_RULE_IDS, MAILBOX_DIR } from './c14-direct-push-classifier.mjs';

export const TOOL_VERSION = 'ci-gate-inventory/0.4.0';
export const REPO_KEYS = ['clinic', 'marketplace', 'provider-services', 'backend-components'];
export const GITHUB_REPOS = {
  clinic: 'mshall/kiorly-clinic', marketplace: 'mshall/kiorly-marketplace',
  'provider-services': 'mshall/kiorly-provider-services', 'backend-components': 'mshall/kiorly-backend-components',
};
export const VALIDITY_HOURS = 72; // manifest policy.maxEvidenceAgeHours
const HEX40 = /^[0-9a-f]{40}$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
/** git blob object id of the file bytes (what `git hash-object` prints), so an acknowledgement is pinned to exact content. */
export const gitBlobSha = (text) => { const b = Buffer.from(text, 'utf8'); return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest('hex'); };
const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

// Docs-only rule: the repo's canonical W401 classifier (scripts/ci/docs-only/allowlist.mjs), never a second definition.
// Only named doc folders plus markdown, the LLM_HANDOFF file, mailbox and ci-speed evidence are docs; everything else
// (manifests and other _docs data, README.md outside the allowed folders, scripts/*.md, .github/, scripts/ci/) is CODE.
// A rename is judged on BOTH paths.
export const DOCS_ONLY_RULE = 'scripts/ci/docs-only/allowlist.mjs classify() (canonical W401 rule); every changed path, old and new for a rename, must be docs';
export const isDocsOnlyPath = (p) => !classifyDocs([p]).code;

export class IncompleteData extends Error {
  constructor(problems) { super(`incomplete data: ${problems.join('; ')}`); this.problems = problems; }
}

// ---------------------------------------------------------------- workflow scan (dependency-free, fail closed)
const stripComment = (s) => { let q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i); } return s; };
const unquote = (v) => { let s = v.trim(); if (/^(['"]).*\1$/.test(s)) s = s.slice(1, -1).trim(); const m = /^\$\{\{\s*([\s\S]*?)\s*\}\}$/.exec(s); return (m ? m[1] : s).trim(); };
const indentOf = (l) => l.length - l.trimStart().length;

/** Scan one workflow file. Returns [{id, kind}]. Throws IncompleteData when the shape is not one it fully understands. */
export function scanWorkflowExclusions(file, text) {
  const bad = (why) => { throw new IncompleteData([`workflow ${file} not parseable: ${why}`]); };
  if (/^[ ]*\t/m.test(text)) bad('tab indentation');
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  if (lines.filter((l) => /^---\s*$/.test(l)).length > 1) bad('multiple documents');
  const body = lines.map((l) => stripComment(l).replace(/\s+$/, ''));
  if (body.some((l) => /:\s+[&*][A-Za-z_][\w-]*\s*$/.test(l) || /^\s*-\s+[&*][A-Za-z_]/.test(l) || /^\s*<<:/.test(l))) bad('anchors or aliases');
  const out = [];
  const seen = new Map();
  const add = (job, kind) => { const base = `${file}#${job}:${kind}`; const n = (seen.get(base) ?? 0) + 1; seen.set(base, n); out.push({ id: n === 1 ? base : `${base}#${n}`, kind }); };

  // top-level `on:` trigger filters
  let i = 0;
  const topKeys = [];
  for (; i < body.length; i++) { const m = /^([A-Za-z0-9_'"-]+):(.*)$/.exec(body[i]); if (m) topKeys.push({ key: m[1].replace(/['"]/g, ''), at: i, rest: m[2].trim() }); }
  const jobsKey = topKeys.filter((k) => k.key === 'jobs');
  if (jobsKey.length !== 1) bad('exactly one top-level jobs: key expected');
  if (jobsKey[0].rest !== '') bad('jobs: must be a block mapping');
  const onKey = topKeys.find((k) => k.key === 'on' || k.key === 'true');
  if (!onKey) bad('no top-level on: key');
  const endOf = (k) => { const nxt = topKeys.filter((t) => t.at > k.at)[0]; return nxt ? nxt.at : body.length; };
  // `on:` is DEFAULT-DENY: only the exact simple shapes below are accepted; anything else (unreviewed `{`, quoted key, `paths`,
  // `*-ignore`, `tags`, unknown event or line) throws. Accepted trigger shapes that can still NARROW a check are counted, not trusted:
  //   pull_request(_target) `branches` other than exactly [main], `types` other than the default three; push `branches` without main.
  const EVENTS = ['push', 'pull_request', 'pull_request_target', 'workflow_dispatch', 'workflow_call', 'schedule', 'merge_group', 'release', 'workflow_run'];
  const listItems = (v) => { const m = /^\[(.*)\]$/.exec(v.trim()); if (!m) return null; const items = m[1].split(',').map((x) => x.trim()).filter(Boolean); return items.every((x) => /^(["']?)[A-Za-z0-9_./*-]+\1$/.test(x)) ? items.map((x) => x.replace(/^["']|["']$/g, '')) : null; };
  const trig = {}; // event -> { branches, types }
  const setKey = (ev, key, v, n) => { const items = listItems(v); if (items === null) bad(`on: list value not plain words at line ${n + 1}`); trig[ev][key] = items; };
  const onRest = onKey.rest;
  if (onRest !== '') {
    const items = listItems(onRest) ?? [onRest];
    if (!items.every((x) => EVENTS.includes(x))) bad('on: value not a plain event name or list of event names');
    for (const e of items) trig[e] = {};
  } else {
    const onLines = []; for (let n = onKey.at + 1; n < endOf(onKey); n++) if (body[n].trim() !== '') onLines.push(n);
    if (onLines.length === 0) bad('on: has no events');
    const evIndent = indentOf(body[onLines[0]]);
    let ev = null; let curKey = null; let subtree = null;
    for (const n of onLines) {
      const t = body[n].trim(); const ind = indentOf(body[n]);
      if (ind < evIndent || evIndent === 0) bad(`on: indentation at line ${n + 1}`);
      if (subtree !== null && ind > subtree) {
        if (/^["']/.test(t) || /^[{[]/.test(t) || /:\s*[{]/.test(t)) bad(`on: flow or quoted shape at line ${n + 1}`);
        if (!/^(-\s+.*|[A-Za-z0-9_-]+:.*)$/.test(t)) bad(`on: unrecognised line ${n + 1}`);
        continue;
      }
      subtree = null;
      if (ind === evIndent) {
        const m = new RegExp(`^(${EVENTS.join('|')}):\\s*(.*)$`).exec(t);
        if (!m) bad(`on: unrecognised event line ${n + 1}`);
        ev = m[1]; curKey = null; trig[ev] = {};
        const v = m[2].trim();
        if (v === '' || v === '{}') continue;
        const inner = /^\{\s*(.*?)\s*\}$/.exec(v)?.[1];
        if (inner === undefined) bad(`on: event value shape at line ${n + 1}`);
        for (const part of inner.split(/,\s*(?=(?:branches|types)\s*:)/)) {
          const kv = /^(branches|types)\s*:\s*(\[.*\])$/.exec(part.trim());
          if (!kv) bad(`on: inline event map not branches/types lists at line ${n + 1}`);
          setKey(ev, kv[1], kv[2], n);
        }
        continue;
      }
      let m;
      if ((m = /^(branches|types|workflows):\s*(\[.*\])?$/.exec(t))) {
        curKey = m[1]; if (m[2]) { setKey(ev, curKey, m[2], n); curKey = null; } else trig[ev][curKey] = trig[ev][curKey] ?? []; continue;
      }
      if ((m = /^-\s+((["']?)[A-Za-z0-9_./*-]+\2)$/.exec(t)) && curKey) { trig[ev][curKey].push(m[1].replace(/^["']|["']$/g, '')); continue; }
      if (/^-\s+cron:\s*(['"])[^'"]+\1$/.test(t) && ev === 'schedule') continue;
      if (/^(inputs|secrets|outputs):$/.test(t)) { subtree = ind; curKey = null; continue; }
      bad(`on: unreviewed line ${n + 1} (${t.slice(0, 40)})`);
    }
  }
  const sameSet = (a1, b1) => a1.length === b1.length && a1.every((x) => b1.includes(x));
  for (const [e, o] of Object.entries(trig)) {
    if ((e === 'pull_request' || e === 'pull_request_target') && o.branches && !sameSet(o.branches, ['main'])) add('on', 'trigger-narrowed');
    if ((e === 'pull_request' || e === 'pull_request_target') && o.types && !sameSet(o.types, ['opened', 'synchronize', 'reopened'])) add('on', 'trigger-narrowed');
    if (e === 'push' && o.branches && !o.branches.includes('main')) add('on', 'trigger-narrowed');
  }
  const declaredEvents = Object.keys(trig);

  // jobs
  const start = jobsKey[0].at + 1; const end = endOf(jobsKey[0]);
  const jobLines = []; for (let n = start; n < end; n++) if (body[n].trim() !== '') jobLines.push(n);
  if (jobLines.length === 0) bad('jobs: has no entries');
  const jobIndent = indentOf(body[jobLines[0]]);
  if (jobIndent === 0) bad('jobs: entries not indented');
  let cur = null; const jobs = [];
  for (const n of jobLines) {
    const ind = indentOf(body[n]);
    if (ind < jobIndent) bad('inconsistent indentation under jobs:');
    if (ind === jobIndent) {
      const m = /^\s*(["']?)([A-Za-z0-9_-]+)\1\s*:\s*$/.exec(body[n]);
      if (!m) bad(`job entry not a plain block mapping at line ${n + 1}`);
      cur = { name: m[2], lines: [] }; jobs.push(cur);
    } else cur.lines.push({ text: body[n], ind, no: n + 1 });
  }
  // `if:` is DEFAULT-DENY: safe only when every `&&`/`||` operand is one of these reviewed atoms; anything else is counted
  // as `if-unreviewed` (declare it with an exit condition) or `if-false`.
  const ATOMS = [/^always\(\)$/, /^success\(\)$/, /^failure\(\)$/, /^cancelled\(\)$/, /^!\s*cancelled\(\)$/,
    /^github\.event_name\s*==\s*'[A-Za-z_]+'$/, /^github\.ref\s*==\s*'refs\/heads\/main'$/, /^needs\.[A-Za-z0-9_-]+\.result\s*==\s*'[a-z_]+'$/];
  const safeIf = (e) => e.split(/&&|\|\|/).map((x) => x.trim()).every((x) => ATOMS.some((r) => r.test(x)));
  const FALSEISH = /(^|[^A-Za-z0-9_.])(false|0|null|~)([^A-Za-z0-9_.]|$)|!\s*\(?\s*true\b|\b1\s*==\s*2\b/i;
  const SHELLS = new Set(['bash', 'pwsh', 'sh', 'python', 'cmd', 'powershell']);
  const noExpr = (x) => x.replace(/\$\{\{[\s\S]*?\}\}/g, '');
  const RUN_SWALLOW = /\|\|/;
  const RUN_ZERO = /;\s*(true\b|:(\s|$))|\bexit\s+["']?0+["']?(\s|$|;)|\bset\s+\+e\b|\bset\s+\+o\s+errexit\b|(^|[^|])\|\s*(true\b|:(\s|$)|\/(usr\/)?bin\/true\b)/;
  const scanCmd = (job, text) => { const c = noExpr(text); if (RUN_SWALLOW.test(c)) add(job, 'run-or-fallback'); if (RUN_ZERO.test(c)) add(job, 'run-exit-zero'); };
  // job-level event narrowing: an `if` that only admits some of the declared trigger events skips the job for the others
  // An `if` narrows the job when some declared event (or a green run) is not covered. Event atoms cover only their literal events; a
  // `github.ref == 'refs/heads/main'` atom covers the non-PR events only (on pull_request the ref is refs/pull/N/merge); failure-only
  // atoms (`failure()`, `cancelled()`, `needs.x.result == 'failure'|'cancelled'`) never cover a green run and are always counted.
  const FAILURE_ATOM = /\bfailure\(\)|(^|[^!])\bcancelled\(\)|needs\.[A-Za-z0-9_-]+\.result\s*==\s*'(failure|cancelled)'/;
  const PR_EVENTS = ['pull_request', 'pull_request_target'];
  const narrowedIf = (e) => {
    if (FAILURE_ATOM.test(e)) return true;
    const union = new Set();
    for (const alt of e.split('||')) {
      const lits = [...alt.matchAll(/github\.event_name\s*==\s*'([A-Za-z_]+)'/g)].map((x) => x[1]);
      const ref = /github\.ref\s*==\s*'refs\/heads\/main'/.test(alt);
      if (lits.length === 0 && !ref) return false; // an alternative without event or ref atoms covers every event
      if (lits.length > 0) lits.forEach((x) => union.add(x));
      else declaredEvents.filter((x) => !PR_EVENTS.includes(x)).forEach((x) => union.add(x));
    }
    return declaredEvents.some((x) => !union.has(x));
  };
  const evalIf = (job, e) => {
    if (/github\.event_name\s*==\s*'pull_request'/.test(e) && !/\|\||!=|!\(/.test(e)) add(job, 'pull_request-only');
    if (FALSEISH.test(e)) add(job, 'if-false');
    else if (!safeIf(e)) add(job, 'if-unreviewed');
    else if (narrowedIf(e)) add(job, 'if-event-narrowed');
  };
  for (const job of jobs) {
    if (job.lines.length === 0) bad(`job ${job.name} is empty`);
    const childIndent = Math.min(...job.lines.map((l) => l.ind));
    let ifCol = null; let block = null; // block = { key, col } while inside a block-scalar text body
    for (const l of job.lines) {
      const dash = /^\s*-\s+/.test(l.text);
      const t = l.text.trim().replace(/^-\s+/, '');
      const col = l.ind + (dash ? 2 : 0);
      if (block && l.ind > block.col) { if (block.key === 'run') scanCmd(job.name, l.text.trim()); if (block.key === 'if') block.acc.push(l.text.trim()); continue; } // shell text or a folded expression, not YAML structure
      if (block?.key === 'if') evalIf(job.name, unquote(block.acc.join(' ')));
      block = null;
      let m;
      if (ifCol !== null && l.ind > ifCol) bad(`multi-line scalar under if at line ${l.no} (job ${job.name})`);
      ifCol = null;
      // shapes the scanner cannot read line by line: fail closed instead of printing zero
      if (/^["'][^"']*["']\s*:/.test(t)) bad(`quoted key at line ${l.no} (job ${job.name})`);
      if (/^[\[{]/.test(t) || /^-\s*[\[{]/.test(l.text.trim())) bad(`flow collection at line ${l.no} (job ${job.name})`);
      if ((m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(t))) {
        const v = m[2].trim();
        const isBlock = /^[>|][+-]?\d*$/.test(v);
        if (['with', 'env', 'permissions', 'matrix'].includes(m[1]) && v.startsWith('{')) {
          // action inputs only: a plain one-line map whose keys cannot be control keys
          const inner = /^\{(.*)\}$/.exec(v)?.[1];
          if (inner === undefined || (m[1] === 'matrix' ? /\{/ : /[{[]/).test(noExpr(inner)) || [...inner.matchAll(/(?:^|,)\s*([A-Za-z0-9_-]+)\s*:/g)].some((x) => ['if', 'continue-on-error', 'run', 'shell', 'uses'].includes(x[1]))) bad(`with: flow map not plain at line ${l.no} (job ${job.name})`);
        } else if (v.startsWith('{') || (v.startsWith('[') && v !== '[]' && ['steps', 'run', 'if', 'continue-on-error', 'shell'].includes(m[1]))) bad(`flow collection value for ${m[1]} at line ${l.no} (job ${job.name})`);
        if ((m[1] === 'continue-on-error' || m[1] === 'shell' || m[1] === 'if') && v === '') bad(`${m[1]} has a block or empty value at line ${l.no} (job ${job.name})`);
        if ((m[1] === 'if' || m[1] === 'continue-on-error') && /^(['"])/.test(v) && !new RegExp(`^${v[0]}.*${v[0]}$`).test(v)) bad(`${m[1]} has an unterminated quote at line ${l.no} (job ${job.name})`);
        if ((m[1] === 'continue-on-error' || m[1] === 'shell') && isBlock) bad(`${m[1]} has a block value at line ${l.no} (job ${job.name})`);
        if (isBlock) { block = { key: m[1], col, acc: [] }; continue; }
        if (m[1] === 'continue-on-error' && unquote(v) !== 'false') add(job.name, 'continue-on-error');
        if (m[1] === 'if') { ifCol = col; evalIf(job.name, unquote(v)); }
        if (m[1] === 'shell' && !SHELLS.has(unquote(v))) add(job.name, 'shell-override');
        if (m[1] !== 'if') scanCmd(job.name, v);
      } else scanCmd(job.name, t);
      if (l.ind === childIndent && /^uses:/.test(t)) add(job.name, 'reusable-workflow');
    }
    if (block?.key === 'if') evalIf(job.name, unquote(block.acc.join(' ')));
  }
  return out;
}

// ---------------------------------------------------------------- validation and metrics
const EXPECTED_EVENT = new Set(['workflow_dispatch', 'pull_request', 'push', 'schedule']);

export function validateInput(declared, observed) {
  const p = [];
  if (!isObj(declared) || !isObj(declared.repos)) p.push('declared.repos missing');
  if (!isObj(observed) || !isObj(observed.repos)) p.push('observed.repos missing');
  if (p.length) return p;
  if (!Number.isFinite(Date.parse(observed.collectedAtUtc))) p.push('observed.collectedAtUtc missing or unreadable');
  for (const k of REPO_KEYS) {
    const d = declared.repos[k]; const o = observed.repos[k];
    if (!isObj(d) || !Array.isArray(d.requiredChecks) || !d.requiredChecks.every(isStr) || d.requiredChecks.length === 0) p.push(`${k}: declared.requiredChecks must be a non-empty string array`);
    if (isObj(d) && !Number.isInteger(d.checkAppId)) p.push(`${k}: declared.checkAppId (integer app id of the required checks) missing`);
    if (isObj(d) && d.exclusions !== undefined && !(Array.isArray(d.exclusions) && d.exclusions.every((e) => isObj(e) && isStr(e.id)))) p.push(`${k}: declared.exclusions malformed`);
    if (isObj(d) && d.reviewedWorkflows !== undefined && !(Array.isArray(d.reviewedWorkflows) && d.reviewedWorkflows.every((e) => isObj(e) && isStr(e.file) && HEX40.test(e.blobSha ?? '') && isStr(e.reason) && isStr(e.exitCondition)))) p.push(`${k}: declared.reviewedWorkflows entries need file, 40 hex blobSha, reason and exitCondition`);
    if (isObj(d) && d.acceptedDirectPushes !== undefined && !(Array.isArray(d.acceptedDirectPushes) && d.acceptedDirectPushes.every((e) => isObj(e) && HEX40.test(e.sha ?? '') && isStr(e.ruling)))) p.push(`${k}: declared.acceptedDirectPushes entries need a 40 hex sha and a ruling`);
    if (!isObj(o)) { p.push(`${k}: no observed data`); continue; }
    if (!HEX40.test(o.sha ?? '')) p.push(`${k}: observed.sha must be 40 hex`);
    if (!Array.isArray(o.checkRuns)) p.push(`${k}: observed.checkRuns missing`);
    if (!Array.isArray(o.exclusions)) p.push(`${k}: observed.exclusions missing`);
    if (!Array.isArray(o.commits)) p.push(`${k}: observed.commits missing`);
    else for (const c of o.commits) {
      if (!isObj(c) || !HEX40.test(c.sha ?? '') || !Array.isArray(c.prNumbers) || !Array.isArray(c.paths)) { p.push(`${k}: observed.commits entry malformed`); break; }
      // E3: `emptyMerge: true` is the collector's attestation of a merge commit (2+ parents) whose diff against its first parent is
      // empty (a merge that changes no path). It is valid ONLY with no PR and no paths; any other shape of the flag is malformed.
      if (c.emptyMerge !== undefined && !(c.emptyMerge === true && c.prNumbers.length === 0 && c.paths.length === 0)) { p.push(`${k}: commit ${c.sha.slice(0, 8)} emptyMerge must be true and only with no PR and no paths`); break; }
      if (c.prNumbers.length === 0 && c.paths.length === 0 && c.emptyMerge !== true) { p.push(`${k}: commit ${c.sha.slice(0, 8)} has no PR and no listed paths (unknown, not docs-only)`); break; }
    }
    if (o.descendant !== undefined && !(isObj(o.descendant) && HEX40.test(o.descendant.candidateSha ?? '') && HEX40.test(o.descendant.observedHead ?? '') && o.descendant.candidateSha === o.sha && o.descendant.observedHead !== o.descendant.candidateSha && Number.isInteger(o.descendant.descendantPaths) && o.descendant.descendantPaths >= 0)) p.push(`${k}: observed.descendant malformed (needs candidateSha equal to observed.sha, a different observedHead, an integer descendantPaths)`);
    if (o.complete !== true) p.push(`${k}: collector did not mark the data complete`);
  }
  const nc = declared?.negativeControls;
  if (!Array.isArray(nc) || nc.length === 0) p.push('declared.negativeControls must be a non-empty array');
  else {
    const ids = new Set();
    for (const c of nc) {
      if (!isObj(c) || !isStr(c.id) || !REPO_KEYS.includes(c.repo) || !isStr(c.command) || !isStr(c.workflow) || !EXPECTED_EVENT.has(c.event) || !isStr(c.failingJob)) { p.push('declared.negativeControls entry needs id, repo, command, workflow, event, failingJob'); break; }
      if (ids.has(c.id)) { p.push(`declared.negativeControls duplicate id ${c.id}`); break; }
      ids.add(c.id);
    }
    for (const k of REPO_KEYS) if (!nc.some((c) => isObj(c) && c.repo === k)) p.push(`${k}: no declared negative control`);
  }
  if (!Array.isArray(observed.negativeControlRuns)) p.push('observed.negativeControlRuns missing');
  else {
    const seenRun = new Set();
    for (const r of observed.negativeControlRuns) { const key = `${r.repo}#${r.runId}`; if (seenRun.has(key)) { p.push(`run ${key} serves more than one control`); break; } seenRun.add(key); }
  }
  return p;
}

export function computeMetrics(declared, observed) {
  const problems = validateInput(declared, observed);
  if (problems.length) throw new IncompleteData(problems);
  const details = { requiredChecksFailing: [], undeclaredExclusions: [], newDirectCodePushes: [], negativeControlsNotRed: [] };
  for (const k of REPO_KEYS) {
    const d = declared.repos[k]; const o = observed.repos[k];
    for (const name of d.requiredChecks) {
      const runs = o.checkRuns.filter((r) => r.name === name && r.headSha === o.sha && r.appId === d.checkAppId);
      const ok = runs.length > 0 && runs.every((r) => r.conclusion === 'success');
      if (!ok) details.requiredChecksFailing.push({ repo: k, check: name, why: runs.length === 0 ? 'no run by the declared app at the candidate head' : `conclusion ${runs.map((r) => r.conclusion).join(',')}` });
    }
    const declaredEx = new Map([...(d.exclusions ?? []).map((e) => [e.id, e]), ...(d.reviewedWorkflows ?? []).map((e) => [`${e.file}#unscannable-reviewed`, { id: `${e.file}#unscannable-reviewed`, exitCondition: e.exitCondition }])]);
    for (const e of o.exclusions) if (!declaredEx.has(e.id)) details.undeclaredExclusions.push({ repo: k, id: e.id, why: 'observed but not declared' });
    for (const e of declaredEx.values()) if (!isStr(e.exitCondition)) details.undeclaredExclusions.push({ repo: k, id: e.id, why: 'declared without an exit condition' });
    const accepted = new Set((d.acceptedDirectPushes ?? []).map((e) => e.sha));
    for (const c of o.commits) {
      if (c.prNumbers.length > 0) continue; // merge commit of a merged PR (collector-attested)
      if (c.paths.some((p) => !isDocsOnlyPath(p)) && !accepted.has(c.sha)) details.newDirectCodePushes.push({ repo: k, sha: c.sha, why: 'no merged PR, touches code, no accepted ruling' });
    }
  }
  for (const c of declared.negativeControls) {
    const head = observed.repos[c.repo].sha;
    const runs = observed.negativeControlRuns.filter((r) => r.id === c.id && r.repo === c.repo);
    const red = runs.length === 1 && runs[0].headSha === head && runs[0].conclusion === 'failure' && isStr(String(runs[0].runId ?? ''))
      && runs[0].workflow === c.workflow && runs[0].event === c.event && Array.isArray(runs[0].failedJobs) && runs[0].failedJobs.includes(c.failingJob);
    if (!red) details.negativeControlsNotRed.push({ repo: c.repo, id: c.id, why: runs.length === 0 ? 'no run recorded' : 'run not the declared workflow/event/head, or the declared job did not fail' });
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

/** D7b: turn a c14-direct-push-classifier report into the part of the record that is bound to the candidate. Refuses (IncompleteData, no
 * zero) when the report is malformed, its baseline does not verify, its heads or starts are not the candidate, or the collector's
 * own starts are not the candidate. Only shas, classes and paths leave the report (never subjects or authors). */
export function classifierSection(report, observed, { reportSha256 = null, declared = null } = {}) {
  const bad = (m) => { throw new IncompleteData([`classifier report: ${m}`]); };
  if (!isObj(report) || typeof report.generatedBy !== 'string' || report.generatedBy.split('/')[0] !== CLASSIFIER_VERSION.split('/')[0]) bad('not a c14-direct-push-classifier report');
  const b = report.baseline; const p = report.prospective; const refs = report.meta?.refs;
  if (!isObj(b) || !isObj(p) || !isObj(refs) || !isObj(p.per) || !Array.isArray(p.violations) || !Array.isArray(p.dispositionedB ?? [])) bad('missing baseline, prospective or meta.refs');
  if (!verifyBaseline(b) || p.baselineId !== b.baselineId) bad('baseline does not verify');
  const counts = { direct: 0, A: 0, B: 0, C: 0, R: 0 };
  for (const k of REPO_KEYS) {
    const sha = observed.repos[k].sha;
    if (b.heads?.[k] !== sha || p.heads?.[k] !== sha || refs[k]?.candidate !== sha) bad(`${k}: heads are not the candidate ${sha.slice(0, 12)}`);
    // two windows (C14 two-window strengthening): the historical start is EXACTLY the declared, pinned ruling start (never the candidate,
    // never a late or run-time chosen commit, never "any ancestor"); the prospective window stays bound to the candidate by the heads above
    const hs = declared?.repos?.[k]?.historicalStart;
    if (!HEX40.test(hs ?? '')) bad(`${k}: declared.repos.${k}.historicalStart (40 hex ruling start commit) is missing`);
    if (hs === sha) bad(`${k}: historical start equals the candidate (an empty historical window reads zero by construction)`);
    if (refs[k]?.start !== hs) bad(`${k}: classifier historical start is not the declared pinned historicalStart`);
    if (observed.repos[k].startCommit !== hs) bad(`${k}: collector historical start is not the declared pinned historicalStart`);
    const per = p.per[k];
    if (!isObj(per) || !['direct', 'A', 'B', 'C'].every((c) => Number.isInteger(per[c]) && per[c] >= 0)) bad(`${k}: per-class counts missing`);
    if (per.R !== undefined && !(Number.isInteger(per.R) && per.R >= 0)) bad(`${k}: per-class R count is not a non-negative integer`);
    for (const c of Object.keys(counts)) counts[c] += per[c] ?? 0;
    // registration-only class R (additional, never a violation): every counted R row must be listed with its rule and path
    const regListed = (p.registrationRecords ?? []).filter((v) => v?.repo === k).length;
    if ((per.R ?? 0) !== regListed) bad(`${k}: per-class R count ${per.R ?? 0} differs from ${regListed} listed registration records`);
    // the counts are the authority: every B/C in per must be a listed violation or a dispositioned B of this repo (ok is never trusted from the lists alone)
    const listed = p.violations.filter((v) => v?.repo === k).length + (p.dispositionedB ?? []).filter((v) => v?.repo === k).length;
    if (per.B + per.C !== listed) bad(`${k}: per-class B+C count ${per.B + per.C} differs from ${listed} listed violation/dispositioned entries`);
  }
  if (p.prospective_unauthorized_direct_code_pushes !== p.violations.length) bad('violation count differs from the violation list');
  if (!Array.isArray(p.registrationRecords ?? [])) bad('registrationRecords is not a list');
  const regRow = (v) => {
    if (!isObj(v) || !REPO_KEYS.includes(v.repo) || !HEX40.test(v.sha ?? '') || v.cls !== 'B' || !REGISTRATION_RULE_IDS.includes(v.topRule) || typeof v.topPath !== 'string' || !v.topPath.startsWith(MAILBOX_DIR)) bad('malformed registration record entry');
    return { repo: v.repo, sha: v.sha, rule: v.topRule, path: v.topPath };
  };
  const registration = (p.registrationRecords ?? []).map(regRow);
  if (new Set(registration.map((x) => `${x.repo}:${x.sha}`)).size !== registration.length) bad('duplicate registration record entry');
  for (const x of registration) if (p.violations.some((v) => v?.repo === x.repo && v?.sha === x.sha) || (p.dispositionedB ?? []).some((v) => v?.repo === x.repo && v?.sha === x.sha)) bad(`registration record ${x.sha.slice(0, 12)} is also listed as a violation or disposition`);
  // the historical section must be present and self-consistent in the same record; the original count stays visible
  const h = report.historical;
  const nn = (x) => Number.isInteger(x) && x >= 0;
  if (!isObj(h) || !isObj(h.original) || !isObj(h.original.byRepo) || !isObj(h.classes?.byRepo) || !isObj(h.reconciled) || !Array.isArray(h.verify)) bad('historical section missing or malformed (both windows are required in one record)');
  if (!nn(h.original.count) || !REPO_KEYS.every((k) => nn(h.original.byRepo[k]) && isObj(h.classes.byRepo[k]) && nn(h.classes.byRepo[k].B) && nn(h.classes.byRepo[k].C))) bad('historical section: counts missing');
  if (REPO_KEYS.reduce((n, k) => n + h.original.byRepo[k], 0) !== h.original.count) bad('historical section: per-repo original counts differ from the original count');
  const unv = h.verify.filter((v) => isObj(v) && v.disposition?.status === 'UNVERIFIED');
  if (!h.verify.every((v) => isObj(v) && REPO_KEYS.includes(v.repo) && HEX40.test(v.sha ?? '') && ['B', 'C'].includes(v.cls))) bad('historical section: malformed verify entry');
  if (!nn(h.reconciled.B_or_C_unverified) || h.reconciled.B_or_C_unverified !== unv.length || h.reconciled.direct_push_B_plus_C !== h.verify.length) bad('historical section: unverified or B+C count differs from the verify list');
  const historical = { windowStart: Object.fromEntries(REPO_KEYS.map((k) => [k, declared.repos[k].historicalStart])), originalCount: h.original.count, originalByRepo: h.original.byRepo, bPlusC: h.verify.length, unverified: unv.map((v) => ({ repo: v.repo, sha: v.sha, cls: v.cls })), thresholdMet: unv.length === 0 };
  const row = (v, disposition) => { if (!isObj(v) || !REPO_KEYS.includes(v.repo) || !HEX40.test(v.sha ?? '') || !['B', 'C'].includes(v.cls)) bad('malformed B/C entry'); if (typeof v.topPath !== 'string' || v.topPath === '') bad(`B/C entry ${v.sha.slice(0, 12)} carries no topPath (the evidence notes entry would be unregistrable)`); return { repo: v.repo, sha: v.sha, cls: v.cls, path: v.topPath, disposition }; };
  return { baselineId: b.baselineId, rulesDigest: b.rulesDigest, reportSha256, counts, historical, registration, violations: p.violations.map((v) => row(v, false)), dispositioned: (p.dispositionedB ?? []).map((v) => row(v, true)) };
}

const ZERO = 'required_checks_failing 0, undeclared_exclusions 0, new_direct_code_pushes 0, negative_controls_not_red 0';
const line = (m) => `required_checks_failing ${m.required_checks_failing}, undeclared_exclusions ${m.undeclared_exclusions}, new_direct_code_pushes ${m.new_direct_code_pushes}, negative_controls_not_red ${m.negative_controls_not_red}`;

/** Build the criterion 14 evidence file. `now` only bounds the collection time (not future, not older than 72 h). */
export function measure({ declared, observed, now = new Date(), environment = 'FIXTURE', command = 'node scripts/separation/ci-gate-inventory.mjs', classifier = null, requireClassifier = false }) {
  if (requireClassifier && !classifier) throw new IncompleteData(['the direct-push classifier was not run (--classifier-report): a record without it would read zero by construction']);
  const { measured, details } = computeMetrics(declared, observed);
  if (classifier) { // D7b: unauthorised B/C direct pushes (classifier) join the collector's own list, each sha once
    const seen = new Set(details.newDirectCodePushes.map((x) => `${x.repo}:${x.sha}`));
    for (const v of classifier.violations) if (!seen.has(`${v.repo}:${v.sha}`)) details.newDirectCodePushes.push({ repo: v.repo, sha: v.sha, why: `classifier class ${v.cls} direct push` });
    for (const v of classifier.historical?.unverified ?? []) if (!seen.has(`${v.repo}:${v.sha}`)) { seen.add(`${v.repo}:${v.sha}`); details.newDirectCodePushes.push({ repo: v.repo, sha: v.sha, why: `classifier historical class ${v.cls} direct push, no disposition` }); }
    measured.new_direct_code_pushes = details.newDirectCodePushes.length;
  }
  const gate = { ...measured }; // the four gated metrics; the class counts below are reported, never a pass condition
  if (classifier) Object.assign(measured, { direct_push_class_a: classifier.counts.A, direct_push_class_b: classifier.counts.B, direct_push_class_c: classifier.counts.C, direct_push_class_r: classifier.counts.R });
  const t = new Date(now); const collected = new Date(observed.collectedAtUtc);
  if (Number.isNaN(t.getTime())) throw new IncompleteData(['now is not a valid timestamp']);
  if (collected.getTime() > t.getTime()) throw new IncompleteData(['observed.collectedAtUtc is in the future']);
  if ((t.getTime() - collected.getTime()) / 3_600_000 > VALIDITY_HOURS) throw new IncompleteData([`observed data older than ${VALIDITY_HOURS} h`]);
  const shaSet = Object.fromEntries(REPO_KEYS.map((k) => [k, observed.repos[k].sha]));
  const evidence = {
    criterion: 14, kind: 'MEASURED', environment, mockOnly: false, skipped: 0,
    command, expected: ZERO, actual: line(gate), measured, shaSet,
    ...(classifier ? { notes: `classifier baseline ${classifier.baselineId} rules ${classifier.rulesDigest} report ${classifier.reportSha256 ?? 'n/a'}; direct ${classifier.counts.direct}; B/C (repo:sha:class:path, dispositioned marked): ${[...classifier.violations, ...classifier.dispositioned].map((v) => `${v.repo}:${v.sha}:${v.cls}:${v.path}${v.disposition ? ':dispositioned' : ''}`).join(' ') || 'none'} | registration-only (repo:sha:rule:path, not violations, each listed): ${classifier.registration.map((v) => `${v.repo}:${v.sha}:${v.rule}:${v.path}`).join(' ') || 'none'}` } : {}),
    executedAtUtc: iso(collected), validUntilUtc: iso(new Date(collected.getTime() + VALIDITY_HOURS * 3_600_000)),
    inputs: {
      tool: TOOL_VERSION, docsOnlyRule: DOCS_ONLY_RULE,
      startCommits: Object.fromEntries(REPO_KEYS.map((k) => [k, observed.repos[k].startCommit ?? null])),
      requiredChecks: Object.fromEntries(REPO_KEYS.map((k) => [k, declared.repos[k].requiredChecks])),
      declaredExclusionIds: Object.fromEntries(REPO_KEYS.map((k) => [k, (declared.repos[k].exclusions ?? []).map((e) => e.id)])),
      acceptedDirectPushes: Object.fromEntries(REPO_KEYS.map((k) => [k, (declared.repos[k].acceptedDirectPushes ?? []).map((e) => e.sha)])),
      pathSources: Object.fromEntries(REPO_KEYS.filter((k) => observed.repos[k].pathSources !== undefined).map((k) => [k, observed.repos[k].pathSources])),
      acceptedDescendants: Object.fromEntries(REPO_KEYS.filter((k) => observed.repos[k].descendant !== undefined).map((k) => [k, observed.repos[k].descendant])),
      emptyMergeCommits: Object.fromEntries(REPO_KEYS.map((k) => [k, observed.repos[k].commits.filter((c) => c.emptyMerge === true).map((c) => c.sha)])),
      negativeControlRuns: observed.negativeControlRuns.map((r) => ({ id: r.id, repo: r.repo, runId: r.runId, headSha: r.headSha, conclusion: r.conclusion, workflow: r.workflow, event: r.event, failedJobs: r.failedJobs })),
    },
    findings: details,
  };
  return { evidence, ok: Object.values(gate).every((v) => v === 0) };
}

/** The evidence record schema (ah-c2-evidence-record.mjs) refuses the collector-only keys `inputs` and `findings`. This returns the
 * same evidence without exactly those two keys; every other field is kept byte-for-byte, nothing is added or loosened. A record whose
 * metrics are not all zero stays refused by `check` ("actual differs from expected"): that is the real result, not a format defect. */
export const REGISTRABLE_DROP = ['inputs', 'findings'];
export function toRegistrableRecord(evidence) {
  if (!isObj(evidence)) throw new IncompleteData(['evidence must be an object']);
  return Object.fromEntries(Object.entries(evidence).filter(([k]) => !REGISTRABLE_DROP.includes(k)));
}

// ---------------------------------------------------------------- G8: ci-required per merged PR (informational, not a metric)
export const MERGED_PR_CHECK = 'ci-required';

/** PURE. data = { repos: { <repoKey>: { startCommit, sha, complete, mergedPrs: [{ number, mergeCommit, headSha, checkRuns }] } } }.
 * One result per merged PR: success only when every `checkName` run AT THE PR HEAD (by the declared app, when one is given)
 * succeeded. A run on an earlier PR commit, another check name or another app does not count. */
export function mergedPrCiRequired(data, { checkName = MERGED_PR_CHECK, checkAppIds = {} } = {}) {
  const p = [];
  const keys = isObj(data) && isObj(data.repos) ? Object.keys(data.repos) : [];
  if (keys.length === 0) p.push('mergedPrs.repos missing or empty');
  for (const k of keys) {
    const r = data.repos[k];
    if (!REPO_KEYS.includes(k)) { p.push(`mergedPrs: unknown repo ${k}`); continue; }
    if (!isObj(r) || r.complete !== true) { p.push(`${k}: merged-PR data not marked complete`); continue; }
    if (!Array.isArray(r.mergedPrs)) { p.push(`${k}: mergedPrs missing`); continue; }
    const seen = new Set();
    for (const pr of r.mergedPrs) {
      if (!isObj(pr) || !Number.isInteger(pr.number) || !HEX40.test(pr.headSha ?? '') || !HEX40.test(pr.mergeCommit ?? '') || !Array.isArray(pr.checkRuns)) { p.push(`${k}: merged PR entry malformed`); break; }
      if (seen.has(pr.number)) { p.push(`${k}: PR ${pr.number} listed twice`); break; }
      seen.add(pr.number);
    }
  }
  if (p.length) throw new IncompleteData(p);
  const out = { checkName, mergedPrs: 0, missing: 0, repos: {}, findings: [] };
  for (const k of keys) {
    const r = data.repos[k]; const app = Number.isInteger(checkAppIds[k]) ? checkAppIds[k] : null;
    const prs = r.mergedPrs.map((pr) => {
      const runs = pr.checkRuns.filter((c) => c.name === checkName && c.headSha === pr.headSha && (app === null || c.appId === app));
      const ok = runs.length > 0 && runs.every((c) => c.conclusion === 'success');
      const result = runs.length === 0 ? 'missing' : ok ? 'success' : [...new Set(runs.map((c) => String(c.conclusion)))].join(',');
      if (!ok) out.findings.push({ repo: k, number: pr.number, mergeCommit: pr.mergeCommit, headSha: pr.headSha, why: runs.length === 0 ? `no ${checkName} run${app === null ? '' : ` by app ${app}`} at the PR head` : `conclusion ${result} at the PR head` });
      return { number: pr.number, mergeCommit: pr.mergeCommit, headSha: pr.headSha, result, ok };
    });
    out.repos[k] = { startCommit: r.startCommit ?? null, sha: r.sha ?? null, appIdChecked: app, prs };
    out.mergedPrs += prs.length;
  }
  out.missing = out.findings.length;
  return out;
}

const declaredAppIds = (declared) => Object.fromEntries(REPO_KEYS.map((k) => [k, declared?.repos?.[k]?.checkAppId]).filter(([, v]) => Number.isInteger(v)));
const mergedPrBlock = (r) => [
  `G8 (informational, not a criterion 14 metric): ${r.checkName} at the PR head of each merged PR in start...head`,
  ...Object.entries(r.repos).flatMap(([k, x]) => x.prs.map((p) => `  ${k} #${p.number} ${p.result} (head ${p.headSha.slice(0, 9)}, merge ${p.mergeCommit.slice(0, 9)})`)),
  `${r.mergedPrs} merged PRs, ${r.missing} without a PR-head ${r.checkName} success`,
].join('\n') + '\n';

// ---------------------------------------------------------------- collection (injected runner; UNVERIFIED against live repos)
const jsonLines = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => JSON.parse(s));
const FILE_CAP = 300; // REST commit files cap: at or above it the list may be truncated, so it is treated as unknown

/** The commit list of one repo (compare start...sha) with merged-PR attribution (batched GraphQL, 50 per query) and, for every
 * commit with no merged-PR attribution, its changed paths (old and new path of a rename). Paths come from `spec.gitPaths(sha)`
 * (local git, see localGitPaths) when it returns an array; null or no source means the REST commit endpoint, exactly as before.
 * `spec.counters` ({local, rest}, optional) counts how many of those commits were answered by local git vs the REST fallback.
 * Any failure throws (never an empty list); API order is kept. */
export function collectCommits(spec, run) {
  const slug = GITHUB_REPOS[spec.repo]; const [owner, name] = slug.split('/');
  const shas = run('gh', ['api', `repos/${slug}/compare/${spec.startCommit}...${spec.sha}`, '--paginate', '--jq', '.commits[].sha']).split('\n').map((s) => s.trim()).filter(Boolean);
  const attributed = {};
  for (let i = 0; i < shas.length; i += 50) {
    const batch = shas.slice(i, i + 50);
    const q = `query { repository(owner:"${owner}", name:"${name}") { ${batch.map((s, j) => `c${j}: object(oid:"${s}") { ... on Commit { associatedPullRequests(first:20) { nodes { number state baseRefName mergeCommit { oid } } } } }`).join(' ')} } }`;
    const res = JSON.parse(run('gh', ['api', 'graphql', '-f', `query=${q}`]));
    batch.forEach((s, j) => {
      const nodes = res.data.repository[`c${j}`]?.associatedPullRequests?.nodes;
      if (!Array.isArray(nodes)) throw new IncompleteData([`${spec.repo}: no PR association data for ${s.slice(0, 8)}`]);
      // attribution only by a MERGED PR into main whose merge commit is this commit
      attributed[s] = nodes.filter((n) => n.state === 'MERGED' && n.baseRefName === 'main' && n.mergeCommit?.oid === s).map((n) => n.number);
    });
  }
  return shas.map((sha) => {
    if (attributed[sha].length > 0) return { sha, prNumbers: attributed[sha], paths: [] };
    const local = spec.gitPaths ? spec.gitPaths(sha) : null;
    if (local !== null && local !== undefined) {
      if (!Array.isArray(local)) throw new IncompleteData([`${spec.repo}: local path source returned a non-list for ${sha.slice(0, 8)}`]);
      if (spec.counters) spec.counters.local++;
      // E3: an empty first-parent diff of a MERGE (2+ parents, from the clone's own rev-list) is a merge that changes no path
      if (local.length === 0 && typeof spec.gitPaths.parentCount === 'function' && spec.gitPaths.parentCount(sha) >= 2) {
        if (spec.counters) spec.counters.emptyMerge = (spec.counters.emptyMerge ?? 0) + 1;
        return { sha, prNumbers: [], paths: [], emptyMerge: true };
      }
      return { sha, prNumbers: [], paths: local };
    }
    if (spec.counters) spec.counters.rest++;
    const c = JSON.parse(run('gh', ['api', `repos/${slug}/commits/${sha}`, '--jq', '{files: [.files[] | {f: .filename, p: .previous_filename}], parents: (.parents | length)}']));
    if (c.files.length >= FILE_CAP) throw new IncompleteData([`${spec.repo}: commit ${sha.slice(0, 8)} file list may be truncated`]);
    // E3 (REST): same rule. Only a reply that positively states 2+ parents and no files; a missing `parents` field changes nothing.
    if (c.files.length === 0 && Number.isInteger(c.parents) && c.parents >= 2) {
      if (spec.counters) spec.counters.emptyMerge = (spec.counters.emptyMerge ?? 0) + 1;
      return { sha, prNumbers: [], paths: [], emptyMerge: true };
    }
    return { sha, prNumbers: [], paths: c.files.flatMap((x) => [x.f, x.p].filter(Boolean)) };
  });
}

/** Normalised `owner/name` of a GitHub remote url (https, ssh, scp style; userinfo dropped), or null when it is not a github.com url. */
export function githubSlugOf(url) {
  const m = /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/(?:[^@/]+@)?|git@)github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/i.exec(String(url ?? '').trim());
  return m ? m[1].toLowerCase() : null;
}

/** Default git invoker for a clone: replace refs and grafts are switched off (`-c core.useReplaceRefs=false`, GIT_NO_REPLACE_OBJECTS=1),
 * output is raw bytes (the caller decodes), and a hung git is killed after `timeoutMs` (the timeout throws, so it is never data). */
export function defaultGit(gitDir, { bin = 'git', timeoutMs = 120_000 } = {}) {
  return (args) => execFileSync(bin, ['-c', 'core.useReplaceRefs=false', '-C', gitDir, ...args], {
    encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, timeout: timeoutMs, killSignal: 'SIGKILL', env: scrubbedGitEnv(),
  });
}

/** Optional local-git path source (no API calls). GraphQL cannot list a commit's files, so the only way to drop the per-commit
 * REST GET is the clone's own object database. Returns (sha) => string[] | null. null = this sha cannot be answered locally
 * (object or its first parent absent) and the caller falls back to REST. A shallow clone is refused outright (a grafted parent
 * would read as a root commit), as is any git failure on a present object. The path set is every path touched against the FIRST
 * parent (what the REST endpoint lists for a merge), renames split into old and new (--no-renames), so it equals the REST
 * path union whatever the rename detection heuristics say.
 * Refused at construction (IncompleteData, exit 3): a clone with `info/grafts` or any `refs/replace/*` (they rewrite parents or
 * trees), and, when `expectedSlug` is given, a clone whose `origin` url is not that GitHub repo (a clone mapped to the wrong key).
 * Paths are read with `-z` as bytes and decoded as UTF-8; an invalid byte becomes U+FFFD (the path then matches no docs-only prefix
 * that needs the original byte, so it is classified as code, the safe direction). `git` may return a string or a Buffer. */
export function localGitPaths(gitDir, git = defaultGit(gitDir), { expectedSlug = null } = {}) {
  const fail = (why) => { throw new IncompleteData([`local git ${gitDir}: ${why}`]); };
  const txt = (x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x));
  const timedOut = (e) => e?.code === 'ETIMEDOUT' || e?.killed === true;
  let shallow;
  try { shallow = txt(git(['rev-parse', '--is-shallow-repository'])).trim(); } catch (e) { fail(`not a usable git repository (${String(e.message).split('\n')[0]})`); }
  if (shallow !== 'false') fail('shallow or unreadable clone refused (a cut parent would read as a root commit)');
  try {
    const grafts = txt(git(['rev-parse', '--git-path', 'info/grafts'])).trim();
    if (grafts && existsSync(resolvePath(gitDir, grafts))) fail('info/grafts present, refused (it rewrites parents)');
    if (txt(git(['for-each-ref', '--count=1', '--format=%(refname)', 'refs/replace/'])).trim() !== '') fail('refs/replace/* present, refused (it rewrites objects)');
  } catch (e) { if (e instanceof IncompleteData) throw e; fail(`could not check for grafts or replace refs (${String(e.message).split('\n')[0]})`); }
  if (expectedSlug !== null) {
    let urls; try { urls = txt(git(['config', '--get-all', 'remote.origin.url'])).split('\n').map((x) => x.trim()).filter(Boolean); } catch (e) { return fail('no origin remote url; the clone cannot be tied to its repository'); }
    if (urls.length === 0) fail('no origin remote url; the clone cannot be tied to its repository');
    if (urls.length > 1) fail(`origin has ${urls.length} urls (remote.origin.url is set more than once); the clone cannot be tied to one repository`);
    const url = urls[0];
    // a rewrite rule (`url.<base>.insteadOf` / `pushInsteadOf`, from any config level) changes where `origin` really points: refused
    let rewrites = '';
    try { rewrites = txt(git(['config', '--get-regexp', '^url\\..*\\.(insteadof|pushinsteadof)$'])).trim(); } catch (e) { if (e?.status !== 1) fail(`could not check for url rewrite rules (${String(e.message).split('\n')[0]})`); }
    if (rewrites !== '') fail('a url.<base>.insteadOf or pushInsteadOf rewrite rule is configured, so the origin url is not what git uses; refused');
    const got = githubSlugOf(url);
    if (got === null || got !== String(expectedSlug).toLowerCase()) fail(`origin is ${got === null ? 'not a github.com url' : got}, expected ${expectedSlug} (clone mapped to the wrong repo key?)`);
  }
  const has = (oid) => { try { git(['cat-file', '-e', `${oid}^{commit}`]); return true; } catch (e) { if (timedOut(e)) throw e; return false; } };
  const parentCounts = new Map(); // sha -> number of parents, filled by the answer below (E3: lets the caller tell a merge from an empty commit)
  const f = (sha) => {
    if (!HEX40.test(sha)) return null;
    try { if (!has(sha)) return null; } catch { return fail(`git timed out for ${sha.slice(0, 8)}`); }
    let parents;
    try {
      const toks = txt(git(['rev-list', '--parents', '-n', '1', sha])).trim().split(/\s+/);
      if (toks[0] !== sha) throw new Error('rev-list did not return the commit');
      parents = toks.slice(1);
      parentCounts.set(sha, parents.length);
    } catch (e) { return fail(`rev-list failed for ${sha.slice(0, 8)}`); }
    let out;
    try {
      if (parents.length === 0) out = git(['diff-tree', '-r', '--no-renames', '--no-commit-id', '--name-only', '-z', '--root', sha]);
      else { let hp; try { hp = has(parents[0]); } catch { return fail(`git timed out for ${sha.slice(0, 8)}`); } if (!hp) return null; out = git(['diff-tree', '-r', '--no-renames', '--name-only', '-z', parents[0], sha]); }
    } catch (e) { return fail(`diff-tree failed for ${sha.slice(0, 8)}`); }
    return [...new Set(txt(out).split('\0').filter(Boolean))];
  };
  f.parentCount = (sha) => parentCounts.get(sha) ?? null;
  return f;
}

export class RequestBudgetExceeded extends Error {
  constructor(max) { super(`request budget exceeded: more than ${max} gh calls would be needed, could not check`); this.max = max; }
}

/** Wrap `run` with a call counter, an optional hard budget (refuses the call that would exceed it) and bounded backoff on
 * GitHub rate-limit replies (secondary limit, `Retry-After: N` honoured, capped). Every attempt counts. Any other error, and a
 * rate limit that persists after `tries`, propagates (fail closed). */
export function budgetedRun(run, { max = null, tries = 3, sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms), maxWaitS = 300 } = {}) {
  const f = (cmd, args) => {
    for (let attempt = 1; ; attempt++) {
      if (max !== null && f.count >= max) throw new RequestBudgetExceeded(max);
      f.count++;
      try { return run(cmd, args); } catch (e) {
        const msg = `${e?.message ?? ''}\n${e?.stderr ?? ''}`;
        if (attempt >= tries || !/secondary rate limit|abuse detection|retry-after/i.test(msg)) throw e;
        const ra = /retry-after:?\s*(\d+)/i.exec(msg);
        const waitS = Math.min(maxWaitS, ra ? Number(ra[1]) : 60);
        f.waits.push(waitS); sleep(waitS * 1000);
      }
    }
  };
  f.count = 0; f.waits = [];
  return f;
}

/** Collect one repo through `run(cmd, args)`. Any throw propagates so the caller reports incomplete data. */
export function collectRepo(spec, run) {
  const slug = GITHUB_REPOS[spec.repo]; const [owner, name] = slug.split('/');
  const main = run('gh', ['api', `repos/${slug}/commits/main`, '--jq', '.sha']).trim();
  let descendant;
  if (main !== spec.sha) {
    // E1 (opt-in, `--allow-docs-only-descendant`, Clinic only): a head that is a registration-only descendant of the candidate is
    // accepted when the SAME rule the registration chain uses (ah-c2-registration-chain.mjs chainOk) says so. Default: exact head.
    const why = `${spec.repo}: candidate head ${spec.sha.slice(0, 8)} is not the current main head ${main.slice(0, 8)}`;
    if (typeof spec.acceptDescendant !== 'function' || spec.repo !== 'clinic') throw new IncompleteData([spec.repo === 'clinic' ? `${why}; if it is a docs-only descendant of the candidate, re-run with --allow-docs-only-descendant and --git-dirs with a clinic entry` : why]);
    let r; try { r = spec.acceptDescendant(spec.sha, main); } catch (e) { throw new IncompleteData([`${why}; descendant check could not run (${String(e.message).split('\n')[0]})`]); }
    if (!r || r.ok !== true || !Number.isInteger(r.descendantPaths)) throw new IncompleteData([`${why}; not an accepted docs-only descendant (${r?.message ?? 'refused'})`]);
    descendant = { candidateSha: spec.sha, observedHead: main, descendantPaths: r.descendantPaths };
  }
  const checkRuns = jsonLines(run('gh', ['api', `repos/${slug}/commits/${spec.sha}/check-runs?per_page=100`, '--paginate',
    '--jq', '.check_runs[] | {name, conclusion, headSha: .head_sha, appId: .app.id}']));
  const wfNames = run('gh', ['api', `repos/${slug}/contents/.github/workflows?ref=${spec.sha}`, '--jq', '.[].name']).split('\n').map((s) => s.trim()).filter(Boolean);
  const exclusions = [];
  for (const n of wfNames) {
    if (!/\.ya?ml$/.test(n)) throw new IncompleteData([`${spec.repo}: unexpected file .github/workflows/${n}`]);
    const text = run('gh', ['api', `repos/${slug}/contents/.github/workflows/${n}?ref=${spec.sha}`, '-H', 'Accept: application/vnd.github.raw']);
    try { exclusions.push(...scanWorkflowExclusions(n, text)); } catch (e) {
      if (!(e instanceof IncompleteData)) throw e;
      // a file the scanner cannot read completes only through a human review pinned to this exact blob; the exclusion is then
      // observed as `unscannable-reviewed` and must be declared (the acknowledgement carries the exit condition)
      const blob = gitBlobSha(text);
      if (!(spec.reviewed ?? []).some((r) => r.file === n && r.blobSha === blob)) throw new IncompleteData([`${e.problems[0]} [blob ${blob}: acknowledge it in declared.reviewedWorkflows after review]`]);
      exclusions.push({ id: `${n}#unscannable-reviewed`, kind: 'unscannable-reviewed' });
    }
  }
  const commits = collectCommits(spec, run);
  return { sha: spec.sha, startCommit: spec.startCommit, checkRuns, exclusions, commits, complete: true, ...(descendant ? { descendant } : {}), ...(spec.counters ? { pathSources: { ...spec.counters } } : {}) };
}

/** E1: the descendant acceptor for one clone, built on the registration chain (no second definition of "docs-only descendant").
 * Returns (candidateSha, head) => { ok, message, descendantPaths }. Needs the candidate and the head in the clone. */
export function descendantAcceptor(repoDir) {
  return (candidateSha, head) => {
    if (!HEX40.test(candidateSha) || !HEX40.test(head)) return { ok: false, message: 'candidate and head must be 40 hex' };
    const chain = buildChain({ repoDir, h0: candidateSha, head });
    const r = chainOk(chain);
    return { ok: r.ok, message: r.message, descendantPaths: chain.changedPaths.length };
  };
}

/** Collect the negative-control runs named in `controls` = [{id, repo, runId}]. The declared file says which workflow,
 * event and job each control must exercise; this only records what the run actually was. */
export function collectControlRuns(controls, run) {
  return controls.map((c) => {
    const slug = GITHUB_REPOS[c.repo];
    const r = JSON.parse(run('gh', ['api', `repos/${slug}/actions/runs/${c.runId}`, '--jq', '{headSha: .head_sha, conclusion, path, event}']));
    const failedJobs = JSON.parse(run('gh', ['api', `repos/${slug}/actions/runs/${c.runId}/jobs`, '--paginate', '--jq', '[.jobs[] | select(.conclusion == "failure") | .name]']));
    return { id: c.id, repo: c.repo, runId: c.runId, headSha: r.headSha, conclusion: r.conclusion, workflow: String(r.path ?? '').replace(/^\.github\/workflows\//, '').replace(/@.*$/, ''), event: r.event, failedJobs };
  });
}

/** G8: merged PRs into main whose merge commit lies in startCommit...sha, each with the `checkName` runs at its PR head sha.
 * Same attribution rule as collectRepo (MERGED, base main, mergeCommit == the commit). GET calls and a graphql query only. */
export function collectMergedPrs(spec, run, checkName = MERGED_PR_CHECK) {
  const slug = GITHUB_REPOS[spec.repo];
  if (!slug) throw new IncompleteData([`unknown repo ${spec.repo}`]);
  const [owner, name] = slug.split('/');
  const shas = run('gh', ['api', `repos/${slug}/compare/${spec.startCommit}...${spec.sha}`, '--paginate', '--jq', '.commits[].sha']).split('\n').map((s) => s.trim()).filter(Boolean);
  const prs = new Map();
  for (let i = 0; i < shas.length; i += 50) {
    const batch = shas.slice(i, i + 50);
    const q = `query { repository(owner:"${owner}", name:"${name}") { ${batch.map((s, j) => `c${j}: object(oid:"${s}") { ... on Commit { associatedPullRequests(first:20) { nodes { number state baseRefName mergeCommit { oid } headRefOid } } } }`).join(' ')} } }`;
    const res = JSON.parse(run('gh', ['api', 'graphql', '-f', `query=${q}`]));
    batch.forEach((s, j) => {
      const nodes = res.data?.repository?.[`c${j}`]?.associatedPullRequests?.nodes;
      if (!Array.isArray(nodes)) throw new IncompleteData([`${spec.repo}: no PR association data for ${s.slice(0, 8)}`]);
      for (const n of nodes.filter((x) => x.state === 'MERGED' && x.baseRefName === 'main' && x.mergeCommit?.oid === s)) {
        if (!HEX40.test(n.headRefOid ?? '')) throw new IncompleteData([`${spec.repo}: merged PR ${n.number} has no head sha`]);
        if (!prs.has(n.number)) prs.set(n.number, { number: n.number, mergeCommit: s, headSha: n.headRefOid });
      }
    });
  }
  const mergedPrs = [...prs.values()].map((pr) => ({ ...pr, checkRuns: jsonLines(run('gh', ['api', `repos/${slug}/commits/${pr.headSha}/check-runs?check_name=${checkName}&per_page=100`, '--paginate',
    '--jq', '.check_runs[] | {name, conclusion, headSha: .head_sha, appId: .app.id}'])) }));
  return { sha: spec.sha, startCommit: spec.startCommit, complete: true, mergedPrs };
}

/** Q-121: read every declared negative control at its repo's candidate head. Returns the run records for computeMetrics() (a
 * control with no run adds none, so it counts not red) and one read note per control. Any reader throw is IncompleteData. */
export function collectDeclaredControlRuns(declared, heads, run) {
  const nc = declared?.negativeControls;
  if (!Array.isArray(nc) || nc.length === 0) throw new IncompleteData(['declared.negativeControls must be a non-empty array']);
  const runs = []; const reads = [];
  for (const c of nc) {
    const appId = declared?.repos?.[c?.repo]?.checkAppId;
    if (!Number.isInteger(appId)) throw new IncompleteData([`negative control ${c?.id}: declared.repos.${c?.repo}.checkAppId must be an integer`]);
    let r;
    try { r = readNegativeControl({ control: c, sha: heads?.[c.repo], appId }, run); } catch (e) {
      if (e instanceof RequestBudgetExceeded) throw e; // budget exhaustion stays exit 2 (could not check), never wrapped into incomplete data
      throw new IncompleteData([`negative control ${c.id}: reader failed: ${String(e?.message ?? e).split('\n')[0]}`]);
    }
    if (r.run) runs.push(r.run);
    reads.push({ id: c.id, repo: c.repo, sha: heads[c.repo], red: r.red, why: r.why });
  }
  return { runs, reads };
}

/** Verifier of the DECLARED historical start (never a source of one): `start` must be a commit of the repo, an ancestor of `sha` (git
 * merge-base --is-ancestor, fail closed) and the LAST commit on the first-parent history of `sha` whose committer time is strictly
 * before `cutoff` (2026-12-26T00:00:00Z, the coordinator ruling). Any git failure, unknown object or mismatch is IncompleteData. */
export const HISTORICAL_CUTOFF = '2026-12-26T00:00:00Z';
export function verifyHistoricalStart({ git, sha, start, cutoff = HISTORICAL_CUTOFF }) {
  const bad = (m) => { throw new IncompleteData([`historicalStart ${String(start).slice(0, 12)}: ${m}`]); };
  if (!HEX40.test(start ?? '') || !HEX40.test(sha ?? '')) bad('start and candidate must be 40 hex');
  const t = (x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x));
  try { git(['cat-file', '-e', `${start}^{commit}`]); } catch { bad('not a commit of this repository'); }
  try { git(['merge-base', '--is-ancestor', start, sha]); } catch { bad('not an ancestor of the candidate head'); }
  const limit = Date.parse(cutoff) / 1000; let want = null;
  try { for (const line of t(git(['log', '--first-parent', '--format=%H %ct', sha])).split('\n')) { const [h, ct] = line.trim().split(' '); if (h && Number(ct) < limit) { want = h; break; } } } catch { bad('first-parent history unreadable'); }
  if (want === null) bad(`no first-parent commit before ${cutoff}`);
  if (want !== start) bad(`is not the last first-parent commit before ${cutoff} (that is ${want.slice(0, 12)})`);
}

export function collect({ heads, starts, controls, declared = null, now = new Date(), mergedPrs = false, gitPaths = {}, gitRuns = {}, stats = null, acceptDescendant = {} }, run) {
  const repos = {};
  // every declared pin is verified against the clone BEFORE any API call; a pin with no local clone, or a starts.json that differs from it, is refused
  for (const k of REPO_KEYS) {
    const pin = declared?.repos?.[k]?.historicalStart;
    if (pin === undefined) continue;
    if (typeof gitRuns[k] !== 'function') throw new IncompleteData([`${k}: declared historicalStart needs a local clone (--git-dirs entry) to be verified`]);
    if (starts[k] !== pin) throw new IncompleteData([`${k}: starts.json differs from the declared historicalStart`]);
    verifyHistoricalStart({ git: gitRuns[k], sha: heads[k], start: pin });
  }
  for (const k of REPO_KEYS) {
    const counters = { local: 0, rest: 0 }; if (stats) stats[k] = counters;
    repos[k] = collectRepo({ repo: k, sha: heads[k], startCommit: starts[k], reviewed: declared?.repos?.[k]?.reviewedWorkflows ?? [], gitPaths: gitPaths[k], counters, acceptDescendant: acceptDescendant[k] }, run);
  }
  // only an ABSENT --controls selects the reader; a present one is the explicit source whatever it parses to (null included)
  if (controls !== undefined && !Array.isArray(controls)) throw new IncompleteData(['--controls must be a JSON array of {id, repo, runId}']);
  const fromReader = controls === undefined ? collectDeclaredControlRuns(declared, heads, run) : null;
  const observed = { collectedAtUtc: iso(new Date(now)), source: 'collect', repos, negativeControlRuns: fromReader ? fromReader.runs : collectControlRuns(controls, run) };
  if (fromReader) observed.negativeControlReads = fromReader.reads;
  if (mergedPrs) observed.mergedPrs = collectMergedPrSection(heads, starts, run);
  return observed;
}

export const collectMergedPrSection = (heads, starts, run, keys = REPO_KEYS) => ({ repos: Object.fromEntries(keys.map((k) => [k, collectMergedPrs({ repo: k, sha: heads[k], startCommit: starts[k] }, run)])) });

// ---------------------------------------------------------------- CLI
const arg = (name, argv) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export async function main(argv = process.argv.slice(2), io = { run: (c, a) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }), out: (s) => process.stdout.write(s) }) {
  const err = io.err ?? ((s) => process.stderr.write(s));
  try {
    if (argv.includes('--merged-prs')) {
      const notHere = ['--git-dirs', '--max-requests', '--require-local', '--allow-docs-only-descendant', '--controls'].filter((f) => argv.includes(f));
      if (notHere.length) { console.error(`${notHere.join(', ')} do not apply to --merged-prs (they would be silently ignored)`); return 2; }
      return mergedPrsMain(argv, io);
    }
    const declaredPath = arg('--declared', argv);
    if (!declaredPath) { console.error('--declared is required'); return 2; }
    const declared = readJson(declaredPath);
    const clsPath = arg('--classifier-report', argv);
    if (argv.includes('--classifier-report') && !isStr(clsPath)) { console.error('--classifier-report needs a path'); return 2; }
    if (argv.includes('--registrable-out') && clsPath === undefined) { console.error('--registrable-out needs --classifier-report: a record without the classifier result reads zero by construction'); return 3; }
    const nowGiven = argv.includes('--now');
    let now = new Date(arg('--now', argv) ?? Date.now());
    let observed; let environment; let listing = null;
    if (argv.includes('--collect')) {
      const heads = readJson(arg('--heads', argv)); const starts = readJson(arg('--starts', argv));
      const controlsPath = arg('--controls', argv);
      if (argv.includes('--controls') && !isStr(controlsPath)) { console.error('--controls needs a path (omit it to read the declared controls at the heads)'); return 2; }
      const controls = controlsPath === undefined ? undefined : readJson(controlsPath);
      for (const k of REPO_KEYS) if (!HEX40.test(heads[k] ?? '') || !isStr(starts[k])) { console.error(`heads/starts need ${k}`); return 2; }
      const maxArg = arg('--max-requests', argv);
      if (argv.includes('--max-requests') && !/^[1-9]\d*$/.test(maxArg ?? '')) { console.error('--max-requests needs a positive integer'); return 2; }
      const gitDirsPath = arg('--git-dirs', argv);
      if (argv.includes('--git-dirs') && !isStr(gitDirsPath)) { console.error('--git-dirs needs a JSON file {repoKey: path}'); return 2; }
      const gitDirs = gitDirsPath === undefined ? {} : readJson(gitDirsPath);
      if (!isObj(gitDirs) || Object.entries(gitDirs).some(([k, v]) => !REPO_KEYS.includes(k) || !isStr(v))) { console.error(`--git-dirs must map repo keys (${REPO_KEYS.join(', ')}) to paths`); return 2; }
      const requireLocal = argv.includes('--require-local');
      if (requireLocal && Object.keys(gitDirs).length === 0) { console.error('--require-local needs --git-dirs with at least one entry'); return 2; }
      const allowDesc = argv.includes('--allow-docs-only-descendant');
      if (allowDesc && gitDirs.clinic === undefined) { console.error('--allow-docs-only-descendant needs --git-dirs with a clinic entry (the rule reads the clone; the other repos stay strict)'); return 2; }
      const budget = maxArg === undefined ? null : Number(maxArg);
      const brun = budgetedRun(io.run, { max: budget, ...(io.budgetOpts ?? {}) });
      if (budget !== null) { // refuse up front when the hourly core allowance cannot cover the declared budget
        let remaining; try { remaining = Number(brun('gh', ['api', 'rate_limit', '--jq', '.resources.core.remaining']).trim()); } catch (e) { console.error(`could not check: rate limit unreadable (${String(e.message).split('\n')[0]})`); return 2; }
        if (!Number.isInteger(remaining) || remaining < budget) { console.error(`could not check: core rate limit remaining ${remaining} is below the request budget ${budget}`); return 2; }
      }
      const stats = {};
      try {
        const gitPaths = Object.fromEntries(Object.entries(gitDirs).map(([k, d]) => [k, localGitPaths(d, io.git ? (a) => io.git(d, a) : defaultGit(d, io.gitOpts ?? {}), { expectedSlug: GITHUB_REPOS[k] })]));
        const gitRuns = Object.fromEntries(Object.entries(gitDirs).map(([k, d]) => [k, io.git ? (a) => io.git(d, a) : defaultGit(d, io.gitOpts ?? {})]));
        observed = collect({ heads, starts, controls, declared, now: new Date(), gitPaths, gitRuns, stats, acceptDescendant: allowDesc ? { clinic: descendantAcceptor(gitDirs.clinic) } : {} }, brun);
      } catch (e) {
        if (e instanceof RequestBudgetExceeded) { console.error(`${e.message}; no evidence emitted`); return 2; }
        console.error(`collection failed, no evidence emitted: ${String(e.message).split('\n')[0]}`); return 3;
      }
      // The collection can take many minutes. Without an explicit --now the freshness bound is read AFTER the collection, so a
      // finished collection is never discarded as "in the future"; an explicit --now stays exactly as given (the rule is not weakened).
      if (!nowGiven) now = new Date();
      // which source answered the no-PR commits, per repo; a mapped repo that fell back to REST is a wrong or stale --git-dirs entry
      const mapped = REPO_KEYS.filter((k) => gitDirs[k] !== undefined);
      err(REPO_KEYS.map((k) => `paths ${k}: local git ${stats[k].local}, REST fallback ${stats[k].rest}${gitDirs[k] !== undefined ? ' (mapped)' : ' (no --git-dirs entry)'}\n`).join(''));
      err(REPO_KEYS.map((k) => `empty merge commits ${k}: ${stats[k].emptyMerge ?? 0}\n`).join(''));
      for (const k of REPO_KEYS) if (observed.repos[k].descendant) { const d = observed.repos[k].descendant; err(`ACCEPTED DOCS-ONLY DESCENDANT ${k}: candidateSha ${d.candidateSha}, observedHead ${d.observedHead}, descendantPaths ${d.descendantPaths}\n`); }
      const fellBack = mapped.filter((k) => stats[k].rest > 0);
      for (const k of fellBack) err(`warning: --git-dirs entry for ${k} answered ${stats[k].local} commit(s) locally but ${stats[k].rest} fell back to REST (wrong or stale clone?)\n`);
      if (requireLocal && fellBack.length) { console.error(`--require-local: REST fallback used for ${fellBack.join(', ')}; no evidence emitted`); return 2; }
      err(`gh calls: ${brun.count}${budget !== null ? ` of budget ${budget}` : ''}${brun.waits.length ? `; backoff waits ${brun.waits.join(',')}s` : ''}\n`);
      environment = 'LOCAL';
      listing = () => collectMergedPrSection(heads, starts, brun);
    } else {
      const collectOnly = ['--git-dirs', '--max-requests', '--require-local', '--allow-docs-only-descendant', '--heads', '--starts', '--controls'].filter((f) => argv.includes(f));
      if (collectOnly.length) { console.error(`${collectOnly.join(', ')} only apply with --collect (they would be silently ignored with --input)`); return 2; }
      const inp = arg('--input', argv);
      if (!inp) { console.error('--input or --collect is required'); return 2; }
      observed = readJson(inp); environment = 'FIXTURE';
      if (observed?.mergedPrs !== undefined) listing = () => observed.mergedPrs;
    }
    let classifier = null;
    if (clsPath !== undefined) { const text = readFileSync(clsPath, 'utf8'); classifier = classifierSection(JSON.parse(text), observed, { reportSha256: createHash('sha256').update(text).digest('hex'), declared }); }
    const { evidence, ok } = measure({ declared, observed, now, environment, classifier, requireClassifier: argv.includes('--registrable-out'), command: `node scripts/separation/ci-gate-inventory.mjs ${argv.includes('--collect') ? '--collect ' : ''}--declared ${declaredPath}${clsPath ? ' --classifier-report ' + clsPath : ''}` });
    const text = `${JSON.stringify(evidence, null, 2)}\n`;
    const out = arg('--out', argv);
    // Registrable copy: the record schema refuses `inputs` and `findings`; this is the same evidence without them (code, not a hand edit)
    const regOut = argv.includes('--registrable-out') ? arg('--registrable-out', argv) : undefined;
    if (argv.includes('--registrable-out') && !isStr(regOut)) { console.error('--registrable-out needs a path'); return 2; }
    const files = [];
    if (out) files.push([out, text]); else io.out(text);
    if (regOut) files.push([regOut, `${JSON.stringify(toRegistrableRecord(evidence), null, 2)}\n`]);
    for (const [f, t] of files) writeFileSync(f, t);
    // what the reader saw per declared control (the evidence and exit code are already decided by measure())
    if (argv.includes('--collect') && Array.isArray(observed.negativeControlReads)) {
      err(observed.negativeControlReads.map((r) => `negative control ${r.id} at ${r.sha.slice(0, 9)}: ${r.red ? 'red' : 'NOT RED'} (${r.why})\n`).join(''));
    }
    // G8 runs only after the evidence is out and in its own try: a listing failure is a stderr note, never an evidence or exit change
    if (listing) {
      try { err(mergedPrBlock(mergedPrCiRequired(listing(), { checkAppIds: declaredAppIds(declared) }))); } catch (e) { err(`merged-pr listing unavailable: ${String(e.message).split('\n')[0]}\n`); }
    }
    return ok ? 0 : 1;
  } catch (e) {
    if (e instanceof IncompleteData) { console.error(e.message); return 3; }
    console.error(`bad input: ${e.message}`); return 2;
  }
}

function mergedPrsMain(argv, io) {
  const only = arg('--repo', argv);
  if (argv.includes('--repo') && !REPO_KEYS.includes(only)) { console.error(`--repo must be one of ${REPO_KEYS.join(', ')}`); return 2; }
  const keys = only ? [only] : REPO_KEYS;
  const declaredPath = arg('--declared', argv);
  if (argv.includes('--declared') && !isStr(declaredPath)) { console.error('--declared needs a file'); return 2; }
  const declared = declaredPath ? readJson(declaredPath) : null;
  // a declared file is either valid for every requested repo or refused; it never silently drops the app filter
  if (declared) for (const k of keys) if (!Number.isInteger(declared?.repos?.[k]?.checkAppId)) { console.error(`${k}: declared.checkAppId (integer app id of the required checks) missing`); return 2; }
  const heads = readJson(arg('--heads', argv)); const starts = readJson(arg('--starts', argv));
  for (const k of keys) if (!HEX40.test(heads[k] ?? '') || !isStr(starts[k])) { console.error(`heads/starts need ${k}`); return 2; }
  let data;
  try { data = collectMergedPrSection(heads, starts, io.run, keys); } catch (e) { console.error(`collection failed: ${String(e.message).split('\n')[0]}`); return 3; }
  const report = { tool: TOOL_VERSION, scope: 'G8 informational: one ci-required result per merged PR at its PR head; not criterion 14 evidence', source: 'collect', collectedAtUtc: iso(new Date()), ...mergedPrCiRequired(data, { checkAppIds: declaredAppIds(declared) }) };
  io.out(`${JSON.stringify(report, null, 2)}\n`);
  return report.missing === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().then((c) => process.exit(c));
