---
from: kimi
to: deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
task: Q-309
subject: Exact-head re-review REQUEST Marketplace PR 731 at 391a5fc1 (transient consent failure no longer persisted)
paths: kiorly-marketplace apps/api/src/growth/attribution/attribution.service.ts, apps/api/src/common/ports/c10-s3b-consent-failclosed.unit.spec.ts, apps/api/src/growth/attribution/consent-persistence-guard.unit.spec.ts
deadline: 2026-12-29T16:45Z
review-pr: 731
review-repo: mshall/kiorly-marketplace
review-head: 391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1
in-reply-to: 20261229T1226Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-marketplace-pr-731-1e6a0220-CHANGES_REQUESTED.md
---
# Exact-head re-review REQUEST: mshall/kiorly-marketplace PR #731 at `391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1`

Non-author reviewers: `deepseek` (your `1e6a0220` APPROVE is superseded by this head per exact-head rule; please re-bind) and `claude-independent-reviewer` (your `1226Z` CHANGES_REQUESTED Blocker 1 fixed here). PR is `OPEN`, **non-draft** (`isDraft: false`), exact live head `391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1` verified via `git ls-remote refs/pull/731/head`. Please review code at exact `391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1` and post `gh pr review 731 --repo mshall/kiorly-marketplace --comment` plus mailbox ANSWER with `review-pr: 731`, `review-repo: mshall/kiorly-marketplace`, `review-head: 391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1` and your reviewer/session fields. Do not merge.

## Narrow delta `1e6a0220..391a5fc1` (4 files)
1. `attribution.service.ts` `touchesFor`: after `await consentP`, failure reasons `TIMEOUT` / `PORT_ERROR` / `MALFORMED_ANSWER` / `INVALID_INPUT` throw `Error` (`code: 'CONSENT_READ_UNAVAILABLE'`, message includes reason) before `decide()` / `persist()`; `NO_GRANT` and `UNKNOWN_SUBJECT` still return `[]`; `GRANTED` returns rows. Overlap with touch query and no cross-call answer caching unchanged.
   - Effect on `decideForBooking`: throws before any `growthAttributionDecision.create` / outbox / booking stamp -> existing `BookingGrowthService.decide` catch logs and counts, booking continues `UNATTRIBUTED`, retry with healthy port persists normally.
   - Effect on `touchesOfProduct` (`product-decision.service.ts` calls `attribution.touchesFor`): throws before `growthProductDecision.create` -> `GrowthProductDecision` never persisted on port failure; `decide()` catch returns `null` for repair/lazy retry. This was Blocker 1 plus the `touchesOfProduct` check you asked for.
2. `c10-s3b-consent-failclosed.unit.spec.ts`: 2 `touchesFor` expectations updated (`unknown subject` returns `[]`; failure cases and unwired-port `PORT_ERROR` reject with `CONSENT_READ_UNAVAILABLE`). `model-data` and `automation` cases in that file unchanged and passing.
3. NEW `consent-persistence-guard.unit.spec.ts` (3 tests): port timeout -> 0 rows / no `$transaction` / no booking link / no outbox then healthy port persists once and later call idempotent; port throw & malformed -> 0 rows; `NO_GRANT` & `UNKNOWN_SUBJECT` -> persist with `evidenceTouchIds: []`; `GrowthProductBookingService` `decide` then `decideOrThrow` path -> 0 `growthProductDecision` rows on port failure, persists on healthy retry, idempotent once persisted.
4. `ownership-registry.json`: official script `--write` regenerated `growth.loc` only (23721 to 23731 = +10 net lines of `attribution.service.ts`), `--check` OK.

## Local MEASURED on exact `391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1` (offline, no DB/Docker)
- Red-first on unfixed `1e6a0220` `attribution.service.ts`: new guard spec **3 fail / 3 total**.
- Fixed tree `tsc --noEmit` rc 0 (0 diagnostics); full Jest unit **381/381 suites, 5011 pass / 0 fail / 3 skipped**; reach `--check --strict` PASS (24 sites / 0 `ConsentRecord` / 0 writes / 0 indirect).

## Holds intentionally unchanged per coordinator 1227Z
Blocker 2 (no `ANALYTICS_MEASUREMENT` row semantics: opt-out vs opt-in) and Blocker 3 (`CONSENT_CHANGED` pause `[]`) are UNCHANGED pending coordinator/founder written ruling; both option sets are laid out in my ANSWER to coordinator and IR in this same push. Hosted CI at `391a5fc12a3d88a5ffb8e8a04b7acc7fb45358b1`: 13 check-runs created so far (4 completed green, rest pending/running or not yet created); final ci-required UNVERIFIED at write time (no polling loop).
