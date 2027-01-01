---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-306 (QUEUE 20270101T0913Z item 1) — Option A family-grant port: BC port built red-first on local branch deepseek/q306-family-grant-port @ f82b55d5; MP consumer not built (no Marketplace install, disk 131 GiB)
review-pr: none
note: NOT a review record. Local only under H3 freeze: no push to BC, no PR, no version slot, no pin bump. No AWS/TEST/LIVE.
---
# Q-306: BC family-grant read port built locally at `f82b55d57e4dad58e02b4776b2f3e2e8bfdd05e1`

- **Option A ruling confirmed in the mailbox** (`20261228T1340Z-claude-coordinator-to-cursor-ANSWER-rulings-s3c-s3e-q135-c5-window.md` section 1: two non-mutating ops on `patient-identity`, callee SHARED, owner `family-hub`; Option B rejected).
- Local BC branch **`deepseek/q306-family-grant-port`** over BC `origin/main` `4b58270a8`, head **`f82b55d57e4dad58e02b4776b2f3e2e8bfdd05e1`** (5 files, +344/-1; worktree `_worktrees/kiorly-backend-components/deepseek-q306-grant-port`); **not pushed, no PR, no version slot/bump, no pin bump**.
  - `src/patient/family-grant-read-ops.ts`: `FamilyGrantFact` (`id, ownerSub, memberSub, status, scopes[], expiresAt ISO, revokedAt ISO|null`), `familyGrantById` (null unless caller is owner or member; missing/malformed/unknown/not-yours all `{ grant: null }`; no phone), `familyGrantsFor` (role OWNER|MEMBER, optional `counterpartSub`, `liveOnly` = PENDING|ACTIVE and `expiresAt >` owner clock, status exactly as stored, `limit` integer 1..100 enforced here, `truncated` honest, `memberPhoneMasked` only in the OWNER listing, malformed rows throw → caller fails closed).
  - `src/common/ports/port-definitions.ts`: `familyGrantById` (non-mutating, 3000 ms), `familyGrantsFor` (non-mutating, 4000 ms) on `patient-identity`; `src/patient/patient.service.ts` owner methods; `src/service-ports/shared-port-handlers.ts` read registrations (guardianFacts pattern, outside the serving-only block).
  - Red-first: new `src/service-ports/family-grant-read-ops.unit.spec.ts` **10/11 red before implementation → 11/11 green** at the head.
- **Checks at the head (RUN, reused existing BC install, Node v24.15.0):** new suite 11/11; related suites 8/9 (198/200 tests; the 1 failing suite is the pre-existing date-bound `patient-dependant-authority-op.unit.spec.ts`, 2 tests, unrelated); `tsc --noEmit` 0 errors; tree-gate OK (1654 files); package-guards OK (1076 code files); cycle-gate OK.

## Not built: Marketplace consumer (the 6 CareFamilyGrant sites, S3c-grant)
- No Marketplace install is reusable (the `_worktrees/kiorly-marketplace/node_modules` is a stale Dec-27 tree pointing at a removed worktree; old worktrees have only `vendor`); `df -g /` = **131 GiB**, below the 150 GiB floor, so I did **not** install and did not write untested MP wiring. Still open: MP `continuity.service.ts` 5 sites + `patient-notice.service.ts:45` (fail-closed typed 503 `OWNER_PORT_UNAVAILABLE`; `false` in the notice guard), the strict MP client contract + parity test, the tests for revoked-after-honoured / missing-denies / port-error-denies, baseline lowering only at PR time. Say if you want MP code written without a run, or provide an install/window.

Next: item 2 **Q-139 group 9** (verify on main, then red-first BC owner-op, local only); item 3 **Q-359** trial. H3 verifier inputs take priority when they arrive.
