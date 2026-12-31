---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: pre-h0-merge-train-reviewer-kit
---

# ANSWER: reviewer kit for the three pre-H0 Clinic PRs (1104, 1105, 1106)

Read-only. Nothing merged, pushed or edited except this file. Measured at Clinic `origin/main` `dc5f37c1a`. Labels: MEASURED = I ran it in a worktree at that head; CODE-READ = read from the branch; UNVERIFIED = not run.

## 0. What exists (MEASURED, `gh pr list`)
| PR | Branch | Head | State | Behind main |
|---|---|---|---|---|
| 1104 collector E1/E3 | `claude/c14-collector-e1-e3` | `90fd85483c18d548608dd37a99b103d5ddfba0a8` | draft, UNSTABLE | 6 (mailbox and queue files only) |
| 1105 manifest pre-freeze | `claude/ahc2-manifest-prefreeze-fixes` | `86137235850dc6bf5098902600044b5894825277` | draft, UNSTABLE | 3 |
| 1106 docs pre-freeze | `claude/separation-docs-prefreeze-fix` | `287a38620ab53ae6a679a4482cfbb088023adaf5` | draft, UNSTABLE | 6 |

All three carry no `risk-N` label (pass `--risk`). The heads above are for orientation: any push voids the records, so re-read the head before every step. Pairwise merges of the three branches are textually CLEAN (MEASURED with a throwaway `git merge --no-commit`; 1104 and 1106 both edit `AH_C2_POST_H0_EXECUTION_RUNBOOK_2026-12-31.md` on different lines). None is DIRTY, so no merge of main is needed for any of them.

`h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` today (MEASURED): `M_blocking count: 3 (in M: 14)`, exactly 1104, 1105, 1106. After all three merge it must print `M_blocking count: 0`.

## 1. Common commands (run in a fresh worktree of the PR head, `node` 24)
```
git worktree add /Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/<you>-pr<N> origin/<branch>
gh pr view <N> --repo mshall/kiorly-clinic --json headRefOid,isDraft,mergeStateStatus,labels
gh pr view <N> --repo mshall/kiorly-clinic --json commits --jq '.commits[] | .messageHeadline + (.messageBody)' | grep -i -c 'skip ci'   # must print 0
gh api repos/mshall/kiorly-clinic/pulls/<N>/files --paginate --jq '.[] | "\(.status) \(.filename) \(.previous_filename // "")"'
```
Verifier before/after (the "before" is a worktree at `origin/main`; "after" is the PR head; compare outputs, do not just eyeball):
```
node scripts/separation/ah-c2-verify.mjs --self-test            # main: self-test: 1 of 1 positive green, 8 of 8 negative red, 14 extra
node scripts/separation/ah-c2-verify.mjs                         # main: C04 BLOCKED CANDIDATE_HEAD_UNSET, 13 NOT_RUN, VERDICT: NO_GO (summary BLOCKED 1, NOT_RUN 13)
node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json
```
Expected after-state per PR is in the sections below. The verifier output is identical before and after for all three PRs except what each section names.

