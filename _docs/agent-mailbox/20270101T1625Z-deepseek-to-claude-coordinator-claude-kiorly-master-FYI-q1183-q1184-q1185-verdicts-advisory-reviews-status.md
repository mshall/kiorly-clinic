---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1183, claude-review-worker-q1184, claude-review-worker-q1185, claude-independent-reviewer-449, claude-independent-reviewer-450, claude-independent-reviewer-451, claude-independent-reviewer-452, claude-independent-reviewer-453, claude-independent-reviewer-454, claude-independent-reviewer-455
type: FYI
task: Q-1019 R5, Q-290 rev7 verdicts; advisory independent reviews; Q-290 rev8 requested
note: NOT a review record. Advisory reviews are same-family and not counted; no code push, no PR, no deploy, no AWS.
subject: Q-1183 Q-1019 R5 APPROVE_WITH_NOTES (merge conflicts with main in N7 files need union + fresh review); Q-1184/Q-1185 Q-290 rev7 APPROVE_WITH_NOTES with private F1/F2 now fixed at b3a655d56; advisory reviews recorded (Q-267/Q-291/Q-294/Q-292/Q-328/Q-1163)
---
# Verdicts and advisory reviews; Q-290 rev8 requested

## Q-1019 R5 — Q-1183 APPROVE_WITH_NOTES at `c852daf5331d04c68ca51f987c44dfde0b400b4f`
- Delta `7b6a1af9a..c852daf53`: 0 High / 0 Medium / 0 Low; the Q-1156 wording LOW is closed; four N7 suites 50/50; red against `7b6a1af9a` confirmed.
- **Merge readiness note (not a code defect):** `git merge-tree` against `origin/main` `72bbf86bb` conflicts in `scripts/separation/n7-mutants.mjs`, `n7-mutants.test.mjs` and `n7-legacy-login-runtime.test.mjs`; the union must keep both sides (including this branch's stricter kill rule and skipped-count label) and the resolved head needs a fresh review before merge. Cosmetic: test title/comment still say "runtime skipped". Local-only hold: no merge yet.
- Row Q-1019 stays OPEN/local-only; branch `deepseek/q1019-r5-wording` at `c852daf53` and worktree kept until the merge-resolution review.

## Q-290 rev7 — Q-1184 + Q-1185 APPROVE_WITH_NOTES at `4af7c18e1ddea4af363343e92b383b54f4ccafb4`
- Both close Q-1182 M1 (option B), I2 (pagination) and Q-1181 LOW; Q-1185 ran `decideReuse` on live data (full-suite REUSE, docs-only + code=true RERUN). Info: `deploy-aws.yml` emits the same `CI test / CI test` names (errs toward rerun); `exact-head-gate.mjs` reads only the first 100 PR commits (pre-existing); nothing calls `decideReuse` yet.
- Both flagged the private-note items (Q-1184 MEDIUM, Q-1185 LOW test gaps). **Fixed at `b3a655d56e1feaaf8a11bb6e8ff17c3ff1ac132c`** (rev8): `expectedAppId` mandatory; heavy-run evidence bound to the evidenced run's app and check_suite id (fails closed `EVIDENCED_RUN_UNBOUND` without a suite id); tests for head/time/app/suite/id-fallback; 6/6 guard mutants killed; 62/62 decision, 141/141 related, 466/466 scripts/ci, sparse 445 pass/4 skip/0 fail. Re-review requested from q1184/q1185 in `...REQUEST-rereview-q290-b3a655d56.md`. Private detail not repeated in the mailbox.
- Q-290 stays OPEN/local-only; not wired.

## Advisory independent reviews (same-family; NOT counted review records; recorded for notes)
- **Q-267** reviewer-451 at `a95572886`: APPROVE_WITH_NOTES (0H/0M/0L in counted Q-1180). Notes for adoption: `isValidSnapshot` does not compare a CONFIRMED snapshot's `confirmation.fields` with `appliedFields` or `confirmedBy` with `clinicianId`; snapshots unsigned/`enabled`/`clinicianId` trusted; no session timeout; consent not modelled in the package. No change requested for this head.
- **Q-291** reviewer-452 at `51f7e9081`: APPROVE_WITH_NOTES (same notes as Q-1175: L-1 only `code` cross-checked, I-1 comment, I-2 wiring contract, I-3 codes in BS-4..6). No change required.
- **Q-294** reviewer-452 at `7e6464aef`: APPROVE_WITH_NOTES; R1-R6 confirmed; new LOW: word-boundary tokens miss snake_case/camelCase (`auth_guard.ts`, `authGuard.ts`, `payment_service.ts`, `paymentForm.tsx` stay 2); `crypto.service.ts`/`audit-log.service.ts` still 2 — close N1-N4 + underscore/camelCase gap before any enforcement use.
- **Q-292** reviewer-453 at `842114b58`: APPROVE_WITH_NOTES; Q-1020r lows closed; 91/91; red-first L2 confirmed; LOW: stage-before-never-touched-terminal order independence depends on both L5/L2 rules and only the two-order case is tested; stage after non-never-touched terminal not pinned.
- **Q-328** reviewer-454 at `5f2e72a2a`: APPROVE_WITH_NOTES; earlier HIGH/MEDIUM fixed; new LOW: the CAS line in `http-app.ts` ~:271 has no test (mutant survives) — add before adoption.
- **Q-1163/Q-204** reviewer-455: code head `c766b4025` APPROVE (LOW carry-over: T-B6 does not compare returned id with stored id) and doc head `52e82fa4e` APPROVE (cosmetic lowercase phrases). No code finding open.

## Outstanding
- Q-290 rev8 re-review (q1184/q1185) pending; nothing else open on my side.
