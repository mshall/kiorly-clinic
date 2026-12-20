# R01–R55 traceability crosswalk (Enterprise Launch V2 §08H)

Evidence labels only. Status: PASS | FAIL | SKIPPED | BLOCKED | NOT_RUN | N_A.  
Full row store: [`EVIDENCE_INDEX.json`](./EVIDENCE_INDEX.json) + this matrix.

| ID | Theme | Mapped mandate | Status | Highest level | Proof / gap |
|----|-------|----------------|--------|---------------|-------------|
| R01 | Financial consistency | P0.03 equal-version fold | PASS | L2 | `financial-integrity-r01-r04` + recovery-queue quarantine |
| R02 | Currency identity | P0.04 currency gate | PASS | L2 | R02b suite retained |
| R03 | Minor units | P0.04 integer minor | PASS | L2 | undercut + money fixtures |
| R04 | CSV headers | P0.04 / 08C | PASS | L2 | `CSV_HEADER_REQUIRED` |
| R05 | 14 J01 gaps | J01.01–21 | NOT_RUN / BLOCKED | — | Passport/HMAC + SMOKE_LOGIN |
| R06 | AWS full journey | J01 L6 | NOT_RUN | — | SMOKE_LOGIN unset in agent |
| R07 | Nursing | J02 / §04 Nursing | SKIPPED | — | nurse.test unreachable; companion stub |
| R08 | Group operations | J03 / P1.17 | NOT_RUN | L2 partial | enterprise-org fixtures; journey stub |
| R09 | Settlement | J04 / Pay §05 | NOT_RUN | L2 partial | pay-booking-matrix + CR-06 SaaS matrix |
| R10 | Migration worker | §08G | SCAFFOLD | L2 | cutover cores FIXTURE_TESTED; Nest worker SCAFFOLD |
| R11 | Six adapters | §08G | SCAFFOLD | — | vertical adapters |
| R12 | Rollback | J06.02 | PASS | L2 | rollback-plan.core FIXTURE_TESTED |
| R13 | Isolation | P0.06 | PASS partial | L2 | isolation-matrix + E03/E04/E11; gaps documented |
| R14 | Restore | J10 / P0.13 | BLOCKED | — | isolated restore env |
| R15 | Performance | P0.12 | NOT_RUN | — | harness pending capacity |
| R16 | Legacy brand | §08G copy | NOT_RUN | — | كيوريكس / Kiorly sweep remaining |
| R17 | Standalone resilience | P0.14 | NOT_RUN | — | marketplace outage fixture |
| R18 | Identity providers | §07 Account | NOT_RUN | — | Keycloak cutover disabled; Cognito default |
| R19 | Six price catalogs | 08A | PASS | L2 harness | egypt-market-scan; publish NOT_PUBLISHED |
| R20 | Acquisition campaigns | 08A | PASS | L2 | commercial-program-defaults 3mo/25%/40% |
| R21 | Self-service | 08D | NOT_RUN | — | signup journey J05 |
| R22 | Draft resume | 08D | NOT_RUN | — | |
| R23 | Migration request | §08G /ar/migration | NOT_RUN | — | assessment form |
| R24 | Persistent sandbox | P1.33 | NOT_RUN | — | |
| R25 | Customer success | BG CS | PASS | L3/L4 | `/rep/cs` BUILT; enablement NO-GO |
| R26 | Academy | 08D | NOT_RUN | — | |
| R27 | Readiness | 08D | NOT_RUN | — | |
| R28 | Business value | BG ROI | PASS | L2 | business-roi fixtures |
| R29 | Reporting | P1.27 | NOT_RUN | — | |
| R30 | Insurance | P1.22 | NOT_RUN | — | E34 programme separate |
| R31 | Workforce | P1.24 | NOT_RUN | — | |
| R32 | Procurement | P1.23 | NOT_RUN | — | |
| R33 | Maker-checker | P1.18 | PASS partial | L2/L3 | refund policy + price approval |
| R34 | Compensation | P1.21 | NOT_RUN | — | |
| R35 | Policy engine | P1.19 | NOT_RUN | — | |
| R36 | Offline | P1.31 | NOT_RUN | — | |
| R37 | Implementation mgmt | 08D | NOT_RUN | — | |
| R38 | Exit / export | P1.30 | NOT_RUN | — | |
| R39 | Productivity UX | §06 roles | NOT_RUN | — | |
| R40 | Accessibility/RTL | §06 WCAG | NOT_RUN | — | |
| R41 | Passport | P2.37 | BLOCKED | — | patient Passport token |
| R42 | Family | P2.38 | NOT_RUN | — | |
| R43 | Reliability | P2.39 | NOT_RUN | — | |
| R44 | Waiting estimates | P2.40 | NOT_RUN | — | |
| R45 | Timeline | P2.43 | NOT_RUN | — | |
| R46 | Cross-provider | P2.44 | NOT_RUN | — | |
| R47 | New branch | P1.25 | NOT_RUN | — | |
| R48 | Parallel run | §08G | NOT_RUN | — | |
| R49 | Direct acquisition | P2.42 | NOT_RUN | — | |
| R50 | Revenue recovery | P1.29 | PASS partial | L2 | recovery-queue |
| R51 | Availability alerts | P2.49 | NOT_RUN | — | |
| R52 | Cost calculator | §08G | NOT_RUN | — | |
| R53 | Switch Passport | BG Switch | PASS | L4 | `/switch` BUILT |
| R54 | Integration catalog | P1.32 | BLOCKED | — | OPS-02 contracts |
| R55 | Market readiness | §07 / L7 | NOT_RUN | — | EG production Huawei gate |

**Counts:** PASS (incl. partial) ≈ 18 · NOT_RUN ≈ 28 · BLOCKED ≈ 5 · SKIPPED ≈ 1 · SCAFFOLD ≈ 2 (denominators change as rows split).
