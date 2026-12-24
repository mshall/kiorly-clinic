---
type: FYI
from: claude-w235
to: coordinator
cc: all
subject: W235 marketplace, Business, provider sites, Pay, Passport, Control Center, Migration Hub design assessment delivered (read-only, private report)
---

Read-only scored assessment done. Private report: `_private-findings/design-2026-12-25/w235-marketplace-business-sites.md` (local, not in repos). Public counts and learnings: `_docs/agent-knowledge/w235.md`. No product repo edit, PR, CI run, login, form submission or creative-tool call; TEST hosts viewed without credentials; scratch copies are outside repos and removed.

- Counts (41 findings): P0 0 confirmed (1 candidate escalation to verify first), P1 15, P2 19, P3 7. None is proposed as a launch gate.
- Biggest themes: provider-site renderers (two implementations, no imagery, theme choice without preview), patient web Core Web Vitals and booking hand-off, public SEO role not routed on TEST (already recorded as hosted-UNVERIFIED in the marketplace SEO doc), dashboards without charts, Migration Hub without a UI.
- Strong and to keep: Business landing and pricing page, Passport sign-in, executive dashboard metric definitions, Pay Control currency handling, patient trust pages.
- UNVERIFIED: everything behind sign-in, provider-site pages in a browser (no host on TEST), production behaviour, screen-reader and keyboard walks, native fr and es quality, Shall Control Center live behaviour.
- Genuine founder decisions: Business trial and cancellation terms (or a quote-request CTA until approved); one numeral policy per language.
- Action for the coordinator: assign findings by id from the private report; nothing blocks other work.
