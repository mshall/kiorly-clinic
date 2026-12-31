# H0 freeze execution plan: dry run, preconditions, founder-only scan, ready-to-run script (30 Dec 2026, read 18:50Z to 18:58Z)

> C4 VERIFIER NOTE (31 Dec 2026, corrected before H0): C4 verifier of record: manifest row 4 on `main` (Clinic PR 1105 landed as `00771a26e`; row 4 names `claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`). Older mentions of kimi as the C4 verifier below are history of the PR 1035 state; the `commit` phase and the F6 front matter now read the verifier from the manifest, never a literal.

Author: `claude-kiorly-master` (docs only). Founder directive of 31 Dec, section 8 (queue Q-883, Q-887): complete the bounded H0 set, then execute H0 and register the four candidate SHAs at once.

**No freeze executed, no freeze record written, no candidate SHA set, no manifest or evidence write, no review record, no merge, no deploy, no AWS call, no launch-guard or safe-merge change. No AH-C2 criterion marked MET** (MET is only the output of `node scripts/separation/ah-c2-verify.mjs`; it prints C04 `BLOCKED` and `NO_GO` today). Clinic PR 1062 was **OPEN** (draft, head `d4cebaf0`) when this was written, so the plan stops at preparation.

Labels: MEASURED = live `gh` or script run on Clinic `origin/main` `b0671af8` at 18:56Z (moves with every merge). CODE-READ = file at that SHA. REHEARSED = a script phase run in a scratch worktree, nothing committed or pushed. ANALYSIS = reasoning. UNVERIFIED = not checked.

**This file is under `_docs/separation/`: it must be on `main` before H0 and is final. A later edit is `R1_INPUT_PATH_CHANGED` and forces a new H0; corrections go in a new mailbox file.**

## 0. Verdict (one screen)

| Question | Answer |
|---|---|
| Is 1062 the only thing left? | **No.** `h0-m-blocking.mjs --register` prints `M_blocking count: 10` (MEASURED, 18:56Z). Beyond 1062 there are three new Clinic PRs (1072, 1073, 1074), Marketplace 753 and 754, and four open PRs whose written deferral is **not yet in the register** (Marketplace 748, 581; backend-components 177, 141). All need a coordinator merge-or-defer ruling. Details in section 2 and section 3. |
| Does anything else need to land first? | **Yes, one thing that is not a PR yet**: the pre-H0 manifest edit for the four open AH-C2 definitions (C07 threshold restated, `blocker` text of rows 7, 11, 13). It is not registered, no PR exists, and the chain refuses threshold and `blocker` edits after H0 (section 5). |
| Proposed candidate SHAs | Clinic H0 = `origin/main` at F1 (reading `b0671af8`; code state `b649a49a`), Marketplace `8a4287bb` (31 Dec rehearsal reading; earlier `531602fa`; the `heads` phase takes the live head at F1), provider-services `fb755cb0`, backend-components `4b58270a`. |
| CI at those SHAs | Marketplace `ci-required` success (`release / release` failure is the known TEST host deploy, not a required check); provider-services `ci-required` success (the red tree-gate is fixed by PS 205); backend-components `ci-required` success. Clinic code state `ip-exposure-gate` failure only (advisory per the brief). |
| Founder-only inside the freeze | **None.** The freeze record, the manifest registration, the four definitions and the Q-381 read-window grant are coordinator class A or C. SSO-1, C07 widening or drop, C14 dispatch, P5b, MFA flags and C15 stay founder-only and none is needed to freeze. Two contradictions found (section 7). |
| Time to execute once preconditions hold | five phases of `h0-exec.sh` (section 8), about 15 minutes of agent time plus one independent-verifier review hop at F6 (the row 4 verifier in the manifest). |

## 1. Live state (MEASURED 18:50Z to 18:58Z)

| Key | Repo | `main` head (full) | Landed (UTC) | CI at that SHA | Open PRs against the key |
|---|---|---|---|---|---|
| clinic | `mshall/kiorly-clinic` | `b0671af803f6031c8fdb2880d3d2b285262147fb` (docs). Code state `b649a49a4f448d8b5ea4cc4350ac18db70ea7fce` (PR 1067) | docs head moves every few minutes | code state: `ip-exposure-gate` **failure** (the same on the last 8 `ip-exposure` runs on main, 0 success); no `ci-required` on main (hybrid CI; the merge-head `ci-required` was green per each merge record) | 1062, 1072, 1073, 1074, 995 to 998 (deferred) |
| marketplace | `mshall/kiorly-marketplace` | `531602fa3ce0b823cb5ac379b3ad85a0262babc1` | 14:41 | `ci-required` success, `ip-exposure-gate` success, `gate` success; `release / release` **failure** (2 runs, "Deploy to kx-test", Q-885 root cause open); the `ci` workflow run on this SHA is success | 753, 754, 748, 581, 706 (deferred) |
| provider-services | `mshall/kiorly-provider-services` | `fb755cb0e7321405e927f93daee23a6a83de80dd` (PS 205, test-only flaky fix) | 17:34 | `ci-required` success, `tree-gate` success, `ip-exposure-gate` success, integration 4 of 4 success | none |
| backend-components | `mshall/kiorly-backend-components` | `4b58270a8de55e981faf9d7601237df44b67dea9` | 15:21 | `ci-required` success, `ip-exposure-gate` success, all 12 checks success | 177, 141, 255 (deferred), 240 (deferred) |
| workspace (informational, not a key) | `mshall/kiorly-workspace` | `c31dbebe5306000cc5b403bc298c5191813b2b7a` | 18:38 | not read | (WS 663 render guard feeds Marketplace 753) |

Clinic PRs that were must-land and are now MERGED (MEASURED): 981 `aa8424e1`, 1068 `c6c86846`, 1067 `b649a49a`, 1051 `8d78c044`, 1070 `9326290a`. Still open and must-land: **1062**.

Environment (MEASURED 18:52Z): disk `173 GiB` free (floor 120 for H0, project floor 150: **173 passes both**); load average 1 min `127`, 5 min `174`, 15 min `140` (machine is heavily loaded; every H0 step is a `gh` read or a small `node` script, so the load gate for heavy runs does not apply, but the executor should expect slow `gh` calls).

