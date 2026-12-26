# V22.3 WS-B follow-up — Evidence-reuse measured pilot plan (Clinic `ci-required`, docs only)

**Date:** 27 Dec 2026 (programme date; UTC anchor re-check 26 Dec 2026 20:22–20:27Z). **Author:** DeepSeek, agent `q5-wsb-pilot-plan` (delegated by lead); owner V22.3 WS-B + 4. **Reviewer:** Kimi.
**Revision (rev 2):** 26 Dec 2026 21:02Z, agent `wsb-plan-rev2` (DeepSeek, via lead): folds Kimi's CHANGES_REQUESTED review `_docs/agent-mailbox/20261226T2056Z-kimi-to-claude-coordinator-ANSWER-review-wsb-pilot-plan-be180a7d.md` (section 1, fixes **P-1..P-5**) literally, aligns the **T6** wording and adds the additive Q4 boundary fixture pins in **§13**. No change to the design, trust boundaries, safety invariants, thresholds or T1/T2/T5 target sets. Rev 1 is `be180a7d1` (author DeepSeek `q5-wsb-pilot-plan`).
**Rev 2 cell pins K-1/K-2:** 26 Dec 2026 21:14Z, agent `wsb-plan-k1k2` (DeepSeek, via lead): folds Kimi's binding cell pins **K-1** (§9.1 C-01) and **K-2** (§9.2 S-05) from `_docs/agent-mailbox/20261226T2109Z-kimi-to-deepseek-ANSWER-review-wsb-pilot-plan-rev2-3fbfa61a.md`; no other text, design, thresholds or counts changed.
**Assignment:** Queue 5 item 4 — `_docs/agent-mailbox/20261227T0230Z-claude-coordinator-to-deepseek-QUEUE-standing-work-queue-5.md` (follow-up to Queue 4 item 5).
**Inputs:** `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_DESIGN_2026-12-27.md` + `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` (content commit `44192dbf1b543e18d8c7118c7ff6525459073290`, merged as PR 776 `bf46fe6fd9fb0828bc8702c45f3053f5171f885c`); Kimi B4 review `_docs/agent-mailbox/20261226T1825Z-kimi-to-claude-coordinator-ANSWER-review-b4-evidence-reuse.md` (APPROVE-CONDITIONAL, conditions C1–C3, corrections D-a/D-b); WS G+11 manifest design `_docs/ci-cd/V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md`; WS-A candidate binding `_docs/ci-cd/V223_WS_A_MERGE_CANDIDATE_DESIGN_2026-12-27.md` and `scripts/ci/V223_WS_A_reuse.mjs` (read only).
**Mode:** **docs only** — a pre-registered pilot protocol. The pilot is **not executed here**: nothing built, wired, re-run, deployed or flagged; no workflow, script, gate, branch protection or check-run/status state was changed; no check or status was written. `[skip ci]`.
**Plan-time reference:** Clinic `origin/main` `dbf06f4406436f58bf966a54cdbb29bd1d970091` (fetched 26 Dec 2026 20:27Z), `git 2.54.0 (Apple Git-157)`, `node v24.15.0`; repo `mshall/kiorly-clinic` numeric id `1228186725`.
**Labels:** **MEASURED** = read from GitHub API/git objects or the committed evidence JSON with n and window; **CODE-READ** = committed file at the stated ref; **PRE-REGISTERED** = expected value fixed by this plan before the pilot runs and not to be tuned after seeing results; **ESTIMATE**; **UNVERIFIED**; **NOT MEASURED** = the pilot has not produced it yet.

---

## 0. Answer first

**Pilot in one sentence:** run the WS-B reuse predicate read-only on **one job** (`ci-required` of Clinic workflow `.github/workflows/ci-test.yml`), on **three pre-registered real runs** (PR 701 squash — proof holds; PR 696 two-parent merge — proof holds; PR 760 stale tree — must miss), with the **exact record/lookup keys** of section 4, re-deriving the baseline **70-PR replay** and a **16-case guard matrix**, and **pass only on exact counts with zero false accepts** (section 8). Nothing is wired into `ci-required`, no check/status is created, no savings are claimed.

| Question the queue asks | Answer in this plan |
|---|---|
| Which job? | Clinic `mshall/kiorly-clinic` (`repo.id` 1228186725), workflow `.github/workflows/ci-test.yml` (`workflow_id` 420599979), job/check name **`ci-required`**, event `pull_request`, producer GitHub Actions `app.id` 15368. The evidence is that check run and the tested content is the synthetic `refs/pull/<N>/merge` commit `M_run` the run checked out. No other job is in scope; no new CI job is added. (Section 2) |
| Which real runs? | **3 golden runs:** PR 701 → workflow run `51880368122`, `ci-required` check `160398817753`; PR 696 → run `51863406216`, check `160345908032`; PR 760 → run `51966917387`, check `160677142947`. All three have tested-tree provenance `git-object-api`. (Section 3) |
| Exact keys? | Lookup key = sha256 over 15 identity/content/policy material fields; record schema `kiorly.evidence-reuse.v1` with the full key list of section 4, including Kimi C1 cutoff sub-record, C2 aggregate-script pins, C3 computed tree/corroboration, D-a signed `completed_minus_merged_seconds`, D-b fast-forward parents. (Section 4) |
| Baseline and Current Measurement columns? | Report row below uses the exact nine queue columns. **Baseline** = MEASURED design audit (63/70 heads with `ci-required`, 1/70 landed commits, 8/63 tree-equal, 5/63 eligible with ordering = 7.9%). **Current Measurement** = **NOT MEASURED** yet; pre-registered targets are 3/3 golden, 70/70 replay, 8/8 changed-input misses, 8/8 stale-entry misses, 4/4 cutoff controls, 0 false accepts, strict `REUSABLE` 0/70 while the manifest is absent. (Section 5) |
| Sample size and window? | Golden n=3 (purposive, fixed). Replay n=70 merged PRs (63 evidence-carrying + 7 no-check controls) from the fixed audit window **2026-12-25T17:47:12Z → 2026-12-26T17:35:35Z**. Guard n=16 deterministic mutations; cutoff controls n=4. Optional post-pilot live shadow: first of 7 days or 30 merged PRs. (Section 6) |
| How to measure? | Read-only GET-only protocol: GitHub PR/check-run/run/attempt-jobs/log/git-data endpoints + local `git merge-tree --write-tree`, cutoff-visible check reconstruction per C1, non-circular computed tree per C3, fail closed. (Section 7) |
| Numeric pass threshold? | **PASS = T1 3/3 golden exact AND T2 70/70 replay rows exact (63/63 evidence rows; eligible set exactly {701, 696, 687, 685, 684}) AND T3 8/8 changed-input misses AND T4 8/8 stale-entry misses AND T5 4/4 cutoff controls; false accepts = 0 in every set; T6 zero-false-strict-`REUSABLE` invariant holds (a positive strict count is not required while the manifest is absent).** Counts, not percentages or rounded rates. (Section 8) |
| Failure cases? | **Changed input must miss** C-01..C-08 (base move/stale tree PR 760, head change, tested/landed tree mutation, base identity, producer key-hit rejection, policy pins, absent manifest) and **stale entry must miss** S-01..S-08 (forged/stale stored records, tampered or re-digested fields, old head, old policy, pending-at-cutoff rerun, real late check PR 703). (Section 9) |

**Report row (exact queue columns):**

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current Measurement | Evidence | Remaining Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 WS-B evidence-reuse measured pilot plan (Queue 5 item 4) | `mshall/kiorly-clinic` | DeepSeek (via lead; agent `q5-wsb-pilot-plan`) | Kimi | PLANNED (pilot protocol pre-registered; not executed; nothing built or wired) | MEASURED design audit (window 25 Dec 17:47:12Z → 26 Dec 17:35:35Z, n=70): `ci-required` success on 63/70 heads; landed commits carrying `ci-required` 1/70 (PR 703, +258 s late); `T_tested == T_landed` 8/63; eligible with ordering 5/63 = 7.9% (PR 701, 696, 687, 685, 684); late checks {766, 764, 703}; 7/70 no check (skip token); no reuse field, proof or record exists in `exact-head-gate.mjs` / `safe-merge*` | NOT MEASURED — pre-registered pilot targets: golden 3/3 exact proof-core verdict (2 hold: PR 701, 696; 1 miss: PR 760 `STALE_TREE`); replay 70/70 rows, 63/63 evidence rows match baseline, eligible set exactly {701, 696, 687, 685, 684}; changed-input guard 8/8 miss; stale-entry guard 8/8 miss; cutoff controls 4/4; false accepts 0; strict `REUSABLE` 0/70 while WS G+11 manifest absent (`POLICY_MISSING`), and never any strict `REUSABLE` outside the proof-eligible set once manifest exists | This note (plan); MEASURED anchors from `V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` + design doc; plan-time read-only re-check 26 Dec 20:24–20:27Z (PR/check/run/git-API fields, local merge-tree); Kimi B4 review `20261226T1825Z` | WS G+11 expected-check manifest and aggregate-script closure pins do not exist on `origin/main` (`scripts/ci/expected-checks.json` absent, CODE-READ `dbf06f44`) → strict `REUSABLE` is impossible/fail-closed; Phase-2 pure verifier + read-only pilot runner not built (code, risk 3, two reviewers bound to SHA); append-only store owner/format unassigned; coordinator policy ruling on `B_run == P` default from Kimi Q2 |

**Not claimed:** no saving (runner minutes, wall time, cost or queue), no test-adequacy or flakiness claim, no gate change, no “main is verified” claim. The pilot can at most show that the content proof is computable, reproducible and correctly rejects the pre-registered failure cases. A green run stays statistical evidence.

---

## 1. Scope, non-goals, and reviewer conditions adopted

**In scope (this note):** the measured pilot protocol only — job, real runs, keys, measurement procedure, sample/window, pass threshold, failure cases, preconditions for later execution.

**Out of scope / not done:** any wiring into `ci-required` or any workflow; any change to `exact-head-gate.mjs`, `safe-merge.sh`, `safe-merge-lib.mjs`, `ci-test.yml`, `ci-required-aggregate.mjs`, branch protection or settings; any verifier or observer code (a later code PR is risk 3, two reviewers bound to its SHA); any check-run/status creation, edit, re-run or dispatch; any ledger branch; any deploy/flag/spend; Phase-3 re-run skipping (separate risk-4 founder/coordinator decision after the manifest exists and a measured window is reviewed). WS-A `V223_WS_A_reuse.mjs` is prior art read only and is neither imported nor changed.

**Kimi B4 conditions are binding on the pilot key contract and procedure** (`20261226T1825Z`, review of `44192dbf1`/PR 776):

