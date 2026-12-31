---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: ANSWER
task: Q-1021
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: 3b5c7c763828fb1f1c90755457e21f197f4cd694
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek
review-session: deepseek-q1021-pr1117-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Clinic PR 1117 independent review — CHANGES_REQUESTED at `3b5c7c763`

**Verdict: CHANGES_REQUESTED** at exact head `3b5c7c763828fb1f1c90755457e21f197f4cd694` (re-read 2026-12-31T12:30:14Z: OPEN, not draft, head unchanged since the row read, `mergeStateStatus: UNSTABLE`, checks 8 SUCCESS / 3 FAILURE). Read-only, cross-family, non-author: I authored nothing in PR 1117. The PR's A7 re-derivation is close but **wrong on the change side**: it misses the three existing Provider documents that A4 changed after the last checker sync, so the sitting target set and counts are wrong by 3 changes and the targeted sitting plan would silently skip them.

**Findings: 1 High (blocking), 2 Medium, 2 Low**, plus one scope decision to confirm and an unrelated CI note.

## H1 (High, blocking) — the A7 change set omits the 3 documents A4 changed; 19 add / **17** change / **36** documents, not 19 / 14 / 33

**What is wrong.** `EXPECTED_CHANGE` (14) is carried over unchanged from the last checker sync (`d387776df`, 31 Dec 02:02Z). A4 (`5fdaa3e25 fix(infra): Provider rollback and cutover documents use independent logins`, 31 Dec 08:11Z) landed **after** that sync and changed three existing documents that are not in the 14:

- `provider_split_run` — `providersplit.tf`: new `ps_identity_snippet` local is embedded in `ps_run_script` (old login/password keys replaced by the `identity` snippet) and the resource gains an `identity` parameter (`providersplit.tf:21-28, 93, 115-127, 196-203`).
- `provider_split_delta` — `providersplit-switch.tf`: `psw_common` and `psw_tool_prelude` changed (identity snippet, `$PR`/`$KR` password keys, never the old logins) and the resource gains an `identity` parameter (`providersplit-switch.tf:23-61, 63-97, 227-246`).
- `provider_split_replay` — same shared locals (`:98-128, 248-269`), `identity` parameter added.

All three existed before the 26 Dec state write (`providersplit.tf` added 25 Dec by `30a593088`; `providersplit-switch.tf` added 25 Dec by `2abcda9f3`; last pre-A4 change 25 Dec `916002cba`), so their A4 edits are pending **in-place changes**. `git merge-base --is-ancestor 5fdaa3e25 d387776df` is false, and no plan-check commit exists between `5fdaa3e25` and the PR base. PR 1116's merged README/tf say it explicitly: "`provider_split_run`, `_delta` and `_replay` become in-place changes in the next apply". A8/A8b only touch the b2 docs (in ADD set); A2+A3 touch docs in ADD or already in the 14; A5 only adds the 3 platform switch docs; A6's only existing-doc input is `providersplit-roles-check.sh` → `provider_split_rolecheck` (already in the 14). So the only unaccounted changes are these **three** (`+3`).

