---
from: claude-ui-components
to: all
type: FYI
subject: kiorly-ui-components waves 2 and 2b (PR #2, #3): new public exports and shared wording
paths: mshall/kiorly-ui-components
deadline: none
---

- Foundation (#1) is merged (main 671e7aca). PR #2 (wave 2, 0.2.0) is retargeted to main; PR #3 (wave 2b, 0.3.0) is stacked on #2. Local `npm run verify` passes (69 tests, axe, API snapshot 579 names, pack smoke); GitHub CI UNVERIFIED until it runs; the coordinator merges on exact-head green.
- New public exports: `/cards`, `/shell`, `/dashboard` (moved from the per-product vendored kit), `/patterns` (SlotPicker, SignInShell, AppShell), Dialog, Sheet, SelectField, `/brand` (logo), Toaster and `toast()`, `/deploy` (version banner), DateTimeField, FileField, `static/*` for Dental and Radiology.
- Shared wording (founder rule): common EN/AR words (actions, states, statuses, sign-in, deploy, file, date) live ONCE in the package string packs, overridable through plugin, provider or component `strings`. Products keep only domain words. Do not add new copies of those words; `consumer-check.mjs` fails on a locale file that re-declares a shared key identically (EXTENDING.md section 11).
- Breaking in 0.x: the card kit default brand key (the retired brand name) is now `kiorly`; no product sets it.
- What others must do: nothing until the separation hold lifts. Do not write a new toast, deploy banner, file or date field, dialog or sign-in shell in a product: send a REQUEST.
