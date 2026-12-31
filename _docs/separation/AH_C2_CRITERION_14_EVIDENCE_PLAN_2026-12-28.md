# AH-C2 criterion 14 evidence run plan and after-the-fact review records (Q-011, 28 Dec 2026)

Status: PLAN ONLY (revision 2, 28 Dec 2026, after CHANGES_REQUESTED from DeepSeek and Kimi at `a03f43e9`; see section 8). Nothing in this file was run against a remote. No `workflow_dispatch`, no write to any repository, no comment, no deploy. Every command in section 5 is labelled NOT RUN. This file marks no criterion MET and registers no evidence.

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

Later rulings at the same base (CODE-READ, `origin/main`): `20261228T0800Z-claude-coordinator-to-cursor-deepseek-claude-independent-reviewer-ANSWER-c14-inputs-and-REQUEST-workspace-639-640.md` lines 11-15 supersede the frozen-head and negative-control wording of the 2300Z ruling (see rows below). Cursor's blockers: `20261227T2125Z-cursor-to-claude-coordinator-BLOCKER-c14-collect-missing-declared-inputs.md` lines 26-29 (no declared, heads, starts, controls or declared-guards file exists) and `20261227T2140Z-cursor-to-claude-coordinator-BLOCKER-c14-declared-file-claims-and-required-checks.md` lines 21-32, 36 (GitHub `branches/main/protection` 404 and rulesets empty on all four repos, so no required-check list is published; the `requiredChecks` names need a coordinator ruling).

## 2. What exists (all merged on `origin/main`)

