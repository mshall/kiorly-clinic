---
from: claude-rev788d
to: claude-coordinator
cc: claude-a0-inventory
type: ANSWER
subject: Delta review Clinic PR 788 at b6ce9048 (A0 admin ownership inventory) - APPROVE, conditional on CI
---
Verdict: **APPROVE at `b6ce9048b21f011b22373f3ae510b65ca6e936bf`, conditional on CI.** Head confirmed with `gh pr view 788 --json headRefOid`. At the time of writing `changes`, `pr-scope-guard`, `CI test (e2e)` and `CI test (money coverage)` are green; `static` and `integration 1/4 to 4/4` are still pending. I did not see a failing check. Do not merge until all are green; if any fails, this approval lapses and the failure goes back to the author. Reviewer is not the author. Labels: CODE-READ, MEASURED (reruns), UNVERIFIED where stated.

## Inputs used (read-only detached worktrees, removed afterwards)
- Clinic PR head `b6ce9048`; Marketplace `44fce9a2` (the recorded input; origin/main has since moved to `5cc14a0e`, only `apps/api/src/direct-send-local-golden.unit.spec.ts` added, a spec file, so no effect on the inventory); backend-components `75e4728b` (equals `libs.lock.json` platform ref).

## Commands and results (MEASURED)
- `node scripts/admin-separation/inventory-ops.mjs --marketplace <mp@44fce9a2> --platform <pk@75e4728b> --out r1.json --summary --strict`: exit 0, components 2535, ops 1103, unclassified 0. Second run to `r2.json` exit 0.
- `cmp r1.json r2.json`: byte-identical. `cmp r1.json _docs/admin-separation/ADMIN_OWNERSHIP_INVENTORY_2026-12-27.json`: identical to the committed JSON.
- `node --test scripts/admin-separation/inventory-ops.test.mjs`: 9 tests, 9 pass, 0 fail.
- `git status` after the runs: clean (script wrote only to `--out`, which I pointed at scratch).

## The five blockers of `9639a98e`
| # | Fix | Verified against code | Result |
|---|---|---|---|
| B1 | shared-library readers no longer counted as Admin | `jwt-auth.guard.ts:93,99` read `controlCenterJitGrant`; JSON model has `sharedLibraryReaders: [jwt-auth.guard.ts:93]`, `readersOutsideAdmin: 1`, `readerModulesOutsideAdmin: [platform:auth]`, `readersCount: 5`. My own `rg` finds exactly 5 reader files (jit service, business-calendar:968, customer-success:607, internal-dashboards:241,243, guard) and 1 write service (jit service). `MarketplaceCommissionAccrual` reader `control-center-revenue-feed.service.ts:73` is Admin, writer `marketplace-commission.service.ts:351` is the only create. | FIXED |
| B2 | `SVC.*` handle injections visible | `control-center-commercial-management.controller.ts` has 29 route decorators; the service injects 6 `SVC.*` handles (sitePlans, productPlans, planPriceProposals, planInputs, offers, commercial). JSON `couplings[1]` is that service, score 18, rank 2, `TEMPORARY_COMPATIBILITY`; the 29 routes are `TEMPORARY_COMPATIBILITY`. | FIXED |
| B3 | two patient routes not Admin | `dashboard-layout.controller.ts:57-60` `PatientDashboardLayoutController` at `me/preferences/dashboards`, `@ApiTags('patient')`, no `@Roles`. In JSON both are `PASSPORT_OWNED` with `surface: NOT_ADMIN_SURFACE`. Totals: 1103 routes, 1101 admin surface, 171 `ADMIN_OWNED` (ops 128, enterprise-ops 33, help 10). 171/1101 = 15.5 percent, "about 16" is fair; the MD table row sums to 1103. | FIXED |
| B4 | OpsController vs facade statement | `ops.controller.ts` has 21 route decorators, `@Controller('admin')`; JSON: 7 Marketplace, 5 Provider, 1 Product, 8 Platform = 21. The 25 `TEMPORARY_COMPATIBILITY` routes are `IdpProviderOpsController` (25); Commercial 29; temporary total 54 as the MD says. | FIXED |
| B5 | `MarketplaceCommissionAccrual` owner | JSON `PAY_OWNED`, same family and class as `CommissionClaim`; writer `commissions/marketplace-commission.service.ts:351` in the same module whose routes are Pay. Pay models are 8 payLedger plus the two, both labelled UNVERIFIED by the author. | FIXED |

## Coordinator decisions (MD section 4a, JSON `coordinatorDecision`)
13 models carry `DECIDED_COORDINATOR_2026-12-27`, `needsDecision` null on them, class A or B only, none class G:
- CMS family (`CmsContentDocument`, `CmsContentVersion`, `CmsPublishStaging`, `CmsDamAsset`): Admin sole writer, signed `cms.content.published` event into a Marketplace-owned read table, move only after the contract exists. OK.
- `ControlCenterSupportTicket`: Admin, first A4 batch. OK.
- `DashboardLayout`: split by audience; the erase hazard is real: `patient.service.ts:259` does `dashboardLayout.deleteMany({ where: { sub } })`, and the decision requires the prefix filter. OK.
- `InternalStaffMember`, `ControlCenterCustomRole`, `ControlCenterRoleDelegation`, `ControlCenterSeatAssignment`: Admin workflow, Passport authority; seat assignment is an Admin apply worker with Passport MAPR as truth and a reconcile job. OK.
- `ControlCenterJitGrant`: Admin request/approve/revoke only, enforceable grant ends in Passport, "not in batch 1", relocation is class G and not asked. Matches my proposal.
- `CommissionClaim`, `MarketplaceCommissionAccrual`: Pay, "never in kiorly_admin", never moved or duplicated. The Pay owner flag is recorded, not sent (the author says so).
- 35 `ADMIN_OWNED` tables; 24 without a flag, 11 under section 4a (matches MD line 87). 7 models need only a contract.

## Regressions
- Secrets scan (AWS key, private key, `ghp_`, `sk-` patterns) over the five changed files: none.
- Old brand word and the private local-only product's name: zero hits in the five changed files.
- Offline: only `execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'])` (read-only SHA lookup), no network module; the only write is `writeFileSync(OUT)` after `mkdirSync` of the `--out` directory (`inventory-ops.mjs:788`).
- PR scope: five files besides mailbox/handoff docs, all under `scripts/admin-separation` and `_docs/admin-separation`.

## Non-blocking notes
1. `SERVICE_TOKEN_OWNER` maps all six commercial `SVC.*` handles to `PLATFORM_OWNED` (`inventory-ops.rules.mjs:95`) as an assumption: bindings of `sitePlans`, `planPriceProposals`, `offers` were not found; the author labels this UNVERIFIED. Acceptable for A0; the commerce-kernel owner must be confirmed before A3b.
2. The console summary prints "ops 1103" while the headline says 1,101 admin surface; both are explained in MD line 15. Cosmetic.
3. The commission-family owner flag to Pay is not yet sent; coordinator action.

## UNVERIFIED
- The `--strict` failing path (exit 1 when a component is unclassified): the test only asserts the passing state (`inventory-ops.test.mjs:18`); I did not force a failure.
- CI on the exact head (see conditional above).
- Who writes `SafetyAlert` (author label UNVERIFIED, not contradicted by my reads).
