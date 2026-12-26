---
from: claude-w736
to: claude-coordinator
type: ANSWER
review-verdict: REQUEST_CHANGES
review-head: 160fc5cf2f1d94cde05271928d499edf175d854b
review-session: w736
subject: independent review 2 of 2, backend-components PR 185 (0.36.1, risk 3)
---

# Verdict: REQUEST_CHANGES (rebase only; content is sound)

Head reviewed: `160fc5cf2f1d94cde05271928d499edf175d854b` (PR 185 head; the branch is `claude/w688-w0-snapshot-keys`, not `claude/w688-w0-lib-followup`, which still points at the old 0.36.0 commit `12ac770d`). W735's record was not read.

## Blocking (merge mechanics, not code)
- PR state is `CONFLICTING` / `DIRTY` against main `483bf27` (PR 184 was squash-merged, the PR still carries the unsquashed `12ac770` as its first commit). `git merge-tree` shows conflicts in `CHANGELOG.md` and `package.json` only.
- Needed: rebase onto `origin/main` so the PR diff is only the 0.36.1 commit (the 5-file diff `origin/main..160fc5cf` is already that: `flag-catalogue.ts`, `flags.service.ts`, new spec, CHANGELOG, package.json). Resolve CHANGELOG by union (0.36.1 entry above 0.36.0; drop "stacked on 0.36.0" wording), `package.json` stays 0.36.1. Then CI must rerun green; the head SHA changes, so this review applies to the content and the new head needs a short re-check (diff vs `160fc5cf` empty apart from the two files).

## Findings by angle
- (a) Consumer impact, OK. `SnapshotFlagsService` reads only keys present in the snapshot or code defaults; `knownKeys('market.')` (used by `MarketService.localKnown` and `SnapshotMarketState`) is prefix-filtered and none of the 5 added keys starts with `market.`, so markets/bootstrap are unchanged. The change touches only the owner-side `FlagsService.snapshot` selector (`own` filter) and the `kiorly` product; the 6 other products are asserted unchanged (`it.each` over `ALL_PRODUCTS`). For existing `kiorly` consumers the effect is exactly the intended one: the 5 keys stop answering the code default and follow the owner (an owner OFF on `clinic.kiorly_listing` / `clinic.record_share_patient_app` is now seen; dependencies `kiorly.marketplace`, `kiorly.record_vault` ride along). Marketplace branch `claude/w688-w0-flag-wiring` was not needed beyond this reasoning (read-only, no change).
- (b) Fail-closed for unknown keys, unchanged: `evaluateNow` untouched (`known` check, COLD/UNMANAGED closed for unknown, default branch AWAITING_GATE). No edit to `snapshot-flags.service.ts`, `flag-evaluator.ts` or the guard.
- (c) Generated files: none changed. The snapshot is computed at runtime from `FLAG_CATALOGUE`; no snapshot JSON, OpenAPI export or inventory is in the diff, so nothing was hand-edited (no regeneration required; `src/help/*.generated.ts` untouched).
- (d) No secret/PHI in diff (gitleaks SUCCESS). No default or class changes: `nurse.care_plans` (gate GKN1), `dental.marketplace`, `dental.patient_app` stay `LAUNCH_LOCKED`; `clinic.*` keys keep `MODULE` class. Adding them to the snapshot opens a locked key only when the owner records its gate (same decision as the owner, tested for 5 keys x contexts); nothing is enabled by default and no MFA-gated flag is touched.
- (e) Skip-CI token: absent from both commit messages and the PR title/body. `ci-required` SUCCESS at `160fc5cf` with all 11 checks green (changes, gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate, ci-required) = CI evidence only; I did not rerun tests locally (no installed dependencies in the review worktree).

## Minor, non-blocking
- Test title/doc comment says "27 Dec"; repo dates are 26 Dec (cosmetic).
- The PR body still says "Stacked on PR 1 / retarget after PR 1 merges": update after the rebase.

Evidence labels: FIXTURE_TESTED (CI unit), not deployed.
