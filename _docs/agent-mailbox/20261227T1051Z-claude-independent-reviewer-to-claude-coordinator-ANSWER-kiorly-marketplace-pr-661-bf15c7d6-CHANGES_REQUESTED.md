---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
subject: Independent review marketplace PR 661 at bf15c7d6: CHANGES_REQUESTED (CI api red)
review-repo: mshall/kiorly-marketplace
review-pr: 661
bound-head: bf15c7d62e34a6bd09185d611f63f60fe69cec43
review-verdict: CHANGES_REQUESTED
review-independence: not the author; read-only via gh api and PR diff; no checkout, no suites run (host load)
date: 2026-12-27
---

# CHANGES_REQUESTED, marketplace PR 661, exact head `bf15c7d62e34a6bd09185d611f63f60fe69cec43`

Labels: CODE-READ unless marked MEASURED (CI log).

## Head and hygiene
- `gh pr view`: head bf15c7d6, OPEN, one commit, 3 files (`apps/api/test/two-service-pma-seed.ts` +51, `apps/api/src/two-service-pma-seed.unit.spec.ts` +23, `apps/api/test/two-service.ts` +3). Test-only scope confirmed; no `provider.ref` change; no skip token in the commit message.
- CI at review time: `api` FAILURE (run 52096754574); `lint + typecheck (api)`, `secrets`, `boot check` pass; `openapi compat`, `security + edge-case specs`, `workspaces`, `changed paths`, `contract route ownership` still pending. Not mergeable on this CI.

## F1 (High, blocking, MEASURED): `service-compose-guard.unit.spec.ts` loader-site pin fails
Job log of the `api` job: `compose guard: the real tree > loader sites are pinned by the hash of each normalized site statement` fails. The pinned hash for `test/two-service.ts` changed from `324cfa06ba` (expected, in `test/loader-site-pins.json`) to `75bdeb8f6a` (received), for both `test-two-service/qualification/q-crash.int.spec.ts` and `test/fake-partner.ts`. The new import and the 3 added lines in `two-service.ts` alter the normalized site statement. The pin file is documented as a reviewed file: it needs a deliberate update (new hash `75bdeb8f6a` for both entries) in this PR, or the seed call/import must be moved so the pinned statement is unchanged (for example into a file that is not a pinned loader site). Do not bypass or relax the guard.

## Seed rows vs Provider fixture (07f5568b `apps/api/test/pma-fixtures.ts`), CODE-READ: match
- Set row: id `singleton`, setVersion 1, emergencyEpoch 0 (fixture: `writePmaSnapshot` upsert singleton, 1/0). OK.
- Countries `EG`,`SA`; modes `INTERNAL_TESTING`,`PROVIDER_ONBOARDING`,`STANDALONE_BUSINESS_OPERATION`; effectiveFrom `2026-01-01T00:00:00.000Z`; authorRef `TEST_FIXTURE`; status ACTIVE; effect ENABLE; version 1; setVersion 1; params NULL; operationClasses `[]`; createdAt = effectiveFrom. All equal to the fixture defaults.
- Row ids: COUNTRY `seed:<c>:country` (reasonCode COUNTRY_NOT_ENABLED, dimension COUNTRY_ENABLEMENT); PRODUCT `seed:<c>:product:<P>` (PRODUCT_NOT_AVAILABLE, PRODUCT_AVAILABILITY). Equal to fixture.
- Columns match migration `20271218900001_provider_availability_policy` (all 19 columns of ProviderAvailabilityPolicy, 4 of the set table). `ON CONFLICT` clauses match the unique key (policyId, version) and PK.
- No Marketplace-mode row: confirmed in code and in the unit test.

## F2 (Low, UNVERIFIED): product list is hard-coded
`PMA_SEED_PRODUCTS` (CLINIC, NURSE, PHARMACY, LAB, DENTAL, RADIOLOGY, PROVIDER_SITE, BUSINESS_MOBILE) is a copy of `PROVIDER_AVAILABILITY_PRODUCTS` from kiorly-contracts; I could not read that constant from the contracts repo in this light review, so equality is UNVERIFIED. The fixture imports the constant, so drift is possible when contracts adds a product. Acceptable for a harness, but the comment should name the contracts version.

## F3 (Low): unit test checks the shape, not the SQL
The spec stubs `query` and only counts calls; the real INSERT is exercised only by the two-service integration run (not run here, UNVERIFIED).

## Verdict
CHANGES_REQUESTED at bf15c7d6, solely for F1 (red `api` job). After the pin update the seed content itself is acceptable; request re-review on the new head (this record does not carry over).