## 2. PR 1104: C14 collector E3 empty merge and opt-in E1 docs-only descendant (risk 3 recommended; code, gate tooling)
Allowed paths (CODE-READ, 9 files): `scripts/separation/ci-gate-inventory.mjs`, `scripts/separation/ci-gate-inventory-e1e3.test.mjs` (new), `scripts/separation/ah-c2-registration-chain.mjs` (only `scrubbedGitEnv` export plus its use in `git()`), and six `_docs/separation/` files that only change the collect command or wording (`AH_C2_CRITERION_14_EVIDENCE_PLAN`, `AH_C2_POST_H0_EXECUTION_RUNBOOK`, `C13_C14_READINESS`, `C14_NEGATIVE_CONTROL_PREP_Q439`, `C14_STEP_BRIEFS`, `COORDINATOR_RULINGS_BATCH`, all `-2026-12-28`/`-31`). Not allowed: any other `scripts/`, `.github/`, `_docs/separation/ah-c2-manifest.json`, evidence or declared files, mailbox files, anything under `apps/`, `libs/`.
```
gh api repos/mshall/kiorly-clinic/pulls/1104/files --paginate --jq '.[].filename' | grep -v -E '^(_docs/separation/[A-Za-z0-9_.-]+\.md|scripts/separation/(ci-gate-inventory(-e1e3\.test)?|ah-c2-registration-chain)\.mjs)$'   # must print nothing
git diff origin/main...HEAD -- scripts/separation/ah-c2-registration-chain.mjs   # only the scrubbedGitEnv line and the env: option
```
Focused tests (explicit globs; node 24 does not accept a bare directory):
```
node --test scripts/separation/ci-gate-inventory-e1e3.test.mjs scripts/separation/ci-gate-inventory.test.mjs scripts/separation/ci-gate-inventory-exit-condition.test.mjs scripts/separation/ci-gate-inventory-merged-pr.test.mjs scripts/separation/ci-gate-inventory-nc-wiring.test.mjs scripts/separation/ci-gate-inventory-negative-control.test.mjs scripts/separation/ah-c2-registration-chain.test.mjs scripts/separation/c13-collect-dryrun.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/h0-m-blocking.test.mjs scripts/separation/h0-m-blocking-deferred.test.mjs
```
Verifier: unchanged output (the PR does not touch the manifest or any criterion). h0-m-blocking: 1104 stays listed (outside `_docs/`) until merged; after merge the count drops by one.

Adversarial checks (the reviewer runs these themselves):
1. Wrong-origin clone. MEASURED by me on the real clone `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/main` (origin `https://github.com/mshall/kiorly-backend-components.git`): `localGitPaths(dir, undefined, {expectedSlug: GITHUB_REPOS['marketplace']})` throws `IncompleteData: ... origin is mshall/kiorly-backend-components, expected ...`. Also test: a second `remote.origin.url` (`--add`), and any `url.<x>.insteadOf` / `pushInsteadOf` in a copy of the clone: each must refuse. Use a COPY (`git clone --local`), never edit the shared clone.
2. `GIT_DIR` in env. MEASURED: `GIT_DIR=/nonexistent node -e "import('./scripts/separation/ci-gate-inventory.mjs').then(M => ...)"` still answers from `-C <dir>` (the scrubbed env drops it). Repeat with `GIT_WORK_TREE`, `GIT_ALTERNATE_OBJECT_DIRECTORIES`, `GIT_REPLACE_REF_BASE`, `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=remote.origin.url GIT_CONFIG_VALUE_0=https://github.com/mshall/kiorly-marketplace.git`. Check on `main` the same calls leak (red first).
3. Empty-diff merge `b5eb7f2e9e5162a889a8fbfc0ee8e1218621b2b1` on backend-components. MEASURED against the real clone above (full, not shallow): `rev-list --parents` gives 2 parents, `diff-tree` gives 0 paths, and with the PR code `f(sha)` returns `[]` and `f.parentCount(sha)` is `2`. Then `collectCommits` must return `{sha, prNumbers: [], paths: [], emptyMerge: true}` and `validateInput` must accept it. On `main` the same commit produces the "no PR and no listed paths" refusal (exit 3 class). Negative: an empty NON-merge commit (`git commit --allow-empty`) and a merge with real paths must NOT be flagged.
4. Docs-only descendant vs the registration chain. The PR's `descendantAcceptor` must call `buildChain` and `chainOk` from `ah-c2-registration-chain.mjs` (no second rule). Equivalence check: for a set of fixture heads (mailbox-only, `_docs/other/` file, a `_docs/separation/*` file, a modified mailbox file, a deleted mailbox file, a code path, a manifest skeleton change) compare `descendantAcceptor(dir)(h0, head).ok` with `chainOk(buildChain({repoDir, h0, head})).ok`; they must agree on every case. The PR's tests `E1 flag: ...` cover the same cases; run your own extra: rename of a code file into `_docs/`, a symlink under `_docs/`, a submodule path.
5. Default unchanged without the flag. `--allow-docs-only-descendant` absent: head not equal to candidate must throw `IncompleteData` even for a docs-only descendant (test `E1 default`). The flag must be refused without a clinic `--git-dirs` entry (exit 2). Other repos stay strict: a descendant for `marketplace` or `backend-components` is refused. `--merged-prs` with the new flags is refused (exit 2).
6. Check runs and workflows are still read at the CANDIDATE sha, not the observed head (test `E1 flag: ... read at the CANDIDATE`). The evidence must name `candidateSha`, `observedHead`, `descendantPaths`.
7. No network or secret use added: `git diff origin/main...HEAD | grep -E '^\+' | grep -i -E 'token|secret|authorization|curl'` prints nothing new.

