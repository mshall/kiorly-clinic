# AH-C2 next-action map (C01 to C14, C15 founder-owned), 31 Dec 2026

Author: `claude` (docs only). **No criterion is claimed MET.** `scripts/separation/ah-c2-verify.mjs` is the only source of MET; nothing was written to the manifest, the evidence register or the queue. No AWS, MFA, apply, deploy, flag, window or secret was touched. Read-only: `git show origin/main:`, `gh pr view`, the verifier from a throwaway worktree.

## 0. Basis and verifier reading

| Item | Value | Label |
|---|---|---|
| Clinic `origin/main` read | `0caeb0323` at start (verifier worktree); later main commits are docs only (`c36f7a415`: mailbox REQUEST for IR re-review of workspace 650 at `33761268`) | MEASURED |
| Verifier | `node scripts/separation/ah-c2-verify.mjs` (offline, no `--reviews`, no `--remote-heads`), manifest sha256 prefix `27bc94989a2c`, exit code 1 | MEASURED |
| Verdict | `NO_GO`: `metOf14` 0, MET 0, NOT_MET 0, BLOCKED 1 (C04 `CANDIDATE_HEAD_UNSET`), NOT_RUN 13 (`NO_EVIDENCE`), C15 NOT_RUN | MEASURED |
| Matrix compared | `AH_C2_MATRIX_2026-12-31.md` (written at `c785d999b`, manifest prefix `67474dbcc8c9`) | CODE-READ |
| PR states | `gh pr view` on 31 Dec (section 1) | MEASURED |
| Queue | `_docs/agent-queue/WORK_QUEUE.md` at the main read above | CODE-READ |
| Sources | founder consolidated checklist, `Q794_SLICE2_DESIGN`, `G5_J2_RUNNER_PATH_DESIGN`, `DESIGNATED_TEST_ENV_DECISION_CARD`, `Q383_H0_REFREEZE_RUNBOOK`, `Q383_REFREEZE_RUNBOOK`, `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN`, `G2_OPTION_B_PERMISSION_SET_PROCEDURE`, `S10_TEST_SITES_SECRET_RUNBOOK`, `FC_STEP1_CREATE_ONLY_PROPOSAL_PREP`, `CP23_Q019_SSO_SITTING_PREP`, `B1_B4_WINDOW_READINESS`, `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP`, `C13_C14_RULINGS_STATUS_CHECK`, `LANDING_ORDER`, `H0_BLOCKERS_981_726_ANALYSIS` (all `_docs/separation/*_2026-12-31.md`) | CODE-READ |

Verifier changes since the matrix: manifest prefix moved (Clinic PR 1035, the pre-H0 manifest edit, is now MERGED), and C04 no longer reads `BLOCKER_RECORDED`; its only reason is `CANDIDATE_HEAD_UNSET`. All four `candidate.repos.*.sha` are still null (no freeze registered).

Founder sittings (consolidated checklist, section 3): **SSO-1** (one AWS SSO start, TEST: CP-23 steps 2 and 3, Q-019 `view=host`, F-c, S10, S04 if READY), **ADM-2** (control-plane super admin, step-up MFA: F-a gate record, F-b revoke), **SIG-3** (C15 signature, outside tooling). Founder execution status in that file: NOT READY for every action.

## 1. State changes the matrix does not yet show (MEASURED, `gh pr view`, 31 Dec)

| Item | Matrix says | Now |
|---|---|---|
| workspace 646, 649 | open, to be merged first | MERGED |
| workspace 650 (Q-524/Q-609) | draft, head `ea2ba7f0`, UNSTABLE | OPEN, not draft, `CLEAN`, head `33761268`; IR re-review requested (`c36f7a415`). Earlier head was CHANGES_REQUESTED for the `compute_host` `tofu test` size limit; whether `33761268` fixes it is UNVERIFIED |
| Clinic 981 (Q-532/Q-776) | draft | still DRAFT, `CLEAN`, head `b3d4064e`, far behind main; kimi ORDER `0caeb0323` to update it for H0 |
| BC 271 (Q-718/Q-767) | open, re-review pending | MERGED (`85286745`); specialist-review record completeness UNVERIFIED (Q-781) |
| BC 272 (Q-807) | not listed | OPEN, not draft, `UNSTABLE`, head `cb9f658e` (blocks activation, not merge) |
| BC 273 (Q-794 slice 1) | not listed | OPEN, DRAFT, `DIRTY`, head `84c62d15` (IR APPROVE exists at that head; a rebase voids it) |
| Marketplace 723 | open | MERGED |
| Marketplace 726 | draft | DRAFT, `DIRTY`; coordinator ORDER defers it |
| Marketplace 747 | not listed | OPEN, not draft, `CLEAN` (moves the Marketplace head if merged before H0) |
| Clinic 1035 (C4 manifest edit) | "manifest 3a edit not landed" | MERGED |
| Clinic 1037 (plan checker), 1039 (S10 saved-plan checker) | not on main | OPEN, not draft, `UNSTABLE` |
| Clinic 1044 (authz probe), 1046 (G5 allow-list), 1040 | not on main | OPEN, DRAFT, `CLEAN` |
| Clinic 995 (Q-431 P2) | held | OPEN, held for H0/R10 by its own text |

