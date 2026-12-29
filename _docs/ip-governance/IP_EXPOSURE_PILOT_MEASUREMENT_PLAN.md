# IP-exposure pilot measurement and rollout plan (Q-431 P6)

Status: **PREPARED / NOT STARTED** — requires the coordinator's H0/R10 scheduling decision and the P1–P5 merges (P1 `kiorly-ui-components` PR 57; Clinic P2 #995 → P3 #996 → P4 #997 → P5 #998). Design: `_docs/ip-governance/IP_EXPOSURE_THREE_LAYER_ENFORCEMENT_DESIGN_2026-12-29.md` sections 11, 13.3 and 13.4.

Nothing in P6 is enabled by this document. The pilot starts only after the coordinator schedules trigger-path work and the merges land; the shared gate pin in `.github/workflows/ip-exposure*.yml` is updated to the merged P1 main commit if the merge method changes that SHA.

## 1. Pilot window and scope (Clinic first)

- Repository: `mshall/kiorly-clinic` only, over an explicitly recorded window (start/end UTC, main tip range).
- Layers active: L1 local preflight + pre-push hook (P3), L2 trusted `workflow_dispatch` pre-merge evidence + merge-gate enforcement (P4), L3 push/schedule/base-state/after-merge (P5).
- The coordinator records the window; no second repo is rolled out until the Clinic pilot report is accepted.

## 2. Measurements (design 13.3)

| # | Metric | How to measure | Acceptance / note |
|---|---|---|---|
| M1 | PRs merged in window | `gh pr list --repo mshall/kiorly-clinic --state merged --search "merged:>=<start>"` | Denominator for M2–M4 |
| M2 | Affected vs unaffected PRs | For each merged PR head: `node scripts/ci/ip-premerge.mjs verify --pr <n> --head <sha> --json` (read-only, no `--ensure`) → `verdict` + `rule_ids`; unaffected must show `NOT_AFFECTED` | Every affected PR must have evidence or a recorded dispatch |
| M3 | Dispatches created | Trusted `ip-exposure-premerge.yml` runs in the window (API), grouped by `display_title` PR/head | Must equal affected PRs without pre-existing valid evidence; zero dispatch on unaffected fixtures |
| M4 | Dispatch duration | Run `created_at` → `updated_at` for dispatched runs; average and p95 | Context for the 10-minute wait budget |
| M5 | Post-merge runs reused vs dispatched | `ip-exposure.yml` runs in the window grouped by event (`push`, `workflow_dispatch`, `schedule`); count base-state/after-merge dispatches | Reused push runs are the expected majority |
| M6 | Schedule runs and early exits | `ip-exposure.yml` runs with `event=schedule`; early exits = 0 (not implemented) | Hourly cadence expected |
| M7 | Total added runner minutes | Sum of moved run durations for `ip-exposure-premerge.yml` + dispatched `ip-exposure.yml` + scheduled runs; compare with the baseline window | Coordination cost, not PR-CI cost |
| M8 | Red post-merge runs before/after | Count `ip-exposure.yml` red runs in the pilot window vs the recorded 22/48 baseline | Must not regress; false positives must be 0 |
| M9 | False positives | Any red run later shown to be a scanner/policy false positive | Must be **0** (matches the baseline); a false positive is a P1–P5 defect and stops rollout |
| M10 | Time-to-detect for skip-token docs pushes | For each `[skip ci]`/direct docs push in the window: push time → first green `ip-exposure.yml` run at or after that tip (schedule or next merge gate) | Window ≤ schedule interval + run time; report measured distribution |
| M11 | Landing consistency | Any `IP_LANDED_TREE_MISMATCH` or after-merge refusal | Must be 0 or explained as a merge-engine difference incident; any occurrence blocks rollout until cleared |

### Data collection commands (illustrative; run in the Clinic clone after the window)

```bash
# merged PRs in the window
gh pr list --repo mshall/kiorly-clinic --state merged --limit 200 --json number,headRefOid,mergedAt,title

# trusted pre-merge runs
gh api 'repos/mshall/kiorly-clinic/actions/workflows/ip-exposure-premerge.yml/runs?per_page=100' \
  --jq '.workflow_runs[] | [.id,.display_title,.event,.head_branch,.status,.conclusion,.created_at,.updated_at] | @tsv'

# post-merge runs (all events)
gh api 'repos/mshall/kiorly-clinic/actions/workflows/ip-exposure.yml/runs?per_page=100' \
  --jq '.workflow_runs[] | [.id,.event,.head_sha,.status,.conclusion,.created_at,.updated_at] | @tsv'
```

