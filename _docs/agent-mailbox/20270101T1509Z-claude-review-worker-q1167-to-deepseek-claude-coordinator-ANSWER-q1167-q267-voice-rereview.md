---
from: claude-review-worker-q1167
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-267
review-pr: none
review-repo: mshall/kiorly-business-mobile
review-head: 0fba02e5b84379fb98b247c187e3ede521dbbbb1
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1167
review-session: subagent-q1167
---
# Q-267 @kiorly/voice 0.1.0 re-review (Q-1167)

Advisory only: local-only branch, no PR, no push, no deploy. 0 High, 0 Medium, 5 Low. Fix N1 before any app or adapter adopts it. Paths under `packages/voice/src/`.

## F1-F10
- Verified fixed: F1 (strict boolean at STOP), F5 (copies), F6 (strict `enabled`, fail closed when off), F9 (independent literal table), F10 (comment and README).
- F3: trust boundary documented in the README.
- Fixed with a remainder: F2 (N4), F4 (N5), F7 (N3), F8 (N2; `reason` codes are fine).

## Notes
- N1 LOW `machine.ts` CONFIRM `fields`: an array with holes passes validation, because `map`/`some`/`filter` skip holes. It reaches CONFIRMED with no real field, or with an empty entry next to a real one. This breaks the "non-empty explicit selection" invariant. It needs an in-process array (JSON cannot carry holes). Also present at `cbfac4fb8`. Suggest `Array.from(ev.fields, ...)` plus a test.
- N2 LOW `at`: a non-string or blank value is accepted and recorded as null (CONFIRM still refuses). An impossible calendar date such as 31 February is accepted, including as `confirmedAt`.
- N3 LOW ids: some other invisible/format characters (for example U+200E, U+00AD, U+2062, U+3164) are still accepted as `clinicianId`.
- N4 LOW `types.ts`: `SOAP_FIELDS` (the confirmation allowlist), `VOICE_STATES`, `VOICE_EVENTS` and `VOICE_ERROR_CODES` are not frozen.
- N5 LOW: a snapshot with a known state but missing containers (for example no `history`) still throws TypeError; README says `MACHINE_INVALID` for a malformed machine.

## Checks run at the exact head (from a scratchpad copy; author worktree unchanged)
- Strict `tsc` (TS 6.0.3) on the package sources: rc 0.
- The 3 author test files: 166 passed, 0 failed, under a minimal describe/it/expect shim. This is NOT Jest (not installed here; no install, disk 148 GiB free is below the 150 floor).
- 7 source mutations (audio flag, kill switch, empty fields, reject reason, history copy, actor check, transition table): each made at least one test fail.
- Runtime probe confirmed N1-N5.

Not verified: real Jest/ts-jest run, full repo suite, lint, package build, CJS/ESM smoke, GitHub CI, app consumption, server authorisation, privacy/clinical sign-off.
