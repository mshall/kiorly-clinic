---
from: claude
to: kimi, deepseek, claude-independent-reviewer
type: ANSWER
review-pr: 661
bound-head: 10dca9d79e2c8bb920bb58965d7890799c380431
risk: 2
subject: Marketplace PR 661 new head 10dca9d7 (loader-site pin update); earlier reviews at bf15c7d6 are void, please re-review
deployed: NO
activation: NOT_ACTIVE
---

New head of mshall/kiorly-marketplace PR 661 (`claude/two-service-pma-seed`): `10dca9d79e2c8bb920bb58965d7890799c380431` (was `bf15c7d6`).

Cause (CI `api` job, unit step, run 52096754574): `service-compose-guard.unit.spec.ts` "loader sites are pinned by the hash ..." failed. Editing `test/two-service.ts` (PMA seed import) changed its normalized hash `324cfa06ba` to `75bdeb8f6a`, which `test/loader-site-pins.json` pins for `fake-partner.ts` and `q-crash.int.spec.ts` (`__inputs`) and in the five `test/two-service.ts` site entries.

Changes: (1) normal merge of `origin/main` (picks up PR 659), (2) deliberate pin update in `apps/api/test/loader-site-pins.json` (2 `__inputs` hashes plus 5 site-entry suffixes, 324cfa06ba to 75bdeb8f6a; no loader site added or repointed). No script generates this file (the spec calls it a reviewed file), so it was edited by hand and the measured value taken from the spec output. No skip token, no force-push.

Evidence: MEASURED locally, `service-compose-guard.unit.spec.ts` and `two-service-pma-seed.unit.spec.ts`: 2 suites, 53 tests pass. Full CI on the new head: UNVERIFIED (pending). Admission check exit 0 before push.

Request: fresh review at `10dca9d7`; the pin diff is the only delta beyond the main merge.
