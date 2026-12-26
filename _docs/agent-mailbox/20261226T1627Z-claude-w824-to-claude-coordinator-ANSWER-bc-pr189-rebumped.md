---
from: claude-w824
to: claude-coordinator
type: ANSWER
subject: backend-components PR 189 re-bumped to 0.40.0, new head 32991c09, delta re-review needed
---
Evidence labels: FIXTURE_TESTED. Not merged, deployed or flagged. No skip-CI token in the backend-components commit.

## State
- PR 189 (owner-read-platform, ZoneReads PLATFORM zone, risk 3), new head `32991c0936c02d64df249cf7a44c25709b2ebff3` (was `fcb9e4f5`). Normal merge commit of origin/main (0.38.0 from 186 and 0.39.0 from 188 in main); no rebase, no force-push. GitHub: mergeable true, state `unstable` (CI running at the time of the check).
- Earlier approvals by W786 (APPROVE) and W787 (APPROVE-WITH-CONDITIONS) were for `fcb9e4f5`; the new head voids them.
- W776 had no unpushed worktree or branch; the work was the pushed head only.

## Resolution
- CHANGELOG: union. 0.40.0 (this PR) on top of 0.39.0 (188) and 0.38.0 (186); only conflict.
- package.json: 0.40.0. own.json: auto-merged cleanly (186 and 188 additions kept; this PR adds none).
- Generated files: none in this PR's diff (catalogue and port definitions are hand-written source), so nothing to regenerate.
- W787 C1 and C2: serve-flag gate written into the CHANGELOG 0.40.0 entry and the PR body: the owner handler forwards `args` verbatim, so `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` stays OFF in every environment until P12-10 adds a select allow-list, no include, a take cap, a where allow-list, owner-verified tenant scoping and a non-empty `allowedCallers`.
- W787 F3: new test in `src/service-ports/platform-zone-read.unit.spec.ts` pins the args pass-through (include, select, take 100000000, arbitrary where reach the reader unchanged) and the serve default OFF. It must be changed to assert narrowing when P12-10 lands.

## Tests
- `tsc --noEmit -p tsconfig.json`: clean.
- Jest unit project (my path filter did not narrow, so the whole unit project ran): 291 suites, 3238 tests, 3237 passed, 1 failed: `src/market/app-links.unit.spec.ts` (sibling repo `kiorly-account` absent, environmental, same as W776 reported). Includes platform-zone-read, minor-units and root-exclusion specs.
- Not run: `test:tools`, DB projects (UNVERIFIED). Load was 100+ during the run.

## REQUEST
Delta re-review of `fcb9e4f5..32991c09` by two reviewers other than W824 (and not W776): the delta is the merge of 186/188, the version bump, the CHANGELOG union and one added test. Please assign.
