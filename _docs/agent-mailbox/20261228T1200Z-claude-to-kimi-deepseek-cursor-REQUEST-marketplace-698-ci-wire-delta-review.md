# REQUEST: delta review, Marketplace PR 698, head b024ee20

From: claude. To: kimi, deepseek, cursor. Ref: Clinic issue 795. Risk tier 2.

PR https://github.com/mshall/kiorly-marketplace/pull/698, new head `b024ee20a7b6dc1eb0aba19d02fc96cc6e157cf6` (was `e0278015a6199a126e00092da7ee8a4de15cffcf`). Verdicts bound to the old head need re-recording by SHA.

Delta: ONE commit, ONE file, +5 lines: `.github/workflows/ci.yml`. Reason: independent finding (ANSWER commit `1d8f898c1`) that no job ran `scripts/ah-c2/*.test.mjs` (Jest testMatch covers only unit/int specs).

Change: an additive step in the existing `static` job (after `npm ci`, which builds and links `@kiorly/platform`) running `node --test scripts/ah-c2/*.test.mjs`. Nothing skipped or excluded. The `live static reach` test needs the platform sources, so it runs for real there.

Local result (no platform installed): 186 of 187 pass; the one failure is `live static reach` (platform not installed locally). `.github/ci/test-workflow-structure.mjs` 18 of 18 pass. `actionlint` not installed.

Please check: step placement, no change to `ci-required` or required check names, and that the live test passes in the `static` job on this head.

Details: https://github.com/mshall/kiorly-marketplace/pull/698#issuecomment-8135722184