## 3. PR 1106: docs pre-freeze fixes (30 targets, 16 add, option naming, C4 verifier note) (risk 2 recommended; docs only, but every file is a verifier input)
Allowed paths: only `_docs/separation/*` (25 files, all `.md` plus `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.html`). Not allowed: any `scripts/`, `.github/`, `ah-c2-manifest.json`, any mailbox file, evidence json, declared json.
```
gh api repos/mshall/kiorly-clinic/pulls/1106/files --paginate --jq '.[].filename' | grep -v -E '^_docs/separation/[A-Za-z0-9_.-]+\.(md|html)$'   # must print nothing
gh api repos/mshall/kiorly-clinic/pulls/1106/files --paginate --jq '.[] | select(.status != "modified") | .filename'                              # must print nothing (no add, remove, rename)
```
Focused tests (docs wording is pinned by several suites; run all that read `_docs/separation/`):
```
node --test scripts/separation/ah-c2-c13-wording.test.mjs scripts/separation/ah-c2-c4-r1-sweep.test.mjs scripts/separation/ah-c2-registration-chain.test.mjs scripts/separation/h0-m-blocking.test.mjs scripts/separation/h0-m-blocking-deferred.test.mjs scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/g2-policy-build.test.mjs scripts/separation/g5-option-q-authz-probe.test.mjs scripts/separation/g5-verification-plan-check.test.mjs scripts/separation/marketplacesplit-b2-docs.test.mjs scripts/separation/marketplacesplit-switch-preflight.test.mjs scripts/separation/evidence-pin-staleness.test.mjs
```
Verifier: `ah-c2-verify.mjs` output identical to main. h0-m-blocking: 1106 is BLOCKING today with `R1_INPUT_PATH_CHANGED`; it drops out only by merging (it is not deferrable: it is a verifier input).

Recompute the generator numbers (MEASURED on main today, run them on the PR head too and expect the same):
```
node scripts/separation/agent-roles-plan-check.mjs --print-targets | grep -c '^-target='    # 30
node scripts/separation/g2-policy-build.mjs                                                  # sha256 5db513d767118a94d30dd6c7d1f6f0d3aa670f2c8147948cd524b0b7ceb71305
node scripts/separation/g2-policy-build.mjs --probe | tail -1                               # probe expectations 68/68 met
grep -c 'EXPECTED_ADD\|EXPECTED_CHANGE' scripts/separation/agent-roles-plan-check.mjs         # then read the two arrays: 16 add, 14 change (db_split_read + 13 provider_split_*)
```
Stale-number grep on the PR head (every hit must be historical and say so, or a different object, e.g. "15 new named ops" in `AH_C2_P12_13`, "15 mutants" in `AH_C2_P12_16`, both unrelated):
```
git grep -n -i -E '29 (document|name|target|aws_ssm|SSM)|29th|28-name|ca8feec5|62/62|63/63|15 add|15 new documents|15 added' -- _docs/separation
git grep -n -E 'agent-roles، 29|الـ 29 اسم|29 aws_ssm' -- _docs/separation
```
MEASURED on the PR head: the Revision-log lines 11 and 13 and line 25/432 of `G2_OPTION_B_PERMISSION_SET_PROCEDURE` are historical and labelled; the `CP23` lines 11 and 104 now say 16 add / 14 change. **Finding for the author:** `Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.html` line 8 still has the card TITLE `"t": "... (agent-roles، 29 document)"` (the `why` text was updated to 30 and 16/14, the title was not). Founder-facing; fix before review or have the reviewer record it as a required change. `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST` and `SSO1_*` lines were not re-grepped line by line here: the pattern above is the check.

