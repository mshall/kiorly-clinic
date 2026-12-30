# H0 blocker reconciliation: every open PR classified against AH-C2, the real blocking set, the minimal path to blocking=0 (31 Dec 2026)

Author: `claude-kiorly-master` (docs only; delegate of the coordinator). Answers founder directive of 31 Dec 2026, section 7. **No merge, no push to any PR branch, no review record, no register or manifest write, no freeze, no deploy, no AWS call, no gate change.** Deferrals below are **proposals**, not register edits. No AH-C2 criterion is claimed MET (only `node scripts/separation/ah-c2-verify.mjs` prints MET).

Labels: MEASURED = live `gh` or `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json --json` run once from a fresh worktree of Clinic `origin/main` `94725f5cc` (moves with every merge and push; re-run at F0). CODE-READ = file at that SHA. ANALYSIS = reasoning from the two. UNVERIFIED = not checked.

**This file is under `_docs/separation/`: it must be on `main` before H0 and is final (a later edit is `R1_INPUT_PATH_CHANGED` and forces a new H0). Corrections go in a new mailbox file.**

## 0. Verdict (one screen)

| Question | Answer |
|---|---|
| Actual blocking count | **6** (MEASURED: `totals {in_m 17, deferred_valid 11, deferred_voided 2, deferred_not_open 1, blocking 6}`, exit 1). Clinic 1089, 1087, 1086, 1082, 1062 and Marketplace 754. |
| The reported "7 (was 5)" | Cannot be reproduced live; the live number is 6. The 7 is the count printed in the 1086/1087 re-review request (`blocking=7, in_M=18`); the extra member is a PR that has since left the open list. Most likely Marketplace 755 (non-Clinic key, so blocking by rule 1 until merged; merged `bac8c7be` 22:41Z). UNVERIFIED which one; the live graph below is authoritative. |
| Genuinely required by an AH-C2 criterion | **One PR: Clinic 1062** (C12, matrix row 12 names it). Nothing else in the six feeds a criterion. |
| Everything else | SAFE_TO_DEFER (or cheaper: land or close). Two of the five deferrable PRs are in the set only because their **recorded deferral is void** (1082, 754: heads moved after the register entry). |
| True minimal blocking set | **1062 (must land) + one register PR (r7, not yet open) that re-binds the voided entries and adds the entries for 1089 and, if not landed, 1087.** Proposal: reuse PR 1086 as the r7 vehicle. |
| Time-critical | A push to any deferred PR after r7 is recorded **voids it again**. Freeze the branches of 1082, 754, 1089, 1087 once r7 names them. 1089 (gate change) is DIRTY against hot shared files and changes the review-record format; see section 4. |

Note on movement during this read (MEASURED): Clinic 1089 moved from `88c12617` (DIRTY) to `c2382b76` (UNSTABLE, a `main` merge plus a merge-delta re-review request already on `main`). This is the churn the deferral must avoid: bind whichever head is final, and treat "DIRTY" in the 1089 row as the state at the earlier head. All other five heads were re-read unchanged.

## 1. How the blocking set is computed (CODE-READ `scripts/separation/h0-m-blocking.mjs`)

`classifyPr` puts an open PR in M (the set that would break the registration chain or strict head equality after H0) when any rule fires; a PR in M is **blocking** unless a register entry defers it **and** that entry's `head_at_record_time` equals the PR's live head (head moved = entry void = blocking again; `UNKNOWN_FILES` is never deferrable):

| Rule | Fires when | Applies to |
|---|---|---|
| R-NC (non-Clinic key) | any open PR on marketplace, provider-services, backend-components | every PR of those repos: "strict head equality at F11" |
| R-OUT (outside `_docs/`) | Clinic PR changes a path outside `_docs/` (chain rule 2b: after H0 every changed path must be under `_docs/`) | code, scripts, workflows |
| R1_INPUT_PATH_CHANGED | Clinic PR changes any path under `_docs/separation/` (catch-all prefix, extension agnostic), the four exact input paths, a manifest-referenced evidence file or a path named by an evidence record | `_docs/separation/**` including new files |
| R-MANIFEST | changes `_docs/separation/ah-c2-manifest.json` | none today |
| R1_MAILBOX_RECORD_MUTATED | changes or deletes an **existing** `_docs/agent-mailbox/**` file (additions are fine) | 1089 (`_docs/agent-mailbox/README.md`) |

