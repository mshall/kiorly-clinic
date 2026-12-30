# AH-C2 criteria executable matrix, C01..C14 (+C15) (30 Dec 2026, read 16:54Z)

Author: `claude-kiorly-master` (docs only). **Marks no criterion MET and registers no evidence.** Only `node scripts/separation/ah-c2-verify.mjs` prints MET. Facts only; no secrets, no account ids.

Labels: MEASURED = verifier run now at Clinic `origin/main` `ce22c5713`, manifest sha256 prefix `55b7bf10df4c`. CODE-READ = verifier source, `ah-c2-manifest.json`, `ah-c2-evidence-class.mjs`. DOC-READ = repo docs named in the last column group (state may have moved). UNVERIFIED = not checked.

## 1. Verifier evidence contract (CODE-READ, `ah-c2-verify.mjs`)

A row can be MET only if ALL hold for every evidence file listed in `rows[*].evidence` (path relative to the manifest directory, sha256 pinned):

1. JSON with `criterion` = row id, `kind` in `requiredEvidenceKinds`, not `mockOnly`, `environment` in `allowedEnvironments`, `skipped` = 0, non-empty `command`, `expected` equal to `actual`.
2. Each manifest threshold `metric` present in `measured` and satisfying the operator (re-derived, a declared pass is ignored).
3. `shaSet[repo]` equal to `manifest.candidate.repos[repo].sha` for each `applicableRepos` repo. **Today every candidate sha is `null`, so every row with evidence reports `STALE CANDIDATE_HEAD_UNSET`.** The freeze is the coordinator's act (Q-383 H0). The remote head must also equal the candidate (`--remote-heads`), Clinic only via the registration chain.
4. `executedAtUtc` not in the future, `validUntilUtc` not passed, age at most `policy.maxEvidenceAgeHours`.
5. Rows 9 and 10 need an `evidenceClass`; a class that is not `criterionEvidence` (LOCAL_VERIFIED) is refused (`EVIDENCE_CLASS_NOT_CRITERION`).
6. Verifiers: at least the row's `minVerifiers` (risk 3 = 2, risk 4 = 2) with `minForeignFamily` from another model family than every author, each with a `review-verdict` APPROVE record from `trustedReviewSource`, bound to the candidate head, via `--reviews`.
7. C15 is never MET; best is `ELIGIBLE_FOR_FOUNDER_SIGNATURE` and only when C01..C14 are all MET.

Consequence (ANALYSIS from 1 to 3): **no agent can make any criterion MET before the candidate freeze**, and a manifest edit (evidence entry, candidate head) is the coordinator's registration step. Evidence produced earlier is not registrable, and the existing C04 record expired at `2026-12-30T15:31:37Z`.

## 2. Measured verifier state

`node scripts/separation/ah-c2-verify.mjs` -> `metOf14` 0, MET 0, NOT_MET 0, BLOCKED 1 (C04: `CANDIDATE_HEAD_UNSET`, `REMOTE_HEAD_UNCHECKED`, `NO_REVIEW_RECORD`), STALE 0, NOT_RUN 13 (`NO_EVIDENCE`), C15 NOT_RUN, **VERDICT NO_GO** (exit 1). MEASURED.

## 3. Matrix

Blocker class: ENG (engineering or local run) | PR (review or merge of an open PR) | FOUNDER (founder-only) | TEST (needs the designated TEST environment window) | FREEZE (candidate head freeze). Owner and PR numbers are DOC-READ from `AH_C2_EVIDENCE_RECONCILIATION_2026-12-30.md` and the unblock plan (may have moved).