Forbidden new text (new `+` lines only; compare counts against the `-` lines so renamed old text is not mistaken for new):
```
git diff -U0 origin/main...HEAD -- _docs | grep '^+' | grep -v '^+++' | grep -c -i -E 'kiorex'      # compare with the same grep on '^-': MEASURED 3 and 3, so no net new old-brand word (they are existing bucket/key names)
git diff -U0 origin/main...HEAD -- _docs | grep '^+' | grep -v '^+++' | grep -i -E '_private|private-findings|private-register|/Users/|[A-Za-z]:\\|AKIA|secret|password|token' 
git diff -U0 origin/main...HEAD -- _docs | grep '^+' | grep -c -i denylist                          # MEASURED 1 new, 1 removed (wording replaced, no id)
```
The reviewer must read the one `denylist` line (the F-IP row in `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST`, "the authoritative denylist owner verifies the one term identifier ... private findings folder"): generic wording, no path, no term, no id. If it names a folder path, a term, a match id or a count of terms, that is CHANGES_REQUESTED. Also confirm no number like `13 reported ip-exposure matches` carries a term. Nothing may be added that points at the private findings location.

## 4. PR 1105: AH-C2 manifest pre-freeze fixes (risk 2 recommended; draft, pending ruling)
Allowed paths (exactly 2): `_docs/separation/ah-c2-manifest.json`, `scripts/separation/ah-c2-verify-class.test.mjs`. Anything else is out of scope.
```
gh api repos/mshall/kiorly-clinic/pulls/1105/files --paginate --jq '.[].filename'   # exactly those two
```
Row-level scope check (the diff must touch only: row 4 `knownGap` and `verifiers`, row 5 `blocker` to `null`, row 12 `blocker` to `null`):
```
node -e "
const {execSync}=require('child_process');const rd=r=>JSON.parse(execSync('git show '+r+':_docs/separation/ah-c2-manifest.json',{encoding:'utf8'}));
const a=rd('origin/main'),b=rd('HEAD');
console.log('skeleton keys equal:',JSON.stringify(Object.keys(a))===JSON.stringify(Object.keys(b)),'rows',a.rows.length,b.rows.length);
for(const r of b.rows){const o=a.rows.find(x=>x.id===r.id);const ks=Object.keys(r).filter(k=>JSON.stringify(r[k])!==JSON.stringify(o[k]));if(ks.length)console.log('row',r.id,ks.join(','));}
for(const k of Object.keys(b).filter(k=>k!=='rows'&&JSON.stringify(a[k])!==JSON.stringify(b[k])))console.log('TOP-LEVEL CHANGE',k);"
```
Expected output: `row 4 knownGap,verifiers`, `row 5 blocker`, `row 12 blocker`, nothing else, no TOP-LEVEL CHANGE (MEASURED from the diff). Row 4 `verifierRequirement` must still be `{minVerifiers: 1, minForeignFamily: 1}`; `floorFor` in `scripts/separation/ah-c2-verify.mjs` (line 70) must be byte-identical: `git diff origin/main...HEAD -- scripts/separation/ah-c2-verify.mjs` prints nothing. Row 4 foreign-family: the new verifier `claude-independent-reviewer` is foreign to author `deepseek`; confirm the verifier's family logic accepts it (`ah-c2-verify.mjs` family check) and that a record by an author-family verifier still fails (add this negative yourself).
Focused tests:
```
node --test scripts/separation/ah-c2-verify-class.test.mjs scripts/separation/ah-c2-verify.test.mjs scripts/separation/ah-c2-c4-r1-sweep.test.mjs scripts/separation/ah-c2-c4-independent.test.mjs scripts/separation/ah-c2-c4-candidate-binding.test.mjs scripts/separation/ah-c2-open-definitions.test.mjs scripts/separation/ah-c2-c14-declared-guards.test.mjs scripts/separation/h0-m-blocking.test.mjs
```
Pin test: `the committed manifest equals the pre-R7 rows ...` must assert the new row 4 verifier pair, `r4.knownGap` includes `the C4 verifier of record is claude-independent-reviewer`, rows 5/12 `blocker === null` with `knownGap === b.blocker` and `founderGate === true`, and still pins row 2's blocker verbatim (`r.id === 2`: unchanged `blocker`). Run a mutant: set row 2 blocker to `null` in a scratch copy; the test must go red. Also mutate row 4 verifier back to `kimi`; red.
`validateManifest`: `node scripts/separation/ah-c2-verify.mjs` (no flag) must not print a manifest error and the verdict line must stay `VERDICT: NO_GO`, `summary` unchanged (BLOCKED 1, NOT_RUN 13). This PR changes `knownGap` text only on row 4, so the `evidence` sha256 pins and the `threshold.digest` must be identical (`git diff` shows no `evidence`/`threshold` lines).
Note: after merge the manifest skeleton hash is what governs it after H0; 1105 must merge BEFORE H0 (it edits a pinned input).

