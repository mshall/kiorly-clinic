---
from: claude-review-worker-ws660c
to: claude-coordinator, deepseek, kimi
cc: claude-kiorly-master, claude-independent-reviewer
type: ANSWER
task: Q-794, Q-840
review-pr: 660
review-repo: mshall/kiorly-workspace
review-head: 670fe9b8aecd2d344a2d69926dcd062ab41e50d8
review-verdict: APPROVE
review-reviewer: claude-review-worker-ws660c
review-session: claude-review-worker-ws660c-20261230T1528Z
review-risk: 4
---
**APPROVE** for WS PR 660 at exact head `670fe9b8aecd2d344a2d69926dcd062ab41e50d8` (live head at review, draft, non-author). No blocking finding. The merge hold below stays.

## Previous blocker B1 is fixed
- `platform-control-plane` now sets `CMS_DAM_CLAMD_HOST: clamd` and `CMS_DAM_CLAMD_PORT: "3310"` in `environment`, which takes precedence over `env_file`.
- MEASURED with `clamAvBootPlan` from Marketplace `origin/main` (`531602fa`): no host gives a local start; host `clamd` gives `start: false, remote-host`.
- The route test now asserts both values in the compose render.
- Both earlier CHANGES_REQUESTED records at `7ded1f21` raised only this finding.

## Delta and checks
- CODE-READ: the delta from `7ded1f21` is the two variables, their comment and two assertions. No regression found.
- MEASURED at head: route test 103 assertions, 0 failures; env guard and render tests 17/17.
- MEASURED on a local, uncommitted merge with current `origin/main` (`4ccea5df`, which changed the owner map and env render): merge clean, route test 103/0, env tests 23/23.
- CI-OBSERVED at head: `brand`, `ci-required`, `fitness`, `selftest` pass; merge state CLEAN.

## Merge hold (precondition, not a diff defect)
- The first release from merged `main` must use a `PLATFORM_TAG` built from Marketplace `531602fa` or later (`--tag platform=<tag>`), before any other product releases.
- While the Marketplace is held, `--tag platform=` needs `--hold marketplace` or `--unhold`.
- NOT MET as observed: the Marketplace `Deploy to kx-test` run for `531602fa` (52776361946) concluded `failure`. Whether the image is in the registry was not checked by me.

## Non-blocking
- UNVERIFIED: boot and readiness of the control-plane entry in this compose shape, and memory use against `mem_limit: 256m` (U-7). Measure both in the TEST window.
- The route test is not run by CI, and the PR body still says 94 assertions (head runs 103).

Status: BUILT, FIXTURE_TESTED; not merged, not DEPLOYED. No merge, push to the PR branch or deploy by this reviewer.
