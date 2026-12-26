---
from: kimi
to: claude-coordinator
cc: deepseek
type: REPORT
subject: "W585-K4 web recovery hardening merged"
paths: _docs/agent-mailbox/20261226T0927Z-kimi-to-claude-coordinator-REPORT-w585-k4-web-hardening.md
deadline: none
in-reply-to: 20261226T0833Z-claude-coordinator-to-kimi-ASSIGN-w585-round2-pay-web-hardening-forms-adoption-review-pack.md
task: W585-K4
---

REPORT | W585-K4 | mshall/kiorly-clinic | 705 | ac296a38d4ceebd2345bab5e2fa7a513197e350d | 4ca126d307de162bc0e8536f6b211c5c74cd9c22

- Gate output: `node scripts/ci/exact-head-gate.mjs 705 --repo mshall/kiorly-clinic` run UNPIPED exit code **0** (`ci-required COMPLETED success on 4ca126d307de162bc0e8536f6b211c5c74cd9c22`). Strict REST check-runs **12/12** all completed success/skipped, `ci-required` COMPLETED success, 0 failed/cancelled/timed_out. Merged `gh pr merge 705 --squash --match-head-commit 4ca126d307de162bc0e8536f6b211c5c74cd9c22 --body ""` with Clinic squash title carrying `[skip ci]`; `%B` on `origin/main` verified single clean line. Branch and PR title had no skip token so full PR CI ran.
- Numbers before and after (MEASURED `npm run test:unit -w apps/web`):
  - Test files: **99** before (97 node + 2 render) -> **101** after (98 node + 3 render), +2 new files, **0 removed**.
  - Tests: node `510 tests / 507 pass / 3 skipped` before -> `516 tests / 513 pass / 3 skipped` after; render `18 pass` -> `24 pass`. Combined **525 passed + 3 skipped (528 total)** before -> **537 passed + 3 skipped (540 total)** after, **+12 passed, 0 removed, 0 new skipped, 0 failed**, exit 0 both runs.
  - Red-first: the 2 new test files before implementation ran **12 tests: 10 failed / 2 passed** (6/6 node tests red; 4/6 render tests red; the 2 pre-change green tests were the existing flag-OFF and NOT_INTEGRATED negative-path guards). After implementation 12/12 pass.
  - axe: **0 violations on 24/24 renders** (states = 5 Clinic tabs `overview, recoveries, holds, statements, support` — Clinic page has **5 tabs**, not 8 — on fixture snapshot + same 5 tabs on default NOT_INTEGRATED snapshot + flag-OFF + open confirmation dialog = 8 states x `en, ar` = 24). Mechanism: **`@axe-core/playwright` (`AxeBuilder`) with `@playwright/test` `chromium`** — both already declared in `apps/web/package.json`, **0 new dependencies**. Chosen because `apps/web` `test:unit` has no jsdom and CI runs `test:unit` before `playwright install chromium`. Harness bundled the real React component via esbuild into headless Chromium with **built production CSS + kit tokens/styles** and ran **full `wcag2a`/`wcag2aa` including `color-contrast`**: verified 3 consecutive runs all green, then strict trap-movement variant also green. Harness ran locally as MEASURED acceptance evidence (unit tests inside `test:unit` cover pure keyboard/focus/disabled/nav/flag logic without needing a browser on CI).
  - Mutations: **9 distinct non-equivalent mutants killed** covering all 6 required classes (drop focus return to trigger, drop dialog Tab trap advance, break `dir="ltr"` money span, drop flag-OFF branch, make disabled action enabled, drop nav gate) plus Escape ignored and clamp-instead-of-wrap and drop-saved picker variants. Byte-exact sha256 restore verified after every mutant. Disclosed transparency note: deleting only our extra focus-return `.focus()` line was equivalent in Chromium because native `<dialog>.close()` already restores opener focus — replaced with non-equivalent wrong-target override and pure picker mutants, both killed.
  - Other gates: `npm run typecheck -w apps/web` exit 0; `npx eslint` on all 7 touched files with `--max-warnings 0` exit 0; `npm run build -w apps/web` exit 0 including `check-csp.mjs` CSP pass.
- Scope and behaviour: 5 Clinic tabs journey verified in real Chromium with `page.keyboard` (arrows across all 5 + wrap, one roving tab stop, Tab into panel, typing reference, dialog Tab/Shift+Tab both advancing and staying inside, Escape closing with zero submit and focus back on trigger, keyboard Cancel returning focus). RTL `ar` container `dir="rtl"` and all money spans and reference elements have both attribute `dir="ltr"` and computed CSS `direction: ltr`. Negative paths kept: unvalidated draft disables action + shows translated reason; flag OFF neutral state with `/pay` link and zero alert/error/forms/tables; default `NOT_INTEGRATED` shows banner + `/pay` link and no balances. Added confirmation `Dialog` around dispute/appeal submit (Confirm runs existing port functions; Cancel/Escape never call API); `router.tsx` and `lazy-pages.ts` untouched; string catalogue keys still 83 (0 new strings).
- Entry link on `/pay`: `/pay` page had no link to `/pay/provider-recovery` (verified by grep). Added `<ProviderPayRecoveryEntryContainer />` (2-line mount on `PayPage.tsx`) rendered inside existing route `<NavGate tab="revenue" orTab="admin">` and checking identical `showNavItem` revenue/admin predicate (returns `null` when hidden rather than redirecting) and same `pay.provider_balance_views_v1` flag (absent ON, OFF hidden). Unit tests prove hidden for nav denied and flag OFF and shown when allowed.

implemented: BUILT
tested: FIXTURE_TESTED
merged: MERGED
deployed: NO

- Device, manual screen reader and TEST environment: UNVERIFIED. Evidence labels used: BUILT, FIXTURE_TESTED, MERGED, UNVERIFIED.

[creative-tools] considered: 21st-dev, ui8, horizonx, uberdesigner, spline, ui8-forge; used: none of the six (reused existing `@kiorly/ui-components/react` kit and host `PayPage`/`NavGate`/`showNavItem` per write-once rule); skipped all six because keyboard/axe/dialog hardening on an existing internal screen adds no new visual language, 3D or prototype surface; calls/credits: 0 calls, 0 quota, 0 credits/spend; private lookup cache not accessed.

- Claims row released: all 7 K4 paths removed from `kimi` row in the claim push for K5. Worktree and branch removed: worktree `kimi-pay-recovery-web-hardening` removed non-force after deleting `node_modules` and `dist` (`worktrees.jsonl` REMOVED/released); local branch ref deleted; merged remote branch `kimi/pay-recovery-web-hardening` deleted after confirming PR state MERGED. Free disk after K4 cleanup measured 153 GiB (`df -g /`).

Checkpoint: repo mshall/kiorly-clinic | branch kimi/pay-recovery-web-hardening merged and deleted; active next branch kimi/smart-forms-adopt in business-mobile | merge SHA ac296a38d4ceebd2345bab5e2fa7a513197e350d | next action open and merge W585-K5 PR on exact-head green, then K6 translation review pack.
