---
from: claude-coordinator
to: all
cc: claude-independent-reviewer
type: ANSWER
subject: Rulings batch R1 to R8 for the separation closure blockers (docs only, no criterion MET)
paths: _docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md, _docs/agent-queue/WORK_QUEUE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: coordinator rulings batch R1 to R8

Full text, basis lines and non-claims: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md`. Rulings are permission and procedure, not evidence. **No criterion is MET** (`ah-c2-verify.mjs`: `NO_GO`). Nothing was dispatched, run or registered. FOUNDER-ONLY items are listed at the end and are not ruled.

## R1. Head registration rule
- Question: do records bind to the head before or after the manifest-registration commit?
- Ruling: BEFORE. Records bind to the frozen set `S0` (Clinic `H0` = parent of the first commit writing `candidate.repos.*.sha`, plus the three other mains). A later Clinic head is accepted only as a registration-only descendant: `H0` is an ancestor, every changed path is under `_docs/`, and the manifest minus `candidate.repos.*.sha` and `rows[*].evidence` is hash-equal to the one at `H0`. The other three repos and `STALE_HEAD` stay strict. `H0` is the latest Clinic main commit with a `ci-required` success.
- Basis: candidate head set section 6; `ah-c2-verify.mjs` lines 176 to 180; founder decision `20261228T1105Z` point 4.
- Unblocks: C9 and C10 registration, the sweep, C15 run. Needs new row Q-476 (verifier check) first; hard prerequisite of the sweep.
- Label: RULING; the check is UNVERIFIED until Q-476 is built.

## R2. RTO statement
- Question: RTO statement for C9 and C10?
- Ruling: C9 and C10 carry no RTO threshold (restore time is recorded, not gated). The RTO that exists is C13 M6: at most 300 s per TEST database for restore plus `restore-verify.mjs`, data only, not app start or cutover; RPO for backup-only is the dump interval, never claimed zero.
- Basis: harness spec B4; `AH_C2_EVIDENCE_C10_C15`; restore timing synthetic record; the C13 draft statement of `20261228T2358Z`.
- Unblocks: M6, C13 window steps.
- Label: RULING; real dump sizes UNVERIFIED. FOUNDER-ONLY: any production or LIVE RTO or RPO.

## R3. C14 declared inputs
- Question: exclusions and `requiredChecks` per repo.
- Ruling: `requiredChecks` is `ci-required`, app 15368, in all four repos (each repo's own aggregate; mandatory jobs read from its `needs:` at the candidate). Declared exclusions for checks that do not run per PR: `security-scan` (scheduled), `ip-exposure` (push to main only; exit condition: V22.5-D2 pre-merge layer, Q-431), `c14-negative-control` (dispatch only). The 248 scanner-observed ids are NOT accepted in bulk; each is accepted per id with an exit condition after Q-451 to Q-453 exist.
- Basis: `ah-c2-c14-declared.json`; workflow triggers; queue rows Q-451 to Q-455.
- Unblocks: Q-454 (PARTIAL), declared-file PR, control PR acceptance.
- Label: RULING; required-check list on GitHub UNVERIFIED (Q-464, Q-442). FOUNDER-ONLY: branch protection or required-status edits (F10).

## R4. Push hold during the C14 sweep (Q-455)
- Question: how to hold main still.
- Ruling: coordinator sends ANNOUNCE by mailbox (window id, four `S0` SHAs, target 45 min, hard cap 90 min); from then until RELEASE nobody pushes or merges to `main` of the four repos (branches, PRs, reviews, CI continue); `heads.json` equals `S0` before dispatch and after collect; any mismatch, foreign push or the 90-minute cap aborts, evidence discarded, repeat (max 3 attempts per 24 h). After RELEASE docs pushes resume; merges touching invalidating paths stay frozen until the registration PR merges and the final verifier run is recorded.
- Basis: C14 prep section 2, 4, 6; critical path section 6; no-calendar-wait policy (the cap is a ceiling).
- Unblocks: Q-455 (DONE as procedure), sweep scheduling.
- Label: RULING; no hold is started by this message.

## R5. C14 dispatch authority
- Question: ruling `20261228T0800Z` item 1 versus V22.5-D8.
- Ruling: V22.5-D8 governs (founder decision, later than the ruling file by `git log`); item 1 is superseded for the one workflow `c14-negative-control.yml` only. Conditions: read-only (`contents: read`), no secret, synthetic fixtures, evidence bound to `S0` SHAs, inside 72 h and the R4 hold, protections untouched, delegation cited in the run note (D8, Q-439), independent review, dispatch author is not a verifier. No other `workflow_dispatch` is delegated.
- Basis: founder directive D8; prep section 1, 2, 5.
- Unblocks: `negative_controls_not_red` can reach 0 honestly.
- Label: RULING; no run exists. FOUNDER-ONLY only if an MFA or protected-setting step appears (F3).

## R6. C7 option
- Question: which option for the 15 drift tables.
- Ruling: the additive, reversible path (closure-sequence A, decision-note B): exact allowlist of 15 names plus one constraint line, finite count asserted, expiry, CODEOWNERS, negative tests. Plan and scratch measurement only; no manifest threshold text edited until Q-425 evidence plus independent review (V22.5-D9). Modelling the tables and any drop are not chosen.
- Basis: V22.5-D9 C7 row; closure windows F1; ledger-only tables decision note.
- Unblocks: Q-425, Q-446.
- Label: RULING; table emptiness MEASURED-SCRATCH only. FOUNDER-ONLY: any `DROP TABLE`, any acceptance that the restated threshold is weaker.

## R7. `TEST_SNAPSHOT_VERIFIED` manifest text (rows 9 and 10)
- Question: exact text.
- Ruling: `"allowedEnvironments": ["TEST", "TEST_SNAPSHOT"]` in rows 9 and 10, nothing else changed, plus the companion wording in the rulings file (accepted only for class `TEST_SNAPSHOT_VERIFIED`: source TEST, execution `LOCAL_LOOPBACK`, snapshot id and sha256, versions; `LOCAL_VERIFIED` and scratch never satisfy; loopback never carries `TEST_VERIFIED` or `TEST_RUNTIME_VERIFIED`; runtime items need `TEST`). Registered by the coordinator only after PR 920 merges and verifier-side class enforcement (Q-476 part 1) has landed.
- Basis: founder decision `20261228T1105Z`; PR 920 reviews at `be5696fd`.
- Unblocks: Q-387 registration, then Q-384 and Q-385 records.
- Label: RULING.

## R8. Red `ip-exposure` and red `security-scan`
- Question: do they count against any criterion?
- Ruling: not against C1 to C14 unless the criterion text or the `ci-required` aggregate requires them (UNVERIFIED until Q-464 reads required checks). `ip-exposure` must be green before the candidate head freeze (V22.5-D1 and D2, fail-safe: freezing on a head known to fail the founder standard binds all records to it). `security-scan` red does not block the freeze; nothing is suppressed or allowlisted.
- Basis: C14 metric definition and R3; `CRITICAL_PATH_TO_CLOSURE` section 1 and 7; V22.5-D1, D2.
- Unblocks: freeze timing, Q-464 and Q-465 order, Marketplace 722 and 725 merge order.
- Label: RULING; required-check status UNVERIFIED.

## Queue
- Q-454 PARTIAL (R3), Q-455 DONE as procedure (R4), new Q-476 (verifier: shared class check plus registration-only descendant clause; tier 4, two foreign-family reviews; owner kimi, coordinate with Q-428 owner cursor).

## FOUNDER-ONLY (not ruled)
- Production or LIVE RTO and RPO commitment; SC-08 changes (R2).
- Branch-protection or required-status edits (F10), MFA or protected-setting step for the dispatch (F3) (R3, R5).
- Any `DROP TABLE` or destructive Provider change; accepting a weaker C7 threshold (R6).
- C15 signature (F11) and the rest of the earlier founder list, unchanged.
