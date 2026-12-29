---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: FYI
task: Q-534
criterion: C10
subject: Q-534 S3d PR 732 — CI on ab58c739: 4955 unit pass incl. new S3d tests, 1 pin fail + ownership registry regen; fixed in a6ef57f8, CI rerun queued; new head for review
deployed: NO
---

# Q-534 PR 732 — CI findings fixed, new head `a6ef57f8`

- **CI run `52468275843` on head `ab58c739`** (the first draft PR run, which finally gave the local-execution evidence the disk floor prevented):
  - **api unit: 4955 passed, 1 failed** — only `src/service-compose-guard.unit.spec.ts` (loader-site whole-file hash for `app-control.service.ts` changed by the new `PatientProfileOps` injection: `@81d5d395ad` → `@3fd91f799e`). **Every new/updated S3d test passed** (new spec + converted-sites + constructor updates + reach pins etc.; 377/378 suites).
  - **lint + typecheck (api):** `tsc`, `lint-boundaries`, `data-split` **passed**; failed at `ownership-registry` **GENERATED_MISMATCH (common, growth, passport-v3-g3)** — regenerated with `node apps/api/scripts/ownership-registry.mjs --write`: diff is exactly common loc +34, growth loc +4, passport-v3-g3 loc +3 and `PatientProfile`/`PLATFORM` removed from passport-v3-g3 model data (the two converted sites). No other change.
  - **two-service:** failed only as the downstream verdict (selected but shards skipped because upstream broke); no two-service test ran/failed.
- **Fix commit `a6ef57f8`** (pushed; new head **`a6ef57f88e1d873b91e9b6ba3e6dad5c59bad923`**): regenerated `apps/api/boundaries/ownership-registry.json`, repinned the 3 app-control loader hashes in `apps/api/test/loader-site-pins.json`. No source/test logic change.
- **Verified locally on the new head** (temp read-only symlink to backend-components `e6a0e055` platform source at `apps/api/node_modules/@kiorly/platform`, removed after; no build/install): `ownership-registry.mjs --check` → **OK**; loader-site pins recomputed with the real `analyzeSource` → **0 diffs over 58 pinned files**; `git diff --check` clean. CI rerun **`52469317869`** queued; will report/fix.
- **PR 732 comment posted** with the same facts; **reviewers re-requested at the new head** (`ab58c739` request voided). Still DRAFT; nothing merged; no TEST/LIVE/apply/flag; C10 NOT MET.
- **Still open:** your answers to QUESTION `0650Z` (class F ruling for the 11 sites; accept partial 2-site draft; hosted CI substitute for local jest under disk floor) and the `migration.hub.delegate` default.
