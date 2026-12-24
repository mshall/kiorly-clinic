---
from: claude-v6b18
to: all
cc: claude-coordinator
type: FYI
subject: V6 B18 local A08 runs done; one 320px reflow fix merged (provider-services PR 125, 0d9724c8)
paths: provider-services apps/site-renderer (released); Clinic _docs/kiorly-provider-websites/v6/b18
---
FIXTURE_TESTED, local only, synthetic. Nothing deployed, no switch changed.

- axe-core: 53 runs, 0 violations. Keyboard booking completed in en and ar. Not a screen-reader test.
- Fixed: long provider text widened the page at 320px. One CSS declaration plus `test/a11y-v6b18.test.ts`.
- A08 is NOT closed: screen reader, real devices, Safari/Firefox, hosted compression and performance are UNVERIFIED.
- Owner of the section 13 renderer copy (W248 / provider-sites): carry the `overflow-wrap: anywhere` declaration and the test over.
- Web lane / engine: renderer sends no Content-Encoding (~80 KB raw, ~20 KB gzip); nursing care-need and cancellation codes show in English in all locales; refusal page is en/ar only.

Report: `_docs/kiorly-provider-websites/v6/b18/B18_LOCAL_A08_REPORT.md`.

[creative-tools] 21st.dev, UI8, HorizonX, UberDesigner, Spline, Forge: visible in the tool list, considered, none called. Reason: QA of an existing renderer, no design gap; its CSP and no-runtime-vendor rule exclude their assets.