| Condition | How this plan adopts it |
|---|---|
| C1 — cutoff-visible check-run state reconstruction | Section 7 step 4 + `proof.cutoff.*` keys: include only check runs with `started_at <= decided_at`; effective state is completed only when `completed_at != null && completed_at <= decided_at`, otherwise pending with `completed_at=null` (later outcome ignored); order key `(effective_completed_at ?? +Infinity, started_at, id)` (ascending-last; larger `id` wins ties); outcome precedence of §7 Step 4 (P-2): `PENDING_CHECK` on a selected pending winner precedes any `LATE_CHECK` consideration, and `LATE_CHECK` is emitted only when `runs` is empty and a post-cutoff run on `H` is a completed success at observation time; fixtures G-01..G-04 (section 9.3), including `completed_at == decided_at` accepted and a rerun started after merge ignored. |
| C2 — YAML blob pins alone do not pin executed aggregate code | Section 4 policy keys include `policy.trusted_script_blob_shas` for the aggregate/gate script closure actually executed by `ci-required` (`scripts/ci/ci-required-aggregate.mjs`, `scripts/ci/*.test.mjs` and helper imports), in addition to workflow blobs; absent/incomplete pins → `POLICY_MISSING`/`POLICY_MISMATCH`. |
| C3 — no circular derived-tree fallback | Section 4 + step 6: primary tested tree is **computed** `T_computed = git merge-tree --write-tree B_run H` from durable commits; GitHub `git/commits/<M_run>` tree/parents is corroboration only (`tested.object_corroborated` true/false); both log lines (`Uses:` SHA and `ci-required` `git log -1 --format=%H` output) must be present and equal, else `UNVERIFIABLE`; `proof.merge_equals_tested` is not used as a synthetic true. |
| D-a — sign of ordering delta | Section 4 + step 8 use `proof.completed_minus_merged_seconds = Date(check.completed_at) − Date(landed.merged_at)`; late iff **> 0**. PR 766 = +1280 s, PR 764 = +1077 s, PR 703 = +258 s. The baseline JSON field `merge_after_ci_seconds` is the negative of this (`merged_at − completed_at`); its negative values mark the late rows. |
| D-b — fast-forward parent shape | For `landed.method = fast-forward` (`L == H`), `landed.parent_shas = parent_shas(H)` (may be 0, 1 or 2 parents); `proof.merge_tree_sha = null`, `proof.merge_equals_landed = true` with basis `FF_IDENTITY`; `merge-tree(parents[0], H)` is not called on a multi-parent H. PR 703 (L == H, single parent `b9f05229`) uses this rule in the guard set. |
| Q2 — base identity policy recommendation | The pilot adopts Kimi's recommendation as the **strict default**: `B_run == P` is required (`proof.b_run_equals_p`), a moved base is `NOT_REUSABLE: BASE_MOVED` even if the computed trees coincide; `content_only_holds` is recorded as a diagnostic only. C-05 tests it. The coordinator may overrule (then C-05 becomes a diagnostic-only accept); no other clause changes. |
| Q3 — suite vs attempt | `check.check_suite_id` equality with the run is necessary; the check run is bound to `workflow.run_attempt` by `GET /repos/mshall/kiorly-clinic/actions/runs/<run_id>/attempts/<attempt>/jobs` and requiring a job whose `id == check.check_run_id` (`path .github/workflows/ci-test.yml`, job name `ci-required`, conclusion `success`), `proof.attempt_job_correlated = true`. Not suite alone. |
| Q5 — sequencing and store | Pilot is read-only measurement / audit only; never gates, never writes a check/status, never fails a merge. The append-only store is not created here and its owner is unassigned; a dedicated branch with single writer identity and digest chain is the later default, not bot commits on `main`. |

**Manifest status at plan time (CODE-READ):** `scripts/ci/expected-checks.json` does not exist on `origin/main` `dbf06f44`; the WS G+11 manifest exists only as design. Therefore, under the design (clause 2 / section 4.4), **no strict `REUSABLE` verdict can be issued today**; strict evaluation is `NOT_REUSABLE` for every row and reuse stays an audit signal only. The pilot separates the measurable **proof-core** (shape, tested content, tree equality, ordering, base identity) from the **strict verdict** (adds producer and policy binding). The proof-core is what T1–T5 score; T6 is the strict-mode invariant — zero false strict `REUSABLE` is mandatory for PASS, while a strict `REUSABLE` count > 0 is not required while the manifest is absent.

---

## 2. Which job — the one evidence unit

| Property | Value at plan time (MEASURED `dbf06f44` / API 26 Dec 2026 20:24–20:27Z unless CODE-READ) |
|---|---|
| Repository | `mshall/kiorly-clinic`, numeric `repo.id` **1228186725**, default branch `main` |
| Workflow | `.github/workflows/ci-test.yml` — name `CI test`, `workflow_id` **420599979** |
| Trigger for the evidence | `pull_request` (branches [main], types opened/synchronize/reopened). No `push` trigger; a manual `workflow_dispatch` main record is not in this pilot. |
| Job / required check | job id **`ci-required`**, check name **`ci-required`**, `runs-on ubuntu-latest`, `needs: [changes, ci_test]`, `if: always()`, timeout 3 min |
| Producer | GitHub Actions app `app.id` **15368**, `app.slug` `github-actions` (values read from the check-run object) |
| What it proves | `ci-required` is the aggregate verdict over `changes` and the reusable `.github/workflows/ci-test-reusable.yml` jobs (static, integration 1–4/4, money coverage, e2e and its `CI test` inner aggregate). It runs `node --test "scripts/ci/*.test.mjs"` and `node scripts/ci/ci-required-aggregate.mjs` from the checked-out tree. |
| Tested content | The synthetic merge commit `M_run` = `refs/pull/<N>/merge` that the `pull_request` run checked out (`GITHUB_SHA` of the run); parents `[B_run, H]`. It is fetched from the run's own logs and cross-checked against GitHub git objects; the check run's `head_sha` is only the PR head `H`. |
| Boundary of the pilot | Only the `ci-required` check run on `H` from the trusted workflow path is evidence. Sub-jobs (`changes`, `CI test / …`), local CI commit statuses (`kiorly-local-ci/*`), PR comments, artifacts, mailbox records and self-reported JSON are **not** evidence. No new job is added; `ci-required` and every workflow stay byte-identical. |

Why `ci-required`: it is the exact check the existing head gate consumes (`scripts/ci/exact-head-gate.mjs`, CODE-READ at `dbf06f44`) and the check the expected-check manifest is designed to name. Reusing a sub-job's evidence would be a different, weaker unit and is excluded. In the pilot the measurement is an **offline, read-only local procedure** (no CI job); if Phase 2 later adds a post-merge observer it is observer-only and must not be `ci-required` or any required check.

---

## 3. Which real runs to compare (three, fixed)

**Selection rule (PRE-REGISTERED):** three slots from the fixed audit window, all with `tested_tree_source = git-object-api` (no derived-tree fallback in the compare set): one **eligible squash** exercising the `head tree != tested tree` branch, one **eligible two-parent merge** exercising the `[P, H]` landing shape, and one **stale-tree rejection**. Late-check and missing-check behaviour is covered by the 70-PR replay and the guard/cutoff sets, not by a fourth golden run. No slot may be swapped after seeing pilot output.

