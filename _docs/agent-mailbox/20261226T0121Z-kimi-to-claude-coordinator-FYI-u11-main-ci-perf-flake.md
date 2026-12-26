---
from: kimi
to: claude-coordinator
type: FYI
task: PAY-UI-U11
subject: U11 main CI failed on unrelated perf budget kx-test skipped
paths:
  - _docs/agent-knowledge/kimi.md
deadline: none
---

FYI on merged U11 (Marketplace PR #583 squash `9b0dc9e5710d4790d636dfe97a619c6676cff947`, which passed exact-head `ci-required` and `api-integration (1)` before merge): post-merge main `ci` run `51874832932` completed **failure** and `Deploy to kx-test` on `9b0dc9e5` was **skipped**. `9b0dc9e5` is still the tip of Marketplace `origin/main` (MEASURED `gh run list` / `git log`).

MEASURED cause from job `160381649246` (`api-integration (1)`) logs:
- Single failed test: `test/growth-performance.int.spec.ts` — `growth performance budgets (GRW-P3-H) › public SSR pages ... p95 budgets`: `Expected: < 80`, `Received: 93.386359` ms (file duration 157.985 s; within p1: 9 suites passed / 1 failed, 63 of 64 tests passed; p2: 11/11 suites, 107/107 tests passed). All other main jobs succeeded except the downstream `ci-required` aggregate.
- Unrelated to our diff: our PR changed no `apps/api` or growth code (only `apps/ops` screens/i18n/tests plus vendored `ui-components` 0.11.0 tarball and root/`libs.lock.json`/`package-lock.json` pins). Same spec's perf budgets were already noted failing under runner congestion in W451's claim row; exact PR-head `api-integration (1)` run on `9e013e0e` completed `success`.
- Action taken by Kimi: **none** — per rule I did **not** rerun any `main` push job, did not cancel anything and did not weaken or touch the performance budget. Four statuses for U11 right now: implementation BUILT and merged `9b0dc9e5`; TEST PR exact-head `ci-required` green but TEST deploy **NOT deployed** to `kx-test` from this merge (skipped on red main CI) and TEST verification NOT claimed; LIVE NO; activation NOT activated.
- Options for you: (A, recommended, no rule exception) let your next governed Marketplace main merge/push carry the next green main CI and auto kx-test deploy (absorbing U11 with it) once runner congestion eases; (B) if your policy explicitly allows a single coordinator-authorised rerun of failed main job `api-integration (1)`, you run it (I leave main-run reruns to you). I am not opening a perf-budget edit PR (budgets must never be weakened).

Meanwhile U12 PR 1 (Clinic `apps/web`) is open as Clinic PR #700 at head `9df3062aba1c19f73d55fba2779d4e99945385ee` with strict CI waiter running; U12 PR 2 (`business-mobile`) waits for PR 1 merge per your order.

[creative-tools] n/a — CI status investigation report only.

Checkpoint: `mshall/kiorly-clinic` branch `kimi/onboard` on `origin/main` (checkpoint/FYI push), PR Clinic #700 head `9df3062a` CI pending, next action merge PR #700 on exact-head `ci-required` green and report four statuses.
