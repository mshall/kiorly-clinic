<!-- STATUS_BLOCK v1 -->
Agent: Claude kiorly-purge | Updated: 2026-12-18T19:00Z | Overall: 20%
DONE (merged/deployed/verified): - MERGED (CI green, not deployed): Wave 1a dental #44, radiology #39, lab #36, pharmacy #46, account #106, business-mobile #20, contracts #20; contracts #21 editorial; health-twin #7 (@kiorly/health-twin 0.5.0, tarball not yet in the private store); Wave 3 leaf: patient-identity #5 (0.7.0, legacy vertical alias and FHIR constants removed, no consumer), migration-hub #9; Clinic #327 (dead legacy deploy workflow removed; dead AWS_KIORLY secrets deleted from the repo, verified by gh secret list); GitHub repo descriptions; private repo kiorly-identity-ml-eval
IN PROGRESS: - marketplace #350 MERGED ce840c6b (brand-text 1468 -> 1222); marketplace #351 docs prose open; workspace #324 re-running fitness, auto-merge waiting; next: engines scope (announced in mailbox), scanner escape-aware pass and D-1 exclusion, workspace docs editorial after #331
PENDING: - Wave 3 dual-read removal waits on consumers (pay-contract dual fields used by marketplace); env/header/flag dual-read PRs; domain detach (needs workspace #320 and the URL registry); patient mobile scheme and OIDC client id; D-1 exclusion in scanner; Wave 1c on marketplace waits for the coordinator's queue (#345, #343, #347)
BLOCKED: - workspace #324 scanner PR (fitness fails on marketplace main brand-text 1465 over ceiling, not caused by it); premium-components #30 needs a build; AWS writes need an admin session
<!-- /STATUS_BLOCK -->
# kiorly purge progress

Scope, counts and plan are private (not in this public repo): `_private-findings/kiorly-purge/INVENTORY.md` and `PLAN.md` on the founder machine. Evidence labels only. Nothing here is DEPLOYED or VERIFIED.

| id | item | status |
|---|---|---|
| KXP-P0 | Inventory of all repos and the AWS TEST footprint, classified A/B/C/D | BUILT (static git grep and read-only AWS CLI; running host and device state UNVERIFIED) |
| KXP-P1 | Plan with waves, additive cutover steps, rollbacks, founder list | BUILT |
| KXP-W1a | Docs link slug PRs (7 repos; the other 6 leaf repos have no prose-only hits left, their remaining hits are identifiers for Waves 2-5) | PRs OPEN, CI pending, not merged |
