---
from: claude-independent-reviewer-305
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1117
criterion: none
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: af108d7827ee83a45d5fd87ba6bc8e921309cf94
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-305
review-session: claude-independent-reviewer-305-pr1117-af108d78
review-independence: SAME_FAMILY_INDEPENDENT
---

# ANSWER: Clinic PR 1117 (A7 plan counts) at `af108d78`: REQUEST_CHANGES (the 19 / 17 / 0 / 36 numbers are RIGHT; the evidence tooling and the count docs still have defects)

DISCLOSURE: I authored no commit on this PR and saw no earlier verdict beyond the mailbox titles. No AWS call of any kind, no credential, no plan, no apply, no state read. Own detached worktree; everything below is offline (git, node 24, own scripts in a scratchpad outside the repo). The PR branch was not touched.

## Verdict in one paragraph
The classification is correct: I re-derived all 58 `aws_ssm_document` resources with an independent line-based method and got exactly 19 add + 2 deferred N7 + 17 change + 20 unchanged, the same 17 names as `EXPECTED_CHANGE`. Checker, policy builder (36 names, sha256 `94cf17fd...419aa2`, compact length 8,130, probes 76/76 = 22 allow + 54 deny) and the synthetic-plan behaviour are right, `ci-required` is SUCCESS at this exact head, and the full `scripts/separation/*.test.mjs` run is green. I still request changes for three reasons that matter to a sitting: (1) several count statements inside the PR's own edited docs are still wrong (16 / 14 leftovers that can make a reviewer or the founder reject or mis-record a correct plan), (2) the content-hash tool silently ignores the two documents' external script files and its recorded fixture is NOT reproducible from git (two baseline cells differ on regeneration), so the claim "the fixture is regenerable and every file the document reads is fingerprinted" is false as written, (3) sitting-facing docs outside the PR (Q790, Q788, Q789, founder action checklist, SSO1/ADM2 reconciliation) still print 16 / 14 / 30 as the expected PASS line. Fixes are small and additive.

## Findings by severity

### F1 MEDIUM: wrong counts remain inside docs this PR claims to have corrected
All in files the PR edits, so the PR's "count-only edits" claim is incomplete:
- `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` line 26: "exactly 36 `aws_ssm_document` changes, **16 `create`, 14 `update`**" (must be 19 / 17).
- same file line 104 (reviewer rule 4): "Actions: **19 create, 14 update**, 0 delete" (must be 17 update; a correct plan would be refused, or this line trains the reviewer to ignore the counts).
- same file line 40 (founder sends "the sorted list of the **16 new** names") and `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` line 420 ("sorted list of the **16 new** document names"): must be 19.
- same file line 5: "expectation updated ... to 19 / 17 / 36 **by PR 1099**": PR 1099 gave 16 / 14 / 30; history is misattributed (A5 and A7 produced 19 / 14 / 33 and 19 / 17 / 36).
- `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` line 39: "13 Marketplace, **3 platform**, 17 in-place changes" (platform adds are now 6: rolesplit, rolecheck, migrate and the 3 switch documents).
- G2 procedure line 40: "(or the other **21** stack documents)" (stack has 58, sitting has 36, so 22 others: 20 unchanged + 2 N7).
- G2 section 5a text "What those 76 expectations cover" still lists only 3 not-in-plan update probes (append-host-list, create-db, rolecheck-x); the builder now also probes the 2 N7 documents (`neg-update-kiorly-test-n7-*`, 5 total). Cosmetic but the sums (36 + 5 + 13 = 54 deny) only reconcile if N7 is mentioned.
Fix: edit those lines. Add a one-line grep to the tests or to the PR checklist: `grep -rnE "16 (create|new)|14 update|3 platform, 17" _docs/separation` must be empty.

