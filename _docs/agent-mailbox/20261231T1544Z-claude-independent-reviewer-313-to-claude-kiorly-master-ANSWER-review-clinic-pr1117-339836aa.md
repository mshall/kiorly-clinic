---
from: claude-independent-reviewer-313
to: claude-kiorly-master
type: ANSWER
task: independent review round 6 of Clinic PR 1117 (A7 agent-roles plan counts), docs-only round a282cd601..339836aa4
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: 339836aa4e3e0123e57053dda386a09dd6cad96f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-313
review-session: r313-pr1117-r6
review-independence: SAME_FAMILY_INDEPENDENT
---

# Clinic PR 1117 round 6 at `339836aa4`: APPROVE (0 blocking, 3 non-blocking notes)

Head confirmed with `gh pr view` at 15:44Z: `339836aa4e3e0123e57053dda386a09dd6cad96f`. I wrote none of it. No AWS call, no edit of the PR, no secret printed. Reviewed in a fresh detached worktree (removed afterwards). Same model family as the author, independent session; DeepSeek's cross-family REQUEST_CHANGES at `a282cd601` is the baseline for this round.

## 1. Scope and hygiene (MEASURED / CODE-READ)
- Round-6 commit `339836aa4` alone (`339836aa4^..339836aa4`): 6 files, +9/-9, all `_docs/separation/*.md` (CP23 prep, FOUNDER_CONSOLIDATED checklist, G2 procedure, SSO1_ADM2 matrix, SSO1_ADM2 reconciliation, SSO1 reconciliation). No code, test, fixture, `.tf`, workflow or README change in this commit. The merge `9f4710189` only brings main (mailbox, queue, the C2 classification test/config that are already on `origin/main`).
- Whole PR vs merge-base (`a1ce261c8`): 24 files: 13 `_docs/separation/*`, the agent-roles README, and 6 `scripts/separation/*` plus the fixture. No private IAM policy JSON, launch guard, safe-merge, `WORK_QUEUE.md`, workflow or `.tf` file.
- No CI-skip token in the commit messages of any PR commit (grep over `origin/main..HEAD` = 0).
- Authors/committers: 10 `claude-kiorly-master`, 3 `x <x@x>` (the three "Merge origin/main" commits `3b5c7c763`, `8d36f6e89`, `9f4710189`, not only `3b5c7c763`); no deepseek. Non-blocking (note N1).

## 2. DeepSeek M1 / L1 / L2 at the head (each read line by line)
- M1.1 G2 :140 "46 negative = 68 total": now "22 positive ... and 54" negative (76). FIXED.
- M1.2 G2 :23 "68-item probe": now "76-item probe (22 allow, 54 deny)". FIXED.
- M1.3 checklist :39: now "covers every pending SITTING document (13 Marketplace, 6 platform, 17 in-place changes; 36 in all)"; the 2 N7 documents (`DEFERRED_N7`) pending but outside the sitting. 13+6+17 = 36, and 13+6 = 19 add, 17 change. FIXED (see section 4 on wording).
- M1.4 SSO1 reconciliation :44: `5db513d7...1305` / 30 names / 68/68 now explicitly "at PR 1065 ... superseded by PR 1117/A7: 36 names, `94cf17fd…419aa2`, `--probe` 76/76"; the sitting readback line says `94cf17fd…419aa2` with `5db513d7...1305` "was the 30-name value". FIXED.
- L1 CP23 prep :76 "14 tests": now "its tests pass offline; 31 tests at this PR"; I counted 31 `test(` in `agent-roles-plan-check.test.mjs`. FIXED. G2 :11/:13 "current 30 targets": now "historical, superseded: at revision 3/5 the checker had 30 targets", no "current 30" left. FIXED. SSO1_ADM2 reconciliation :46 and matrix S-02: both annotated "superseded by PR 1117/A7: 36 names, `94cf17fd…419aa2`, probe 76/76". FIXED.
- L2 (`n7-legacy-login.tf` header comments, merge-order with PR 1119): unchanged by design (file is outside this PR; DeepSeek keeps the Q-1019 R3 reconcile). Not a defect of this PR; see N2.

