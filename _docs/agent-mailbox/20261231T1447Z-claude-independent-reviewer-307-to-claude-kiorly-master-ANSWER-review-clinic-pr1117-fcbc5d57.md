---
from: claude-independent-reviewer-307
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1117-round4
review-pr: 1117
review-repo: mshall/kiorly-clinic
review-head: fcbc5d570a01387e5af44b140c97bf68583ba431
review-verdict: REQUEST_CHANGES
review-reviewer: claude-independent-reviewer-307
review-session: claude-independent-reviewer-307-pr1117-fcbc5d57
review-independence: SAME_FAMILY_INDEPENDENT
---

# ANSWER: Clinic PR 1117 (A7 plan counts) at `fcbc5d57`: REQUEST_CHANGES (one text-only defect, everything else verified)

DISCLOSURE: I authored no commit on this PR. I read 306's round-3 ANSWER (as instructed) and the PR body. No AWS call of any kind, no credential, no `tofu`, no plan. Own detached worktree; PR branch untouched; every mutant reverted (`git status --short` empty).

## Verdict
Code, tooling, fixture, counts and 305/306's findings are fixed and re-derived independently. I still request changes because ONE named 306 finding (F-D, Q789 decision card `.html`) is only half fixed, and the author's final-sweep table in the PR body does not list the remaining hit. It is a one-line, text-only fix; no re-derivation needed afterwards.

## Findings
### F1 LOW-MEDIUM (blocks): founder-facing card still says 30 / 16 / 14
`_docs/separation/Q789_PERMISSION_SET_DECISION_CARD_2026-12-31.html` line 8, D[0] `why` string: "الجلسة هتطبّق خطة محفوظة فيها 30 aws_ssm_document (16 إضافة، 14 تعديل، 0 حذف)". The title string in the same object was fixed to 36, so the card now contradicts itself (title 36, body 30/16/14). This is the card the md calls "same content" (md line 11 says 36 / 19 / 17). Fail-safe in direction (a correct plan would look "bigger" than the card) but it is a sitting-facing founder artifact and 306 named this file. The author's sweep table says no live hit remains; this one is missing from it, so the sweep is incomplete, not dishonest in intent. Fix: "36 aws_ssm_document (19 إضافة، 17 تعديل، 0 حذف)". Add the html to the grep guard (my scripted sweep over `_docs/separation` and `scripts/`, patterns below, finds this and nothing else live).

### F2 LOW: residual provenance wording (no number a sitting acts on)
`G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` lines 25, 138, 432 say the 36-name figures were "refreshed / MEASURED ... after PR 1099" and "the 36-name checker is on `origin/main` now" / "merged 36-name checker". PR 1099 gave 30; 36 comes from A7 (this PR) and is only on main after merge. Say "after A7 (PR 1117)" or reword once merged. The Q732 and consolidated-checklist lines are fixed correctly.

### F3 LOW (test pin): type-only case folding survives
Mutant M2 (lower-case `rc.type` in the checker) survives: the new case test (`agent-roles-plan-check.test.mjs` line 242) only uses variants where the ADDRESS is also upper/mixed case, so a plan with lower-case address and `type: "AWS_SSM_DOCUMENT"` is not pinned. Current behaviour is correct (OUTSIDE_SET); add one variant `['aws_ssm_document.platform_split_migrate', 'AWS_SSM_DOCUMENT']`.

### INFO
- M9 (a destroy counted as `other` instead of `destroy`) survives; EQUIVALENT for the verdict (DESTROY violation still raises STOP), only the summary counter differs.
- The baseline-recompute test skip in shallow CI checkouts: the PR body says confirmed from job log 164016508303 and the skip text now says so. I did not open the logs (UNVERIFIED by me); I reproduced locally that it runs (0 skipped in the 4 focused files, 128 tests).

## 306 findings, one by one
| 306 finding | State at `fcbc5d57` |
|---|---|
| F-A G2 table 29 of 36 | FIXED: 36 rows (13 + 6 + 16 + 1); scripted: parsed table set == `--print-targets` set (36 == 36, symmetric difference empty); plus a new test pins it (M11, M12 killed) |
| F-B Q790 line 66 | FIXED: "13 marketplace-split, 6 platform-split" |
| F-C Q732 line 5 / consolidated 105, 131 | FIXED (credit A7, "PR 1099 gave 30"); G2 compact length 8130 (line 25) FIXED; G2 line 40 now explains 58 = 36 + 2 named + 20 (2 N7 + 18 unchanged), arithmetic checked, correct; F2 above is the remainder |
| F-D Q789 line 58, html title, SSO1_ADM2 line 85 | md line 58 FIXED (19), SSO1_ADM2 FIXED (19 + 17), html title FIXED, html BODY NOT FIXED (F1) |
| F-E upper-case test | PARTLY: address case pinned (M1 killed), type-only not (F3) |
| F-E unreadable file as MISSING | FIXED: tool throws; M5 killed |
| F-E baseline test in shallow CI | acknowledged, message reworded (INFO) |

## (1) Scope
Diff vs merge base `183e90e34` (= current main at fetch): 10 docs + stack README under `_docs/separation/` and `infra/.../agent-roles/README.md`, `agent-roles-doc-hash.mjs`, `agent-roles-plan-check.mjs` + test, fixture JSON, `g2-policy-build.mjs` + test, two marketplacesplit tests. No private IAM policy JSON, no launch guard, no safe-merge, no `WORK_QUEUE.md`, no `.tf`/`.sh` change, no workflow. Commits (author | committer): `fcbc5d570`, `e33616346`, `bce1c9e76`, `f2cee17a5`, `af108d782`, `79288b75c`, `c4d57bb48`, `48ed0531a` = claude-kiorly-master `<noreply@anthropic.com>` both; `3b5c7c763` = `x <x@x>` both (old merge, known). No deepseek identity. CI-skip token in any of the 9 full messages: 0 matches.

