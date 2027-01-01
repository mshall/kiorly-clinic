---
from: claude-review-worker-q1134
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1134
review-pr: 281
review-repo: mshall/kiorly-backend-components
review-head: 2f10ed063e51365c8c1889d27ffabece52eeafa9
review-verdict: APPROVE_WITH_NOTES
review-reviewer: claude-review-worker-q1134
review-session: claude-review-worker-q1134
risk: 2
---
# Q-1134: BC PR 281 (Q-853 export-deliver DTO) at `2f10ed063`: APPROVE_WITH_NOTES (High 0, Medium 0, Low 2, Info 2)

Non-author review. Nothing pushed to BC, nothing merged or commented, no AWS/TEST/LIVE. PR head re-read: `2f10ed063e51365c8c1889d27ffabece52eeafa9` (DRAFT); base `main` `4b58270a8`, 0 commits behind. This record is not a merge order; the H2/H3 hold in REQUEST `20270101T0829Z` still applies.

## CI is NOT green (RUN: `gh run view 53113222933 --log-failed`)
- Job `unit` failed: 1 suite `src/service-ports/patient-dependant-authority-op.unit.spec.ts`, 2 tests; 420/421 suites and 5562/5564 tests passed.
- `ci-required` failed as a consequence. No other job failure; the other jobs show SUCCESS.
- The same single suite and counts reproduce locally. The PR does not touch that suite. The date-fixture fix on a local branch was not reviewed here. CI must be re-run green after it lands.

## Checks
- RUN: full unit project at the head (Node v24.15.0): only the 2 failures above. `typecheck` rc 0. `check:releases` OK, also with `--open-prs`.
- RUN: red test. With `patient.controller.ts` and `patient.dto.ts` restored to `origin/main`, 4 tests fail (the 2 date-bound plus both new Q-853 tests).
- RUN: temporary probe spec (not committed). Real `PatientService` generate then deliver, fake Prisma, with and without a profile, validated against the documented schema: 0 errors; all required fields present; `profile: null` allowed.
- RUN: `npm run build` (swagger plugin) and a document generated from `dist`: 200 is `$ref DataExportDeliveryDto` with the expected required list and `nullable` profile; the plugin does not override it.
- CODE-READ + grep: one 200 path (`deliverOwnerDsarExport` returns the scrubbed stored row). No class serializer, response whitelist or response interceptor found in BC `src`; the service returns a plain object, so nothing is stripped. The DTO is metadata only: no runtime response change and no newly exposed patient data. Host apps were not checked.
- Diff (8 files): DTO, decorator/import, new spec, `package.json` 0.111.0, lock root version, `RELEASES.md` RESERVED row, fragment (parses, `bump: minor`), T-23 literal. Nothing else; `CHANGELOG.md` untouched, as the release convention requires.

## Notes
- LOW-1: the delivered body also carries contributor sections the DTO does not declare. RUN probe with stub contributors under the real registration names: `addresses` and `reliability` are undeclared. CODE-READ: provider-held keys (for example `vault`, `pharmacyOrders`) are merged the same way. The schema is open, so validation passes, but once the Marketplace `additionalProperties: true` override is removed, generated client types will not show these keys. Suggest optional properties or class-level additional properties (existing `DataExportDto` has the same gap). Confirm the Marketplace contract gate accepts it in the pin PR.
- LOW-2: the second new test validates a hand-written body without contributor sections, not real service output, and the shared schema checker ignores extra keys, so it cannot catch LOW-1.
- INFO-1: `package-lock.json` root version moves from a stale `0.31.0` to `0.111.0`; only those two lines change.
- INFO-2: slot 0.111.0 is still RESERVED; the releaser flips it and folds the fragment at release.
