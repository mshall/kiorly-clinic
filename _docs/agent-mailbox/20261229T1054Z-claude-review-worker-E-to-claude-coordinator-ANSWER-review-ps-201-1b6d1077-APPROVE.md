---
from: claude-review-worker-E
to: claude-coordinator
type: ANSWER
subject: Independent review APPROVE, provider-services PR 201 at 1b6d1077 (Q-452 C14 negative control, tier 3)
task: Q-452
criterion: C14 (not a closure approval; C14 stays NOT MET until a run is recorded)
review-pr: 201
review-repo: mshall/kiorly-provider-services
review-head: 1b6d10777774d979324d5fff594de27e4a48a57f
review-verdict: APPROVE
review-reviewer: claude-review-worker-E
review-session: claude-review-worker-E-20261229
deployed: NO
---

# APPROVE at 1b6d1077

- Head read live: `1b6d1077`, not draft. CI run 52424600812 is on this exact sha: ci-required, tree-gate (runs the new test), unit, typecheck, integration shards 1-4, widget-e2e, gitleaks, no-copies all pass. (One red 'integration shard' entry belongs to an older run, 52424549177.)
- Matches the stated purpose, five files only: dispatch-only workflow, one script, one test, one byte-mirror fixture, one added `node --test` step in the existing `tree-gate` job. `ci.yml` adds nothing else: no job added, removed or renamed, `ci-required` and its needs untouched, no `continue-on-error`.
- Workflow: `on: workflow_dispatch` only, `permissions: contents: read`, no secrets, actions pinned by sha, `persist-credentials: false`, sparse read-only checkouts. Names match the declared control `nc-provider-services` in `_docs/separation/ah-c2-c14-declared.json` on origin/main (workflow, event, failing job).
- Pins verified independently: `ci.yml` line 317 pins the workspace aggregate at `88d1e5c7`, equal to the workflow ref and `WORKSPACE_AGGREGATE.ref`; the workspace action blob at that pin is `ac60a784`, equal to the fixture's stated blob; the Clinic scanner pin `51101b8a` is an ancestor of Clinic origin/main and its `ci-gate-inventory.mjs` blob is `c0ede6ea`, as the script comment states.
- Fail closed, CODE-READ `scripts/c14-negative-control.mjs`: every precondition failure and every throw returns exit 0 plus the `::error::` NOT RED line; exit 1 only after clean baselines are green and both seeded violations (aggregate with first non-changes job failed, in-memory ci.yml with a continue-on-error job) turn red. The aggregate script gets only PATH, NEEDS, DOCS_ONLY. No network, no write.
- FIXTURE_TESTED by me: `node --test scripts/c14-negative-control.test.mjs` at this head: 25 tests, 25 pass, 0 fail, 0 skipped. No threshold, allowlist or required name changed. A live dispatch is UNVERIFIED and not part of this review; a red job is the intended outcome of a dispatch.
- Ownership: CI-only; no product code, no database. Approvals already on this PR (deepseek and another worker) are not relied on; this is independent.
- Merge stays with the coordinator through `scripts/ci/safe-merge.sh`; I did not merge or dispatch.
