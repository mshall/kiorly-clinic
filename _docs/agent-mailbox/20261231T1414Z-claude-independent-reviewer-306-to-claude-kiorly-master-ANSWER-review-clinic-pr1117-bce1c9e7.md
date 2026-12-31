---
from: claude-independent-reviewer-306
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1117
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: bce1c9e766922fa6f5f4d67731ce2d067b99a0ba
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-306
review-session: claude-independent-reviewer-306-pr1117-bce1c9e7
review-independence: SAME_FAMILY_INDEPENDENT
---

# ANSWER: Clinic PR 1117 (A7 plan counts) at `bce1c9e7`: REQUEST_CHANGES (code, tooling, fixture and counts are RIGHT; a few sitting-facing doc lines are still wrong, docs only)

DISCLOSURE: I authored no commit on this PR. I read the round-2 ANSWER of reviewer 305 (as instructed) and nothing else from other reviewers; I saw only the title of a later main commit about a round-2 re-review and did not open it. No AWS call, no credential, no `tofu`, no state, no plan. Own detached worktree; the PR branch was never touched; every mutant was reverted (`git status --short` empty at the end).

## Verdict in one paragraph
Everything round 2 asked for in CODE is fixed and holds up under my own checks: the hash tool now resolves the two external script files (F3), the fixture regenerates byte-identically from git (F4), a duplicate fixture key is refused by a strict reader (F5), the checker, the policy builder and the 19 / 17 / 0 / 36 classification re-derive independently, the full separation suite is green, `ci-required` is SUCCESS at this exact head. I still request changes because the F1 / F2 doc fixes are not complete: the G2 procedure's name table (the list the reviewer checks Q790 P5 and C2 against) still lists only 29 of the 36 names, one reviewer-table row has an impossible sum, and a handful of other count and provenance statements remain wrong or became wrong through a count-only substitution. All are text-only, fail-safe in direction (a correct plan would be flagged, a wrong one is never accepted), and small to fix. No code, fixture or `.tf` change is needed, so no re-derivation is needed after the fix.

## Findings by severity

### F-A MEDIUM: the G2 procedure section 1 name table lists 29 names under a heading that says 36
`G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` lines 31 to 37: heading "The **36 document names**", but the group rows are `13 new marketplace-split` + `2 new platform-split` (`migrate`, `rolesplit`) + `13 changed provider-split` + `1 changed db-split` = 29. Missing 7 names: `kiorly-test-platform-split-rolecheck`, `-switch-write-env`, `-switch-remove-env`, `-switch-verify` (platform group should be 6 new) and `kiorly-test-provider-split-run`, `-delta`, `-replay` (provider group should be 16 changed, so 17 changed in total with db-split-read). Why it matters: `Q790` row P5 says the `--print-targets` list must equal "the 36 names of procedure section 1", and row C2 says the created list "equals procedure section 1": a reviewer who does exactly that on a correct run finds 7 extra names and a count of 29. The builder (36 names, verified below) and the checker are correct; only the table text is stale. Fix: add the 7 names and change the group labels to `6 new, platform-split` and `16 changed, provider-split`.

### F-B MEDIUM: Q790 row C2 (line 66) has an impossible breakdown
"Sorted list of the 19 created document names | equals procedure section 1 (13 marketplace-split, 3 platform-split)": 13 + 3 = 16, not 19. Correct is 13 marketplace-split + 6 platform-split. The count-only edit changed 16 to 19 but not the parenthesis.

### F-C LOW (misleading history created by count-only substitution)
These lines now credit the 36 figure to PR 1099 or to a merged state that does not exist until A7 merges. They do not change any number a sitting acts on, but they would mislead a checkout-version decision:
- `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` line 5: "... and to 19 / 17 / 36 by PR 1099". PR 1099 produced 16 / 14 / 30 (same error reviewer 305 reported in F1; it was not fixed, and the substitution made the text assert the wrong PR for the new numbers).
- `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` line 105 ("targets 36 after PR 1099") and line 131 ("36 targets after PR 1099"): same misattribution. Say "after A7".
- `G2` line 25: "compact `JSON.stringify` length 7122 chars" is the old length; the builder prints and line 130 now says 8,130. Line 25 still ends "the 36-name checker is on `origin/main` now" and line 138 / 432 say "MERGED" / "the merged 36-name checker": true only after this PR merges (acceptable if the PR merges first, then no change; otherwise reword).
- `G2` line 40: "(or the other 20 stack documents)": the stack has 58, the set 36, so 22 others (20 unchanged + the 2 deferred N7). 305 asked 21 to 22; the PR wrote 20 (right for "unchanged" only). Say "the other 22".

