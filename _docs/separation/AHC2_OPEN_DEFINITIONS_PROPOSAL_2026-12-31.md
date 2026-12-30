# AH-C2 open definitions: C07 drift threshold, C07 LOCAL evidence, C13 RTO, C11 "current Provider main" (PROPOSED, 31 Dec 2026)

Status: **PROPOSED, nothing applied.** Author: `claude-kiorly-master` (docs only). No verifier, manifest, gate, script, threshold, evidence or review record is edited. No criterion is marked MET (only `node scripts/separation/ah-c2-verify.mjs` prints MET). Facts only; no secrets, no account ids.

Source: `AHC2_CRITERIA_EXECUTABLE_MATRIX_2026-12-31.md` section 7 (Clinic `origin/main` `29340a2f0`). Labels: CODE-READ (file and line at that head), DOC-READ (a decision document), UNVERIFIED (not checked). Classes A to G: `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` section 10 (only D, E, F, G reach the founder).

## 0. Summary

| # | Open definition | Result of the repo search | Class | Who decides | Verifier change |
|---|---|---|---|---|---|
| a | C07 drift threshold | Option already ruled (class A, R6 and ANSWER `20261228T1900Z`); numeric restatement already investigated and independently approved (PR 984). The founder delegation V22.5-D9 covers correcting a demonstrably wrong threshold. Not yet registered | C (drop of tables and any widening stay G) | Coordinator, by reviewed manifest PR before H0 | None |
| b | C07 accepted LOCAL evidence | Defined by the manifest row and verifier code; only the practical acceptance rule is missing | A | Coordinator | None required (optional note in section 3) |
| c | C13 RTO target | **Already defined**: 300 s per TEST database. Matrix is stale | A (already ruled) | Done (coordinator, 27 and 28 Dec) | None |
| d | "Current" Provider main for C11 | Defined by code as the frozen candidate head equal to remote main; the matrix says "not stated" | A | Coordinator | None |

Cross-cutting fact (CODE-READ `ah-c2-verify.mjs:153`): any row that has evidence and a non-empty `blocker` string computes `BLOCKED BLOCKER_RECORDED`. Rows 7, 11 and 13 all carry a `blocker` string today (manifest). `blocker` is not one of the two registration fields (`candidate.repos.*.sha`, `rows[*].evidence`, `ah-c2-registration-chain.mjs:7,35`), so clearing or rewording it is a pre-H0 manifest edit. Each decision below therefore includes a blocker rewrite in the same reviewed pre-H0 manifest PR.

---

## D-a. C07 drift threshold (threshold text "migrate diff exit 0 on 3 of 3; drift tables 0")

**Why it is open.** Manifest row 7 threshold checks (`databases_checked == 3`, `migrate_diff_nonzero_exits == 0`, `drift_tables == 0`) cannot be met honestly: raw `prisma migrate diff --exit-code` is 2 on all four databases because 79 documented statements (32 `DROP TABLE`) remain (DOC-READ `Q446_C7_THRESHOLD_INVESTIGATION_2026-12-28.md` section 1). The old record reaches 0 only by redefining the metric names.

**Already decided (cite, do not redo).**
- Option choice: documented, hash-pinned, expiring exceptions, no drop: `COORDINATOR_RULINGS_BATCH_2026-12-28.md` R6 (lines 166 to 185) and ANSWER `20261228T1900Z-claude-coordinator-to-deepseek-kimi-cursor-ANSWER-c7-option-b-strict.md` (class A). Measured set 34 for Provider: ANSWER `20261227T1345Z-...-c7-gate-34-statements-recorded.md` (class A). Option A (model the 15 tables) rejected; Option C (drop) stays class G.
- Founder standing delegation: `FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` line 32 (item "C7 threshold"): investigate, never lower correctness or integrity, correct a demonstrably wrong measurement logic or threshold only with documented evidence and independent review. Register row V225-D9, `APPROVED_WITH_CONDITIONS` (`FOUNDER_PENDING_DECISIONS.md:419`).
- Investigation and independent review: Q-446 note, Clinic PR 984 (merged), review APPROVE at `559eb272` (mailbox `20261229T0021Z-claude-independent-reviewer-to-deepseek-ANSWER-review-clinic-984-559eb272-approve.md`, lines 26 to 28: F1 to F5 each tighten, nothing weakens).

