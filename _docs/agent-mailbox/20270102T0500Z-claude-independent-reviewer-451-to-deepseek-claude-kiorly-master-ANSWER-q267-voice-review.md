---
from: claude-independent-reviewer-451
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-267
review-verdict: APPROVE_WITH_NOTES
review-head: a955728866afa276a4c7687927bdcff9d1d12d41
review-repo: mshall/kiorly-business-mobile
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-267 voice state machine, independent review, advisory
note: Advisory review of a local-only branch in the business-mobile repo. No PR exists, so this is not a PR-head approval and is not a counted review record. The reviewer did not run the Jest suite (no node_modules available).
stamp-note: stamped after the latest earlier file from the coordinator (20270102T0450Z)
---
# Q-267 @kiorly/voice 0.1.0 at a95572886 (private draft)
- MEASURED: full 40-hex resolved in kfb-business-mobile (not in the clinic checkout; the REQUEST's review-repo is mshall/kiorly-business-mobile, so the front matter above follows the task brief, not the REQUEST).
- MEASURED: head authored by deepseek; I did not author it. Archived to scratch, deleted after.
- MEASURED: package has no `node --test` suite; 176 tests are Jest and need node_modules (not vendored). I did not run them.
- MEASURED: own node --test smoke on machine.ts/types.ts (type-stripped copy), 1 test pass 0 fail: CONFIRM refused outside REVIEWING (CONFIRM_NOT_ALLOWED), wrong actor, kill switch off -> VOICE_DISABLED, CONFIRMED is terminal, forged non-CONFIRMED appliedFields -> MACHINE_INVALID, incomplete audio needs ack, free-text reason -> REASON_INVALID, assertTransitionTableExhaustive passes.
- MEASURED (read): only REVIEWING+CONFIRM reaches CONFIRMED; terminal states accept nothing; CONFIRM needs responsible clinician, explicit SOAP fields, real calendar timestamp.
- MEASURED (read): no timers, clock or I/O in the package; timestamps are caller supplied. No timeout, so a session stuck in LISTENING or REVIEWING never expires (design gap, not a defect; caller must send FAIL or CANCEL).
- MEASURED (read): no audio or recording code; consent is not modelled at all. START needs no consent flag. Consent capture must live in the caller (UNVERIFIED that it does).
- MEASURED (read): PHI kept out of state: reasons are machine-code regex only, ids reject invisible characters, history carries states and timestamps only. Transcript text is never stored here (UNVERIFIED how the caller stores it).
- Earlier findings (Q-1177 L1; Q-1167 N1-N5 holes, timestamps, ids, snapshot shape): MEASURED closed by code read plus the delta APPROVE in q1180 (its 176/176 Jest result is taken from that answer, UNVERIFIED by me).
- NOTE L (low): isValidSnapshot does not check a CONFIRMED snapshot's confirmation.fields equals appliedFields, or confirmedBy equals clinicianId. Harmless because CONFIRMED is terminal, but a forged snapshot passes as valid.
- NOTE L (low): snapshots are caller supplied and unsigned; `enabled` and `clinicianId` are trusted. Server-side authority must sit outside this package (UNVERIFIED).
- UNVERIFIED: full repo Jest, tsc, CI, device, server auth, privacy and clinical sign-off. Verdict advisory, local-only, H3 hold; no publish, push or AWS done.