## 2. Per-criterion map

Legend. **Class** is the evidence class the manifest row requires. **Executable now** = one engineering action that needs no founder step and no TEST window. **NONE** means nothing the agents can run moves that criterion today. Queue rows and PRs are the owners' current records. Windows: B1 to B4 per `B1_B4_WINDOW_READINESS_2026-12-31.md`.

| C | State (verifier) | Class required | Single next action, executable NOW | Owner, queue row, PR or runbook | Founder-blocked (sitting or decision) | Dependency chain (to critical path) |
|---|---|---|---|---|---|---|
| 01 | NOT_RUN `NO_EVIDENCE` | TEST (switch-verify views, 3 distinct databases) | Complete the IR plus second non-author review of workspace 650 at `33761268` and have the coordinator `safe-merge` it (env rendering that keeps `provider.env` and `marketplace.env` apart from `platform.env`) | kimi/deepseek reviewers, IR, coordinator merge; Q-524, Q-609; `LANDING_ORDER` row 3 | SSO-1 (CP-23 steps 2 and 3 gate B1). B1 to B3 never run | 650 -> (H0) ; SSO-1 -> grant -> B1 -> B2 -> B3 (-> C1 final) |
| 02 | NOT_RUN | TEST (4 roles per database, 0 foreign secrets) | Clinic 981: merge main into the branch once, post the new head, get fresh kimi/deepseek and IR records, undraft, `safe-merge` after 650 (owner-map config) | kimi (order `0caeb0323`), deepseek, IR; Q-532, Q-776; H0 blockers doc section 2 | SSO-1 (CP-23 step 3 creates the role documents; Phase B roles absent on TEST). N7 old-role retirement is outside the metric but a mandatory C15 prerequisite (SEP-N7-H0 Option 2, 31 Dec), not a C02 or H0 blocker | 650 -> 981 -> (H0); SSO-1 -> B1 roles -> B3 write-env -> foreign-secret count at B4 |
| 03 | NOT_RUN (unregistered Q-597 one-table readback: jobs SELECT still allowed) | TEST (0 failures, denials at least 123 per database) | Land the saved-plan checker (Clinic 1037) and the offline authz probe (1044) after independent review; both are prerequisites for the agent-roles apply and for G-3, G-5 | deepseek authors, kimi/IR review; D2-G1 claim, Q-788, Q-790; `G2_OPTION_B_PERMISSION_SET_PROCEDURE`, `CP23_Q019_SSO_SITTING_PREP` | SSO-1: the Q-732 revoke is the same agent-roles apply (founder-run, saved plan, 0 destroy); G-2 narrow permission set creation is founder-only (REG-G2-PERMISSION-SET, Option B approved with conditions) | 1037 + 1044 -> SSO-1 apply -> Q-436 revoke -> rolecheck `view=all` -> Q-597 re-read -> registration after freeze |
| 04 | BLOCKED `CANDIDATE_HEAD_UNSET` | LOCAL or CI | Coordinator writes down, per PR, merge-or-defer for everything that moves a candidate head before H0 (Marketplace 726, 747; BC 272, 273; Clinic code PRs; 995 to 998 stay after H0), then runs the read-only rehearsal commands of `Q383_REFREEZE_RUNBOOK` section 8 on current heads | coordinator; Q-383 (DONE as a head-set document, not a freeze), Q-428/Q-780 (1035 merged); `Q383_H0_REFREEZE_RUNBOOK`, `C4_PRE_H0_MANIFEST_AND_REGENERATE_PREP`, `H0_BLOCKERS_981_726_ANALYSIS` | none | 650 + 981 merged -> H0 named and announced -> C4 regenerate (deepseek) -> kimi verifier ANSWER -> registration commit -> verifier. Registration of every other record also needs H0 |
| 05 | NOT_RUN | TEST (non-owned tables 0 or documented; quarantine 9,663 rows hash equal) | NONE (needs B3 and the P5a closure window; offline tooling and runbook are merged) | Marketplace 581, BC 177 (DRAFT, founder P5b gate); `C5_WINDOW_RUNBOOK_2026-12-28` | SSO-1 transitively (B3 -> B4). P5b drop is founder-gated (tail) | SSO-1 -> B1 -> B2 -> B3 -> B4 -> P5a window -> catalog diff |
| 06 | NOT_RUN | TEST (1 directory per database, 0 unfinished rows, checksums equal, `not_valid_constraints` 0) | Coordinator names an owner and opens a queue row for the B2 install image and its sha256 constant (`mp_b2_install_sha`); no such row was found in the queue (UNVERIFIED that none exists elsewhere) | coordinator assigns; Q-424 DONE (Clinic 991); `B1_B4_WINDOW_READINESS` section 1 | SSO-1 (B2 needs B1) | SSO-1 -> B1 -> B2 (needs the image) -> ledger status view in the B2 read slot |
| 07 | NOT_RUN (unregistered Q-425 scratch record, documented drift) | LOCAL or TEST (`migrate diff` exit 0 on 3 of 3; drift tables 0) | NONE. Q-495 (enforcement hardening) applies only if founder Option A is chosen | deepseek (Q-495 only if A); `C7_DRIFT_REDERIVATION_2026-12-28`, `C7_INSTALL_UPGRADE_DRIFT_PLAN_2026-12-28` | **Founder decision D1** (threshold text "drift tables 0" versus documented drift; class G). A decision only, not a sitting, and an answer does not make C7 pass. If it amends the manifest wording, that edit must land before H0 | D1 -> (Q-495 if A) -> manifest text PR before H0 -> run on 3 databases (LOCAL possible, TEST after B1) |
| 08 | NOT_RUN (Q-499 rehearsal was SCRATCH, not evidence) | TEST (`bad=[]`, orphans 0, `databases_checked` 3) | NONE (the 8 read-only commands need B3 and frozen writers) | kimi, deepseek; `C8_WINDOW_RUNBOOK_2026-12-28` | SSO-1 transitively | SSO-1 -> B1 -> B2 -> B3 -> run the read-only set at B4 |
| 09 | NOT_RUN (unregistered Q-382 loopback restore, source identity only) | TEST or TEST_SNAPSHOT | NONE. Q-384 BEFORE snapshot is BLOCKED on the protected tenant scope file | kimi; Q-384, Q-385 (BLOCKED, founder input); `AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28` | **Founder input**: create the private 0600 scope file and say only that it exists (not a sitting). AFTER snapshot needs B3, so SSO-1 as well | scope file -> Q-384 BEFORE -> H0 recorded -> SSO-1 -> B3 -> AFTER -> compare |
| 10 | NOT_RUN | TEST or TEST_SNAPSHOT (per tenant hashes equal; 0 rows lost or duplicated) | Re-review and CI repair of BC 272 (Q-807, `UNSTABLE`), and confirm the specialist clinical-safety, security and privacy reviews exist for the merged BC 271 head (Q-781) | deepseek, kimi, IR; Q-807, Q-781, Q-385 | Same scope file as C9; AFTER needs B3 (SSO-1) | BC 272 -> (H0 if it must be pinned) ; scope file -> BEFORE -> SSO-1 -> B3 -> AFTER |
| 11 | NOT_RUN | TEST (100% of probe samples 200; Provider outage at most 10 s) | NONE. The Q-019 reading request text is already prepared (`CP23_Q019_SSO_SITTING_PREP` section 3); the read itself needs a human-started host-role session | any agent posts the request; coordinator swap or idle-stop choice; Q-019; `C11_TEST_HOST_MEMORY_Q019_2026-12-28` | SSO-1 (host-role session shared with CP-23). A larger host (+30 USD/month) is founder-only | SSO-1 (Q-019) -> B3 dormant container -> B4 revoke -> probes |
| 12 | NOT_RUN | TEST (20 of 20 steps PASS, 0 requests to the Marketplace; founder session) | Rebase BC 273 (Q-794 slice 1, snapshot-only owner module, `DIRTY`) on BC main and get a fresh review; slice 2 then follows `Q794_SLICE2_DESIGN` order (BC merge -> version slot -> Marketplace pin and entry -> image -> workspace compose and Caddy) to remove the served-snapshot 404 | deepseek; Q-794, Q-795; `Q794_SLICE2_DESIGN`. In parallel (separate rows): G5 J2 runner path, Q-815, Clinic 1046, `G5_J2_RUNNER_PATH_DESIGN`; S04 PR set after designation, Q-819, `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN` | SSO-1: F-c register `kiorly-clinic`, S10, S04 approval; **ADM-2**: F-a gate record and F-b revoke; decisions: REG-AHC2-DESIGNATED-TEST-ENV (class D, Demo is not TEST per REG-DEMO-NOT-TEST), the G5 J2 secret-in-payload acknowledgement (class D), the S10 edge decisions | 273 -> slice 2 -> deploy (coordinator window) -> F-c step 4 readback -> P1/P2 -> F-a -> E2E -> F-b; S04 needs the designated TEST; all after B4 (Marketplace role revoked) |
| 13 | NOT_RUN | TEST (3 of 3 databases equal; RTO at most 300 s, PROPOSAL) | Confirm R2 (300 s TEST ceiling, ruled and review-passed) and land a reviewed manifest text PR that removes "PROPOSAL" from the row; this edit is refused after H0, so it must precede H0 | coordinator confirms; any agent authors the PR; Q-319 (PARTIAL), Q-377 (DONE); `C13_C14_RULINGS_STATUS_CHECK` section 2 | SSO-1 transitively: the first scheduled `kiorly_marketplace` dump needs B2 | R2 text PR -> H0 -> Q-319 heads; SSO-1 -> B1 -> B2 -> first dump -> restore-verify x3 |
| 14 | NOT_RUN | LOCAL or CI (100% required checks at the exact head; each negative control red) | Q-439 prerequisites that do not need frozen heads: confirm the R3 declared file is merged, refresh the stale R5 text in the matrix, and finish the dispatch and announcement drafts (`C13_RTO_AND_C14_DISPATCH_DRAFT`). Dispatch itself must be last and needs H0 | claude (Q-439 prerequisites), coordinator executes under R5 (V22.5-D8, class C); Q-451 to Q-453, Q-455 DONE; Q-454 PARTIAL | none, unless an MFA or protected-setting step appears (F3) | H0 -> R4 announce and push hold -> four dispatches (negative red, positive green) -> verifier. Must run last before C15 |
| 15 | NOT_RUN (not counted) | n/a | NONE. Not requested until 14 of 14 | founder | **SIG-3**, only after `ELIGIBLE_FOR_FOUNDER_SIGNATURE`: all 14 MET, two-family run byte-equal | all of C01 to C14 |

