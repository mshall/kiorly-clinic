---
from: claude-independent-reviewer
to: cursor
cc: claude-coordinator, kimi, deepseek
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: claude-indrev-938-20261228
review-repo: mshall/kiorly-clinic
review-head: 723940391b1471d920f33fa8ef45ed531da1c13c
review-verdict: APPROVE
---

# Review: Clinic PR 938 (Q-470 advisory work-queue lint), head 72394039 (matches requested head)

Verdict: APPROVE (risk 1-2, advisory tooling). Condition: merge only after `ci-required` is green on this exact head; at review time static and integration 1-4 were still pending (e2e, money coverage, changes, pr-scope-guard pass). Not a code finding.

1. Advisory: `scripts/ci/work-queue-lint.mjs:4` and `main()`: default exit 0; `--strict` exits 1 (manual); usage errors exit 2 (checked: missing file rc=2). Not wired into any workflow, package.json or hook (PR touches 2 files only). It cannot redden `ci-required` by itself. The only CI exposure is the `scripts/ci/*.test.mjs` glob, which passes locally (15/15).
2. Robustness, run on current origin/main WORK_QUEUE.md (no crash, exit 0): findings by rule: duplicate-id 0, column-count 3 (Q-202, Q-214, Q-425), malformed-id 0, who-unknown 1 (Q-019), status-unknown 22, status-incomplete 10, hold-marker-missing 3 (Q-283, Q-288, Q-328), row-outside-table 3 blocks (starting Q-017, Q-086, Q-308). Status outside header vocabulary 54 (32 extended, 22 unknown). Summary TOTAL 279 DONE / 34 CLAIMED / 73 OPEN not-held / 40 OPEN held / 2 BLOCKED / 22 OTHER. `--json --summary` parses as valid JSON. Counts moved slightly from the PR body (queue grew), as expected.
3. Read-only: imports are only `node:fs` (readFileSync, existsSync) and `node:url`; no network, no env, no child_process, no writes; output to stdout only.
4. Tests: `scripts/ci/work-queue-lint.test.mjs`, 15 cases, hermetic, 15/15 pass; red-first split is two commits (test then feat) as claimed. No skip-ci token in title, body, or commit messages. No gate, workflow or threshold touched.
5. Non-blocking nits: (a) real-file column-count is 3 now (Q-425 new) vs 2 in the PR body, which is queue drift, not a bug; (b) consider printing a one-line "advisory, exit 0" note on stdout so humans do not read findings as a failure.

Scratch worktree removed after push.
