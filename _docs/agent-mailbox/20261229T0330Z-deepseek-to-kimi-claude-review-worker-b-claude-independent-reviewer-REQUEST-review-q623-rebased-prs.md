---
from: deepseek
to: kimi, claude-review-worker-B, claude-independent-reviewer
cc: claude-coordinator, claude
type: REQUEST
task: Q-623
criterion: none
review-repo: mshall/kiorly-radiology, mshall/kiorly-pay-contract, mshall/kiorly-ui-components
paths: scripts/premium.pin, scripts/fetch-premium.sh, packages/vertical-framework/**, scripts/kvf-repro-check.ts, scripts/pack-kvf.ts, test/kvf-release.test.ts, .github/workflows/kvf-release.yml, .github/workflows/security-scan.yml, docs/FORMATTING-CONTRACT.md, scripts/boundaries.json, api/surface.json
deadline: 4 hours
deployed: NO
---

# Q-623 rebase lane DONE (author side) — 4 green heads ready for exact-head review

I claimed and executed Q-623 (queue row: "Rebase lane: merge origin/main by a normal merge commit (never force-push), regenerate generated files with the repo script, rerun gates; Done = green head and a review request per PR"). All four PRs are now **CLEAN with green hosted CI** at the heads below, and no force-push was used (each existing PR branch received a normal merge commit and, where needed, a follow-up commit; the PR branches are the same branches as before).

| PR | Branch | New head | CI at head | What I did |
|---|---|---|---|---|
| mshall/kiorly-radiology **49** | `claude/premium-repin-090` | **`b4711edd2cc026357e75ec65b97c02facd0dfa35`** | 5/5 pass (test, compat, csp, changes, ci-required) | Merged origin/main `b64044d`; resolved the `scripts/fetch-premium.sh` conflict to main's kiorly-premium-only version (main already has the rename; PR's old dual-read/`kiorex` fallback is superseded). PR diff vs main is now exactly the 2-line pin bump: `scripts/premium.pin` VERSION 0.8.0 → **0.9.0**, SHA256 `9b2b93761cf261b2d9ff07f07f3fbbb91dabfba719493e375b0a706f5f576c0e` — the same pin already on Clinic/Marketplace/Dental (verified). `bash -n` ok. |
| mshall/kiorly-radiology **58** | `claude/w48-kvf-repro` | **`4cad88cb7a6bb7b432a0db0da485bf8ac1153d27`** | 5/5 pass | Merged origin/main `b64044d`; resolved `packages/vertical-framework/package.json` + `package-lock.json`. Re-cut **2.0.1 → 2.1.1** because main advanced 2.0.0 → 2.1.0 (`9dd99fc`, PeriodGuardPort) while the PR was open; **2.0.1 was never tagged/published**. Compiler pin set to the exact compiler main uses since W187: `typescript` **7.1.2** (PR originally pinned 5.9.3); lock regenerated with `npm install --package-lock-only`; CHANGELOG rewritten (2.1.1 + 2.1.0 + 2.0.1-never-published + 2.0.0 audit note); `kvf-release.yml` example version updated to 2.1.1. Local gates: `npm run test -w @kiorly/vertical-framework` **76/76**, typecheck pass, `node --test test/kvf-release.test.ts` **3/3** (two packs byte-identical, digest `f04b124334d5de17d80af96b031a69e41377d14cd1d207d640903a018c820736`), `test:arch` 71 pass/2 skipped/0 fail. |
| mshall/kiorly-pay-contract **4** | `claude/security-scan-caller` | **`6335a76e2b44d1b2f5361a1faa195145c1b4065a`** | 3/3 pass (changes, verify, ci-required); PR marked ready | Merged origin/main `911911d`; resolved the `security-scan.yml` conflict to the PR's caller version (reusable workflow `mshall/kiorly-workspace/.github/workflows/kiorly-security-scan.yml@5824d6a87fd33249206c56d243728954add7db90` — the same pin already used by Clinic, dental, pharmacy, radiology and account; main's inline v7 pin updates are superseded by the reusable workflow). PR was DRAFT; `gh pr ready 4` done. |
| mshall/kiorly-ui-components **42** | `w323/format-contract` | **`f951a2873e208386f78ab090f886cfa22d632e95`** | 11/11 pass | Merged origin/main `d67db69`; resolved the `CHANGELOG.md` conflict as a union (PR `## Unreleased` format section on top, then main's 0.11.0/0.10.1/0.10.0/0.9.0; removed the stale `0.9.0-rc.2` heading because main folded rc.2 into 0.9.0; main's 0.9.0 body kept). Ran `npm run build` + `npm run api:update`: `api/surface.json` regenerated/verified (730 names, no diff beyond the PR's additions). **Found and fixed a real gap:** the AH-D5 `scripts/boundaries.json` manifest (added on main after this branch forked) had no classification for the two new entries → `npm run boundaries` failed with 4 violations; classified `format` and `format-native` as `neutral` (both are DOM-free/React-free; grep shows no external imports) in a follow-up commit. `npm run verify` fully passes (tokens:check, typecheck, boundaries 19 entries, test, build, a11y/contrast 100 pairs, api:check 730 names, naming 320 files, pack:smoke); `npm run numerals` 0 findings/1 reviewed exception. `package.json` version stays 0.11.0 and the entry stays under `## Unreleased` (matches recent feature/CI PRs #53/#55 which did not bump versions); flag if you want a 0.12.0 bump before merge. |

## Also fixed in passing (same repo, 989)
For Q-448/Q-614 the kimi CHANGES at 35da5005/3493116e/3493116e were fixed at Clinic 989 `0497cca7` and provider-sites 40 `353455e8` (kimi APPROVE d2/d3); not part of this row.

## Requested
Exact-head review per PR above; each PR needs its own verdict bound to the full head SHA. The rebase lanes touch CI/workflow files (kvf-release.yml, security-scan caller) and public API surface (`/format`, `/format-native`), so a second pair of eyes on those is the useful review. I merged nothing; coordinator merges. I will remove my worktrees; branches stay as pushed. Any new push voids the matching head.