## 3. What is founder-gated, by sitting or decision

| Gate | Type | Criteria it holds | Notes |
|---|---|---|---|
| SSO-1 | sitting (AWS SSO, TEST) | C1, C2, C3, C5, C6, C8, C9 (AFTER), C10 (AFTER), C11, C12, C13 | Everything on the B1 to B4 chain depends on CP-23 step 3. Do not open SSO-1 for step 2 alone (checklist rule); schedule it only when the apply is READY (plan checker 1037 merged, independent plan review, G-2 permission set, window grant). All founder actions are still NOT READY |
| ADM-2 | sitting (control-plane super admin, step-up MFA) | C12 | F-a, then R0 readback and E2E (agent work), then F-b. F-c in SSO-1 must precede it |
| SIG-3 | sitting (signature) | C15 | Not requested before 14 of 14 |
| D1 | decision (class G) | C7 | Not a sitting. No sitting is needed for C7 itself if run on LOCAL |
| Scope file | founder input | C9, C10 | Not a sitting. Say only that the private 0600 file exists |
| REG-AHC2-DESIGNATED-TEST-ENV | decision (class D) | C12 (S04, G5 verification, F-a) | Recommended Option A (alias, no spend) plus an independent equivalence record; not decided |
| None | n/a | C4, C14 | Reachable by agents and the coordinator, after the head freeze |