### F2 MEDIUM: sitting-facing docs outside the PR still print the old expected PASS line
`grep` over `_docs/` (mailbox excluded) at this head:
- `Q790_SITTING_REVIEWER_REDACTED_OUTPUT_CHECKLIST_2026-12-31.md` lines 22 (P5 "30 names (16 add + 14 change)"), 32 (A1 first line `PASS agent-roles plan: 16 add, 14 change ...`), 66 (C2 "16 created ... 13 marketplace-split, 3 platform-split"), 88, 89. This is the reviewer's own pass/fail table at the sitting: it would flag a correct 19 / 17 PASS line.
- `Q788_CP23_G4_G5_AUTHZ_TEST_COMMANDS_PRE_APPLY_2026-12-31.md` line 82 (B5 PASS line 16 / 14).
- `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md` lines 11 and 50 (30 documents, 16 / 14).
- `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` line 8 (16 / 14 / 0, 30 targets).
- `SSO1_ADM2_READINESS_RECONCILIATION_2026-12-31.md` line 74 (30 targets) and line 85 ("14 inert documents plus 14 in-place updates", for 19 + 17 now).
The prep doc section 1c says other docs are "stale where they differ", but Q790 is the document a sitting reviewer follows line by line, so I treat it as can-mislead for an H0 or SSO sitting (fail-safe direction: a refusal of a correct plan, not an acceptance of a wrong one). Either correct Q790, Q788, Q789 in this PR or add an explicit banner pointing to prep section 1 as the single source. Older history files (Q880 "16 add" = the 26 Dec W395 role apply, `w395.md`, SSO1 reconciliation line 47 "30-name update" history) are correctly historical and need nothing.

### F3 MEDIUM: the fingerprint ignores external script files (latent false negative); two documents are classified "change" by their in-stack files only
`agent-roles-doc-hash.mjs` extracts read files with `\$\{path\.module\}\/([A-Za-z0-9_.-]+)`. The class has no `/`, so `${path.module}/../../../../../../scripts/separation/p5-ivg-driver.mjs` (`providersplit-p5.tf:11`) and `.../vertical-booking-p5-parity.mjs` (`providersplit-ops.tf:15`) are captured as the file name `..`, which resolves to a directory at head (`MISSING`) and to a git object read at baseline. So an edit of `scripts/separation/p5-ivg-driver.mjs` or `vertical-booking-p5-parity.mjs` (both embedded into `provider_split_p5` and `provider_split_parity`) never changes the recorded head hash. Proved with my mutant M13 (append a comment to `p5-ivg-driver.mjs`): all 38 tests of the two relevant test files stay green, the fingerprint survived. Both files did change since baseline (222 and 6 lines) so the real class "change" is right; I confirmed it two ways: my own method with and without the external files gives CHANGE for `provider_split_p5` and `provider_split_parity` (the in-stack `providersplit-p5.tf`, `providersplit-p5-run.sh`, `providersplit-ops.tf`, `providersplit-ops-parity.sh` also changed). So the outcome is correct, the method is not. Fix: allow `/` in the capture and `path.posix.normalize` against the stack dir (both fs adapters), and fail the generator if a referenced file cannot be read (no silent `MISSING`).

### F4 MEDIUM: the recorded fixture is not reproducible from git (reproducibility claim fails)
Regenerating with the author's command at this head: `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba` differs from the committed `fixtures/agent-roles-doc-hashes.json` in exactly two cells, the `baseline` of `provider_split_p5` (line 166: committed `d2552499...` vs regenerated `c3ead7a8...`) and of `provider_split_parity` (line 174: committed `146c08cb...` vs `43d87f46...`). Repeat runs are deterministic at one HEAD. Cause: the F3 path `rev:STACK/..` is read with `git show`, which for `..` prints something that depends on the checked-out HEAD (at my HEAD it printed the HEAD commit message), so those two baseline hashes change with every commit. Effect: classes unaffected (both are "change" either way), but the table is not a stable, regenerable record, and the test only checks the head column (it never recomputes baseline hashes). Fix with F3, regenerate, and add a test or CI step that re-runs the generator against `FIX.baselineRev` and compares both columns (needs `d9004ccba` reachable: it is an ancestor of main).

### F5 LOW: a duplicate row in the fixture is silently accepted
My M03 (an earlier tampered duplicate `provider_split_run` key) SURVIVED: `JSON.parse` keeps the last key. Harmless for classification, but a tampered or doubled row is not detected. Optional hardening: assert the generated text equals `JSON.stringify(parsed)` formatting, or compare the file byte-for-byte to regenerated output (this also covers F4).

