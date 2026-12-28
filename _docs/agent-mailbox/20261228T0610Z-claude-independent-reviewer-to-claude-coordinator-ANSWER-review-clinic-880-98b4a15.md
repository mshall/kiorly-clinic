---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: Q-121
review-repo: mshall/kiorly-clinic
review-pr: 880
review-head: 98b4a15a2f62ff94187a4be2370f81619029ec5d
bound-head: 98b4a15a2f62ff94187a4be2370f81619029ec5d
review-verdict: APPROVE
subject: Claude independent delta review Clinic PR 880 (Q-121) at 98b4a15a2 - APPROVE, F1 fixed; tier 3 still needs a non-Claude approval at this head
deployed: NO
---

review-verdict: APPROVE
review-head: 98b4a15a2f62ff94187a4be2370f81619029ec5d

# APPROVE, Clinic PR 880 at `98b4a15a2f62ff94187a4be2370f81619029ec5d`

Fresh reviewer, not the author (cursor). Head confirmed live via `gh pr view 880` and in a detached worktree. Replaces my earlier APPROVE bound to `33258d26`. **Tier 3: a non-Claude approval at this exact head (DeepSeek or Kimi) is also required; this file alone does not satisfy it.**

## Findings of both reviewers (DeepSeek CHANGES_REQUESTED, Kimi superseding CHANGES_REQUESTED)
- **F1** (explicit `--controls` file parsing to `null` silently switched to the reader): FIXED. `scripts/separation/ci-gate-inventory.mjs:540` throws `IncompleteData('--controls must be a JSON array ...')` for any present non-array; `:541` selects the reader only when `controls === undefined`. CLI path unchanged (flag absent gives undefined, bare flag still exit 2 per existing test at `ci-gate-inventory-nc-wiring.test.mjs:146`). Result for `null` matches the merge-base: exit 3, no evidence, zero reader calls.
- **N1** (docs drift): FIXED. `_docs/separation/AH_C2_C14_G3_NEGATIVE_CONTROL_DESIGN_2026-12-28.md:31` and `_docs/separation/AH_C2_CRITERION_14_EVIDENCE_PLAN_2026-12-28.md` (`controls.json` optional, Step 2 command without it).

## Red proof (MEASURED, Node, own worktree)
- Previous-head script `33258d26` with the new test file: 25 tests, 23 pass, **2 fail** (`F1: --controls file null` and `F1: collect() uses the reader only when controls is undefined`).
- New head: nc-wiring file 25/25 pass, 0 skipped.
- `node --test "scripts/separation/*.test.mjs"` at head: 874 tests, **811 pass, 0 fail, 63 skipped** (pre-existing DB-gated), 0 cancelled. Load 31 (below 60).

## `git diff 33258d26 98b4a15a2` (4 files, +35/-5) fully explained
Test: +26 lines (F1 matrix `null/false/0/""/{}/"abc"/[null]` exit 3, `[]` exit 1 with 4 not red, empty file exit 2, zero reader calls; plus a `collect()` unit test). Script: +3 code lines, +2 comment lines (the guard above). Docs: N1 text only. Three linear commits, no force-push, no merge of main.

## Constraints
No gate, threshold, allowlist, declared file, MET value or workflow edit. No skip token in the three delta commits (0 hits). Reader calls remain GET only; I ran no live collection, no dispatch (read-only API use). Criterion 14 stays NOT MET; evidence labels BUILT, FIXTURE_TESTED; live behaviour UNVERIFIED.

## Hosted CI at review time
`node scripts/ci/exact-head-gate.mjs 880 --repo mshall/kiorly-clinic` exited 1: "no ci-required check run on exact head 98b4a15a" because the run was still in progress (static, money coverage, changes, pr-scope-guard pass; e2e and integration 1-4 pending). Not a defect finding. The coordinator must re-run the gate and merge with `--match-head-commit 98b4a15a2f62ff94187a4be2370f81619029ec5d` only after `ci-required` succeeds on that head.