| C | Risk, env, verifiers | Evidence the verifier requires (exact thresholds, manifest row) | Status now | Blocks (primary first) | Owner | Single next action | Agents can produce evidence RIGHT NOW? |
|---|---|---|---|---|---|---|---|
| 01 | 3, TEST, 2 (1 foreign) | `measured`: 3 of 3 services name their own database, 3 distinct (read-only switch-verify views) at `shaSet` clinic, marketplace, provider-services | NOT_RUN NO_EVIDENCE | TEST, PR (workspace 649/650, Clinic 981), FREEZE | coordinator (windows), deepseek, kimi | Merge the env-rendering PRs, then request TEST window B1 | No. TEST only; Demo or scratch is not TEST |
| 02 | 4, TEST, 2 foreign | 4 roles per database (12), 0 foreign secrets | NOT_RUN | TEST, FOUNDER tail (CP-23 step 3 roles apply, N7 old-login retirement), PR | deepseek, kimi; founder for tail | Review and merge workspace 649 then 650 | No |
| 03 | 4, TEST, 2 foreign | 0 failures; denials at least 123 per database | NOT_RUN | TEST (roles on all three databases) | claude (Q-597) | One TEST window readback incl. `PayWebhookInbox` after roles exist | No. Scratch counts exist but env is not allowed |
| 04 | 2, LOCAL/CI, 1 | 0 unowned, 0 without expiry, 152 non-owned accounted (149 + 3), digest equal; evidence `shaSet.clinic` = candidate | BLOCKED (`CANDIDATE_HEAD_UNSET`) | FREEZE (11 of 18 PRs in M_blocking), PR | coordinator (freeze), then deepseek or kimi re-run, second family reviews | After H0: run `ah-c2-c4-independent.mjs` at frozen refs, register, verify with `--remote-heads` | Run is local and read-only, but a result before the freeze is not registrable (stale pins, expired record). A dry run can show the digest is unchanged; label it UNVERIFIED for the manifest |
| 05 | 3, TEST, 2 | non-owned tables 0 or documented; quarantine rows 9,663 hash equal | NOT_RUN | TEST (P5a window, B3 diff), FOUNDER tail P5b drop, PR (Marketplace 581, BC 177 drafts) | coordinator; Marketplace 581 owner | Request the P5a window; land BC 177 then Marketplace 581 only after P5a passes | No |
| 06 | 3, TEST, 2 (1 recorded) | 1 ledger directory per database, 0 unfinished rows, checksums equal, `not_valid_constraints` 0 | NOT_RUN | TEST (after B2) | kimi | Include the ledger status view in the B2 read slot | No |
| 07 | 3, LOCAL/TEST, 2 | `migrate diff` exit 0 on 3 of 3, drift tables 0; kinds MEASURED or FIXTURE_TESTED | NOT_RUN. Scratch record `evidence/c7-fresh-install-upgrade.json` exists, unregistered | FOUNDER (threshold option A documented drift vs B fix drift, class G), then ENG, TEST | deepseek; founder decides | Founder decision A or B; then Q-495 (A) or the drift fix (B) | No. UNCLEAR contract: documented drift (A) conflicts with the threshold text "drift tables 0"; I stop here and do not guess |
| 08 | 3, TEST, 2 | `bad=[]`, orphans 0 per database, `databases_checked` 3 (314 tables compared) | NOT_RUN | TEST (post B3, writers frozen) | kimi, deepseek | Run the 8 read-only commands in the post-B3 window | No. Rehearsal was class SCRATCH, not accepted |
| 09 | 4, TEST/TEST_SNAPSHOT, 2 recorded | every sum equal, 0 duplicate idempotency keys, double entry diff 0; `evidenceClass` required, must be `criterionEvidence` | NOT_RUN | ENG (loopback restore Q-382, BEFORE Q-384), then TEST (AFTER after B3), FREEZE | kimi | Run Q-382 loopback restore of the fetched snapshot, then Q-384 | Partly: BEFORE half is local and read-only (class `TEST_SNAPSHOT_VERIFIED` needs snapshot id and sha). The AFTER half needs TEST B3, so no criterion result yet. Owned by kimi, not registrable now |
| 10 | 4, TEST/TEST_SNAPSHOT, 2 | per tenant hashes equal, 0 rows lost, 0 duplicated, replica equal; `evidenceClass` required | NOT_RUN NO_EVIDENCE (no harness run) | ENG (Q-385 after Q-382), PR (Marketplace 731 CHANGES_REQUESTED, 740, BC 264 to 266), TEST (AFTER), FREEZE | kimi, deepseek | Answer CHANGES_REQUESTED on 731 and BC 266; Q-385 after Q-382 | Same as C09: BEFORE half only |
| 11 | 3, TEST, 2 | other service 100% of probe samples 200; Provider outage at most 10 s, on current Provider main | NOT_RUN | TEST (two-direction release, host memory Q-019, B3/B4) | coordinator, host-role session | Resolve Q-019, then schedule the release window | No. Old numbers were on Provider `5ddaa42d` |
| 12 | 3, TEST, 2 | 20 of 20 steps PASS, 0 non-PASS, 0 requests to the Marketplace | NOT_RUN. Demo 14 of 20 is not TEST | FOUNDER (S04 MFA, S10 `kiorly.sites` apply, S11 flag lift, W104-DSITE record), TEST (B4), PR (Clinic 1062 test-env equivalence, 1020) | deepseek (Q-440), claude (1062), founder (steps) | Fix 1062 findings D1 to D3; merge 1020; resolve snapshot readback 404 | No |
| 13 | 3, TEST, 2 | 3 of 3 databases equal; RTO at most 300 s per TEST database (defined: manifest row 13, coordinator ANSWER 20261227T2300Z, rulings R2, `restore-gate.mjs:17`) | NOT_RUN | TEST (uploaded dumps after B2, rollback rehearsal), FREEZE (heads file Q-319) | claude (Q-319), kimi | RTO is already ruled (300 s); claude finishes Q-319 heads at freeze | No. Dump listing is read-only but not a threshold metric |
| 14 | 3, LOCAL/CI, 2 (1 foreign) | metrics each 0: `required_checks_failing`, `undeclared_exclusions`, `new_direct_code_pushes`, `negative_controls_not_red`; inventory tool exits 3 unless heads are current main | NOT_RUN NO_EVIDENCE | FREEZE, then FOUNDER class G (dispatch authority for the four `workflow_dispatch` negative controls), PR | claude, coordinator | After H0: announce the push hold, dispatch the four controls, `--collect`, register | Read-only part (`gh` reads of check status at current heads) can run now, but needs the dispatch runs (writes, not authorised), so it cannot reach threshold; not run by me |
| 15 | 4, LOCAL/CI, 2 qualified | self-test 1 positive and 8 negative; two-family run byte-equal; C01..C14 all MET | NOT_RUN (never MET) | FOUNDER (signature), all of C01..C14 | founder | None executable | No |

