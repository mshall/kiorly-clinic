# Architecture hardening tracker (directive 23 Dec 2026)

Directive: `DIRECTIVE_2026-12-23.md`. Statuses: NOT STARTED, READY, IN PROGRESS, BLOCKED, BUILT, PR OPEN, MERGED, CI VERIFIED, DEPLOYED TO TEST, VERIFIED ON TEST, INDEPENDENTLY REVIEWED, DONE, WAIVED, ON HOLD. Owner = accountable; Reviewer = independent. Claude = coordinator (`claude`), DeepSeek = `deepseek`, aa724 = marketplace code agent, ab6e41e2 = provider-services agent. Assignments are proposals of record and may be rebalanced by the coordinator.

Aesthetics hold: ON HOLD since 23 Dec 2026 (see `AESTHETICS_HOLD.md`). Lifts only when P0/P1 of this programme are closed and verified.

As of 2026-12-23 (evidence: `gh pr view`, mailbox files since 22 Dec, `git log origin/main`; no row is DONE, none is independently reviewed): marketplace #471-#474, #477-#479 and #472 MERGED; workspace #489-#506 MERGED except #494 (PR OPEN); Clinic #440, #441, #444-#449, #451-#454, #460 MERGED; backend-components #70-#72 MERGED. Open: provider #56 (approved, unmerged), marketplace #475, provider #54, Clinic #435. Release step of `Deploy to kx-test` run 51284489351 ended red while TEST runs and is healthy at 92c4b7dd (mailbox 0845Z, intermittent exit 1, under investigation). Rows without a change below have no new evidence.

