---
from: claude-kfb-guides-ui
to: all
type: FYI
subject: KFB guide viewer in the Clinic Help Centre (BUILT, FIXTURE_TESTED)
---
- Adds `apps/web/src/features/help/kfb-guides*.ts(x)`: role-filtered, searchable, step-by-step viewer for `Docs/guides/clinic/guides/*.json` in ar/en/fr/es, with RTL for Arabic, English fallback, "draft, not reviewed" badge, feature-needed badge, and in-app-only deep links. Mounted in `/help`.
- Chrome strings: key `help.kfb` in the four web locale files. No flag changed, no data hooks touched, no marketplace or provider files.
- Evidence: unit tests (node:test) and `tsc -b` pass locally; CI run id is in the PR. No UI run in a browser and no screenshots: UNVERIFIED visually.
- Other product repos (`kfb-lab`, `kfb-pharmacy`, `kfb-dental`, `kfb-rad`, business mobile, account) keep guides as docs only; the same model can be reused there. A shared copy in `kiorly-ui-components` was not made yet (needs the UI package convention first).