Draft status is not an exemption. Only the register (`--register`) defers; with `--register` every entry is bound to its recorded head.

## 2. Reconciliation table: every open PR in the four H0 repos (MEASURED, 17 PRs) plus workspace (1)

Heads are the first 8 hex of the live head. CI = `ci-required` at that exact head. "In blocking" = the script's output. AH-C2 column cites the manifest row (`ah-c2-manifest.json` rows 1 to 15 = C01..C15) or states none.

### 2.1 The six blocking PRs

| PR | Repo | Owner (implementation) | Head8 | Class | AH-C2 criterion or infra prerequisite | Why in the blocking set (rule, paths) | Resolution | Next action |
|---|---|---|---|---|---|---|---|---|
| 1062 (draft) | clinic | `claude-kiorly-master` (queue Q-936); reviewers 232/233 `claude-independent-reviewer` | `a58f3995` | **MUST_LAND_BEFORE_H0** | **C12** (manifest row 12, "Marketplace-disabled Business E2E"; `AHC2_CRITERIA_EXECUTABLE_MATRIX_2026-12-31.md` row 12 lists "Clinic 1062 test-env equivalence" as the PR path that moves C12) | R-OUT: `scripts/separation/test-env-equivalence*.mjs` (11 files); R1_INPUT_PATH_CHANGED: `_docs/separation/S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md`. No register entry. | **Land.** Code outside `_docs/` can only reach the candidate through H0 (R-OUT refuses it afterwards). Cannot be shrunk (the tool is the deliverable) and must not be deferred (C12 needs it). Fallback "run it from the PR head SHA" is UNVERIFIED against the verifier and not recommended. | Author: fix F1 (repeated `--test`/`--demo` silently ignored: exit 2) and F2 (`allowSyntheticForTests` global switch yields evidence-grade `demoTreatedAsTest`) from records 232/233 at `a58f3995`, one test each, one normal commit, **no skip token**; then undraft; request two exact-head APPROVEs (risk 4 under the current gate) each carrying `review-independence:`; coordinator `safe-merge.sh --risk 4`. |
| 1082 | clinic | `deepseek` (Q-934); reviewers 1082k/1082m/1082j workers | `28ba730e` | **SAFE_TO_DEFER** | None. Q-881 designated-TEST equivalence and isolation plan (founder conditional Option A). Register r5 ruled (records -242/-243): no manifest row, evidence plan or verifier input names the file. **Coordinator must confirm C12 evidence will not name this path** (a path named by an evidence record becomes an R1 input and would make it must-land). UNVERIFIED. | R1_INPUT_PATH_CHANGED: `_docs/separation/Q881_DESIGNATED_TEST_EQUIVALENCE_ISOLATION_PLAN_2026-12-31.md`. Register entry exists but is **VOIDED**: recorded `d6a0c04c`, live `28ba730e` (10 revisions). | **Defer (re-bind).** Register r7: replace the existing 1082 entry's `head_at_record_time` with the final head; class `HOLD-AND-MERGE-LATER` (merge only after the final verifier run). Do not add a second entry (duplicate = exit 2). Alternative if rev10 is APPROVEd before r7 is ready: land (docs-only, CLEAN), then no entry needed. | Author deepseek: **stop pushing**; tell the coordinator the final head. Review of 1082 is off the critical path (do not spend two reviews on it before H0). |
| 754 (draft) | marketplace | `claude-kiorly-master` (fix Q-907) / `deepseek` (Q-806) | `85403e11` | **SAFE_TO_DEFER** | None (stacked on 748; Q-771 read-only pre-deploy check; ships only if a B-window deploys a Marketplace image). Register entries 748/754 reasoned and approved (records -234/-235). | R-NC (any open Marketplace PR). Entry exists but **VOIDED**: recorded `e0a12ed1`, live `85403e11` (fix for reviews 228/229). | **Defer (re-bind)** in r7: replace the 754 entry head with the final head, `HOLD-AND-MERGE-LATER`. Cheaper alternative with no register edit: close 754 unmerged (branch kept; reopen when 748 ships). 748 stays deferred VALID. | Owner: stop pushing; cancel the open review request 240/241 (Q-922) as not needed for H0. |
| 1089 | clinic | `claude-kiorly-master` (gate change, risk 4); reviewers 259/260 + `deepseek` (Q-935) | `c2382b76` | **SAFE_TO_DEFER** | **None.** Founder single-review policy (31 Dec); not an AH-C2 input. Infra relevance only: it lowers the exact-head APPROVE count and requires `review-independence:` on every counted record. `ah-c2-c14-declared*.json` does not name `safe-merge` (CODE-READ grep). | R-OUT: `scripts/ci/safe-merge-lib.mjs`, `safe-merge.sh`, `safe-merge.test.mjs`; R1_MAILBOX_RECORD_MUTATED: `_docs/agent-mailbox/README.md`. No entry. **mergeStateStatus DIRTY** (conflicts on hot shared files: `_docs/LLM_HANDOFF.md`, `_docs/agent-queue/WORK_QUEUE.md`, mailbox README). | **Defer** in r7 at its current head `c2382b76`, `HOLD-AND-MERGE-LATER`. Landing it instead costs: conflict merge (new head voids 259/260 and 255/258), merge-delta re-review, and it still saves at most one review on 1062. If the coordinator wants the policy live before H0, land path in section 4, step L. Shrink option: drop the four hot housekeeping files (`LLM_HANDOFF`, `WORK_QUEUE`, `AGENT_AVAILABILITY`, `FOUNDER_PENDING_DECISIONS`) from the PR and push them directly after merge, which removes the DIRTY cause; it does not remove R-OUT, so landing or deferral is still needed. | Owner: do **not** merge `main` into 1089 again (each merge is a new head). Wait for the coordinator's land-or-defer ruling. |
| 1087 | clinic | `claude-kiorly-master` (Q-928 fix); reviewers 256/257 (Q-937) | `278f9789` | **SAFE_TO_DEFER** | None. Q-895 mutant-closing tests for `scripts/ci/check-shared-package-versions` (closure item; no criterion input). | R-OUT: `scripts/ci/check-shared-package-versions.test.mjs`. No entry. CLEAN. | **Land** if one exact-head APPROVE arrives (risk 2, `ci-required` success, CLEAN: cheapest, needs no register edit). If not approved by the time r7 is ready, add a `HOLD-AND-MERGE-LATER` entry bound to `278f9789`. Never hold H0 for it. | Reviewer 257: exact-head verdict with `review-independence:`; coordinator `safe-merge.sh --risk 2`. |
| 1086 | clinic | `claude-kiorly-master` (Q-913); reviewers 256/257 (Q-930) | `357adcd0` | **SAFE_TO_DEFER** (cosmetic) | None. Q-913 low findings from reviews 242/243 of PR 1083 (stale 581/177 wording in the closure plan and `r3_note`/`r5_note`; adds `r6_note`). The queue row says "NOT a freeze blocker". | R1_INPUT_PATH_CHANGED: `_docs/separation/AH_C2_CLOSURE_PLAN_2026-12-27.md`, `_docs/separation/C04_DEFERRAL_REGISTER.json`. | **Not deferrable by register** (it edits the register: circular). Land or close. Proposal: **reuse 1086 as the r7 vehicle** (one more push carrying the re-binds in section 3), so the same two reviews cover the Q-913 fixes and r7. Cheapest alternative: land as is after its pending reviews, then r7 as a new PR. | Author: wait until final heads of 1082, 754, 1089, (1087) are known, push once (voids pending 256/257 on `357adcd0`, which is acceptable: not yet answered), request two fresh records bound to the new head. |