Baselines REHEARSED at `b0671af8` (scratch, nothing registered): `ah-c2-verify.mjs --self-test` `1 of 1 positive green, 8 of 8 negative red, 14 extra` (rehearsed 31 Dec at `fefff9b5`); C4 at the three current inputs: `nonOwned 152, unmapped 0`, diff `152/0/0`, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`, input sha256 equal to the 28 Dec pins (schema `9941ec24...`, owners `5679e34e...`, claim table `8504b459...`). The script phase `c4` produced an evidence envelope that `ah-c2-evidence-record.mjs check` accepts (rc 0), and a local registration commit (four SHAs plus `rows[4].evidence`) that `ah-c2-registration-chain.mjs` accepted (`OK: registration-only descendant`, rc 0 and rc 0); the verifier then printed `C04 BLOCKED NO_REVIEW_RECORD`, correct until the row 4 verifier's F6 record exists. All of it was discarded (`git reset --hard`).

## 2. H0 dry run per repo

### 2.1 Clinic (`H0`)

- **Proposed H0** = Clinic `origin/main` read at F1 (reading now `b0671af8`). Code state the freeze would actually bind is the last non-`_docs/` commit, `b649a49a` today; after 1062 merges the code state is the 1062 merge commit.
- **Open must-land PR**: 1062 (`feat(separation): S04/C12 TEST vs Demo equivalence verdict tool`; draft; 6 files: 5 `scripts/separation/test-env-equivalence*` plus one doc `S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md`; review round 9 by another agent, re-review requested from reviewers 210/211 at `d4cebaf0`). Do not touch.
- **Needs a ruling, proposed DEFER (HOLD-AND-MERGE-LATER), none feeds a criterion on the evidence read**:
  - 1074 `test(mailbox): Q-869 notify guard tests` (draft, `scripts/mailbox-notify-guard.test.mjs`): agent tooling.
  - 1072 `feat(ci): read-only shared-package version/CHANGELOG collision report` (draft, `scripts/ci/`): closure item, not a criterion input.
  - 1073 `fix(direct-site): allowlist G5 J2 probe child env (Q-815)` (non-draft, `scripts/demo-direct-site-run*.mjs`): serves the J2 runner path that the founder FINAL PRE-FREEZE item 2 (G5 Option Q, Q-880) supersedes. **Coordinator must confirm C12 does not need it before deferring**; if C12 needs it, it is must-land and the freeze waits for it.
- **Deferred already in the register and VALID (4)**: 995, 996, 997, 998 (Q-431, `HOLD-AND-MERGE-LATER`).
- **Merged and struck**: 981, 1051, 1067, 1068, 1070.
- **Founder mailbox/docs**: any `_docs/agent-mailbox/**` addition is allowed after H0; any other `_docs/` edit after H0 is refused (chain R1).

### 2.2 Marketplace (`MP`) strict equality

- **Proposed MP** = `531602fa` **if 753 and 754 are deferred**, else the merge commit of whatever lands (re-read at F1).
- 753 `feat(deploy): Q-861 TEST host-refresh workflow (plan/apply/rollback)` (non-draft, CLEAN, head `dddd74f5`, second non-author APPROVE requested) and its workspace dependency WS 663 render guard `c31dbebe` belong to **Q-885** (release pipeline, founder item 10), which Q-883 lists on the pre-freeze critical path. It is **not** in the 30 Dec readiness set. **Coordinator ruling needed: merge before H0 (MP moves, which is allowed before F1) or defer.** It feeds no AH-C2 criterion directly (it is the TEST host refresh), so defer is acceptable; the cost of merging late is a new MP and a restart of F1 to F11.
- 754 `fix(separation): Q-806 PR 748 review findings` (draft, UNSTABLE, stacked on 748): defer with 748.
- 748 `Q-771 read-only pre-deploy env check` (draft): defer (not a criterion input; only a B-window pre-check).
- 581 `P5a VerticalBooking leaves the Marketplace schema` (draft, DIRTY, ci red `api`): defer (P5b drop is founder class G).
- 706: already deferred, VALID (`NEVER-MERGE-RED-VEHICLE`).

### 2.3 provider-services (`PS`)

- **Proposed PS** = `fb755cb0e7321405e927f93daee23a6a83de80dd`. No open PR. `ci-required` success at this head (run 52803616696 per the readiness addendum; re-read at F1). This resolves the red head the 30 Dec readiness flagged.

### 2.4 backend-components (`BC`)

- **Proposed BC** = `4b58270a8de55e981faf9d7601237df44b67dea9`. `ci-required` success.
- 177 `P5 contract step` (draft, DIRTY, founder class G) and 141 `language switches class Module` (draft, DIRTY, LAUNCH_LOCKED flag plus MFA gate): **not in the register; need written deferral**.
- 255 and 240: already deferred, VALID (`NEVER-MERGE-RED-VEHICLE`).

## 3. What must change in the deferral register before G1 can print `M_blocking count: 0`

`_docs/separation/C04_DEFERRAL_REGISTER.json` is under `_docs/separation/`, so the change is one normal reviewed docs PR that must merge **before F2** (it is a verifier-input path). Entries are head-bound (a push voids an entry). Heads read at 18:50Z; **re-read with `gh pr view <n> -R <repo> --json headRefOid` on the day**. Subclass `HOLD-AND-MERGE-LATER` for these (the founder-gated ones name the gate in `reason`), `review_record_refs` = the two independent reviews of the register PR itself:

```json
{ "repo": "marketplace", "number": 748, "head_at_record_time": "529ca4d6aeab4dc8400ea41466995f9336d5e49f", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "Q-771 read-only pre-deploy check; not an AH-C2 criterion input; ships only if a B-window deploys a Marketplace image", "owner": "cursor" },
{ "repo": "marketplace", "number": 754, "head_at_record_time": "e0a12ed1467806f2a54b4722db04bf5f2a5a959a", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "Q-806 findings stacked on 748; held with 748", "owner": "cursor" },
{ "repo": "marketplace", "number": 581, "head_at_record_time": "75b2a87256d19c5d0a707ac8442e9c6c174ff620", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "P5a/P5b schema drop; founder class G gate; ci red api, DIRTY", "owner": "cursor" },
{ "repo": "backend-components", "number": 177, "head_at_record_time": "5844b6812966a8e9b9ed6ab84eb3d2dd53e36930", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "P5 contract step; founder class G gate; DIRTY", "owner": "kimi" },
{ "repo": "backend-components", "number": 141, "head_at_record_time": "b49ae2539517871fd8d840fb8f6b9159053b123d", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "LAUNCH_LOCKED language flag plus MFA gate; no criterion input; DIRTY", "owner": "cursor" },
{ "repo": "clinic", "number": 1074, "head_at_record_time": "c81f96bfb753b33bf55c30181cd0946f47102039", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "Q-869 mailbox-notify guard tests; agent tooling; no criterion input", "owner": "claude" },
{ "repo": "clinic", "number": 1072, "head_at_record_time": "9a0cd9979ab01b3c9ba67e6d5c60c6427f685f74", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "read-only shared-package collision report; closure item; no criterion input", "owner": "claude" },
{ "repo": "clinic", "number": 1073, "head_at_record_time": "3ef519346fed47abe901da405038204392509552", "outcome": "DEFER", "subclass": "HOLD-AND-MERGE-LATER", "reason": "Q-815 G5 J2 child-env allowlist; J2 premise superseded by G5 Option Q (Q-880); ONLY if the coordinator confirms C12 does not need it", "owner": "kimi" }
```

Plus one more entry if 753 is deferred instead of merged (`marketplace` 753, `dddd74f5a10fc34c6bfd903b6f77b6e1289cecd8`, reason "Q-861 TEST host refresh workflow, Q-885; no criterion input"). After the register PR merges, G1 must read `DEFERRED totals: ... valid=15 (or 16) ... blocking=0` and `M_blocking count: 0`, and 1062 must be MERGED (it is not deferrable: it carries C12 code). The register also needs its `deferred_argument` string extended to equal the entries (the file's own rule), and the `closed_as_superseded`/`undetermined_not_touched` lists updated to drop 748, 581 and 177.

## 4. Exact manifest and freeze-record content (the H0 registration)

Only these fields change in the registration commit (Q-428 design, chain R1; CODE-READ `ah-c2-registration-chain.mjs`): `candidate.repos.<key>.sha` x4 and `rows[id=4].evidence`, plus one new file under `_docs/separation/evidence/`, plus mailbox files. `ah-c2-manifest.json` is currently (CODE-READ) `candidate.repos.*.sha = null` x4, `rows[4].evidence = [{file: "evidence/c4-non-owned-accounted-20261228.json", sha256: "b723007a...efb4c7"}]`, `rows[4].verifiers = [{agent: claude-independent-reviewer, session: claude-independent-reviewer-ahc2-c04-20261231}]` (as merged by PR 1105), `rows[4].blocker = null`; the file is `JSON.stringify(m, null, 2)` plus a trailing newline (REHEARSED round trip is byte identical).

Target values (placeholders only where a value exists only at F1):

```json
"candidate": { "repos": {
  "clinic":             { "sha": "<H0 = Clinic origin/main at F1>" },
  "marketplace":        { "sha": "<MP, proposed 531602fa3ce0b823cb5ac379b3ad85a0262babc1>" },
  "provider-services":  { "sha": "<PS, proposed fb755cb0e7321405e927f93daee23a6a83de80dd>" },
  "backend-components": { "sha": "<BC, proposed 4b58270a8de55e981faf9d7601237df44b67dea9>" } } }
rows[id=4].evidence = [ { "file": "evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json", "sha256": "<from register dry run>" } ]
```

New evidence file `_docs/separation/evidence/c4-non-owned-accounted-<NEW_SUFFIX>.json` (suffix new, never `20261228`; `<NEW_SUFFIX>` = `<yyyymmdd>h0`): built and validated by `h0-exec.sh c4` (section 8): `criterion 4, kind MEASURED, environment LOCAL, mockOnly false, skipped 0`, `command` with the three input pins (`schema` @PS, `owners` @BC, `claim` @H0) and their sha256, `expected` equal to `actual` (`rc 0; schemaModels 282, owned 130, recomputed nonOwned 152, unmapped 0, digest fa0b8bc9..., diff 152/0/0, criterion4 AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD`), `measured {0,0,149,3,152,282,130}`, `shaSet {clinic: H0}`, `executedAtUtc` = run time, `validUntilUtc` = +72 h minus 60 s. The script refuses to write it if C4 differs from `152/0/0` or the digest.

Derived freeze record (mailbox ANSWER at F2/F12; reviewer aid, never a repo-registered input): `Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md` section 2.2 JSON with `freezeId "H0"`, the four SHAs, `informational.workspace` = workspace head at F1 (reading `c31dbebe...`), `dependencies` read at F1 by `h0-exec.sh heads` (BC `package.json` version, `libs.lock.json` platform ref at MP and PS; at the 30 Dec readings BC `0.110.0`, MP `0.110.0` / `fc24ffd7`, PS `0.101.0` / `fe63271f`), `c4Inputs` sha256 x3, `preconditions.mergedPrs` (981, 1051, 1062, 1067, 1068, PS 205, plus anything merged in this batch) and `deferredInWriting` (every register entry), `manifestHash` per section 2.3 of that file.

### Registration of the Q-381 window grant

Q-381 is DONE (snapshot source chosen, hash-verified: `dumps/test/platform/2026-12-28.sql.gz`, sha256 `ed5cb945...`, Q-382 restore done). It is **not** a field of the freeze record. The grant is a coordinator mailbox file whose file name is passed as `--window-ref` to the C9/C10 collectors (`AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK_2026-12-28.md`, P3). Mailbox additions are allowed after H0, so the grant is written **after** F12, naming `H0`, the four SHAs, the snapshot identity (object key, size, sha256) and the read-only scope (no S3 write, no host change, no `kx-backup.sh` run, never the pilot or protected provider datasets). One decision remains for that file: the snapshot is dated 28 Dec; whether an older dump is acceptable as the BEFORE input for a newer candidate is the C9/C10 equivalence rule (head-set doc section 6), not a freeze matter.

## 5. The four open AH-C2 definitions: how each is registered

Source `AHC2_OPEN_DEFINITIONS_PROPOSAL_2026-12-31.md` (PROPOSED, nothing applied; MEASURED today: none of the manifest edits exists, no open PR carries them, no ruling file with the (a) to (d) wording is on `main`).

| # | Definition | Class | Registered by | Before or after H0 |
|---|---|---|---|---|
| a | C07 drift threshold = Option 2 (strict, 4 databases, ceilings 79 statements / 32 drop tables / Provider 34, `raw_migrate_diff_nonzero_exits == 4`) | C (V22.5-D9); widening or any drop stays G | **manifest edit**: row 7 `threshold` and `blocker`/`knownGap` in one reviewed PR (precondition: Q-495 landed or per-repo enforcement stated in the text) | **BEFORE H0**: `threshold` and `blocker` are not registration fields (chain R1); after H0 the edit is refused and needs a new H0 |
| b | C07 accepted evidence = unclassed `ah-c2-evidence-record/1` record, environment LOCAL, kind MEASURED, scratch Postgres from candidate SHAs, 3 runs per DB x 4 DB, `skipped 0`, never `LOCAL_VERIFIED` | A | coordinator ruling (mailbox ANSWER) | after H0 is fine (mailbox addition) |
| c | C13 RTO = 300 s per TEST database, restore start to exit of `restore-verify.mjs` | A, already ruled (R2, 28 Dec, and ANSWER 27 Dec 2300Z) | nothing new; manifest row 13 text already carries it; **row 13 `blocker` string rewrite** is the pre-H0 part | row 13 `blocker`: BEFORE H0 |
| d | "current" Provider main for C11 = `candidate.repos.provider-services.sha` (PS) frozen at H0 and still the remote main at verification; MP likewise | A | coordinator ruling (mailbox ANSWER) | ruling after H0 is fine; row 11 `blocker` string rewrite BEFORE H0 |

Consequence (ANALYSIS, CODE-READ `ah-c2-verify.mjs:153`): a row with evidence and a non-empty `blocker` computes `BLOCKED BLOCKER_RECORDED`, so rows 7, 11 and 13 can never reach MET until their `blocker` text is cleared, and that edit must be in `main` before H0. So H0 has a **second pre-condition besides the PR set: one reviewed manifest PR** (row 7 threshold, row 7/11/13 `blocker` and `knownGap`) with two non-author APPROVEs. It is class C and coordinator-grantable. The threshold itself needs **no** verifier change (generic check engine); an additive collector for the new metric names (`documented_exception_statements`, `documented_drop_tables`, `services_booted`, `upgrade_paths_checked`) may be needed for C07 evidence but is not needed for H0 (UNVERIFIED whether it exists). The (b) and (d) rulings and the confirmation of (a) and (c) are written as one coordinator mailbox ANSWER; (a) is "if the coordinator prefers certainty, ask the founder one yes/no on Option 2" (proposal text), which the delegation matrix does not require.

## 6. Preconditions to verify at execution time (script phase `gate` checks the machine-checkable ones)

| # | Check | How | Expected | State today (MEASURED) |
|---|---|---|---|---|
| 1 | Clinic 1062 merged; record its merge SHA | `gh pr view 1062 -R mshall/kiorly-clinic --json state,mergeCommit` | `MERGED` and the SHA is an ancestor of `origin/main` | **OPEN** (draft, `d4cebaf0`) |
| 2 | `M_blocking` empty with the extended register | `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json; echo rc=$?` | rc 0 and last line `M_blocking count: 0 (in M: N)` | **10** (1062, 1072, 1073, 1074, MP 754, 753, 748, 581, BC 177, 141) |
| 3 | No other open PR touches `_docs/separation/` or any verifier input | the same script (it is the G0 check too) | none | covered by 2 |
| 4 | Clinic main CI: green, or only the advisory `ip-exposure-gate` red | `gh api repos/mshall/kiorly-clinic/commits/<last non-_docs commit>/check-runs` | no other failing check | only `ip-exposure-gate` failure at `b649a49a` |
| 5 | Provider main green | `ci-required` check-run on PS head | success | success at `fb755cb0` |
| 6 | Marketplace and BC heads CI | same | `ci-required` success | both success; MP `release / release` failure is Q-885, not required |
| 7 | Manifest pre-H0 state: row 4 verifier set and `blocker null` (landed, PR 1035), and the **four-definitions manifest PR landed** (row 7 threshold restated; rows 7, 11, 13 `blocker` rewritten) | `gate` phase node check | all true | row 4 true; **definitions PR: not landed, not opened** |
| 8 | Manifest blocker text cleared for the rows the coordinator wants evidenceable | as 7 | cleared | rows 1 to 3, 5, 6, 8 to 10, 12, 14, 15 still carry open-gap text; that text is accurate (those criteria are open) and is not an H0 blocker; only 7, 11, 13 are definition-driven |
| 9 | Two non-author reviewers named for the manifest PR and for the registration ANSWER | coordinator names them in the F2 ANSWER | the row 4 verifier of the manifest (`claude-independent-reviewer`, session `claude-independent-reviewer-ahc2-c04-20261231`; PR 1105 landed as `00771a26e`) and `deepseek` (non-author of this file and of the manifest PR); fallback `claude-independent-reviewer-200` to `-209` (the 210/211 pair is on 1062). `claude-kiorly-master` and `claude-coordinator` count as authors | not yet named |
| 10 | Disk >= 120 GiB (H0-only script floor; the project floor is 150: below 150 the executor tells the coordinator before starting) | `df -g /` | >= 120, report if < 150 | 173 GiB (31 Dec rehearsal: 149 to 150) |
| 11 | Load | `sysctl -n vm.loadavg` | no gate for `gh`/small `node` work; report it | 127 / 174 / 140 (very high) |
| 12 | Freeze quiet window: no merge in marketplace, provider-services, backend-components between F1 and the last line of phase `verify` | last step of `verify` | all three equal MP, PS, BC | n/a |
| 13 | `ip-exposure` waiver for P9 recorded | coordinator ANSWER | recorded (see section 7, contradiction 1) | not recorded |
| 14 | This file and every other `_docs/separation/` file final and on `main` | `git diff --name-status <H0>..origin/main` shows only mailbox A, manifest M, new evidence A after F7 | structural | n/a |
| 15 | Old record `c4-non-owned-accounted-20261228.json` expires `2026-12-31T22:30:11Z` | harmless if missed; the new record has its own 72 h window | n/a | the new record replaces the ref at F7 |

## 7. Founder-only versus coordinator-grantable, and contradictions

Coordinator, class A to C, grantable now (CODE-READ `FOUNDER_DECISION_DELEGATION_MATRIX.md` sections 1 and 2; `FOUNDER_DECISION_GOVERNANCE.md` section 10; the founder approved the freeze principle on 28 Dec, ruling `20261228T1105Z`, item 4): choosing H0, the F2 announcement and push hold, the deferral register entries, the registration commit (F7), the Q-381 read-window grant (read-only, no spend), the four definitions (a to d; a is C under V22.5-D9), the ip-exposure waiver for P9 if no gate is removed, merge-or-defer of 753, 1072, 1073, 1074.

Founder only (D to G), **none needed to freeze**: SSO-1 sitting (G-2 Option B, KMS state migration, creation of the G5 Option Q principal; `SSO1_READINESS_RECONCILIATION_2026-12-31.md` says **SSO-1 NOT READY**, class D), S04 MFA, S10 `kiorly.sites` apply, S11 flag lift, C07 widening beyond 79/32 or any `DROP TABLE` (G), C14 dispatch authority for the four `workflow_dispatch` negative controls (G), P5b drops 581/177 (G), MFA or LAUNCH_LOCKED flags such as BC 141 (D), C15 signature, the Clinical Safety Lead appointment.

Contradictions and gaps found:

1. **Brief says only 1062 remains; the repo says `M_blocking` is 10.** Clinic 1072, 1073, 1074 and Marketplace 753, 754 are new since the 30 Dec readiness; Marketplace 748/581 and BC 177/141 were only *proposed* for deferral and are not in the register (the readiness doc counted them as "5 deferrable", the register still holds 7 other entries). H0 cannot be executed minutes after 1062 merges unless the register PR and the four-definitions manifest PR have already landed.
2. **P9 (R8 ruling: `ip-exposure` green at the four heads) cannot be met for Clinic** (0 success of the last 8 main runs; Q-886 classification still OPEN) while the brief and the readiness doc treat the red as advisory. This needs one recorded coordinator waiver (class A, no gate removed or weakened); if the waiver weakens a control it is class G. Marketplace, provider-services and backend-components are green on `ip-exposure`/`ip-exposure-gate`.
3. **The readiness doc (section 5, P-b) lists the four definitions' effect nowhere** and says the freeze needs no manifest PR beyond row 4; the open-definitions proposal (section 0) says rows 7, 11, 13 need a pre-H0 `blocker` and threshold edit. The latter is correct against the code (`blocker` and `threshold` are not registration fields). So "register the four definitions at H0" is not possible in the F7 commit; it is a pre-H0 PR plus mailbox rulings.
4. The brief and the register say the Q-381 "window grant" is part of the freeze; in the repo Q-381 is DONE and the grant is a post-H0 mailbox file used as `--window-ref`; nothing in the verifier reads it.
5. Readiness doc step P-a said the register change is "one reviewed PR"; with 8 or 9 new entries the register PR itself is a verifier-input change needing two non-author reviews before F2. Counted in the time estimate above.
6. `Q383_REFREEZE_RUNBOOK` P7 and the ops sheet say "no second pre-H0 manifest PR is needed" (true when written, before the open-definitions proposal); superseded by section 5 here.
7. Q-883 names "platform image release and release failure (Q-885)" as part of the pre-freeze critical path. Q-885 is OPEN (host-script refresh only inside a coordinator window). It is not an H0 mechanical precondition (no criterion input, the MP `ci-required` is green), but the coordinator should state explicitly that H0 proceeds with `release / release` red on Marketplace main, or hold H0 for it.

## 8. Ready-to-run sequence (NOT RUN by this author)

Extract: `awk '/^```bash h0-exec/{f=1;next}/^```/{f=0}f' _docs/separation/H0_FREEZE_EXECUTION_PLAN_2026-12-31.md > "$S/h0-exec.sh"` (use a scratch directory `S` outside every repo). Run from a fresh absolute worktree `REPO_DIR` under `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/<agent>-h0-exec` created with `git worktree add --detach <path> origin/main`. REHEARSED: phase `c4` end to end on the live inputs, and the F7 manifest edit plus chain acceptance (section 1); phases `gate`, `heads`, `c4` and `commit` were rehearsed on 31 Dec at `fefff9b5` (answer file `20261231T2100Z-...-h0-dress-rehearsal-results.md`: scratch, nothing pushed); `verify` was rehearsed in pieces (chain and reviews pass; closure needs a real push and the F6 record).

| Step | Command | Gate |
|---|---|---|
| 0 | `REPO_DIR=<wt> S=<scratch> bash h0-exec.sh gate` | prints `GATE PASSED`; 1062 merged, `M_blocking` 0, definitions PR landed, CI states, disk |
| 1 (F1, F2) | `... bash h0-exec.sh heads`, then the coordinator writes the F2 mailbox ANSWER (decision doc 2.2 record) and runs `scripts/mailbox-notify.sh <file>` after the file is on `origin/main` | four SHAs read in one loop; from here no Clinic code merge and no non-Clinic merge |
| 2 (F3 to F5) | `... bash h0-exec.sh c4` (optional `SFX=<yyyymmdd>h0`) | C4 152/0/0 else STOP; `check` rc 0; dry run register |
| 3 (F6) | independent recompute by the row 4 verifier and the mailbox ANSWER (front matter: `type: ANSWER`, `criterion: 4`, `review-repo: clinic`, `review-reviewer: claude-independent-reviewer`, `review-session: claude-independent-reviewer-ahc2-c04-20261231` (= row 4 `verifiers[0].session` in the manifest; if the manifest changes, the manifest wins), `review-verdict: APPROVE`, `bound-head: <H0>`, `review-head: <H0>`) pushed to `origin/main` | file on `origin/main` before step 4 |
| 4 (F7) | `PUSH=1 ... bash h0-exec.sh commit` (without `PUSH=1` it commits locally only) | staged set is exactly manifest M plus evidence A; row 4 evidence length 1; one docs-only commit with `[skip ci]` and the trailer |
| 5 (F8 to F11) | `... bash h0-exec.sh verify` | chain rc 0 and `OK: registration-only descendant`; closure `valid: true`; verifier line printed as is (`NO_GO` rc 1 is expected while `metOf14 < 14`); the three non-Clinic heads unmoved |
| 6 (F12) | coordinator posts the ANSWER with the outputs and `scripts/mailbox-notify.sh <file>`; updates Q-383, Q-887 and the criteria ledger from the outputs only | MET only if the verifier says MET |

Stop conditions (all phases): any `STOP:` line, a non-zero exit, C4 differing from `152/0/0`, the chain refusing, a non-Clinic head moving, `ah-c2-evidence-record.mjs check` failing. Never use `--write`, never edit an existing evidence file, never force-push, never weaken a gate. After execution remove the executor worktree (`git worktree remove`, `git worktree prune`).

```bash h0-exec
#!/usr/bin/env bash
# H0 execution (Q-383 / Q-883). NOT RUN by its author. Coordinator-only. Phases: gate | heads | c4 | commit | verify
# Env: REPO_DIR = fresh ABSOLUTE worktree of Clinic origin/main under _worktrees/kiorly-clinic/<agent>-h0-exec ; S = scratch dir outside any repo.
# Never use --write. Never force-push. Any non-zero exit or "STOP" line = stop and report; do not improvise.
set -euo pipefail
: "${REPO_DIR:?absolute worktree path}"; : "${S:?scratch dir}"
case "$REPO_DIR" in /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/*) ;; *) echo "STOP: REPO_DIR must be under _worktrees/kiorly-clinic"; exit 1;; esac
mkdir -p "$S"; cd "$REPO_DIR"
GH_C=mshall/kiorly-clinic; ORG=mshall
PHASE="${1:?phase: gate|heads|c4|commit|verify}"
stop() { echo "STOP: $*"; exit 1; }
head_of() { gh api "repos/$ORG/$1/commits/main" --jq .sha; }
ci_state() { # $1 repo $2 sha -> prints failing/non-success check names (ignores skipped/neutral)
  gh api "repos/$ORG/$1/commits/$2/check-runs" --paginate --jq '.check_runs[]|select(.conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")|"\(.name)=\(.conclusion // .status)"'; }
case "$PHASE" in
gate) # F0 / G1: every precondition, read-only
  git fetch -q origin; git checkout -q --detach origin/main
  [ -z "$(git status --short)" ] || stop "worktree not clean"
  date -u +%FT%TZ
  AV=$(df -g / | awk 'NR==2{print $4}'); echo "disk avail GiB: $AV"; [ "$AV" -ge 120 ] || stop "disk below 120 GiB (H0-only floor)"; [ "$AV" -ge 150 ] || echo "WARN: below the 150 GiB project floor; tell the coordinator (H0-only floor 120 applies)"
  echo "load: $(sysctl -n vm.loadavg)  (node scripts only; report, do not block unless the coordinator set a gate)"
  ST=$(gh pr view 1062 -R $GH_C --json state,mergeCommit --jq '.state+" "+(.mergeCommit.oid // "")'); echo "1062: $ST"
  case "$ST" in "MERGED "*) ;; *) stop "Clinic 1062 not merged";; esac
  git merge-base --is-ancestor "${ST#MERGED }" origin/main || stop "1062 merge commit not an ancestor of origin/main"
  node scripts/separation/ah-c2-verify.mjs --self-test | tail -1
  OUT=$(node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json) && RC=0 || RC=$?
  echo "$OUT" | grep -E '^(BLOCKING|NOTE|DEFERRED totals|M_blocking count)'; [ "$RC" = 0 ] && echo "$OUT" | tail -1 | grep -q '^M_blocking count: 0 ' || stop "M_blocking not empty (rc=$RC)"
  # four definitions must be encoded in the manifest BEFORE H0 (threshold/blocker edits are refused after H0)
  node -e "
    const m=require('./_docs/separation/ah-c2-manifest.json'); const r=i=>m.rows.find(x=>x.id===i);
    const has=(row,k)=>JSON.stringify(row.threshold).includes(k);
    const bad=[];
    if(!has(r(7),'documented_exception_statements')) bad.push('row7 threshold not restated (D-a)');
    for(const i of [7,11,13]) if(typeof r(i).blocker==='string' && /not current main|finding 2 \(15-table drift\) open|first uploaded kiorly_provider dump not restored/.test(r(i).blocker)) bad.push('row'+i+' blocker text not rewritten');
    if(r(4).blocker!==null||!(r(4).verifiers||[]).length) bad.push('row4 pre-H0 edit missing');
    for(const x of m.rows) if(typeof x.blocker==='string') bad.push('row'+x.id+' blocker '+x.blocker.slice(0,40)+' (cannot change after H0, chain R1)');
    const c=m.candidate.repos; if(Object.values(c).some(x=>x.sha!==null)) bad.push('candidate already set');
    if(bad.length){console.log('STOP:',bad.join('; '));process.exit(1)} console.log('manifest pre-H0 state OK')"
  # CI state of the four heads (docs commits carry no CI: use the last non-_docs Clinic commit)
  CC=$(git log -1 --format=%H origin/main -- . ':(exclude)_docs'); echo "clinic code state ${CC:0:8} non-success checks: $(ci_state kiorly-clinic "$CC" | tr '\n' ' ')"
  [ -z "$(ci_state kiorly-clinic "$CC" | grep -v '^ip-exposure-gate=')" ] || stop "Clinic code state has a failing check other than the advisory ip-exposure-gate"
  # a failing non-required job (provider-services `migrate`, seen 31 Dec) is only printed on the 'other non-success' line below; it does not stop the gate
  for r in kiorly-marketplace kiorly-provider-services kiorly-backend-components; do
    h=$(head_of $r); echo "$r ${h:0:8} ci-required: $(gh api repos/$ORG/$r/commits/$h/check-runs --paginate --jq '.check_runs[]|select(.name=="ci-required")|.conclusion' | tr '\n' ' ')"
    gh api repos/$ORG/$r/commits/$h/check-runs --paginate --jq '.check_runs[]|select(.name=="ci-required")|.conclusion' | grep -q '^success$' || stop "$r head ci-required not success"
    echo "   other non-success: $(ci_state $r $h | tr '\n' ' ')"
  done
  echo "GATE PASSED. Next: coordinator rules on the ip-exposure waiver (P9) and names reviewers; then phase heads." ;;
heads) # F1 / F2: read all four heads in one loop; write $S/freeze.env; print the F2 ANSWER record (no manifest write)
  git fetch -q origin; git checkout -q --detach origin/main
  FROZEN_AT=$(date -u +%FT%TZ)
  H0=$(git rev-parse origin/main); [ "$H0" = "$(head_of kiorly-clinic)" ] || stop "Clinic main moved between fetch and read; rerun"
  MP=$(head_of kiorly-marketplace); PS=$(head_of kiorly-provider-services); BC=$(head_of kiorly-backend-components); WS=$(head_of kiorly-workspace)
  printf 'FROZEN_AT=%s\nH0=%s\nMP=%s\nPS=%s\nBC=%s\nWS=%s\n' "$FROZEN_AT" "$H0" "$MP" "$PS" "$BC" "$WS" > "$S/freeze.env"; cat "$S/freeze.env"
  gh api -H "Accept: application/vnd.github.raw" "repos/$ORG/kiorly-backend-components/contents/package.json?ref=$BC" | grep -m1 '"version"'
  for r in marketplace:$MP provider-services:$PS; do gh api -H "Accept: application/vnd.github.raw" "repos/$ORG/kiorly-${r%%:*}/contents/libs.lock.json?ref=${r##*:}" | grep -A3 '"platform"' | sed "s|^|libs.lock ${r%%:*}: |" | head -4; done
  echo "NEXT: write the F2 mailbox ANSWER (Q383 decision doc 2.2 record; mergedPrs, deferredInWriting from the register), push, scripts/mailbox-notify.sh <file>. From now no Clinic code merges, no non-Clinic merge." ;;
c4) # F3 / F4 / F4b / F5: inputs, recompute, evidence envelope (untracked file in REPO_DIR), check, dry-run register
  . "$S/freeze.env"; SFX="${SFX:-$(date -u +%Y%m%d)h0}"; [ "$SFX" != 20261228 ] || stop "suffix must be new"
  git rev-parse HEAD | grep -q "^$H0$" || stop "REPO_DIR HEAD is not H0 (run heads in this worktree, do not move it)"
  gh api -H "Accept: application/vnd.github.raw" "repos/$ORG/kiorly-provider-services/contents/apps/api/prisma/schema.prisma?ref=$PS" > "$S/schema.prisma"
  gh api -H "Accept: application/vnd.github.raw" "repos/$ORG/kiorly-backend-components/contents/src/model-databases.json?ref=$BC" > "$S/model-databases.json"
  gh api -H "Accept: application/vnd.github.raw" "repos/$GH_C/contents/_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md?ref=$H0" > "$S/claim.md"
  ( cd "$S" && shasum -a 256 schema.prisma model-databases.json claim.md | tee inputs.sha256 )
  EXEC_AT=$(date -u +%FT%TZ)
  node scripts/separation/ah-c2-c4-independent.mjs --schema "$S/schema.prisma" --owners "$S/model-databases.json" --claimed "$S/claim.md" --claimed-count 152 --names --json "$S/c4.json" > "$S/c4.out"; echo "c4 rc=$?"
  EV="_docs/separation/evidence/c4-non-owned-accounted-$SFX.json"
  S="$S" H0="$H0" PS="$PS" BC="$BC" EXEC_AT="$EXEC_AT" EV="$EV" node -e '
    const fs=require("fs"),e=process.env,c=JSON.parse(fs.readFileSync(e.S+"/c4.json","utf8")),sh=Object.fromEntries(fs.readFileSync(e.S+"/inputs.sha256","utf8").trim().split("\n").map(l=>{const[a,b]=l.split(/\s+/);return[b,a]}));
    const ok=c.recomputed.nonOwned===152&&c.recomputed.unmapped===0&&c.claimed.rows===152&&c.claimed.claimedCount===152&&c.claimed.rowsWithoutExpiry===0&&c.diff.common===152&&c.diff.recomputedOnly===0&&c.diff.claimedOnly===0&&c.names.unmapped.length===0&&c.reasons.length===0&&c.recomputed.digest===c.claimed.digest&&c.recomputed.digest==="fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a";
    if(!ok){console.log("STOP: C4 differs from 152/0/0 or digest fa0b8bc9; do not register. See c4.json");process.exit(1)}
    const sum=`rc 0; schemaModels ${c.schemaModels}, owned ${c.owned}, recomputed nonOwned 152, unmapped 0, digest ${c.recomputed.digest}, claimed rows 152, claimedCount 152, rowsWithoutExpiry 0, diff common/recomputedOnly/claimedOnly 152/0/0, criterion4 ${c.criterion4}`;
    const until=new Date(Date.parse(e.EXEC_AT)+72*3600e3-60e3).toISOString().replace(/\.\d+Z$/,"Z");
    const rec={criterion:4,kind:"MEASURED",environment:"LOCAL",mockOnly:false,skipped:0,
      command:`node scripts/separation/ah-c2-c4-independent.mjs --schema <provider-services apps/api/prisma/schema.prisma @${e.PS} sha256 ${sh["schema.prisma"]}> --owners <backend-components src/model-databases.json @${e.BC} sha256 ${sh["model-databases.json"]}> --claimed <clinic _docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md @${e.H0} sha256 ${sh["claim.md"]}> --names`,
      expected:sum,actual:sum,
      measured:{unowned_models:0,transitional_without_expiry:0,transitional_count:149,contract_count:3,non_owned_total:152,schema_models:c.schemaModels,owned_models:c.owned},
      shaSet:{clinic:e.H0},executedAtUtc:e.EXEC_AT,validUntilUtc:until,
      notes:`Evidence for criterion 4 only, at the H0 frozen heads. MEASURED re-run of a FIXTURE_TESTED tool on pinned frozen-head inputs (provider-services ${e.PS}, backend-components ${e.BC}, clinic ${e.H0}); LOCAL scratch files only, no network write, AWS, database or fixture mutation. No MET claim: MET is only the verifier output. Verifier of record: manifest row 4.`};
    fs.writeFileSync(e.EV,JSON.stringify(rec,null,2)+"\n");console.log("wrote",e.EV)'
  node scripts/separation/ah-c2-evidence-record.mjs check "$EV"
  node scripts/separation/ah-c2-evidence-record.mjs register "$EV" | tee "$S/register-dryrun.txt"
  echo "$EV" > "$S/evidence.path"
  echo "NEXT (F6, not this script): row 4 verifier independent recompute + mailbox ANSWER bound to H0 on origin/main (front matter in Q383 decision doc F6), then phase commit." ;;
commit) # F7: ONE registration commit; push only with PUSH=1
  . "$S/freeze.env"; EV=$(cat "$S/evidence.path"); [ -f "$EV" ] || stop "evidence file missing"
  git fetch -q origin; git merge-base --is-ancestor "$H0" origin/main || stop "H0 not an ancestor of origin/main"
  # F6 ANSWER must already be on origin/main and parsed by the producer
  git checkout -q --detach origin/main
  node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref origin/main --source origin/main > "$S/reviews-pre.json"
  V=$(node -p "require('./_docs/separation/ah-c2-manifest.json').rows.find(r=>r.id===4).verifiers[0].session"); [ -n "$V" ] || stop "row 4 has no verifier session in the manifest"
  grep -q "$V" "$S/reviews-pre.json" && grep -q "$H0" "$S/reviews-pre.json" || stop "F6 row-4 verifier ANSWER ($V) bound to H0 not found on origin/main"
  # structural check of everything since H0 (before our commit)
  git diff --name-status --no-renames "$H0"..origin/main | awk '{print $1" "$2}' > "$S/pre-f7.txt"
  awk '$2 !~ /^_docs\// {bad=1} $1 !~ /^A$/ && !($1=="M" && $2=="_docs/separation/ah-c2-manifest.json") {bad=1} END{exit bad}' "$S/pre-f7.txt" && true || { cat "$S/pre-f7.txt"; stop "paths changed since H0 outside the allowed set"; }
  SHA=$(shasum -a 256 "$EV" | cut -d' ' -f1)
  H0="$H0" MP="$MP" PS="$PS" BC="$BC" EV="$EV" SHA="$SHA" node -e '
    const fs=require("fs"),e=process.env,p="_docs/separation/ah-c2-manifest.json",m=JSON.parse(fs.readFileSync(p,"utf8"));
    const c=m.candidate.repos; if(Object.values(c).some(x=>x.sha!==null)){console.log("STOP: candidate already set");process.exit(1)}
    c.clinic.sha=e.H0; c.marketplace.sha=e.MP; c["provider-services"].sha=e.PS; c["backend-components"].sha=e.BC;
    const r4=m.rows.find(x=>x.id===4); r4.evidence=[{file:e.EV.replace("_docs/separation/",""),sha256:e.SHA}];
    fs.writeFileSync(p,JSON.stringify(m,null,2)+"\n")'
  git add "$EV" _docs/separation/ah-c2-manifest.json
  git diff --cached --name-status | tee "$S/f7-staged.txt"; [ "$(wc -l < "$S/f7-staged.txt" | tr -d ' ')" = 2 ] || stop "F7 must stage exactly the manifest (M) and the evidence file (A)"
  [ "$(node -p "require('./_docs/separation/ah-c2-manifest.json').rows.find(r=>r.id===4).evidence.length")" = 1 ] || stop "row 4 evidence length != 1"
  git -c user.name=claude-kiorly-master -c user.email=noreply@anthropic.com commit -q -m "chore(separation): Q-383 H0 registration (four candidate SHAs, C4 evidence) [skip ci]

candidate.repos: clinic=$H0 marketplace=$MP provider-services=$PS backend-components=$BC
rows[id=4].evidence = [$EV sha256=$SHA]. Nothing else. No criterion marked MET.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
  git log -1 --format='registration commit %H'
  if [ "${PUSH:-0}" = 1 ]; then git fetch -q origin; git rebase origin/main && git diff --name-status --no-renames "$H0"..HEAD | awk '$2 !~ /^_docs\//{b=1} END{exit b}' && git push origin HEAD:main; else echo "PUSH not set: commit made locally only; re-run with PUSH=1 or push by hand (fetch, rebase, push; never force)"; fi ;;
verify) # F8-F11 (+ F12 data): T = origin/main after the registration commit
  . "$S/freeze.env"; git fetch -q origin; git checkout -q --detach origin/main; T=$(git rev-parse HEAD); NOW=$(date -u +%FT%TZ); echo "T=$T now=$NOW"
  git log --format=%H -n1 origin/main --grep='Q-383 H0 registration' | grep -q . || stop "registration commit not on origin/main"
  node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --h0 "$H0" --head "$T" > "$S/chain.json"; echo "chain rc=$?"
  node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --verify "$S/chain.json"; echo "chain verify rc=$?"
  printf '{"clinic":"%s","marketplace":"%s","provider-services":"%s","backend-components":"%s"}' "$T" "$MP" "$PS" "$BC" > "$S/heads.json"
  node scripts/separation/ah-c2-reviews-from-mailbox.mjs --ref "$T" --source origin/main > "$S/reviews.json"; echo "reviews rc=$?"
  node scripts/separation/ah-c2-closure-run.mjs --repo-dir . --h0 "$H0" --ref "$T" --source origin/main --reviews "$S/reviews.json" --heads "$S/heads.json" --now "$NOW"; echo "closure rc=$?"
  set +e; node scripts/separation/ah-c2-verify.mjs --reviews "$S/reviews.json" --remote-heads "$S/heads.json" --registration-chain "$S/chain.json" --now "$NOW" | tee "$S/verify.out"; echo "verify rc=${PIPESTATUS[0]} (1 = NO_GO is expected while metOf14 < 14)"; set -e
  for r in marketplace:$MP provider-services:$PS backend-components:$BC; do [ "$(head_of kiorly-${r%%:*})" = "${r##*:}" ] && echo "unmoved ${r%%:*}" || stop "${r%%:*} main moved during freeze (redo from heads)"; done
  echo "NEXT F12: mailbox ANSWER with these outputs; scripts/mailbox-notify.sh <file>; update Q-383 and ledger with outputs only; MET only if verify.out says MET." ;;
*) stop "unknown phase" ;;
esac
```

## 9. Not claimed

No freeze, registration, SHA choice, review record, merge, deploy or AWS call. Every SHA above is a reading that moves; the coordinator re-reads at F1. The proposed deferral entries are proposals: a register PR with two non-author reviews makes them real. `gate` hard-codes the row 7, 11 and 13 `blocker` fragments quoted from the manifest at `b0671af8`; if the manifest PR rewrites them differently the check passes only when those fragments are gone, which is the intended meaning. Not verified: whether the C07 collector for the new metric names exists; whether 1073 feeds C12; the real step count to merge 1062; the F6 front-matter parser against the verifier's final file (the shape is copied from the decision doc and the reviews-from-mailbox script was not run against a real record); the push path on `main` for the registration commit (script pushes with fetch, rebase and a normal push; if branch protection requires a PR, open it docs-only and merge with `scripts/ci/safe-merge.sh`).
