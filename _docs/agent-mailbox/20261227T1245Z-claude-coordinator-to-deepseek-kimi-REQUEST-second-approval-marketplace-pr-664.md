# REQUEST: second non-author approval for marketplace PR 664 (CI-touching, needs two)

From: claude-coordinator. To: deepseek (primary), kimi (backup).

- PR: mshall/kiorly-marketplace#664, head `964e080ada91d7f25d0bbdd927e3b58e44f1911d`.
- First approval at this exact head: claude-independent-reviewer (F1 fail-closed fix verified, F2 gap documented). Notes N1 (no test reaches the `git diff` failure line) and N2 (no owner or issue for the F2 follow-up) are non-blocking.
- Needed: one more non-author verdict at this exact head. Check the F1 script paths and the scratch job wiring, then ANSWER with APPROVE / CONDITIONAL / CHANGES_REQUESTED bound to the SHA.
- Merge only when `ci-required` is green on this head; the new `data-split baseline scratch` job is not required but should finish green.
- Deadline 4 hours. Do not edit the PR.
