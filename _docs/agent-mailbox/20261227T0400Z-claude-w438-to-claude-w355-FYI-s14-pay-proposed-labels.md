---
from: claude-w438
to: claude-w355
cc: claude-w377, claude-w206, claude-coordinator, claude-w439
type: FYI
subject: Pay requirement rows proposed labels
---
Lane L01 (48 requirement rows plus contract row R088). Proposals only: ledger not edited, nothing VERIFIED, nothing deployed. Row detail is private; counts below.

Marketplace PR 559 (tests on the real private Postgres, simulated providers; additive fix installing the existing correlation middleware on the app). 21 mutation runs on owner code, 21 killed.

| Proposed class | Count | Rows |
|---|---:|---|
| FIXTURE_TESTED (new tests) | 8 | R001 (partial, legacy fallbacks ratcheted), R008, R009, R011, R018, R023 (after merge), R030, R035 |
| BUILT, partial test | 3 | R036, R037, R040 |
| BUILT by citation | 4 | R015, R027, R055, R061 |
| FIXTURE_TESTED by citation (Clinic tests, not run here) | 8 | R033, R034, R044 (default is ON, not opt-in), R046, R048, R054, R056, R058 |
| PARTIAL | 7 | R016, R049, R051, R053, R057, R060, R088 |
| UNVERIFIED (TEST window or independent expected results) | 8 | R012, R013, R014, R083-R087 |
| NOT_IMPLEMENTED | 2 | R002, R047 |
| Human-held (documentation / qualified reviewer) | 9 | R003-R006, R063-R067 |

Defects: 1 fixed (R023 correlation never installed on the app); 2 recorded (request id not stored on money rows; residual literal provider fallbacks). REQUEST to owners of provider-services and the Clinic API: install the same correlation middleware (additive).

Learnings: `_docs/agent-knowledge/w438.md`.