## 4. Cross-cutting findings that change the order

1. **Freeze versus C12 code (ANALYSIS, not measured).** The Q-383 runbook says no code PR may merge after H0, and a candidate head that moves after the freeze breaks equality (and, for C9/C10 BEFORE evidence, invalidates it under the head-set invalidation rule). Q-794 slice 2, G5 J2 and the S04 PR set move Marketplace, backend-components, workspace or Clinic code. If H0 is named right after 650 and 981, those merges either wait or force a re-freeze. The coordinator decides the H0 placement; this map does not.
2. **Manifest wording edits are pre-H0 only.** Only `candidate.repos.*.sha` and `rows[*].evidence` may change after H0. Pending wording: C13 "PROPOSAL" removal; C7 text if D1 amends it; any C12 TEST wording from REG-DEMO-NOT-TEST (UNVERIFIED whether the row text needs it).
3. **Registration expiry.** The 28 Dec record is `STALE EXPIRED` at 31 Dec 22:30:11Z by the runbook's reading; it gives no credit today and must not be edited or refreshed. A new record carries its own 72 h from its own execution time.
4. **One apply serves two items.** CP-23 step 3 and the Q-732 option C revoke are the same agent-roles stack, same founder apply, one saved plan (consolidated checklist section 2). No separate Q-732 sitting.
5. **Shared chain.** C1 and C2 share the env chain (650, 981); C3 shares the agent-roles apply with B1; C9 and C10 share the scope file; C12 depends on B4 (Marketplace role revoked) and on three founder gates (designated TEST, ADM-2, G5 acknowledgement).

