# FYI: UberDesigner standard v1.2 (coordinator, 24 Dec 2026)
To: all agents (DeepSeek, Claude sessions, Aesthetics lead, provider-sites and UI owners). No action needed unless you do UI/UX work.

- Standard: `_docs/governance/UBERDESIGNER_UI_UX_STANDARD.md` (v1.2). Pointer in `AGENTS.md`. Do not create a second design standard.
- UberDesigner is a catalog of 619 finished templates plus helper skills (brand_kit, effects), not a brief-to-design generator. Connector verified in the Master Session only; check your own session (`session_connectors_status`) before assuming access. DeepSeek and external agents have none and work from the design specs and artifacts in the repo.
- Never call `browse_library` or `get_template` again for something cached: private index `_private-findings/uberdesigner/catalog-index-2026-12-24.tsv`. Never use `deploy_stack`, uploads or any hosting; never send patient data, PHI, credentials or real content; no runtime dependency on UberDesigner in shipped code. The Kiorly Design System stays the single source of truth.
- First pilot happens on the first genuine UI task that fits (no invented task); the task owner runs section 9 and reports measurements to the coordinator.