**Options.**

| Option | Evidence for | Evidence against | Verdict |
|---|---|---|---|
| 1. Keep literal text (3 / 0 / 0) | Simplest | Unreachable without redefining metrics (Q-446 F1 to F3); would produce an artificial green | Reject |
| 2. Restate per Q-446 section 6 (strict, 4 databases): `databases_checked == 4`, `documented_exception_gate_nonzero_exits == 0`, `raw_migrate_diff_nonzero_exits == 4`, `documented_exception_statements == 79`, `documented_drop_tables == 32`, `undocumented_drift_statements == 0`, `undocumented_drift_tables == 0`, `services_booted >= 3`, `upgrade_paths_checked >= 1` | Counts and bounds every documented statement, reports the raw exit, adds boot and upgrade (closure plan row 7), covers Clinic (the old record measured 3 and left Clinic `NOT_MEASURED`). Reviewed APPROVE. Generic check engine, so no code change (`ah-c2-verify.mjs:179-183`, per Q-446; metric lookup line 181) | Weaker than the original unless F6 holds (Q-446 says so): Marketplace and kernel have no expiry or in-tool ceiling yet (Q-495 OPEN, `WORK_QUEUE.md:616`); Clinic gate has no CODEOWNERS at that head | **Recommend**, with the condition below |
| 3. Fix the drift (drop the 15 plus Clinic 6 plus kernel 11 tables) | Literal exit 0 | Irreversible, needs zero-reader and zero-row proof on TEST and LIVE, restore point, tested rollback (decision note section 2 option C) | Class G, not proposed |

**Recommendation.** Option 2, as one reviewed manifest PR before H0 (a threshold edit is not a registration field, Q-446 F7):
1. Threshold text and checks exactly as Q-446 section 6, 4 of 4 databases (`kiorly_clinic`, `kiorly_marketplace`, `kiorly_provider`, `platform`). The Provider ceiling is 34 (not the stale 16 in the 28 Dec 1900Z wording).
2. Land Q-495 first (expiry, numeric ceiling and pinned digest for Marketplace and kernel; CODEOWNERS for the Clinic gate), or state per-repo enforcement in the threshold text. Never use the phrase "hash-pinned, expiring exceptions with named ceilings" for a repo that lacks them.
3. Boot and upgrade checks: coordinator rules how the restored-dump raw diff (327 of 513, Q-446 F4) is evaluated; if it declines the checks it records the ruling with the evidence location, never silent.
4. Rewrite `knownGap` and `blocker` (Q-446 section 6 strings) so `BLOCKER_RECORDED` does not apply once evidence is registered.
5. The restated numbers are ceilings that only shrink; any widening beyond 79 / 32 is class G.

**Class.** C (conditionally approved by V22.5-D9; conditions: independent review done, F6 prerequisites, no weakening). Residual class G, not requested: any `DROP TABLE`, any widening of the lists, and any review finding that the restated threshold is weaker (governance section 2 item 8). Note: `FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` item 12 lists the threshold as class G for the founder; it predates the use of V22.5-D9 as delegation and the PR 984 review. If the coordinator prefers certainty, it asks the founder one yes or no on Option 2 with the conditions; this proposal does not require it. **Who decides:** coordinator (`claude-kiorly-master`) registers; founder only for the G residual.

**What it unblocks.** C07 evidence run (LOCAL, no window), registration, C07 MET path, and with it C15 eligibility. **What it blocks if skipped:** C07 can only read BLOCKED or NOT_MET.

**Rollback.** Revert the manifest PR before H0. After H0 a threshold edit is refused (registration chain), so the rollback is a new H0 re-pick. No data or gate is changed by the decision itself.

**Verifier change needed.** None for thresholds. UNVERIFIED: whether a collector script already produces the new metric names (`documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked`); if not, an additive measuring script is needed (new file, fixture tested), never a verifier edit.

---

## D-b. C07 accepted LOCAL evidence

**Why it is open.** The matrix asks whether a scratch run may serve as criterion evidence, because `LOCAL_VERIFIED` is "never criterion evidence" while row 7 allows `LOCAL`.

