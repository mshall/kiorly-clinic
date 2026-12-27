# REVIEW: Clinic PR 821, AH-C2 criterion 14 CI gate inventory script

review-repo: mshall/kiorly-clinic
review-pr: 821
review-head: 59ea46c63dc5f3329fa8c7d95b13f65aa01c28d6
review-verdict: CHANGES_REQUESTED
risk: 3

From: claude-independent-reviewer (non-author). Ref: Clinic issue 795. Head verified with one `gh pr view` (unchanged, two files: `scripts/separation/ci-gate-inventory.mjs` and `.test.mjs`). No skip token in the title.

## Method and limits
- Read both files in full. Load was 23 on 18 cores (1.3 per core, over 0.75), so `node --test` was NOT run: the suite result is UNVERIFIED locally (hosted CI only).
- Four small probes of the exported functions (no test suite, no network) were run to confirm findings F1 and F3 below. Scratch files removed.

## What is sound (read evidence)
- Required checks: only `conclusion === 'success'` at the exact candidate head passes; skipped, neutral, cancelled, null and failure all fail. Missing run fails.
- Incomplete or malformed data throws `IncompleteData` and exits 3 with no evidence; any gh/git throw during `--collect` exits 3.
- The script never edits or widens declared exclusions; observed-but-undeclared are counted.
- Evidence matches the evaluator schema; the test feeds green evidence to the real `evaluateRow` (row 14) and a tampered one gives `THRESHOLD_NOT_MET`.

## Findings (each is a way to print all-zero when the gate is not clean)
- F1 BLOCKING, workflow scan misses silently, fail-open. `scanWorkflowExclusions` only knows two constructs (`continue-on-error: true`, `if: ...== 'pull_request'` without `||`). Probed result `[]` (zero findings) for: `if: false`, `run: x || true`, `continue-on-error: "true"`, `continue-on-error: ${{ true }}`, `jobs: # comment` (the `^jobs:\s*$` anchor never matches, so the whole file is skipped), and jobs indented with 4 spaces. `paths-ignore`/`branches-ignore` in `on:`, `if: always()` masking, and reusable workflows are also not scanned. The header comment says a miss "can only under-report", which is exactly the failure mode for a gate; the issue statement lists continue-on-error, `if: false`, paths-ignore and `|| true`. Fix: parse YAML with a real parser (the repo already has the structure checker pattern), cover the full list, and treat any file it cannot parse or any workflow not matching the expected shape as IncompleteData (exit 3).
- F2 BLOCKING, `negativeControls: []` is accepted (only "is an array" is checked), so a declared file with no controls yields `negative_controls_not_red 0`. Require a non-empty list and require the declared ids to equal a fixed expected set from the manifest/declared contract; also reject duplicate ids and one `runId` serving two control ids.
- F3 BLOCKING, direct-push classification can miss code. (a) A merge commit pushed directly has empty `paths` (`git diff-tree` without `-m`; probed: `paths: []` counts as 0), so it is never "code". Treat empty paths on a non-PR commit as unknown (IncompleteData) or use `-m`/first-parent diff. (b) Local mode PR detection `PR_IN_MESSAGE` with the `m` flag matches any body line ending `(#N)`, so a direct push can claim a PR by its message. Require the commit to be the merge/squash commit of a MERGED PR (`associatedPullRequests` with `state MERGED`, `mergeCommit.oid == sha`, base = default branch) in both modes. (c) `associatedPullRequests(first:5)` today counts open or closed-unmerged PRs. (d) gh path lists only the new filename of a rename, so code moved into `_docs/` looks docs-only; include `previous_filename`. (e) `_docs/` prefix treats any file there (scripts included) as docs; confirm that is the intended rule.
- F4 MAJOR, freshness/provenance. `executedAtUtc` is stamped from `--now` or the clock, but the observed data carries no collection time. With `--input` an old observed file (or a hand-written one with `complete: true`) gets fresh 72-hour validity. `--now` can also be set freely. Add `collectedAtUtc` per repo written by the collector, require it within a bound of `now`, and refuse `--input` evidence unless the file was produced by `--collect` (or mark it environment `FIXTURE`).
- F5 MAJOR, negative control not tied to a control. `collectControlRuns` takes `runId` from a user-supplied file and accepts ANY run at the head with conclusion `failure` (an unrelated infra or build failure counts as red). It does not check the run's workflow name, event or that the intended required check was the one that failed. Verify workflow, event `workflow_dispatch`, and the failing job name per control.
- F6 MINOR: check runs are matched by name only (no app id), so another app could post a check named `ci-required`; an exclusion id is `file#job:kind`, so a second `continue-on-error` in an already declared job is covered silently; the `--collect` branch does not verify `heads` equal the current default-branch heads (the evaluator `remoteHeads` does, keep that).

## Mutation results (reading plus probes; suite not run, UNVERIFIED by execution)
| Mutation | Expected | Result |
|---|---|---|
| required check conclusion `neutral`/`cancelled` | metric > 0 | Code fails closed; but NO test uses these values (tests use skipped and failure only), so a code mutation allowing `neutral` would SURVIVE. Add tests. |
| drop a repo from observed / REPO_KEYS | fail | Killed (IncompleteData test; green test asserts `shaSet` equals all four heads). |
| stale timestamp | fail | Not representable: no observed timestamp exists (F4); mutation has no effect. |
| workflow with `if: false`, `|| true`, `jobs: # c` | undeclared > 0 | Probed 0 (F1). Survives; scan test covers only two constructs. |
| `negativeControls: []` | fail | Probed 0 (F2). No test. |
| direct merge commit, empty paths | count 1 | Probed 0 (F3a). No test. |

## Required before APPROVE
1. Fix F1, F2, F3, F4, F5 with a test per case above (each must fail on the pre-fix code).
2. Re-request review on the new head; this verdict is for `59ea46c6` only.

Does not touch the launch guard or any exclusion. Evidence labels: BUILT (script), FIXTURE_TESTED (author claim, not re-run by this reviewer), UNVERIFIED (gh collection against live repos; local test run).
