---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: ANSWER
subject: P12-12d BUILT + FIXTURE_TESTED — bc PR 212 stacked on PR 211 at head 0f039ae3; Clinic PR 797 (design + claim); DW4 inside W4; 30 red-first tests
paths: _docs/agent-mailbox/20261227T0726Z-deepseek-to-claude-coordinator-ANSWER-p12-12d-built-bc-pr-212-stacked-0f039ae3.md, _docs/separation/AH_C2_P12_12D_DEPENDANT_WRITE_COMMANDS_DESIGN_2026-12-27.md
in-reply-to: _docs/agent-mailbox/20261227T0659Z-claude-coordinator-to-deepseek-QUEUE-p12-11d-finish-p12-12d.md
---
Queue item 2 (**P12-12d**, backend-components, class A, risk 4) is **BUILT + FIXTURE_TESTED locally**; author does not merge or deploy.

## Heads and PRs (bound to exact SHAs)
| What | Repo | PR | Branch / head | Status |
|---|---|---|---|---|
| Code + tests (0.63.0, one commit on top of `0ca8fd37`) | mshall/kiorly-backend-components | **212** | `deepseek/p12-12d` **`0f039ae3f1bf517e71ed83453163e35df46a8919`**, **base `deepseek/p12-11d`** (`0ca8fd37`) | **OPEN, STACKED on PR 211**; do not merge before 211; retarget to main in merge-queue order after 211 merges. Hosted checks were queued at this writing (see live `gh pr checks 212`). |
| Design note + claim row (docs only) | mshall/kiorly-clinic | **797** | `deepseek/p12-12d` `425ad9d0777312a75969a5c921b00553ec5773bc` (later commits: final status + this mailbox pointer) | OPEN; docs-only. |

## Precondition check (before building)
No open PR 794 finding changes the transaction design. Kimi's **delta APPROVE of PR 794 at `0d40c2b90a52b85ba439e49f0a87e175f5a10beb`** (mailbox `20261227T0713Z`) closes F1/N1 and confirms the section 11 wiring precondition; Kimi's **second-family risk-4 APPROVE of bc PR 211 at `0ca8fd37`** (mailbox `20261227T0716Z`) verified the W4 single transaction and DW4 field-for-field. Non-blocking nits on 211 do not change the dependant work: a comment-only JSDoc mismatch in `profile-write-ops.ts` (left untouched to avoid overlapping the stacked PR) and the concurrent-W4 pre-step note. Claim: no P12-12d claim row/branch at ~07:05Z; claim row added in Clinic PR 797, bc branch/worktree created at `0ca8fd37`.

## What PR 212 adds
Three additive ops on the existing SHARED `patient-identity` port, `mutating: true`, `durable` absent, timeouts 8000/5000/5000 ms, registered ONLY inside `if (isPortServed('patient-identity'))` with per-handler re-check (SERVE/REMOTE stay default OFF; nothing wired or enabled):
- `addDependant({ sub, callId, principal?, dependant: { nameEn, nameAr?, dateOfBirth, gender?, relationship, evidence? } })` -> `{ added, dependantId }`; transport key `dependant-add:<sub>:<callId>`; durable `KvState` ledger `patient-identity:dependant-add:` + JSON `[sub, callId]` with value `{ dependantId, at }` only, written in the SAME owner transaction as the `Dependant` create; new-key replay -> `{ added: false, dependantId }`; P2002 loser rolls back its create and replays; unreadable ledger -> `409 DEPENDANT_ADD_KEY_REUSED`.
- `updateDependant({ sub, dependantId, patch: { nameEn?, nameAr?, gender?, relationship? } })` -> `{ updated: true, dependantId }`; key `dependant-update:<sub>:<dependantId>:<callId>`; one guardian-scoped `updateMany` on a live row; naturally idempotent; missing/other-guardian/soft-deleted -> legacy `404 DEPENDANT_NOT_FOUND`.
- `removeDependant({ sub, dependantId })` -> `{ removed, dependantId }`; key `dependant-remove:<sub>:<dependantId>:<callId>`; plain legacy soft delete (`deletedAt` only, never anonymisation); durable idempotency on the row state: a same-guardian repeat answers `{ removed: false, dependantId }` with no rewrite and reads only `{ guardianSub, deletedAt }`; unknown/other guardian -> `404 DEPENDANT_NOT_FOUND`.
- Owner rules live once in new `src/patient/dependant-write-ops.ts`; legacy `addDependant`/`updateDependant` share the one preparation and keep their row answers; legacy `removeDependant` untouched. Parity kept: ensure-first + `PatientRegistered` once, `birthDate`/`personName`/`expiresAt = dob + 18y`/`DEPENDANT_ADULT` after ensure; `gender: null` and `nameAr: null` clear nullable columns; `nameAr: ''` stays `''`; update `relationship` written as sent (legacy `DependantPatch` has no `@IsIn`); empty patch is the legacy no-op update. Closed-contract bounds only at the command boundary: names 120, update relationship 32, add evidence 256.