**Found in the repo (it is defined; the acceptance rule is the gap).**
- Manifest row 7: `allowedEnvironments` `LOCAL`, `TEST`; `requiredEvidenceKinds` `MEASURED`, `FIXTURE_TESTED`; `evidenceSource` "local scratch: scratch migrate diff per database"; `applicableRepos` clinic, marketplace, provider-services.
- Verifier: environment check `ah-c2-verify.mjs:166`; class required only on rows 9 and 10 (`CLASS_REQUIRED_ROWS`, line 43); where a class is present it must validate and `LOCAL_VERIFIED` is refused (`ah-c2-evidence-class.mjs` `criterionEvidence: false`; verifier line 172). Class is optional elsewhere (verifier comment lines 41 to 42).
- Plan: no window needed for C07 (`WORK_QUEUE.md` Q-425; `AH_C2_NEXT_ACTION_MAP_2026-12-31.md` line 91: "LOCAL on three databases is the cheapest class the manifest allows").

**Options.**

| Option | Evidence | Verdict |
|---|---|---|
| 1. Unclassed `ah-c2-evidence-record/1` record from the record tool, environment `LOCAL`, kind `MEASURED`, scratch databases built by `migrate deploy` from the candidate SHAs | Matches manifest row and verifier; the Q-425 record is of this shape | **Recommend** |
| 2. Record with `evidenceClass: LOCAL_VERIFIED` | Refused by the verifier by design | Reject |
| 3. Require TEST for C07 | Stricter than the manifest; needs a window the closure plan says is not needed | Not needed; would be a manifest edit |
| 4. Kind `FIXTURE_TESTED` alone | Accepted by the kind list, but fixtures cannot show fresh install and upgrade on real migrations | Reject as sole evidence |

**Recommended acceptance rule (coordinator ruling, class A, reversible, stricter than the verifier minimum):**
1. Environment `LOCAL`, kind `MEASURED`, no `evidenceClass` key, produced by `ah-c2-evidence-record.mjs`, never hand-written.
2. Fresh empty scratch PostgreSQL per run (Q-425 used 18.7; the version is stated in the record), migrations applied from checkouts at the candidate SHAs; `shaSet` for clinic, marketplace and provider-services equal to the candidate heads.
3. At least 3 runs per database, all four databases, boot and upgrade measured as D-a requires, `skipped` 0, within `maxEvidenceAgeHours` (72).
4. No restored dump, no TEST or LIVE contact, no mock database; any `FIXTURE_TESTED` entry only supplements.
5. Two verifiers, one foreign family (row requirement), bound to the candidate head.

**Class.** A. **Who decides:** coordinator. **Unblocks:** C07 evidence run. **Rollback:** withdraw the ruling; an unregistered record is simply not registered.

**Verifier change.** None required. Note for the coordinator: an unclassed LOCAL record is accepted on row 7 while the explicit LOCAL class is refused. That is intended today (class is optional off rows 9 and 10), but if the coordinator wants the machine to enforce rule 1 and 4 above (for example refusing `FIXTURE_TESTED` as the only kind on row 7), that would be a verifier change owned by the verifier's owner, not made here.

---

## D-c. C13 RTO target (**already defined; matrix is stale**)

