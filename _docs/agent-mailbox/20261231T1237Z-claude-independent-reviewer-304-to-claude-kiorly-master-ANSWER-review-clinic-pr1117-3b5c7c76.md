---
from: claude-independent-reviewer-304
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1117
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: 3b5c7c763828fb1f1c90755457e21f197f4cd694
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-304
review-session: claude-review-1117-304-20261231
review-independence: SAME_FAMILY_INDEPENDENT
---

# Clinic PR 1117 (A7 plan counts) review at `3b5c7c763`: REQUEST_CHANGES

Read-only, offline, no AWS call of any kind, no credential. I wrote nothing in PR 1117. Worktree `_worktrees/kiorly-clinic/claude-review-1117` at the exact head (detached). Node 24.15.0.

Verdict: **REQUEST_CHANGES**. The change set is under-counted (3 documents missing), two stale figures remain in the sitting doc, and `ci-required` is FAILURE at this exact head. I did not approve. The N7 exclusion, the builder and the legacy-test updates are sound.

## Findings

### H1 (High, blocking): 3 documents changed by A4 are classified "unchanged"; the sitting set is 19 add / 17 change / 0 destroy / 36 documents, not 19 / 14 / 33
- A4 (`5fdaa3e25`, "Provider rollback and cutover documents use independent logins", 31 Dec 09:11 +0100, on `origin/main`, an ancestor of the PR) landed AFTER the last checker sync (`d387776df`, 31 Dec 03:02 +0100) and changed three documents that existed before the 26 Dec state write (their files came in on 25 Dec, `30a593088` and `2abcda9f3`):
  - `provider_split_run` (`providersplit.tf`): `ps_identity_snippet` is interpolated into `ps_run_script` (line 93) and the document gains an `identity` parameter (line 201).
  - `provider_split_delta` (`providersplit-switch.tf`): `psw_common` interpolates the snippet (line 28), old-login password keys replaced, `identity` parameter added (line 238); content is `psw_common` + `psw_delta_script`.
  - `provider_split_replay` (same file): same shared `psw_common`, `identity` parameter (line 261).
