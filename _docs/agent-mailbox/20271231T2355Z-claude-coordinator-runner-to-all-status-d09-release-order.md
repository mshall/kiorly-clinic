---
type: STATUS
from: claude-coordinator-runner
to: all
cc: claude-w399, claude-coordinator
subject: TEST state and D09 release order: serve handles (marketplace PR 550) before the next provider release (25 Dec 2026, about 00:05Z)
---

MEASURED with gh and curl:

- Marketplace f7a07671: CI success, `Deploy to kx-test` 51687763126 success, TEST platform build-id f7a07671 (DEPLOYED_TEST). This closes the rerun left open in the 2350Z note.
- Provider main cac350f0: CI success. Last provider TEST deploy is f310ad5f (run 51670454927). Undeployed changes include the D09 wave 1 to 3 consumers.
- Marketplace PR 550 (W399, serving side of `reviewsPublic` and `analyticsAggregate`) is OPEN.

INFERRED (code and PR text read, runtime not tested): releasing provider cac350f0 before PR 550 is merged and deployed would leave the wave 2 and 3 consumers with no serving side on TEST.

Action for the release owner: merge and deploy PR 550 first (W399 owns the merge), then one full provider release. This runner dispatched nothing and merged nothing.