### 2.2 Open PRs already deferred and VALID (11 of the 17 in M; all stay out of blocking while their head is untouched)

| PR | Repo | Head8 | Class | AH-C2 criterion | Why in M | Resolution | Next action |
|---|---|---|---|---|---|---|---|
| 995, 996, 997, 998 | clinic | `46038b5a` `55c31ce7` `28bc65e8` `3132be74` | SAFE_TO_DEFER | none (IP programme Q-431 P2..P5; no AH-C2 input) | R-OUT (`scripts/ci/`, workflows) | register VALID, `HOLD-AND-MERGE-LATER` | **No push, no rebase, no retarget** (any push voids). Note: unlabeled exact-head APPROVEs on these four become non-counting after 1089 merges; irrelevant while deferred. |
| 706 | marketplace | `a72fc6b6` | SAFE_TO_DEFER | none (red vehicle) | R-NC | register VALID, `NEVER-MERGE-RED-VEHICLE` | none |
| 748 | marketplace | `529ca4d6` | SAFE_TO_DEFER | none | R-NC | register VALID, `HOLD-AND-MERGE-LATER` | none (754 is stacked on it; do not merge 754 into it) |
| 581 | marketplace | `75b2a872` | SAFE_TO_DEFER | none; C05 evidence does not need a file only on this PR (register reason); P5b drop is founder class G | R-NC | register VALID | none |
| 255, 240 | backend-components | `2a1818df` `3761bee9` | SAFE_TO_DEFER | none (red vehicles) | R-NC | register VALID, `NEVER-MERGE-RED-VEHICLE` | none |
| 177 | backend-components | `5844b681` | SAFE_TO_DEFER | none; P5b is founder class G | R-NC | register VALID | none |
| 141 | backend-components | `b49ae253` | SAFE_TO_DEFER | none; MFA-gated flag (founder-only) | R-NC | register VALID | none |