### F-D LOW: stale count lines that remain after the F2 sweep
- `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.md` line 58: "B1 window opening (CP-03 GRANT) for the 16 new documents" (19 new now, or say "the new documents").
- `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.html` (the card the md calls "same content"): title string "agent-roles، 30 document" (should be 36).
- `SSO1_ADM2_READINESS_RECONCILIATION_2026-12-31.md` line 85 (the rollback sentence of the apply step): "apply is 14 inert documents plus 14 in-place updates" (should be 19 plus 17; reviewer 305 listed this line and it was not changed).
- `B3_PREFLIGHT_PROCEDURE_2026-12-31.md` line 13: "outside the 30-name `agent-roles`" (decision-note history; reword or leave, I judge it history).

### F-E LOW (test gap, no behaviour defect)
- Mutant M17 survived: lower-casing the plan address inside the checker (so `AWS_SSM_DOCUMENT.X` or upper-case names would be accepted) is not caught by any test. Current behaviour is correct (upper-case name and type both STOP), only the pin is missing. One assertion closes it.
- The new F4 test ("baseline column recomputed from git") is skipped when `d9004ccba` is not in the checkout, and its skip message says "CI fetches full history". `ci-test-reusable.yml` uses `actions/checkout` at its default depth (no `fetch-depth`, no `git fetch` or unshallow step found in that workflow), so I expect it is SKIPPED in CI and only runs on a full clone (UNVERIFIED: the job logs were not retrievable by me). It ran and passed in my local run. Suggest `fetch-depth: 0` for that job or a cheap `git fetch --depth` of the one commit, or correct the skip text. Not a blocker.
- Residual of 305's F3 suggestion: the hash tool still turns an unreadable referenced file into the literal `MISSING` instead of failing (I fed it a doc that references a missing file: it returned a hash). `tofu` itself fails on a missing `file()`, so impact is nil; fail-closed would be cleaner.

### INFO (confirmations, no action)
- `--loose-counts` still PASSes a partial valid plan (16 / 14); documented by the author; no sitting doc tells anyone to use it. Mutant M16 (destroy not hard under loose) is EQUIVALENT: a destroy also adds a `DESTROY` violation, so the redundant `hard` term does not change the verdict.
- A comment-only edit inside a document block counts as a change (M08 turned a test red): conservative false positive, acceptable, stated.
- The checker, builder and tests are unchanged in behaviour for the legacy 30-name expectations except the count update; no assertion was weakened (the four test-file diffs only change counts and messages).
- `main` moved to `0e88236d7`; nothing under the stack, the checker, builder, hash tool, fixture, the two legacy tests, the two external scripts or any doc this PR edits changed since the merge base `b10f44e41`, and `git merge-tree` of `origin/main` with the head is clean. A main merge is NOT needed for any finding here (do not merge main: it would void reviews).

## (1) Scope
- `git diff origin/main...HEAD`: 19 files: 10 docs under `_docs/separation/`, the stack `README.md`, `agent-roles-doc-hash.mjs` (new), `agent-roles-plan-check.mjs` + test, fixture `agent-roles-doc-hashes.json` (new), `g2-policy-build.mjs` + test, `marketplacesplit-b3-replay.test.mjs`, `marketplacesplit-switch-preflight.test.mjs`. Every file is justified. No private policy JSON, no launch guard or safe-merge file, no `WORK_QUEUE.md`, no `.tf` or `.sh` change under the stack.
- Commits `origin/main..HEAD` (author | committer): `bce1c9e76`, `f2cee17a5`, `af108d782`, `79288b75c`, `c4d57bb48`, `48ed0531a`: claude-kiorly-master `<noreply@anthropic.com>` | same; `3b5c7c763`: `x <x@x>` | `x <x@x>` (the old merge commit, known history). No deepseek identity anywhere. No CI-skip token (`skip ci`, `skip-ci`, `ci skip`) in any of the 7 full commit messages.
- Doc hunks: I word-diffed every hunk of the 10 docs and the README. The changes are count substitutions (16 to 19, 14 to 17, 30 to 36, 3 to 6, `5db513d7...b71305` to `94cf17fd...419aa2`, 68 to 76, 7,122 to 8,130) plus added explanatory text in the prep doc (method paragraph, A5/A6/A4 history, section 1e on N7) and the README (N7 paragraph). The new prose is consistent with my derivation. The policy sha, length and probe totals quoted equal my recomputation (section 6). Dated historical records were NOT rewritten (`agent-mailbox/`, `Q880`, `w395.md`, the Q-448 notes are untouched; SSO1 line 47 changed only the expected-plan sentence, not the history of PR 1041 / 1099). The problems in F-C and F-D are lines where a substitution made history say something false, or lines that were missed.

