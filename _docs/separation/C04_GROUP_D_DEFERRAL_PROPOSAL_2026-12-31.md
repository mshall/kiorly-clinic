# C04 Group D: deferral proposal (PROPOSED, NOT APPLIED), 30 Dec 2026, revision 2 (after review records 182/183)

Author: `claude-kiorly-master` (docs only). **Status: PROPOSED. Nothing here is a deferral.** A deferral takes effect only when (1) two reviewers who authored no commit on the PR concerned (section 4 column "Eligible reviewers"; fresh sessions `claude-independent-reviewer-186` and `-187`, names -184/-185 are reserved for Clinic PR 1062) approve this proposal by mailbox ANSWER, and (2) the coordinator writes the deferral ANSWER and passes the exact `repo#n@head` list to `scripts/separation/h0-m-blocking.mjs --deferred`. No comment, close, merge or push was made on any of the 11 PRs. No freeze, manifest or evidence write. Founder-class items (decision classes D/E/F/G) are not touched: 581 and 177 are listed UNDETERMINED and not proposed.

Revision 2 (this text) closes review findings C1 to C4 of records 182/183 (commit `d98b86362`): live counts refreshed from `h0-m-blocking.mjs`, reviewer eligibility recomputed from commit authorship, explicit outcome label per PR, 726 relabelled CLOSE_AS_SUPERSEDED, schema note kept honest. Per-PR heads were re-read from the script output at 16:05Z to 16:09Z and equal the heads below.

Labels: MEASURED = `gh` read at 2026-12-30T15:57Z to 16:00Z (moves with every push and merge). CODE-READ = file at Clinic `origin/main` `2c8afad4c`. ANALYSIS = reasoning. UNDETERMINED = cannot be decided from what I read; what is missing and who can answer is stated.

## 1. What a valid deferral requires (CODE-READ, `Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md`)

| Question | Answer in the decision doc |
|---|---|
| What counts | 1.1 table: `M_blocking` = PRs in `M` "neither merged nor deferred in writing (an ANSWER quoting `H0_MERGE_OR_DEFER_LIST` section 2 rows)". 3.3: "a freeze is not requested to include a merely-useful PR: it is deferred in writing unless it appears in 1.2 or satisfies a criterion" |
| Who | The doc names no individual. The deferral is a mailbox ANSWER; `H0_MERGE_OR_DEFER_LIST` is "a recommendation to the coordinator, who names H0", and the coordinator ORDER `20261230T1050Z` treats deferral as the coordinator's act. This proposal therefore asks the coordinator to write the ANSWER after an independent review |
| Evidence | Quote the row of `H0_MERGE_OR_DEFER_LIST_2026-12-31.md` section 2; 3.3 forbids "convenience", "a PR became ready" or "the record is about to expire" as a reason. A deferral names the PR "exact `repo#number`, plus head if the deferral binds one" |
| Record format | The doc prescribes only: a mailbox ANSWER, front matter per the mailbox README, one row quoted per PR, `repo#n` or `repo#n@<40 hex>` in the `--deferred` argument. **It prescribes no field schema beyond that.** The six columns in section 4 are a proposal, not a quotation of a prescribed schema |
| How the script consumes it | `h0-m-blocking.mjs` `parseDeferred`: regex `^(clinic|marketplace|provider-services|backend-components)#(\d+)(?:@([0-9a-f]{40}))?$`; `evaluate()` removes from `blocking` every in-`M` PR matching repo, number and (if given) head. A head-bound entry stops matching when the PR is pushed, so the PR returns to `M_blocking` |
| The bug | CODE-READ `evaluate()`: the filter ignores `reasons`, so a deferral also hides a PR whose classification is `no file list (fail closed)` (UNKNOWN_FILES). PR 1069 (open draft, head `fb9f64ed2bca356b3eb9a2882ac5297b41eab61b`, MEASURED 16:00Z) fixes this. **Rule for this proposal: a deferral applies only to a PR whose classification is KNOWN.** For the four Clinic PRs the file list was read from `pulls/<n>/files` (section 3), so it is known. Non-Clinic PRs are in `M` by key, with no file list needed. Use head-bound entries so a push voids the deferral |
| Never | 3.3: no merge to a key, no rebase of an in-scope PR, no force-push during a freeze. 1.4: a deferred PR that must still merge to produce `H1` is named "deferred from H0 AND to be merged" |