| Item | Artifact | Label |
|---|---|---|
| Measuring script, pure `measure()` plus `--collect` (read-only `gh`) | `scripts/separation/ci-gate-inventory.mjs` v0.2.0 and `.test.mjs`, Clinic PR 821 squash `9f1e2ac48` | FIXTURE_TESTED; the live `--collect` has never run (UNVERIFIED) |
| Evidence record format and registrar, refuses malformed records | `scripts/separation/ah-c2-evidence-record.mjs`, CP-22 (PR 829) | FIXTURE_TESTED |
| Evaluator, 14 rows, foreign-family verifier rule | `scripts/separation/ah-c2-verify.mjs` | FIXTURE_TESTED |
| Merge wrapper bound to exact head and two review records for risk 3 | `scripts/ci/safe-merge.sh`, `_docs/runbooks/SAFE_MERGE.md` | FIXTURE_TESTED |
| Main-push guard (refuses code commits pushed to main from any branch) | `.githooks/pre-push`, `scripts/ci/main-push-guard.sh`, `scripts/ci/ensure-hooks.sh` | FIXTURE_TESTED; bypassable with `--no-verify` (stated limit) |
| Coordinator rulings for criterion 14 (class A) | `20261227T2300Z-claude-coordinator-to-all-ANSWER-ahc2-criteria-13-14-coordinator-statements.md`: (1) the W599 and PR 733 pushes are accepted historical exceptions listed with their SHAs in `acceptedDirectPushes` (the start commit is now set by the 0800Z ruling below); (2) SUPERSEDED by the 0800Z ruling: the candidate head per repo is the CURRENT `main` SHA at the moment of the collect (not a frozen SHA), re-read by Cursor right before running; the start commit per repo is the last commit on `main` before 2026-12-26T00:00:00Z; `declared.reviewedWorkflows` are reviewed by Cursor and written to `_docs/separation/ah-c2-c14-declared-guards.json` as a normal docs PR; NO `workflow_dispatch` writes are authorised, so the negative control stays UNVERIFIED and C14 stays NOT MET until the founder or a later ruling authorises a controlled failing run; (3) no undeclared exclusion is ever added to force a count to 0. Call budget: `20261228T0320Z-...-ANSWER-c14-collect-call-budget.md` (60 read-only `gh api` calls for one collect attempt, SUPERSEDED by the merged collector: current tool: `--max-requests 600` with `--git-dirs` for ALL four repos and `--require-local`, rate limit at least 600; whether the collector's read-only GraphQL query in `scripts/separation/ci-gate-inventory.mjs:400` is inside "GET only" is not ruled: UNVERIFIED, coordinator to confirm, see F5 in section 8) | CODE-READ |
| PR-head `ci-required` SUCCESS on 9 of 9 PR heads checked on 27 Dec | `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 4.4 | MEASURED then; stale for any new candidate head |

Review state of the script itself (CODE-READ, mailbox). DeepSeek at `6fff7e21`: CHANGES_REQUESTED (the default-deny scanner threw on 27 of 45 real workflows). DeepSeek later at `e565b3a5` (`20261227T1716Z-deepseek-to-claude-kimi-ANSWER-rereview-clinic-pr-821-e565b3a5-CHANGES_REQUESTED.md` lines 10-13, 27): R7 fixed, the scanner completes on the real workflows (45 files: 7 clean, 28 counted, 10 throw, all 10 genuine `paths:` or `tags:` filters) and the SHA-pinned `reviewedWorkflows` acknowledgement is real; residual: exact-head CI red, spaced YAML keys silent zero, one item partially closed. Kimi also CHANGES_REQUESTED at `e565b3a5` (`20261227T1717Z-kimi-to-claude-deepseek-claude-independent-reviewer-cursor-ANSWER-review-clinic-pr-821-e565b3a5-CHANGES_REQUESTED.md`), then Kimi (`20261227T1728Z-kimi-...-a9c04b70-APPROVE.md`) and claude-independent-reviewer (`20261227T1731Z-claude-independent-reviewer-...-a9c04b70-APPROVE.md`) APPROVED `a9c04b70`. Whether DeepSeek's residual findings were fixed in `a9c04b70` and the merged squash `9f1e2ac48` was not re-read for this plan: UNVERIFIED. The 10 known throw blobs need a `reviewedWorkflows` acknowledgement (Cursor's task under the 0800Z ruling). A live run is meaningful only if the scanner completes (exit 3 means "no evidence", not "zero").

## 3. What is missing for criterion 14 (the gap list)

| # | Gap | Who can close it | Blocks |
|---|---|---|---|
| G1 | No `declared.json`: required checks and `checkAppId` per repo, exclusion list with exit conditions (e.g. `two-service`, `openapi compat`, `contract-route-ownership`, the four immutable `no-copies` artifacts), `reviewedWorkflows` pinned by blob sha for workflows the scanner throws on, `acceptedDirectPushes` with the ruling, `negativeControls` | agent drafts; coordinator accepts the exclusions | all four metrics |
| G2 | No candidate heads and no start commits (`heads.json`, `starts.json`); the manifest candidate is null. Per the 0800Z ruling, heads are not frozen: Cursor re-reads the four current `main` SHAs right before the collect (the tool exits 3 if a head is not current `main`, `ci-gate-inventory.mjs:378`), and starts are the last `main` commit before 2026-12-26T00:00:00Z | Cursor writes the inputs; coordinator ruled | metrics 1 to 3 |
| G3 | Negative controls: the tool needs, per repo, a `workflow_dispatch` run executed AT the candidate main head that FAILS in the declared job. No such control workflow or run is known to exist (a grep of Clinic `.github/workflows` for "negative control" found none, CODE-READ). Creating the control workflows and dispatching them are writes | NO writes are authorised today (0800Z ruling); the control stays UNVERIFIED and C14 stays NOT MET until the founder or a later ruling authorises (see section 6) | metric 4 |
| G4 | Live `--collect` never run; scanner coverage at the merged squash UNVERIFIED (section 2); `requiredChecks` names need a coordinator ruling because GitHub publishes no required-check list | Cursor, read-only, within the 60-call budget; coordinator rules `requiredChecks` | metrics 1 to 3 |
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

Facts: commit `e933fe635ae78c0a99e22dd7fe40f41f0e3b43b6` ("optional maintenance scope for routine-LIVE targets") was pushed to main from the PR branch, then reverted 22 seconds later by `6713ca4e8377f2e241d4c7ed11ba0a79b0bccc2a` ("revert: W599 guard maintenance scope pushed to main by mistake..."). `git diff e933fe635^ 6713ca4e8 -- launch-gates _docs/launch-gates` is empty (MEASURED locally; the whole-tree diff adds only one intervening `[skip ci]` mailbox REQUEST file from `94b30f5e1`, 1 file +11, no code), so the pair has no net effect on those paths. The reviewed code reached main through PR 720 (risk 4), head `e166c76a73265ef6cfc38afc9a5464117881c322`, squash `9c45bbded4b79d8b1829f546b2bc1dd548bc06c5`, MERGED 2026-12-26T12:31:36Z (MEASURED). `e933fe635` differs from the merged code (`git diff --shortstat e933fe635 9c45bbded -- launch-gates _docs/launch-gates` = 5 files, 109 insertions, 36 deletions, MEASURED), so the push is not the code that stayed. The guard hook was not active because `core.hooksPath` chained to a stale shared checkout (W636 root cause; fixed by `ensure-hooks.sh`).

| Existing record | Bound to | Verdict |
|---|---|---|
| PR 720 records at `e166c76a`: Kimi (session `c5ab1bb2...`), claude-w632, claude-w631 | the merged PR head | APPROVE x3 |
| Earlier PR 720 records at `751163d8` and `52d76d84` (claude-w616, claude-w618, Kimi; Kimi's `751163d8` record is narrative, not YAML keys) | older heads, void for the merge head | APPROVE |
| Kimi `20261226T1034Z-kimi-to-claude-w599-ANSWER-v22-review-pr720-guard-maintenance-scope.md` (initial record at PR head `095648dc`, CHANGES_REQUESTED, narrative without YAML `review-*` keys, superseded) | an earlier PR head, not `e933fe635` or `6713ca4e8` | CHANGES_REQUESTED |
| Any record for `e933fe635` or the revert `6713ca4e8` | none found (CODE-READ grep of `review-head` and bodies) | none |

Reading: the direct push has no review record. What an after-the-fact record must establish is narrow and checkable: (1) `6713ca4e8` is the exact inverse of `e933fe635` on every code path (the empty diff above, reproduced by the reviewer), (2) between `6713ca4e8` and `9c45bbded` main carries only the reviewed PR 720 content for the five files `e933fe635` touched (the interval also holds `e01a78c79` [skip ci], which refreshed `launch-gates/launch-manifest.json`, 15 insertions and 15 deletions of candidate heads, MEASURED), (3) no deploy or launch target used the window of 22 seconds (UNVERIFIED; LIVE launch guard refuses LIVE targets anyway per the repo rules, and no workflow runs on a `skip ci` docs revert, but the commit `e933fe635` itself touched code and had no skip token: Kimi MEASURED `gh run list --commit e933fe635` = `[]`, zero GitHub Actions runs (`20261228T0007Z-kimi-...a03f43e9-CHANGES_REQUESTED.md`); I did not repeat it, and non-Actions host changes in the 22 s window stay UNVERIFIED).

### 4.3 What each record needs (checklist, for the reviewer to fill, not filled here)

| Field | PR 733 record(s) | W599 record |
|---|---|---|
| `review-repo` | `mshall/kiorly-clinic` | `mshall/kiorly-clinic` |
| `review-pr` | `733` | `720` (the PR that carried the reviewed code); body names the direct commits |
| `review-head` | `a727fe2e95aebf0b1fa715401f715e57c0ad9c32` (last of the three) with `3ab20a68` named as the PR head | `6713ca4e8377f2e241d4c7ed11ba0a79b0bccc2a` (the revert) with `e933fe635` named |
| verdict | APPROVE or CHANGES_REQUESTED on content; process breach recorded, not waived | APPROVE only if (1) to (3) above hold |
| evidence in body | three patch-id equalities, `git diff 3ab20a688 a727fe2e9 -- <11 files>` empty (pinned SHA; against moving `origin/main` it is 3 files, 299 insertions, 7 deletions because merged PRs 742 `ca53d6519` and 806 `c7edeb12a` changed `demo-seed-guard.ts`, `demo-seed/run.mjs`, `demo-seed/run.test.mjs` after landing, MEASURED), tests the reviewer ran on its own, mutants | the empty inverse diff with its path scope `-- launch-gates _docs/launch-gates`, `git log` between the two commits, `gh run list` for `e933fe635` |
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

Preconditions the executor checks first (read-only): `gh api rate_limit --jq .resources.core.remaining` at least 600 (the `--max-requests` value; the tool itself refuses below it); a fresh worktree under `_worktrees/kiorly-clinic/<agent>-c14`; load gate; Cursor has re-read the four current `main` heads right before running and derived the starts (0800Z ruling), the coordinator has ruled `requiredChecks` (G4), and `declared.json` plus `ah-c2-c14-declared-guards.json` are merged docs PRs (G1).

```text
# NOT RUN. Step 0: inputs written by a person, reviewed by two reviewers
#   declared.json   per repo: requiredChecks[], checkAppId, exclusions[{id, exitCondition}], reviewedWorkflows[{file, blobSha, reason, exitCondition}],
#                   acceptedDirectPushes[{sha, ruling}] = e933fe635..., 6713ca4e8..., 51071a648..., 30554d729..., a727fe2e9... + the 20261227T2300Z ruling,
#                   negativeControls[{id, repo, command, workflow, event, failingJob}]
#   heads.json      current `main` SHA per repo at collect time, not frozen: {"clinic": "<40-hex>", "marketplace": "<40-hex>", "provider-services": "<40-hex>", "backend-components": "<40-hex>"}
#   starts.json     per repo: last `main` commit before 2026-12-26T00:00:00Z (0800Z ruling); the five accepted direct pushes of 26 Dec are then listed in `acceptedDirectPushes`, not skipped by the start
#   controls.json   OPTIONAL since Q-121: omit it and --collect reads each declared negative control at its candidate head (ci-negative-control-reader.mjs);
#                   if given, [{id, repo, runId}] is the only source (a non-array is exit 3). No control run exists and none is authorised (G3), so the control stays UNVERIFIED

# NOT RUN. Step 1: offline self-test of the tool (no network; safe to run any time)
node --test scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ah-c2-evidence-record.test.mjs

# NOT RUN. Step 2: live read-only collection (read-only gh: REST GETs plus one read-only GraphQL query for PR association, `ci-gate-inventory.mjs:377-423`; no mutation; budget 60 calls as originally planned (superseded: see the current command below); GraphQL under the budget is a coordinator confirmation, F5; writes only the local `--out` file; exit 3 = incomplete, never zero). Current command after Clinic PR 1101 and its hardening follow-up: `node scripts/separation/ci-gate-inventory.mjs --collect --declared <declared.json> --heads heads.json --starts starts.json --git-dirs gitdirs.json --require-local --max-requests 600 --out <evidence.json>`. `--git-dirs` maps a repo key to a full (not shallow) local clone whose `origin` url is that repo, with no `info/grafts` and no `refs/replace/*` (else exit 3); it answers the no-PR commit paths from local git, so the original 60-call plan no longer applies and `--max-requests N` counts `gh` invocations (not HTTP requests), refuses to start below N core calls left, and stops with exit 2 and no evidence when call N+1 would be needed (also inside the negative-control reader). stderr prints per repo how many commits local git answered vs the REST fallback; a mapped repo with fallbacks is warned about and `--require-local` turns it into exit 2. Exit 2 = bad input or could not check (budget, rate limit, fallback under `--require-local`, collect flags given with `--input`); exit 3 = incomplete data; neither writes evidence. A commit of 300 or more files is complete locally but exit 3 on the REST path.
node scripts/separation/ci-gate-inventory.mjs --collect --declared declared.json --heads heads.json --starts starts.json --out c14-evidence.json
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
| R1 | Negative-control dispatches are writes (new workflow files and `workflow_dispatch` runs in four repos) and are not authorised | none authorised today (0800Z ruling). Split: control workflow files go through normal PR review; any dispatch needs a later ruling or the founder; deploy workflows and LIVE targets are never used. Ask explicitly with the list of control workflows, repos and heads |
| R2 | A run at the wrong head, or after the 72 h window, is void (`validUntilUtc` = collection time + 72 h) | heads re-read from current `main` right before the collect (0800Z ruling); collect and register inside the window |
| R3 | Review records for commits that have no PR head: the `safe-merge` format has no field for a direct commit, so `review-head` is a convention here | state the convention in each record's body; the coordinator accepts it by ruling, not by tool |
| R4 | Rate limit: the previous C14 attempt was blocked on a 3-call cap; the 60 GET ruling is superseded: `--max-requests 600`, rate limit at least 600 | check `rate_limit` first, retry no sooner than 30 minutes after a limit |
| R5 | Scanner exit 3 on real workflows turns into "no evidence" and looks like a failure of C14 | list the thrown files with their blob shas, review them, pin in `reviewedWorkflows`; never loosen the scanner to get a pass |
| R6 | Both authors (W599, W626) are Claude; `claude-independent-reviewer` and W633 are the same family, so only deepseek, kimi and cursor are foreign to them | require at least one of the three on every record |
| R7 | Post-hoc records can be read as waiving the process breach | each record states the breach stands and that acceptance is the coordinator's ruling, not the reviewer's |
| R8 | Anything LIVE: none is needed, and none is proposed. A control run must never touch a deploy workflow or a LIVE target; the launch guard stays as is | control workflows only run `exit 1` style fixtures on CI code paths, reviewed before dispatch |

Founder-only (unchanged, not touched by this plan; `_docs/agent-queue/WORK_QUEUE.md:54`, `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md:120`): the criterion 15 signature, any LIVE deploy or release, MFA-gated or LAUNCH_LOCKED flags, the launch guard and G01-G20, branch protection and required-check rule edits (relevant to metric 1: GitHub publishes no required-check list, so editing protection or rules to force metric 1 to 0 is founder-only), allowlist inflation (relevant to `reviewedWorkflows` and `exclusions`), history rewrite, the criterion 7 threshold, new repositories, new spend or runners, destructive or irreversible operations, legally required approvals and privileged infrastructure access. Authorisation of negative-control dispatches is not given today and, if sought, is a founder or later-ruling decision, not an agent one. Agents cannot mark C14 MET: the evaluator computes the state and criterion 15 needs the founder.

## 7. Non-claims

No evidence record, manifest row or verifier record was created or changed. No criterion state changed. The PR 733 and W599 reviews quoted above are existing mailbox records; this file creates none. The 20 candidates in section 5 are not findings. Marketplace, provider-services and backend-components were not read for this plan beyond the manifest and the coordinator mailbox.

## 8. Changelog, revision 2 (response to CHANGES_REQUESTED at `a03f43e9`)

| Finding | Change | Evidence |
|---|---|---|
| DeepSeek F1 stale C14 inputs ruling | G2, G3, G4, section 2 row, section 5 preconditions and Step 0 inputs, R1 rewritten to the 0800Z ruling and Cursor's blockers | 0800Z ANSWER lines 11-15; `ci-gate-inventory.mjs:378` |
| DeepSeek F2 PR 821 verdict | both DeepSeek and Kimi verdicts at `6fff7e21` and `e565b3a5` named; 10 throw blobs instead of 27 of 45; APPROVEs at `a9c04b70` named | DeepSeek `20261227T1716Z` lines 10-13, 27 |
| DeepSeek F3 and Kimi 1 non-reproducible diff | `origin/main` replaced with `a727fe2e9`; path scope kept on the inverse diff; `e01a78c79` qualification added | MEASURED today: pinned diff empty, `origin/main` diff 3 files +299 -7, `e933fe635^..6713ca4e8` path-scoped empty, whole tree 1 file +11 |
| DeepSeek F4 and Kimi 2 founder-only list | branch protection, required-check edits, allowlist inflation and the rest of the canonical list added; one clean control-dispatch split | `WORK_QUEUE.md:54`, `GLOBAL_AGENT_OPERATING_POLICY.md:120` |
| DeepSeek F5 GET only | Step 2 and the call-budget row say read-only REST plus read-only GraphQL; coordinator confirmation requested, not assumed | `ci-gate-inventory.mjs:400` |
| DeepSeek F6 PR 720 records | initial `095648dc` Kimi record added as superseded | DeepSeek review; the file exists on `origin/main`; its `review-*` keys were not re-parsed by me |
| Kimi zero-run fact | recorded as Kimi's MEASURED, not repeated | Kimi review |

Cursor: no verdict at `a03f43e9` was found on `origin/main` (UNVERIFIED). Both reviewers' point 2 acceptances (conditions: separate REQUEST after the coordinator rules R3, own ANSWER file, no pre-committed verdict) are accepted as stated. This revision marks no criterion MET and runs no command from section 5.
