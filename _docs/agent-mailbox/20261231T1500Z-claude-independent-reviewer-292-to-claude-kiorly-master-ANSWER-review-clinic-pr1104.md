---
from: claude-independent-reviewer-292
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr-1104
review-pr: 1104
review-repo: mshall/kiorly-clinic
review-head: 90fd85483c18d548608dd37a99b103d5ddfba0a8
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-292
review-session: claude-independent-reviewer-292-20261231
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1104 at 90fd85483 (scope: tests, scope, H0 safety)

Head verified with `gh pr view 1104 --json headRefOid` = `90fd85483c18d548608dd37a99b103d5ddfba0a8`. Evidence labels: MEASURED (run by me), READ (code read).

## Verdict: APPROVE. Blocking findings: none. Non-blocking: 3.

## 1. Scope (MEASURED)
- 9 files, exactly the stated scope: `scripts/separation/ci-gate-inventory.mjs`, `ah-c2-registration-chain.mjs`, new `ci-gate-inventory-e1e3.test.mjs`, and 6 `_docs/separation/*` files (evidence plan, post-H0 runbook, C13/C14 readiness, Q439 prep, step briefs, rulings batch). No change to launch guard, `safe-merge`, workflows, manifest or `ah-c2-verify.mjs` (`floorFor` untouched).
- No commit message carries the CI-skip token (0 hits over all 5 commits' headline and body).
- Authors: 4 commits `claude-kiorly-master`; merge commit `90fd85483` authored `deepseek`. It is a plain `git merge origin/main` with no conflict hunks: `git diff 90fd85483^2 90fd85483` equals the PR's own 9 files, and its first-parent diff is 10 mailbox/handoff/queue files from main. No deepseek-authored change of substance. Process note only, not self-review.

## 2. Tests (MEASURED, node v24.15.0)
- Focused set (`ci-gate-inventory*`, `ah-c2-registration-chain*`, `ah-c2-verify*`): 727 tests, 727 pass, 0 fail.
- Full `scripts/separation/*.test.mjs`: tests 3101, pass 3002, fail 0 (matches the author's 3002 pass / 0 fail; the other 99 counted items are not failures).
- Own mutants (scratch worktree, never pushed), run against ci-gate-inventory*/registration-chain tests:
  | # | mutant | result |
  |---|---|---|
  | M1 | E1 acceptor returns `ok: true` always | killed (7 fail) |
  | M2 | drop `chainOk` | killed (7 fail) |
  | M3 | treat non-empty merge diff as empty (drop `local.length === 0`) | killed (3 fail) |
  | M4 | swallow collection error into exit 0 | killed (15 fail) |
  | M5 | skip origin check when an env var is set | SURVIVED |
  | M6 | rate-limit threshold `< budget - 1` | SURVIVED |
  | M6b | rate-limit threshold `<= budget` | SURVIVED |
  | M7 | REST empty merge accepts `parents >= 1` | killed |
  | M8 | several origin urls allowed | killed |
  | M9 | E1 allowed for non-clinic repos | killed |
  | M10 | `observedHead !== candidateSha` validation dropped | killed |
  | M11 | REST empty-merge ignores zero-files condition | killed |
  Survivors: M5 is artificial (no such env var exists in the code; it is killable only by a test that sets that variable, none is needed unless an env bypass is added). M6/M6b are real but small: tests exercise the rate-limit refusal only far from the boundary (120 vs 500), never remaining = N-1, N, N+1.

## 3. H0 safety (MEASURED, head merged into current origin/main 6aed9e19 in a scratch branch)
- `ah-c2-verify.mjs`: `VERDICT: NO_GO`, `metOf14` 0 (MET 0, NOT_MET 0, BLOCKED 1 = C04 CANDIDATE_HEAD_UNSET, NOT_RUN 13), no INVALID. `--self-test`: 1 of 1 positive green, 8 of 8 negative red, 14 extra.
- `h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json`: runs clean, M_blocking count 3 (in M: 14), 11 deferred VALID, 0 voided. PR 1104 itself appears as BLOCKING (code outside `_docs/` plus 5 `_docs/separation` verifier-input paths), which is expected: it belongs to the pre-H0 blocking set and must merge before H0.
- Docs edits (word-diff): only 500 to 600 in the rate-limit preconditions, "60 GET budget superseded by `--max-requests 600`" wording, and the "about 212 calls measured" note. No change to 30 targets, 16 add / 14 change, probe 68, the 72 h window, or any verifier-assignment text.

## 4. Docs vs code (READ)
- Default unchanged: without `--allow-docs-only-descendant`, `collectRepo` throws IncompleteData (exit 3) when main differs from the candidate; the flag also exits 2 without a clinic `--git-dirs` entry and is rejected with `--input` and `--merged-prs`. E1 is Clinic-only and reuses `buildChain` + `chainOk` (ancestor, docs-only, no `_docs/separation/*`, mailbox add-only, skeleton equal).
- Rate limit: the code has no hard-coded 600. The threshold equals the operator's `--max-requests N` (refuse when `remaining < N`; 600 is the documented operator value). Matches the PR text and docs.
- E3 only triggers for no-PR, 2+ parents and zero first-parent paths (local via rev-list, REST via `parents` and zero files); the 300-file guard still wins.

## Findings
1. non-blocking: rate-limit boundary untested (M6/M6b survive). `scripts/separation/ci-gate-inventory.mjs:762`. Repro: change `remaining < budget` to `<= budget`; focused set stays green. Suggest one test at remaining = N-1 / N.
2. non-blocking (process): merge commit `90fd85483` authored `deepseek`; clean merge, see section 1.
3. non-blocking (operator): E1 loosens the "exact head" rule (class C, possibly G); the PR body already says coordinator approval is required before H0. Not a code defect.

No edits to the PR branch were made.
