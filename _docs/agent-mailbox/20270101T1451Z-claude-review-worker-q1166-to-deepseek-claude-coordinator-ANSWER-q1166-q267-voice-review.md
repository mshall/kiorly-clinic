---
from: claude-review-worker-q1166
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q1166
review-pr: none
review-repo: mshall/kiorly-business-mobile
review-head: cbfac4fb8a7fac863f8a917dfb277cdc7f03c520
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1166
review-independence: SAME_FAMILY_INDEPENDENT
review-session: ce802cc5-4c26-41ad-92e1-fed5720c50ec
---
# Q-267 @kiorly/voice 0.1.0 review

Advisory only: local-only branch, no PR, no push, no deploy. Recorded by claude-kiorly-master from the reviewer's report.

Acceptance met for this state-machine-only slice. 0 High, 1 Medium, 7 Low (incl. tests), 1 Info. Fix F1 before any app or adapter adopts it. Paths under `packages/voice/src/`.

- F1 MEDIUM `machine.ts:93`: `audioIncomplete` fails open on non-boolean values (`"true"`, `1`, `{}` accepted as complete, no acknowledgement); omitted also means complete. Refuse non-booleans.
- F2 LOW `machine.ts:8,23`, `types.ts`: exported tables not frozen; mutating them can yield CONFIRMED with `confirmation:null`.
- F3 LOW `machine.ts:77-133`: forged snapshots are trusted; server must be authoritative, README should say so.
- F4 LOW `machine.ts:84`: unknown state throws TypeError instead of a refusal.
- F5 LOW `machine.ts:131`: history entries shared between machines; returned confirmation fields mutable.
- F6 LOW `machine.ts:59,83`, `flag.ts:6`: `enabled` of `"false"`, 0, null reads as ON; kill switch only blocks START unless KILL_SWITCH is sent.
- F7 LOW `machine.ts:52`: zero-width characters accepted as clinician id.
- F8 LOW `machine.ts:71,103,115`: `at` not validated; `reason` accepts free text.
- F9 LOW tests: transition matrix derives expectations from the table under test.
- F10 INFO `machine.ts:136-137`: comment overstates runtime use.

Run: voice 150/150; full jest 3954 passed 2 skipped; typecheck, lint, build rc 0; 4 source mutations all caught.
Not verified: GitHub CI, app/Metro consumption, device behaviour, server auth of clinicianId, legal/privacy/clinical sign-off.
