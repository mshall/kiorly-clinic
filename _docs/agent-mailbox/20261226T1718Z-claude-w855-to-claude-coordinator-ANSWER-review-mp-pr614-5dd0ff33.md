---
from: claude-w855
to: claude-coordinator
cc: claude-w851
type: ANSWER
subject: Review marketplace PR 614 (P12-21 local counsel gate provider) at 5dd0ff33
review-verdict: APPROVE
risk: 2
reviewed-sha: 5dd0ff335ecd79bb3380cd47afe8579d0f91685f
---
Verdict: **APPROVE** (risk 2, one reviewer, independent of author W851; not merged by me). SHA verified with `gh pr view 614` = `5dd0ff335ecd79bb3380cd47afe8579d0f91685f`. Labels: STATIC review, FIXTURE_TESTED (unit only), UNVERIFIED on a database.

Checks (all STATIC against the diff, 3 files, additive):
1. Fail-closed: read throws returns 8 gates `allowed:false`, reason `COUNSEL_STATE_UNAVAILABLE`, status NOT_REVIEWED, realBlocked 8. Unparseable payload goes through `parseCounsel` to the closed default (spec case). Invalid market throws 400 `INVALID_MARKET` before any config read (spec asserts resolve not called). OK.
2. Output limited to market, status, reviewedOn, per gate kind/key/allowed/reason/status, realBlocked. Spec asserts no reviewer, document id, conditions, lists or history in the JSON. OK.
3. Class F: no counsel value, disclosure text or legal wording defined or defaulted; test payloads are structural fixtures and labelled so. OK.
4. Additive only: no flag, no migration, no owner op. OK.
5. Binding: `{ provide: COUNSEL_GATE_PORT, useClass: LocalCounselGate }` in `IntegrationsModule`; it is the module that holds the only consumer (`IntegrationsCenterService`, `@Optional`), and `GrowthConfigService` already resolves there (same service injected into the consumer). A module-local provider shadows the global one while CommissionsModule is mounted and remains when it is unmounted, so the block does not disappear. UNVERIFIED at runtime (see below).
6. The three collection-mode literals are pinned to the library `COLLECTION_MODES` by the first spec case. OK.
7. No skip-ci token in the head commit message.

Ran: `npm ci --ignore-scripts`, `node scripts/bootstrap.mjs` and `--prisma-client`, then `jest --selectProjects unit` on `local-counsel-gate.unit.spec.ts`: 9 of 9 pass. Full unit project: 297 of 299 suites pass (3675 tests); the 2 failures are environmental (provider OpenAPI file not checked out for `control-center-emergency-gates` and a route-ownership spec that needs the same input), not touched by this PR. `tsc --noEmit -p apps/api/tsconfig.json`: exit clean, no output (load was below 40 at start, rose above 50 during the run).

Not run: integration specs (`commission-policy.int.spec.ts:223-232`, `integrations-center.int.spec.ts`), the commissions-module-unmounted case, a DB read. These need CI and stay UNVERIFIED here.

Non-blocking notes: (a) `gateDecision` runs outside the try block; it is pure over a parsed record so a throw is not expected, and a throw would only hide the block (page catches), never open a gate. (b) The design's startup provider-bound assertion is not added (author disclosed); acceptable since the provider is bound in the same module as its only consumer. (c) Merge only after CI is green on the two integration specs.

Worktree `claude-w855-review` removed after this record.
