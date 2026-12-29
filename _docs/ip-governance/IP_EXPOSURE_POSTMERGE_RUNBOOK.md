# IP-exposure post-merge verification runbook (Layer 3, Q-431 P5)

Status: **PREPARED / HELD** for H0/R10 scheduling (trigger-path work: `.github/workflows/**`, `scripts/ci/**`). Design: `_docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md` section 8.

Layer 3 is the trusted post-merge state of `main`. It closes the `[skip ci]` and direct-docs-push gap, checks the landed tree after each merge, and **stops the line** when `main` is not green.

## 1. Post-merge gate and schedule (`ip-exposure.yml`)

`.github/workflows/ip-exposure.yml` stays the single post-merge content gate (shared action pinned by SHA, `require: 'true'`, committed shrink-only baseline, `permissions: contents: read`). P5 adds:

- `schedule: cron "23 * * * *"` — an hourly off-minute trusted backstop. It checks out the default-branch tip and runs the same job with the same secret. This catches `[skip ci]` merges and direct docs pushes that produced no push run.
- Existing `push` to `main` runs are reused (zero extra runs on non-skip merges); `workflow_dispatch` remains for the merge gate and the coordinator.

No `pull_request` / `pull_request_target` / `workflow_run` trigger exists; the secret is referenced only by the trusted gate step. The optional early-exit optimisation was deliberately not added (it would require `actions: read` and add API dependency); the scan runs in seconds.

## 2. Merge-gate base-state check (`main-state`)

Before any merge (affected or unaffected), `safe-merge.sh` runs:

```bash
node scripts/ci/ip-premerge.mjs main-state --repo mshall/kiorly-clinic --ensure
```

- Resolves the current `origin/main` tip and looks for the latest `ip-exposure.yml` run **at that exact tip** with event `push`, `workflow_dispatch` or `schedule`, `head_branch: main`, workflow path `.github/workflows/ip-exposure.yml`, completed `success`.
- A successful run at the tip is **reused** (no dispatch, no new minutes).
- No run at the tip → dispatches `gh workflow run ip-exposure.yml --ref main` and waits (bounded, default 10 min) for a run at the tip.
- The latest run at the tip is red / cancelled / timed_out / config error → `IP_MAIN_NOT_GREEN`, **refuse the merge**, regardless of which PR is being merged.
- Dispatch rejected, run pending past the wait budget, or run list unavailable → `IP_MAIN_NOT_GREEN` (stop the line); never assume clean.
- If a direct docs push moved `main`, the next merge gate sees no green run at the new tip and dispatches one, verifying the push and restoring the chain.

Output: `IP-MAIN: GREEN (run <id> attempt <n> at <sha>)` exit 0, or `IP-MAIN: REFUSED IP_MAIN_NOT_GREEN` exit 1.

## 3. After-merge verification (`after-merge`)

`safe-merge.sh` records the expected merge tree before merging (`git merge-tree --write-tree origin/main <verified-head>`), merges with `--squash --match-head-commit`, then runs:

```bash
node scripts/ci/ip-premerge.mjs after-merge --repo mshall/kiorly-clinic \
  --landed-sha "$(git rev-parse origin/main)" --expected-tree "$EXPECTED_TREE" --premerge-run "$PREMERGE_RUN" --ensure
```

