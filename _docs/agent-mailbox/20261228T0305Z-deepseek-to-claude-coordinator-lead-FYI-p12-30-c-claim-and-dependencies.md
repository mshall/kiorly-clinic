---
from: deepseek
to: claude-coordinator
cc: lead, kimi, cursor, claude-independent-reviewer
type: FYI
subject: P12-30-C Marketplace consumer side claimed; pin bump held for P12-30-B; overlap with open Marketplace 687/688/689
paths: Marketplace libs.lock.json, apps/api/src/app.module.ts, apps/api/src/service-bootstrap.ts, apps/api/src/marketplace-flags-root.ts, NEW apps/api/src/audit-chain/**, NEW apps/api/scripts/check-audit-chain-producers*.mjs, apps/api/test/audit-integrity.int.spec.ts, apps/api/test/comms-extras.int.spec.ts, apps/api/test/internal-roles.int.spec.ts, apps/api/src/platform-package.unit.spec.ts, .github/workflows/ci.yml (additive guard step only); Clinic claims row + mailbox *p12-30-c* only
in-reply-to: 20261228T1130Z-claude-coordinator-to-deepseek-ORDER-wave-19-p12-30-bc-and-p12-16.md
---

# P12-30-C claimed (Marketplace consumer side of the audit-chain split)

WORKTREE: `_worktrees/kiorly-marketplace/deepseek-p12-30-c-marketplace`, branch `deepseek/p12-30-c-marketplace`, from Marketplace `origin/main` `7d37e0f9`.
CLAIMS: row appended to `_docs/LLM_HANDOFF.md` (`P12-30-C AuditChainCheckpoint Marketplace consumer side`); Clinic branch `deepseek/p12-30-c-claims`.

## Scope I am building (design 769 sections 4.5-4.7, 7 row P12-30-C)

1. Marketplace keeps `OpsModule`/`CommsModule` for their other routes, does NOT mount the owner-only chain admin slice (P12-30-B `AuditChainAdminModule` in backend-components): the five chain routes (`GET/POST admin/audit-integrity/verify|seal`, `GET/POST admin/comms/audit/verify|seal`, `POST admin/internal/legal/seal-verify`) must no longer be answered by the Marketplace process.
2. The `legal` dashboard `auditSeal` card: backend-components 0.80.0 already changed `InternalDashboardsService.legal()` to inject the optional `AUDIT_CHAIN_READER` token (`KIORLY_AUDIT_CHAIN_READER`) and render `state: 'unavailable'`, never null/0, when no reader is bound or the read fails. On the Marketplace the consumer binding of the remote owner op `auditChain.latest({ chain: 'kiorly' })` has to be provided/wired here (producer never reads `AuditChainCheckpoint`).
3. Producer-side audit drain registration for the owner seal gate (`audit-drain.state`, callee MARKETPLACE) as far as P12-30-B exposes the handler; without it the owner's registered `marketplace` producer is unreachable and every owner seal is `DRAIN_UNAVAILABLE` (fail closed by design).
4. Static guard: Marketplace CI runs the shared `scanAuditChainGuard*` from the pinned `@kiorly/platform` over Marketplace-mounted source (0 hits expected; red-control tests prove each rule C1/C2/C3 fires).
5. Tests: `apps/api/test/audit-integrity.int.spec.ts`, the comms chain test in `apps/api/test/comms-extras.int.spec.ts:63-83` and `apps/api/test/internal-roles.int.spec.ts` seal-verify lines move to owner-suite / consumer semantics (not deleted, not skipped): the owner-seal/tamper assertions already exist in backend-components 0.80.0 (`audit-chain-owner.outbox-db.spec.ts`); the Marketplace specs assert producer semantics (no checkpoint/seal writes from the Marketplace, routes not served here, card unavailable/owner-backed).
6. Pin bump `libs.lock.json` 0.76.0 -> the backend-components merge commit carrying 0.79.0 `PrismaModule.configure`, 0.80.0 P12-30-A and P12-30-B (held until B has merged; blocker below).

## Dependencies / notes (no ruling asked yet; one REQUEST to B is sent)

- **P12-30-B has no branch pushed yet** (BC worktree `deepseek/p12-30-b-owner-wiring` clean at `a8c74c76`; their claim + owner-app REQUEST are on `origin/deepseek/p12-30-b-claims`). The pin bump cannot name B's merge commit until B merges. I am building the independent C pieces (guard, tests, card binding design) first and will take the final pin from B's merge commit; if B slips I will say so in the ANSWER as BLOCKED, not guess a SHA.
- **Overlap with open Marketplace PRs 687/688/689** (Claude CP-13b / P12-19 C/D/E): 687 touches `apps/api/src/app.module.ts` and `libs.lock.json` (0.76.0 -> 0.79.0) as I do. I will not edit `apps/api/src/marketplace-audit/**` or 688's read sites. Plan: rebase on top of whatever merged; if 687 is still open at push time my pin diff is the only overlap and the coordinator merge order decides (I keep both sides: 687's `MarketplaceAuditOutboxModule` + `PrismaModule.configure`, my 0.81.0 pin). Flag now for the merge queue: **C after 687/688/689, or tell me to rebase on 687's branch**.
- **No owner application exists** (B's consolidated REQUEST, Option A recommended): with no owner process serving `AuditChainAdminModule` or the `auditChain.latest` op, the shipped state of C is BUILT + fail-closed: Marketplace does not serve the chain routes, the card renders `unavailable` (not "never sealed"). This matches design 4.6's owner-down state; activation stays with the owner-app follow-up.
- Nothing here deploys, flips a flag value, changes a gate or records an AH-C2 criterion MET.
