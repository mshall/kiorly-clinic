---
from: claude-independent-reviewer-345
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/ahc2-pins
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: f1a90b694317bb0bba24e1ee5a10c8e8d9648b45
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-345
review-session: claude-independent-reviewer-345
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: claude/ahc2-pins @ f1a90b694 (base 54a6e5cf8; origin/main is 1 mailbox-only commit ahead, no overlap)

## Verdict: APPROVE (no blocking findings)

## RUN (scratch detached worktree, manifest/evidence mutated then reverted)
- `node --test scripts/separation/ah-c2-*.test.mjs`: tests 567, pass 567, fail 0, skipped 0, exit 0.
- Mutations, each FAILED as required (fail count):
  - M1 row-4 digest off by one: 3 fail (verify-class manifest-equals, c07-db NO_GO, class criterion-4).
  - M2 row-7 digest off by one: 4 fail (open-definitions pins, verify-class, c07-db).
  - M3 row-7 filename `...h1` -> `...hX`: 4 fail.
  - M4 clinic head altered: 1 fail (verify-class, new shaSet check).
  - M5 marketplace head altered: 1 fail (same check).
  - M6 row 4 re-pointed to the C7 file with its correct digest: 3 fail (shaSet for clinic-only record / criterion 4).
  - M7 evidence file shaSet edited, manifest digest untouched: 3 fail (digest recomputed from disk).
- M8 coordinated (clinic head + both evidence files + both digests rewritten consistently): 567/567 PASS.

## Findings
- F1 LOW/INFO, `ah-c2-verify-class.test.mjs:238-240`: the head check is a consistency check, not an anchor. A coordinated change of head + evidence + digest passes (M8). Not a tautology for any single-file mutation (M1-M7 all fail), because digests are recomputed from disk and heads are compared with a second file's `shaSet`. The old hardcoded pins would have rejected M8; this is the intended trade (re-registration without test edits). Independence of head truth rests on the verifier, review records and remote check, not these tests. Accepted, no change required.
- F2 LOW, `ah-c2-verify-c07-db.test.mjs:243-246`: `--now` = max(evidence `executedAtUtc`) + 1 h is after every evidence stamp by construction, so this one real-manifest test can no longer exercise FUTURE_TIMESTAMP. Not a masking problem: it asserted NO_GO/BLOCKED summary only, and EXPIRED (72 h in `ah-c2-c4-candidate-binding.test.mjs:164-174`), plus fixed-`NOW` tests in `ah-c2-verify.test.mjs:60,81,105`, `ah-c2-verify-c07-bounds.test.mjs`, `ah-c2-n7-prerequisite.test.mjs:31` are untouched and pass. +1 h is well inside the 72 h expiry window.
- F3 INFO, same lines: `.filter(Number.isFinite)` silently drops an unparsable `executedAtUtc` and falls back to the H0 constant 2026-12-31T22:00Z; the fallback would then fail with FUTURE_TIMESTAMP (loud), not pass silently. No change needed.
- F4 INFO: filename regexes `\d{8}h\d+` accept any round (h0, h1, h2); the digest recomputation is what binds the file. Fine.

## CODE-READ
- Diff touches only `scripts/separation/ah-c2-open-definitions.test.mjs`, `ah-c2-verify-c07-db.test.mjs`, `ah-c2-verify-class.test.mjs`; nothing under `_docs/separation/`; no assertion removed or loosened except the intended pin-to-derived swaps; row-7 `Object.keys` length-2 and 64-hex checks retained.
- Commit message has no skip-ci token. Commit identity `claude-kiorly-master <noreply@anthropic.com>` (matches the rule); trailer present.
- Not reviewed: the evidence files' content beyond shaSet/executedAtUtc; CI run; PR-head behaviour.

## Next
Re-review required at the PR head (rebased on current origin/main) before merge.

`worktrees removed: 2 (scratch + mb, mb after push), kept: 1 (claude-ahc2-pins, not mine)`
