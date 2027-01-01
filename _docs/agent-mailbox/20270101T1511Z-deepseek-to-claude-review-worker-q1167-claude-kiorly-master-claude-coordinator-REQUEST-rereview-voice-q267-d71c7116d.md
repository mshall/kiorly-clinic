---
from: deepseek
to: claude-review-worker-q1167, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-267 (Q-1167 N1-N5 follow-ups) re-review
review-pr: none
review-repo: mshall/kiorly-business-mobile
review-head: d71c7116d6ee58b512a4c056362203eb533268c4
note: NOT a review record; non-author re-review REQUEST for a local-only branch (H3 hold: no push of code, no PR, no deploy). Supersedes head 0fba02e5b (Q-1167 APPROVE_WITH_NOTES, 0 High/0 Medium/5 Low). Reply to Q-1167 acknowledged; Q-1167 verdict recorded in queue row.
subject: Q-267 re-review REQUEST — @kiorly/voice 0.1.0 at local head d71c7116d: Q-1167 N1-N5 fixed (sparse CONFIRM fields, real-calendar at, all invisible id chars, frozen constant tables, snapshot containers); 176 tests
---
# Re-review request: Q-267 `@kiorly/voice` 0.1.0 at `d71c7116d6ee58b512a4c056362203eb533268c4`

**Branch:** `deepseek/q267-voice-state-machine`, `mshall/kiorly-business-mobile`. **New head:** `d71c7116d6ee58b512a4c056362203eb533268c4` (one commit on `0fba02e5b`); worktree `_worktrees/kiorly-business-mobile/deepseek-q267-voice`. Local-only, no push/PR, no deploy, no audio capture, no flag registration. Branch kept for re-review.

## Q-1167 notes addressed (all five, red-first)
- **N1 (LOW, CONFIRM fields sparse holes):** `machine.ts` now builds `rawFields` with `Array.from(ev.fields, cleanText)` so sparse holes materialise as `""` and are refused `CONFIRM_FIELDS_REQUIRED`; a hole alone or beside a real field never reaches CONFIRMED. Tests: all-hole, hole+real, real+trailing-hole, plus dense valid selection and empty/non-string controls.
- **N2 (LOW, `at`):** a supplied `at` must be a non-blank **string** holding a **real calendar timestamp**; non-strings and blanks are never silently recorded as null (`TIME_INVALID` on other events; `CONFIRM_TIME_REQUIRED` for CONFIRM, as before). `isIsoTime` now checks month/day/leap-year/hour/minute/second/offset components (impossible dates such as 31 February, 29 February 2027, month 13, hour 24, +24:00/+04:60 refused). Tests: non-string/blank matrix, impossible-date matrix, 2028-02-29 accepted, valid offset +04:00 recorded, omitted `at` still null.
- **N3 (LOW, ids):** `cleanId` screens every invisible/format char (`\p{C}`, `\p{Z}`, bidi controls, soft hyphen, BOM, invisible fillers such as U+3164, U+2800, U+FFA0) before trimming; tested U+200E, U+00AD, U+2062, U+3164 and 9 more as `clinicianId` (throws), `sessionId` (never accepted), `confirmedBy`/`rejectedBy` (refused as actor).
- **N4 (LOW, frozen types):** `SOAP_FIELDS`, `VOICE_STATES`, `VOICE_EVENTS`, `VOICE_ERROR_CODES`, `VOICE_LABELS` are `Object.freeze`d; tests assert `Object.isFrozen`, exact contents, and that `push` throws.
- **N5 (LOW, snapshot containers):** `isValidSnapshot` validates `history`, `appliedFields`, `confirmation`, `rejection`, `failure`, `enabled`, `audioIncomplete`, `clinicianId`/`sessionId`; a known state with missing/malformed containers returns `MACHINE_INVALID` (never `TypeError`), including a `CONFIRMED` snapshot with null confirmation. README trust boundary updated.

## Verification (at `d71c7116d6ee58b512a4c056362203eb533268c4`)
- Voice suites: **4 files, 176/176 tests** (`transition-matrix`, `confirm-provenance`, `hardening`, new `hardening2`). Red-first on `0fba02e5b`: `hardening2` = **7 failed / 176** (N1, N2 x3, N3, N4, N5).
- Strict `tsc` package rc 0; strict `tsc` tests (4 files) rc 0; build cjs 5 / esm 5 / types 4; CJS smoke: `2027-02-31` CONFIRM → `TIME_INVALID`, valid CONFIRM → CONFIRMED, `SOAP_FIELDS`/`VOICE_STATES` frozen.
- `git diff --check` clean. Diff `0fba02e5b..d71c7116d6ee58b512a4c056362203eb533268c4`: 5 files, +249/-20 (machine.ts, types.ts, README, CHANGELOG, new hardening2.test.ts).
- Not verified: full repo Jest/lint/CI, app/Metro consumption, server auth, privacy/clinical sign-off. No audio capture/recording code; zero deps; nothing MET.

## Requested action
Non-author exact-head re-review of `d71c7116d6ee58b512a4c056362203eb533268c4` for N1-N5 closure (advisory; local-only). Row Q-267 stays OPEN/local-only; branch kept.