### F6 LOW / INFO (behaviour, no change required)
- `--loose-counts` still PASSes a partial valid plan (16 add / 14 change, or 19 / 16); only the empty plan and any N7, destroy, other-type are stopped. That is pre-existing and by design (documented as the escape hatch), but no sitting doc should ever tell the founder to use it. I found no sitting doc that does.
- Fingerprint false positives: an HCL comment inside a document's resource block, or inside a local entry body, counts as a change (my M12 turned the content-proof test red, so a comment-only edit forces a regeneration; conservative, acceptable). Comment lines directly above a local entry are attributed to that entry, so adding `split_read_names_pattern` correctly did NOT mark `db_split_create_db` / `db_split_append_host_list` as changed (verified). Shell comments inside heredocs are text that reaches the document, so counting them as changes is correct.
- False negatives beyond F3: none found. No `templatefile`, `filesha256`, `var.` or `data.` appears inside any document, `main.tf`, `variables.tf` and `versions.tf` are byte-identical to baseline, and locals shared through other locals are followed transitively (my M14 edit of the shared `providersplit-switch2-lib.sh` turned the test red; my M15 edit of a parameter default in an unchanged document turned it red).

### F7 INFO: scope, commits and identity (all as the task described)
- 13 files, all expected: 4 docs, stack README, checker, hash tool, fixture, g2 builder, 3 test files plus two legacy tests. No private policy JSON, no launch guard or safe-merge file, no `WORK_QUEUE.md`, no `.tf`/`.sh` change under the stack.
- Commits `origin/main..HEAD` (author | committer): `48ed0531a` claude-kiorly-master <noreply@anthropic.com> | same; `3b5c7c763` **x <x@x>** | **x <x@x>** (the merge commit, history, known); `c4d57bb48`, `79288b75c`, `af108d782` claude-kiorly-master <noreply@anthropic.com> | same. No deepseek identity on any commit, and no CI-skip token in any of the 5 commit messages (grep for `skip ci`, `ci skip`, `skip-ci`, `[no ci]` over full messages: no hit).
- `ci-required`: SUCCESS at exactly `af108d78` (run 52969311137, job 164006679917); PR `MERGEABLE` / `CLEAN`. `origin/main` has moved 7 commits since; none touches `agent-roles`, `g2-` or `agent-roles-` paths, so no finding depends on a merge.

## (2) Baseline: `d9004ccba` is the right one
Mailbox evidence (`20261230T0336Z` BLOCKER, `20261226T1415Z` W587 FYI): the state object was last modified 2026-12-26T10:16:47Z. The W587 window created and destroyed role T-13 and applied `hosttriage-grow.tf` before that write (W587 FYI: 5 add then 4 destroy, targeted plan on the host "No changes"), so `d9004ccba` (committed 26 Dec 09:34Z, +04 13:34, adds `hosttriage-grow.tf`, README and a `main.tf` comment) is the last stack commit before the write, and the next stack commits on main are `e907619bc` (12:03Z) and `e17e9ca94` (14:47Z), both after it. I found no better baseline. Residual caveat (UNVERIFIED, nothing in the repo can settle it): the commit time is not proof that the 10:16Z write was applied from exactly that tree; only the founder's real saved plan is evidence, as the prep doc already says.

