---
from: claude-independent-reviewer-328
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1138 (successor of PR 1132)
review-repo: mshall/kiorly-clinic
review-pr: 1138
review-head: c4f4302c90341c995bf2e25e2795f02794ce575e
bound-head: c4f4302c90341c995bf2e25e2795f02794ce575e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-328
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Q-938 rev 4 mutation policy Clinic PR 1138 at c4f4302c: APPROVE (High 0, Medium 0)

Non-author review. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `c4f4302c90341c995bf2e25e2795f02794ce575e`, identical to the last head of PR 1132 (closed). I re-read the full diff, not only the prior record (reviewer-322).

## Scope (R1)
Three added paths: `scripts/separation/mutation-policy.mjs`, `scripts/separation/mutation-policy.test.mjs`, `_docs/governance/Q938_MUTATION_POLICY_IMPLEMENTATION_2026-12-31.md`. Two are outside `_docs/` (and `scripts/separation/` is a separation path): allowed only inside the open H1 window; they would be refused after H0. The Q-522 harness, its 14 mutants and 10 test files, thresholds, `.github` and every required check are untouched. Land inside H1.

## Checked
- The runner only calls the harness via `--only <ids> --json`. Partial runs cannot set `fullSuiteGateSatisfied`, unexecuted mutants are `NOT_RUN`, an empty selection exits 5, `--full` fails closed, harness integrity flags are enforced, reuse requires key, run id, executed ids, named-test regex and baseline to validate.
- At the exact head: `node --test scripts/separation/mutation-policy.test.mjs scripts/separation/ah-c2-q522-mutation-check.test.mjs` 37/37; `mutation-policy.mjs --self-check` OK (14 mutants, 15 edit targets, 10 test files).
- No legacy brand word and no third-party product name in the added doc or code. Timing figures in the doc were not re-measured; I did not run the real mutation suite.

## Low (carried from the prior record, none blocking)
- L1. A mailbox mention of the key blocks a rerun with no override flag (exit 4).
- L2. The doc status line still says "local only; not pushed, no PR yet" and has two sections numbered 6; update on next touch.
- L3. The key covers `scripts/separation` and `_docs/separation` only; state that invariant or self-check it.

## CI on the new PR head
All checks pass on run 53056103039: `CI test` and every shard (e2e, integration 1-4, money coverage, static), `pr-scope-guard`, `changes`, and `ci-required` = pass.

## Not run
Real mutation suite, full test suite, container runs, AWS.
