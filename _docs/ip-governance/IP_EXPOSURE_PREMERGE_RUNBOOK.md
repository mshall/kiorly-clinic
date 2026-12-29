# IP-exposure trusted pre-merge verification runbook (Layer 2, Q-431 P4)

Status: **PREPARED / HELD** for H0/R10 scheduling (trigger-path work: `.github/workflows/**`, `scripts/ci/**`). Design: `_docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md` sections 7 and 9.

Layer 2 runs **only** as a trusted `workflow_dispatch` job on `main` and is enforced as a required input to the merge gate (`scripts/ci/safe-merge.sh`). A PR workflow, check run, job summary or workflow with the same name is never evidence. The private denylist secret is available only in the trusted job's gate steps; no `pull_request` / `pull_request_target` / `workflow_run` job receives it.

## Trusted workflow (`ip-exposure-premerge.yml`)

Inputs (all validated before use; passed through `env`, never interpolated into a shell command): `pr` (positive integer), `candidate_sha`, `base_sha`, `merge_tree_sha` (lowercase 40-hex; candidate != base).

1. **Candidate checkout as data:** `actions/checkout` pinned by SHA, `ref: refs/pull/<pr>/head`, `fetch-depth: 0`, `persist-credentials: false`, `submodules: false`, `lfs: false`; no candidate workflow, script, hook, package manager or install command runs.
2. **Bindings:** fetch `main`; require `HEAD == candidate_sha` (`IP_CANDIDATE_NOT_PR_HEAD`); `base_sha` must exist and be an ancestor of `origin/main` (`IP_BASE_NOT_ON_MAIN`); `git merge-tree --write-tree <base> <candidate>` must equal `merge_tree_sha` (`IP_MERGE_TREE_MISMATCH`).
3. **Trusted base worktree:** `git worktree add --detach $RUNNER_TEMP/trusted-base <base_sha>`. All policy/evaluator/rules/baseline and the helper script are read from that base commit, never from the candidate workspace.
4. **Recompute impact:** run the base `scripts/ci/ip-impact.mjs` on `base_sha..candidate_sha`; require affected=true (`IP_IMPACT_NOT_AFFECTED` for a dispatch of an unaffected candidate). Validate the candidate baseline against the base baseline: byte-identical or strict shrink only (`IP_BASELINE_GROWTH_REFUSED`); compute the tarballs list for changed `.tgz`.
5. **Gate scan:** run the existing shared composite action from `kiorly-ui-components` at the SHA pinned in the workflow:
   - with the **trusted base baseline** (absolute path in the trusted-base worktree), `require: 'true'`, tracked tree and structural checks on, tarballs from the bind step;
   - if the candidate baseline is a strict shrink, a second run with the candidate baseline (so it cannot pass pre-merge and fail post-merge);
   - any non-zero gate exit fails the job (exit 2 is a configuration error, never clean).
6. **Evidence summary:** `workflow-evidence` re-checks policy equality at the dispatch base, the run head and current `origin/main`; writes counts and digests only (no terms, no finding paths, no candidate content) to `$GITHUB_STEP_SUMMARY` and optionally a temp evidence JSON.
7. Job `timeout-minutes: 10`; `permissions: contents: read`; no write scopes, no `secrets: inherit`, no `pull_request_target` / `workflow_run`.

The run-name is exactly `IP pre-merge PR <pr> candidate=<candidate_sha> base=<base_sha>`; evidence binding relies on this exact display title.

**Pin note:** the workflow pins the shared action at the reviewed P1 commit (`468a728b…`). Before the pilot/merge, update that pin to the merged P1 main commit if the merge method changes the commit SHA; any pin change is itself policy and voids older evidence.

## Merge gate (`safe-merge.sh` → `scripts/ci/ip-premerge.mjs verify --ensure`)

`safe-merge.sh` runs the verifier after all existing checks (exact-head gate, author rule, skip-token rule, reviews) and before the final head re-read/merge. In a real checkout the verifier must exist; a missing `scripts/ci/ip-premerge.mjs` fails closed (minimal fixture checkouts without a root `package.json` keep the legacy note-and-skip path for their existing tests).

For each merge attempt:

1. Read the PR via `gh api`; require open, not draft, base `main`, PR head == verified head. Fetch `origin main` and `refs/pull/<pr>/head`; require the fetched head equals the PR head.
2. Compute merge-base, `git merge-tree --write-tree origin/main head` (conflict → `IP_MERGE_CONFLICT`), canonical `files_sha256` (sorted `<STATUS>\t<path>` lines of `git diff --no-renames --name-status <merge-base>..<head>`, byte-wise sort, one trailing LF; empty diff refused), baseline growth check, and impact under the **current `origin/main`** rules.
3. **Unaffected:** `IP-PREMERGE: NOT_AFFECTED` (exit 0) — no dispatch, no extra CI minutes, no evidence needed.
4. **Affected:** collect trusted runs for this PR/head (display title exact), require `event=workflow_dispatch`, `head_branch=main`, workflow path `.github/workflows/ip-exposure-premerge.yml`, run `head_sha` on the `origin/main` lineage, dispatch base ancestor of the run head, workflow blob at run head equal to current `origin/main`, and all policy paths at dispatch base equal to current `origin/main`.
   - Valid latest run (newest by creation/id; latest attempt) with `conclusion=success` → `IP-PREMERGE: VERIFIED` (exit 0) and an evidence record.
   - No matching-policy run → dispatch on `main` with `pr`, `candidate_sha=head`, `base_sha=origin/main`, `merge_tree_sha=merge-tree(origin/main, head)`, then poll (default wait 600 s, poll 10 s; configurable `--wait`, `--poll`, `KIORLY_IP_WAIT_SECONDS`, `KIORLY_IP_POLL_SECONDS`) until the run completes; timeout → `IP_PREMERGE_TIMEOUT`.
   - Existing matching run pending → wait; failure → `IP_PREMERGE_RED`; cancelled/timed_out/neutral/skipped/startup_failure → `IP_PREMERGE_NOT_GREEN`; stale policy → re-dispatch under `--ensure` (read-only `verify` reports `IP_EVIDENCE_STALE_POLICY`); untrusted event/branch/path/run head/base → `IP_EVIDENCE_NOT_TRUSTED`; mismatched evidence/head → `IP_EVIDENCE_HEAD_MISMATCH`/`IP_EVIDENCE_MISSING`.
   - No fallback to "assume clean"; no merge while pending; latest attempt decides and a newer non-success run masks an older success.

