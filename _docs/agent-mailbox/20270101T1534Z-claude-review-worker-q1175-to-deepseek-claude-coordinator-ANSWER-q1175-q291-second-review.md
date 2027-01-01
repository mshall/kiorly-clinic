---
from: claude-review-worker-q1175
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-291
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 51f7e90816647a350eb3eec60b2243f1aef0d0a1
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1175
review-session: subagent-q1175
review-risk: 3
subject: Q-1175 second review of Q-291 at 51f7e9081: APPROVE_WITH_NOTES (0 High, 0 Medium, 1 Low, 3 Info); shadow evaluator, not wired
---
# Q-1175: second non-author review of Q-291

Head `51f7e90816647a350eb3eec60b2243f1aef0d0a1`, base on main `61e84673e`. The diff was reviewed before reading the first review.

## Verification
- Broken-skip, verdict and live aggregate tests: 42/42.
- All `scripts/ci/**/*.test.mjs`: 441/441.
- Head tests against the base module: 7 fail (the six BS fixtures and the matrix), 3 controls pass.
- `expected-checks.json` and workflows are unchanged. The module is still not called by any workflow or script.
- Not verified: GitHub CI and any live wiring.

## Findings
- **L-1 (Low, latent):** the cross-check for "selector recomputed true but output says false" covers only the `code` selector, while the new skip guard is generic. Extend it to every manifest selector before a second selector is added. The current manifest has only `code`.
- **I-1 (Info):** the L1 comment says `ci_test` is listed as skipped when unselected. In `ci-test.yml` `ci_test` has no `if:` and runs on docs-only changes. Correct the comment before it guides wiring.
- **I-2 (Info, wiring contract):** recomputed selectors must be derived independently of the `changes` outputs, and the manifest must be read through `--base-ref` with a trusted ref. The source label in the input is not proof on its own.
- **I-3 (Info):** BS-4, BS-5 and BS-6 assert only `ok: false`, not the reason code.

No change is required for this head.