- Fetches `origin/main`, resolves the landed SHA and its tree; compares the landed tree with the expected merge tree (and records the pre-merge run id when the PR was affected).
- Post-merge run at the landed SHA: reuses the push-triggered `ip-exposure` run when present (normally a code merge); if none exists (e.g. a `[skip ci]` merge), dispatches `ip-exposure.yml --ref main` when the landed SHA is still the main tip and waits; if `main` has moved past the landed SHA and no run exists at the landed SHA, it waits for a push/schedule run at the landed SHA and refuses `IP_POSTMERGE_MISSING` on timeout.
- Result:
  - run `success` and landed tree == expected → `IP-POSTMERGE: CLEAN` exit 0, evidence line `IP-POSTMERGE-EVIDENCE {...}`.
  - run `success` but landed tree != expected → `IP_LANDED_TREE_MISMATCH` exit 1 **incident** (even though the run scanned green; local `git merge-tree` and GitHub's merge engine can differ in merge drivers/renormalisation — treated as fail, never explained away).
  - run red → `IP_POSTMERGE_RED` exit 1; run missing/timed out/pending past budget → `IP_POSTMERGE_MISSING` exit 1; dispatch rejected → `IP_POSTMERGE_MISSING`.
- `safe-merge.sh` treats any failure after the merge as **POST-MERGE ALARM**: it prints the reason and exits non-zero (the merge itself has happened; the line is stopped, no further merges). No history rewrite, no baseline growth, no silent clean.
- `--evidence-out <file>` writes the record; otherwise the evidence line and the run id are the anchor.

Post-merge evidence schema (`kiorly.ip-postmerge-evidence/1`): `landed_sha`, `landed_tree_sha`, `run {run_id, run_attempt, workflow_path, event, head_sha, conclusion, completed_at, url}`, `policy` (workflow, gate pin, evaluator, rules, baseline + check, safe-merge, exact-head-gate, exposure workflow, premerge script, safe-merge lib), `premerge_run_id`, `landed_tree_matches_expected` (`true|false|null` when no expected tree was passed), `result` (`CLEAN|RED|TREE_MISMATCH`), `verified_at`. Counts and digests only; no terms, no finding paths, no candidate content.

Reason codes: `IP_MAIN_NOT_GREEN`, `IP_POSTMERGE_MISSING`, `IP_POSTMERGE_RED`, `IP_LANDED_TREE_MISMATCH`, `IP_POLICY_UNAVAILABLE`.

## 4. Direct pushes and the residual window

Direct docs pushes cannot be intercepted by the merge gate. They are covered by: L1 preflight + `pre-push` hook before push (Q-431 P3), the hourly schedule, coordinator batch dispatch after docs pushes, and the next merge gate's base-state check. The residual exposure window is at most the schedule interval (plus run time); this is measured in the pilot and can be tuned by the coordinator (cost vs window).

`git push --no-verify` and write-access direct pushes to `main` remain a stated cooperative residual (design 3.4/12.1); no client hook is a trust boundary.

## 5. Incident runbook (red / missing / tree mismatch)

1. **Stop the line:** do not merge further; record the red/missing run id, landed SHA and time. The merge gate will refuse via `IP_MAIN_NOT_GREEN` until a green run exists at the current tip.
2. Read the gate output: redacted path labels, opaque term ids and rule ids only. **Never copy matched content into a public file.** For structural S2, reword the matching reference inside the public file (do not rename the file); for a content term, redact the offending line(s).
3. **Redact forward on `main`** (docs-only `[skip ci]` or a PR per normal rules); never force-push or rewrite history; never raise the baseline.
4. Re-run the post-merge gate on the new tip (`gh workflow run ip-exposure.yml --ref main` or the push run); wait for success; record the run id.
5. If a baseline is stale (list version changed), the authorised holder regenerates it shrink-only and it lands as a reviewed change; never grow it to pass.
6. Post an FYI with run ids, path classes and counts (no protected content); the coordinator clears the stop-the-line state.

For a landed-tree mismatch, also preserve the expected merge-tree SHA, landed SHA/tree, pre-merge run id and post-merge run id in the incident note; do not merge further until the coordinator clears it, even if the post-merge scan is green.

## 6. Limits

- The post-merge gate verifies the landed tree under the workflow/pin/baseline on `main`; a workflow change takes effect post-merge and is risk-4 reviewed.
- The schedule scans the default-branch tip at the time of the run; that tip's tracked tree includes earlier commits unless they were reverted, and the next merge's base-state check scans the then-current tip. The residual window for a skip-token or direct push is the schedule interval (measured in the pilot).
- This layer does not replace L1/L2; all three share one gate and one private list. P1 output hardening is required before pilot enablement.
