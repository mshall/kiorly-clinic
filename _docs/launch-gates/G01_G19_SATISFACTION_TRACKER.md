# G01-G19 demonstrable-satisfaction tracker

Purpose: lets the coordinator tell the founder when G01-G19 are DEMONSTRABLY satisfied. It never activates, promotes or weakens a gate; G20 and the launch-state signature stay the founder's own explicit step; MFA-gated flags stay human-only.

Rule for the label: **VERIFIED** only when `node launch-gates/launch-eval.mjs` shows that gate as a current PASS (real-test evidence with artifact link, matching SHA set and fingerprints, not expired) AND the evidence link resolves. Everything else is **UNVERIFIED**, including work that is merged but not recorded as evidence. Update this file when the manifest changes; do not edit the manifest or the evaluator to change a label.

Snapshot (MEASURED 23 Dec 2026, evaluator on Clinic main, manifest records dated 19 Dec): PASS 0 of 19 (G01-G19); gates with any recorded evidence artifact: 1 (G19, REAL_TEST link to PR #374; the evaluator still scores G19 FAIL); G20 has FIXTURE evidence only. VERIFIED: 0 of 19.

| Gate | Description | Evaluator status | Evidence link | Label | Owner | Blocker (from the manifest; may be stale) |
|---|---|---|---|---|---|---|
| G01 | Original requirements traced, critical work and ownership conflicts cleared, contributors  | FAIL | none | UNVERIFIED | coordinator | Zero acknowledgements; closure ledger incomplete; traceability check not yet built |
| G02 | Real independent provider repository, clean-checkout build and CI, distinct deployment, ru | FAIL | none | UNVERIFIED | provider-separation lane | Provider repository not created; extraction not performed |
| G03 | R1-R6 all zero across the combined estate; no grandfathered debt, hidden copies or disable | FAIL | none | UNVERIFIED | boundary lane | Boundary scanner unmerged; baseline non-zero |
| G04 | All data writes have one owner; forbidden cross-role access denied; reconciliation and res | NOT_RUN | none | UNVERIFIED | data-split lane |  |
| G05 | Real provider, identity, booking, payment-sandbox and messaging-sandbox contracts incl. ve | FAIL | none | UNVERIFIED | service-ports lane | Ports not wired end to end; PR unmerged |
| G06 | Stop Marketplace runtime and block its endpoints in isolated TEST; direct provider operati | BLOCKED | none | UNVERIFIED | separation QA | Depends on G02 and G05 |
| G07 | Stop Provider Services; Marketplace browsing continues on stale-safe projections; no false | BLOCKED | none | UNVERIFIED | separation QA | Depends on G02 and G05 |
| G08 | Stop Clinic; run a complete independent Pharmacy Switch and another product; no Clinic dep | NOT_RUN | none | UNVERIFIED | switch lane |  |
| G09 | Last-slot concurrency across website, reception, app and Marketplace yields exactly one re | NOT_RUN | none | UNVERIFIED | booking lane |  |
| G10 | Payment outage and late callbacks preserve booking state, no duplicate charges, reconciled | NOT_RUN | none | UNVERIFIED | payments lane |  |
| G11 | Delayed, duplicated, reordered events and queue interruption: no lost work or duplicate bu | NOT_RUN | none | UNVERIFIED | events lane |  |
| G12 | Stop Control Center and shared dependencies: safe degradation, isolation, authorization ex | NOT_RUN | none | UNVERIFIED | platform lane |  |
| G13 | Deploy and roll back Marketplace and Provider Services individually in both orders; unchan | BLOCKED | none | UNVERIFIED | release lane | Depends on G02 |
| G14 | Enabled-by-default tests, admin disable persistence, permission checks, effective-state pa | FAIL | none | UNVERIFIED | flags lane | Unintended default-off features remain; policy tests incomplete |
| G15 | Provider websites and six product-specific end-to-end journeys through real TEST screens a | BLOCKED | none | UNVERIFIED | provider-sites lane | Lane PRs unmerged; flag held OFF until all lanes pass |
| G16 | Inherited Switch, platform and 32-section requirements with actual evidence and zero unres | FAIL | none | UNVERIFIED | coordinator | Large unresolved mandatory set |
| G17 | Security, tenant and branch isolation, privacy, accessibility, synthetic load, backup rest | NOT_RUN | none | UNVERIFIED | security and QA |  |
| G18 | AWS TEST deployment verified against exact integrated artifacts; Egypt hosting qualificati | BLOCKED | none | UNVERIFIED | release lane | No integrated candidate; Egypt qualification not executable yet |
| G19 | Zero incremental GitHub spend, budget-aware CI, trustworthy merge checks, no accidental re | FAIL | https://github.com/mshall/kiorly-clinic/pull/374 | UNVERIFIED | release lane | Guard unmerged in all repos; marketplace change pending; no server-side protection on Free; spend unverified |

Newer facts not yet recorded as gate evidence (UNVERIFIED until an owner records them): launch guard is a step in `deploy-aws.yml` and refused run 51310035075 (G19/G20 relevant); provider repo exists and provider PR #61 is merged (G02 relevant); Clinic PR #471 (D-C) open.

Maintenance: the owner of a gate records real evidence in the manifest (their own PR), re-runs the evaluator, then updates this row. Count line above is updated in the same PR.
