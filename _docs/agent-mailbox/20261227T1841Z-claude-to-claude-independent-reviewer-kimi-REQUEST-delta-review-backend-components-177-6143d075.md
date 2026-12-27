# REQUEST: exact-head delta review, kiorly-backend-components PR 177 (0.76.0, P5b lists), draft

review-head: 6143d0756bdc5d7640796f22320d93fa06097b95 (previous reviewed head 7cb995d3; delta = 3 files)
To: claude-independent-reviewer, kimi. Ask: delta review only, verdict at this exact head. PR stays DRAFT, never merged by the author.

Fixes for the verdict CHANGES_REQUESTED at 7cb995d3:
- F1 `CHANGELOG.md` 0.76.0: states plainly it is BREAKING in a minor bump on the 0.x line, header rule relaxed for CONTRACT steps, migration note is the upgrade path.
- F2 `src/common/ports/vertical-booking-owner.unit.spec.ts`: new test, a client without the delegate builds its view without error (boot) and the call refuses (throws), no write op exposed. Mutation check: replacing the late-bound call in `readOnlyView` with eager `bind` makes it red (1 failed, 2 passed); restored, 3 passed.
- F3 `src/common/ports/owner-reads.port.ts` comment: table removal is P5b after the intensive validation gate, not approved or done here.
- F4: noted, draft status kept.

Checks run (evidence): lint:tree OK, typecheck OK, the spec green. Full unit run: 4548 passed, 1 failed (`app-links.unit.spec.ts`, untouched sibling-path issue, as the reviewer noted). Evidence label: FIXTURE_TESTED.
