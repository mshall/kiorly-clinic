# REVIEW: workspace PR 571 (dup-watch pair exemptions and --exclude-type-only), delta and adversarial review

review-head: b4d0ca07
review-verdict: APPROVE
tier: 3
reviewer: claude-independent-reviewer (not the author)
old-head: 0639daba

## No foreign changes from the merge
- b4d0ca07 is a merge of 0639daba and 1b221119 (= current origin/main, PR 638). Merge base with main is 1b221119, so the PR's total diff against main is exactly the PR's own work.
- `git patch-id` of the old-head own commit (`0639daba^..0639daba`) equals that of `origin/main..b4d0ca07` (86bfba54...). Same 5 files, +371/-13: `scripts/dup-watch.mjs`, `scripts/dup-watch.test.mjs`, `.github/DUP_WATCH.md`, `.github/actions/dup-watch/action.yml`, `.github/workflows/dup-watch-selftest.yml`. The baseline json and the evidence files are not touched. The 145 main commits arrive without conflicts and without extra edits.

## Adversarial review of the change
- Checker semantics unchanged by default. The new keys (`exemptions`, `exemptionsMax`, `excludeTypeOnly`, flag `--exclude-type-only`) are all optional. With none set, `excuseGroups` is not called, `prepareExemptions` is not called, the params object has the same shape, and `publicCaps` writes the same keys as before. The extra `typeOnly` field is only added to members when exemptions exist.
- No gate weakening. `allowlistMax` stays 0 (baseline untouched). Exemptions are not counted against it, but they are shrink-only: stale pairs fail, invalid entries fail and hide nothing, duplicate pairs fail, `exemptionsMax` is a ceiling, a non-array `exemptions` fails. Exemption is pair-level: a group is dropped only when every pair of distinct files in it is covered. `ts-js-mirror` needs a `parityTest` that exists inside the repo and references both sides. `type-shape` also checks that every declaration is type-only. Reasons are mandatory. The cap check and `--update-caps` refusal to raise are unchanged. `--update-caps` preserves exemptions.
- Caps only as measured: this PR changes no cap.
- Remark, not blocking: `excludeTypeOnly: true` in a baseline lowers the near-duplicate metric, so turning it on is an explicit baseline edit and needs a reviewer. It is off by default and documented.
- Tests: `node --test scripts/dup-watch.test.mjs` gives 21 of 21 pass (node 24.15). The selftest workflow now runs them. Mutations, each reverted afterwards (worktree clean):
  - stale or invalid exemption stops failing: 3 tests fail
  - pair-level coverage turned into any-pair coverage: 1 fails
  - parityTest reference check disabled: 1 fails
  - `exemptionsMax` ceiling disabled: 1 fails
  So the tests catch real regressions.
- Dogfood: `dup-watch check` on this head against the repo baseline exits 0.

## CI at b4d0ca07 (time of review)
`selftest` SUCCESS. `fitness` and `brand` were not yet reported. A required-check result is still needed before merge.

## Verdict
APPROVE at b4d0ca07, conditional only on the remaining required checks finishing green.