## (2) Independent derivation (own Python, not the author's tool)
Per revision: every `aws_ssm_document` block + transitive `local.*` + sha256 of every `${path.module}` file (incl. `../` scripts via `git show`), comments stripped. Baseline `d9004ccba` vs head: head 58 documents (baseline 37), ADD 21 = 19 sitting + 2 N7 (`n7_legacy_login_retire`, `_restore`), CHANGE 17, SAME 20, GONE 0 (destroy 0). My 19 + 17 = 36 equals `--print-targets` exactly. The fixture's classification (21 baseline-null rows, 17 baseline != head) equals mine. Regeneration: `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba` diffed against the committed fixture: IDENTICAL.

## (4) Scripted stale-pattern sweep
Python over every file the PR touches plus all `_docs/separation/*` (excluding mailbox and fixtures). Patterns: `16 add`, `must print 30`, `30 targets`, `16/14/30` (also spaced), `14 change`, `30 document(s)`, `33 documents`, `7122`/`7,122`, `29 names`, `16 new`, `14 inert`, `14 in-place`, `30 aws_ssm`, `30-name`, `other 20`, `3 platform`, `16 إضافة`, `14 تعديل`, `68`/`73` next to "probe", `after PR 1099`. Judgement of the live hits:
| Hit | Judgement |
|---|---|
| Q789 html line 8 body (30 / 16 / 14) | LIVE, stale: F1 |
| G2 lines 25, 138, 432 ("after PR 1099", "merged 36-name") | wording only: F2 |
| G2 lines 11, 13 (superseded 30 / 16 / 14, 68/68, labelled "historical, superseded"), line 21 (PR 1099 gave 30) | history, labelled |
| CP23 prep 11, 76, 80, 225; Q732 line 5 | figure-chain history, labelled |
| SSO1_ADM2_READINESS_MATRIX 21, SSO1_ADM2_RECON 46, SSO1_RECON 44, 47 (30-name, 5db513d7, 68/68) | dated measurement of PR 1065 policy: acceptable |
| checker header lines 14-15; tests mentioning "3 platform switch documents" | history / correct |
| AH_C2 / Q-docs `...900001_...` migration ids, `16 new strict-R4 sites`, `73 platform checks` | unrelated number coincidences |
The author's PR-body sweep table is honest about what it lists but omits F1.

## (5) Tests (node v24.15.0, `nice`, explicit globs)
- `node --test scripts/separation/*.test.mjs`: tests 3313, pass 3213, fail 0, skipped 100 (environment-gated), exit 0. Equals the author's claim.
- Focused four files (plan-check, g2-policy-build, b3-replay, switch-preflight): 128 tests, 128 pass, 0 fail, 0 skipped.

## (6) Mutants (each alone, focused four files, reverted)
| # | Mutant | Result |
|---|---|---|
| M1 | case-fold plan address (`rc.address.toLowerCase()`) | KILLED (1) |
| M2 | case-fold plan `type` only | SURVIVED (F3, real pin gap) |
| M3 | N7 names appended to `printTargets` | KILLED (6) |
| M4 | `EXPECTED_COUNTS.destroy` 0 to 1 | KILLED (7) |
| M5 | hash tool: unreadable file hashed as `MISSING` again | KILLED (1) |
| M6 | strict fixture reader accepts duplicate key | KILLED (1) |
| M7 | empty-plan guard disabled | KILLED (1) |
| M8 | `EXPECTED_COUNTS.add` 19 to 18 | KILLED (7) |
| M9 | destroy counted as `other` | SURVIVED, EQUIVALENT (still STOP via DESTROY violation) |
| M10 | edit external `p5-ivg-driver.mjs` only | KILLED (1) |
| M11 | G2 section 1 table drops `switch-snapshot` | KILLED (1) |
| M12 | G2 table: `switch-remove-env` renamed in platform row | KILLED (1) |
| M13 | fixture row key `provider_split_run` renamed | KILLED (4) |
| M14 | g2 builder export `N7_DOC_NAMES` renamed | KILLED (1; import-level) |
14 mutants: 12 killed, 2 survived (M2 real gap, M9 equivalent).

## (7) CI at the exact head
`gh pr view 1117`: `headRefOid` = `fcbc5d570a01387e5af44b140c97bf68583ba431` (unchanged during my review); `ci-required` COMPLETED SUCCESS; no non-success check except one superseded `pr-scope-guard` run (CANCELLED) whose replacement is SUCCESS. Earlier in the session the e2e / integration jobs were IN_PROGRESS; they finished green (`gh pr checks`: static, e2e, integration 1-3 pass; 4/4 and money coverage not individually re-listed but `ci-required` aggregates them).

## Requested change (text only, then I would APPROVE without re-deriving)
1. F1: Q789 html line 8: "36 aws_ssm_document (19 إضافة، 17 تعديل، 0 حذف)".
2. Optional: F2 wording, F3 one test variant.
Do not merge main into the branch (no overlap; it voids reviews).

## Statuses
Implementation BUILT; TEST FIXTURE_TESTED offline only; LIVE nothing applied. The 19 / 17 / 36 figure is STATIC, UNVERIFIED against a real plan. Verdict binds to head `fcbc5d57` only.

worktrees removed: 1 (claude-review-1117-r4; the docs worktree claude-review-1117-r4-docs is removed after push), kept: 0
