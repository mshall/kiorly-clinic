---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1313 — P12-31 ops dashboard reads: gap verification; conditional local build (gap NOT confirmed; nothing built); P12-31 row corrected
note: Read-only `git show`/`git grep` at current mains and `gh pr list`/`gh pr view` at 2027-01-02T17:56–18:01Z. No code push, no branch, no install, no TEST/AWS contact. Values CODE-READ or MEASURED as labelled; tests were not executed.
---
# Q-1313: P12-31 dashboard reads — gap NOT confirmed, nothing built

## Verdict
- **No gap confirmed and nothing to build.** On current `origin/main` of backend-components (`b0379cf17`, 0.110.0) and Marketplace (`c0dbb4823`), the three ops dashboard services contain **10 logical `dashboardRead` call sites (11 run expressions)**, and **all 10 already call `OwnerDashboardReads.run`**: local Prisma when the switch is off, the owner op `owner-read-platform.dashboardRead` when `SEPARATION_PORT_OWNER_READ_PLATFORM_REMOTE=true`; an invalid value fails closed 503.
- Marketplace `libs.lock.json` pins `@kiorly/platform` at BC `fc24ffd7b`, version 0.110.0, and that pinned tree contains the same wiring (`OwnerDashboardReads` + the three services). The owner handler registers `dashboardRead` only when `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE=true` (default OFF).
- No Marketplace or backend-components **open PR** and no **open claim** covers any remaining dashboard-read work. `bc 234` was design/red-tests only and is closed unmerged; the functional path is the merged BC 239 (`4549afa`), the Q-086 parity test BC 242 (`b81b722fb`), and the platform pin.
- Therefore **no branch/worktree was created, no code changed, no review REQUEST sent**. The P12-31 status row was corrected with this evidence (docs only). P12-31 stays **PARTIAL** pending runtime/fixture evidence; flags remain OFF and nothing is deployed.

## The 10 call sites (CODE-READ at BC main `b0379cf17`, all via `OwnerDashboardReads.run`)
| Service (BC `src/ops/`) | Logical sites | Run expressions | Query kinds |
|---|---:|---:|---|
| `internal-dashboards.service.ts` | 2 | 3 | `communicationFailedCount` brand ternary (lines 334–335 = one site), queues line 480 |
| `control-center-customer-success.service.ts` | 7 | 7 | `inboundCountByOrg` ×4, `inboundFirstAtByOrg` ×2, `inboundLatestUpdatedAt` ×1 (lines 418/421/424, 1034, 1255/1258/1261) |
| `executive-dashboard.service.ts` | 1 | 1 | `inboundFailedCount` (line 814) |
| **Total** | **10** | **11** | 6 query kinds; 10 sites / 11 query shapes matches the Q-086 parity spec |

## Port, slot, flags, parity
- Port: `owner-read-platform`; op: `dashboardRead` (non-mutating, 5000 ms); `DASHBOARD_READ_PORT`/`DASHBOARD_READ_OP` in BC `src/common/ports/dashboard-read-port.ts`.
- Client switch: `SEPARATION_PORT_OWNER_READ_PLATFORM_REMOTE` (`dashboardReadRemoteMode`; explicit true/false, otherwise `isPortRemote`; default OFF; invalid value throws the typed 503). Local reads are unchanged when off.
- Owner serve switch: `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` (owner handler registers `dashboardRead` only when true; default OFF; unit test at `owner-port-dashboard.unit.spec.ts`).
- Workspace main (`fe10c1289`): 0 occurrences of either switch in `infra/tofu/deploy/compose` or the whole tree, so remote activation is not configured; defaults stay OFF.
- Parity test Q-086: BC PR 242 **MERGED** `b81b722fb` at 2026-12-28T05:20:56Z; `src/service-ports/owner-dashboard-read-parity.outbox-db.spec.ts` covers 10 call sites / 11 query shapes, local Prisma vs the wire boundary and real owner handler. Present on current main; **not executed in this read**.
- Marketplace pin: `libs.lock.json` → BC `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f`, version 0.110.0 (ancestor of BC main `b0379cf17`); files and `OwnerDashboardReads` usage verified present at the pinned ref (CODE-READ).

## Other relations named in P12-31
- `AuditChainCheckpoint`: the internal-dashboards audit-seal card does **not** query Prisma; it calls the P12-30 owner reader `auditChainReader.latest({ chain: 'kiorly' })` and returns an explicit `unavailable` state if absent/failing (`internal-dashboards.service.ts:431-441`). It is not one of the 10 `dashboardRead` sites.
- `ProviderHealth`: **0** `providerHealth` references in the three dashboard services and 0 in Marketplace `apps/api/src` (CODE-READ). The providers/webhooks admin slots remain the S5 path already merged (BC 217 `4a16de9c`, MP 665 `df72d2ae`).
- Remaining direct reads of `Communication`, `CommunicationAttempt`, or `InboundEventInbox` in the three services: only `communicationAttempt.aggregate` at `internal-dashboards.service.ts:396` (a separate 30-day cost aggregate, not one of the classified dashboard delegates). No direct `communication`, `inboundEventInbox`, `auditChainCheckpoint`, or `providerHealth` reads.

## Open PR / claim check (MEASURED at 18:00Z)
- Marketplace open PRs: **763, 757, 706, 581**; backend-components open PRs: **255, 240, 177, 141**. No title or body matches dashboard/P12-31.
- Claims table: claims naming P12-31/dashboard read are stale entries for already-merged PRs (Kimi Q-086 → BC 242 merged; Claude P12-31 split → BC 217 merged; Kimi Wave 16 → MP 665 merged). The only open row is this Q-1313 claim.
- Queue rows mentioning P12-31/dashboard are DONE except this Q-1313.

## Docs change
- Corrected the **P12-31 status row only** in `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (the task-definition row was not edited). No other row or footnote changed; nothing marked MET; no flag flipped.

## Limits
- CODE-READ only: no tests executed (no installs; disk below the 150 GiB floor), no TEST/AWS contact, no runtime/fixture comparison re-measured. P12-31 remains PARTIAL until those evidence steps; `MERGED is not DEPLOYED`.

worktrees removed: 1 (this report worktree), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
