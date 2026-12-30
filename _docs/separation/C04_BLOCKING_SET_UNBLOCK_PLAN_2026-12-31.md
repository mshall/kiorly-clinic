# C04 blocking set (M_blocking): unblock plan (30 Dec 2026, read 15:52Z to 15:56Z)

Author: `claude-kiorly-master` (docs only). **Plan only. No merge, no comment, no push to any PR branch, no close, no review record, no freeze, no manifest or evidence write, no deploy, no AWS call, no secret.** C04 stays `BLOCKED CANDIDATE_HEAD_UNSET`; no criterion is claimed MET (only `node scripts/separation/ah-c2-verify.mjs` prints MET).

Labels: MEASURED = live `gh` / `h0-m-blocking.mjs` read at the time above (moves with every push and merge; re-run at F0). CODE-READ = file read at Clinic `origin/main` `0c79ea961`. FIXTURE_TESTED / UNVERIFIED as stated. UNKNOWN = not determinable from what I read; not guessed.

Per-criterion executable matrix (C01..C15, evidence contract, blocker class, owner, next action): `AHC2_CRITERIA_EXECUTABLE_MATRIX_2026-12-31.md` (30 Dec 2026, read 16:54Z).

**Update (30 Dec 2026, Group D applied).** Review records -186/-187 APPROVED the Group D proposal (Clinic main `83135445d`). Applied: Marketplace 726 CLOSED as superseded by merged 749 (verified: its three commits have identical SHAs to 749's first three; compare 726 head...749 head = 31 ahead, 0 behind, so no unique commit or hunk; branch not deleted). Seven deferrals recorded in `_docs/separation/C04_DEFERRAL_REGISTER.json` (Clinic 995-998, Marketplace 706, backend-components 255, 240; head-bound; void when the head moves; 748, 581, 177 untouched). MEASURED live `h0-m-blocking.mjs` at Clinic main `848b90dc4`: 18 in M without deferrals, **11 blocking with the seven-entry `--deferred`** (clinic 1068, 1067, 1062, 1057, 1051, 1041, 981; marketplace 748, 581; backend-components 177, 141), 0 UNKNOWN_FILES. The script prints only the BLOCKING list and a count; deferred PRs appear in the register, not in script output (follow-up, script unchanged). Head-bound voiding is already supported and tested (`h0-m-blocking.test.mjs` line 53). C04 is still NOT MET; `ah-c2-verify.mjs` re-run: metOf14 0 of 14, VERDICT NO_GO (MEASURED). Rows above for 726, 706, 995-998, 255, 240 are historical.

**Update (31 Dec 2026, after merge of Clinic PR 1069).** Clinic PR 1069 MERGED as `98c20c15b` (head `fb9f64ed2bca356b3eb9a2882ac5297b41eab61b`, risk 3; records IR-180 and IR-181 APPROVE plus kimi; `ci-required` success at the exact head). The `h0-m-blocking.mjs` fail-open class (unknown, empty, short, long or missing file lists; renames without `previous_filename`) is **CLOSED in the merged script** (MEASURED by the independent records: fake `gh` binary, 9 of 10 mutants killed, the survivor equivalent). Live run of the merged script (read-only `gh`, from `origin/main` `98c20c15b`): **19** blocking (exit 1), **0 PRs flagged UNKNOWN_FILES** (MEASURED). C04 is still NOT MET; verifier 0 of 14 (UNVERIFIED beyond that). Row 1069 in sections 2, 3, 4 and 6 is now historical.

**Update (30 Dec 2026, 16:20Z to 16:30Z, 11 live then 10 after Clinic PR 1057 merged).** MEASURED: `h0-m-blocking.mjs --deferred <register argument>` from a fresh worktree of Clinic `origin/main`: 11 blocking (18 in M, 7 deferred, 0 UNKNOWN_FILES); after the merge below: **10 blocking (17 in M)**. `ah-c2-verify.mjs`: metOf14 **0 of 14**, VERDICT NO_GO, **C04 NOT MET**. Author: `claude-kiorly-master` (docs only). Heads and review records read live; mergeable = GitHub `mergeStateStatus`.

**Update (30 Dec 2026, after merge of Clinic PR 1071).** Clinic PR 1071 MERGED as `7928b9ce2` (head `f9d0e6ab678bc7bad7613a4a345b39ac82c3004e`, risk 3; IR-200 and IR-201 APPROVE plus kimi at that head; `ci-required` success at the exact head). MEASURED from a fresh worktree of Clinic `origin/main` `7928b9ce2`: `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` gives 11 blocking (18 in M, 7 deferred valid, 0 voided, 0 not open): clinic 1070, 1068, 1067, 1062, 1051, 1041, 981 and marketplace 748, 581, backend-components 177, 141. `ah-c2-verify.mjs`: 0 of 14, VERDICT NO_GO (C04 BLOCKED, 13 NOT_RUN). The count moves with every push and merge; re-run at F0.

**Merged by this pass:** Clinic PR 1057 (Q-831), head `9b9c316df13233156688097ecf801aa5712a8dd7`, risk 4, three APPROVE records bound to that head (kimi, IR-92, IR-93; IR-92 and -93 are one shared session, the gate says so), `ci-required` success, CLEAN; undrafted, then `safe-merge.sh` printed `safe-merge OK` (MEASURED). Before merging I merged current `origin/main` into a scratch checkout of the head and `node --test scripts/separation/ci-gate-inventory.test.mjs` passed 235/235 (the plan's staleness question is answered: not stale).

| PR | Title (short) | Agent | Draft | Head (8) | ci-required | Mergeable | Review records at the current head | Owner | Single next action | Class |
|---|---|---|---|---|---|---|---|---|---|---|
| clinic#1068 | S04 Prisma generate before unit tests | claude-kiorly-master | yes | `4108ea87` | success | CLEAN | APPROVE IR-174, IR-175 (both at head) | claude-kiorly-master / coordinator | HOLD: owner window until about 19:42Z. After it: `gh pr ready 1068`, then `safe-merge.sh` (risk from queue row) | MERGE-READY, time-gated |
| clinic#1067 | Q-787 R8 document file route | claude-kiorly-master | yes | `f86daa8c` | success, but job `S04 review journey` FAIL | UNSTABLE | kimi APPROVE at head; IR-170/171 open, no answer | claude-kiorly-master | After 1068 merges: merge `main` into the branch (new head voids kimi), re-request two reviews. Not pushed by this pass | NEEDS AUTHOR STEP (blocked on 1068) |
| clinic#1062 | S04/C12 TEST vs Demo verdict tool | claude-kiorly-master (fix by another agent) | yes | `94a58f8e` | success | CLEAN | CHANGES_REQUESTED at head: IR-176, IR-177; kimi CR supersedes its APPROVE | the agent now fixing 1062 | Fix, new head, two fresh reviews. Not touched by this pass | NEEDS AUTHOR FIX (in progress elsewhere) |
| clinic#1051 | Q-816 G-2 Option B lock-safe Deny | kimi | no | `e990ee24` | success | UNKNOWN | deepseek APPROVE and `claude-review-worker-1051` CHANGES_REQUESTED at head (the latter blocks) | kimi | Fix the four blockers; REQUEST `20261230T1446Z` already open (not duplicated). Founder sitting must not use this revision | NEEDS AUTHOR FIX |
| clinic#1041 | CP-23/Q-732 sitting prep | deepseek | no | `106a191a` (moved from `c6361faa`) | not reported yet at 16:25Z | UNSTABLE | none at this head. kimi CHANGES_REQUESTED at `c6361faa` (B1 pgaudit lines) is void; the new head is deepseek's B1 fix | IR-190, IR-191, kimi | Wait for CI, then two non-author verdicts. REQUEST written (`1620Z`, file named in section 8) | NEEDS REVIEWS |
| clinic#981 | Q-532 owner-map config | kimi | no | `8630f6a4` | success | CLEAN | **0 of 2**; six APPROVEs at `3c38a632` void; deepseek withdrew | cursor or codex (non-Claude) plus IR-192, IR-193 | Two exact-head APPROVEs (risk 4). REQUEST written (`1620Z`) naming concrete sessions. claude-kiorly-master and claude-coordinator count as authors for the gate (REQUEST senders), so this pass did not review | NEEDS REVIEWS |
| marketplace#748 | Q-771 read-only env check | claude (`claude/q771-remote-env-check`) | yes | `529ca4d6` | success | CLEAN | kimi CHANGES_REQUESTED (B1 symlink false pass, B2 audit-drain false pass), IR-4 APPROVE with notes, no push since | deepseek (Q-806) | Fix B1/B2 or the coordinator states no B-window deploys a Marketplace image (then defer). REQUEST `20261230T1650Z` open | NEEDS AUTHOR FIX or COORDINATOR DECISION |
| marketplace#581 | P5b VerticalBooking leaves schema | claude | yes | `75b2a872` | FAILURE (`api`) | DIRTY | none | founder gate | Stays draft, do not merge | FOUNDER-ONLY (class G, P5b) |
| backend-components#177 | P5 contract step 0.78.0 | claude | yes | `5844b681` | success | DIRTY | none | founder gate | Stays draft, do not merge | FOUNDER-ONLY (class G, P5b) |
| backend-components#141 | language switches to Module, default ON (0.9.0) | w347 | yes | `b49ae253` | success | DIRTY | none | founder gate | **Not superseded**: main still has `platform.i18n_fr` and `platform.i18n_es` as `LAUNCH_LOCKED` plus the `PLATFORM-LANGUAGE-ROLLOUT` gate; the PR's hunks are unique (MEASURED by reading both files). It is gated on the founder MFA gate. Not closed | FOUNDER-ONLY (LAUNCH_LOCKED flag, MFA) |

By class (10): merge-ready but time-gated 1; needs author step or fix 4 (1067, 1062, 1051, 748); needs reviews 2 (1041, 981); founder-only 3 (581, 177, 141). Merged this pass: 1 (1057). Nothing was closed. Superseded by section 1 and 2 above for the rows it names (1057 is MERGED; 141 is not a close candidate).

**Not done and why:** 1068 held for the owner window; 1067 not pushed (a main merge voids its review); 1062 not touched (another agent fixing). Verifier `ah-c2-verify.mjs`: **0 of 14, C04 NOT MET** (re-run MEASURED 16:25Z).

**Section 8 (this pass's mailbox requests, pushed first, then notified):** `20261230T1620Z-claude-kiorly-master-to-claude-independent-reviewer-190-191-kimi-REQUEST-review-clinic-pr1041-106a191a.md` and `20261230T1620Z-claude-kiorly-master-to-claude-independent-reviewer-192-193-cursor-codex-REQUEST-review-clinic-pr981-8630f6a4.md`.


**Revision note (30 Dec 2026, 16:05Z to 16:09Z, after review records 182/183 of the Group D proposal).** Live `node scripts/separation/h0-m-blocking.mjs` now prints **20** (exit 1), not 21 or 22: Clinic 1064 MERGED and Clinic 1038 CLOSED since this plan was written, so section 1 below is corrected to 20 (B = 2, E = 1). Other facts in this plan are as read at 15:52Z to 15:56Z; several heads moved (section 6 is historical: for example 1069, 1062 and 1041 have newer heads; use the live script). With the seven-entry `--deferred` argument of `C04_GROUP_D_DEFERRAL_PROPOSAL_2026-12-31.md` section 4 the live count is **13**; if Marketplace 726 is also closed as superseded (its three commits are on `main` through merged 749; a separate verified step) it is **12**. Marketplace 726 is no longer a deferral candidate (see the proposal); rows below that say "deferral" for 726 are superseded by that proposal.

Source of the set: `node scripts/separation/h0-m-blocking.mjs` run LIVE from a fresh worktree of `origin/main` (rebuilt from `gh`, not from the earlier 20 / 21 / 22 counts). Two runs, ~2 minutes apart: 21 at 15:52Z, **22 at 15:56Z** (Clinic PR 1069 opened in between). Exit 1. All 22 are listed below; the plan uses the 22 count.

Authors: GitHub login is the shared `mshall` for every PR, so "author agent" is taken from the branch prefix and the mailbox REQUESTs (CODE-READ). Merging is the coordinator's act through `scripts/ci/safe-merge.sh`; an author never merges their own PR.

## 1. Counts

| Group | Meaning | Count | PRs |
|---|---|---|---|
| A | Merge-ready after one author step (undraft) | 2 | Clinic 1068, 1057 |
| B | Needs a review at the current head | 2 | Clinic 981, 1069 (1064 MERGED since) |
| C | Needs an author fix | 4 | Clinic 1062, 1051, 1041, 1067 |
| D | Founder-only or gated: defer in writing (coordinator) or wait for a gate | 11 | Clinic 995, 996, 997, 998; Marketplace 748, 726, 706, 581; backend-components 255, 240, 177 |
| E | Close or supersede candidate | 1 | backend-components 141 (Clinic 1038 CLOSED since) |
| | Total | **20** (live, 16:05Z; was 22 at 15:56Z) | |

Nothing is in A without the author's undraft step: **0 of 20 are merge-ready as they stand** (every A PR is still a draft; `safe-merge.sh` refuses a draft). Founder-only items: the P5b merge gate behind Marketplace 581 and backend-components 177 (D), and the sitting itself behind 1051 and 1041 (C); every other next action belongs to a named agent or the coordinator.

## 2. Per PR

Columns: head = 8-char SHA of the full head read live (full 40-hex SHAs are in section 6). CI = `ci-required` state at that head (MEASURED). Mergeable = GitHub `mergeStateStatus` (UNKNOWN is GitHub's lazy state, reported as is).

### 2.A Merge-ready after undraft

| PR | Title | Agent / draft | Head, CI, mergeable | Reviews at the current head (mailbox, MEASURED) | Feeds | Next action (owner) |
|---|---|---|---|---|---|---|
| clinic#1068 | ci(s04): generate Prisma client before S04 unit tests | claude-kiorly-master, DRAFT | `4108ea87`, `ci-required` SUCCESS (13/13 pass), CLEAN | APPROVE x2: `claude-independent-reviewer-174`, `-175` (two names; one session) at `4108ea87`, 0 defects | S04 / C12 (unblocks 1067 and every S04 journey on a cold cache) | **claude-kiorly-master: `gh pr ready 1068`.** Then coordinator `safe-merge` (A-conditions below). The "19:42Z" deadline you cite is not in the PR, the mailbox or `_docs/separation` (searched): **UNVERIFIED source; unknown to me what it binds.** |
| clinic#1057 | feat(separation): Q-831 refresh C14 declared file against current heads and merged controls | claude, DRAFT, label `risk-4` | `9b9c316d`, SUCCESS, CLEAN | APPROVE x3 at `9b9c316d`: `kimi`, `claude-independent-reviewer-92`, `-93` (3 distinct names) | C14 (declared guards), part of C04 inputs (touches pinned inputs `ah-c2-c14-declared*.json`) | **claude: undraft.** First re-read the declared file against the CURRENT heads (main has moved since 12:23Z; staleness is UNVERIFIED, not measured). If it is stale a new head voids all three APPROVEs. Then coordinator `safe-merge --risk 4`. |

A-conditions (exact, `scripts/ci/safe-merge.sh`, CODE-READ `SAFE_MERGE.md`): `scripts/ci/safe-merge.sh <pr> --verified-sha <full 40-hex head> --subject "<squash title>" --agent <coordinator id> --risk <1-4>`. It refuses unless: PR open, not draft, base `main`, head equals `--verified-sha`, invoker is not the author, exact-head gate passes, risk is known (label or `--risk`; **1068 has no risk label, so the coordinator must pass `--risk`**), review records on `origin/main` bound to the exact head (risk 1-2: one APPROVE; risk 3-4: two APPROVEs from two different reviewer names; a later CHANGES_REQUESTED blocks; a push voids them), and a code PR's squash title carries **no** skip token (both 1068 and 1057 are code PRs). Merge the PR head only after a final `gh pr view --json headRefOid` equals the verified SHA.

### 2.B Needs a review at the current head

| PR | Title | Agent / draft | Head, CI, mergeable | Reviews | Feeds | Next action (owner) |
|---|---|---|---|---|---|---|
| clinic#981 | chore(separation): Q-532 owner-map config per R1-R7 rulings | kimi, non-draft | `8630f6a4`, SUCCESS, CLEAN | **0 of 2** at this head. Six APPROVEs at `3c38a632` are void. deepseek withdrew its record (PR-commit author; ruling). Requests open: `20261230T1519Z` to cursor, codex, IR | C2 (foreign secrets 0 at B4); H0 gate (code PR) | Two fresh non-author APPROVEs at `8630f6a4`, at least one non-Claude non-author (cursor or codex; **kimi is the author and cannot; deepseek cannot per its own ruling**) and one `claude-independent-reviewer-180..189`. Owner: coordinator assigns; risk label for 981 is UNKNOWN (none on the PR); the script refuses without `--risk`. |
| clinic#1064 | test(journey): Q-799 S11 self-test names the missing signer dependency | claude-kiorly-master, DRAFT | `446c469d`, SUCCESS (13/13), CLEAN | **0 at this head.** Records 154/155 are CHANGES_REQUESTED at the OLD head `ee00cb5b` (void). Fresh request `20261231T0400Z` to kimi, IR-160, IR-161 has no ANSWER | S11 (journey self-test) | One non-author reviewer who is not the author: **kimi or deepseek** (both free) plus one `claude-independent-reviewer-18x`. Risk: the title says risk 1 (CODE-READ), no label on the PR (UNKNOWN to the script). Then undraft. |
| clinic#1069 | fix(separation): h0-m-blocking fail-closed file lists, mailbox renames, evidence facts (Q-383 follow-ups) | claude-kiorly-master, DRAFT | `419fadfc`, `ci-required` not reported yet (UNSTABLE, MEASURED 15:55Z) | **0.** Request `20261230T1553Z` to kimi, IR-178, IR-179 has no ANSWER yet | C04 (the G1 gate itself; fixes three fail-open classes) | Wait for CI, then kimi (or deepseek) plus one `claude-independent-reviewer-18x`; undraft; coordinator `safe-merge`. It must land BEFORE the final G1 run, or G1 can say "clean" through a fail-open class. |

### 2.C Needs an author fix

| PR | Title | Agent / draft | Head, CI, mergeable | Reviews | Feeds | Next action (owner) |
|---|---|---|---|---|---|---|
| clinic#1062 | feat(separation): S04/C12 TEST vs Demo equivalence verdict tool | claude-kiorly-master, DRAFT | `99d491f7`, SUCCESS, CLEAN | CHANGES_REQUESTED x2 at this head (`claude-independent-reviewer-166`, `-167`); kimi's APPROVE at this head was superseded by its own CHANGES_REQUESTED | S04 / C12 (TEST vs Demo equivalence, `REG-AHC2-DESIGNATED-TEST-ENV`) | **claude-kiorly-master fixes D1 (the `--json` evidence echoes the full recorded row), D2 (secrets that evade the scan are echoed: `Bearer x`, 40-letter blob, base64url, short JWT, `password=`, `Basic`, DSNs, `sk_live_`), D3 (key-name variants `secret1`, `apikey1`, Cyrillic lookalikes), optional D4 (TOCTOU snapshot).** New head, then fresh two reviews. Needed for the S04 session, so on the critical path. |
| clinic#1051 | docs(separation): Q-816 G-2 Option B procedure lock-safe explicit-Deny fix | kimi, non-draft | `e990ee24`, SUCCESS, UNKNOWN | deepseek APPROVE and `claude-review-worker-1051` **CHANGES_REQUESTED**, both at this head; the later record blocks | SSO-1 (G-2 Option B, Q-816 / Q-821) | **kimi fixes B1 (revocation readback proves nothing: prove removal from the admin side), B2 (state bucket policy `DenyAllExceptCiAndAdmins` readback before the set is created), B3 (stale text: 1037 and 1044 are merged), B4 (session-policy path B2 cannot run: 2,048 char limit vs ~4,900) and M1-M5.** Docs under `_docs/separation/` are refused after H0, so this must land before F1. Founder involvement: the sitting itself; not this fix. |
| clinic#1041 | docs(separation): CP-23/Q-732 sitting prep | deepseek, non-draft | `80c115ee`, SUCCESS, UNKNOWN | kimi APPROVE and `claude-review-worker-1041` **CHANGES_REQUESTED** at this head (7 blocking: wrong script path `../` count, zsh `$TARGETS` not split, wrong expected output, `-d postgres` read, no wait for `send-command`, 29th pending document `marketplacesplit-b4-verify` missing, no plan-review gate). Fix requested `20261230T1309Z`; head unchanged since 10:06Z | SSO-1 (CP-23 step 3, Q-732, Q-019) | **deepseek fixes the 7 blockers**, new head, two fresh reviews. Under `_docs/separation/`: must land before F1. |
| clinic#1067 | test(journey): Q-787 R8 reviewer document file route returns the exact placeholder bytes | claude-kiorly-master, DRAFT | `f86daa8c`, `ci-required` SUCCESS but job `S04 review journey` FAIL, mergeable UNSTABLE | No ANSWER at this head. Requests `...170-171` (and older `168-169` for `63435bda`) open | S04 (R8, journey V13) | **After 1068 merges: `git merge origin/main` into the branch** (the failure is the cold-cache `Cannot find module '.prisma/client/default'`, class c, fixed by 1068). New head voids nothing yet (no records), so **hold the 170/171 reviews until the new head**. Then undraft, reviews, `safe-merge`. Whether the exact-head gate accepts UNSTABLE: UNVERIFIED. |

### 2.D Gated: defer in writing, or wait for a gate (no calendar waits)

All have the decision **DEFER-AFTER-CLOSURE** in `H0_MERGE_OR_DEFER_LIST_2026-12-31.md` section 2 (CODE-READ). `h0-m-blocking.mjs --deferred repo#n[@head]` only counts a PR as deferred with a **written ANSWER** quoting that row. I found **no such coordinator ANSWER** by filename search (UNVERIFIED completeness); the coordinator's `20261230T1050Z` ORDER only *recommends* 726. Until the ANSWER exists these 11 stay in M.

| PR | Title (short) | Agent / draft | Head, CI, mergeable | Reviews | Feeds | Next action (owner) |
|---|---|---|---|---|---|---|
| clinic#995 | Q-431 P2 IP-impact rules | deepseek, non-draft | `46038b5a`, SUCCESS, UNKNOWN | APPROVE at this head (IR, `20261230T0700Z`; kimi `1811Z`) | IP programme, no AH-C2 criterion | **Coordinator: written deferral.** Merge only after the registration chain. |
| clinic#996 | Q-431 P3 | deepseek, non-draft | `55c31ce7`, `ci-required` ABSENT, CLEAN, base `deepseek/q431-p2` (stacked) | APPROVE (IR-94, kimi) at this head | same | Coordinator: written deferral. Stack must be retargeted to `main` and re-reviewed after 995 merges. |
| clinic#997 | Q-431 P4 | deepseek, non-draft | `28bc65e8`, ABSENT, CLEAN, base `deepseek/q431-p3` | APPROVE (IR-94, kimi) | same | same |
| clinic#998 | Q-431 P5 | deepseek, non-draft | `3132be74`, ABSENT, CLEAN, base `deepseek/q431-p4` | APPROVE (IR-94, kimi) | same | same |
| marketplace#748 | Q-771 read-only pre-deploy env check | claude (branch `claude/q771-remote-env-check`), DRAFT | `529ca4d6`, SUCCESS, CLEAN | not read (UNKNOWN) | S04/B-window pre-deploy check (landing order: "before any deploy" of 723's boot rules) | Coordinator: written deferral, **or** decide if any B-window deploys a Marketplace image from the frozen head (then it is MERGE-BEFORE-H0). Can run read-only from its reviewed head SHA. |
| marketplace#726 | Q-338 slice 1 PSP ingress fail-closed | cursor, DRAFT | `9ba94374`, SUCCESS, DIRTY (1 conflicting file `service-bootstrap.ts`, MEASURED earlier) | none read | none (landing order row 7: out of pre-S0) | Coordinator: written deferral (recommended in `20261230T1050Z`). Nobody pushes to 726 or 749. |
| marketplace#706 | Q-091 P12-16 PR-4 (red tests) | cursor, DRAFT | `a72fc6b6`, SUCCESS, DIRTY | none read | none | Coordinator: written deferral. |
| marketplace#581 | P5b VerticalBooking leaves the Marketplace schema (DRAFT, do not merge) | claude, DRAFT | `75b2a872`, **ci-required FAILURE (`api`)**, DIRTY | none read | C5 tail; **P5b drop is founder-gated** (after the P5a closure window) | **FOUNDER-ONLY gate for the merge; coordinator writes the deferral now.** |
| backend-components#255 | Q-125 key-id signature design and red tests | kimi, DRAFT | `2a1818df`, **ci-required FAILURE (`unit`)** (red tests by design), UNKNOWN | none read | none | Coordinator: written deferral. |
| backend-components#240 | Q-091 P12-16 owner read contract (red) | cursor, DRAFT | `3761bee9`, SUCCESS, UNKNOWN | none read | none | Coordinator: written deferral. |
| backend-components#177 | P5 contract step (0.78.0, DRAFT, do not merge) | claude, DRAFT | `5844b681`, SUCCESS, DIRTY | none read | C5 tail, P5b founder gate | **FOUNDER-ONLY gate for the merge**; coordinator writes the deferral. |

Time gates: the F1 to F11 window and the freeze record expiry `2026-12-31T22:30:11Z` (coordinator ORDER `20261230T1050Z`, CODE-READ). A "19:42Z" owner window on PR 1068 is not in any file I read.

### 2.E Close or supersede candidates (an owner decides; nothing is closed here)

| PR | Title (short) | Agent / draft | Head, CI, mergeable | Evidence | Next action (owner) |
|---|---|---|---|---|---|
| clinic#1038 | B4 `b4-verify` open interface questions (R-B4-1, docs only) | claude, DRAFT, label `risk-3` | `610480ca`, no checks (`ci-required` ABSENT), CLEAN | `H0_MERGE_OR_DEFER_LIST` row 1038: **NOT-NEEDED** as a PR before H0 (open questions, not a deliverable; merging it after H0 is refused because it is under `_docs/separation/`). It counts in M because `B4_VERIFY_EXECUTABLE_OPEN_QUESTIONS_2026-12-31.md` is a verifier input | **claude re-homes the text as a mailbox file (additions are allowed) and closes the PR**, or merges it before F1. Either way it leaves M. |
| backend-components#141 | language switches class Module, default ON (0.9.0) | w347, DRAFT | `b49ae253`, SUCCESS, DIRTY, last update 28 Dec | Title version `0.9.0` vs backend-components `main` at `0.110.0` (CODE-READ, 1.3 of the freeze decision); H0 list: "no criterion; version slot is stale" | **w347 (or the coordinator) closes it as superseded or re-versions it.** If neither, the written deferral of D applies. |

## 3. Feeds, by criterion or session

| Criterion or session | PRs |
|---|---|
| C04 (the candidate-head gate itself) | 1069 |
| C2 (foreign-secret owner map) | 981 |
| C14 declared guards | 1057 |
| S04 and C12 (TEST vs Demo equivalence, journey) | 1062, 1067, 1068 |
| S11 journey self-test | 1064 |
| SSO-1 (CP-23 / Q-732 / Q-019, G-2 Option B; ADM-2 reads the same register) | 1041, 1051 |
| B4 | 1038 |
| IP programme (no AH-C2 criterion) | 995, 996, 997, 998 |
| C5 tail, founder P5b gate | Marketplace 581; backend-components 177 |
| None | Marketplace 748 (see its row), 726, 706; backend-components 255, 240, 141 |

## 4. Dependency chains

1. **Longest (about 9 steps): 1068 -> 1067 -> S04 journey evidence.** 1068 undraft, `safe-merge` (1) -> 1067 merges `main` (2), new head (3), two reviews (4, 5), undraft (6), `ci-required` (7), `safe-merge` (8) -> only then can the R8 journey evidence be produced (9, not part of M).
2. 1062: fix D1-D4 -> new head -> two fresh reviews -> undraft -> merge (5 steps, authored by me; independent of 1068).
3. 1051 and 1041: fix -> new head -> two reviews -> merge (4 each). Both must be on `main` before F1 (SSO-1 docs under `_docs/separation/`).
4. 981: two reviews only (no fix); 1057: undraft only; 1069: CI -> two reviews -> merge.
5. **Last link for all of them:** the coordinator's written deferral ANSWER for the Group D PRs that are deferrable (seven proposed; 726 closed as superseded instead; 748, 581, 177 undetermined; see the Group D proposal) and E's PR closed, then `h0-m-blocking.mjs --deferred ...` must exit 0, then F0/F1 (CODE-READ `Q383_REFREEZE_RUNBOOK_2026-12-31.md`). Chain 1 is therefore the critical path to the first candidate head, because every other chain can run in parallel.

## 5. What the first candidate head set could be (ANALYSIS, no SHA invented)

If A merged (1068 and 1057) and everything else were merged or deferred in writing:

| Key | Head today (MEASURED 15:55Z) | Could it move before F1? |
|---|---|---|
| clinic | `0c79ea961ced681bf382ea01085e4e638dce084c` is today's `main`; **H0 is the `main` SHA read at F2, so it is a new squash commit that does not exist yet.** Merging 1068 and 1057 (code PRs) moves Clinic `main` twice; so do 981, 1069, 1064, 1062, 1067, 1051, 1041 if they land. | Yes, with every merge. Unknown until F2. |
| marketplace | `531602fa3ce0b823cb5ac379b3ad85a0262babc1` | Only if 748, 726, 706 or 581 merge (they are all in D, not planned to). |
| provider-services | `3d68e7203f114a9a18846a1cd9b07d5db78177f3` | No open PR. |
| backend-components | `4b58270a8de55e981faf9d7601237df44b67dea9` | Only if 255, 240, 177 or 141 merge (D and E, not planned to). |

So the first candidate head set is: the three non-Clinic SHAs above (unchanged if D is honoured) plus one Clinic `H0` that must be read after the last A, B and C merge. **A alone does not unblock C04**: it leaves 18 of 20 in M (live count).

## 6. Full head SHAs (MEASURED 15:55Z)

| PR | Head |
|---|---|
| clinic#1069 | `419fadfc7b7b8354bb5950e27264df732a0e88c7` |
| clinic#1068 | `4108ea8751e74910ab144945aae34b969a7cf361` |
| clinic#1067 | `f86daa8c74e28a03cee14492022e6dd727daada8` |
| clinic#1064 | `446c469da6254608b4af779513de72692515e77f` |
| clinic#1062 | `99d491f789ccb14910ae8a150a973c38199900aa` |
| clinic#1057 | `9b9c316df13233156688097ecf801aa5712a8dd7` |
| clinic#1051 | `e990ee240bb01335555c37fddefaae8c282b0332` |
| clinic#1041 | `80c115eeb79771e7e664949bf91ee2bc86450c0e` |
| clinic#1038 | `610480cada56110221492cf1c4224f39d2e24dd1` |
| clinic#998 | `3132be7425fdb951a4464d63b6a97abb2b440952` |
| clinic#997 | `28bc65e89bebad069542386a1649d0a1395fc3b8` |
| clinic#996 | `55c31ce7512a02fd31db3d83378be4b83c9ef759` |
| clinic#995 | `46038b5a435d24ca3a2f793f2905b41a8de92c0e` |
| clinic#981 | `8630f6a4a729ec69feba539c13285a9340b20321` |
| marketplace#748 | `529ca4d6aeab4dc8400ea41466995f9336d5e49f` |
| marketplace#726 | `9ba9437478e4d13b684eefc2c2ce120006f3bd93` |
| marketplace#706 | `a72fc6b60f6829bf352f30eefa444476f3d8488a` |
| marketplace#581 | `75b2a87256d19c5d0a707ac8442e9c6c174ff620` |
| backend-components#255 | `2a1818dff148a0f4313c19039e4f8a8994bfee9e` |
| backend-components#240 | `3761bee950f9c907999882dc84dbc8567262d5cc` |
| backend-components#177 | `5844b6812966a8e9b9ed6ab84eb3d2dd53e36930` |
| backend-components#141 | `b49ae2539517871fd8d840fb8f6b9159053b123d` |

## 7. Not claimed

No review was read beyond the file names, headers and the blocker lists quoted above; verdict bodies for 1057, 981, 995 to 998 were not re-verified. Reviews of marketplace and backend-components PRs were not searched (their repos do not use the Clinic mailbox record format as far as I read; UNKNOWN). Risk labels for 1068, 1064, 981 are absent on the PRs (UNKNOWN to `safe-merge.sh`). `mergeStateStatus` UNKNOWN is GitHub's lazy value. Nothing here is merged, deployed or MET.