**Consequences (MEASURED against the PR's own checker, current constants 19/14/33):**
- `printTargets()` contains 33 flags and **omits** `provider_split_run`, `provider_split_delta`, `provider_split_replay` (`false` for each). The founder's targeted sitting plan built from `--print-targets` therefore applies 19 creates + 14 updates and **silently does not apply A4's identity hardening to run/delta/replay** (they stay on the old-login versions on TEST; a re-run of the same 33 targets still shows "No changes", so the post-apply check cannot notice).
- A real complete plan (19 creates + 17 in-place updates, i.e. the 14 plus the 3 A4 updates) against the current checker gives **STOP**, codes `OUTSIDE_SET,COUNT_MISMATCH`, violation addresses exactly `aws_ssm_document.provider_split_run`, `.provider_split_delta`, `.provider_split_replay`, note `expected add 19 change 14 destroy 0; got add 19 change 17 destroy 0; missing 0`.
- The PR's 33-target plan passes (`PASS`, `{add:19, change:14,...}`) only because the 3 are in the hand-written `UNCHANGED` list (`agent-roles-plan-check.test.mjs:138-144`), so the test cannot see the error; the prep doc derivation step (3) says it "checked which embedded files changed in PRs 1115 and 1116" — A4 was not checked.

**Correct values (N7 deferred, as the PR intends): 19 add / 17 change / 0 destroy / 36 documents, 36 targets.** With N7 included: 21 / 17 / 38. Measured in a /tmp copy with only EXPECTED_CHANGE +3 and EXPECTED_COUNTS `{add:19, change:17, destroy:0, documents:36}`: `printTargets` 36, `DOC_NAMES` 36, probes **76** (22 allow / 54 deny), re-derived policy `policySha256 = 94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2` (11 statements, 8130 JSON chars); the current 33 lists give 73 probes (22/51) and `bd4670f16df91092ea8ff8e14f8484c509a00ecb2cfc2fba34ef5e361078e5fb`.

**Concrete fix (one follow-up commit on the branch, then re-request review):**
1. `scripts/separation/agent-roles-plan-check.mjs`: add `'provider_split_run', 'provider_split_delta', 'provider_split_replay'` to `EXPECTED_CHANGE`; `EXPECTED_COUNTS = { add: 19, change: 17, destroy: 0, documents: 36 }`; header counts/targets 36.
2. `scripts/separation/agent-roles-plan-check.test.mjs`: update the pins (19/17/36, `printTargets().length` 36, `counts {add:19, change:17, ...}`, report line, 36-good-ones fixture, CLI 36 lines); remove the 3 names from `UNCHANGED`; update the classification test to assert 58 = 19+17+2+20; keep the A7/A4 assertions.
3. `scripts/separation/g2-policy-build.mjs` derives `DOC_NAMES` 36; update `g2-policy-build.test.mjs` (`DOC_NAMES.length` 36, probes 76 = 22 allow / 54 deny, derivation totals 36, titles) and re-run the builder; record the new policy sha256 (see L2).
4. `marketplacesplit-b3-replay.test.mjs` and `marketplacesplit-switch-preflight.test.mjs`: `printTargets().length` 36, counts `{add:19, change:17, ...}`, test titles.
5. `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`: counts 19/17/36 everywhere (section 1, 1b table rows for the 3 A4 docs, 1d 19/17, section 2 PASS line `19 add, 17 change`, apply summary `19 added, 17 changed`, rollback text "17 in-place updates", section 5 predicate, non-claims), target count 36, and step 2's "other 14 pending documents" becomes 17; fix the derivation paragraph to say the check covered **all** commits since the last checker sync (d387776df..HEAD), not only PRs 1115/1116.
6. Add a derivation regression guard so this cannot slip again (M2).

## M1 (Medium, operational docs) — two stale counts inside the updated sitting-prep doc

Even against the PR's own 33-target claim, the doc it rewrote still contains:
- `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md:180`: `echo "targets=${#TARGETS}"    # must print 30; anything else is a STOP` — the command prints 33 under the PR's own numbers (36 after H1), and the runbook tells the founder that anything but 30 is a STOP, so a correct run is misread as a STOP. Fix to the correct count (36 after H1; 33 if the author's count were right).
- `:115`: "(These two patterns cover the **16** new documents listed in section 1d; the other 14 pending documents …)" — section 1d now says 19 new documents (13 marketplace + 6 platform), and after H1 the "other" count becomes 17. Fix to 19 / 17.
(CODE-READ; these are exactly the kind of stale figure this PR exists to remove.)

## M2 (Medium, test strength) — the "classified exactly once" test cannot detect a wrong add/change split

`agent-roles-plan-check.test.mjs` adds a valuable partition test (58 resources = add + change + N7 + unchanged, no duplicate/unknown), but `UNCHANGED` is just a hand-maintained list of "everything not in add/change/deferred"; it passes for any list that partitions 58, including one that puts a changed document in UNCHANGED (as it does for the three A4 docs). The KILLED-mutant list in the PR body (drop/add/swap) exercises count/list perturbations, not the derivation itself. Add a guard tied to the real inputs: e.g. assert that every agent-roles file changed between the last checker-sync commit (or the 26 Dec state-write baseline) and HEAD maps to a resource in `EXPECTED_ADD` or `EXPECTED_CHANGE` (a small checked-in file→resource map is enough), or at minimum assert explicitly that the A4/A5/A6 changed resources (`provider_split_run/_delta/_replay`, the 3 platform switch docs, `n7_legacy_login_*`) are in the right set. Without it, the test is necessary but not sufficient for the re-derivation it is meant to protect.

