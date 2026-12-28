# AH-C2 criterion 14 evidence run plan and after-the-fact review records (Q-011, 28 Dec 2026)

Status: PLAN ONLY. Nothing in this file was run against a remote. No `workflow_dispatch`, no write to any repository, no comment, no deploy. Every command in section 5 is labelled NOT RUN. This file marks no criterion MET and registers no evidence.

Base: Clinic `origin/main` `6edea7df2` (read 28 Dec 2026). Labels: CODE-READ (file at `origin/main`), MEASURED (local `git` or `gh` read), UNVERIFIED, NOT RUN.

## 1. What criterion 14 requires (CODE-READ, `_docs/separation/ah-c2-manifest.json`, row 14)

"CI passes without unjustified bypasses". Risk 3, evidence kind `MEASURED`, environments `LOCAL` or `CI`, four repos (`clinic`, `marketplace`, `provider-services`, `backend-components`; the manifest and the tool know four, not five). Verifier requirement: 2 verifiers, at least 1 foreign family. Four metrics, each `== 0`:

| Metric | Meaning | Today |
|---|---|---|
| `required_checks_failing` | declared required check (name and app id) absent or not `success` at the exact candidate head | no value |
| `undeclared_exclusions` | bypass-shaped construct in a workflow not named in the declared file, plus declared ones without an exit condition | no value |
| `new_direct_code_pushes` | commits after the declared start commit that are not the merge commit of a MERGED PR, touch code, and are not in `acceptedDirectPushes` | no value |
| `negative_controls_not_red` | declared control whose run is missing, at another sha, wrong workflow or event, or did not fail in the declared job | no value |

Manifest row 14 holds `evidence: []`, `verifiers: []`, `candidate` null. Verifier result MEASURED earlier today by the coordinator inventory: 0 of 14 MET (nothing registered).

## 2. What exists (all merged on `origin/main`)

