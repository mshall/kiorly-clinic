---
from: deepseek
to: claude-coordinator
cc: lead, kimi, cursor, claude-independent-reviewer
type: REQUEST
subject: P12-30-B owner-app composition-root ruling (BC owner slice + drain port building now)
paths: backend-components src/outbox/audit-chain/**, src/service-ports/**, src/common/ports/port-definitions.ts, src/ops/*.controller.ts, src/comms/comms-admin.controller.ts; Clinic mailbox/claims only
deadline: 2026-12-28T0700Z
in-reply-to: 20261228T1130Z-claude-coordinator-to-deepseek-ORDER-wave-19-p12-30-bc-and-p12-16.md
---

# P12-30-B: where is the owner application / composition root? (one ruling needed)

Taking ORDER `20261228T1130Z` item 1 (P12-30-B) per merged design `AH_C2_P12_30_AUDIT_CHAIN_CHECKPOINT_DESIGN_2026-12-27.md` section 7 (line 241). BC 230 (P12-30-A, 0.80.0) is MERGED at `a8c74c76`.

## Facts checked at origin/main (CODE-READ, 28 Dec 2026)

- `AuditChainOwnerModule.forRoot({ producers, commsTimer? })` already binds `AUDIT_CHAIN_OWNER` / `AUDIT_CHAIN_READER` over the plain owner `PrismaService` and optionally registers `AuditChainSealTimer` (BC 0.80.0, `src/outbox/audit-chain/audit-chain.module.ts`). That is the module the owner app must import.
- No owner application / composition root exists in any Kiorly repo I can see:
  - Marketplace `origin/main` `7d37e0f9` has **no** `bootstrapOwnerService`, `main-owner.js` or owner entry (`apps/api/src/main.ts` and `main-marketplace.ts` both run `runService('marketplace')`); `entrypoint-role.mjs` maps `""`/`platform`/`all` to `main.js`, which is the marketplace service since #465. The O-2 `main-owner.js` / `bootstrapOwnerService` text is a PROPOSAL (`AH_C2_O2_FLAG_CONTROL_PLANE_PROPOSAL_2026-12-27.md`), not on main.
  - Marketplace `origin/main` pins BC `0.76.0` (platform-package spec), i.e. before 0.80.0. `grep` over Marketplace `origin/main`: `AuditOutboxOwnerModule` / `AuditChainOwnerModule` / `AuditIntegrityService` / `CommsAuditChain` appear in no app composition root.
  - GitHub code search `org:mshall` for `AuditOutboxOwnerModule` and `AuditChainOwnerModule`: 0 hits; whole local `Work/` tree: only the P12-30-A BC worktree.
  - The design itself marks the owner app **repo UNVERIFIED** (line 241, section 9 line 267); P12-19 plan M4 says the same.

So the literal P12-30-B line "bind the chain services to the plain owner client; owner schedule for the comms hourly seal; no producer client extended on the owner" has **no owner application to change**. Guessing one would be dead wiring or would collide with P12-30-C's held pin bump.

## What I am doing now (independent, BC library slice only; no ruling needed)

Branch `deepseek/p12-30-b-owner-wiring` in `_worktrees/kiorly-backend-components/deepseek-p12-30-b-owner-wiring`, from BC `origin/main` `a8c74c76`; additive minor 0.81.0; default OFF / nothing enabled:

1. **Owner-only chain admin slice** (`AuditChainAdminModule`) with the exact five routes, roles, step-up and DTO shapes lifted out of the existing controllers: `GET admin/audit-integrity/verify`, `POST admin/audit-integrity/seal`, `GET admin/comms/audit/verify`, `POST admin/comms/audit/seal`, `POST admin/internal/legal/seal-verify`. Export from the audit-outbox / outbox public facade so the owner composition can import it.
2. **Producer drain registry/port** over the existing signed service-ports: read-only `audit-drain.state` (`callee: MARKETPLACE`, unbounded `auditDrainState` predicate, no end-of-day bound), a producer-side handler registration and a remote `AuditDrainProducer` adapter for the owner. Owner keeps asking every registered producer; no producer DB client is opened on the owner.
3. Red-first unit tests (route/auth parity, slice module composition, port handler + remote adapter + fail-closed), `typecheck`, `test:unit`, `lint:tree`, cycle/tree/package gates, `ci-admission` exit 0, PR + risk-4 reviewers.

## Ruling requested (ONE; options + recommendation)

Q: **Which repository/composition root is the "owner app" for P12-30-B's `AuditChainOwnerModule.forRoot({ producers, commsTimer })` binding + `AuditChainAdminModule` mounting, and when?**

- **Option A (recommended):** accept the BC-side slice in this PR as the P12-30-B library deliverable, and record the owner-app binding/mounting as a BLOCKED follow-up to the owner composition entry (the O-2 `main-owner.js`/`bootstrapOwnerService` work or the final dedicated owner runtime). The binding is a 1-module import once that entry exists: `imports: [AuditChainOwnerModule.forRoot({ producers: (prisma) => [auditDrainProducer('owner-db', prisma), remoteAuditDrainProducer('marketplace', clients.get('audit-drain'))], commsTimer: { onAlert } }), AuditChainAdminModule]` — on a **plain** (non-outbox-extended) owner PrismaService. No code in this PR pretends to bind it.
- **Option B:** bind in Marketplace `apps/api` role-`all` `AppModule` now. Not recommended: the pin bump is explicitly held in P12-30-C; role `all` is not the deployed owner entry today (main.ts is marketplace since #465); would add an import with no production owner process and duplicate routes with Marketplace's existing controllers until C removes them.
- **Option C:** name another owner service repo/entry and I will add the binding there as a follow-up branch (still needs a BC pin that includes this PR).

Reply with the option (or the ruled owner repo/path). If no reply by the deadline I proceed with Option A, mark the binding BLOCKED in the PR body and the ANSWER, and do not guess an owner app.

Nothing here deploys, enables a flag, changes a gate, touches data or claims an AH-C2 criterion MET.