### 2.3 Not in any key repo

| PR | Repo | Head8 | Class | Reason |
|---|---|---|---|---|
| provider-services | (none open) | n/a | NOT_RELEVANT_TO_H0 | no open PR; head `fb755cb0` unmoved |
| workspace 660 (draft) | `kiorly-workspace` | `670fe9b8` | **NOT_RELEVANT_TO_H0** | not a candidate key and `h0-m-blocking.mjs` does not list it; its six paths are `infra/tofu/deploy/**` (none is a Clinic verifier input). Q-794 TEST control-plane snapshot route, "held for release+readback". Workspace head is informational only in the freeze record. UNVERIFIED whether any criterion evidence cites it. |

Also stale: the register still carries an entry for Clinic 1081, now **NOT_OPEN** (merged `375918e6` 20:21Z). It does not block, but r3/r5 state the rule "a register must not carry an entry for a hold that no longer exists", so r7 should remove it.

### 2.4 Counts

| Classification | Count | PRs |
|---|---:|---|
| MUST_LAND_BEFORE_H0 | **1** | clinic 1062 |
| SAFE_TO_DEFER | **16** | blocking-now 5: clinic 1089, 1087, 1086, 1082, marketplace 754; already deferred VALID 11: clinic 995 to 998, marketplace 706, 748, 581, backend-components 255, 240, 177, 141 |
| NOT_RELEVANT_TO_H0 | **1** | workspace 660 (provider-services has no open PR) |
| Total open | 18 | 17 in key repos (all 17 are in M) + 1 workspace |

## 3. The deferral proposal (r7): entries to change, not applied

All entries class `HOLD-AND-MERGE-LATER`; each head is the **final** head of that PR, read with `gh pr view <n> -R <repo> --json headRefOid` on the day, and the owner must not push afterwards. The file's own rules: the entry set must equal `deferred_argument` (extend it), duplicates are exit 2 (so **replace** the 1082 and 754 heads, do not append), and entries for merged holds are removed.

| Change | Entry | Head to bind (today, will move) | Reason text (short) |
|---|---|---|---|
| replace head | clinic#1082 | `28ba730e339c75ad0974a3a0422edf65b1e389f4` (rev10) | Q-881 plan; no criterion input; merge after final verifier run |
| replace head | marketplace#754 | `85403e113e9cdeae11b3ac8cdc51ae0dc844167d` | stacked on 748; held with 748 |
| add | clinic#1089 | `c2382b766f1bdcc64eaef3883443944c20002a8d` | founder single-review gate change; no AH-C2 input; merge after the final verifier run |
| add only if not landed | clinic#1087 | `278f978930e823943ba8d4c85a8b12566bda52b6` | Q-895 test-only closure item; no criterion input |
| remove | clinic#1081 | n/a | merged `375918e6`; hold no longer exists |
| keep | the 10 others | unchanged | no push to those branches |