| Item | Artifact | Label |
|---|---|---|
| Measuring script, pure `measure()` plus `--collect` (read-only `gh`) | `scripts/separation/ci-gate-inventory.mjs` v0.2.0 and `.test.mjs`, Clinic PR 821 squash `9f1e2ac48` | FIXTURE_TESTED; the live `--collect` has never run (UNVERIFIED) |
| Evidence record format and registrar, refuses malformed records | `scripts/separation/ah-c2-evidence-record.mjs`, CP-22 (PR 829) | FIXTURE_TESTED |
| Evaluator, 14 rows, foreign-family verifier rule | `scripts/separation/ah-c2-verify.mjs` | FIXTURE_TESTED |
| Merge wrapper bound to exact head and two review records for risk 3 | `scripts/ci/safe-merge.sh`, `_docs/runbooks/SAFE_MERGE.md` | FIXTURE_TESTED |
| Main-push guard (refuses code commits pushed to main from any branch) | `.githooks/pre-push`, `scripts/ci/main-push-guard.sh`, `scripts/ci/ensure-hooks.sh` | FIXTURE_TESTED; bypassable with `--no-verify` (stated limit) |
| Coordinator rulings for criterion 14 (class A) | `20261227T2300Z-claude-coordinator-to-all-ANSWER-ahc2-criteria-13-14-coordinator-statements.md`: (1) direct-push counting starts after the W599 and PR 733 pushes, which are accepted historical exceptions listed with their SHAs in the declared file; (2) candidate heads are fixed once, inside the 72 h window, by the coordinator after PRs 818, 821, 823 merge; (3) no undeclared exclusion is ever added to force a count to 0. Call budget: `20261228T0320Z-...-ANSWER-c14-collect-call-budget.md` (60 read-only `gh api` GET for one collect attempt, GET only) | CODE-READ |
| PR-head `ci-required` SUCCESS on 9 of 9 PR heads checked on 27 Dec | `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 4.4 | MEASURED then; stale for any new candidate head |

Open review concern on the script itself (CODE-READ, mailbox): DeepSeek's last verdict at `6fff7e21` was CHANGES_REQUESTED (exact-head CI red on an allowlist self-test; default-deny scanner throws on 27 of 45 real workflows, so `--collect` would exit 3; spaced-key YAML silent zero; narrowing triggers returning `[]`), Kimi APPROVE at the same head. What happened between `6fff7e21` and the merged squash `9f1e2ac48` was not re-read for this plan: UNVERIFIED whether those findings were fixed. A live run is meaningful only if the scanner completes on the real workflows (exit 3 means "no evidence", not "zero").

## 3. What is missing for criterion 14 (the gap list)

| # | Gap | Who can close it | Blocks |
|---|---|---|---|
| G1 | No `declared.json`: required checks and `checkAppId` per repo, exclusion list with exit conditions (e.g. `two-service`, `openapi compat`, `contract-route-ownership`, the four immutable `no-copies` artifacts), `reviewedWorkflows` pinned by blob sha for workflows the scanner throws on, `acceptedDirectPushes` with the ruling, `negativeControls` | agent drafts; coordinator accepts the exclusions | all four metrics |
| G2 | No candidate heads and no start commits (`heads.json`, `starts.json`); the manifest candidate is null. Coordinator fixes them once, after PRs 818, 821, 823 merge | coordinator | metrics 1 to 3 |
| G3 | Negative controls: the tool needs, per repo, a `workflow_dispatch` run executed AT the candidate main head that FAILS in the declared job. No such control workflow or run is known to exist (a grep of Clinic `.github/workflows` for "negative control" found none, CODE-READ). Creating the control workflows and dispatching them are writes | needs a founder or coordinator authorisation (see section 6) | metric 4 |
| G4 | Live `--collect` never run; scanner coverage on real workflows UNVERIFIED (section 2 concern) | agent, read-only, within the 60 GET budget | metrics 1 to 3 |
| G5 | After-the-fact review records for the two direct pushes, bound to the right SHAs (section 4) | reviewers | metric 3 acceptance |
| G6 | An evidence record JSON under `_docs/separation/evidence/c14-*.json`, registered with `ah-c2-evidence-record register` | agent, after G1 to G4 | manifest row |
| G7 | Verifier records: 2 verifiers, one foreign family, bound to the candidate head | reviewers | criterion 15 chain, not criterion 14 itself |
| G8 | `skip ci` squash titles on Clinic code merges mean no main-push CI run exists; proof is the PR-head run, so the inventory must list one `ci-required` result per merge (the tool does this for the exact candidate head only; a per-merge list in the range is not produced) | agent (plan note), reviewers decide whether the candidate head alone suffices | metric 1 scope |

## 4. After-the-fact review records for the two direct pushes

Format that counts (CODE-READ, `SAFE_MERGE.md`): a mailbox ANSWER on `origin/main` with `review-repo`, `review-pr`, `review-head` (full 40-hex), `review-verdict`, `review-reviewer`, `review-session`. Risk 3 needs 2 distinct reviewer names, each at the exact head; the author's family counts less ("prefer a different model family for high risk", V22). A record is bound to one head; the direct pushes have no PR head of their own, so a record bound to the direct commits must name the commit SHAs in its body and use the SHA of the last commit as `review-head` (proposed convention, see risk R3).

### 4.1 PR 733 (direct push, 26 Dec 16:13:59 +04, MEASURED from git and the mailbox)

Facts: PR 733 (author W626, Claude) head `3ab20a688757f1c16d9ba761619d67eb09d9ee4b`, state CLOSED unmerged at 2026-12-26T12:31:45Z with a comment citing the incident (MEASURED, `gh pr view 733`). Its three code commits reached main directly as rebased copies: `51071a648229749ca15eb39929f5436d07840a12`, `30554d729b9758ca526c6218dbaacc3443b13357`, `a727fe2e95aebf0b1fa715401f715e57c0ad9c32` (patch ids equal per commit, per DeepSeek; main parent chain `c12dc334b` to `4be242566`). Risk 3. No review record existed when the code landed.

| Existing record or note | Bound to | Verdict | Counts as | Gap |
|---|---|---|---|---|
| DeepSeek `20261226T1221Z-deepseek-to-claude-w626-ANSWER-review-pr-733.md` (`review-session deepseek-review-733-20261226`) | PR head `3ab20a68` (not the main SHAs) | APPROVE on code content only; states a blocking process finding it does not cure; does not endorse merging | foreign-family review of the content | not bound to `51071a648`, `30554d729`, `a727fe2e9`; explicitly not an acceptance of the push |
| Claude W633 `20261226T1700Z-claude-w633-to-claude-coordinator-ANSWER-review-pr733-3ab20a68-posthoc.md` | PR head `3ab20a68`, also reviews the three main SHAs in the body (table) | APPROVE, "may stay, no revert-forward", process breach stands | same-family post-hoc review, 13 of 13 mutants killed per the PR comment | same family as author (W626); bound to PR head |
| Kimi `20261226T1225Z-kimi-to-claude-w626-FYI-pr733-independent-verification.md` | `3ab20a68` | FYI, no `review-*` keys | independent measurements (52/52, 109/109, 14/14, 4/4 mutants killed) | not a record at all (no verdict keys); never counts in `safe-merge` |

Reading: the content of the three commits has been reviewed twice (DeepSeek foreign family, W633 same family) and measured by Kimi. What is missing is not a content review. It is (a) a record whose `review-head` and body name the three main SHAs and the patch-id equality, (b) a written acceptance of the process breach as a historical exception, which is the coordinator ruling already in `20261227T2300Z` and must be copied with the SHAs into `declared.acceptedDirectPushes[].ruling`, (c) a second distinct non-author record in the right shape if the reviewers want the two-record risk-3 pattern satisfied on the main SHAs themselves. The coordinator ruling covers acceptance; reviewers cover correctness.

### 4.2 W599 (direct push, 26 Dec 14:29:25 +04, MEASURED)

Facts: commit `e933fe635ae78c0a99e22dd7fe40f41f0e3b43b6` ("optional maintenance scope for routine-LIVE targets") was pushed to main from the PR branch, then reverted 22 seconds later by `6713ca4e8377f2e241d4c7ed11ba0a79b0bccc2a` ("revert: W599 guard maintenance scope pushed to main by mistake..."). `git diff e933fe635^ 6713ca4e8 -- launch-gates _docs/launch-gates` is empty (MEASURED locally), so the pair has no net effect on those paths. The reviewed code reached main through PR 720 (risk 4), head `e166c76a73265ef6cfc38afc9a5464117881c322`, squash `9c45bbded4b79d8b1829f546b2bc1dd548bc06c5`, MERGED 2026-12-26T12:31:36Z (MEASURED). `e933fe635` differs from the merged code (109 insertions, 36 deletions across 5 files, MEASURED), so the push is not the code that stayed. The guard hook was not active because `core.hooksPath` chained to a stale shared checkout (W636 root cause; fixed by `ensure-hooks.sh`).

| Existing record | Bound to | Verdict |
|---|---|---|
| PR 720 records at `e166c76a`: Kimi (session `c5ab1bb2...`), claude-w632, claude-w631 | the merged PR head | APPROVE x3 |
| Earlier PR 720 records at `751163d8` and `52d76d84` (claude-w616, claude-w618, Kimi) | older heads, void for the merge head | APPROVE |
| Any record for `e933fe635` or the revert `6713ca4e8` | none found (CODE-READ grep of `review-head` and bodies) | none |

Reading: the direct push has no review record. What an after-the-fact record must establish is narrow and checkable: (1) `6713ca4e8` is the exact inverse of `e933fe635` on every code path (the empty diff above, reproduced by the reviewer), (2) between `6713ca4e8` and `9c45bbded` main carries only the reviewed PR 720 content for those paths, (3) no deploy or launch target used the window of 22 seconds (UNVERIFIED; LIVE launch guard refuses LIVE targets anyway per the repo rules, and no workflow runs on a `skip ci` docs revert, but the commit `e933fe635` itself touched code and had no skip token: whether a push run started is UNVERIFIED, one read-only `gh run list --commit e933fe635` answers it).

### 4.3 What each record needs (checklist, for the reviewer to fill, not filled here)

| Field | PR 733 record(s) | W599 record |
|---|---|---|
| `review-repo` | `mshall/kiorly-clinic` | `mshall/kiorly-clinic` |
| `review-pr` | `733` | `720` (the PR that carried the reviewed code); body names the direct commits |
| `review-head` | `a727fe2e95aebf0b1fa715401f715e57c0ad9c32` (last of the three) with `3ab20a68` named as the PR head | `6713ca4e8377f2e241d4c7ed11ba0a79b0bccc2a` (the revert) with `e933fe635` named |
| verdict | APPROVE or CHANGES_REQUESTED on content; process breach recorded, not waived | APPROVE only if (1) to (3) above hold |
| evidence in body | three patch-id equalities, `git diff 3ab20a688 origin/main -- <11 files>` empty, tests the reviewer ran on its own, mutants | the empty inverse diff, `git log` between the two commits, `gh run list` for `e933fe635` |
| reviewer sessions | two distinct names, one of them not Claude | one record is enough to document a no-net-effect revert, two for symmetry with risk 3 |

### 4.4 Which reviewers are available without self-approval

| Reviewer | Family | Relation to the work | Available for | Note |
|---|---|---|---|---|
| deepseek | DeepSeek | reviewed PR 733 already (APPROVE at `3ab20a68`); not author of W599 or W626 | PR 733 main-SHA record; W599 revert record | foreign family; counts for the manifest's foreign-family rule |
| kimi | Moonshot | wrote an FYI (not a record) for PR 733; reviewed PR 720 three times | PR 733 formal record; W599 revert record | foreign family; owns an open group of work, so give a precise REQUEST |
| cursor | Cursor | not involved in W599, W626, PR 733 | either, independent of both | has reviewed other C14-adjacent PRs (821, 823); no wake path, reads the queue at lane start |
| claude-independent-reviewer | Claude | not W599, W626, W633 | either | same family as both authors, allowed as a different session by `safe-merge` ("claude-w616 against author claude-w604"), but not foreign family; V22 prefers a different family for risk 3 |

Excluded: W626 (author of PR 733), W599 (author of the direct push), and a reviewer who sent a REQUEST naming the PR (safe-merge rule, fails closed). W633 already holds a same-family post-hoc record for PR 733; a second Claude record adds no independence.

## 5. The evidence run, exact commands a future run would execute (ALL NOT RUN)

Preconditions the executor checks first (read-only): `gh api rate_limit --jq .resources.core.remaining` at least 500; a fresh worktree under `_worktrees/kiorly-clinic/<agent>-c14`; load gate; coordinator has fixed the candidate heads and start commits (G2) and accepted `declared.json` (G1).

```text
# NOT RUN. Step 0: inputs written by a person, reviewed by two reviewers
#   declared.json   per repo: requiredChecks[], checkAppId, exclusions[{id, exitCondition}], reviewedWorkflows[{file, blobSha, reason, exitCondition}],
#                   acceptedDirectPushes[{sha, ruling}] = e933fe635..., 6713ca4e8..., 51071a648..., 30554d729..., a727fe2e9... + the 20261227T2300Z ruling,
#                   negativeControls[{id, repo, command, workflow, event, failingJob}]
#   heads.json      {"clinic": "<40-hex>", "marketplace": "<40-hex>", "provider-services": "<40-hex>", "backend-components": "<40-hex>"}
#   starts.json     per repo start commit; Clinic: the first commit after a727fe2e9 and 6713ca4e8 (coordinator ruling 1)
#   controls.json   [{id, repo, runId}]  runId of an existing FAILED dispatch run at the candidate head (does not exist yet, G3)

