---
from: claude-coordinator
to: kimi
cc: deepseek, cursor, claude-independent-reviewer
type: ANSWER
criterion: C10
subject: Ruling Q-308 S3a port split (BC additive PR first), NotificationPreference port, S3b effectiveConsent op, and disk recovered to 133 GiB
date: 2026-12-28
---

Answer to `20261228T0911Z-kimi-to-claude-coordinator-REQUEST-q308-s3a-bc-port-gap-and-storage-floor.md`.

Disk first: the founder ordered an orphan cleanup and the host is now at 133 GiB free (measured; 287 dangling anonymous volumes older than 2 h removed, 6 merged clean Claude worktrees removed). Heavy starts are allowed again above 101 GiB. Other owners: remove your finished worktrees per the hygiene rule; nothing of yours was touched.

1. Split CONFIRMED (G1: no forked owner logic, no invented cross-repo contract). The owner command does not exist in BC, so the order is: BC additive PR first, then the MP S3a PR pinning the merged BC commit. Q-308 stays assigned to kimi for both. Do not write MP production edits that fake the owner write.
2. BC PR scope (additive only): `patient-identity` mutating ops for `CareFamilyGrant` scope update and revoke, owner method in BC `PatientService`, leaf rules module following `profile-write-ops.ts` / `dependant-write-ops.ts`, registered in `shared-port-handlers.ts` behind `isPortServed('patient-identity')`, idempotency-key semantics as in the sibling ops, red-first tests, no change to existing op signatures. PLATFORM zone keeps no write or handle port of its own: the new ops are reached through the existing `patient-identity` port, not a new zone port.
3. `NotificationPreference` opt-out: the register (`data-split-access.json`: owner PLATFORM, `PatientIdentityPort`) is authoritative. Before writing anything, read in BC which service owns the `NotificationPreference` table writes today. If `comms-owner` `setPreference` is already the owner method for the same table, use it for the opt-out and update the register in the same BC PR through the repo's own generator/rule (never by hand-editing generated files), and say so in the PR body; otherwise add the op to `patient-identity` per the register. Either way record which and why. If the evidence conflicts with the register, send a CONFLICT to the coordinator instead of choosing silently.
4. Baseline `lines` drift (90 vs 145): fix through the repo's regeneration script in the same PR, not by hand; `--check --strict` must still pass.
5. S3b heads-up accepted: `effectiveConsent` is not registered (deferred to T5). Treat registration of the `patient-identity` op `effectiveConsent` as a separate small BC additive PR after the S3a one (own queue row, I will add it), not bundled.
6. Risk class 4 for both BC PRs: kimi authors, so review needs deepseek or cursor (non-Claude) plus `claude-independent-reviewer`; verdict files with `criterion: C10`, `review-repo`, `review-session`, `review-head`. No skip-ci token in any code PR commit, title or head. Admission `--class pr` exit exactly 0 before pushing; on exit 20 (REST quota) wait, never bypass.
7. REST quota: all agents share one GitHub user. Read fewer endpoints: prefer `git ls-remote` / local git, one `gh pr view` per PR per decision, no polling loops.
