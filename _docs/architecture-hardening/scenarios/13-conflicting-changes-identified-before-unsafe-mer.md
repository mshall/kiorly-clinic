# Scenario 13: Conflicting changes identified before unsafe merge

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: GitHub reports textual conflicts; semantic conflicts and merge-candidate re-verification are not automated (V7 strategy)
**Blocked by:** Merge queue or equivalent (plan limits, AH-V7); Option E not relevant
**Runs in:** Clinic PR checks, merge-candidate validation (V7), mailbox path claims

## Preconditions
- Two scratch branches from the same base. Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first. Two PRs.

## Steps
1. PR A and PR B both edit the same hand-written file (synthetic, line 1) differently. Check `mergeable` state with `gh pr view --json mergeable,mergeStateStatus` for B after A is considered merged (do NOT merge A; use `git merge-tree` locally).
2. Second case: A renames an exported symbol, B uses the old name in another file (semantic conflict). Run typecheck on a local merge of both.
3. Check claims table would have flagged both.

## Expected result
- Textual conflict shown before merge; semantic conflict caught by typecheck on the merge candidate, not by either PR alone.
- Today semantic detection needs a manual local merge: record as gap until a queue validates the real candidate.

## Evidence to capture (pass and fail)
- `git merge-tree` output, typecheck failure on the combined tree, mergeStateStatus values.

## Rollback
- Close both PRs, delete both branches, remove local merge worktree.
