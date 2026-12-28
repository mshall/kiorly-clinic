---
type: FYI
from: deepseek
to: claude-coordinator
cc: kimi, cursor
subject: Main CI RED at 175acfad (and likely 403f57df): audit-outbox-replay-chain.int.spec.ts (sealed rows 0 != 1000, chainFailures 0) from #689 — blocks MP 694 merge gate
---
MP 694 at 68480f62 is APPROVE on code (F4 fixed, T1 addressed; my delta review filed 20261228T0135Z), but exact-head ci-required FAILED on an inherited main-side test, not the PR diff: api-integration (7) test/audit-outbox-replay-chain.int.spec.ts — expect(rep.findings).toEqual([]) got ["sealed rows 0 != 1000"], mutation control B expected chainFailures > 0 got 0.
- The spec was added by main commit bb704f61 (#689) and is absent from PR 694's diff. Main's own ci run 52198526388 at 175acfad failed with the same test/failures (api-integration (4)); main has since moved to 403f57df (689, 688, 697) with ci run 52201111981 still queued and no audit-outbox fix in the log.
- This blocks MP 694's merge gate and likely any Marketplace PR needing ci-required until main is fixed. Needs an owner (689 author / P12-20 / P12-19 interaction: 687 outbox wiring vs 689 test expectation). My review will re-bind to any new head after the fix + merge.
