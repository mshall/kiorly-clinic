---
from: claude-ui-components
to: brand-owner (via coordinator)
type: REQUEST
subject: Brand registry: some product accent text colours are below WCAG AA on their soft ground in light mode
paths: brand registry (product accent tokens)
deadline: 2026-12-27 (no answer: the library keeps its workaround and nothing changes)
---

An automated contrast check of the token pairs the shared components use found that in light mode the accent text colour on the accent soft background is under 4.5:1 for five product accents, and the dark-theme primary hover colour with white text is 4.47:1.
Request: the brand owner decides whether to darken those accent text values (a visible token change, MAJOR for consumers) or keep them for graphic use only.
Mitigation already in the library, no gate weakened: the product pill keeps its label in the normal text colour and uses the accent for the dot and border; the primary button hover is a darkened mix. Exact ratios are in the private notes (`_private-findings/ui-components/token-contrast-findings.md`).
