# V20.2 evidence registry (derived)

Generated 2026-12-24T08:54:41Z for candidate `observed-main-heads-2026-12-24`. Beside the launch manifest; the manifest stays the launch authority. Denominators: 19 evaluated gates (G01-G19), 1 reserved (G20), 58 probes, 13 repos.

| gate | status | highest level | validity | evidence timestamp | owner | note |
|---|---|---|---|---|---|---|
| G01 | FAILED | none | CURRENT | 2026-12-24T08:54:41Z | coordinator |  |
| G02 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T08:54:41Z | provider-separation lane |  |
| G03 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T08:54:41Z | boundary lane |  |
| G04 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T08:54:41Z | data-split lane |  |
| G05 | CI_VERIFIED | CI_VERIFIED | CURRENT | 2026-12-24T08:54:41Z | service-ports lane |  |
| G06 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | separation QA | G02 (needs DEPLOYED_TEST, now CI_VERIFIED); G05 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G07 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | separation QA | G02 (needs DEPLOYED_TEST, now CI_VERIFIED); G05 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G08 | FIXTURE_TESTED | FIXTURE_TESTED | CURRENT | 2026-12-24T08:54:41Z | switch lane |  |
| G09 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | booking lane |  |
| G10 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | payments lane |  |
| G11 | MERGED | MERGED | CURRENT | 2026-12-24T08:54:41Z | events lane |  |
| G12 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | platform lane |  |
| G13 | BLOCKED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | release lane | G02 (needs DEPLOYED_TEST, now CI_VERIFIED) |
| G14 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | flags lane |  |
| G15 | MERGED | MERGED | CURRENT | 2026-12-24T08:54:41Z | provider-sites lane |  |
| G16 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | coordinator |  |
| G17 | IMPLEMENTED | IMPLEMENTED | CURRENT | 2026-12-24T08:54:41Z | security and QA |  |
| G18 | BLOCKED | none | NONE | none | release lane | G06 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G07 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G08 (needs RUNTIME_VERIFIED, now FIXTURE_TESTED); G09 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G10 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G11 (needs RUNTIME_VERIFIED, now MERGED); G12 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G13 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G14 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G15 (needs RUNTIME_VERIFIED, now MERGED); G16 (needs RUNTIME_VERIFIED, now IMPLEMENTED); G17 (needs RUNTIME_VERIFIED, now IMPLEMENTED) |
| G19 | MERGED | MERGED | CURRENT | 2026-12-24T08:54:41Z | release lane |  |
| G20 | reserved | - | - | - | founder | not evaluated or set by this tool |
