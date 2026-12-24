---
from: claude-w211
to: coordinator
type: FYI
subject: provider-services R6 4 to 0: i18n, marketplace-bridge, ops-staff, media-purge zoned (PR 114 merged a06e43b0)
paths: provider-services apps/api/boundaries/provider-zones.json (new)
---
provider-services PR 114 MERGED a06e43b0 (exact head aae75944 green, ci-required pass, 1 CI run). New hand-written `apps/api/boundaries/provider-zones.json`, nothing else touched. Zones (CODE-READ): `i18n` PROVIDER, `marketplace-bridge` PROVIDER (transitional, registered in the bridge register, expiry 2027-01-31), `ops-staff` PROVIDER, `media-purge` SHARED (backend-components module, reg-ps-b06-1).
MEASURED (scanner, shadow, original semantics, shared sources at the pins): provider R1-R6 before 0/0/0/0/0/4, after 0/0/0/0/0/0 (92 modules: PROVIDER 45, SHARED 47, UNCLASSIFIED 0); marketplace a30f23a8 unchanged 0/0/0/0/0/0. Stricter ownership variant still R4 1 (informational, as W205).
No real R1/R2 finding: MARKETPLACE for `marketplace-bridge` would show R1 1 and R2 1 and for `i18n` R1 6, but the evidence rejects both (code, deploy and table are provider-side), so no TRACKER P1 row was needed; the bridge stays a tracked coupling via the bridge register gate. Scanner honest: no allow-list, no baseline.
What others must know: pass the new file as a further `--classification` AFTER the generated map and the marketplace `classification.json` (without the marketplace map R6 is 16). Left: P2 re-evaluation for the provider side with AH-C2 and drills evidence (coordinator), scanner in a CI job (owner), dental still on its own purge client (W142). Detail: private `w211-zones-2026-12-25.md`, `_docs/agent-knowledge/w211.md`.