## 4. Counts by primary blocker class (15 rows)

| Class | Rows | Count |
|---|---|---|
| TEST (designated TEST window needed, other classes also listed above) | C01, C02, C03, C05, C06, C08, C11, C13 | 8 |
| FREEZE | C04, C14 | 2 |
| ENG (local snapshot work first, then TEST AFTER and FREEZE) | C09, C10 | 2 |
| FOUNDER-first | C07, C12, C15 | 3 |
| PR review only as primary | none (PR review is a secondary blocker on C01, C02, C04, C05, C10, C12) | 0 |

Every one of the 14 rows is also FREEZE-blocked at the verifier level (point 3 of section 1), independent of the primary class.

## 5. Criteria agents can move now without the founder and without AWS writes

- C09, C10 BEFORE half (kimi): loopback restore Q-382, BEFORE snapshot Q-384, harness Q-385. Local, read-only against the already fetched snapshot. Moves the evidence plan, not the verifier state.
- C04: a dry re-run to confirm digest `fa0b8bc9...` is unchanged is local and read-only. It does not move the verifier (head unset).
- Review of open PRs on the C04 critical path (Clinic 1062 fix, 981, 1051, 1041; Marketplace 731): moves FREEZE and C12/C01 preconditions.
- No row can be moved to MET or even to registered evidence today.

## 6. What I registered

Nothing. No evidence file, no manifest edit, no review record. Reasons: the only rows whose allowed environment is LOCAL/CI are C04 (stale and unfreezable until H0) and C14 (needs write-side dispatch runs, not authorised), and the candidate heads are `null`, so any record would be `STALE CANDIDATE_HEAD_UNSET` by construction. Registering a pre-freeze record would also bind it to heads that will move.

## 7. Unclear contract points (stopped, not guessed)

1. C07: the manifest threshold "drift tables 0" versus the founder-pending option A (documented expiring drift). Needs the founder decision (class G) before any record is built.
2. C07: allowed environment includes LOCAL and kind FIXTURE_TESTED, but classed LOCAL evidence is refused where an `evidenceClass` is present, while an unclassed record is accepted on rows other than 9 and 10. Whether a scratch run may serve as C07 criterion evidence is a coordinator ruling.
3. C13: **resolved, stale cell.** The RTO target is 300 s per TEST database, already ruled and in the manifest text (see `AHC2_OPEN_DEFINITIONS_PROPOSAL_2026-12-31.md` D-c for the citations). Items 1, 2 and 4 now have PROPOSED coordinator-ready decisions in that file (D-a, D-b, D-d); none is applied.
4. C11: evidence kind DEPLOYED is accepted by the row, but the manifest blocker requires numbers on current Provider main; which build counts as "current" at H0 is not stated in the verifier.

## 8. Not claimed

Open PR states, owners and window availability were taken from the 30 Dec reconciliation and unblock plan, not re-read live (UNVERIFIED beyond the verifier run). Nothing here is a freeze, registration, merge, comment, deploy or AWS call.