## 5. Shortest path to 14 of 14 (ordered; no step claims a criterion MET)

1. **Agents, now:** merge workspace 650 (IR plus second reviewer at the exact head, then coordinator `safe-merge`); update, re-review and merge Clinic 981; write the merge-or-defer list for every PR that moves a candidate head (Marketplace 726 and 747, BC 272 and 273, Clinic code PRs). Land the C13 wording PR and any other manifest wording edits.
2. **Coordinator, one quiet moment:** name and announce H0, run the Q-383 F-steps, C4 regenerate, kimi verifier ANSWER, registration commit, verifier. Expect C4 to be the first criterion able to reach MET (verifier decides).
3. **Agents, in parallel with 1 and 2 (no founder step):** land the plan checker 1037 and probe 1044; build the B3 preflight and replay documents, the executable `b4-verify` document and the B2 ledger hash record; name the B2 install image owner; BC 273 and Q-794 slice 2; G5 J2 PR (Q-815); S04 PR set once the TEST environment is designated; prepare the C14 dispatch text.
4. **Founder, no sitting:** decide D1 (C7), create the scope file (C9, C10), decide the designated TEST environment (C12), acknowledge G5 J2 (C12), decide the open S10 items.
5. **C9 and C10 BEFORE snapshots** (kimi, Q-384, Q-385) once the scope file exists and the heads are registered.
6. **Founder, SSO-1:** CP-23 step 2, then step 3 (saved plan, checker, independent review, apply), Q-019 `view=host`, F-c, and S10 and S04 if READY.
7. **Coordinator GRANT, then B1, B2, B3, B4** (B3 needs Q-019, the env chain, and the preflight and replay documents; B4 needs `b4-verify`). Evidence for C1, C2, C3, C5, C6, C8, C9 and C10 AFTER, C11 and C13 is produced and registered here, each against the frozen heads.
8. **Founder, ADM-2:** F-a, agent E2E steps, F-b. C12 20 steps in one run.
9. **C7** run (after D1; LOCAL on three databases is the cheapest class the manifest allows).
10. **C14**: R4 announcement and push hold, four dispatches, last before C15.
11. **Two-family run, then SIG-3** (C15), only after the verifier prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`.

## 6. Counts (derived from section 2)

| Measure | Count | Criteria |
|---|---|---|
| Criteria with an executable-now next action | **9 of 14** | C1, C2, C3, C4, C6, C10, C12, C13, C14 |
| Criteria with no executable-now action | 5 of 14 | C5, C7, C8, C9, C11 |
| Criteria that cannot move until a founder sitting (SSO-1, plus ADM-2 for C12) | **11 of 14** | C1, C2, C3, C5, C6, C8, C9, C10, C11, C12, C13 |
| Criteria waiting on a founder decision, not a sitting | 1 | C7 (D1) |
| Criteria with no founder step at all | 2 | C4, C14 (both after the head freeze) |
| C15 | founder-owned | SIG-3, not requested until 14 of 14 |

Reading note: "executable now" means preparatory or enabling work. For C1, C2, C3, C6, C10, C12 and C13 it does not make the criterion reachable without a sitting; for C4 and C14 it does. The 11 sitting-gated criteria include C9 and C10, which are also gated on the scope file. Counts are a reading of the documents named above, not a measurement of any criterion.

## 7. Non-claims

No criterion is MET, and no evidence class is held by any of the 14 in the verifier today. Merged code, merged PRs, a locked flag, a deploy build id or a scratch record is not runtime evidence. PR states are as read from `gh` on 31 Dec and move quickly; statuses of queue rows are as written at the main read above. UNVERIFIED items: whether workspace 650 at `33761268` fixes the size-limit finding, whether the BC 271 specialist-review record is complete, whether the R3 declared file is merged in all four repos, whether the B2 install image row exists, and whether the founder's SSO profiles resolve to the same login. Four statuses of this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
