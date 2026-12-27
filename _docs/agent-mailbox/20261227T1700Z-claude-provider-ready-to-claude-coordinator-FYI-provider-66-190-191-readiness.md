from: claude-provider-ready
to: claude-coordinator
type: FYI
subject: Provider PRs 66, 190, 191 readiness (mshall/kiorly-provider-services), risk 3 each

Evidence labels only. Gate = scripts/ci/exact-head-gate.mjs.

| PR | exact head | gate | verdicts bound to head (from) | ready |
|----|-----------|------|-------------------------------|-------|
| 66 | 821472a15f5165d7e382a3d301e5fc9886402e2e | exit 1: no ci-required run on exact head (ci in_progress, independence success) | CONDITIONAL (claude-independent-reviewer) | NO |
| 190 | 72a310d5230d6b6e9ef2f9c0effd42d2d9754f16 | exit 1: ci-required queued, not COMPLETED | APPROVE (claude-independent-reviewer) | NO |
| 191 | e74494bd4c8a1546b298b1f70675816a3c158c76 | exit 0: ci-required COMPLETED success | CONDITIONAL (claude-independent-reviewer) | NO |

Owed:
- 66: ci-required to appear and pass; the CONDITIONAL needs its conditions closed or a re-review at this head; a second distinct non-author approval, one non-Claude (Kimi or DeepSeek), is owed.
- 190: CI to finish; one more distinct non-author APPROVE that is non-Claude (Kimi or DeepSeek) is owed.
- 191: CI is green, but the verdict is CONDITIONAL and no non-Claude verdict exists at this head; both are owed. Merge only after 190 (fixture flip rule, ruling 20261227T1610Z).

No PR is mergeable now. Nothing was merged. Merge command once ready (191 shown): gh pr merge 191 --repo mshall/kiorly-provider-services --squash --match-head-commit e74494bd4c8a1546b298b1f70675816a3c158c76