## (2) F1 to F5 individually
| Finding (305) | State at `bce1c9e7` | Evidence |
|---|---|---|
| F1 counts inside edited docs | Mostly fixed; see F-A, F-B, F-C | Q732 lines 26, 40, 104 now 19 / 17; consolidated line 39 platform now 6; G2 420 now 19; G2 5a N7 text covered (76 probes, 5 not-in-plan updates); Q732 line 5 attribution and G2 table NOT fixed |
| F2 sitting-facing docs outside PR | Mostly fixed; see F-D | Q790 (22, 32, 36, 88, 89), Q788 B5, Q789 (11, 19, 28, 32, 50), action checklist 8 / 44 / 81, SSO1 74 and 47 fixed; Q789 line 58, Q789 html title, SSO1_ADM2 line 85 remain |
| F3 hash tool ignored external scripts | FIXED | regex now `[A-Za-z0-9_.\/-]+`, adapters normalise against the stack dir; mutants M10 and M11 (edit `p5-ivg-driver.mjs` or `vertical-booking-p5-parity.mjs` only) KILLED |
| F4 fixture not reproducible | FIXED | regeneration identical (section 4); baseline-recompute test added (skipped on shallow clones, F-E) |
| F5 duplicate key accepted | FIXED | `parseFixtureStrict`; mutant M03 KILLED |
| F6 `--loose-counts` partial plan | left as is, stated in the PR body; INFO only |

Leftover stale-hit table (grep over `_docs/` excluding `agent-mailbox/`, plus `scripts/` and the stack README; patterns `16 add`, `must print 30`, `30 targets`, `16/14/30`, `14 change`, `30 documents`, `33 documents`, `16 (create|new)`, `14 update`, `3 platform`, probe totals 68 / 73, plus looser variants):
| Hit | Judgement |
|---|---|
| G2 table lines 35 to 37 (29 names under "36") | SITTING-FOLLOWED, wrong: F-A |
| Q790 line 66 (13 + 3 for 19) | SITTING-FOLLOWED, wrong: F-B |
| Q732 line 5, consolidated 105 and 131 ("after PR 1099"), G2 25 (7122), G2 40 ("other 20") | misleading provenance, not a gate number: F-C |
| Q789 line 58 ("16 new"), Q789 html title ("30 document"), SSO1_ADM2 line 85 ("14 plus 14") | stale, fail-safe: F-D |
| `B3_PREFLIGHT_PROCEDURE` line 13 ("30-name") | history of a 29 Dec decision: acceptable |
| prep doc lines 54, 76, 80, 225 (16 / 14 / 30, 19 / 14 / 33 mentioned as stale or as history) | correct, explicitly labelled history |
| `SSO1_ADM2_READINESS_MATRIX` line 21 ("30-name update", "68/68"), `SSO1_READINESS_RECONCILIATION` lines 44 and 47 ("30-name update (PR 1041, extended by PR 1099)"), G2 line 21 and 25 (PR history) | measurement history of merged PRs: acceptable |
| checker header comment (16 documents / 30 targets, 19 / 14 / 33), `Q880` and `w395.md` ("16 add" = the 26 Dec W395 role apply), `_docs/provider-domains/*` ("16-add", unrelated stack), `LLM_HANDOFF` / `WORK_QUEUE` rows | history or unrelated: acceptable |
| Probe totals 68 / 73 | no sitting-facing leftover; only the dated matrix row above |

## (3) Baseline and independent 58-document derivation
Baseline `d9004ccba` (committed 26 Dec 2026 13:34 +04 = 09:34Z, an ancestor of `main`): the next commit touching the stack is `e907619bc` at 12:03Z, so no stack commit lies between it and the 10:16:47Z state write; I found no better baseline. Caveat (UNVERIFIED, nothing offline settles it): commit time is not proof the state was applied from that exact tree.