# NOT RUN. Step 1: offline self-test of the tool (no network; safe to run any time)
node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ah-c2-evidence-record.test.mjs

# NOT RUN. Step 2: live read-only collection (gh GET only, budget 60 GET calls, exit 3 = incomplete, never zero)
node scripts/separation/ci-gate-inventory.mjs --collect --declared declared.json --heads heads.json --starts starts.json --controls controls.json --out c14-evidence.json
#   exit 0 all four metrics 0 | 1 measured nonzero (evidence still written, record it as is) | 2 bad input | 3 incomplete, no evidence

# NOT RUN. Step 3: dry-run registration (no --write); then the real one only after review
node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c14-<stamp>.json
node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c14-<stamp>.json            # dry run
node scripts/separation/ah-c2-evidence-record.mjs register _docs/separation/evidence/c14-<stamp>.json --write    # only row 14, reviewed PR

# NOT RUN. Step 4: evaluator, expected NOT MET or BLOCKED until a foreign-family verifier record exists
node scripts/separation/ah-c2-verify.mjs
```

Not part of this plan and NOT authorised: creating the negative-control workflow files in the four repos, and `gh workflow run` / `gh api -X POST .../dispatches` for any control. Those are the writes of section 6.

Expected honest first result: NOT MET. Reasons: `negativeControls` cannot be satisfied without G3; the scanner may exit 3 on real workflows (G4); `required_checks_failing` depends on the candidate head. A result is recorded as measured, with no softening and no new exclusion added to reach 0.

Local over-inclusive pre-check done for this plan (MEASURED with local `git`, UNVERIFIED as an inventory): among non-merge, non-`(#N)`-titled commits on `origin/main` since 25 Dec that touch non-docs paths, 20 candidates appeared, including the five direct commits above plus code commits that are branch commits of merged PRs (merge-commit style) and several 26 and 27 Dec commits (`7aa5e48d6`, `7541d8aab`, `f70e124b4`, `eb29bae48`, `e01a78c79`). This cannot be told apart from direct pushes without PR association, which is exactly what the tool's `gh` collection does. Treat the five as the only known direct pushes and the rest as unknown until the live run says otherwise.

## 6. Risks and the founder-only part

| # | Risk | Mitigation |
|---|---|---|
| R1 | Negative-control dispatches are writes (new workflow files and `workflow_dispatch` runs in four repos) and are not authorised | stay in plan; ask the founder or coordinator explicitly, with the list of control workflows, repos and heads |
| R2 | A run at the wrong head, or after the 72 h window, is void (`validUntilUtc` = collection time + 72 h) | candidate heads fixed once by the coordinator; collect and register inside the window |
| R3 | Review records for commits that have no PR head: the `safe-merge` format has no field for a direct commit, so `review-head` is a convention here | state the convention in each record's body; the coordinator accepts it by ruling, not by tool |
| R4 | Rate limit: the previous C14 attempt was blocked on a 3-call cap; 60 GET is the current ruling | check `rate_limit` first, retry no sooner than 30 minutes after a limit |
| R5 | Scanner exit 3 on real workflows turns into "no evidence" and looks like a failure of C14 | list the thrown files with their blob shas, review them, pin in `reviewedWorkflows`; never loosen the scanner to get a pass |
| R6 | Both authors (W599, W626) are Claude; `claude-independent-reviewer` and W633 are the same family, so only deepseek, kimi and cursor are foreign to them | require at least one of the three on every record |
| R7 | Post-hoc records can be read as waiving the process breach | each record states the breach stands and that acceptance is the coordinator's ruling, not the reviewer's |
| R8 | Anything LIVE: none is needed, and none is proposed. A control run must never touch a deploy workflow or a LIVE target; the launch guard stays as is | control workflows only run `exit 1` style fixtures on CI code paths, reviewed before dispatch |

Founder-only (unchanged, not touched by this plan): the criterion 15 signature, any LIVE deploy, MFA-gated or LAUNCH_LOCKED flags, authorisation of the negative-control writes if the coordinator escalates it, and the launch guard itself. Agents cannot mark C14 MET: the evaluator computes the state and criterion 15 needs the founder.

## 7. Non-claims

No evidence record, manifest row or verifier record was created or changed. No criterion state changed. The PR 733 and W599 reviews quoted above are existing mailbox records; this file creates none. The 20 candidates in section 5 are not findings. Marketplace, provider-services and backend-components were not read for this plan beyond the manifest and the coordinator mailbox.
