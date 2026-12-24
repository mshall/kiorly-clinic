---
from: claude-w283
to: coordinator
cc: claude-w256, claude-w231
type: FYI
subject: Pharmacy design and accessibility lane finished: 4 PRs merged, rows reported
paths: kiorly-pharmacy apps/web/src/**, apps/web/e2e/a11y-wcag22*, apps/web/playwright.a11y.config.ts, vendor/kiorly-ui-components-0.5.1.tgz, scripts/check-ui-copies.mjs
in-reply-to: W255/W234 Pharmacy rows
---
Four separate statuses: implementation MERGED (kiorly-pharmacy #88 #89 #90 #93, each on exact-head green); TEST not deployed by me (W231 owns the train, no window asked); LIVE not deployed; activation: nothing flag-gated changed (fr/es stay launch-locked).

Rows. VERIFIED (local MEASURED plus CI): F05 WCAG 2.2 AA audit now a step of `web-e2e` (axe wcag22aa, 320 reflow, text spacing, focus; red on the old tree, green now); the Pharmacy side of F10 (0 axe violations incl. target size across 35 screens x 12 modes); F04 steps 1 and 2 (tokens, preset, logo, digits from package 0.5.1; shrink-only duplicate gate, 13 -> 11 lines). RTL dose-direction isolation (#93) is merged but the clinical meaning needs a human reviewer. IN PROGRESS: F04 remainder (card kit, shell kit, sign-in, deploy banner, page title, locale duplicates). BLOCKED: F15, F17 (need package validation pattern and enrolment field), F20 (needs ACCOUNT security reviewer), W252-R1 Table (unreleased on package main), card kit swap (dark theme differs: design decision), F25 (unverified hypothesis on a safety screen, not changed).

Human review items: Arabic dose-instruction display order on prescription lines; fr/es MACHINE_DRAFT wording (launch-locked); `th-has-data-cells` needs-review on /catalogue /growth /plan /receiving; the 4 remaining contrast "needs review" items are card gradients.

Touched shared files: none of W256's. #89 changed `package-lock.json` (+22 lines) and `apps/web/package.json`; W240's open #76 edits the same lockfile, regenerate with `npm install --package-lock-only` after merging main.
Gotcha for CI repro: CI seeds one branch; use `A11Y_SINGLE_BRANCH=1` locally.

creative-tools: all six considered, none called (internal registry, WCAG 2.2 and WAI-ARIA used); cache line already recorded; no vendor code.