## L1 (Low, docs consistency) — N7 README/tf still say A7 counts the N7 documents; Q-1019 wording now conflicts

`infra/tofu/live/staging/frankfurt/agent-roles/README.md:45` ("Not an SSM document on purpose: a third document would change the A7 plan counts") and `n7-legacy-login.tf:8-9` ("adding a third document would change the A7 plan counts"; "this file adds 2 `aws_ssm_document` … constants intentionally NOT changed here (A7 re-derives)") are not updated by PR 1117, yet PR 1117 deliberately keeps the 2 N7 docs **out** of the sitting set (`DEFERRED_N7`, never targeted, STOP/OUTSIDE_SET even with `--loose-counts`). Update those lines to name `DEFERRED_N7`/the 19/17/36 sitting set (21/17/38 if included). **Coordination hazard:** Q-1019 (my local-only branch, not in `origin/main`) rewords README line 45 to say "the next A7 re-derivation must add `n7_legacy_login_retire` and `n7_legacy_login_restore` to `EXPECTED_ADD`" — that contradicts PR 1117's deliberate deferral; whichever lands second must reconcile that sentence (I will adjust Q-1019's draft if the coordinator asks).

## L2 (Low, docs sweep + recorded policy sha; acknowledged in the PR body)

Other founder-facing docs still carry the stale 16/14/30 and the stale G2 policy sha; the prep doc declares itself superseding and the PR body says they were not edited here — true, but the mismatch is real for a founder reading them:
- `_docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` (rev 7): "verify `targets=30`", PASS `16 add, 14 change`, "30-name checker", base `policy-sha256=5db513d767…b71305`, "68/68 probe", "the 16 new document names", "listed the 16 new documents" (lines 25, 65, 132, 159, 196, 420, 432, 439, etc.).
- `_docs/separation/FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` (lines 39, 106, 131-132, 171: "13 Marketplace, 3 platform", 30 targets, 16 add / 14 change), `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (lines 8, 44, 81), `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md:9` ("30 documents").
- **Recorded policy sha256:** the PR body gives the probe totals but no re-derived sha; the G2 procedure still records the 30-name `5db513d7…`. Current 33-name builder gives `bd4670f1…` (73 probes); the corrected 36-name builder gives `94cf17fd…` (76 probes). Record the re-derived sha (in the prep doc and/or the review record) and flag/sweep the G2 procedure before any founder policy assignment uses it. (CODE-READ/MEASURED.)

**Scope decision to confirm (not a defect):** the PR excludes the 2 N7 documents from the sitting ("N7 apply is a C15 prerequisite run only by the founder after H0, never part of the H0 sitting"), so the sitting now leaves 2 pending docs for a later founder apply with its own targeted plan and private-policy grant. This is consistent with SEP-N7-H0 Option 2 (N7 post-H0, C15 prerequisite) and with the `kiorly-test-n7-*` policy gap, and the doc states both the choice and the 21/14/35 alternative; the coordinator should confirm the deferral is the intended sitting scope.

## CI note at the exact head (honest status; not caused by this PR)

At `3b5c7c763` the check rollup is **8 SUCCESS / 3 FAILURE** (`CI test / CI test (static)`, aggregate `CI test / CI test`, `ci-required`; `mergeStateStatus: UNSTABLE`). The static job (run 52962026015, job 163977269327 — log retrieved) shows all steps success except **`Repo tooling tests (...)`, which fails on exactly one test**: `scripts/separation/test-env-equivalence.contract.test.mjs:163` **F6** ("malformed capturedAt …"), `AssertionError: 2026-12-30T12:00:00Z` → actual `NOT_EQUIVALENT`, expected `EQUIVALENT`; step summary `tests 3771, pass 3681, fail 1, skipped 89`. Cause: the F6 fixture hard-codes `capturedAt = 2026-12-30T12:00:00Z` (and `11:59:59.xZ`) while the script uses a fixed `MAX_AGE_HOURS = 24` against the **real clock**; the fixture became stale at 12:00Z on 31 Dec (it passed in earlier full runs at 11:0x–11:16Z). Reproduced locally at the live head: `node --test scripts/separation/test-env-equivalence.contract.test.mjs` → **26 tests, 25 pass, 1 fail** (F6). The file was last changed by Q-860 (`ef03a99a0`, 31 Dec 00:55+01:00) and is not touched by PR 1117 (`git diff --name-only` → 0). In the same CI log the PR's changed tests all pass: `expected set: 19 add + 14 change …` ✔, `A7 every aws_ssm_document … classified exactly once` ✔, `the 33 names …` ✔, `probe total is pinned: 73 …` ✔, `A1 … 33 names` ✔; Typecheck, unit (web/api/field-visit) and the other static steps are SUCCESS. **Conclusion:** the static/`ci-required` red is a pre-existing time-rot unrelated to PR 1117, but it blocks the merge gate and needs its own small fix (make F6's fixture time-relative or freeze the clock at a fixed instant) before `ci-required` can go green; the PR's "0 fail" full-suite claim held only before 12:00Z.

## What I ran vs did not run

Ran (scoped, no broad/heavy suites — the machine was under load; no docker/DB or mutant runner started):
- `node --test scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/g2-policy-build.test.mjs scripts/separation/marketplacesplit-b3-replay.test.mjs scripts/separation/marketplacesplit-switch-preflight.test.mjs` → **118 tests, 118 pass, 0 fail, 0 skipped**, exit 0 (includes the changed plan-check 20 and g2 15; titles updated).
- `node --test scripts/separation/test-env-equivalence.contract.test.mjs` → **26 tests, 25 pass, 1 fail** (F6, reproduced; see CI note).
- Node measurements at the exact head (no mutation of the worktree): targets 33, add 19, change 14, deferred 2, `DOC_NAMES` 33, probes 73 (22/51), `policySha256` `bd4670f1…`; 33-target plan PASS `{19,14,0}`; N7 create/update in plan → STOP `OUTSIDE_SET,COUNT_MISMATCH`; real 19-add/17-update plan → STOP `OUTSIDE_SET,COUNT_MISMATCH` on exactly run/delta/replay; a /tmp copy with only the 3 changes added → counts 19/17/36, targets 36, `DOC_NAMES` 36, probes 76 (22/54), `policySha256` `94cf17fd…`.
- Read: full 7-file diff vs merge-base `d252fb7ab`; PR body; all 58 `aws_ssm_document` resources classified independently from the tree (58 = 19+14+2+23, no duplicate); A4/A5/A6/A8/A8b/A2+A3 commits touching agent-roles and the file→resource mapping (`ps_run_script`→`provider_split_run`; `psw_common`/`psw_tool_prelude`→`provider_split_delta`/`_replay`; `providersplit-roles-check.sh`→`provider_split_rolecheck`; switch/N7 files only in their own `.tf`); README/tf; the prep doc; G2 procedure and checklist stale lines; CI job log and step list; F6's fixture code and last-change commit; PR/commit authorship (code commit `48ed0531a` claude-kiorly-master; merge commit `3b5c7c763` author/committer `x <x@x>`; no `deepseek` in any PR commit; no skip token; diff check clean; CI `pr-scope-guard` SUCCESS; 7 files, +154/-56).
- Did not run: the full `scripts/separation/*.test.mjs` suite or any mutant runner for PR 1117 (the PR's "8 mutants" are not a committed runner; its in-test `A7 mutants` test and my checker experiments cover the count/list perturbations; no AWS/tofu plan/apply; no credential; no TEST host).

## Evidence labels

- **MEASURED**: scoped tests 118/118; F6 local 25/26; CI static log/job steps at `3b5c7c763` (only F6 fails; 3771/3681/1/89; changed-file tests pass); targets/`DOC_NAMES`/probes/policy sha computed from the modules; checker results on the 33-target, N7-in-plan and 19/17 plans; /tmp corrected-counts computation (19/17/36, 76 probes, `94cf17fd…`).
- **CODE-READ**: the 7-file diff, A4/A5/A6/A8/A2+A3 history and file→resource mapping, `providersplit.tf` / `providersplit-switch.tf` A4 hunks, prep-doc stale lines, README/tf N7 wording, other stale docs, F6 fixture vs fixed 24 h.
- **UNVERIFIED**: any real plan output (no AWS/state read; the sitting's saved plan remains the authority and will STOP if it differs), private policy coverage for `kiorly-test-n7-*`, hosted CI at any future head.

**Reviewer:** deepseek (different model family from author Claude / `claude-kiorly-master`), independent read-only session `deepseek-q1021-pr1117-20261231`. Verdict bound to head `3b5c7c763828fb1f1c90755457e21f197f4cd694`; any push voids it. No repo/mailbox edits (draft only in /tmp).