## 2. Verdict summary

Outcome labels (one per PR): **DEFER** (leaves `M_blocking` by a written, head-bound deferral; sub-class HOLD-AND-MERGE-LATER = "deferred from H0 AND to be merged", or NEVER-MERGE-RED-VEHICLE = closes unmerged later), **CLOSE_AS_SUPERSEDED** (content already on the target `main`; the owner closes it, a separate verified step after this proposal is re-approved), **MERGE** (merge before H0), **KEEP_BLOCKING** (stays in `M_blocking`), **UNDETERMINED** (cannot be decided from what I read; what is missing and who answers is stated).

| Outcome | Count | PRs |
|---|---|---|
| DEFER | **7** | Clinic 995, 996, 997, 998 (HOLD-AND-MERGE-LATER); Marketplace 706; backend-components 255, 240 (NEVER-MERGE-RED-VEHICLE) |
| CLOSE_AS_SUPERSEDED | **1** | Marketplace 726 (its three commits are on Marketplace `main` through merged 749) |
| MERGE | 0 | none |
| KEEP_BLOCKING | 0 | none; the three UNDETERMINED stay in `M_blocking` by default until decided |
| UNDETERMINED | **3** | Marketplace 748, 581; backend-components 177 |

No PR is NOT-DEFERRABLE on a genuine separation dependency (0 found). Test applied to each PR: T1 no AH-C2 criterion C1 to C14 in `ah-c2-manifest.json` or its evidence plans names the PR as required; T2 not a dependency of Q-794/S11, S04/C12, S10, SSO-1, ADM-2 (searched `_docs/separation` for the PR number, the Q-number and the P5b term across the S04, S10, S11, SSO1/ADM-2, CP23, Q794, G2, G5, Q732, Q788, B1 to B4 and C12 files; hits exist beyond the lines quoted in section 3, for example `H0_BLOCKERS_981_726_ANALYSIS`, `AH_C2_NEXT_ACTION_MAP`, `S0_HEAD_SET_REFRESH_READINESS`, `AH_C2_MATRIX`, `P12_16_OWNER_OPS_N6_N7_PR4_DESIGN`, `LANDING_ORDER`, and review record 182 read each: none makes any of the 8 a prerequisite, they all say defer, hold, never-merge or "not on the critical path"); T3 a coordinator ruling or triage row says hold or never merge; T4 live state still matches (open, head unchanged). Note: for non-Clinic keys every merge moves a candidate head (strict equality), so "outside the freeze set" can only mean "no criterion needs it", never "its paths are irrelevant".

## 3. Live facts and decision per PR (MEASURED 15:57Z to 16:00Z; heads re-read 16:05Z to 16:09Z via the script, unchanged)

All 11 are still OPEN; none merged or closed since the plan. Heads equal the plan's section 6. Author column = branch prefix only (the GitHub login is the shared `mshall`); real commit authors are in section 3.2.