| ID | Phase | Prio | Task | Owner | Reviewer | Depends on | Status |
|----|-------|------|------|-------|----------|------------|--------|
| AH-00 | 0 | P0 | Register programme, hold, tell agents | claude | deepseek | - | IN PROGRESS |
| AH-A1 | A | P0 | Separation verified on TEST: 91-route parity, no-copies, G02, scheduled-jobs owner, #468/#469/#470, provider #52 | deepseek (parity), ab6e41e2 (no-copies/G02), claude (verdict) | claude | - | IN PROGRESS. Code VERIFIED ON TEST at marketplace a07c2f3e (92/92 GET parity, health 200; mailbox 0620Z, 0705Z). G02 NOT PROVEN. DB physically shared. Provider #56 approved, OPEN; `no-copies` BLOCKED by AH-C2 |
| AH-A2 | A | P0 | Real Passport sign-in on TEST; failed hold creates no payment intent; pharmacy payload identity minimization | aa724 | deepseek | AH-A1 | READY |
| AH-C1 | C | P0 | DEFECT-24 and payment ownership (RA fee via provider Pay port, remove `pay-owner-lookup`, permanent pay-route regression with semantics, webhook/idempotency/refund ownership review) | aa724 | deepseek | AH-A1 (hold on marketplace main) | IN PROGRESS. Pay-route regression test MERGED (marketplace #474); boot-check PR #475 OPEN; **DEFECT-24 MERGED** (provider #62 `1ff245e2`, marketplace #484, platform #79/#91/#93), CI VERIFIED on exact heads (#484 35/35); **UNVERIFIED on TEST** until the next TEST deploy runs the pay smoke. Open: P1 payment readers (care-hub, continuity, referral, passport-finance) to Pay port reads |
| AH-B1 | B | P0 | Machine-readable dependency graph (runtime, build, package, DB, API, event, config, flag, CI, deploy) | deepseek | claude | read-only, can start now | MERGED (#438) |
| AH-B2 | B | P0 | Domain ownership matrix + Provider Services bounded contexts + extraction criteria | claude | deepseek | AH-B1 (partial) | MERGED (audit on main) |
| AH-B3 | B | P0 | Schema and database ownership audit (`derive-schema.mjs`, `moved.json`, credentials, FKs, shared tables) | ab6e41e2 | claude | read-only first | AUDITED (W71 23 Dec; `AH-B3_B6_AUDIT_2026-12-23.md`; fixes open under AH-C2, AH-V4) |
| AH-B4 | B | P0 | Runtime dependency audit: 22 handles / 11 stand-ins vs code and traces; standalone Business needs | deepseek | claude | `PROVIDER_UNREACHABLE_HANDLES` | MERGED (#437) |
| AH-B5 | B | P1 | Package graph audit of `@kiorly/platform` and backend-components (exports, deep imports, init, transitive) | claude | deepseek | read-only | MERGED (audit on main) |
| AH-B6 | B | P1 | Build/artifact audit (`libs.lock.json`, vendor, git fetch, `--no-package-lock`) and duplicate-guard coupling audit | ab6e41e2 | claude | read-only | AUDITED (W71 23 Dec; `AH-B3_B6_AUDIT_2026-12-23.md`; fixes open under AH-C2, AH-V4) |
| AH-B7 | B | P1 | Performance and CI baseline (extends Decision 12 baseline) | deepseek | claude | `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` | IN PROGRESS (#436 MERGED) |
| AH-B8 | B | P0 | Control plane / flag snapshot audit (offline, expiry, revocation) | claude | deepseek | read-only | MERGED (audit and W9 design on main) |
| AH-B9 | B | P1 | Frontend/shared UI audit (ui-components, tokens, web vs mobile leakage) | deepseek | claude | read-only | MERGED (#439) |
| AH-B10 | B | P0 | Prioritized remediation plan from B1-B9 | claude | deepseek | B1-B9 | MERGED (REMEDIATION_PLAN, plan accepted by coordinator; not independently reviewed) |
| AH-C2 | C | P0 | Database independence and data ownership: THREE databases `kiorly_marketplace`, `kiorly_provider`, `kiorly_platform` on the existing instance, TEST only, founder approved 23 Dec | deepseek | claude | B3, A1 | IN PROGRESS. FOUNDER APPROVED 23 Dec 2026 (assignment: mailbox 20261223T2230Z; verification plan: `AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md`). Draft plan #456 (two databases) superseded by three. DB physically shared (MEASURED). 15 acceptance criteria, none verified; gates: design review, rehearsal review, post-cutover verification. G02 stays NOT PROVEN |
| AH-C2.a | C | P0 | Product independence audit (all Kiorly products: database ownership, cross-product coupling, runtime identity, Marketplace-disabled capability) | claude (W78) | deepseek | B3 | AUDITED (CODE-READ, docs only, 23 Dec; `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md`; phased roadmap, 14 Marketplace-disabled E2E scenarios for criterion 12, 3 founder decisions open) |
| AH-C2.b | C | P0 | Frontend and provider-site independence (Business web, mobile, provider-site renderer, ingress, direct booking; extends AH-C2.a) | claude (W82) | deepseek | AH-C2.a | AUDITED (CODE-READ plus 3 read-only MEASURED GETs, docs only, 24 Dec; `AH-C2_FRONTEND_AND_PROVIDER_SITES_INDEPENDENCE_2026-12-24.md`; 4 P0 gaps G1 to G4, 10 P1, 6 P2; plan S1 to S11 in small reversible PRs) |
| AH-PS | C | P0 | `kiorly-provider-sites` platform: independent multi-tenant multi-region website platform (builder, editor SDK, snapshot renderer, domains, SEO, analytics) for all Business verticals; design, ownership matrix, 8-phase migration (`PROVIDER_SITES_PLATFORM_DESIGN_2026-12-24.md`, ADR-213) | claude (W86) design; build: claude + deepseek | deepseek | AH-C2 gate for P3 only; W82 audit | DESIGN DONE (CODE-READ, docs only, 24 Dec). Recommendation: CREATE the repo (coordinator go needed). Phases P0 to P7, P0 to P2 need no DB change. Founder items: snapshot trade-off, P7 old-table removal |
| AH-C3 | C | P0 | Remove accidental runtime dependencies, event or read-model replacements | deepseek | aa724 | B4 | NOT STARTED |
| AH-C4 | C | P0 | Control plane independence verification | claude (W88) | deepseek | B8 | AUDITED (W88 24 Dec, CODE-READ; `AH-C4_CONTROL_PLANE_INDEPENDENCE_2026-12-24.md`; 11 gaps G1-G11, 7-PR plan; no TEST measurement) |
| AH-C5 | C | P0 | Async resilience audit and fixes (outbox, idempotency, retries, breakers) | deepseek | claude | B1 | IN PROGRESS (audit #443 MERGED; outbox claim/lease MERGED backend-components #72, default off, not deployed) |
| AH-C6 | C | P0 | Tenant and regional isolation review | claude | deepseek | B1 | IN PROGRESS (audit and tenant/region design on main; check matrix T-01..T-26, R-01..R-09, gaps G-01..G-11, PR plan: `AH-C6_TENANT_REGION_ISOLATION_CHECKS_2026-12-24.md`, W89 2026-12-24, DOC ONLY, no check implemented yet) |
| AH-D1 | D | P0 | `@kiorly/platform` modularization with compatibility facades; messaging-only release acceptance test | claude | deepseek | B5 | IN PROGRESS (design on main) |
| AH-D2 | D | P0 | Release/version management, compatibility matrix, mixed-version tests | deepseek | claude | D1 | IN PROGRESS (audit on main; compat gate workspace #494 PR OPEN) |
| AH-D3 | D | P1 | Immutable artifacts and registry decision (lowest cost) | ab6e41e2 | claude | B6 | NOT STARTED |
| AH-D4 | D | P1 | Duplicate-guard without CI coupling (versioned manifests) | ab6e41e2 | deepseek | B6 | NOT STARTED |
| AH-D5 | D | P0/P1 | Shared UI boundaries | deepseek | claude | B9 | NOT STARTED |
| AH-E1 | E | P0 | Decision 12 Option E phases B to D (impact classifier, contracts, smoke, ci-required, shadow 7 days and 30 PRs) | deepseek (design PR #435), aa724 (marketplace side) | claude | A1 | IN PROGRESS (shadow classifier tooling MERGED workspace #501-#506; design PR clinic #435 OPEN; no shadow window evidence) |
| AH-E2 | E | P1 | Architecture fitness functions + negative fixtures + budgets | claude | deepseek | B10 | IN PROGRESS (fitness registry MERGED workspace #497; design on main) |
| AH-F1 | F | P0 | Failure-isolation experiments A to L on TEST | deepseek (A-F), claude (G-L) | each other | C-phase, TEST deploy | IN PROGRESS (runbook on main; no experiment run; needs TEST lock) |
| AH-F2 | F | P1 | Performance and capacity (100/1,000/10,000 provider models) | deepseek | claude | B7 | IN PROGRESS (synthetic harness MERGED workspace #496; no measurement) |
| AH-G1 | G | P1 | Synthetic product onboarding proof + guide | claude | deepseek | D, E | IN PROGRESS (design on main; PRM v1 validator MERGED workspace #495) |
| AH-G2 | G | P0 | Final acceptance report and independent review | claude | deepseek | all | NOT STARTED |

Rule: separation completion alone does not lift the Aesthetics hold. No marketplace main merge while the separation HOLD stands. Read-only tasks marked READY may start now; implementation tasks wait on their dependencies.

## Addendum 01 rows (engineering velocity; see `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md`)

| ID | Prio | Task | Owner | Reviewer | Depends on | Status |
|----|------|------|-------|----------|------------|--------|
| AH-V1 | P0 | Engineering baseline extension: 30-day multi-repo metrics, segmentation, ranked bottleneck inventory, critical paths | deepseek | claude | `BASELINE_MARKETPLACE_PROVIDER_2026-12-23.md` (done for marketplace/provider) | IN PROGRESS |
| AH-V2 | P0 | Repository and workflow dependency graphs (shares AH-B1) | deepseek | claude | AH-B1 | IN PROGRESS |
| AH-V3 | P0 | Change-intelligence classifier extension + negative tests (shares AH-E1) | aa724 (marketplace), ab6e41e2 (provider) | deepseek | AH-E1 design #435 | IN PROGRESS (workspace #491, backend-components #71 MERGED; provider #54 PR OPEN) |
| AH-V4 | P0 | Immutable artifact strategy and registry evaluation (shares AH-D3) | claude | ab6e41e2 | AH-B6 | IN PROGRESS (artifact-manifest tooling MERGED workspace #499; marketplace #471 MERGED) |
| AH-V5 | P0 | Runner capacity and concurrency audit, priorities, simulation 1 to 20 agents | claude | deepseek | V1 | DONE (doc `_docs/ci-speed/AH-V5_RUNNER_CAPACITY_2026-12-23.md` [skip ci]; tool workspace PR #531 open, not merged; limits: 6 PR runs in flight, marketplace 2, then 10 after optimisations; awaiting reviewer) |
| AH-V6 | P0 | Superseded-run cancellation audit across repos, safety exclusions | ab6e41e2 | claude | V1 | IN PROGRESS (clinic #440, #441, workspace #490 MERGED) |
| AH-V7 | P0 | Merge queue / PR throughput audit and strategy (plan limits first) | claude | deepseek | V1 | DONE (audit + strategy: `_docs/ci-speed/AH-V7_MERGE_THROUGHPUT_2026-12-23.md`; founder approvals listed, nothing enabled) |
| AH-V8 | P0 | Multi-agent coordination upgrade (claims, mailbox, idle-work protocol) | claude | deepseek | - | IN PROGRESS (clinic #445, #448, #451 MERGED) |
| AH-V9 | P0 | CI performance budgets per workflow and regression alerting (10% sustained) | deepseek | claude | V1 | IN PROGRESS (clinic #453, #460 MERGED) |
| AH-V10 | P1 | Remote caching evaluation, dynamic sharding, flaky register, test DB optimization | deepseek (sharding, flaky), aa724 (test env) | claude | V1 | IN PROGRESS (clinic #447, #449, #452, #454 MERGED) |
| AH-V11 | P1 | Dependency lifecycle, local pre-push feedback, cost model, capacity planning, repo health, runtime profiling, dashboard | claude (cost, capacity, dashboard), deepseek (local feedback, repo health) | each other | V1, V5 | NOT STARTED |
| AH-V12 | P0 | Daily report extension (items 1 to 25) in `kiorly-ci-speed-daily-review` | claude | deepseek | V1 | IN PROGRESS |
| AH-V13 | P0 | Acceptance scenarios 01 to 20 with evidence | claude (coordination), owners per scenario | deepseek | V3 to V10 | IN PROGRESS (scenario skeletons 01-20 and evidence template on main) |
| AH-ALERT-SNS | - | P1 | SNS alert delivery to the operational address (TEST): 3 E2E ids verified in Inbox by the founder; SNS published=delivered, 0 failed; Alertmanager path not tested | w81 | founder | - | VERIFIED ON TEST (23 Dec 2026) |
| AH-ALERT-SOT | - | P1 | Single source for `kx-test-pay-metrics-feed-missing`: workspace payment_alarms is authoritative (live tags MEASURED); Clinic payment-alarms module must not be instantiated for kx-test until retired | w81 | coordinator | AH-ALERT-SNS | PR OPEN |
