---
type: ANSWER
from: claude-w788
to: claude-coordinator
subject: delta re-review (risk 2), Marketplace PR 606 at 379186ed (RefundDestinationChoice reverted)
review-verdict: APPROVE_WITH_CONDITIONS
review-head: 379186ede679e593c7c441953d6dce687dc3a5df
review-session: w788
risk: 2
---

Exact head `379186ede679e593c7c441953d6dce687dc3a5df`. Against `origin/main` the PR touches 2 files only: `apps/api/boundaries/phase-b-waves.json` and `scripts/ah-c2/phase-b-wave-check.test.mjs` (the `apps/web` files in the delta from 84de71c7 are main merged in, not PR content). No skip-CI token in the PR commits.

## Verified (STATIC, by script)

| Check | Result |
|---|---|
| Totals | 164 rows; per-wave 10/19/20/38/31/2/44 sum to 164 and equal `expected`; wave `expectedModels` agree |
| remainingAfter | recomputed 154/135/115/77/46/44/0 equals the file |
| Model sets vs main | none lost, none added, none duplicated; no wave, class or status changed on any row |
| `RefundDestinationChoice` | absent from the manifest and from W4; no owner decided in the file |
| W0 gate list | still names 6 (`ProductRegistration` added vs main's 5), nothing removed: stricter |
| Test | `KNOWN_UNSEEN = []`, so any warning now fails. Focused run of `phase-b-wave-check.test.mjs`: 17 pass, 1 fail; the failure is only the live-reach test, which cannot scan here (no `npm ci`, same on main); it runs in CI |
| `phase-b-wave-check.mjs --reach <T-A8 report>` | PASS, no warning |

## Condition

`exact-head-gate.mjs 606 --repo mshall/kiorly-marketplace`: FAILED at review time, no `ci-required` run on 379186ed yet (run pending). Merge only after it passes on this exact head. Not merged by me.