| PR | Author (branch) | Draft | Head (full) | Merge state | Paths touched (MEASURED) | Verdict |
|---|---|---|---|---|---|---|
| clinic#995 | deepseek (`deepseek/q431-p2`, base `main`) | no | `46038b5a435d24ca3a2f793f2905b41a8de92c0e` | UNKNOWN | `scripts/ci/ip-impact-rules.json`, `scripts/ci/ip-impact.mjs`, `scripts/ci/ip-impact.test.mjs` | DEFER |
| clinic#996 | deepseek (`deepseek/q431-p3`, base `deepseek/q431-p2`) | no | `55c31ce7512a02fd31db3d83378be4b83c9ef759` | CLEAN | `README.md`, `_docs/ip-governance/IP_EXPOSURE_LOCAL_PREFLIGHT_RUNBOOK.md`, `scripts/ci/ip-preflight-hook.sh`, `scripts/ci/ip-preflight.mjs`, `scripts/ci/ip-preflight.test.mjs` | DEFER |
| clinic#997 | deepseek (`deepseek/q431-p4`, base `deepseek/q431-p3`) | no | `28bc65e89bebad069542386a1649d0a1395fc3b8` | CLEAN | `.github/workflows/ip-exposure-premerge.yml`, `README.md`, `_docs/ip-governance/IP_EXPOSURE_PREMERGE_RUNBOOK.md`, `scripts/ci/ip-premerge.mjs`, `scripts/ci/ip-premerge.test.mjs`, `scripts/ci/safe-merge.sh`, `scripts/ci/safe-merge.test.mjs` | DEFER |
| clinic#998 | deepseek (`deepseek/q431-p5`, base `deepseek/q431-p4`) | no | `3132be7425fdb951a4464d63b6a97abb2b440952` | CLEAN | `.github/workflows/ip-exposure.yml`, `README.md`, `_docs/ip-governance/IP_EXPOSURE_POSTMERGE_RUNBOOK.md`, `scripts/ci/ip-premerge.mjs`, `scripts/ci/ip-premerge.test.mjs`, `scripts/ci/safe-merge.sh`, `scripts/ci/safe-merge.test.mjs` | DEFER |
| marketplace#748 | claude (`claude/q771-remote-env-check`) | yes | `529ca4d6aeab4dc8400ea41466995f9336d5e49f` | CLEAN, `ci-required` SUCCESS | `.github/workflows/ci.yml`, `scripts/separation-env-check.mjs`, `scripts/separation-env-check.test.mjs` | UNDETERMINED |
| marketplace#726 | cursor (`cursor/q338-psp-ingress-failclosed`) | yes | `9ba9437478e4d13b684eefc2c2ce120006f3bd93` | DIRTY | `apps/api/src/psp-ingress-guard-root.ts`, `apps/api/src/psp-ingress-guard-root.unit.spec.ts`, `apps/api/src/service-bootstrap.ts` | CLOSE_AS_SUPERSEDED |
| marketplace#706 | cursor (`cursor/q091-p12-16-owner-ops`) | yes | `a72fc6b60f6829bf352f30eefa444476f3d8488a` | DIRTY | `apps/api/boundaries/ownership-registry.json`, `apps/api/src/growth/rewards/reward-rc4-owner.ts`, `.../reward-rc4-owner.unit.spec.ts`, `apps/api/src/service-profile/commissions-s5.unit.spec.ts` | DEFER |
| marketplace#581 | claude (`claude/w566-p5b-draft`) | yes | `75b2a87256d19c5d0a707ac8442e9c6c174ff620` | DIRTY | 19 files: schema, boundaries maps, `data-split.mjs`, P5a quarantine migration, baseline migration, `libs.lock.json` and tests | UNDETERMINED (founder-class G) |
| backend-components#255 | kimi (`kimi/q125-keyid-signature-design`) | yes | `2a1818dff148a0f4313c19039e4f8a8994bfee9e` | UNSTABLE | `docs/PORT_KEY_ID_SIGNATURE_V2_DESIGN.md`, `src/service-ports/port-signing-key-id.unit.spec.ts` | DEFER |
| backend-components#240 | cursor (`cursor/q091-p12-16-owner-ops`) | yes | `3761bee950f9c907999882dc84dbc8567262d5cc` | CLEAN | `own.json`, `src/common/ports/owner-port-catalogue.ts`, `src/pay/pay-public.ts`, `src/pay/pay-reads*.ts` (4 files, 8 in all) | DEFER |
| backend-components#177 | claude (`claude/w566-p5b-lists`) | yes | `5844b6812966a8e9b9ed6ab84eb3d2dd53e36930` | DIRTY | `CHANGELOG.md`, `package.json`, `src/common/ports/owner-reads.port.ts`, 2 specs | UNDETERMINED (founder-class G) |