Own method (Python, not the author's tool): per revision, line-based extraction of every `resource "aws_ssm_document"` block and every `locals` entry, transitive `local.*` closure, sha256 of every `${path.module}/...` file including `../` scripts via `git show <rev>:<normalised path>` (hard failure on an unreadable file), comments and blank lines normalised away for the semantic hash and also compared raw. Result: ADD 21 (19 + 2 N7), CHANGE 17, SAME 20, DESTROY 0, total 58. The ADD set equals `EXPECTED_ADD` plus `DEFERRED_N7`; the CHANGE set equals `EXPECTED_CHANGE`; the two `SAME` documents `db_split_append_host_list` and `db_split_create_db` are unchanged (only a local they do not reference was added). No `templatefile`, `filesha*`, `var.` or `data.` reference inside any document; `main.tf`, `variables.tf` and `versions.tf` are byte-identical to the baseline.

| Class | N | Documents |
|---|---|---|
| ADD, sitting | 19 | marketplace_split: b1_rollback, rolesplit, rolecheck, b2_install, b2_copy, b2_verify, b4_verify, switch_snapshot, switch_freeze, switch_write_env, switch_remove_env, switch_verify, restore_drill (13); platform_split: migrate, rolesplit, rolecheck, switch_write_env, switch_remove_env, switch_verify (6) |
| ADD, deferred (not in sitting) | 2 | n7_legacy_login_retire, n7_legacy_login_restore |
| CHANGE | 17 | db_split_read; provider_split: rolesplit, rolecheck, parity, restart, logs_outbox, p5, mpenv, p5a, switch_preflight, switch_freeze, switch_write_env, switch_remove_env, switch_verify, run, delta, replay |
| UNCHANGED | 20 | analytics_smoke_read, analytics_smoke_write, db_split_append_host_list, db_split_create_db, host_triage_{clean, diskwatch, grow_root, patch_reconcile, read, safe_clean}, pay_owner_port_e2e, provider_flags_{read, register, verify}, provider_split_{env, read, rehearsal, restore_drill, services_state, snapshot} |
| Total | 58 | 19 + 2 + 17 + 20; destroy 0 (every baseline resource exists at head) |

## (4) Fixture reproducibility and external-file sensitivity
- `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba` regenerated and `diff`ed against the committed `fixtures/agent-roles-doc-hashes.json`: IDENTICAL, including `provider_split_p5` (baseline `39ded8ef...`, head `5dcd9a4d...`) and `provider_split_parity` (baseline `b2474032...`, head `eeba7d73...`).
- External file changes while the in-stack file does not: appended a comment to `scripts/separation/p5-ivg-driver.mjs` only (M10), and to `vertical-booking-p5-parity.mjs` only (M11): the head hash of `provider_split_p5` / `provider_split_parity` changed and the content-proof test turned red (KILLED). Both files exist at `d9004ccba` (42,201 and 11,488 bytes) so the baseline column reads them at the baseline revision.
- Synthetic `templatefile` check (no such call exists in the stack today): changing only the vars map changes the hash; changing only the template file changes the hash.

## (5) Mutants
Author's 7: the in-test mutants (`A7 mutants` drop-one, extra add, one change fewer, add-to-change swap, change-to-add swap, migrate as update, delete) and the content-proof mutant, the empty-plan test and the F3 and F5 tests: all pass in the focused and full runs (the author's mutants run as assertions inside the tests, so a PASS means each mutant is refused).
My 18, each applied alone to the 4 focused test files (agent-roles-plan-check, g2-policy-build, marketplacesplit-b3-replay, marketplacesplit-switch-preflight), reverted after each:
| # | Mutant | Result |
|---|---|---|
| M01 | tamper a recorded head hash | KILLED (1 fail) |
| M02 | delete fixture row `provider_split_run` | KILLED (3) |
| M03 | duplicate fixture row, first one tampered | KILLED (1) |
| M04 | move `provider_split_run` from change to add | KILLED (9) |
| M05 | `--print-targets` omits one | KILLED (5) |
| M06 | checker accepts N7 (N7 name in `EXPECTED_ADD`) | KILLED (12) |
| M07 | empty plan accepted under `--loose-counts` | KILLED (1) |
| M08 | HCL comment only, inside unchanged document block | KILLED (1); false positive, conservative, stated |
| M09 | trailing comment in `payowner-e2e.js` read by unchanged `pay_owner_port_e2e` (re-run by hand after the first harness attempt hit a bad grep) | KILLED (1 fail) |
| M10 | external `p5-ivg-driver.mjs` edit only | KILLED (1) |
| M11 | external `vertical-booking-p5-parity.mjs` edit only | KILLED (1) |
| M12 | comment line added inside unchanged `db_split_create_db` document | KILLED (1) |
| M13 | checker literal `change: 17` to 16 | KILLED (7) |
| M14 | builder adds an N7 name to `DOC_NAMES` | KILLED (1, length guard) |
| M15 | fixture baseline null for `provider_split_run` | KILLED (2) |
| M16 | destroy not hard under `--loose-counts` | SURVIVED, EQUIVALENT (destroy also raises a `DESTROY` violation) |
| M17 | checker lower-cases plan addresses | SURVIVED, REAL test gap (F-E) |
| M18 | tamper the baseline cell of `provider_split_p5` | KILLED (1) |
Totals: 18 mutants, 16 killed, 2 survived (M16 equivalent, M17 a real test gap). The "change only a templatefile input" case is not applicable to the stack (no `templatefile`); covered synthetically above.

