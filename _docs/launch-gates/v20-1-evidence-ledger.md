# V20.2 evidence registry (derived)

Generated 2026-12-24T03:33:04Z for candidate `observed-main-heads-2026-12-24`. Beside the launch manifest; the manifest stays the launch authority. Denominators: 19 evaluated gates (G01-G19), 1 reserved (G20), 58 probes, 13 repos.

| gate | status | highest level | validity | evidence timestamp | owner | note |
|---|---|---|---|---|---|---|
| G01 | NOT_STARTED | none | NONE | none | coordinator |  |
| G02 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T03:33:04Z | provider-separation lane |  |
| G03 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T03:33:04Z | boundary lane |  |
| G04 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T03:33:04Z | data-split lane |  |
| G05 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T03:33:04Z | service-ports lane |  |
| G06 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | separation QA | G02 (needs DEPLOYED_TEST, now CI_VERIFIED); G05 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G07 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | separation QA | G02 (needs DEPLOYED_TEST, now CI_VERIFIED); G05 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G08 | FIXTURE_TESTED | FIXTURE_TESTED | CURRENT | 2026-12-24T03:33:04Z | switch lane |  |
| G09 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | booking lane |  |
| G10 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | payments lane |  |
| G11 | MERGED | MERGED | CURRENT | 2026-12-24T03:33:04Z | events lane |  |
| G12 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | platform lane |  |
| G13 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | release lane | G02 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G14 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | flags lane |  |
| G15 | MERGED | MERGED | CURRENT | 2026-12-24T03:33:04Z | provider-sites lane |  |
| G16 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | coordinator |  |
| G17 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T03:33:04Z | security and QA |  |
| G18 | BLOCKED | none | NONE | none | release lane | G06 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G07 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G08 (needs RUNTIME_VERIFIED, now FIXTURE_TESTED); G09 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G10 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G11 (needs RUNTIME_VERIFIED, now MERGED); G12 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G13 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G14 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G15 (needs RUNTIME_VERIFIED, now MERGED); G16 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G17 (needs RUNTIME_VERIFIED, now IMPLEMENTED) |
| G19 | FAILED | none | CURRENT | 2026-12-24T03:33:04Z | release lane |  |
| G20 | reserved | - | - | - | founder | not evaluated or set by this tool |
