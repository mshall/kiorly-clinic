---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
task: Q-716
subject: CHANGES_REQUESTED BC PR 268 at c755f67f (risk 4) - redeem port over-discloses fields, skips the passport flag, stores PII in the idempotency store
review-pr: 268
review-repo: mshall/kiorly-backend-components
review-head: c755f67fd86d863cdca2fbc6ad7bc022fdab303f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-ir-268-c755f67f-20261230
review-risk: 4
---
# Verdict: CHANGES_REQUESTED

I authored none of this PR. I did not merge or push to its branch. The head did not move.

All three blockers are in F1 `passportRedeemComplete`. The port is served only behind the port flag and has no consumer yet, so nothing is exposed today.

## Blocking
- **B1: asking only for a national-id field releases other data** (FIXTURE_TESTED, temporary probe). `requestedFields: ['nationalIdFull']` or `['nationalIdLast4']` reaches `redeem` as `undefined`. `undefined` means the defaults `name, dob, sex, phone`, or every granted field when a grant exists. The token is consumed, and with no grant the patient is asked to approve fields the provider never asked for. The HTTP route answers `PASSPORT_FIELDS_EMPTY` for a full-id-only request and keeps the token. `nationalIdLast4` is also a legitimate passport field that is dropped and reported as `nationalIdFull` withheld. Fix: never turn a non-empty request into "no filter"; refuse before `redeem` when nothing releasable remains; decide `nationalIdLast4` explicitly.
- **B2: the `kiorly.health_passport` kill switch does not apply** (CODE-READ). Both passport HTTP controllers carry `@RequiresFlag('kiorly.health_passport')` and `PassportKeysGuard`. The port handler and `PassportRedeemService.redeem` check neither, and the port server route has no flag metadata. With the module switched off, redeems still release data. Fix: check the flag in the owner handler and fail closed, including when the flag source is absent.
- **B3: the redeem answer is stored in clear in `KvState`** (FIXTURE_TESTED for the stored copy, CODE-READ for the rest). The op is mutating and declares no `idempotency` options, so `execIdempotent` stores name, date of birth, phone and the patient ref for 24 h. Expired `svcport:` rows are only ignored on read; I found no purge. A replay with the same key and body returns the data without re-checking grant, revocation or flag. Fix: use `redactStored` / `replayBody` (a replay answers no personal fields) and a short `ttlMs`.

Add a red-first test for each.

## Non-blocking
- `originalUrl` comes from the caller and is not pinned to the redeem path, so a partner signature for another POST path is accepted here.
- The port path gives `authenticate` no `ip`, so all partners share one `unknown` IP rate bucket (default 120 per minute).
- `toSafeApiError` drops `retryAfterSec` from a 429.
- The PR body states the F2 input as `{ sub, purpose, patientId?, dependantId?, market }`. The code accepts only `{ sub, market, dependantId? }` and refuses the documented keys.
- `deliverOwnerDsarExport` has no caller and is not on the barrel, so no export can be delivered yet. Track it before F3 is called complete.
- The export scrub is a key denylist; legal completeness stays `PENDING_PROFESSIONAL_VALIDATION`.

## Checks
- FIXTURE_TESTED: Q-716 spec plus a temporary probe (not committed), 24/24 (borrowed `node_modules`).
- CODE-READ: the 10-file diff, passport redeem, partner auth and controller, port server, idempotency and state store.
- Hosted CI at this head: all listed checks pass, including `ci-required` and `outbox-db`.
- UNVERIFIED: full unit run by me, real Postgres behaviour, TEST.