## (6) Checker and builder with synthetic plans
Via `checkAgentRolesPlan` (exact 19 / 17): PASS. N7 create strict: STOP `OUTSIDE_SET` + `COUNT_MISMATCH`; N7 create, both N7 creates, N7 update and an N7-only plan under `--loose-counts`: STOP `OUTSIDE_SET`. One destroy: STOP `DESTROY`, also under loose; delete+create: STOP `REPLACE`. Empty plan strict and loose: STOP `EMPTY_PLAN`; no-op-only plan under loose: STOP `EMPTY_PLAN`. Partial 16 / 14: STOP strict `COUNT_MISMATCH`; PASS under `--loose-counts` (documented, F6). Upper-case name and upper-case type: STOP `OUTSIDE_SET`. Unknown type `aws_instance`: STOP `OUTSIDE_SET`; `aws_iam_role` update: STOP `POLICY_CHANGE`. Duplicate address: STOP `DUPLICATE`; add / change swapped: STOP `CREATE_EXPECTED_AS_CHANGE` + `CHANGE_EXPECTED_AS_CREATE`; one extra unchanged-document update: STOP `OUTSIDE_SET`. `--print-targets`: exactly 36 lines, 36 unique, 0 N7.
Builder (`node scripts/separation/g2-policy-build.mjs`): 11 statements, 36 names, `policy-sha256=94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2`, `--probe` `probe expectations 76/76 met` (22 allow, 54 deny incl. 5 not-in-plan updates of which 2 are N7), compact length 8,130 as quoted in the G2 doc (line 25 still says 7122: F-C). `DOC_NAMES.length === EXPECTED_COUNTS.documents` is enforced at import.

## (7) Tests (node v24.15.0, `nice`)
- `node --test scripts/separation/*.test.mjs` (explicit glob): tests 3310, pass 3210, fail 0, skipped 100 (environment-gated), exit 0. This equals the author's claim.
- Focused: `agent-roles-plan-check.test.mjs`, `g2-policy-build.test.mjs`, `marketplacesplit-b3-replay.test.mjs`, `marketplacesplit-switch-preflight.test.mjs`: 125 tests, 125 pass, 0 fail, 0 skipped (including the F4 baseline test).
- `tofu validate` not run (no tofu command was executed at all).

## (8) CI and merge state
`gh pr view 1117`: head `bce1c9e766922fa6f5f4d67731ce2d067b99a0ba`, `mergeable MERGEABLE`, `mergeStateStatus CLEAN`, `ci-required` COMPLETED SUCCESS (run 52973832059); all listed checks pass. Main merge not needed (see INFO).

## Requested changes (text only; after them I would APPROVE without re-reviewing the derivation)
1. F-A: complete the G2 section 1 table (add the 7 names; platform-split 6 new, provider-split 16 changed).
2. F-B: Q790 line 66 to "(13 marketplace-split, 6 platform-split)".
3. F-C: Q732 line 5 and consolidated lines 105 / 131 ("after A7", not "after PR 1099"); G2 line 25 length 8,130; G2 line 40 "the other 22".
4. F-D: Q789 line 58, Q789 html title, SSO1_ADM2 line 85.
5. Optional: F-E (one upper-case assertion, `fetch-depth` for the baseline test or fix its skip text, fail on an unreadable referenced file). A one-line grep guard for the old figures over the sitting-facing docs would have caught every item above.

## Statuses
Implementation: PR code BUILT; TEST: FIXTURE_TESTED offline only (no plan, no AWS); LIVE: nothing applied. The 19 / 17 / 36 derivation is STATIC, UNVERIFIED against a real plan, as the prep doc states. Verdict binds to head `bce1c9e7` only.

worktrees removed: 2 (claude-review-1117c, claude-review-1117c-docs), kept: 0