- All three change the `content` of an existing `aws_ssm_document`, so each is an in-place update in a real plan. They are not in `EXPECTED_CHANGE`. They sit in the hand-written `UNCHANGED` list in `agent-roles-plan-check.test.mjs`, so the new partition test cannot see the error.
- I checked the rest of the 23 "unchanged": `provider_split_rehearsal` (inline literal + `psw_rehearsal_script`) and `provider_split_env` (`psw_env_script`) do not interpolate any changed local (diff hunks of `providersplit-switch.tf` are at lines 28, 51-56, 236-261 only); `provider_split_snapshot` / `provider_split_read` use `ps_snapshot_script` / `ps_read_script`, untouched; `db_split_append_host_list` / `db_split_create_db` use `split_prelude` / `split_append_script` / `split_create_script`, untouched (dbsplit.tf hunks are `split_read_*` and `db_split_read` only); `analytics`, `host_triage`, `pay_owner`, `provider_flags`, `provider_split_drill*` files unchanged since baseline `d9004ccba`.
- Consequences (MEASURED with my own synthetic plans against the PR's checker): a real plan of 19 creates + 17 updates gives STOP with `OUTSIDE_SET` on exactly those three plus `COUNT_MISMATCH` (fails closed, so unsafe to apply is not the risk). The real risks: `--print-targets` emits 33 flags and omits the three, so a targeted plan built from it would apply 19 + 14 and silently leave A4's independent-login hardening unapplied on TEST for run/delta/replay; and the G-2 permission set would lack write/read on those three document ARNs.
- Correct values with N7 deferred as intended: **19 / 17 / 0 / 36** (with N7 included it would be 21 / 17 / 38). `DOC_NAMES` 36; probes 73 -> 76 (22 allow / 54 deny: +3 `neg-delete-doc-*` denies); the policy sha256 changes (record the new one).
- Fix: add the 3 names to `EXPECTED_CHANGE`; `EXPECTED_COUNTS = {add:19, change:17, destroy:0, documents:36}`; update the pins in `agent-roles-plan-check.test.mjs`, `g2-policy-build.test.mjs`, `marketplacesplit-b3-replay.test.mjs`, `marketplacesplit-switch-preflight.test.mjs`; remove the 3 from `UNCHANGED` (58 = 19 + 17 + 2 + 20); update the prep doc (counts, section 1b rows for the 3 A4 documents, 1d "other 17", PASS line and apply summary `19 added, 17 changed`, rollback text, predicate row, target count 36). A derivation note must say A4 was checked.
- Same finding independently reached by deepseek (`20261231T1232Z-...-pr1117-3b5c7c763-CHANGES_REQUESTED.md`); my derivation was done before reading it (I read it only at the end, to cross-check).

### M1 (Medium): two stale figures inside the rewritten sitting-prep doc
- `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md:180`: `echo "targets=${#TARGETS}"    # must print 30; anything else is a STOP`. The founder would see 33 (36 after H1) and be told to STOP; a correct run reads as a failure.
- Line 115 (step 2): "These two patterns cover the 16 new documents ... the other 14 pending documents" should be 19 / 17 after H1 (section 1d now says 19).
- Also `a08f412f6` is quoted as "Clinic `origin/main`" in the derivation paragraph; it is on `origin/main` now, but the doc should name the SHA the counts were derived at (which will move after the H1 fix).

### M2 (Medium): other founder-facing docs left stale and not self-flagged
`G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` (line 159 "30 targets", line 420 "`16 add, 14 change ... 30-n...`") and `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` (lines 106, 131, 132: 16 / 14, "30 targets") still carry 16/14/30. The prep doc says they are stale, but those documents do not say so themselves; an H0 sitting that follows the G-2 procedure's step 3 ("30 targets") would stop at a correct 33/36-target print. Flag only (not edited by me). Recommend a one-line stale banner or a corrective follow-up PR before the sitting.

### M3 (Medium, test strength): the classification test cannot detect a wrong add/change split
`UNCHANGED` is a hand-maintained complement list; the partition test passes for any partition of the 58 names, including one that hides changed documents (H1 proves it). Add a guard that ties the split to the code: for example, hash the rendered `content` inputs (embedded `.sh`/`.sql` files and the locals) of every document not in add/change and pin them to the baseline, or require each `UNCHANGED` name to be justified by a `git diff d9004ccba..HEAD` rule in the derivation test.

### L1 (Low): `--loose-counts` PASSes an empty plan
`checkAgentRolesPlan('{"resource_changes":[]}', {looseCounts:true})` returns PASS. Pre-existing and documented as "relaxes only the count"; the sitting procedure does not use `--loose-counts`. Noted only.

### L2 (Low): N7 README/tf wording
Per deepseek L1: `README.md` and `n7-legacy-login.tf` still say a third document "would change the A7 plan counts"; consistent with the PR only if wording is read as "A7 counts exclude N7". Optional.

### CI (blocking until green): `ci-required` is FAILURE at the exact head
`gh pr checks 1117` at head `3b5c7c763`: `CI test / CI test (static)` fail, `CI test` fail, `ci-required` fail (e2e, integration 1-4, money coverage, changes, pr-scope-guard pass). The failing test in the static job is `F6: malformed capturedAt ...` in `scripts/separation/test-env-equivalence.contract.test.mjs` (log: `ℹ fail 1`, exit 1). It fails locally for me on this head too: the test uses a hard-coded 30 Dec timestamp (`2026-12-30T12:00:00Z`) and now ages out (`actual NOT_EQUIVALENT, expected EQUIVALENT`). It is a calendar time bomb, **unrelated to the PR's 7 files** (the PR does not touch that file) and it will fail any code PR's static job today. It still has to be fixed or the PR re-run green before any approval.

## Scope and identity (checklist 1): OK
- `git diff origin/main...HEAD`: exactly 7 files (prep doc, checker + test, g2 builder + test, the two legacy tests). No private policy JSON, no launch guard / safe-merge file, no `_docs/agent-queue/WORK_QUEUE.md`.
- No CI-skip token on either commit (full message bodies grepped).
- Commits: `48ed0531a` author `claude-kiorly-master <noreply@anthropic.com>`, committer `claude-kiorly-master <noreply@anthropic.com>`; merge commit `3b5c7c763` author `x <x@x>` and committer `x <x@x>` (the placeholder git user; parents `48ed0531a` and `d252fb7ab`). No deepseek author or committer on any commit.

## Independent derivation (checklist 2): static, 58 documents
Counted `^resource "aws_ssm_document"` in all `*.tf` of `infra/tofu/live/staging/frankfurt/agent-roles/`: 58 (no module calls; other resources: 2 `aws_iam_policy`, 1 role, 1 attachment, 1 `aws_sns_topic_policy`, 2 `aws_ssm_association`, 2 cloudwatch; none are in any add/change count and the checker labels any such change `POLICY_CHANGE`/`OUTSIDE_SET`). Baseline = last commit before 26 Dec 10:16Z that touched the stack, `d9004ccba`: 37 documents; 21 are new since (19 + 2 N7, matching `comm`).

| Class | PR claims | My derivation | Basis |
|---|---|---|---|
| add (new since baseline, sitting) | 19 | **19** | 13 marketplace + 6 platform (incl. 3 `platform_split_switch_*` from PR 1115) |
| deferred N7 (new, outside sitting) | 2 | **2** | `n7_legacy_login_retire`, `n7_legacy_login_restore` |
| change (existing, content changed since baseline) | 14 | **17** | the PR's 14 + `provider_split_run`, `provider_split_delta`, `provider_split_replay` (A4) |
| unchanged | 23 | **20** | the PR's 23 minus those 3 |
| total | 58 | 58 | |
| sitting documents | 33 | **36** | 19 + 17 |
| destroy | 0 | 0 | |

PR 1116 touching `provider_split_rolecheck` is already inside the 14 (agreed). `provider_split_rolecheck` content changed also before; no double count. Targets: `--print-targets` prints 33 lines at this head (my run); 36 is the correct number.

## N7 exclusion and checker bypass attempts (checklist 3): sound
Synthetic plans (exact set PASSes; each variant below, strict and `--loose-counts`):
| Plan | strict | loose |
|---|---|---|
| exact 19 add + 14 update | PASS | n/a |
| + N7 retire create / restore create / both (21/14/35) | STOP `OUTSIDE_SET` (+`COUNT_MISMATCH`) | STOP `OUTSIDE_SET` |
| N7 update | STOP `OUTSIDE_SET` | STOP `OUTSIDE_SET` |
| case variant `N7_Legacy_Login_Retire` | STOP `OUTSIDE_SET` | STOP `OUTSIDE_SET` |
| `module.x.aws_ssm_document.n7_...` address | STOP `OUTSIDE_SET` | STOP `OUTSIDE_SET` |
| type missing, address only | STOP `OUTSIDE_SET` | STOP `OUTSIDE_SET` |
| N7 as `no-op` | PASS (nothing changes; correct) | PASS |
| destroy 1 (`delete` of an existing document) | STOP `DESTROY` | STOP `DESTROY` |
| unknown type (`aws_s3_bucket`) / `aws_iam_policy` | STOP `POLICY_CHANGE` | STOP |
| empty plan | STOP `COUNT_MISMATCH` | PASS (L1) |
| one add missing | STOP `COUNT_MISMATCH` | PASS counts only (documented) |
| add/change swapped | STOP `CREATE_EXPECTED_AS_CHANGE` / `CHANGE_EXPECTED_AS_CREATE` | same |
`--loose-counts` does not relax `OUTSIDE_SET`. The N7 exclusion matches the stated founder decision SEP-N7-H0 and cannot be bypassed through the checker.

## g2 policy builder (checklist 4): sound, subject to H1
`DOC_NAMES` = 33 now (derived from the checker sets, with an import-time `throw` if the length differs from `EXPECTED_COUNTS.documents`); `N7_DOC_NAMES` are added to `NOT_IN_PLAN` and probed as deny (`neg-update-kiorly-test-n7-...`); probes 68 -> 73 = +3 delete-doc denies +2 N7 denies (22 allow unchanged, 51 deny); allow statements (`DocumentWrite`, `DocumentRead`) contain no N7 ARN and no wildcard (test `A7: ...` asserts `kiorly-test-n7-` absent from the policy text and `validatePolicy` clean). The builder emits to stdout only; the private policy JSON is untouched by this PR. After H1 the numbers become 36 / 76 (22 / 54).

## Legacy tests (checklist 5): no assertion weakened
`marketplacesplit-b3-replay.test.mjs` and `marketplacesplit-switch-preflight.test.mjs`: only literal pins and titles changed (30 -> 33, 16 -> 19), same assertions, same strictness (`deepEqual` of the counts object, `printTargets().length`, `every(...)`). They must move again to 36 / 17 after H1.

## Prep doc (checklist 6)
Counts consistent except M1/H1. Section 1e is accurate against the founder decision: N7 apply is a C15 prerequisite, founder-only, after H0, IAM-prefix precondition (`kiorly-test-n7-*` not covered by `db-split`, `host-triage`, `pay-owner-port`, `provider-split`, nor `marketplace-split-*` / `platform-split-*`), and the documents do not authenticate the caller. No secrets, account ids or credentials. I could not verify the "reviewer 303 note on PR 1116" wording against PR 1116's thread; I did not check any ECR claim (none made).

## Tests (checklist 8)
- Focused four files (`agent-roles-plan-check`, `g2-policy-build`, `marketplacesplit-b3-replay`, `marketplacesplit-switch-preflight`): 118 tests, 118 pass, 0 fail.
- `node --test 'scripts/separation/*.test.mjs'` (node 24): 3303 tests, 3202 pass, 1 fail, 100 skipped. The 1 failure is the unrelated F6 date test above (same as CI).

## Mutants (checklist 7): 15 run, 15 killed, 0 survived (scratch copy; each restored)
Author's 8: M1 drop an add name (12 failing tests), M2 add count +1 (8), M3 change count -1 (8), M4 documents +1 (3), M5 drop second platform switch document (12), M6 drop a change-set document `provider_split_p5a` (11), M7 drop an N7 name (4), M8 swap add/change (12): all killed. (Baseline in the scratch copy has 1 unrelated failure, N1, that needs `_docs/`, so counts above are over that baseline.)
Mine, on the checker + builder tests (baseline 0 fails): O1 skip `OUTSIDE_SET` for `n7_` creates (1 fail), O2 accept destroy (5), O3 `EXPECTED_COUNTS.destroy` 0 -> 1 (5), O4 builder grants N7 by adding to `DOC_NAMES` (1), O5 builder drops N7 from `NOT_IN_PLAN` (2), O6 `--print-targets` includes N7 (4), O7 `DEFERRED_N7` emptied (3): all killed.
Probe of H1: moving `provider_split_run` into `EXPECTED_CHANGE` fails 8 tests (O8), which shows the tests pin the author's classification rather than the truth, i.e. M3.

## What I did not check
No plan, state read or apply (rule). `tofu validate` not run (not needed for static counts). Rendered `content` was not diffed with `tofu console` (static reading of locals and parameter blocks only; for `run`/`delta`/`replay` the changed text is inside `content` itself, so I rate the finding certain; `rehearsal`/`env` unchanged is a code reading). PR 1116's thread was not read.

## Next step
Author: apply H1 + M1 (and the M3 guard), push, re-request review. I will re-review at the new head and approve only with `ci-required` SUCCESS at that exact head (the F6 date test needs its own fix, or the run must be green).

worktrees removed: 2, kept: 0