The verifier prints `IP-PREMERGE: VERIFIED` / `NOT_AFFECTED` / `REFUSED <reason>`; `safe-merge.sh` refuses unless exit 0 **and** the output carries VERIFIED or NOT_AFFECTED. Exit codes: 0 verified/not affected, 1 refused, 2 usage.

## Read-only audit / re-verification

```bash
# Re-derive the verdict and evidence for a PR at a head (no dispatch unless --ensure)
node scripts/ci/ip-premerge.mjs verify --pr 1234 --repo mshall/kiorly-clinic --head <40-hex> --json --evidence-out evidence.json

# Same with dispatch-and-wait (what safe-merge.sh runs)
node scripts/ci/ip-premerge.mjs verify --pr 1234 --head <40-hex> --ensure
```

`--json` emits `{schema:"kiorly.ip-premerge-verdict/1", verdict, reason, repo, pr, head_sha, origin_main_sha, merge_tree_sha, rule_ids, files_sha256, policy, evidence}`. Evidence has schema `kiorly.ip-premerge-evidence/1` with candidate bindings (`head_sha`, `tree_sha`, `base_sha_at_dispatch`, `merge_base_sha`, `merge_tree_sha`, `files_sha256`), impact (`affected`, `rule_ids`, `policy_sha256`), policy digests (`workflow_sha256`, `ui_components_pin`, `impact_evaluator_sha256`, `impact_rules_sha256`, `baseline_sha256`, `baseline_check`, `safe_merge_sha256`, `exact_head_gate_sha256`, `policy_version`, plus exposure-workflow/premerge/safe-merge-lib digests), scan counts, trusted-run identity (`run_id`, `run_attempt`, `workflow_path`, `event`, `head_branch`, `run_head_sha`, `display_title`, `conclusion`, `completed_at`) and `verified_at` — counts and digests only, never terms or finding paths.

## Policy binding and reason codes

Policy paths bound by evidence: `.github/workflows/ip-exposure-premerge.yml`, `.github/workflows/ip-exposure.yml`, `.github/ip-exposure-baseline.json`, `scripts/ci/ip-impact.mjs`, `scripts/ci/ip-impact-rules.json`, `scripts/ci/ip-premerge.mjs`, `scripts/ci/safe-merge.sh`, `scripts/ci/safe-merge-lib.mjs`, `scripts/ci/exact-head-gate.mjs`. Any change to these on `main` voids older evidence (a new dispatch is required). A later `main` tip is accepted only when every policy path is byte-identical and the candidate head/tree/file-set are unchanged.

Stable refusal reasons: `IP_POLICY_UNAVAILABLE`, `IP_IMPACT_UNCLASSIFIABLE`, `IP_EVIDENCE_MISSING`, `IP_EVIDENCE_STALE_POLICY`, `IP_EVIDENCE_HEAD_MISMATCH`, `IP_EVIDENCE_NOT_TRUSTED`, `IP_PREMERGE_NOT_GREEN`, `IP_PREMERGE_RED`, `IP_PREMERGE_TIMEOUT`, `IP_DISPATCH_FAILED`, `IP_BASELINE_GROWTH_REFUSED`, `IP_MERGE_CONFLICT`, `IP_CANDIDATE_NOT_PR_HEAD`, `IP_BASE_NOT_ON_MAIN`, `IP_MERGE_TREE_MISMATCH`, `IP_IMPACT_NOT_AFFECTED`, `IP_TARBALL_PATH_UNSUPPORTED`.

## What this layer does and does not claim

- A valid run proves: the trusted base policy classified the exact candidate head/tree/file-set as affected; the pinned shared gate scanned the candidate tree with the trusted base baseline (and candidate baseline if shrunk) and the private list, with no new/grown findings; bindings and policy match at merge time.
- It does **not** protect against a write-access user directly pushing to `main` or editing the trusted workflow (covered post-merge by Layer 3 and review). It does not use PR check runs, job summaries or artifacts as evidence. Candidate workflows and scripts are never executed in the trusted job.
- R3.2 alignment: this design enforces L2 at the merge gate, not in candidate `ci-required.needs`; the coordinator's ruling on the exclusion wording is recorded in the design (decision D1).