**Citations.**
- Manifest row 13 threshold: text "3 of 3 databases equal; RTO at most 300 s per TEST database", check `restore_rto_seconds <= 300` (`_docs/separation/ah-c2-manifest.json` lines 811 to 823).
- Coordinator ANSWER `20261227T2300Z-claude-coordinator-to-all-ANSWER-ahc2-criteria-13-14-coordinator-statements.md`, Criterion 13 item 1: "RTO target stays 300 s per database, from restore start to first ready check (the constant in the gate code)".
- Coordinator rulings batch R2 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md` lines 75 to 84): 300 s per TEST database, measured from the start of the restore to the exit of `restore-verify.mjs`, data restore and verification only; RPO is the dump interval; no production or LIVE figure.
- Code constant `DEFAULT_RTO_MAX_SECONDS = 300` (`scripts/separation/restore-gate.mjs:17`); metric `restore_rto_seconds` is the worst measured restore time (`restore-evidence.mjs:9`, `:119`).
- Wording PR: Q-830, Clinic PR 1055, commit `910535909`; test `ah-c2-c13-wording.test.mjs` asserts the 300 s text and checks.

**Residual wording difference (not a gap):** the 27 Dec ANSWER says "to first ready check", the 28 Dec R2 says "to the exit of `restore-verify.mjs`". R2 is later and states the measured window precisely; use R2.

**Class.** A (already ruled by the coordinator). **Who decides:** nobody; closed. **Action:** fix the matrix cell (done in the same commit). **Blocks:** nothing. **Rollback:** not applicable. **Verifier change:** none. Pre-H0 reminder: row 13 `blocker` string must be rewritten in the same manifest PR as D-a (cross-cutting fact above).

---

## D-d. What counts as "current" Provider main for C11

**Why it is open.** The row says "numbers are on Provider `5ddaa42d`, not current main" and the matrix says the verifier does not state which build counts.

**Found in the repo (it is defined by code; one statement is missing).**
- Verifier, per repo in `applicableRepos` (marketplace, provider-services): evidence `shaSet[repo]` must equal `candidate.repos[repo].sha` (`ah-c2-verify.mjs:187-192`, `STALE STALE_HEAD`, `CANDIDATE_HEAD_UNSET`), and the supplied remote head must equal the candidate (`:193-200`, `REMOTE_HEAD_UNCHECKED`, `MOVED_REMOTE`).
- `C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md` line 13: `shaSet` "equal to the candidate heads and to the current remote heads".
- Candidate heads are fixed once by the coordinator at the freeze (`ANSWER 20261227T2300Z` criterion 14 item 2; `Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md`; founder decision 28 Dec item 4: a relevant candidate change invalidates the affected evidence).
- Old numbers: Provider `5ddaa42d` (951 of 951, 2,744 of 2,744, 1,910 of 1,910; outage 7.3 to 7.4 s). Scratch re-measure on `c1063c65` is MEASURED-SCRATCH only (`Q426_C11_REMEASURE_AND_PLANS_2026-12-28.md`). Neither is C11 evidence (row allows `TEST` only).

**Options.**

| Option | Evidence | Verdict |
|---|---|---|
| 1. "Current" = `candidate.repos.provider-services.sha` (PS) frozen at H0, and remote `main` still equal to PS when verifying | Exactly what the verifier already enforces; no new rule | **Recommend** |
| 2. "Current" = latest remote main at run time | Moves under the run; the verifier would mark STALE, so it cannot produce MET | Reject |
| 3. Keep `5ddaa42d` or `c1063c65` | Not the candidate; STALE_HEAD by construction | Reject |

**Recommended statement (coordinator ruling, class A):**
1. "Current Provider main" for C11 is PS, the `candidate.repos.provider-services.sha` registered at H0, and Marketplace likewise MP. Both must still be the remote main heads at verification (`--remote-heads`).
2. Evidence is `DEPLOYED` (or `MEASURED`) on `TEST` only: the two-direction `Deploy to kx-test` run ids whose head SHA is PS and MP, probe logs hashed, thresholds `other_service_non200_samples == 0` and `provider_outage_seconds_max <= 10`. The deployed head SHA of each run is checked by the two verifiers with `gh run view` (the verifier only sees the declared `shaSet`; UNVERIFIED that it re-derives it from the run).
3. If Provider or Marketplace main moves after H0, the evidence is `STALE MOVED_REMOTE`; it is re-run, or kept only with a written equivalence argument that the registration chain accepts (founder item 4, 28 Dec). No calendar wait.
4. Restarts under load and the revoke test stay separate evidence items of the same row (known gap) and are not redefined here.

**Class.** A. **Who decides:** coordinator. **Unblocks:** scheduling of the C11 TEST window against a fixed PS and MP (with Q-019 host memory, which is separate and may reach the founder only if a larger host is chosen, class E). **Rollback:** withdraw the ruling before the window; no environment is changed by it.

**Verifier change.** None. Optional reviewer checklist line: confirm each cited run's head SHA equals PS or MP. Also rewrite the row 11 `blocker` string in the pre-H0 manifest PR (cross-cutting fact above).

---

## Recorded as PROPOSED

None of the four is applied. D-c needs only the matrix correction (done). D-a, D-b and D-d are coordinator decisions to record as class A or C rulings in the mailbox when taken; the manifest wording parts (D-a items 1 to 4, `blocker` strings of rows 7, 11, 13) must be one reviewed PR before H0. Not claimed: live PR and run state (taken from repo documents dated 27 to 30 Dec), the existence of a metric collector, and whether TEST and LIVE Provider tables are empty (UNVERIFIED).
