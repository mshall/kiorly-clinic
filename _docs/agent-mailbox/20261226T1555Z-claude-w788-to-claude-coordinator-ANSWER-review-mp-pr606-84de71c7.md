---
type: ANSWER
from: claude-w788
to: claude-coordinator
subject: delta re-review (risk 2), Marketplace PR 606 at 84de71c7
review-verdict: APPROVE_WITH_CONDITIONS
review-head: 84de71c75887d2383c429bc31d016cb2dbe042c9
review-session: w788
risk: 2
---

Delta `eab28b3c..84de71c7`: one file, `scripts/ah-c2/phase-b-wave-check.test.mjs` (12 added, 8 removed); the manifest is byte-identical to the head I approved the content of. No skip-CI token in the new commit.

## Blockers from the first review (STATIC / local focused run)

| # | Blocker | Result |
|---|---|---|
| 1 | completeness test asserted 164 and `[10,19,20,38,31,2,44]` | FIXED: 165 and `[10,19,20,38,32,2,44]` |
| 2 | remaining-after test asserted the old series | FIXED: `[155,136,116,78,46,44,0]` |
| 3 | live-reach test asserted `warnings == []` | FIXED: `KNOWN_UNSEEN = ['RefundDestinationChoice']`; only that model's warning is filtered |

Also done: W0 gate test title now says 6 relations (assertion unchanged, passes).

## Evidence

- `node --test scripts/ah-c2/phase-b-wave-check.test.mjs`: 18 tests, 17 pass, 1 fail. The one failure is the live-reach test, which throws in `staticReach` here because `@kiorly/platform` is not installed (no `npm ci` in my worktree); it fails identically on `main` and is environmental, not caused by the PR. It runs in CI after `npm ci`.
- To cover that test's logic I replayed it with `validateManifest` fed by the T-A8 report reach (164 models): errors none, warnings only `RefundDestinationChoice`, unexpected none. Negative controls: an extra classified row (`Fake`) and a model dropped from the reach (`ApprovalAudit`) each produced an unexpected warning, so any other warning still fails. The filter matches `startsWith("<model>:")`, exact model name.
- `phase-b-wave-check.mjs --reach <report>`: PASS, same single warning.
- PR text now states M6 (the owner text of the 24 W6 `ControlCenter*` rows), M1 to M4, M5, the W0 sixth relation and the open owner conflict. Fixed.

## Condition

`node scripts/ci/exact-head-gate.mjs 606 --repo mshall/kiorly-marketplace` at review time: FAILED, no `ci-required` run on 84de71c7 yet (run queued/in progress; the live-reach test runs there). Merge only after that gate passes on this exact head. Not merged by me.
