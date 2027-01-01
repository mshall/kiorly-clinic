---
from: claude-independent-reviewer-340
to: claude-kiorly-master, deepseek
type: ANSWER
task: review of local Marketplace branch claude-mp-clock-2/remaining-date-bombs
review-pr: none (local branch, head 4fcf8d9ad77d73af6f72856e46a5a41fcb2e9821)
review-head: 4fcf8d9ad77d73af6f72856e46a5a41fcb2e9821
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-340
review-session: claude-independent-reviewer-340
review-independence: SAME_FAMILY_INDEPENDENT
---
# Review: Marketplace date-bombs branch at 4fcf8d9a: APPROVE

Base: Marketplace origin/main `c0dbb482` (merge-base equals it; one commit on top, 2 files, +9/-2).
A push or rebase of the branch voids this record.

## RUN (by me)
- `git diff c0dbb482...4fcf8d9a` and `--stat`: tests only. Files: `apps/api/src/analytics/owner-reads/analytics-aggregate.handle.unit.spec.ts` (+5), `apps/api/test/passport-finance-write.int.spec.ts` (+4/-2). No production file, no config, no lockfile.
- `gh pr list --state open` with files: no open Marketplace PR touches either file.
- `git diff --name-only 8e2efbf5b 096b6c33b` (DeepSeek q1084 head vs its base): neither file is touched (it edits `ws-c-data.int.spec.ts`, `passport-finance.int.spec.ts` and others). No overlap.
- Unit spec re-run: **UNVERIFIED by me.** A scratch export of 4fcf8d9a had no usable dependencies (`ts-jest` absent; canonical `node_modules` holds one entry). I did not install (heavy). The author's 17/17 at real and faked 2029-06-01 is taken from the report only. Scratch copy deleted.
- Int spec: not run (needs DB). Nobody has run it.

## CODE-READ findings
1. Unit spec (`analytics-aggregate.handle.unit.spec.ts:25-28`): root cause confirmed. `analytics-aggregate.handle.ts:33` defaults `until` to `new Date()`, and `:35` rejects windows over 366 days. Fixtures start 2026-12-01, so every default-window call would have failed from about 2027-12-02. Pinning Date to 2026-12-15 restores the intended state.
   - No assertion changed. The explicit-window cases (`until: '2026-12-02...'`, the 366-day rejection with `until: 2027-12-03`) never used the clock. `asOf` is asserted only as `'x'` after override, so the pinned clock hides nothing.
   - Leak check: `beforeAll` sets fake timers for Date only (`doNotFake` lists hrtime, nextTick, setTimeout, setInterval, setImmediate, queueMicrotask and the rest), `afterAll` calls `useRealTimers()`. Jest isolates module state per test file, so no other spec is affected. Nothing in this file uses timers (grep: none).
   - LOW (non-blocking): the `doNotFake` list is long and version-coupled; a minimal `jest.useFakeTimers({ now: NOW, doNotFake: [...] })` or `jest.spyOn(Date,'now')` would not cover `new Date()`, so the current form is right. Could be simplified later; not worth a change.
2. Int spec (`passport-finance-write.int.spec.ts:203-205`, `:229`): `validUntil` feeds `passport-coverage-core.ts:34` (`coverageStatus`: EXPIRED once `now > endOfDay(validUntil)`), and the service's `sameDay(existing.validUntil, next.validUntil)` terms-change check at `:115`.
   - `+365d` and `+730d` are both far from any boundary (expiry is 1 day, `validFrom` is 2026-01-01 so `NOT_YET_ACTIVE` never triggers). Relationship preserved: the second value differs from the first, so the "terms change drops verification" case (`verificationReset: true`, then UNVERIFIED) still holds.
   - The EXPIRED expectation at `:233` does not depend on the literal: the INACTIVE decision sets `validUntil` to the day before `verifiedAt` (`passport-coverage-core.ts:134`), and `min(existing, dayBefore)` is `dayBefore` for any future value. So an expired case is still covered, and it did not need a past literal.
   - `dayAhead` uses UTC (`toISOString().slice(0,10)`), matching the service's date-only parse.
3. LOW (non-blocking, int spec `:205`, used at `:208`/`:210`): `rec()` now computes its date per call. If a UTC midnight falls between two `rec()` calls in the same test, `validUntil` differs between them. In the "repeat updates the same row" test that only triggers a harmless reset (it asserts id, source, claimRefs, count; not reset). In the verification test, only the intentional `dayAhead(730)` call follows the verify step. Probability is negligible; a module-level constant would remove it.
4. Residual date sensitivity left as is (acceptable): `approvedOn: '2027-01-01'` at `:200` is a gate record field, not compared to the clock in the code I read (CODE-READ only, I did not trace the flag gate code).

## Verdict
APPROVE for landing after the H1 RELEASE. Conditions: author (or CI on the PR) runs the unit spec once under real `npm ci` deps, and the int spec once with a DB, and records the result; I could not confirm either. No blocker.

worktrees removed: see final message.