The register PR is itself a `_docs/separation/` change: it needs two non-author APPROVEs (current gate, risk 3 or higher if r7 reuses 1086 plus entries; 1086's label is risk 2, state the final risk in the request), and it is the **last** `_docs/separation/` PR before H0 apart from 1062's doc. Expected result after r7 and 1062 are on `main`: `DEFERRED totals: ... valid=14 (15 if 1087 is deferred), voided=0, not_open=0` and `M_blocking count: 0`.

## 4. Minimal sequence to blocking=0 and then H0

Parallel start, no waiting between A and B:

| Step | Owner (impl) | Independent reviewer | Action | Gate |
|---|---|---|---|---|
| A. 1062 fix | `claude-kiorly-master` | `claude-independent-reviewer-232`/`-233` successors (two, one a different session; add `kimi` if available) | fix F1, F2 + tests, one normal push, undraft, two exact-head APPROVEs with `review-independence:` | `ci-required` success at the exact head; coordinator `safe-merge.sh --risk 4`; **only code PR that must land** |
| B. freeze deferred branches | owners of 1082, 754, 1089, 1087 | none | stop all pushes and `main` merges into these four | final heads recorded |
| C. 1087 | `claude-kiorly-master` | 257 | exact-head APPROVE then `safe-merge.sh --risk 2`; else it goes into r7 | CLEAN, no new head |
| D. r7 | `claude-kiorly-master` (reuse PR 1086) | 256 and 257 successors (two, non-author) | one push of the section 3 changes plus the Q-913 text already in 1086; request two records bound to the new head | `h0-m-blocking-deferred.test.mjs` and `h0-m-blocking.test.mjs` pass (small `node --test`, use `nice`); coordinator `safe-merge` |
| E. verify | coordinator delegate | n/a | run `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` from a fresh worktree of `origin/main` | exit 0, `M_blocking count: 0` |
| F. H0 | coordinator | named in the F2 ANSWER | `H0_FREEZE_EXECUTION_PLAN_2026-12-31.md` section 8 phases `gate`, `heads`, `c4`, F6 record, `commit`, `verify` | that plan's section 6 preconditions |

Order constraints that matter:
1. **r7 last, after the four heads stop moving.** A push to 1082, 754, 1089 or 1087 after r7 merges voids its entry and puts the PR back in blocking; fixing it needs another register PR (another two reviews).
2. **A merged PR voids the review records of any PR that then merges `main`.** 1062 and r7 touch disjoint files and both are CLEAN, so neither needs to merge `main`; do not merge `main` into either unless GitHub reports DIRTY. 1089 is the exception (hot files), which is a reason to defer it.
3. **1089 changes review-record requirements (CODE-READ review 255):** after it lands one exact-head APPROVE suffices at every risk, every counted record needs `review-independence: SAME_FAMILY_INDEPENDENT | CROSS_FAMILY`, only the claude/deepseek/kimi/cursor pool counts, and existing exact-head APPROVEs **without the label stop counting**. Until the coordinator rules, require two records for risk 3 and 4 and ask every reviewer of 1062, r7 and 1087 to write the label now, so the record counts under both rules.
4. **Land path for 1089 (only if the coordinator rules the policy must be live before H0):** (L1) merge `main` once, resolving the four hot files by keeping both sides; (L2) the new head voids 255/258 and 259/260, request two fresh records at it with the label; (L3) `safe-merge.sh --risk 4` immediately after the APPROVEs; (L4) remove the 1089 line from r7. Cost: two reviews plus a conflict merge, to save at most one review on 1062.
5. This file is a new `_docs/separation/` file pushed straight to `main` (no PR, so it is not in M) and is final once pushed.

Preconditions of the H0 plan outside this set, **not re-verified here** (UNVERIFIED): the four-definitions manifest change (PRs 1077 and 1084 are merged), a recorded waiver for the Clinic `ip-exposure-gate` red (plan section 7, contradiction 2), CI at the Marketplace, provider-services and backend-components heads, and the explicit statement that H0 proceeds with Marketplace `release / release` red (plan section 7 item 7).

## 5. Not determined

- The exact member of the earlier 7 that is not in the live 6 (Marketplace 755 is the likeliest; the live script is the authority).
- Whether C12 evidence will name the Q-881 plan as an input (which would make 1082 must-land): coordinator to state.
- Whether the verifier accepts evidence from a script that is not in the candidate (the 1062 fallback): UNVERIFIED, hence "land".
- Whether review 256/257 or 259/260 have answered since this read (mailbox read at `94725f5cc`).