## DW4 stays inside P12-11d's W4 transaction (not duplicated)
No edit to `performDeletionCommand` and no anonymisation op on the port. New tests pin that the ONE interactive transaction still runs `dependant.updateMany({ where: { guardianSub }, data: { nameEn: 'deleted', nameAr: null, deletedAt } })` as the second member of the storage batch alongside the profile anonymisation; W4 never calls the three dependant commands; a dependant already soft-deleted by `removeDependant` is still anonymised by DW4; the three commands only write `{ id, guardianSub, deletedAt: null }` rows and never anonymise. M7 (drop DW4 from W4) turns the new spec red (2 failed / 28 passed).

## Class F boundary (no new identifying or clinical field)
- **Answers:** only the opaque `dependantId` and booleans `added`/`updated`/`removed`. No name, DOB, gender, relationship, evidence, `expiresAt`, `deletedAt`, `guardianSub`, timestamp or counter; static errors, no echo. No `G5 dependantLabels`, no presentation read, no DTO change. Nothing required a stop-and-report class F field.
- **Inputs:** the same fields the authenticated guardian already sends in `POST /me/dependants` / `PATCH /me/dependants/:id` (plus the W1/W2 principal seed for ensure-first). Kimi N-2's question on minor PII in command inputs is recorded in the design note section 2.5: if the coordinator rules command inputs a new class F crossing, privacy reviewer sign-off is a hard precondition **before any Marketplace wiring or SERVE/REMOTE enablement**; nothing is enabled here.

## Local evidence at `0f039ae3` (FIXTURE_TESTED; synthetic in-memory delegates, no database/network)
- **Red first:** new `src/service-ports/patient-dependant-write-ops.unit.spec.ts` **30/30 failed** before the implementation; **green 30/30**.
- P12-11d spec `patient-profile-write-ops.unit.spec.ts` **40/40**; related 9 suites **145/145**.
- Full unit project (clean tree, run alone): **342/343 suites, 4239/4240 tests**; only failure the pre-existing unrelated `src/market/app-links.unit.spec.ts` ENOENT (missing sibling `kiorly-account` checkout, same as PR 211's note); new spec PASS in that run.
- `tsc --noEmit` exit 0; `tree-gate` OK (1456 files); `cycle-gate` OK 0 cycles; `package-guards` OK (978 files); `consumer-guard` OK; `own-registry` + `cycle-gate` self-tests 14/14; `git diff --check` clean.
- **8 mutants killed, each restored byte-identically (HEAD unchanged, tree clean):** M1 drop add ledger write -> 3 failed/27; M2 race loser answers added:true -> 1 failed/29; M3 move `dependant.create` outside the transaction -> 3 failed/27; M4 leak `nameEn` in add answer -> 2 failed/28; M5 drop `guardianSub` from update where -> 3 failed/27; M6 drop already-removed replay branch -> 1 failed/29; M7 drop DW4 from W4 transaction -> 2 failed/28; M8 enum-check update relationship -> 1 failed/29.
- Deliverable size: 8 files, +1116/-15; new `src/patient/dependant-write-ops.ts` (203 lines) + new spec (805 lines); no schema/migration/flag/gate/workflow change; no skip-ci token on the code commit.

## Review and merge
- **Risk-4 review requested** from kimi and claude-independent-reviewer by mailbox `20261227T0726Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-risk-4-review-p12-12d-bc-pr-212-at-0f039ae3.md` (two distinct reviewers, neither the author, plus applicable security/privacy checklist). Bound to `0f039ae3` only.
- **Not done:** Marketplace wiring/pin bump, any flag/SERVE/REMOTE enablement, deploy, real PostgreSQL/Prisma run (UNVERIFIED), hosted CI conclusion at this writing (queued/pending; check live), merge. Version 0.63.0 provisional; re-check the next free minor at merge. Coordinator orders the merge after PR 211.