Clinic file lists: complete (3, 5, 7, 7 files; far below the API cap 3000), so classification is KNOWN. In `M` because they are outside `_docs/` (995 to 998) per the chain rule `R1_INPUT_PATH_CHANGED`/non-docs rule, not because of an unknown list.

### 3.1 Evidence per verdict

**Clinic 995 to 998 (DEFER, HOLD-AND-MERGE-LATER).**
T1: `ip-exposure.yml` already exists on `main` (CODE-READ `.github/workflows/`), so the C14 and P9 requirement "`ip-exposure` green at each head" (R8) is about the existing post-merge workflow, not these PRs. `COORDINATOR_RULINGS_BATCH_2026-12-28.md` line 106: the existing workflow stays post-merge-only "until" the trusted pre-merge layer (Q-431) lands; "until then the post-merge result is read under R8". `AH_C2_CODE_GAP_MAP_2026-12-30.md` line 81 lists 995 to 998 under "Deferred after closure, not needed". T2: `S11_PREREQUISITE_STATUS_2026-12-30.md` line 36: "995-998 ... Not S11 blockers"; no hit in the S04, S10, SSO-1, ADM-2, Q-794 files. T3: all four titles carry `[HELD for H0/R10]`; `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md` line 23: "coordinator merges it only AFTER the H0 registration chain"; `Q383_H0_REFREEZE_OPS_READY_2026-12-31.md` line 111: "no merge before H0". Positive side effect: 997 and 998 change `scripts/ci/safe-merge.sh`, the gate every other PR uses; deferral keeps that gate unchanged during the freeze. Mechanical note: 996 to 998 are stacked on non-`main` bases; after 995 merges they must be retargeted and re-reviewed (a push voids head-bound reviews).

**Marketplace 726 (CLOSE_AS_SUPERSEDED, not DEFER).**
Evidence (MEASURED 16:07Z, `gh api`): PR 749 is MERGED (2026-12-30T14:38:05Z, squash commit `cbb6ba39d05724e13d136bb6280195611cc363ff`). Its first three commits have the same SHAs as 726's three commits: `ace6db1d190e1d6c59435dc9d70ac1b1b506900c`, `39631aac1c58c60a0ad38e98f6fa47c82c4c589d`, `9ba9437478e4d13b684eefc2c2ce120006f3bd93`, and the per-commit patch hashes (sha256 of the diff and added/removed lines of each commit patch) are identical for 726 and 749 (`796201bb5f7c`, `75e4b6e514c3`, `b00ecc040ea9`, first 12 hex). Wording correction from review: the three commits are on `main` **by content, not by ancestry**: `main` holds the squash commit, so `compare main...9ba94374` shows 3 ahead and 30 behind (diverged) and 726 is DIRTY. Review record 182 also compared the three files at `9ba94374` with `main` and found every line present only in 726 rewritten by later merged work (inbox-gating predicate, `assertMarketplaceProductionSecrets`, the pay-admin-owner client), none lost. So merging 726 adds nothing. `H0_BLOCKERS_981_726_ANALYSIS` line 76 ("merges only after ... as a stack with 749") and the `H0_MERGE_OR_DEFER_LIST` row 726 ("DEFER-AFTER-CLOSURE") are stale. Outcome: the owner (cursor or the coordinator) closes 726 as superseded by 749. **That closure is a separate verified step after this proposal is re-approved; this document does not close, comment on or push to 726.** Until it is closed 726 stays in `M_blocking` (it is not in the DEFER argument of section 4); once closed it leaves the open-PR set. The Q-770 note (owner side not built) is separate work, not 726.

