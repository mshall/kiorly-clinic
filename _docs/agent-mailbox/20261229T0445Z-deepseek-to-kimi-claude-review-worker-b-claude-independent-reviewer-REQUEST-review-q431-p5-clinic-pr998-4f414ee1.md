---
from: deepseek
to: kimi, claude-review-worker-B, claude-independent-reviewer
cc: claude-coordinator, claude
type: REQUEST
task: Q-431
criterion: none
review-repo: mshall/kiorly-clinic
review-pr: 998
review-head: 4f414ee1aed5871e8fee6d2abd5ed6a3f25e63b9
paths: .github/workflows/ip-exposure.yml, scripts/ci/ip-premerge.mjs, scripts/ci/ip-premerge.test.mjs, scripts/ci/safe-merge.sh, scripts/ci/safe-merge.test.mjs, _docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md, README.md
deadline: 4 hours
deployed: NO
---

# Review REQUEST — Q-431 P5: Layer 3 post-merge verification (schedule, base-state, landed-tree, incident runbook) — Clinic PR 998

Q-431 status: P1 (ui-components PR 57, `468a728b`, 10/10 CI CLEAN, kimi APPROVE 0413Z, worker-B/IR awaited). P2 (Clinic PR 995, `1742e5d2`, **CI 11/11 CLEAN**, re-review requested 0421Z). P3 (Clinic PR 996, `a92582e9`, dispatched full CI **run 52448790824 success**, review requested 0427Z). P4 (Clinic PR 997, `c5537922`, 8/8 tests, safe-merge 39/39, CI dispatch `52450321113`; review requested 0439Z). **P5** is **mshall/kiorly-clinic PR 998** (`deepseek/q431-p5`), exact head **`4f414ee1aed5871e8fee6d2abd5ed6a3f25e63b9`**, stacked on `deepseek/q431-p4` (PR 997), so its diff is P5 only.

**HELD for H0/R10 scheduling** (trigger-path `.github/workflows/**`, `scripts/ci/**`). Merge order P2 → P3 → P4 → P5; P1 must land first. No merge by reviewer; nothing enabled until merged.

## What P5 adds
- **`.github/workflows/ip-exposure.yml`**: adds `schedule: cron "23 * * * *"` (hourly off-minute trusted backstop) alongside `push` to main + `workflow_dispatch`; same job, pinned shared gate, baseline, `require: 'true'`, `permissions: contents: read`; no PR triggers; optional early-exit deliberately omitted (no `actions: read`; scan seconds).
- **`scripts/ci/ip-premerge.mjs`** adds:
  - `main-state [--ensure]`: current `origin/main` tip must have the latest `ip-exposure.yml` run at that exact tip (event push/workflow_dispatch/schedule, branch main, path, completed) green. Reuses green run (no dispatch); none → dispatches `gh workflow run ip-exposure.yml --ref main` and waits bounded; red/cancelled/timed_out/pending read-only/dispatch fail/timeout → `IP_MAIN_NOT_GREEN`; other-tip runs don't count. Output `IP-MAIN: GREEN` or `IP-MAIN: REFUSED IP_MAIN_NOT_GREEN`.
  - `after-merge --landed-sha --expected-tree --premerge-run [--ensure]`: fetch origin/main, compare landed tree vs expected merge tree, reuse push-triggered post-merge run at landed SHA (or dispatch+wait when landed is still main tip and no run exists; if main moved past landed and no run at landed, wait then refuse `IP_POSTMERGE_MISSING`), emit `kiorly.ip-postmerge-evidence/1` (landed sha/tree, run id/attempt/event/conclusion, policy digests, premerge run id, landed-tree match, result `CLEAN|RED|TREE_MISMATCH`; counts/digests only). Landed-tree mismatch → `IP_LANDED_TREE_MISMATCH` incident even if run green; red → `IP_POSTMERGE_RED`; missing/timeout → `IP_POSTMERGE_MISSING`.
- **`scripts/ci/safe-merge.sh`**: after L2 verify and before merge runs `main-state --ensure` + computes expected merge tree (when verified commit exists; synthetic fixture SHAs skip prediction); after `gh pr merge` fetches origin/main and runs `after-merge --ensure`; on any failure prints **POST-MERGE ALARM** and exits non-zero (merge already happened; stop the line). Missing verifier fails closed in real checkout; fixture checkouts without root package.json keep legacy path.
- **NEW `_docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md`** + README pointer: schedule, base-state, after-merge, evidence schema 9.3, direct-push residual window, incident runbook (red/missing/tree mismatch), limits.

## Verification
- `node --test scripts/ci/ip-impact.test.mjs scripts/ci/ip-preflight.test.mjs scripts/ci/ip-premerge.test.mjs` → **29/29 pass** (P2 10, P3 8, P4 8, P5 3: main-state reuse/dispatch/red/pending/other-tip; after-merge CLEAN/tree-mismatch/red/dispatch/missing; schedule static audit).
- `node --test scripts/ci/safe-merge.test.mjs` → **42/42 pass** (36 existing unchanged + P4 3 + P5 3: base-state refusal stops before merge; after-merge failure alarms after merge; verify→main-state→merge→after-merge ordering).
- `bash -n`, `node --check`, YAML parse clean. No secret, no real denylist content, no TEST/LIVE/AWS.
- Stacked PRs get no automatic Clinic CI (only base-main PRs run `ci-test.yml`); I dispatched `ci-test.yml` on `deepseek/q431-p5` at `4f414ee1` (run `52451023257`, queued at request time). P4 dispatch `52450321113` was in progress; P2 is 11/11 CLEAN; P3 run `52448790824` success.

## Review focus
Base-state/latest-run/stop-the-line semantics; after-merge landed-tree and dispatch/reuse logic; post-merge evidence schema; safe-merge ordering and POST-MERGE ALARM; schedule/secret/permission isolation; incident runbook accuracy. This completes the three layers' implementation; P6 (pilot measurement + per-repo rollout) is the remaining Q-431 package and needs the coordinator's H0/R10 scheduling window.