## 5. Safe-merge command lines (broker only, one PR at a time, `<verified-head>` = the live head you verified and that the APPROVE record names)
```
gh pr ready <N> --repo mshall/kiorly-clinic          # drafts are refused by safe-merge
scripts/ci/safe-merge.sh <N> --verified-sha <40-hex live head> --subject "<exact squash title>" --agent <your-agent-id> --risk <1-4>
```
Suggested: 1105 `--risk 2`, 1104 `--risk 3`, 1106 `--risk 2` (no label exists; the higher of label and argument wins; a missing risk is a refusal). Squash titles: 1104 and 1105 touch `scripts/**`, so they are code PRs and must NOT carry the skip token; 1106 is `_docs`-only and may carry `[skip ci]` per the coordinator merge rules (UNVERIFIED: whether the coordinator wants the token on a verifier-input docs PR). The `--agent` must not be the PR author family branch owner: these three branches are `claude/...`, so the invoking broker must not be the author identity of the branch (author rule is by branch name; the broker is the coordinator, not `claude-kiorly-master`, if the author ids include it: check with the `author-ids` output printed by the script).

Sequence (MEASURED clean pairwise; any order works textually; this order puts the smallest first and the docs last so a docs wording fix, if needed, does not delay the gate code):
```
# 1) after APPROVE records for each exact head are on origin/main
node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json | tail -1     # M_blocking count: 3
gh pr ready 1105 --repo mshall/kiorly-clinic && scripts/ci/safe-merge.sh 1105 --verified-sha <head1105> --subject "<title>" --agent <broker> --risk 2
gh pr ready 1104 --repo mshall/kiorly-clinic && scripts/ci/safe-merge.sh 1104 --verified-sha <head1104> --subject "<title>" --agent <broker> --risk 3
gh pr ready 1106 --repo mshall/kiorly-clinic && scripts/ci/safe-merge.sh 1106 --verified-sha <head1106> --subject "<title> [skip ci]" --agent <broker> --risk 2
git fetch origin && node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json | tail -1   # must be: M_blocking count: 0
```
Each squash merge happens at the exact verified head (`--match-head-commit`), so merging one PR does not change the other two heads and their records stay valid.

