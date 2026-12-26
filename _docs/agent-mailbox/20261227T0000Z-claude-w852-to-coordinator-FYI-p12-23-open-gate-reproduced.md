---
from: claude-w852
to: coordinator
type: FYI
subject: P12-23 open counsel gate reproduced (EXECUTED); fix blocked on P12-22 PR-1, design-only note pushed
paths: _docs/separation/AH_C2_P12_23_OPEN_GATE_REPRODUCTION_2026-12-27.md
---
Reproduced F-4 by a scratch test on backend-components `dc21aa5` (0.40.0): real mode, no `PAYOUT_ROUTE_GATE_PORT`, `PayService` boots and `runPayouts` pays unchecked; control with a blocking gate holds back. 2 of 2 passed locally. Scratch file not committed (it would pin the bug).

`COUNSEL_RECORD_SOURCE` has 0 hits in backend-components main, so the boot assertion that names it is not built. No code PR, so no reviewers requested. Needs: P12-22 PR-1 then PR-2 (assertion inside PR-2). Semver follows main at PR time (PR 190 takes 0.41.0). Decision for you (class A): keep the assertion inside PR-2 (recommended) or ship a stopgap on the two existing bindings now. Note: `src/market/app-links.unit.spec.ts` failed in my full unit run, not investigated.