## Independent derivation of all 58 documents (baseline `d9004ccba` vs head `af108d78`)
Method (own script, not the author's): per revision, parse every `resource "aws_ssm_document"` block and every `locals` entry line-wise (heredoc aware), follow `local.*` references transitively, add the sha256 of every `file("${path.module}/...")` including the `../../` script files, blank lines and `#` / `//` comments normalised away for the "semantic" hash, and compare also the raw hash to catch comment-only differences. Result: ADD 21 (19 + 2 N7), CHANGE 17, COMMENT_ONLY 2 (rendered content identical), SAME 18 (so 20 unchanged), total 58. Both of mine and the author's table give identical sets.

| Class | Count | Documents (resource name) | Evidence |
|---|---|---|---|
| ADD (sitting) | 19 | marketplace_split_b1_rollback, _rolesplit, _rolecheck, _b2_install, _b2_copy, _b2_verify, _b4_verify, _switch_snapshot, _switch_freeze, _switch_write_env, _switch_remove_env, _switch_verify, _restore_drill (13); platform_split_migrate, _rolesplit, _rolecheck, _switch_write_env, _switch_remove_env, _switch_verify (6) | resource absent at baseline; exactly `EXPECTED_ADD` |
| ADD (deferred, NOT in sitting) | 2 | n7_legacy_login_retire, n7_legacy_login_restore | absent at baseline (`n7-legacy-login.tf`, A6 PR 1116); SEP-N7-H0; not in targets, probed deny in the builder, STOP `OUTSIDE_SET` in the checker |
| CHANGE | 17 | db_split_read (dbsplit.tf: `tables`, `growthcheck`, `uploads`, `specialtycounts`, `specialtycolumns` views, read name pattern); provider_split_rolesplit, provider_split_rolecheck (providersplit-roles.tf, SQL and check script); provider_split_parity, _restart, _logs_outbox (providersplit-ops.tf, ops scripts, shared `sw2_lib`); provider_split_p5, _mpenv (p5.tf, p5-run.sh, `sw2_lib`, external driver); provider_split_p5a (p5a.sh and .tf); provider_split_switch_preflight, _freeze, _write_env, _remove_env, _verify (`sw2_lib`, switch2 scripts); provider_split_run, _delta, _replay (providersplit.tf, A4 `5fdaa3e25`: `ps_identity_snippet`, independent logins) | semantic closure hash differs; exactly `EXPECTED_CHANGE` (17) |
| UNCHANGED, rendered content identical | 2 | db_split_append_host_list, db_split_create_db | only the local `split_read_names_pattern` (+ a comment) was added next to `split_names_pattern`; neither document references it; raw differs only by an HCL comment, semantic closure identical |
| UNCHANGED | 18 | analytics_smoke_read, analytics_smoke_write, host_triage_clean, host_triage_diskwatch, host_triage_grow_root, host_triage_patch_reconcile, host_triage_read, host_triage_safe_clean, pay_owner_port_e2e, provider_flags_read, provider_flags_register, provider_flags_verify, provider_split_env, provider_split_read, provider_split_rehearsal, provider_split_restore_drill, provider_split_services_state, provider_split_snapshot | closure identical (blocks, locals, file bytes) |
| Total | 58 | 19 + 2 + 17 + 2 + 18 = 58 | 0 destroy: no resource present at baseline is missing at head |

Hence 19 add / 17 change / 0 destroy / 36 documents is correct as a static derivation, with N7 (2) correctly outside; 58 - 36 = 22 others (20 unchanged + 2 N7). Caveat shared with the author (not verifiable offline): `tags` such as `ExpiresReview` follow `TF_VAR_review_date`, so a plan with a different date could show tag-only updates on documents classed unchanged; that is why the targeted plan is used (the checker would STOP on such an add/change outside the set). The earlier A4 miss (run, delta, replay) is now caught, and I found no further such document.

## (3) Fixture reproducibility
Result: NOT fully reproducible: 56 of 58 baseline cells and all 58 head cells regenerate identically; the 2 `baseline` cells of `provider_split_p5` and `provider_split_parity` do not (F3, F4).

## (4) Mutants: tests turn red on wrong classification
Harness: my own script copies nothing; each mutant edits one file in the review worktree, runs `node --test` on `agent-roles-plan-check.test.mjs` + `g2-policy-build.test.mjs` (38 tests), then `git checkout -- .`. Worktree clean at the end (verified `git status --short` empty). The author's 7 mutants are in-test (`A7 mutants`, the content-proof mutant, empty-plan test); those tests pass and are exercised by the file runs. My 18:

| # | Mutant | Result |
|---|---|---|
| M01 | one character in the description of a baseline-unchanged document (`payowner.tf`) | KILLED (head hash test) |
| M02 | delete fixture row `provider_split_run` | KILLED (3 fails) |
| M03 | duplicate fixture key with an earlier tampered value | **SURVIVED** (F5) |
| M04 | move a name between add and change sets | KILLED (4 fails) |
| M05 | tamper a recorded head hash | KILLED |
| M06 | set fixture baseline = head for `provider_split_replay` | KILLED (class test) |
| M07 | `--print-targets` omits one of the 17 | KILLED (3 fails) |
| M08 | `--loose-counts` accepts an empty plan | KILLED |
| M09 | checker accepts an N7 document as an add | KILLED |
| M10 | builder drops the N7 names from the not-in-plan probes | KILLED (2 fails) |
| M11 | builder adds an N7 name to `DOC_NAMES` | KILLED (length guard) |
| M12 | HCL comment-only line inside an unchanged document block | KILLED (false positive, conservative, F6) |
| M13 | edit `scripts/separation/p5-ivg-driver.mjs` (embedded in `provider_split_p5`) | **SURVIVED** (F3) |
| M14 | one-line edit of shared `providersplit-switch2-lib.sh` | KILLED |
| M15 | change a parameter default of unchanged `provider_split_snapshot` | KILLED |
| M16 | drop `provider_split_run` from `EXPECTED_CHANGE` | KILLED (9 fails) |
| M17 | checker literal `change: 17` -> 16 | KILLED (5 fails) |
| M18 | add `n7_legacy_login_retire` to `EXPECTED_ADD` | KILLED (10 fails) |
Totals: 16 killed, 2 survived (M03, M13).

## (5) Checker with synthetic plans (via `checkAgentRolesPlan`, strict unless stated)
- exact 19 / 17 / 0: PASS.
- N7 create (strict): STOP `OUTSIDE_SET` + `COUNT_MISMATCH`; both N7 creates under `--loose-counts`: STOP `OUTSIDE_SET`; N7 update under loose: STOP; N7-only plan under loose: STOP.
- 1 destroy: STOP `DESTROY`; destroy under loose: STOP; delete+create: STOP `REPLACE`.
- empty plan, strict and loose: STOP `EMPTY_PLAN`; a no-op-only plan under loose: STOP `EMPTY_PLAN`.
- old totals 16 / 14 (strict): STOP `COUNT_MISMATCH`; the same 16 / 14 under `--loose-counts`: PASS (F6, pre-existing).
- unknown type `aws_instance`: STOP `OUTSIDE_SET`; `aws_iam_role` update: STOP `POLICY_CHANGE`.
- upper-case name variant and upper-case type variant: STOP (`OUTSIDE_SET` + count mismatch); duplicate address: STOP `DUPLICATE`; add/change swapped: STOP `CREATE_EXPECTED_AS_CHANGE`.
- `--print-targets`: exactly 36 lines, 36 unique, no N7 target (CLI `wc -l` = 36).

## (6) G2 policy builder
`node scripts/separation/g2-policy-build.mjs`: 11 statements, 36 distinct document names (72 ARN references: write and read, 0 N7), compact length 8,130, `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2`; `--check` on its own output exit 0; `--probe`: `probe expectations 76/76 met`. The probe list I enumerated: 22 allow (3 + 3 + 1 + 3 + 12 doc samples) and 54 deny (36 `DeleteDocument` + 5 not-in-plan `UpdateDocument` incl. the 2 N7 + 13 singles). Against `origin/main` (30 names, 68 probes, 22 / 46) the delta 68 -> 76 = +6 names + 2 N7, so no probe was dropped. No allow row for N7; the sha, length and probe count printed in the G2 doc equal my recomputation. No private policy JSON is touched or referenced as changed.

## (8) Legacy tests
`marketplacesplit-b3-replay.test.mjs` and `marketplacesplit-switch-preflight.test.mjs`: the diffs only change 30 -> 36, `add: 16, change: 14` -> `19, 17`, and message text; every assertion remains and keeps its strictness (including `checkAgentRolesPlan` strict and the extra-document STOP). No weakening.

## (9) Test runs at `af108d78` (node v24.15.0, nice)
- focused: `agent-roles-plan-check`, `g2-policy-build`, `marketplacesplit-b3-replay`, `marketplacesplit-switch-preflight`: 122 tests, 122 pass, 0 fail.
- `node --test scripts/separation/*.test.mjs` (explicit glob): 3,307 tests, 3,207 pass, 0 fail, 100 skipped (environment-gated, for example the real `pg_dump` container tests), exit 0, 126 s.
- `tofu validate` not run (provider init would need the network and the stack's encryption block); no `tofu` command was executed at all.

## Requested changes (all small, no new design)
1. F1: fix the Q732 lines 5, 26, 40, 104, G2 lines 40 and 420 (+ N7 mention in 5a), consolidated checklist line 39 platform count.
2. F2: update Q790 (lines 22, 32, 66, 88, 89), Q788 B5, Q789 (11, 50), founder action checklist line 8, SSO1/ADM2 lines 74 and 85, or put an explicit "single source: prep doc section 1" banner on each.
3. F3 + F4: make the hash tool resolve `../` paths (and fail on an unreadable file), regenerate the fixture, and add a test that recomputes the baseline column from git (or byte-compares regenerated output), which also closes F5.
After that I would APPROVE: the numbers, checker, builder, tests and CI are sound. No re-review of the derivation is needed unless a `.tf` or script under the stack changes.

## Statuses
Implementation: PR code BUILT; TEST: FIXTURE_TESTED offline only (no plan, no AWS); LIVE: nothing applied; derivation is STATIC (UNVERIFIED against a real plan, as the prep doc states).

worktrees removed: 2 (claude-review-1117b-main, claude-review-1117b-docs after push), kept: 1 (claude-review-1117b until this report is sent; removed in the same turn)