**Marketplace 706 (DEFER, NEVER-MERGE-RED-VEHICLE).** `COORDINATOR_RULING_R10_S0_INVALIDATION_2026-12-28.md` section 4: "Never-merge list (before or after S0): ... Marketplace PR 706 (red vehicle)". `DRAFT_PR_TRIAGE_2026-12-31.md`: INTENTIONAL_DRAFT, "never-merge red-first vehicle, no rebase", closes unmerged at PR-4 landing or 2027-01-31 (that date is the triage's own term, not an input to any gate here). No criterion cites it.

**backend-components 240 (DEFER, NEVER-MERGE-RED-VEHICLE).** Same R10 list: "backend-components PR 240 (red vehicle, `it.failing`)". Triage: INTENTIONAL_DRAFT, never-merge red-first vehicle. `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` line 147 lists 240 among "Open prerequisite PRs" for the C10 window, but as a design vehicle (R10: each implementation is a NEW PR), so it needs no merge.

**backend-components 255 (DEFER, NEVER-MERGE-RED-VEHICLE).** Triage: Q-125 "DONE row scope; row F: leave draft, never merge", two red tests fail by design (`unit` and `ci-required` red, MEASURED UNSTABLE). `RISK4_PR_ANSWER_COVERAGE` shows an APPROVE at this head by deepseek. No separation doc outside the triage and sweep cites it. Its deferral rests on the triage only (255 is not on the R10 never-merge list) plus an APPROVE by deepseek at this head; that is acceptable for DEFER but is stated here.

**Marketplace 748 (UNDETERMINED).** Facts: Q-771 read-only pre-deploy env check, CI green, kimi CHANGES_REQUESTED (`20261230T0945Z`: B1 symlink false pass, B2 `audit-drain` false pass), IR-4 APPROVE with notes (`20261230T0955Z`), no push since; Q-806 (deepseek) tracks the fix. PR 723 (the boot rules it checks) is MERGED on Marketplace `main` (`8d9debce`, 09:26Z). `LANDING_ORDER` row 5: "env check Q-771 before any deploy". `H0_MERGE_OR_DEFER_LIST` row 748: DEFER, "coordinator to confirm", and "Whether any B-window deploys a Marketplace image from the frozen head is UNVERIFIED; if yes, this becomes MERGE-BEFORE-H0". I found no document that answers that. If a window deploys Marketplace `main` (C12 needs Marketplace PRs 752 and the BC pin, merged), 748's check is required first and it can only run read-only from a head that has open CHANGES_REQUESTED defects. **Missing:** the coordinator's statement of which Marketplace image (if any) the B and C12 windows deploy, and Q-806's outcome. **Who:** coordinator, then deepseek (Q-806). Not NOT-DEFERRABLE yet: the PR is not mergeable as it stands and the check can be run from a recorded head SHA.

**Marketplace 581 and backend-components 177 (UNDETERMINED, founder-class G, not proposed).** Evidence both ways. For deferral: R10 ruling "581 (held until the P5a re-run passes, never merged before S0)"; triage: INTENTIONAL_DRAFT (founder P5b gate), Marketplace `main` still has `model VerticalBooking`; the C5 runbook line 69: P5b drop is "founder only, class G ... not a precondition if the threshold stays 0 or documented"; the manifest row 5 thresholds (`nonowned_tables_undocumented == 0`, quarantine rows 9663, hash equal) do not name them. Against: `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` lines 82 and 160 list 581 and 177 as "Open prerequisite PRs" of the C5 window and of the V9 "delegate-removed boot", and `AH_C2_CLOSURE_PLAN_2026-12-27.md` line 59 says that boot "needs Marketplace 581 and backend-components 177 deployed". If either merges after `H0` to satisfy C5, C11 or C13, Marketplace/BC `main` move and `MOVED_REMOTE` forces `H1` (decision doc 1.4). The C5 runbook row R1 (ruling 4c, owner of `VerticalBooking`: MAP says MARKETPLACE, closure text says Provider-owned) is "founder-tied, not ruled". **Missing:** (a) coordinator: whether the C11/C13 acceptance actually needs the delegate-removed boot (the manifest thresholds for rows 11 and 13 do not say so, the closure plan does); (b) founder: ruling 4c and the P5b gate. **Who:** coordinator for (a), founder for (b). Both PRs also have staleness (581 `ci-required` FAILURE `api`, DIRTY; 177 DIRTY, version slot stale) and need repair when released (triage), so merging before H0 is not viable either way.

### 3.2 Commit authorship per PR (MEASURED 16:05Z, `gh api pulls/<n>/commits`: author and committer names, both counted)

An agent that authored or committed any commit on a PR is disqualified from reviewing that PR's deferral. Commits by the shared identity `Mohamed Shall` (login `mshall`) cannot be attributed to an agent from git; the branch prefix is the only hint and is recorded, but the shared identity disqualifies no named agent by itself.

| PR | Commit authors / committers | Disqualified agents |
|---|---|---|
| clinic#995 | deepseek (8) | deepseek |
| clinic#996 | deepseek (10) | deepseek |
| clinic#997 | deepseek (4) | deepseek |
| clinic#998 | deepseek (6) | deepseek |
| marketplace#726 | cursor (2), deepseek (1, `9ba94374`) | cursor, deepseek |
| marketplace#706 | `Mohamed Shall` (10, branch `cursor/...`), kimi (1) | kimi (cursor by branch prefix) |
| marketplace#748 | `Mohamed Shall` (1, branch `claude/...`) | none by name (claude by branch prefix) |
| marketplace#581 | `Mohamed Shall` (20, branch `claude/...`) | none by name (claude by branch prefix) |
| backend-components#255 | kimi (1) | kimi |
| backend-components#240 | `Mohamed Shall` (5, branch `cursor/...`), kimi (1) | kimi (cursor by branch prefix) |
| backend-components#177 | `Mohamed Shall` (9, branch `claude/...`), cursor (1) | cursor (claude by branch prefix) |

### 3.3 Verbatim `H0_MERGE_OR_DEFER_LIST_2026-12-31.md` section 2 rows (CODE-READ at Clinic `main` `78b65c0f1`)

The decision doc requires the deferral ANSWER to quote the H0 list row per PR. The list labels all of these DEFER-AFTER-CLOSURE (its wording means "merge only after closure"); this proposal narrows the class per PR as stated in section 4, and 726 is now superseded (the list row is stale for it).

- Lines 41 and 42 (995; 996, 997, 998): `DEFER-AFTER-CLOSURE | Held for H0/R10 by its own text; touches scripts/ci/**. Serves the IP programme, not an AH-C2 criterion` and `same; 997/998 change workflows, so retarget and re-review after 995`.
- Line 57 (726): `DEFER-AFTER-CLOSURE | Landing order row 7 and the H0 blockers analysis: out of pre-S0, draft, one conflicting file; Q-768/769/770 needed before the pay role can go REMOTE. Defer in writing` (superseded by merged 749, see 3.1).
- Line 60 (706): `DEFER-AFTER-CLOSURE | red-test draft, no criterion`.
- Line 70 (255, 240): `DEFER-AFTER-CLOSURE | red-test drafts, no criterion`.
- Not proposed: line 59 (748, "coordinator to confirm"), line 61 (581), line 71 (177): see 3.1.

## 4. Proposed records (PROPOSED, NOT APPLIED)

Each record is a block in the future coordinator ANSWER. `head` is the full 40-hex at the time of this record (MEASURED 2026-12-30T16:05Z to 16:09Z); `--deferred` takes `repo#n@head`. **Do not apply a record for a PR whose head has moved since: re-read first (`gh pr view <n> -R <repo> --json headRefOid`).** "Eligible reviewers" is computed from section 3.2 (no authored or committed commit on that PR); `claude-independent-reviewer-186` and `-187` are fresh sessions, free of every PR here (-184/-185 are reserved for Clinic PR 1062). Reviewers 182 and 183 are not reused.

| # | `repo#n@head` | Outcome | Reason with evidence (section 3.1) | Eligible reviewers | Expiry condition (no calendar term) | Owner |
|---|---|---|---|---|---|---|
| 1 | `clinic#995@46038b5a435d24ca3a2f793f2905b41a8de92c0e` | DEFER (HOLD-AND-MERGE-LATER) | Q-431 P2; held by its own title for H0/R10; no criterion; `ip-exposure.yml` already on main; code gap map line 81 | kimi, IR-186, IR-187 | Released only after the F12 closure ANSWER (verifier run, registration chain) is on Clinic `main`; a push voids it | deepseek |
| 2 | `clinic#996@55c31ce7512a02fd31db3d83378be4b83c9ef759` | DEFER (HOLD-AND-MERGE-LATER) | Q-431 P3, stacked on 995; same evidence | kimi, IR-186, IR-187 | Same as 1, plus 995 merged and 996 retargeted to `main` and re-reviewed | deepseek |
| 3 | `clinic#997@28bc65e89bebad069542386a1649d0a1395fc3b8` | DEFER (HOLD-AND-MERGE-LATER) | Q-431 P4; changes `safe-merge.sh` (the merge gate) and adds a workflow; held; same evidence | kimi, IR-186, IR-187 | Same as 2, plus 996 merged | deepseek |
| 4 | `clinic#998@3132be7425fdb951a4464d63b6a97abb2b440952` | DEFER (HOLD-AND-MERGE-LATER) | Q-431 P5; changes `ip-exposure.yml` and `safe-merge.sh`; held; same evidence | kimi, IR-186, IR-187 | Same as 3, plus 997 merged | deepseek |
| 5 | `marketplace#726@9ba9437478e4d13b684eefc2c2ce120006f3bd93` | **CLOSE_AS_SUPERSEDED** (not in the DEFER argument) | Three commits already on `main` via merged 749 (same SHAs and patch hashes, section 3.1); DIRTY; merging adds nothing | kimi, IR-186, IR-187 (cursor and deepseek authored) | Closed by the owner after re-approval of this proposal (separate verified step); a diff `main...726` showing content not on `main` would void this label and force a re-decision | cursor, coordinator |
| 6 | `marketplace#706@a72fc6b60f6829bf352f30eefa444476f3d8488a` | DEFER (NEVER-MERGE-RED-VEHICLE) | R10 section 4 never-merge list, triage row F | deepseek, IR-186, IR-187 (kimi authored one commit) | Never merges; expires when the PR-4 implementation lands as a NEW PR and 706 is closed unmerged | cursor |
| 7 | `backend-components#255@2a1818dff148a0f4313c19039e4f8a8994bfee9e` | DEFER (NEVER-MERGE-RED-VEHICLE) | Q-125 design plus intentional red tests; triage "leave draft, never merge"; no criterion cites it (not on the R10 list) | deepseek, IR-186, IR-187 (kimi authored) | Never merges as is; expires when an implementation PR supersedes it | kimi |
| 8 | `backend-components#240@3761bee950f9c907999882dc84dbc8567262d5cc` | DEFER (NEVER-MERGE-RED-VEHICLE) | R10 section 4 never-merge list (`it.failing`), triage row F | deepseek, IR-186, IR-187 (kimi authored one commit) | Never merges; expires when the implementation lands as a NEW PR | cursor |
| 9 | `marketplace#748@529ca4d6aeab4dc8400ea41466995f9336d5e49f` | UNDETERMINED | See 3.1: whether any B or C12 window deploys a Marketplace image from the frozen head is UNVERIFIED | n/a | Missing: the coordinator's statement of which Marketplace image (if any) the B and C12 windows deploy, and Q-806's outcome. Answers: coordinator, then deepseek (Q-806). Stays in `M_blocking` meanwhile | deepseek |
| 10 | `marketplace#581@75b2a87256d19c5d0a707ac8442e9c6c174ff620` | UNDETERMINED (founder class G, not proposed) | See 3.1 | n/a | Missing: (a) coordinator: whether C11/C13 acceptance needs the delegate-removed boot; (b) founder: ruling 4c and the P5b gate. Stays in `M_blocking` meanwhile | claude |
| 11 | `backend-components#177@5844b6812966a8e9b9ed6ab84eb3d2dd53e36930` | UNDETERMINED (founder class G, not proposed) | See 3.1 (same gate as 581) | n/a | Same as 10 | claude |

Resulting `--deferred` argument if the reviewers approve records 1 to 4 and 6 to 8 (seven entries; 726 is NOT in it, it is closed, not deferred):
`clinic#995@46038b5a435d24ca3a2f793f2905b41a8de92c0e,clinic#996@55c31ce7512a02fd31db3d83378be4b83c9ef759,clinic#997@28bc65e89bebad069542386a1649d0a1395fc3b8,clinic#998@3132be7425fdb951a4464d63b6a97abb2b440952,marketplace#706@a72fc6b60f6829bf352f30eefa444476f3d8488a,backend-components#255@2a1818dff148a0f4313c19039e4f8a8994bfee9e,backend-components#240@3761bee950f9c907999882dc84dbc8567262d5cc`

Effect (MEASURED 2026-12-30 16:05Z to 16:09Z with `node scripts/separation/h0-m-blocking.mjs`, Clinic `main` `78b65c0f1`): **20** PRs in `M_blocking` live. With the seven-entry argument above: **13** remain (rc 1). After 726 is also closed by its owner: **12** remain (A to C, E: 141, 748, 581, 177). The plan's earlier 22 (and 21) and 14 are superseded; the script output at the time of use is the only authority and every number here moves with each push, merge and close (since the plan was written 1064 merged and 1038 closed).

## 5. What the reviewer is asked to check

1. Each DEFER verdict (995 to 998, 706, 255, 240): do the cited lines say what section 3.1 claims (R10 section 4 never-merge list; triage rows; `COORDINATOR_RULINGS_BATCH` line 106; `S11_PREREQUISITE_STATUS` line 36; code gap map line 81)?
2. 726 (CLOSE_AS_SUPERSEDED): confirm independently that 749's commit list contains 726's three commits (same SHAs, same patch hashes) and that `main` holds the guard files (`gh api repos/mshall/kiorly-marketplace/pulls/749/commits`); and confirm 726 is correctly absent from the DEFER argument.
6. Section 3.2 and the "Eligible reviewers" column: recompute commit authorship per PR (`gh api repos/mshall/<repo>/pulls/<n>/commits`) and confirm no listed reviewer authored or committed on that PR.
7. Section 4 counts: re-run `node scripts/separation/h0-m-blocking.mjs` (20 live) and with the seven-entry `--deferred` argument (13).
3. The searches for T2 (any dependency on Q-794/S11, S04/C12, S10, SSO-1, ADM-2): find a counter-example or confirm none.
4. The three UNDETERMINED items: is there evidence in the repo that decides them that I missed?
5. The head SHAs still equal the live heads at review time.

## 6. Not claimed

No deferral is in effect. No review is claimed. No criterion is MET. The decision doc prescribes no field schema for a deferral record; the record columns of section 4 (`repo#n@head`, outcome, reason, eligible reviewers, expiry condition, owner) are a proposal of mine, not a prescribed schema. The outcome labels DEFER / CLOSE_AS_SUPERSEDED / MERGE / KEEP_BLOCKING are this proposal's vocabulary; the decision doc and the H0 list use only DEFER-AFTER-CLOSURE. I did not read the diffs of the 11 PRs beyond file names (their content was not needed for the criterion test), except the commit lists of 726 and 749. The reading of `ah-c2-manifest.json` rows 5, 9, 11, 12, 13, 14 and the closure documents is by threshold and blocker text, not a full evidence audit. `mergeStateStatus` UNKNOWN is GitHub's lazy value. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_DEPLOYED; AH-C2 = no criterion MET.