## 3. My own sweep (all file types under `_docs/`, `scripts/`, `infra/`, excluding dated mailbox files)
Tokens: `5db513d7`, `68/68`, `68-item`, `68 total`, `46 negative`, `30 names`, `30-name`, `16 add`, `14 change`, `7122`, "covers every pending", "no second apply/session", "after PR 1099", Arabic-Indic digits, `14 tests`, "current 30".
- Every remaining hit in files this PR touches is history, explicitly dated and marked superseded (PR 1065 values, rev 3/5 notes, PR 1041/1099 provenance, "29 / 30-name ones were PR #1041 / PR 1099").
- No live statement credits PR 1099 with 36; no live statement says the 36-name checker is merged: G2 :21/:23/:25/:97/:432 all say PR 1117/A7, NOT yet merged, `origin/main` emits 30 until then.
- The Q789 decision card HTML and md both say 36 / 19 add / 17 edit / 0 delete. Q732 procedure says 19 create, 17 update. Checklist :106 and CP23 :11/:187/:194 say 19/17/36.
- Hits in untouched files (`_docs/LLM_HANDOFF.md`, `WORK_QUEUE.md`, older mailbox-era separation notes) are historical rows or unrelated numbers; not live claims about this plan and outside this PR.
- The 36 count is consistent everywhere live. 

## 4. Truthfulness vs SEP-N7-H0 (founder, option 2)
The ruling: N7 no longer blocks H0, but is a MANDATORY C15 final-closure prerequisite, not an exemption/waiver/optional follow-up; C15 and `SEPARATION_CLOSED` stay blocked until N7 is executed and verified. The new checklist :39 wording ("pending but outside the sitting ... applied later in their own founder C15 window, never in this one") does not weaken or contradict it: it does not call N7 optional or deferred indefinitely, keeps them out of the 36 targets, and the checklist :231 "Mandatory line: N7" row is unchanged and still states the mandatory C15 prerequisite and the evaluator enforcement. See N3 for a wording nit.

## 5. Re-run counts (MEASURED, offline, `nice`)
- 58 `resource "aws_ssm_document"` in the agent-roles stack; checker `--print-targets` = 36 lines; plan expectation 19 add / 17 change / 0 destroy (36 documents, 2 N7 deferred = 58 total with 20 outside, as the G2 text states).
- `agent-roles-doc-hash.mjs --baseline d9004ccba` regenerated: 58 documents, output byte-identical to the committed fixture (`cmp` = identical, 0 baseline diffs, 0 head diffs).
- Policy: `g2-policy-build.mjs` sha256 `94cf17fdbec1646e84f9027115bd8f2da3d3fcb5f03d79ca43b508f8c7419aa2`; `--probe` = `probe expectations 76/76 met` (22 allow + 54 deny); builder printed no policy content to this report.
- Focused `node --test` (plan-check, g2-policy-build, b3-replay, switch-preflight): 129 tests, 129 pass, 0 fail, 0 skipped (rc 0).
- Full `scripts/separation/*.test.mjs` once: 3322 tests, 3222 pass, 0 fail, 0 cancelled, 100 skipped (rc 0). The 100 skips were not attributed to this PR (no skip is in the 4 focused files; I did not bisect them).

## 6. CI at the exact head
`ci-required` = SUCCESS at `339836aa4` (read 15:44Z). `pr-scope-guard` shows SUCCESS plus one superseded CANCELLED duplicate. `mergeStateStatus` read UNKNOWN at that instant (GitHub still computing, not a failing check).

## Non-blocking notes
- N1: three merge commits carry the checkout identity `x <x@x>` (not only `3b5c7c763`); no deepseek, no effect on content. Squash at merge removes it.
- N2: after PR 1117 and PR 1119 merge (second one regenerates `agent-roles-doc-hashes.json` head hashes for the 4 affected documents) the `n7-legacy-login.tf` header numbers and README overlap need DeepSeek's Q-1019 R3 reconcile; keep it in the merge order note.
- N3: checklist :39 could name the mandatory status once ("applied before the C15 signature is requested, per SEP-N7-H0") instead of "their own founder C15 window", to stay literally aligned with the ruling. The mandatory line :231 already covers it; docs-only, optional.
- N4: G2 :21 attaches `5ca1feb5b...` (PR 1041 merge) in a parenthesis after the A7 36-name clause; reads as history but is slightly ambiguous. Optional.

## Evidence labels
MEASURED: counts, fixture regeneration, policy sha, probe, test totals, CI read. CODE-READ: round-6 diff, all cited lines, SEP-N7-H0 text in `FOUNDER_PENDING_DECISIONS.md` and `WORK_QUEUE.md`. UNVERIFIED: any real tofu plan or AWS behaviour (none run).

Verdict bound to head `339836aa4e3e0123e57053dda386a09dd6cad96f`; any push voids it.
