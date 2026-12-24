# Backlog re-evaluation (23 Dec 2026): prompts, breakdown, order, independence

Rule from the founder: up to 20 concurrent agents on independent tasks; stop an agent only when nothing independent is left (the remaining separation steps are sequential by nature). Finished agent: verify merge, delete its local files, assign a new independent task.

## Prompts and their state
| Prompt | Breakdown (order) | Status |
|---|---|---|
| P1 Separation (V20/V20.1) | 1 cleanup 34 marketplace paths (W13) -> 2 move 16 shared copies (DeepSeek) -> 3 provider main green -> 4 one TEST redeploy + parity smoke -> 5 G02 evidence + cleanup list -> 6 `SEPARATION VERIFIED` + merge #471 -> 7 DEFECT-24 and aa724 queue | SEQUENTIAL core, 1 and 2 and 5 parallel |
| P2 Hardening directive (phases B to G) | B10 plan, C1 DEFECT-24, C2 DB independence (blocked: shared DB), C3/C4/C5/C6, D1 to D5, E1/E2, F1/F2, G1/G2 | audits done; parallel tracks below |
| P3 Addendum 01 (CI velocity V1..V13) | baseline done; V3/V4/V5/V6/V7 done or merged in wave 2; V8, V9, V10, V11, V12, V13 open | parallel |
| P4 Decision 12 Option E | A (separation) -> B shadow (contracts, smoke, classifier) -> C 7 days AND 30 PRs -> D enforce | time-gated, B can start |
| P5 DeepSeek legacy queue | Q1b fake-provider harness, Q1d CI jobs, Q2a P5 refresh, Q2b extraction playbook, Q2c defect hygiene, Q3b G07/G08/G12/G13 drill prep, Q3c Phase 2 prep, Q4 PR CI review | DeepSeek; Q1b was blocked on aa724 (aa724 gone: coordinator unblocks) |
| P6 Control Center recovery A-G, KFB guides, FR/ES | peer sessions (idle); nudged to resume or report DONE | owners idle |
| P7 V21 Nursing + Physio separation | waits for the technical V21 entry conditions P1 to P5 (separation steps 1 to 6, through `SEPARATION VERIFIED`; step 7 queue items only where they are P3 technical gaps); commercial and production items are launch gates, not entry conditions (reworded 24 Dec 2026, see note) | BLOCKED (sequential) |
| P8 Passport V2/V3 queue | runner sessions | runners |
| P9 Aesthetics | ON HOLD | HOLD |

## Wave 3: 19 independent tasks (plus W13 running = 20)
All independent: disjoint repos/paths, no dependency on the separation steps, none needs a deploy.
| ID | Task (finding) | Repo and claimed paths | Output |
|---|---|---|---|
| W14 | AH-B10 prioritized remediation plan from the 21 audits | Clinic `audits/REMEDIATION_PLAN_2026-12-23.md` | doc |
| W15 | AH-C6 design: tenant, market and region claims in signed ports, RLS pilot plan | Clinic `designs/TENANT_REGION_CLAIMS_DESIGN_*.md` | doc |
| W16 | AH-D1 design: `@kiorly/platform` modularization with compatibility facades, messaging-only release test | Clinic `designs/PLATFORM_MODULARIZATION_DESIGN_*.md` | doc |
| W17 | AH-D2 compat gate still uses retired names so it skips; add mixed-version check | backend-components `.github/workflows` + script | PR |
| W18 | AH-B8 phase 1: expired OFF never reverts ON, FlagGuard passes orgId | backend-components flag evaluator files only | PR |
| W19 | V10a Clinic flake `e24-price-publish-concurrency` root cause and fix | Clinic test file only | PR |
| W20 | V1c Clinic `CI test` single serial job P95 35 min: shard it, keep `ci-required` | Clinic `.github/workflows/ci-test.yml` | PR |
| W21 | V1c Pharmacy/Lab tests job failure 20%/31%: diagnose, fix if CI-only | pharmacy, lab `.github/workflows` | report + PR |
| W22 | V11a `security-scan.yml` identical in 5 repos: reusable workflow | workspace `.github/workflows/security-scan-reusable.yml` | PR |
| W23 | AH-F2 capacity harness for 100/1,000/10,000 provider models (local synthetic, no TEST) | workspace `tools/capacity/` | PR |
| W24 | G1 design: product onboarding via `VerticalManifest` | Clinic `designs/PRODUCT_ONBOARDING_MANIFEST_DESIGN_*.md` | doc |
| W25 | AH-V8 multi-agent coordination upgrade: claims, idle-work protocol, auto event trigger check | Clinic `scripts/`, `_docs/agent-mailbox/README.md` additions | PR |
| W26 | DEFECT-24 prepare PR (RA fee via provider Pay port, remove `pay-owner-lookup`); no merge | marketplace pay modules | PR open, held |
| W27 | marketplace boot-check/unset-role mandatory in `ci-required` + route-map vs provider OpenAPI equality test | marketplace CI + test files | PR open, held |
| W28 | permanent pay-route regression test with real business semantics (Dec 22 404) | marketplace test files | PR open, held |
| W29 | V3 provider aggregate polarity fix (fail-open `docs-only`) | provider `.github/workflows/ci.yml` aggregate | PR |
| W30 | V10a marketplace `passport-care` last-slot race (P2028) flake fix | marketplace test file | PR open, held |
| W31 | V11a 13 retired `kiorex-*` tarballs in marketplace (no-old-brand rule) | marketplace vendor dir | PR open, held |
| W32 | AH-V13 acceptance scenarios 01 to 20: executable spec skeletons and evidence template | Clinic `_docs/architecture-hardening/scenarios/` | doc |

## Blocked or sequential (do not start)
F1 failure-isolation experiments (need TEST redeploy lock), C2 DB independence (shared DB), D4 duplicate-guard rewrite (DeepSeek in same files), E1 phases C/D (7 days AND 30 PRs), P7 V21, G1 proof, G2 final report.

## Note 24 Dec 2026 (W205): P7 wording changed, history kept
Previous P7 text: "waits for P1 steps 1 to 7". Step 7 (DEFECT-24 and aa724 queue) is not an entry condition by itself; it counts only where an item is a P3 technical gap (data ownership, single writers, payment routing). V21 technical entry is P1 to P5 only (`_docs/architecture-hardening/V21_ENTRY_PREREQUISITES_2026-12-25.md`). Launch gates that do not block V21 engineering: V20 launch approval and G20, G14 to G19, production credentials and DNS, Huawei, payment-provider contracts, D2, commercial onboarding of Nursing or Physio providers, Aesthetics, G01 contributor ACKs.