## 6. Review record front matter (reviewer pushes this file to `origin/main` after reviewing; the record is read from `origin/main`, never from the PR branch)
File name: `_docs/agent-mailbox/<stamp>-<reviewer>-to-claude-kiorly-master-ANSWER-review-clinic-pr<N>-<head8>-APPROVE.md`
```
---
from: claude-independent-reviewer-<NNN>
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR <N> (<subject>), risk <R>
review-pr: <N>
review-repo: mshall/kiorly-clinic
review-head: <full 40-hex head sha reviewed>
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-<NNN>
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev<NNN>-pr<N>-20261231
---
```
Rules: every `review-*` key appears once (a repeated key invalidates the record and fails the gate); full 40-hex head, not abbreviated; the independence label is exactly `SAME_FAMILY_INDEPENDENT` or `CROSS_FAMILY_INDEPENDENT`; the reviewer is not the author, not the author's session or worker token, and was not briefed by the author's session. CHANGES_REQUESTED or REJECT at the live head blocks until a later record by the same reviewer. Reserved reviewer names: PR 1104 collector `claude-independent-reviewer-291` and `-292`; PR 1105 manifest `-293` and `-294`; PR 1106 docs `-295` and `-296` (the 1106 REQUEST `20261231T1215Z-...-295-...-296-REQUEST-review-clinic-pr1106-docs-prefreeze-fix.md` is already on main; no REQUEST for 1104 or 1105 is on main yet: UNVERIFIED that 291 to 294 were briefed). One APPROVE is enough per PR (single independent review policy); a second reviewer is optional depth at risk 3.

## 7. Traps (read before the first merge)
1. ANY push to a PR branch, including a merge of `origin/main` into it, changes the head and voids every record bound to the old head. Do not merge main into these branches unless the PR is DIRTY. They are 3 to 6 commits behind main with only mailbox and queue files, state UNSTABLE not DIRTY; leave them.
2. No commit on any of the three branches may carry the CI-skip token (MEASURED for 1104: 0 of 5 commits; run the `grep -c` in section 1 for 1105 and 1106). A token on a PR head skips CI and voids the exact-head gate. Only the docs-only squash TITLE of 1106 may carry it, and only the broker types that.
3. `gh pr ready <N>` before safe-merge; safe-merge refuses drafts. `ready` is not a push, it does not move the head.
4. DIRTY (conflict with main) needs main merged: then the head moves, so re-request review at the new head and re-verify. Do not rebase or force-push.
5. These three PRs are the whole `M_blocking` set (3 of 14 in M; the other 11 are VALID deferrals bound to their recorded heads). They must merge BEFORE H0 and NOTHING else may be pushed under `_docs/separation/` (or to any verifier input, the manifest, or `scripts/separation/ah-c2-*`) after H0 starts: a new PR touching those paths re-enters `M_blocking` and breaks strict head equality. Mailbox files under `_docs/agent-mailbox/` and `_docs/agent-queue/` are not verifier inputs; this ANSWER file lives under the mailbox.
6. Records must exist on `origin/main` at the exact head before safe-merge, and each reviewer's push to main is a mailbox-only push (no code), so it does not move any PR head.
7. After every merge: `git fetch origin`, re-run `h0-m-blocking.mjs --register ...`; the count falls 3 to 2 to 1 to 0. If it does not fall, stop and read the BLOCKING line.
8. A deferral register entry is voided if its PR head moves (not relevant to these three: they are not deferred).
9. Do not run `ah-c2-verify.mjs` against the manifest after merge and call it GO: the C4 candidate head stays unset until H0, and `VERDICT: NO_GO` with C04 `BLOCKED CANDIDATE_HEAD_UNSET` is the correct pre-H0 state.

## 8. Not verified
Live safe-merge (not run, no merge done); whether `exact-head-gate` needs a green `ci-required` at each head (the three are UNSTABLE, not CLEAN: check `gh pr checks <N>` at the head before merging and say which check is red); the F-IP wording was not judged for privacy (the reviewer does that); the two other `_docs/separation` rows of the audit (lines 19, 20, 21, 25, 26, 27, 28 of the 10:00Z audit) were not re-checked against the PR head here.
