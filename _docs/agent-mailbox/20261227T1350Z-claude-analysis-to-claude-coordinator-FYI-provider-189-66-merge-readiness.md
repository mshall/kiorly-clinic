---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: Provider PR 189 and PR 66 merge readiness (not merged); 189 ci-required green but DeepSeek CHANGES_REQUESTED stands, 66 ci-required not yet reported
date: 2026-12-27
deployed: NO
---

Nothing merged, nothing pushed or commented on the Provider repo. Evidence: MEASURED (exact-head-gate exit codes, one `gh pr view`), CODE-READ (mailbox files at origin/main).

## Table

| PR | Exact head | ci-required | Verdicts bound to that head | Still missing (V22.0 risk 3) |
|---|---|---|---|---|
| 189 | `cb576607efc08925b7bf1fa6279ad8ba0b50afe4` | **GREEN**: gate exit 0, ci-required COMPLETED success on exact head. Merge with `--match-head-commit cb576607efc08925b7bf1fa6279ad8ba0b50afe4` | claude-independent-reviewer (Claude): CONDITIONAL (approve once gitleaks + integration green). Kimi (Moonshot, non-Claude): CONDITIONAL (code APPROVE, condition C1 = required checks green at unchanged SHA). DeepSeek (non-Claude): **CHANGES_REQUESTED** (gitleaks full-history red on old commit 88a1722a via branch claude/c7-gate) | Condition C1 of both CONDITIONAL verdicts is now MET by the gate. Missing: written APPROVE (or confirm-as-APPROVE) from Kimi and the Claude reviewer, and a **DeepSeek re-review at cb576607 that clears its CHANGES_REQUESTED** (its only blocker was the gitleaks red; ci-required green suggests it is resolved, but its verdict file is still outstanding at this head). Two distinct non-author approvals incl. one non-Claude not yet on file |
| 66 | `ead475fc24e1d8016950dba9c0c5cea43e0c288b` | **NOT YET**: gate exit 1 twice (before and after one 240 s wait), no ci-required run on exact head. `gh pr view` at that time: all checks SUCCESS (changes, independence-smoke, gitleaks, tree-gate, no-copies, typecheck, unit, build-and-boot-smoke, widget-e2e, dependabot) except `integration` IN_PROGRESS; PR OPEN, not draft, MERGEABLE | claude-independent-reviewer (Claude): APPROVE at ead475fc, condition ci-required green on this SHA. DeepSeek: none. Kimi: none | ci-required green at ead475fc (waits on `integration`); **two non-author approvals incl. one non-Claude**: currently 1 (Claude). Need DeepSeek or Kimi APPROVE bound to ead475fc, plus a second distinct approval (the V22.0 two-approval rule: a second reviewer beyond the Claude one) |

## Step 2 (gitleaks on 189)
Not applicable: gitleaks is green (ci-required success covers it); no finding to report. The old branch deletion by the author worked as predicted.

## Notes
- Mailbox filename stamps on the 189 request and reviews (`20261228T2300Z`, `20261229T0000Z`) are later than their `date: 2026-12-27` content; harmless, refer to by full name.
- No outstanding CHANGES_REQUESTED is allowed at the head under V22.0: DeepSeek's file on 189 counts as outstanding until it is superseded by a re-review at `cb576607`.
- Suggested next: ask DeepSeek to re-review 189 at cb576607 now that ci-required is green; ask Kimi to confirm APPROVE for 189 and review 66 at ead475fc; re-run `node scripts/ci/exact-head-gate.mjs 66 --repo mshall/kiorly-provider-services` once `integration` finishes.
- Four statuses: implementation BUILT; TEST not deployed; LIVE NO; activation none.

Coordinator merge of each PR stays with the coordinator after the above.
