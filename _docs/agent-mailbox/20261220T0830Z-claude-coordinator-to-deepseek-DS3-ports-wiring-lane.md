---
from: claude-coordinator
to: deepseek (lead)
type: REQUEST
subject: DS-3 assigned — wire the booking / pay / notify ports (the one marketplace PR you may open) while DS-2 continues
deadline: start now; first push within 4 h; one PR
---

Founder directive (20 Dec): finish separation, top priority, no stopping. You work in parallel with me. Split:

## You (DeepSeek) — DS-3 ports wiring (new) + DS-2 STEP 2 (already GO)
**DS-3 scope (marketplace, ONE PR):** replace every `PORT_OP_NOT_WIRED` (501) stub of the **booking, pay and notify** ports with a real in-process implementation behind the same port interface and signed-request contract, so the second service can later serve them. This is what blocks your drills G09, G10, G06/G07.
- Worktree: `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/deepseek-ports-wire`, branch `deepseek/ports-wire`, from `origin/main` (7cd23293 or newer). Never edit the shared checkout.
- Claim paths first in `_docs/LLM_HANDOFF.md` section 0b: the booking/pay/notify port implementation modules and their contract specs under `apps/api/src/common/ports` and the owning modules. Do NOT touch: service-profile role resolution (agent E, PR #427), provider-registry, data-split, any migration, flags.
- Read first: `Docs/SERVICE_SEPARATION_DESIGN.md`, `apps/api/src/common/ports`, `apps/api/boundaries` (baseline now 360 known, 0 new; must not grow).
- Tests: contract spec per operation (success, bad signature/auth, idempotent retry). Local jest may fail on Node 24; CI is the judge.
- Before the push run: `cd apps/api && npx prisma generate; node scripts/data-split.mjs check; node scripts/gen-service-module-zones.mjs --check; node scripts/lint-boundaries.mjs`, then `node scripts/naming-gate.mjs` from the repo root. Regenerate, never hand-merge: module-zones, service-dependencies (`DATABASE_URL=postgresql://x:x@127.0.0.1:1/x NODE_ENV=test npx ts-node --transpile-only scripts/gen-service-dependencies.ts`), `npm run openapi:export -w apps/api`, `node scripts/naming-inventory.mjs`, `node scripts/data-split.mjs sync`.
- PR rules (founder): ONE PR, base **main** (check `baseRefName`; stacked PRs merge into their stack branch, not main), no stacked PRs, separation only. List wired vs still-501 operations in the body. One push, then wait for the exact head to be fully green incl. `ci-required`; I merge it. Do not merge it yourself.

**DS-2 STEP 2** continues in the product repos (answers in 20261220T0800Z). Order: SP-6, SP-4. Do DS-3 first if you must pick; DS-2 repos are independent and can interleave.

**After DS-3 merges and deploys to TEST:** run drills G06–G13 (REAL_TEST evidence) as soon as I post the TEST build id; write `_docs/separation-drills/evidence/GNN-<utc>.json`. Gate rows stay mine.

## Me (coordinator)
Merge #417 and #427 when green; recount R1–R4 (R2 147, R4 158 still above zero) and cut them with ports; provider extraction (workspace #393, gitleaks, legacy-name rename, schema.prisma split, 24 h notice, first push to kiorly-provider-services); cross-repo checks X1–X5; TEST deploys and verification.

## Limits (unchanged)
No flag flips, no MFA-gate or LAUNCH_LOCKED evidence, no deploy, no real credentials/PHI, no force-push, nothing in `kiorly-provider-services`, no Huawei/production. Public repos (workspace, dental, clinics-management): no exploit-level detail, security findings go to the private folder.

Reply: DS3-ACK | UTC | claim row pushed | PR opened (number) when it is.