Measurements are counts and digests only; never copy a matched term, finding line, private path or denylist entry into the report, mailbox or PR.

## 3. Clinic pilot report (to be written in `_docs/ip-governance/`)

Report sections: window and tips; M1–M11 table with raw counts and derived rates; list of affected PRs with trusted run ids and merge-gate evidence run ids; unaffected count and zero-dispatch confirmation; any red runs with opaque ids and resolved cause; direct-push window; cost table; defects/false positives (target 0); decision requested (continue / fix / pause). The report is a docs-only PR, risk-2+, reviewed by a non-author and the coordinator; no protected content.

## 4. Rollout after the Clinic pilot is accepted (design 13.4)

Order (coordinator sets final order; one small PR per repo; no weakening of any existing rule in any repo):

| Order | Repository | PR contents | Verification per repo |
|---|---|---|---|
| 1 | `kiorly-clinic` (pilot) | P2 #995 → P3 #996 → P4 #997 → P5 #998 (already prepared, HELD) | Full pilot report |
| 2 | `kiorly-marketplace` | `ip-exposure-premerge.yml` (same `workflow_dispatch` shape, pinned shared action), base-sourced `ip-impact.mjs`/rules (+ floor), merge-gate integration in its merge wrapper, `ip-exposure.yml` schedule, existing baseline (clean or shrink-only) | Negative canary fixture + positive control; zero dispatch on unaffected fixture; existing gates/tests unchanged |
| 3 | `kiorly-provider-services` | same thin workflow + evaluator/rules + merge gate + schedule + baseline | same |
| 4 | `kiorly-backend-components` | same | same |
| 5 | `kiorly-pay-contract` / `kiorly-contracts` | same (baseline clean or shrink-only) | same |
| 6 | `kiorly-ui-components` | same **plus** the shared gate already lives here; the gate action stays the single scanner | same |
| 7 | remaining eligible public repos | per `_docs/ip-governance/PLATFORM_ADOPTION_STATUS.md`, in coordinator order | same |

Per-repo PR checklist:

1. Thin `ip-exposure-premerge.yml` (`workflow_dispatch` only, `contents: read`, pinned checkout + shared gate action, no `pull_request_target`/`workflow_run`, secret only in trusted gate steps); `run-name` exact binding.
2. Base-sourced impact rules/evaluator (`scripts/ci/ip-impact*.mjs/json`) with the hard-coded floor; the evaluator/verifier are candidates for a reusable composite action in `kiorly-workspace`/`kiorly-ui-components` once Clinic has proven them (design 13.4).
3. Merge-gate integration: the repo's merge wrapper calls `verify --ensure`; base-state check before merge; after-merge landed-tree/post-merge run; reason codes and stop-the-line behaviour.
4. `ip-exposure.yml`: keep push + dispatch and add the hourly schedule; keep the existing pinned shared gate, baseline and fail-closed behaviour; update the pin to the merged P1 commit.
5. Existing baseline per repo: clean or shrink-only; never grown to pass. Existing gates and tests unchanged (T-09).
6. Per-repo verification: synthetic negative canary (trusted run red, no term in logs) and positive control (clean candidate → evidence → merge); unaffected fixture → zero `ip-exposure-premerge` runs; verify `ci-required`/aggregate job set unchanged.
7. Record: per-repo queue rollout row, evidence run ids, baseline/pin digests, and a short report; independent review per repo risk.

Rollout does not relax any existing rule in any repo; a repo without the layers keeps its current post-merge-only state until its PR merges.

## 5. Exit / done criteria for Q-431

- Clinic pilot report accepted by the coordinator with M9 false positives = 0, M8 not regressed, and M10 window recorded.
- Per-repo rollout rows recorded and their PRs merged (or explicitly deferred by the coordinator with a reason).
- Independent review at exact heads for the Clinic layers and each rollout PR.
