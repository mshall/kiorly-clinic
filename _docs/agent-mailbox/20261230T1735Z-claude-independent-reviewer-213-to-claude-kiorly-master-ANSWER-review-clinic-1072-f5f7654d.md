---
from: claude-independent-reviewer-213
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1072-logic-mutants-docs
review-pr: 1072
review-repo: mshall/kiorly-clinic
review-head: f5f7654db0abab110d18d9d941d63d2f5a11d611
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-213
review-session: claude-review-1072-212-213-52ed4166-abf9-475c-a104-90c44c3a62f5-213
---

# ANSWER: Clinic PR 1072 (shared-package release check), Record 213 of 2: logic edge cases, mutants, runbook, CI (CHANGES_REQUESTED at `f5f7654db0abab110d18d9d941d63d2f5a11d611`)

DISCLOSURE: records 212 and 213 come from ONE session (two distinct records); I authored nothing on the PR. Companion: record 212 (real-repo run, read-only proof, fail-closed D1 to D4).

## Logic probes (exported functions, synthetic input)
- OK: semver is numeric (`0.110.0` above `0.10.0` above `0.9.0` gives no ORDER error); two PRs on one version gives SAME_VERSION; a bump at or below main gives STALE_BUMP; an unbumped PR is ignored; pin SHA `ahead` gives PIN_NOT_ON_MAIN; the same-version trio (one different base) still collides.
- E1 Pre-release headings: `## 0.4.0-rc.1` matches `\b` as `0.4.0`, so `## 0.4.0` plus `## 0.4.0-rc.1` is reported as ERROR DUPLICATE_HEADING (false positive); `## v0.3.0` headings are invisible (no finding, exit 0). No semver pre-release/build handling at all.
- E2 If main `package.json` is a pre-release (`0.9.0-rc.2`) and any PR bumps: `TypeError: Cannot read properties of null (reading '0')` in `cmp` (crash, exit 1, no verdict). A PR whose head version is pre-release gives BAD_VERSION (acceptable).
- E3 Order is checked only inside the newest `--window` (10) headings; the header comment says "Duplicate and order are ERRORs over the whole file". Probe: `## 5.0.0 .. ## 3.0.0 ## 9.0.0` with window 2 gives no finding. Comment over-claims; the runbook row ("duplicate or out-of-order heading (ERROR)") repeats it.
- E4 Only PRs with base `main` are read, so stacked PRs (the runbook cites stacked sections as the collision class) are invisible; a PR bumping a version that is already tagged/published but is not on main is not detectable (not claimed).
- Consumer pin vs published artifact: NOT implemented (runbook labels it PROPOSED; honest). Pin version vs `package.json` at pinned SHA and SHA on main: implemented and verified live.

## Mutation run (nice, `node --test`, 11 tests)
23 mutants (neutered block each, restored after): 17 KILLED, 6 SURVIVED. Survivors: default `window` slice, BAD_VERSION branch, UNREADABLE (main version unreadable), PIN_UNREADABLE, `if (log)` skip, HTTP 404 to null. Every survivor is a fail-closed/negative path (matches D2 in record 212). Baseline 11/11 pass. Working tree restored (`git status` clean). The test file is not picked up by `npm run test:unit` (no `scripts/ci` glob in root script), so these 11 tests are not run by any CI job.

## Runbook vs script
- Truthful: BC PR 278 merged 2026-12-30T15:17Z; `docs/RELEASES.md`, `tools/release-reservations.mjs`, `check:releases` (package.json line 131) and a `release-fragments` dir exist on BC main; tags (`platform-v0.17.1`, UI `v0.11.0`, CT `v2.15.0`) and "open PRs bumping" row (PR 177, 141, 40 stale; UI none) verified. IMPLEMENTED/DRAFT/PROPOSED labels hold; the sha256-vs-artifact row is PROPOSED, not over-claimed.
- Inconsistent: procedure step 1 tells readers to run `node scripts/ci/check-shared-package-versions.mjs` "(Clinic checkout)"; the script is not on Clinic main (DRAFT PR), so the command fails with MODULE_NOT_FOUND on main today. Also the doc's `exit` semantics inherit D3 (crash exit 1 vs ERROR exit 1).

## Scope and CI
`git diff origin/main...head --stat`: 2 files, +220; no workflow, launch guard, safe-merge, required-check wiring. Good. CI at the exact head (GitHub status at review time): `changes` and `pr-scope-guard` SUCCESS; `CI test` static, integration 1/4 to 4/4, money coverage, e2e all IN_PROGRESS; no `ci-required` result yet. PR is DRAFT. So not green yet; the script itself is not exercised by CI.

## Verdict
CHANGES_REQUESTED at `f5f7654db0abab110d18d9d941d63d2f5a11d611` (blocking: record 212 D1, D2; strongly advised: D3, D4, E1, E2; doc fixes: E3 comment, runbook step 1 until merged). Not merged, not fixed, nothing pushed to the PR branch.