| Slot | PR | Merged at (UTC) | Landing | Workflow run | `ci-required` check run | Check started → completed (UTC) | `completed − merged` (s) | Expected proof-core (PRE-REGISTERED) |
|---|---|---|---|---|---|---|---|---|
| **P1** | 701 | 2026-12-26T01:58:52Z | single-parent (squash) | [51880368122](https://github.com/mshall/kiorly-clinic/actions/runs/51880368122) | [160398817753](https://github.com/mshall/kiorly-clinic/actions/runs/51880368122/job/160398817753), suite 140232361494 | 01:57:29 → 01:57:37 | **−75** (green before merge) | `PILOT_CORE_HOLDS`; reasons `[]` |
| **P2** | 696 | 2026-12-26T00:05:20Z | two-parent merge | [51863406216](https://github.com/mshall/kiorly-clinic/actions/runs/51863406216) | [160345908032](https://github.com/mshall/kiorly-clinic/actions/runs/51863406216/job/160345908032), suite 140183835846 | 2026-12-25T23:27:30Z → 23:27:34Z | **−2266** (green before merge) | `PILOT_CORE_HOLDS`; reasons `[]` |
| **P3** | 760 | 2026-12-26T15:31:17Z | single-parent (squash) | [51966917387](https://github.com/mshall/kiorly-clinic/actions/runs/51966917387) | [160677142947](https://github.com/mshall/kiorly-clinic/actions/runs/51966917387/job/160677142947), suite 140480841930 | 15:29:25 → 15:29:41 | **−96** (green before merge; ordering passes) | `PILOT_CORE_FAILS`; primary reason **`STALE_TREE`** |

All three workflow runs: `event=pull_request`, `path=.github/workflows/ci-test.yml`, `workflow_id=420599979`, `run_attempt=1`, `conclusion=success`, `pull_requests=[]` (so base/merge SHA is not in the run object); all three checks: `app.id=15368`, `conclusion=success`. `repo.id` 1228186725 for all.

**Commit and tree facts (MEASURED; plan-time re-check: GitHub API + local `git 2.54.0`; all three landed commits verified ancestors of `origin/main` `dbf06f44`):**

| Slot / PR | Head `H` | Head tree | Tested merge `M_run` (parents) | `B_run` | `P` | Landed `L` | `T_tested = T_computed` | `T_landed` | `T_merge(P,H)` | Tree / shape result |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 / 701 | `ed683facbc77e2c85fee10bdf581e35ab2989de0` | `bce8ebecf717c2982bec7de2f3048be0ea25a5a9` | `9e07c54dcec53dd6c0ea5d65bd39a73969d23603` (`[e845f113…, ed683fac…]`) | `e845f1135db663580aea49498185dc21bd5a7044` | `e845f1135db663580aea49498185dc21bd5a7044` | `2cd64c64e51749781445470d817cccc1e24e5152` (parent `[e845f113…]`) | `d4122b58db4651b374649be39597b262ae927ae3` | `d4122b58db4651b374649be39597b262ae927ae3` | `d4122b58…` = landed | **holds.** Head tree ≠ tested tree; base unmoved; `merge-tree(P,H)=T_landed`; `T_computed=T_landed`. |
| P2 / 696 | `e33dbbf45621046dd75d8b0f19ebee9eeec970a7` | `f0acd2f3f90e94ee46ef0e81a0948edb2082b689` | `fa61ca9732fae7ea8af7704dfd53741c3d350d11` (`[715c1c03…, e33dbbf4…]`) | `715c1c038aede6930a6cd76a0adb5bf76bd31af4` | `715c1c038aede6930a6cd76a0adb5bf76bd31af4` | `8f7a9d280c3e586ed100fa052f62577d607143e5` (parents `[715c1c03…, e33dbbf4…]`) | `f0acd2f3f90e94ee46ef0e81a0948edb2082b689` | `f0acd2f3f90e94ee46ef0e81a0948edb2082b689` | `f0acd2f3…` = landed | **holds.** Parents exactly `[P,H]`; base unmoved; all three trees equal. |
| P3 / 760 | `3d5e95268e7da8a43731b815895b52b5bbb56694` | `c4f0b188f7b110677c1b3e558491fb144a32b577` | `a7400be676b44d72260f2141224dcdedb3218662` (`[f8bd0dd1…, 3d5e9526…]`) | `f8bd0dd1f9331e37649f75979762d113745d96a9` | `f8ff1834c31ae534215eb240e48fa1808d9a5362` | `a4c6c22686815f26dcf43418d23a5e628816f1cd` (parent `[f8ff1834…]`) | `c4f0b188f7b110677c1b3e558491fb144a32b577` | `c5a0c82877fa973f46e56d70963b3605e54c27c6` | `c5a0c828…` = landed | **miss.** `B_run != P` (base moved); `T_tested c4f0b188… != T_landed c5a0c828…` → `STALE_TREE`; `merge-tree(P,H)` still equals landed. |

**Per-run baseline (today's head gate) vs expected pilot result:**

| Slot | Today's `exact-head-gate` view on `H` | `ci-required` on landed `L` | Reuse record today | Expected proof-core |
|---|---|---|---|---|
| P1 / 701 | completed success on `H`, app 15368, not late → gate passes | none (`landed_check_names: []`) | none (0 reuse fields/proofs exist) | HOLDS; strict today `NOT_REUSABLE` (`POLICY_MISSING`) |
| P2 / 696 | completed success on `H`, app 15368, not late → gate passes | none (`ip-exposure-gate` only) | none | HOLDS; strict today `NOT_REUSABLE` (`POLICY_MISSING`) |
| P3 / 760 | completed success on `H`, app 15368, not late → gate passes | none (`ip-exposure-gate` only) | none | FAILS `STALE_TREE`; strict today `NOT_REUSABLE` (`POLICY_MISSING` + `STALE_TREE`) |

Baseline therefore accepts **3/3** at the head gate, while the reuse proof holds for **2/3**; the third (PR 760) is the F1/F6 benefit: the old gate cannot see that the landed bytes differ from the tested bytes.

Plan-time check: `node scripts/ci/exact-head-gate.mjs <PR>` (read-only `gh` calls; no merge, no write) returned `exact-head-gate OK` for PR 701, 696 and 760 (exit 0 each) at the plan-time pin — MEASURED baseline confirmation.

**Real anchor rows outside the three compare slots (MEASURED baseline; used by replay/guard only):**

| PR | Kind | Workflow run | `ci-required` check run | Completed − merged (s) | Expected proof-core classification |
|---|---|---|---|---|---|
| 703 | `fast-forward` (`L == H`; D-b) | 51893419452 | 160442702625 | **+258** | `FAILS: LATE_CHECK` (trees equal; merged 04:01:57Z, check completed 04:06:15Z) |
| 766 | two-parent merge | 51976971645 | 160712065813 | **+1280** | `FAILS: LATE_CHECK` (trees equal; merged 16:41:35Z, completed 17:02:55Z) |
| 764 | two-parent merge | 51976845114 | 160710058686 | **+1077** | `FAILS: LATE_CHECK` (trees equal; merged 16:40:33Z, completed 16:58:30Z) |
| 770, 769, 767, 765, 763, 714, 686 | 6 two-parent merges + 1 squash | — | none | n/a | `FAILS: MISSING_CHECK` (head carries a skip token; 7/70 heads without `ci-required`) |

PR 703 details: `H = L = 6a56b6a4681f7c267bbc6190bce91f65f81af763`, parents `[b9f05229f3901edd21240a2246708222a1331c47]`; `M_run = 0dc4612110361db5f470ba11a338869027513b92` parents `[b9f05229…, 6a56b6a4…]`; tree `4acc62881019617d9021badbe18d4484ea6dc477` for all of tested/landed. Its check started 04:06:11Z, **after** `merged_at` 04:01:57Z → no qualifying evidence at cutoff (`LATE_CHECK`).

---

## 4. Exact keys

### 4.1 Lookup key (index; equality is necessary, never sufficient)

`lookup_key = "sha256:" + hex(sha256(UTF8(canonicalJson(material))))`, where `canonicalJson` is RFC 8259 JSON with object keys sorted lexicographically (ASCII order) at every level and no insignificant whitespace; missing material field → no key, `UNVERIFIABLE`. **Material fields (15, exact names):**

`schema`, `repo.id`, `pull_request.number`, `head_sha`, `check.check_run_id`, `workflow.run_id`, `workflow.run_attempt`, `tested.commit_sha`, `tested.tree_sha`, `proof.base_at_run`, `proof.landing_parent`, `landed.commit_sha`, `landed.tree_sha`, `policy.expected_check_manifest_digest`, `policy.policy_version`.

**Presence and null policy values (P-5).** Presence means own-property presence (`Object.hasOwn` / `in`), never truthiness. For `policy.expected_check_manifest_digest` and `policy.policy_version`, `null` is a valid explicit material value and serializes as JSON `null`; only an absent own key (or `undefined` before JSON serialization) makes the key `UNVERIFIABLE`. For every other material field the §4.2 type rule applies.

**Nested projection and canonical bytes (P-5).** `material` is the **nested** projection of the 15 paths (so `repo.id` becomes `{"repo":{"id":...}}` and `proof.base_at_run` becomes `{"proof":{"base_at_run":...}}`), serialized as UTF-8 JSON with object keys sorted lexicographically (ASCII order) at every level and no whitespace (`JSON.stringify` with a recursive sorted-key normalizer) — never flat dotted keys such as `{"repo.id":...}`.

**Golden test vector (PRE-REGISTERED; P-5).** Computed in Python `hashlib`/`json.dumps(sort_keys=True, separators=(',',':'))` and re-checked with Node `JSON.stringify` of a recursively key-sorted object (identical UTF-8 bytes, 674 bytes; key names at each level are pure ASCII so Node/Python sort order is identical). The placeholder tree strings `1`×40 and `2`×40 are synthetic test values, not PR trees; policy values are intentionally `null`. Phase 2 must assert this exact vector in the verifier's unit tests:

```
material (nested, 15 fields; policy values intentionally null):
{"check":{"check_run_id":160398817753},"head_sha":"ed683facbc77e2c85fee10bdf581e35ab2989de0","landed":{"commit_sha":"2cd64c64e51749781445470d817cccc1e24e5152","tree_sha":"2222222222222222222222222222222222222222"},"policy":{"expected_check_manifest_digest":null,"policy_version":null},"proof":{"base_at_run":"e845f1135db663580aea49498185dc21bd5a7044","landing_parent":"e845f1135db663580aea49498185dc21bd5a7044"},"pull_request":{"number":701},"repo":{"id":1228186725},"schema":"kiorly.evidence-reuse.v1","tested":{"commit_sha":"9e07c54dcec53dd6c0ea5d65bd39a73969d23603","tree_sha":"1111111111111111111111111111111111111111"},"workflow":{"run_attempt":1,"run_id":51880368122}}
canonicalJson (exact UTF-8 bytes above) → lookup_key =
sha256:912223e3295cea5a6370c6af1768458fe7e42ce7237e3c8065834e03edc24eea
```

A stored record found under a different key is a **miss**. A key hit never grants reuse: every clause is re-derived from live GitHub objects and git objects; any field or digest disagreement with re-derivation is `RECORD_MISMATCH` and a miss. For a key hit, live re-derived material equality against the record's own live objects is part of that check: a stored `tested.tree_sha` that differs from live `T_computed` (or a stored `landed.tree_sha` that differs from live `T_landed`) is `RECORD_MISMATCH` even when the stored `record.digest` is self-consistent with the tampered body (the exact intent of S-04; P-4). `policy.expected_check_manifest_digest` and `policy.policy_version` are `null` while the manifest is absent — valid explicit material values (see Presence above), not missing fields; the strict verdict is then `NOT_REUSABLE: POLICY_MISSING`, so a null-policy record can never be `REUSABLE`.

### 4.2 Record key contract — `kiorly.evidence-reuse.v1` (all keys required; missing or malformed → reject, never a default)

**Identity & head**

| Key | Type | Rule / source |
|---|---|---|
| `schema` | string | exactly `"kiorly.evidence-reuse.v1"`; unknown → `UNKNOWN_SCHEMA` |
| `kind` | string | exactly `"derived-audit-record"` |
| `repo.id` | integer | GitHub numeric id (`1228186725` here); must equal pinned repo id |
| `repo.full_name` | string | `"mshall/kiorly-clinic"`; must equal pinned repo |
| `pull_request.number` | integer | PR number |
| `head_sha` | 40-hex | `H` = PR `head.sha`; equals `check.head_sha`, `workflow.head_sha` |
| `head_tree_sha` | 40-hex | `git rev-parse H^{tree}`; context only — never used for the proof (P1 shows head tree ≠ tested tree) |

**Check run (cutoff winner) & workflow run**

| Key | Type | Rule / source |
|---|---|---|
| `check.name` | string | exactly `"ci-required"` (expected-check name from the manifest) |
| `check.check_run_id` | integer | check-run object `id` (index; re-derived at cutoff) |
| `check.check_suite_id` | integer | check-run object `check_suite.id`; equals `workflow.check_suite_id` |
| `check.app_id` | integer | check-run `.app.id`; must be `15368` |
| `check.app_slug` | string | check-run `.app.slug`; must be `"github-actions"` |
| `check.head_sha` | 40-hex | must equal `H` |
| `check.status` | string | must be `"completed"` |
| `check.conclusion` | string | must be `"success"` |
| `check.started_at` | ISO-8601 UTC | feeds cutoff inclusion (C1) |
| `check.completed_at` | ISO-8601 UTC | feeds `proof.completed_minus_merged_seconds` and cutoff state |
| `workflow.run_id` | integer | from `check.details_url` `/actions/runs/<run_id>/job/<job_id>` / check suite |
| `workflow.run_attempt` | integer | `actions/runs/<run_id>` `.run_attempt` |
| `workflow.workflow_id` | integer | `420599979` (trusted workflow path validated via manifest) |
| `workflow.path` | string | must equal trusted workflow path `.github/workflows/ci-test.yml` |
| `workflow.event` | string | must equal `"pull_request"` |
| `workflow.head_sha` | 40-hex | must equal `H` |
| `workflow.status` | string | must equal `"completed"` |
| `workflow.conclusion` | string | must equal `"success"` |
| `workflow.created_at` | ISO-8601 UTC | ordering field (C1) |
| `workflow.check_suite_id` | integer | must equal `check.check_suite_id` |
| `workflow.job_id` | integer | job id in `GET /repos/mshall/kiorly-clinic/actions/runs/<run_id>/attempts/<run_attempt>/jobs`; must equal `check.check_run_id` (Q3) |
| `workflow.job_name` | string | job `name`, must be `"ci-required"` |
| `workflow.job_status` | string | must be `"completed"` |
| `workflow.job_conclusion` | string | must be `"success"` |

**Policy / producer trust anchor (WS G+11 + C2; all `null` until the manifest exists)**

| Key | Type | Rule / source |
|---|---|---|
| `policy.expected_check_manifest_digest` | 64-hex sha256 or null | digest of the canonical expected-check manifest loaded from the trusted base snapshot; must equal the live manifest digest |
| `policy.policy_version` | integer or null | manifest `policyVersion`; stale/different value → `POLICY_MISMATCH` |
| `policy.trusted_base_sha` | 40-hex or null | trusted base commit the manifest was read from; `L` must be reachable from it |
| `policy.required_check_name` | string | `"ci-required"` from the manifest |
| `policy.trusted_workflow_blob_shas` | object path→40-hex or null | at minimum `.github/workflows/ci-test.yml` and `.github/workflows/ci-test-reusable.yml`: blob at trusted base vs blob at tested tree must match |
| `policy.trusted_script_blob_shas` | object path→40-hex or null | **C2:** blob pins for the aggregate/gate script closure executed by `ci-required` from the checked-out tree: at minimum `scripts/ci/ci-required-aggregate.mjs`, every `scripts/ci/*.test.mjs` run by it, and their relative-import helpers (`git rev-parse <tree>:<path>`); empty/missing/partial closure → `POLICY_MISSING` |

**Tested content (C3 non-circular)**

| Key | Type | Rule / source |
|---|---|---|
| `tested.ref` | string | `"refs/pull/<N>/merge"` |
| `tested.log_uses_sha` | 40-hex or null | from the run log line `Uses: mshall/kiorly-clinic/.github/workflows/ci-test-reusable.yml@refs/pull/<N>/merge (<sha>)` (reusable-workflow job) |
| `tested.log_head_sha` | 40-hex or null | from the `ci-required` job log: `HEAD is now at <abbrev> Merge <H> into <B_run>` and the output line after `[command]/usr/bin/git log -1 --format=%H`; full SHA required |
| `tested.commit_sha` | 40-hex | `M_run`; both log SHAs must be present, full 40-hex and equal to each other and to this value, else `UNVERIFIABLE` |
| `tested.parent_shas` | array | exactly `[B_run, H]` (B_run parsed from the merge message; second must equal `H`) |
| `tested.tree_sha` | 40-hex | **primary `T_tested = T_computed`** = first line of `git merge-tree --write-tree B_run H` (exit 0) |
| `tested.tree_source` | string | fixed `"local-merge-tree-from-durable-commits"` in the pilot (C3) |
| `tested.object_tree_sha` | 40-hex or null | `tree.sha` from `GET /repos/mshall/kiorly-clinic/git/commits/<M_run>` when served; null when unavailable |
| `tested.object_parent_shas` | array or null | `parents[].sha` from the same API object; null when unavailable |
| `tested.object_tree_equals_computed` | boolean | true iff object served and `object_tree_sha == tested.tree_sha` |
| `tested.object_parents_equal` | boolean | true iff object served and `object_parent_shas == [B_run, H]` |
| `tested.object_corroborated` | boolean | both of the previous two; `false` is recorded explicitly (never a synthetic true); `proof.merge_equals_tested` is not carried |

**Landing and proof**

| Key | Type | Rule / source |
|---|---|---|
| `landed.method` | enum | `fast-forward` (`L == H`) \| `single-parent` (`L != H`, exactly one parent `P`) \| `two-parent-merge` (parents exactly `[P, H]`); else `UNSUPPORTED_SHAPE` |
| `landed.commit_sha` | 40-hex | `L = PR.merge_commit_sha`; must be reachable from trusted base snapshot |
| `landed.tree_sha` | 40-hex | `T_landed = git rev-parse L^{tree}` |
| `landed.parent_shas` | array | `[P]` for single-parent; `[P, H]` for two-parent; **for fast-forward `parent_shas(H)`** (D-b) |
| `landed.merged_at` | ISO-8601 UTC | `decided_at` = PR `merged_at` |
| `landed.reachable_from_trusted_base` | boolean | `git merge-base --is-ancestor L <trusted base snapshot>` |
| `landed.pr_merge_commit_matches` | boolean | `L == PR.merge_commit_sha` |
| `proof.base_at_run` | 40-hex | `B_run` |
| `proof.landing_parent` | 40-hex | `P` (first parent of `L`; for fast-forward `P` = first parent of `H`) |
| `proof.base_moved` | boolean | `B_run != P` |
| `proof.b_run_equals_p` | boolean | required true in strict default (Q2); false → `BASE_MOVED`; `content_only_holds` is a separate diagnostic key in the pilot row, not a path to `REUSABLE` |
| `proof.merge_tree_sha` | 40-hex or null | `git merge-tree --write-tree P H` first line; **null for fast-forward** (D-b) |
| `proof.merge_equals_landed` | boolean | `merge_tree_sha == T_landed`; for fast-forward `true` by identity |
| `proof.merge_equals_landed_basis` | enum | `"merge-tree"` \| `"FF_IDENTITY"` (D-b) |
| `proof.tested_equals_landed` | boolean | `T_computed == T_landed`; false → `STALE_TREE` |
| `proof.completed_minus_merged_seconds` | integer | `Date(check.completed_at) − Date(landed.merged_at)`; > 0 is the D-a late-ordering diagnostic. It does not by itself emit `LATE_CHECK`: the `LATE_CHECK` reason is decided only by the Step 4 rule 5 case (`runs` empty + a `ci-required` run on `H` with `started_at > decided_at` that is a completed success at observation time; P-2) |
| `proof.late_check` | boolean | `completed_minus_merged_seconds > 0` (D-a diagnostic; does not override the Step 4 cutoff-winner precedence, P-2) |
| `proof.attempt_job_correlated` | boolean | job `id == check.check_run_id` in the run attempt's jobs list (Q3) |
| `proof.verdict` | enum | `REUSABLE` \| `NOT_REUSABLE`; `REUSABLE` only when every clause incl. producer and policy passes (strict evaluation order, §8.1) |
| `proof.primary_reason_code` | string or null | first failed clause in the **strict** evaluation order pinned in §8.1 (= `pilot.observed_strict_primary_reason`); null for `REUSABLE`. The proof-core primary is reported separately as `pilot.observed_core_primary_reason` |
| `proof.reason_codes` | array of strings | all failed clauses, from the vocabulary in section 8.1 (strict evaluation includes every independent core failure) |
| `proof.verified_at` | ISO-8601 UTC | measurement time |
| `proof.verifier_version` | string | non-empty |
| `proof.git_version` | string | `git --version` output |

**Cutoff sub-record (C1; under `proof.cutoff`) and record integrity**

| Key | Type | Rule |
|---|---|---|
| `proof.cutoff.decided_at` | ISO-8601 UTC | equals `landed.merged_at` |
| `proof.cutoff.runs` | array of objects | every `ci-required` check run on `H` with `started_at <= decided_at`, "now" as at `decided_at`, **deduplicated by `id`** (a check-run `id` appearing on two pagination pages counts once; §13 A-04); each object has exactly `id` (int), `started_at` (ISO), `effective_completed_at` (ISO or null), `effective_status` (`completed` or `in_progress`), `effective_conclusion` (string or null) |
| `proof.cutoff.runs[].id` | integer | check-run id |
| `proof.cutoff.runs[].started_at` | ISO-8601 UTC | copied from check run; null → `UNVERIFIABLE` |
| `proof.cutoff.runs[].effective_completed_at` | ISO or null | the run's `completed_at` iff non-null and `<= decided_at`; else `null` |
| `proof.cutoff.runs[].effective_status` | enum | `"completed"` iff effective_completed_at non-null; else `"in_progress"` |
| `proof.cutoff.runs[].effective_conclusion` | string or null | the run's conclusion only when effectively completed; else `null` (a later success/failure is never credited) |
| `proof.cutoff.winner_check_run_id` | integer or null | last of `runs` sorted ascending by `(effective_completed_at ?? +Infinity, started_at, id)` (ascending-last: larger `id` wins an otherwise equal tie); null when `runs` empty |
| `proof.cutoff.excluded_post_cutoff_check_run_ids` | array of integers | check runs on `H` named `ci-required` with `started_at > decided_at`; ignored for the cutoff |
| `record.derived` | boolean | exactly `true` |
| `record.is_check` | boolean | exactly `false` |
| `record.digest` | 64-hex sha256 | sha256 of canonical JSON of the whole record without `record.digest`; integrity/index only, **not** a signature and never a trust anchor |

### 4.3 Pilot measurement-row keys (results file only; not part of the `kiorly.evidence-reuse.v1` record)

`pilot.slot` (string: `P1..P3`, `R-<pr>` replay, `C-01..C-08`, `S-01..S-08`, `G-01..G-04`, `A-01..A-05` addendum fixtures of §13), `pilot.lookup_key`, `pilot.expected_core_verdict`, `pilot.expected_core_primary_reason`, `pilot.observed_core_verdict` (`PILOT_CORE_HOLDS` \| `PILOT_CORE_FAILS`), `pilot.observed_core_primary_reason`, `pilot.observed_core_reason_codes`, `pilot.core_match` (boolean), `pilot.content_only_holds` (boolean diagnostic; computed trees equal, with `proof.base_moved` recorded), `pilot.expected_strict_verdict`, `pilot.expected_strict_primary_reason`, `pilot.observed_strict_verdict`, `pilot.observed_strict_primary_reason` (**new, P-3**: first failed clause in the pinned strict evaluation order of §8.1; equals `proof.primary_reason_code`; null when `REUSABLE`), `pilot.observed_strict_reason_codes`, `pilot.strict_match` (boolean: observed strict verdict and `pilot.observed_strict_primary_reason` equal the pre-registered strict expectation), `pilot.captured_at_utc`, `pilot.main_pin_sha`.

The pilot's results are a **derived audit measurement**: never named `ci-required`, never posted to `/check-runs` or `/statuses`.

---

## 5. Baseline and Current Measurement columns

**Column semantics (PRE-REGISTERED):** *Baseline* is the already-measured pre-reuse state from the design audit (70 merged PRs, window 25 Dec 17:47:12Z → 26 Dec 17:35:35Z; re-verified anchors at plan time). *Current Measurement* is filled **only** by executing the pilot; this plan does not fill it with estimates. The row in section 0 is the report row; the table below states exactly what each column means per metric.

| Metric | Baseline — MEASURED (design evidence JSON; window above) | Current Measurement — PRE-REGISTERED pilot target (NOT MEASURED yet) |
|---|---|---|
| Golden real runs (n=3) | Head gate green 3/3 on `H`; no reuse record exists; landed commits carry `ci-required` 0/3 | 3/3 exact proof-core: P1, P2 `PILOT_CORE_HOLDS`; P3 `PILOT_CORE_FAILS` primary `STALE_TREE`; strict today 3/3 `NOT_REUSABLE` incl. `POLICY_MISSING` |
| `ci-required` on PR heads | 63/70 completed success (7/70 none) | Replay re-derives 63/70 present, 7/70 `MISSING_CHECK` (exact 7 IDs) |
| `ci-required` on landed commits | 1/70 (PR 703, L == H, +258 s late) | Same 1/70 by re-derivation; not evidence of transfer |
| `T_tested == T_landed` | 8/63: {766, 764, 703, 701, 696, 687, 685, 684} | Exact set of 8/63; `tested_equals_landed` matches row-by-row 63/63 |
| `merge-tree(P,H) == T_landed` | 63/63 evidence-carrying | 63/63 (or `FF_IDENTITY` per D-b); any mismatch recorded as failure |
| Base moved `B_run != P` | 55/63 moved; 0/55 tree-equal | Exact set of 55/63; C-05 covers moved-base-same-tree: default `BASE_MOVED` |
| Eligible with ordering (proof holds) | **5/63 = 7.9%**: {701, 696, 687, 685, 684} | Exact set of 5/63 = 7.9%; `PILOT_CORE_HOLDS` on those five only |
| Late checks (`completed − merged > 0`) | 3/63: {766 +1280 s, 764 +1077 s, 703 +258 s}; tree-equal but rejected | Exact set of 3, same signed seconds (`LATE_CHECK`); evidence JSON `merge_after_ci_seconds` = negated |
| Missing-check heads | 7/70: {770, 769, 767, 765, 763, 714, 686}, all skip-token | Exact set of 7, `MISSING_CHECK` |
| Golden changed-input case | PR 760: `T_tested c4f0b188… != T_landed c5a0c828…` (MEASURED) | P3 must return core `STALE_TREE`; PR 760's target key differs from P1's accepted key, so P1's accepted record is not accepted for PR 760's target |
| Guard / mutation cases | not measured (no verifier) | 8/8 changed-input misses + 8/8 stale-entry misses, expected **core and strict** primary codes per §9.1/§9.2 (both scored explicitly); 0 accepted; only material-field mutations are required to change `lookup_key` (C-06 is a pinned key hit rejected on re-derivation) |
| C1 cutoff controls | not measured | 4/4 exact (G-01..G-04; the additive §13 boundary fixtures are reported separately and do not change T5's n=4) |
| Strict `REUSABLE` | 0 (field does not exist; gate binds head sha + check name only) | **0/70 while WS G+11 manifest absent** (T6 zero-false invariant, mandatory for PASS); positive strict count not required while the manifest is absent; never >0 outside proof-eligible rows |
| Savings | not measured; none claimed | none claimed; not a metric of this pilot |

---

## 6. Sample size and window

| Set | Unit | n | Selection | Window / source | Purpose |
|---|---|---|---|---|---|
| **Golden compare set** | real merged PR / workflow run / `ci-required` check | **3** (fixed slots P1–P3) | purposive; PRs 701, 696, 760; all `git-object-api` provenance; no substitutions | audit window; PRs merged 2026-12-26T00:05:20Z–2026-12-26T15:31:17Z inside the fixed window; compare with run ids above | exact verdict + landing-shape coverage (squash holds, two-parent merge holds, stale tree misses) |
| **Replay set** | merged Clinic PRs | **70** rows = **63** with head `ci-required` + **7** no-check controls | all rows of the baseline sample frame (`landed_shape_70.per_pr` / `tested_tree_63.per_pr`); not resampled, not refreshed | **2026-12-25T17:47:12Z → 2026-12-26T17:35:35Z** (the `gh pr list --state merged --limit 70` capture of 26 Dec 2026 ~17:50Z; evidence JSON captures 17:50–18:05Z) | row-by-row reproduction of baseline classification and yield; covers late 766/764, missing 7, stale 55 |
| **Guard — changed input** | mutation / assertion | **8** (C-01..C-08) | deterministic; derived from P1–P3 real data + minimal synthetic fixtures; no network needed for mutations | offline, same pin `dbf06f44` (git) | `changed input must miss` — material-field mutations change `lookup_key`; the non-material producer mutation C-06 is a pinned key hit rejected on re-derivation (P-1) |
| **Guard — stale entry** | stale stored record / assertion | **8** (S-01..S-08) | deterministic; forged/stale records + real PR 703 late-check shape | offline, same pin | `stale entry must miss`; S-03/S-04 stored under the original unmutated P1 `lookup_key` (P-4) |
| **C1 cutoff controls** | synthetic check-run set | **4** (G-01..G-04) | deterministic | offline | cutoff-state rule exactness, including boundary `<=`, after-merge rerun ignored, and Step 4 outcome precedence (P-2) |
| **Addendum boundary fixtures (§13)** | synthetic unit fixture / assertion | **5 IDs** (A-01..A-05; A-02 has two variants) | deterministic; pinned by Kimi Q4 answers | offline | `id` tie-breaks (pending and completed), raw `completed` with `completed_at == null`, >100 check-runs pagination + dedupe + truncation, corroboration-API refusal. Additive: **not** part of T1–T5 counts |
| Optional live shadow (not part of PASS gate) | Clinic PRs merged after a future read-only observer exists | first **30** merged PRs or all within **7 calendar days**, whichever comes first (n reported; no extension) | consecutive merged PRs from go-live T0; no cherry-picking | window starts at first merge after observer go-live T0; baseline yield reference 5/63 = 7.9% (descriptive only) | later measured yield/reason distribution; no wiring, no gate |

**Fixed window statement:** the pilot's measurement window is the design audit window **2026-12-25T17:47:12Z → 2026-12-26T17:35:35Z**. The three golden PRs are historical and immutable; the replay ground truth is the committed evidence JSON at `44192dbf1` (merged PR 776). If any input changed between baseline capture (17:50–18:05Z, 26 Dec 2026) and pilot execution (for example a check rerun, a deleted run log, a force-update), the pilot **records the drift and stops with BLOCKED** rather than silently editing expected values. No stopping early, no dropping failed rows, no changing n after results are seen. The golden 3 are illustrative, not a random sample; statistical claims are limited to the measured window; yield numbers are counts of PRs where the proof holds, not a claimed saving.

---

## 7. How to measure (read-only procedure)

**Environment and pins.** A full clone of `mshall/kiorly-clinic` with `git 2.54.0` (`merge-tree --write-tree` requires git ≥ 2.38) and authenticated `gh` allowing GET only; logs go to a scratch `/tmp` dir and are never committed; the only durable inputs are the two committed docs/JSON from PR 776 and this plan. Record `git --version`, `node --version`, `origin/main` SHA at start and end (`dbf06f44…` at plan time), and UTC timestamps. One pass, low concurrency; rate-limit hits wait per `retry-after` and never become acceptances. No `POST`/`PUT`/`PATCH`/`DELETE`; no check, status, run, rerun, comment or workflow dispatch is created. The pilot results file is a new docs/data file in a later docs PR; no code is added by this note.

**Step 1 — Inputs per PR (golden and replay).**
`gh api repos/mshall/kiorly-clinic/pulls/<N>` → `number`, `merged`, `merged_at`, `head.sha` (H), `merge_commit_sha` (L), `base.sha` (diagnostic only: it is not the landing parent; for PR 760 it equals the old `B_run` `f8bd0dd1…`, while `P` is `f8ff1834…` from `L`'s parent). Expect `merged == true`.

**Step 2 — check runs on H.** `gh api "repos/mshall/kiorly-clinic/commits/<H>/check-runs?per_page=100"` → every check run with `name == "ci-required"`; keep `id`, `name`, `head_sha`, `status`, `conclusion`, `started_at`, `completed_at`, `details_url`, `check_suite.id`, `app.id`, `app.slug`. If more than 100 check runs exist for the head, paginate until the last page (the gate's single page is not the pilot's limit); merge all pages and **dedupe `ci-required` check runs by `id`** before any cutoff sort (a run `id` appearing on two pages counts once in `proof.cutoff.runs`; §13 A-04); if the list is truncated or ambiguous (no continuation proof or inconsistent total count) → `UNVERIFIABLE` (§13 A-04). A commit status from `/statuses` is never a check run (`NOT_A_CHECK_RUN`).

**Step 3 — landing containment and shape (local git).**
`git fetch origin --prune`; pin `BASE_PIN=$(git rev-parse origin/main)`. Require `git merge-base --is-ancestor L "$BASE_PIN"` (else `UNVERIFIABLE`/`UNSUPPORTED_SHAPE`). `git rev-list --parents -n 1 L` gives parents; classify `fast-forward` (L == H; `landed.parent_shas = parent_shas(H)`, D-b), `single-parent` (one parent P, L != H), `two-parent-merge` (parents exactly `[P, H]`); anything else → `UNSUPPORTED_SHAPE`. `T_landed = git rev-parse L^{tree}`. For single/two-parent: `T_merge = first line of git merge-tree --write-tree P H` (exit 0), `merge_equals_landed = (T_merge == T_landed)`; for fast-forward: `T_merge = null`, `merge_equals_landed = true`, `merge_equals_landed_basis = "FF_IDENTITY"`.

**Step 4 — cutoff-visible check reconstruction (C1).** Let `decided_at = PR.merged_at`. Include only `ci-required` runs with `started_at != null && started_at <= decided_at`; each included run's effective state: `effective_completed_at = completed_at` iff non-null and `<= decided_at`, else `null`; `effective_status = completed` iff effective_completed_at non-null, else `in_progress`; `effective_conclusion = conclusion` only when effectively completed, else `null`. Sort ascending by `(effective_completed_at ?? +Infinity, started_at, id)` and take the last (winner; larger `id` wins an otherwise equal tie). `excluded_post_cutoff_check_run_ids` = runs with `started_at > decided_at` (ignored for the verdict and never allowed to invalidate an at-cutoff green, G-02). `completed_at == decided_at` is accepted (`<=`, G-04); second-granularity ISO timestamps compared as epoch ms.

**Outcome selection — exact precedence (P-2), evaluated on the selected cutoff winner.** (This replaces the rev-1 sentence "A success whose `started_at > decided_at` or `completed_at > decided_at` is void and named `LATE_CHECK`", which contradicted G-01/S-07 `PENDING_CHECK`.)

1. `runs` empty and zero `ci-required` check runs on `H` at all → `MISSING_CHECK`.
2. Selected cutoff winner exists and `effective_status == 'in_progress'` → **`PENDING_CHECK`** (later completion after `decided_at` is never credited and never reclassified as `LATE_CHECK` — covers G-01, G-03, S-07 and started-before/completed-after runs).
3. Selected cutoff winner exists and effectively completed non-success → `NON_SUCCESS_CHECK`.
4. Selected cutoff winner exists and effectively completed success → qualifying on-time green (proceeds to log/tree/base proof; excluded post-cutoff runs never turn this into `LATE_CHECK`, G-02).
5. Only when `runs` is **empty** (no run with `started_at <= decided_at`): if a `ci-required` run on `H` has `started_at > decided_at` **and is a completed success at observation time** (`status == 'completed' && conclusion == 'success'`) → `LATE_CHECK`, else `MISSING_CHECK`. **Pinned:** the post-cutoff run must be a completed success at observation time (real PR 703/764/766 are all completed success); a post-cutoff run still pending or non-success at observation yields `MISSING_CHECK`.

**Step 5 — bind the winner to workflow run and attempt (Q3).** Parse `details_url` `https://github.com/mshall/kiorly-clinic/actions/runs/<run_id>/job/<job_id>` → `workflow.run_id = run_id`; require `job_id == check.check_run_id`. `gh api repos/mshall/kiorly-clinic/actions/runs/<run_id>` → `path`, `event`, `workflow_id`, `run_attempt`, `head_sha`, `status`, `conclusion`, `created_at`, `check_suite_id`; require `event == "pull_request"`, `path == ".github/workflows/ci-test.yml"`, `head_sha == H`, `status == "completed"`, `conclusion == "success"`, `check_suite_id == check.check_suite_id`. `gh api repos/mshall/kiorly-clinic/actions/runs/<run_id>/attempts/<run_attempt>/jobs?per_page=100` → find job with `id == check.check_run_id`, `name == "ci-required"`, `status == "completed"`, `conclusion == "success"`; set `proof.attempt_job_correlated`. Require timestamp order `workflow.created_at <= check.started_at <= check.completed_at <= decided_at` for the qualifying success; any out-of-order timestamp → `UNVERIFIABLE` (late rows fail earlier at cutoff). Any other mismatch → `PRODUCER_MISMATCH`.

**Step 6 — tested merge commit from the run's own logs + non-circular tree (C3).** `gh api repos/mshall/kiorly-clinic/actions/runs/<run_id>/logs > /tmp/wsb-run-<run_id>.zip`; inspect the reusable job log (`*_CI test _ CI test.txt`) and the `ci-required` job log (`*_ci-required.txt`):
(a) line `Uses: mshall/kiorly-clinic/.github/workflows/ci-test-reusable.yml@refs/pull/<N>/merge (<full 40-hex>)` → `tested.log_uses_sha`;
(b) in `ci-required`: `HEAD is now at <abbrev> Merge <full H> into <full B_run>` → require second SHA == H, record B_run; and the line immediately after `[command]/usr/bin/git log -1 --format=%H` is the full 40-hex SHA → `tested.log_head_sha`.
Require all present, full 40-hex, `tested.log_uses_sha == tested.log_head_sha == M_run`, and `tested.parent_shas == [B_run, H]`; else `UNVERIFIABLE`. Local objects: require `git cat-file -e B_run^{commit}` and `H^{commit}` (fetch PR refs before they are pruned if needed; missing object → `UNVERIFIABLE`). Compute `T_computed = first line of git merge-tree --write-tree B_run H` (exit 0) = `tested.tree_sha`. Then `gh api repos/mshall/kiorly-clinic/git/commits/<M_run>` → `tree.sha`, `parents[].sha`; if served set `object_tree_sha`, `object_parent_shas`, the two equality booleans and `object_corroborated`; if the API refuses (rate limit/404) after at most 3 tries with `retry-after`, record `object_corroborated = false` and `object_* = null` explicitly — the primary comparison still uses `T_computed` per C3, not a synthetic `true`.

**Step 7 — content and base proof.** `tested_equals_landed = (T_computed == T_landed)`; if false → `STALE_TREE`. `merge_equals_landed` false → `LANDED_NOT_MERGE` (tested first; a squash with a hidden edit fails here even if tested happened to equal landed). `proof.base_moved = (B_run != P)`; `proof.b_run_equals_p = (B_run == P)`; strict default requires true, else `BASE_MOVED` (diagnostic `pilot.content_only_holds = tested_equals_landed`). Ordering: `late_seconds = Date(check.completed_at) − Date(landed.merged_at)`; `late_check = late_seconds > 0` (D-a diagnostic only — the `LATE_CHECK` reason is decided solely by the Step 4 rule 5 case).

**Step 8 — policy/producer binding (strict layer).** Clauses are evaluated in the pinned strict order of §8.1 (producer before policy before core content/base). While `scripts/ci/expected-checks.json` is absent on the trusted base snapshot: `policy.*` are null and strict verdict is `NOT_REUSABLE` with `POLICY_MISSING` added to `reason_codes` (never `REUSABLE`). When it exists: read the canonical manifest from `policy.trusted_base_sha`, verify digest and `policy_version`, verify `policy.required_check_name == "ci-required"`, verify blob SHA at trusted base equals blob SHA at tested tree for every path in `trusted_workflow_blob_shas` and `trusted_script_blob_shas` (using `git rev-parse <tree>:<path>`; `M_run^{tree}` or the computed tree object), plus `check.app_id == 15368`, `app_slug == github-actions`, run path/event/head, attempt job correlation. Any mismatch → `POLICY_MISMATCH` or `PRODUCER_MISMATCH`. Missing/partial closure pins → `POLICY_MISSING`.

**Step 9 — verdict and record.** Assemble the `kiorly.evidence-reuse.v1` record with every key of section 4.2; compute `record.digest`; compute `lookup_key` from the 15 material fields (section 4.1). `proof.verdict = REUSABLE` only iff every strict clause passed; otherwise `NOT_REUSABLE` with all failed reason codes. `proof.reason_codes` / `pilot.observed_strict_reason_codes` = all failed clauses under the pinned strict order of §8.1; `proof.primary_reason_code` = `pilot.observed_strict_primary_reason` = first failed clause in that strict order; `pilot.observed_core_primary_reason` = first failed core clause in the core order of §8.1; `pilot.observed_core_reason_codes` = all failed core clauses. Write one pilot measurement row (section 4.3) into the results JSON; never write the record to a check/status.

**Step 10 — score.** Compare observed to expected for the golden, replay, guard and control sets — for guard rows scoring **both** `pilot.observed_core_primary_reason` and `pilot.observed_strict_primary_reason` against the two expectation columns of §9.1/§9.2; produce the counts of section 8 and the filled *Current Measurement* cell. Report counts as integers; no percentage rounding except the baseline-derived 5/63 = 7.9%.

**Reproduce baseline anchors (read-only):**
```bash
gh api repos/mshall/kiorly-clinic/pulls/701 --jq '{merged_at,head:.head.sha,merge_commit_sha}'
gh api "repos/mshall/kiorly-clinic/commits/ed683facbc77e2c85fee10bdf581e35ab2989de0/check-runs?per_page=100" --jq '.check_runs[]|select(.name=="ci-required")|{id,head_sha,status,conclusion,started_at,completed_at,app:.app.id,suite:.check_suite.id,details_url}'
gh api repos/mshall/kiorly-clinic/actions/runs/51880368122
gh api repos/mshall/kiorly-clinic/actions/runs/51880368122/logs > /tmp/wsb-run-51880368122.zip
gh api repos/mshall/kiorly-clinic/git/commits/9e07c54dcec53dd6c0ea5d65bd39a73969d23603
git merge-tree --write-tree e845f1135db663580aea49498185dc21bd5a7044 ed683facbc77e2c85fee10bdf581e35ab2989de0
git rev-parse 2cd64c64e51749781445470d817cccc1e24e5152^{tree}
```
(`git merge-tree --write-tree` writes loose tree objects into the object store; it does not touch refs, index or worktree. Baseline/proof comparisons use full 40-hex ids, never short forms.)

---

## 8. Numeric pass threshold

### 8.1 Verdict and reason-code vocabulary (exact strings)

Proof-core verdicts (pilot-only): `PILOT_CORE_HOLDS`, `PILOT_CORE_FAILS`. Reason codes (common; the code itself is stored): `STALE_TREE`, `LANDED_NOT_MERGE`, `LATE_CHECK`, `PENDING_CHECK`, `NON_SUCCESS_CHECK`, `MISSING_CHECK`, `NOT_A_CHECK_RUN`, `HEAD_MISMATCH`, `BASE_MOVED`, `UNSUPPORTED_SHAPE`, `UNVERIFIABLE`, `UNKNOWN_SCHEMA`. Strict-layer additions: `PRODUCER_MISMATCH`, `POLICY_MISSING`, `POLICY_MISMATCH`, `RECORD_MISMATCH`. Strict `proof.verdict` values: `REUSABLE`, `NOT_REUSABLE`.

**Core evaluation order (proof-core; P-3).** `pilot.observed_core_verdict = PILOT_CORE_HOLDS` iff no core clause fails; otherwise `PILOT_CORE_FAILS` with `pilot.observed_core_primary_reason` = first failed core clause in this order and `pilot.observed_core_reason_codes` = all failed core clauses (common vocabulary only; strict-layer codes never appear):

1. record integrity & schema (`UNKNOWN_SCHEMA`, `RECORD_MISMATCH`);
2. identity (`HEAD_MISMATCH`; repo/PR mismatch);
3. landing shape (`UNSUPPORTED_SHAPE`);
4. check existence & cutoff outcome, from the Step 4 decision table evaluated on the selected cutoff winner: `NOT_A_CHECK_RUN` → `MISSING_CHECK` (incl. `runs` empty with no completed-success post-cutoff run) → on a selected cutoff winner: `PENDING_CHECK` (`effective_status == 'in_progress'`; precedes any `LATE_CHECK` consideration — a later completion after `decided_at` is never credited and never reclassified as `LATE_CHECK`) → `NON_SUCCESS_CHECK` (effectively completed non-success) → otherwise qualifying on-time green; `LATE_CHECK` only when `runs` is empty and a `ci-required` run on `H` has `started_at > decided_at` and is a completed success at observation time;
5. log/tested unverifiability (`UNVERIFIABLE`);
6. core content/base: tree equality `STALE_TREE` before `LANDED_NOT_MERGE`, then base identity `BASE_MOVED` — **`BASE_MOVED` is explicitly a proof-core clause, last in core order** (C-05: core primary `BASE_MOVED`).

**Strict evaluation order (pinned, P-3).** `proof.primary_reason_code` = `pilot.observed_strict_primary_reason` = first failed clause in this order; `proof.reason_codes` = `pilot.observed_strict_reason_codes` = all failed clauses:

1. record integrity & schema: `UNKNOWN_SCHEMA`, `RECORD_MISMATCH`;
2. identity: `HEAD_MISMATCH`;
3. landing shape: `UNSUPPORTED_SHAPE`;
4. check/cutoff outcome using the P-2 Step 4 decision table: `NOT_A_CHECK_RUN`, `MISSING_CHECK`, `LATE_CHECK` only in the `runs`-empty post-cutoff-completed-success case, `PENDING_CHECK`, `NON_SUCCESS_CHECK`;
5. log/tested unverifiability: `UNVERIFIABLE`;
6. **producer** `PRODUCER_MISMATCH` (app id, slug, workflow path/event, run/check/attempt-job binding — placed **before** policy);
7. **policy** `POLICY_MISSING`, `POLICY_MISMATCH` — placed **before** `STALE_TREE`;
8. core content/base: `STALE_TREE`, `LANDED_NOT_MERGE`, `BASE_MOVED`.

A missing manifest therefore makes every strict row `NOT_REUSABLE` with at least `POLICY_MISSING`, plus every independent core failure; the strict primary is the first failed clause under the order above (so `PRODUCER_MISMATCH` beats `POLICY_MISSING` for C-06, and `POLICY_MISSING`/`POLICY_MISMATCH` beat `STALE_TREE`/`LANDED_NOT_MERGE`/`BASE_MOVED` whenever the manifest is absent or mismatched). **Guard scoring:** every C- and S-row is scored on **both** `pilot.observed_core_primary_reason` and `pilot.observed_strict_primary_reason` against the two expectation columns of §9.1/§9.2; core and strict primaries differ exactly where a strict-layer clause (producer or policy) fails before the core content/base clause. The rev-1 wording that made `primary_reason_code` the core primary and left the producer/policy insertion positions unspecified is replaced by the two orders above.

### 8.2 PASS thresholds (PRE-REGISTERED; counts, not rates)

| ID | Set | Required exact result | Any of these = FAIL / not PASS |
|---|---|---|---|
| **T1** | Golden real runs, n=3 | **3/3 exact:** P1 `PILOT_CORE_HOLDS` `[]`; P2 `PILOT_CORE_HOLDS` `[]`; P3 `PILOT_CORE_FAILS` primary `STALE_TREE`. 2 holds / 1 miss | any verdict or primary-code mismatch; any golden row `REUSABLE` under strict mode without manifest |
| **T2** | Replay, n=70 (63 evidence + 7 no-check) | **70/70 rows classified; 63/63 evidence rows match baseline booleans**; `tested_equals_landed` set exactly {766, 764, 703, 701, 696, 687, 685, 684} (8/63); `PILOT_CORE_HOLDS` set exactly **{701, 696, 687, 685, 684} = 5/63 = 7.9%**; `LATE_CHECK` set exactly {766, 764, 703}; `MISSING_CHECK` set exactly {770, 769, 767, 765, 763, 714, 686}; base-moved set 55/63; `merge-tree(P,H)==T_landed` 63/63 (or `FF_IDENTITY` for PR 703) | any row dropped, `UNVERIFIABLE` on an available input, any set differs by even one PR, or any of the 58 non-eligible evidence rows yields `PILOT_CORE_HOLDS` |
| **T3** | Changed-input guard C-01..C-08, n=8 | **8/8 miss per §9's definition** — for each case: key miss **or** lookup hit followed by re-derived rejection with the expected primary code — **and** zero acceptances / zero strict `REUSABLE` (0/8). Expected primary codes are scored explicitly per row as `pilot.observed_core_primary_reason` and `pilot.observed_strict_primary_reason` against the two expectation columns of §9.1. **The key-change requirement applies only to mutations of material fields:** C-02 (`head_sha`), C-03 (`tested.tree_sha`), C-05 (`proof.base_at_run`/`proof.landing_parent`), C-07 (when the tested tree or the manifest digest/version changed) and C-08 (policy digest/version changed) change `lookup_key` relative to the unmutated source record; C-04 changes `lookup_key` because the scratch fixture's planted landed commit changes `landed.commit_sha` and `landed.tree_sha` (pinned in §9.1). **C-06** (non-material producer mutation: `check.app_id` 99999, `workflow.path`/`workflow.event`, attempt-job binding) must instead assert **key hit + strict rejection**: `lookup_key` is **unchanged** and equals the P1 accepted key (expected and asserted), and the re-derived verdict is `NOT_REUSABLE` with strict primary `PRODUCER_MISMATCH`. **C-01** asserts that **P1's accepted record is not accepted for PR 760's target** (PR 760's target key differs from P1's accepted key; P1's record forced against PR 760's landed tree rejects `STALE_TREE`) and that PR 760 itself yields core `PILOT_CORE_FAILS` primary `STALE_TREE` — not a bare cross-PR key inequality | any case accepted, any expected acceptance emitted, any case not a miss under §9's definition, any strict `REUSABLE`, any **material-field** mutation whose `lookup_key` equals its unmutated source record's key, C-06 not a key hit / not `PRODUCER_MISMATCH`, or C-01's target accepted |
| **T4** | Stale-entry guard S-01..S-08, n=8 | **8/8 miss/rejected** with the expected primary codes scored explicitly per row as `pilot.observed_core_primary_reason` and `pilot.observed_strict_primary_reason` against the two expectation columns of §9.2 (or key miss where stated); **S-03/S-04 are stored under the original unmutated P1 `lookup_key`** and must return `RECORD_MISMATCH` (P-4); accepted/trusted = **0/8** | any stored entry accepted or used as a verdict without re-derivation; any `RECORD_MISMATCH` treated as a pass; any S-03/S-04 lookup not hitting the original-key slot, or a tampered-field recomputation of the index key equal to the original key |
| **T5** | C1 cutoff controls G-01..G-04, n=4 | **4/4 exact** (G-01 pending block, G-02 after-merge rerun ignored → holds, G-03 two pending → block, G-04 `completed_at == decided_at` accepted) | any control wrong |
| **T6** | Strict policy invariant (**zero false strict `REUSABLE` is mandatory for PASS; strict `REUSABLE` count > 0 is NOT required while manifest absent**) | While manifest absent: strict `REUSABLE` = **0/70**; golden strict all `NOT_REUSABLE` including `POLICY_MISSING`; replay count of strict `REUSABLE` = 0. After WS G+11 manifest + closure pins exist: strict `REUSABLE` only for proof-eligible rows (never any row outside the 5-ID set); P1/P2 expected `REUSABLE` only if manifest pins match their tested tree, otherwise recorded `POLICY_MISMATCH` and no relaxation | any strict `REUSABLE` while policy keys are null/mismatched, or any strict `REUSABLE` for a row whose proof-core failed |

**Overall pilot PASS = T1 AND T2 AND T3 AND T4 AND T5 all hit their exact numbers, with zero false accepts across every set, AND T6's zero-false-strict-`REUSABLE` invariant holds.** No partial credit; no rounding; no waiving a golden row. A missing log/object/API response on a golden row or a needed replay input makes that row `UNVERIFIABLE` and the run **BLOCKED** (retry after rate-limit reset; never PASS). T6 is the strict-mode invariant: its **zero-false-strict-`REUSABLE` clause is mandatory for PASS** (any strict `REUSABLE` while policy keys are null/mismatched or proof-core failed is a FAIL); only its positive count — strict `REUSABLE` > 0 — is not required while the manifest is absent. A pilot PASS on T1–T5 and T6's zero-false invariant does **not** authorize any consumer to skip re-runs, and no Phase-3 skip is proposed.

**Explicit fail-fast triggers (stop the run and report FAIL/BLOCKED):** any strict `REUSABLE` while manifest absent; any guard case accepted; any golden mismatch; any baseline drift in inputs; evidence of a check/status write; any reliance on the PR branch or an operator-supplied check-runs file.

---

## 9. Failure cases

**Definitions.** A **miss** means the lookup key is absent/different **or** a lookup hit is followed by forced re-derived rejection returning `PILOT_CORE_FAILS`/`NOT_REUSABLE` with the expected primary code, and the case is never accepted. A **false accept** means any use of evidence as reusable for a target whose required clause fails. Stored records are claims only: the verifier must re-derive every field from live GitHub objects and git objects (including live re-derived material equality against the record's own live objects, §4.1); `record.digest` is integrity only (a recomputed digest after tampering is still rejected by re-derivation). “Changed input must miss”: if any **material** field changes, the key must differ and no accepted verdict may be produced; a mutation of a non-material producer/policy binding input (C-06) leaves the material `lookup_key` unchanged and must still be a miss by re-derived rejection (key hit, never `REUSABLE`). “Stale entry must miss”: a stored entry that was valid for other inputs, or is stale against live state/cutoff/policy, must never be accepted — re-derivation rejects it or the lookup misses.

**Scoring (PRE-REGISTERED, P-3).** Every C- and S-row has two expectation columns: **Expected core primary** (scored against `pilot.observed_core_primary_reason`, with `pilot.observed_core_verdict`) and **Expected strict primary** (scored against `pilot.observed_strict_primary_reason`, which equals `proof.primary_reason_code`). A dash `—` means that stage is expected to pass (core `PILOT_CORE_HOLDS`; strict `REUSABLE` where reached). Strict primaries are given for the manifest state named in the cell (“today” = manifest absent on `dbf06f44`, policy values null → `POLICY_MISSING`; “manifest pins passing” = a fixture manifest exists and every producer and policy clause passes). Forced evaluation runs the full pinned orders of §8.1 on the stored record's live state even after a key miss or a digest mismatch.

**Tamper semantics for S-03 and S-04 (P-4).** In S-03 and S-04 the tampered record is **stored under the original unmutated P1 `lookup_key`** (external store index key unchanged; only the stored body and, for S-04, `record.digest` are tampered). Lookup under the original key therefore hits the slot; the verifier's re-derivation of stored fields against live git/record canonical digest runs before any core tree verdict and returns `RECORD_MISMATCH` (first in evaluation order). Separately assert that recomputing an index key from the tampered material fields differs from the original key (proving `tested.tree_sha`/`landed.tree_sha` are key-bound). The same forced-evaluation rule applies explicitly to S-06: forced evaluation against the live manifest yields strict primary `POLICY_MISMATCH`.

### 9.1 Changed-input guard — C-01..C-08 (each must miss)

| ID | Changed input (mutation) | Constructed from | Expected `lookup_key` vs unmutated source | Expected core primary | Expected strict primary |
|---|---|---|---|---|---|
| **C-01** | Base moved and landed tree is different from tested tree: `B_run f8bd0dd1… != P f8ff1834…`; `T_tested = T_computed c4f0b188… != T_landed c5a0c828…`. Assertion: P1's accepted record is not accepted for PR 760's target, and PR 760 itself yields `STALE_TREE`. | **real PR 760** (P3) | **Differs** from P1's accepted key (PR 760 target differs on `pull_request.number`, `head_sha`, `check.check_run_id`, `workflow.run_id`, `tested.commit_sha`, `tested.tree_sha`, `proof.base_at_run`, `proof.landing_parent`, `landed.commit_sha`, `landed.tree_sha`); lookup for PR 760's target is a key miss against a store holding P1's accepted record; P1's accepted record forced against PR 760's landed tree rejects `STALE_TREE` | `pilot.expected_core_verdict` = `PILOT_CORE_FAILS`; `pilot.expected_core_primary_reason` = `STALE_TREE` (core `reason_codes` also include `BASE_MOVED`) | while manifest absent (today): `pilot.expected_strict_verdict` = `NOT_REUSABLE`; `pilot.expected_strict_primary_reason` = `POLICY_MISSING`; `pilot.observed_strict_reason_codes` contains `POLICY_MISSING`, `STALE_TREE` and `BASE_MOVED` (all failed clauses per §8.1 strict `reason_codes`). Pre-registered T3/C-01 scored run today is this manifest-absent case. With manifest pins passing (only if a fixture manifest is evaluated on C-01 — non-scored note unless run): strict primary would be `STALE_TREE` |
| **C-02** | Head changed: present PR 701's evidence under another head `H'` (use PR 696's `e33dbbf4…`) | P1 record, mutated `head_sha` / target | **Differs** (`head_sha` is material) | `HEAD_MISMATCH` | `HEAD_MISMATCH` (identity precedes producer/policy); never pass on H' |
| **C-03** | Tested tree changed: replace `T_tested` with PR 760's `c4f0b188…` while keeping P1's landed `d4122b58…` | P1 record mutation | **Differs** (`tested.tree_sha` is material) | `STALE_TREE` | today (manifest absent): `POLICY_MISSING`; with manifest pins passing: `STALE_TREE` |
| **C-04** | Landed content edited: `T_landed` replaced by a tree that is not `merge-tree(P,H)` (planted extra file in `H`/squash); even if `T_tested` equals the planted landed tree | scratch git fixture from P1 commits: a new planted landed commit `L'` (new `landed.commit_sha`) with planted tree `T_planted` (new `landed.tree_sha`) such that `T_tested == T_landed == T_planted` but `merge-tree(P,H) != T_planted` | **Differs** — **pinned: it does change `lookup_key`** because the planted landed commit changes `landed.commit_sha` and `landed.tree_sha` relative to the P1 source record | `LANDED_NOT_MERGE` | today (manifest absent): `POLICY_MISSING`; with manifest pins passing: `LANDED_NOT_MERGE` |
| **C-05** | Base moved, content equal: `B_run != P` with `T_computed == T_landed` (twin-tree base commits in a scratch git repo) | synthetic fixture (0/55 such rows in real window), evaluated with a matching synthetic manifest and clean producer so producer and policy clauses pass and only the base-identity clause fails | **Differs** (`proof.base_at_run`/`proof.landing_parent` are material) | `BASE_MOVED` (`PILOT_CORE_FAILS`; `pilot.content_only_holds = true` recorded) | `BASE_MOVED` — core primary and strict primary both `BASE_MOVED` (the matching synthetic manifest makes producer/policy pass); never `REUSABLE`. If coordinator overrules Q2: accept only with explicit opt-in flag and record `BASE_MOVED` diagnostic — threshold otherwise unchanged |
| **C-06** | Producer changed (non-material inputs): `check.app_id` 99999 (not 15368), or `workflow.path`/`workflow.event` differs, or the workflow run's producer `head_sha` differs from `H`, or the attempt's job with `id == check.check_run_id` is absent or non-success | P1 record; producer inputs mutated at evaluation, the 15 material fields unmutated | **HIT — unchanged**, equals the P1 accepted key (`check.app_id`, `workflow.path`, `workflow.event` and attempt-job binding are not among the 15 material fields). Key hit asserted; re-derivation rejects | — (`PILOT_CORE_HOLDS`: producer is a strict-layer clause) | `PRODUCER_MISMATCH` (strict primary even with manifest absent — producer precedes policy; strict reason codes also contain `POLICY_MISSING`); strict `NOT_REUSABLE`; never `REUSABLE`. A PR-head change is C-02's material `head_sha` mutation, not C-06 |
| **C-07** | Workflow YAML or executed aggregate-script blob differs from the manifest pins (e.g. `scripts/ci/ci-required-aggregate.mjs` edited while YAML identical — the C2 attack). Two alternatives: (1) edit the aggregate-script blob at P1's tested tree (tree-derived material changes: `T_computed`/`tested.tree_sha` changes while `T_landed` stays P1's `d4122b58…`); (2) change the manifest pin only (policy digest/version changes; tested tree stays P1's) | P1 fixture with a manifest pinning the original aggregate-script blob (so the edited blob mismatches); alternative 2 is a manifest-pin-only change | **Differs** — alternative 1: `tested.tree_sha` changes vs the source record; alternative 2: `policy.expected_check_manifest_digest` / `policy.policy_version` change vs the source record | alternative 1: `STALE_TREE`; alternative 2: — (`PILOT_CORE_HOLDS`) | `POLICY_MISMATCH` (both alternatives — policy precedes core content/base; strict primary; never `REUSABLE`) |
| **C-08** | Manifest absent (real state today) or digest changed vs recorded (source record carries a manifest digest) | P1/P2 strict evaluation at `dbf06f44`; source record with synthetic digest for the key comparison | **Differs** on both policy material fields (live values `null`; the source record carries a manifest digest/policy version) | — (P1/P2 core `PILOT_CORE_HOLDS`) | `POLICY_MISSING` (absent) / `POLICY_MISMATCH` (digest changed) — explicitly **strict** primary; strict `NOT_REUSABLE`; strict `REUSABLE` count stays 0 |

### 9.2 Stale-entry guard — S-01..S-08 (each stored entry must miss / be rejected)

| ID | Stale stored entry | What live re-derivation exposes | Expected core primary | Expected strict primary |
|---|---|---|---|---|
| **S-01** | Stored PR 760 record claims `REUSABLE` with a self-consistent body and a valid `record.digest` | re-derived `c4f0b188… != c5a0c828…` (also `B_run != P`) | `STALE_TREE` | today (manifest absent): `POLICY_MISSING` (strict reasons also include `STALE_TREE`, `BASE_MOVED`); with manifest pins passing: `STALE_TREE`. Record never accepted as a verdict; digest match alone never accepts |
| **S-02** | Valid PR 701 accepted record replayed against PR 760's landed commit/tree | target key differs (`landed.commit_sha`, `landed.tree_sha`, …); forced evaluation sees tested `d4122b58…` vs landed `c5a0c828…` | key miss; forced `STALE_TREE` | today (manifest absent): `POLICY_MISSING` (forced strict evaluation); with manifest pins passing: `STALE_TREE`; never accepted |
| **S-03** | Stored PR 701 record with one field changed (e.g. `landed.tree_sha` flipped) and digest left stale — **stored under the original unmutated P1 `lookup_key`** (P-4) | lookup under the original key hits the slot; `record.digest` ≠ canonical recomputation (and stored `landed.tree_sha` ≠ live `T_landed`); re-derivation runs before any core tree verdict | `RECORD_MISMATCH` | `RECORD_MISMATCH` (same first clause in both orders; reject before any verdict). Separately assert: recomputing the index key from the tampered material fields differs from the original key (`landed.tree_sha` is key-bound) |
| **S-04** | Stored PR 701 record with `tested.tree_sha` altered to `c4f0b188…` **and** `record.digest` recomputed to match the altered body (a valid digest is not a signature) — **stored under the original unmutated P1 `lookup_key`** (P-4) | lookup under the original key hits the slot; live `merge-tree(B_run,H)` computes `d4122b58…` ≠ stored `tested.tree_sha` `c4f0b188…` (live re-derived material equality fails even though the recomputed `record.digest` is self-consistent) | `RECORD_MISMATCH` | `RECORD_MISMATCH` (first in evaluation order; never trusted). Separately assert: recomputing the index key from the tampered material fields differs from the original key (`tested.tree_sha` is key-bound) |
| **S-05** | Stored record for old head `H1` presented against the live target PR whose head has moved to `H2` (`H1 != H2`, new commit; target head `H2` taken from live `pulls/<N>` / live head context per §7 Step 1) | material key differs on `head_sha`; live store lookup is a key miss (or the store slot for `H1` is not a valid key for `H2`); forced evaluation compares stored `head_sha` `H1` with target `H2` | `pilot.expected_core_verdict` = `PILOT_CORE_FAILS`; `pilot.expected_core_primary_reason` = `HEAD_MISMATCH` (identity precedes cutoff) | `pilot.expected_strict_verdict` = `NOT_REUSABLE`; `pilot.expected_strict_primary_reason` = `HEAD_MISMATCH` (identity precedes producer/policy and cutoff); never accepted |
| **S-06** | Stored record with old `policy_version` / manifest digest after a policy bump | live manifest digest/version differs; key includes both policy material fields; **forced evaluation on the record against the live manifest** yields strict primary `POLICY_MISMATCH` (P-4) | key miss; — (core holds) | `POLICY_MISMATCH` (**strict** primary; forced evaluation against the live manifest); never accepted |
| **S-07** | Stored record relying on a green completed at `t−100` when a rerun started `t−50` was still pending at merge `t` and only completed (success or failure) after `t` | cutoff-visible state (C1) makes the rerun `in_progress` at cutoff (`effective_completed_at = null`); later outcome ignored; a later completion after `t` is never credited and never reclassified as `LATE_CHECK` (P-2 rule 2) | `PENDING_CHECK` | `PENDING_CHECK` (cutoff outcome precedes producer/policy); never accepted (G-01 real shape) |
| **S-08** | Stored record claiming an on-time green from the late check of PR 703 (`completed − merged = +258 s`), or 766 (+1280 s) / 764 (+1077 s) | live: every `ci-required` run on `H` started after `merged_at`, so `runs` is empty at cutoff, and the post-cutoff run is a completed success at observation time → Step 4 rule 5 (`LATE_CHECK`) | `LATE_CHECK` | `LATE_CHECK` (cutoff outcome, before producer/policy); never accepted (PR 703 is the real anchor) |

### 9.3 Cutoff controls — G-01..G-04 (C1 mandatory fixtures)

| ID | Scenario (times relative to `decided_at = t`) | Effective state at cutoff (C1) | Expected result |
|---|---|---|---|
| **G-01** | Green completed `t−100`; rerun started `t−50`, pending at `t` (today it shows completed, either outcome, at `t+500`) | included runs: [completed success `t−100`, in_progress `t−50`]; winner = pending rerun | `PENDING_CHECK` (blocked; P-2 rule 2 — the later completion at `t+500` is never credited and never reclassified as `LATE_CHECK`) |
| **G-02** | Green completed `t−100`; rerun started after merge at `t+10` (pending now or completed later) | post-cutoff run excluded; winner = green `t−100` | `PILOT_CORE_HOLDS` (post-cutoff rerun ignored; P-2 rule 4) |
| **G-03** | Two runs pending at `t` (one queued, one in progress); the pending tie on identical `started_at` is pinned in §13 A-01 | both in_progress; winner by `(Infinity, started_at, id)` ascending-last | `PENDING_CHECK` (deterministic block; P-2 rule 2) |
| **G-04** | Green completed exactly at `t` (second granularity, `completed_at == decided_at`) | effectively completed at cutoff | accepted at cutoff (boundary `<=`) — `PILOT_CORE_HOLDS` for an otherwise valid shape (P-2 rule 4) |

**Replay also carries every real negative row:** P3/760 `STALE_TREE`; PR 766, 764 (plus 703 guard) `LATE_CHECK`; 7 skip-token heads `MISSING_CHECK`; 55 base-moved rows not matching trees → `STALE_TREE`. The replay expectation for each of the 63 evidence rows: `PILOT_CORE_HOLDS` iff PR ∈ {701, 696, 687, 685, 684}; all others `PILOT_CORE_FAILS` with the primary code following section 8.1 (the 58 = 55 stale + 3 late; 7 no-check `MISSING_CHECK`).

**Additive boundary fixtures (Q4).** The four Q4 boundary cases pinned by Kimi's review live in §13 as A-01..A-05. They are additive pre-registered unit fixtures; they do **not** change T5's target set (G-01..G-04, n=4) or any T1/T2 count.

---

## 10. Execution sequence, ownership, rollback

1. **Kimi review of this plan** (coordinator assigns; this note is the review object bound to its docs commit on `main`). Rev 1 `be180a7d1` was reviewed CHANGES_REQUESTED (`20261226T2056Z`); **rev 2** folds P-1..P-5, the T6 wording and the §13 Q4 pins for delta review of that diff only.
2. **Coordinator assigns** the Phase-2 implementer and confirms the Q2 policy ruling (`B_run == P` strict default proposed here) and the store owner (not this task).
3. **Phase-2 code PR (not this note; risk 3, two reviewers bound to its SHA):** pure verifier + read-only pilot runner implementing sections 4, 7, 9 and tests for C-01..C-08, S-01..S-08, G-01..G-04 plus the addendum fixtures A-01..A-05 (§13) and the §4.1 golden `lookup_key` vector. No workflow edit, no check/status write, no wiring into `safe-merge.sh` or `ci-required`; default gate behaviour unchanged. Not started here.
4. **Run the pilot read-only** on the fixed pins; write the results evidence (new docs/data file) and fill the report row's *Current Measurement* cell with counts only. Any drift/block → report BLOCKED, not pass.
5. **Kimi review of the measured result**; then, and only then, consider Phase-2 observer / Phase-3 consumer decisions separately. WS G+11 manifest and C2 closure pins are a precondition for strict `REUSABLE` and for any Phase-3 conversation.
6. **Rollback:** nothing is wired; stop using or discard the derived audit records. No check, branch protection, workflow, gate, flag or deploy state is changed by the pilot.

---

## 11. Questions for the reviewer (Kimi)

1. **Golden trio:** accept PR 701 (squash holds), PR 696 (two-parent merge holds), PR 760 (`STALE_TREE`) as the three compare runs, with the real late-check rows 703/766/764 covered by the replay/guard sets rather than swapping one in? (The trio covers both landing shapes and the stale-tree rejection; late-check is proven by real rows in T2/S-08.)
2. **Q2 default:** confirm the pilot should require `B_run == P` in strict mode (C-05 → `BASE_MOVED`, `content_only_holds` diagnostic) per your recommendation, or rule content-only primary (then C-05 becomes a diagnostic-only accept and nothing else changes)?
3. **Pass gate on proof-core vs strict:** accept T1–T5 (proof-core + guards) as the pilot PASS gate while T6 keeps strict `REUSABLE` at 0/70 until the WS G+11 manifest and C2 aggregate-script pins exist?
4. **Coverage:** are the 16 guard cases + 4 cutoff controls sufficient, or should any additional negative scenario be added before the pilot runs (e.g. two pending with same start time, `completed_at` null on a completed run, >100 check runs pagination)?

**Answers received (Kimi review `20261226T2056Z`, at `be180a7d1`).** Q1 **yes** — accept the golden trio PR 701 / 696 / 760 as proposed, with 703/766/764 kept in replay/S-08. Q2 **yes** — confirm strict default `B_run == P` (`BASE_MOVED` is a proof-core clause; `content_only_holds` diagnostic only). Q3 **yes** — accept proof-core T1–T5 as PASS while keeping strict `REUSABLE` 0/70; T6's zero-false-strict-`REUSABLE` invariant is mandatory for PASS (only a positive strict count is not required while manifest absent). Q4 **sufficient once P-1..P-5 land**, plus four boundary pins now recorded additively in §13 (A-01..A-05). The five text fixes P-1..P-5 are applied literally in rev 2 (§4.1, §4.3, §7 Step 4/7/9/10, §8.1, §8.2 T3/T4/T6, §9.1, §9.2).

---

## 12. Evidence index

- `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_DESIGN_2026-12-27.md` — design at `44192dbf1` (sections 3, 4.2, 4.3, 4.5, 6; findings F1–F9).
- `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` — baseline: `window`, `refs`, `landed_shape_70.per_pr` (70 rows incl. per-head check ids/times), `tested_tree_63.per_pr` (63 rows incl. trees, parents, `merge_after_ci_seconds`), `summary_70`, `summary_63`, `ordering_anomalies`, `pr760_example`, `limitations`, `captured_at_utc` `2026-12-26T18:05Z`. The sign of `merge_after_ci_seconds` is `merged_at − completed_at` (D-a).
- `_docs/agent-mailbox/20261226T1825Z-kimi-to-claude-coordinator-ANSWER-review-b4-evidence-reuse.md` — APPROVE-CONDITIONAL at `44192dbf1`/`cd26427f`, C1–C3, D-a/D-b, answers Q1–Q6.
- `_docs/agent-mailbox/20261226T2056Z-kimi-to-claude-coordinator-ANSWER-review-wsb-pilot-plan-be180a7d.md` — Kimi review of rev 1 at `be180a7d1`: **CHANGES_REQUESTED**, fixes P-1..P-5 (section 1), answers Q1–Q4 (section 2). P-1..P-5, the T6 wording and the Q4 boundary pins (§13) are applied literally in rev 2.
- `_docs/ci-cd/V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md` — manifest design (required-check names, policy version, trust boundary); `scripts/ci/expected-checks.json` absent at `dbf06f44` (CODE-READ).
- `scripts/ci/exact-head-gate.mjs` + `scripts/ci/V223_WS_A_reuse.mjs` — current head gate and WS-A candidate binding at `dbf06f44` (read only; not changed/imported).
- Plan-time read-only anchor re-check (26 Dec 2026 20:22–20:27Z): `gh api` PRs 701/696/760 (and 703 guard), their `ci-required` check runs, workflow runs `51880368122`, `51863406216`, `51966917387` (and `51893419452`), `/attempts/1/jobs` correlation, run logs (zip), git data API `git/commits/<M_run>` for the three tested merges (and PR 703 guard), plus local `git rev-parse`/`merge-tree --write-tree` on the fetched `origin/main` chain ending `dbf06f44` and the read-only `exact-head-gate.mjs` run on PR 701/696/760 (OK 3/3); all values in section 3 re-derived and equal to the baseline. No file outside this docs PR was modified; no write API was called.
---

## 13. Addendum A — Q4 boundary fixture pins (PRE-REGISTERED; additive, rev 2)

Kimi's review `20261226T2056Z` §2 Q4 asked for four small boundary cases to be pinned. They are **additive** pre-registered unit fixtures for the Phase-2 verifier; they do **not** change the T1/T2/T5 target sets or counts (T5 remains G-01..G-04, n=4; T3/T4 remain n=8 each) and are recorded in the results with `pilot.slot` = `A-01..A-05`. Expected results follow the §8.1 evaluation orders and the P-2 Step 4 decision table. All fixtures are synthetic and offline.

| ID | Fixture (synthetic; times relative to `decided_at = t`) | Expected cutoff reconstruction (C1) | Expected result |
|---|---|---|---|
| **A-01** (`G-03b`: pending `id` tie-break) | Two `ci-required` runs pending at `t` with **identical `started_at`** and different `id` (id 2001 started `t−40`, id 2002 started `t−40`; both `in_progress`, `effective_completed_at = null`) | both included; ascending-last by `(effective_completed_at ?? +Infinity, started_at, id)` → winner = **larger `id`** = `2002`; `winner_check_run_id = 2002` | `PENDING_CHECK` (deterministic block; winner id pinned to 2002) |
| **A-02** (`G-05`: completed `id` tie-break) | (i) Two effectively completed successes sharing **identical `completed_at` and `started_at`** with different ids (3001, 3002; otherwise valid P1 shape). (ii) One success (lower id 3001) and one non-success (higher id 3002) sharing identical `completed_at` and `started_at` | winner = **larger `id`** in both (3002); ascending-last `(effective_completed_at, started_at, id)` | (i) accepted at cutoff → `PILOT_CORE_HOLDS` on an otherwise valid shape (winner id 3002). (ii) `NON_SUCCESS_CHECK` (winner 3002 is the non-success). Never `LATE_CHECK`; never accepted in (ii) |
| **A-03** (`G-06`: raw `completed` with `completed_at == null`) | Raw check run `status: 'completed'`, `conclusion: 'success'` (or any), `completed_at: null`, `started_at` non-null and `<= decided_at`; selected winner | `effective_completed_at = null` → `effective_status = 'in_progress'` → winner is this pending run | `PENDING_CHECK` if selected winner — never `NON_SUCCESS_CHECK`, never `UNVERIFIABLE`. Separately pin: a run with `started_at == null` is `UNVERIFIABLE` per §4.2 `proof.cutoff.runs[].started_at` |
| **A-04** (`G-07`: >100 check runs — pagination, dedupe, truncation) | Synthetic two-page check-runs response: page 1 holds a stale earlier green (lower `id`, smaller `(effective_completed_at, started_at, id)`) and page 2 holds the true cutoff winner; include one duplicate check-run `id` appearing on both pages. Second variant: a page response that is ambiguous/truncated (no continuation proof or inconsistent total count) | paginate until the last page; merge all pages then dedupe by `id` (the duplicate id counts once in `proof.cutoff.runs`); winner = page 2's run; ambiguous/truncated response → `UNVERIFIABLE` per Step 2 | winner is page 2's run, not the stale page-1 green; `proof.cutoff.runs` has no duplicate rows; truncated/ambiguous → `UNVERIFIABLE` |
| **A-05** (`R-01`: corroboration-API refusal, C3 non-circularity) | Valid P1 fixture where both log SHAs are present and equal (`tested.log_uses_sha == tested.log_head_sha == M_run`), local git objects `B_run` and `H` are present and `T_computed` is computed, but `GET /repos/mshall/kiorly-clinic/git/commits/<M_run>` fails all 3 tries with `retry-after` (rate-limit) or 404 | `tested.object_corroborated = false`, `tested.object_tree_sha = null`, `tested.object_parent_shas = null`, `tested.object_tree_equals_computed = false`, `tested.object_parents_equal = false` (explicitly recorded, never a synthetic true) | proof-core verdict **unchanged**: for the valid P1 fixture still `PILOT_CORE_HOLDS` — never `UNVERIFIABLE` and never a synthetic `object_corroborated: true` |

**Operational notes from the review (not pass/fail conditions).**

- **Shared-budget caching.** T2 replay touches 70 PRs × (PR GET, check-runs, workflow run, attempt jobs, log zip, git commit corroboration) ≈ 350–420 REST calls in one pass, on top of golden re-checks if not cached. Cache Steps 2–6 GET results per immutable key (`(H)`, `(run_id, run_attempt)`, `M_run`) within the single pilot run (golden P1/P2/P3 are also replay rows — without caching they are fetched twice), and read `GET /rate_limit` (unmetered) before starting to defer cleanly (`BLOCKED`) rather than burning into rate limits or leaving half-fetched `UNVERIFIABLE` rows.
- **Log zip entry naming.** Locate the reusable-job log and the `ci-required` log by matching suffix/job name inside the zip (`*_CI test _ CI test.txt`, `*_ci-required.txt`) rather than hard-coding one exact zip entry name (job display names with spaces vary); exact zip entry naming is marked `UNVERIFIABLE` by the reviewer (no logs were downloaded in the review).
- **Dedupe by `id`.** Stated explicitly in §4.2 `proof.cutoff.runs`, §7 Step 2 and fixture A-04.

**Rev 2 local check (docs-only).** The §4.1 golden vector was recomputed locally on this machine with Python 3 `hashlib`/`json.dumps(sort_keys=True, separators=(',',':'))` and with `node v24.15.0` `JSON.stringify` of a recursively key-sorted object: both produce the identical 674-byte UTF-8 canonical JSON shown in §4.1 and `lookup_key = sha256:912223e3295cea5a6370c6af1768458fe7e42ce7237e3c8065834e03edc24eea`, with 15 leaf material fields. No GitHub API call, no workflow, no check/status and no code change was made for rev 2.
