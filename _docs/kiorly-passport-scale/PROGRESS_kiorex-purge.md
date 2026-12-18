<!-- STATUS_BLOCK v1 -->
Agent: Claude kiorex-purge | Updated: 2026-12-18T16:00Z | Overall: 15% (Wave 1a merged, F-4/F-5 done)
DONE (merged/deployed/verified): - MERGED (squash, CI green, not deployed): Wave 1a link PRs dental #44, radiology #39, lab #36, pharmacy #46, account #106, business-mobile #20, contracts #20; health-twin #7 (@kiorly/health-twin 0.5.0, tarball not yet published to the private store); GitHub repo descriptions edited; private repo kiorly-identity-ml-eval created
IN PROGRESS: - contracts #21 (editorial, merged main into branch, CI running, auto-merge script waiting); Clinic #327 (removes dead legacy deploy workflow, then dead AWS_KIOREX secrets deleted; CI running)
PENDING: - Wave 3 dual-read renames, domain detach (needs workspace #320 first), patient mobile scheme and OIDC client id, D-1 exclusion in scanner
BLOCKED: - workspace #324 scanner PR: fitness check fails because marketplace main drifted to 1,465 brand-text hits over its ceiling (not caused by #324; needs marketplace brand-text reduction in Wave 1c, no ceiling raise); premium-components #30 needs a build; marketplace and Clinic open PRs; AWS writes need an admin session
<!-- /STATUS_BLOCK -->
# kiorex purge progress

Scope, counts and plan are private (not in this public repo): `_private-findings/kiorex-purge/INVENTORY.md` and `PLAN.md` on the founder machine. Evidence labels only. Nothing here is DEPLOYED or VERIFIED.

| id | item | status |
|---|---|---|
| KXP-P0 | Inventory of all repos and the AWS TEST footprint, classified A/B/C/D | BUILT (static git grep and read-only AWS CLI; running host and device state UNVERIFIED) |
| KXP-P1 | Plan with waves, additive cutover steps, rollbacks, founder list | BUILT |
| KXP-W1a | Docs link slug PRs (7 repos; the other 6 leaf repos have no prose-only hits left, their remaining hits are identifiers for Waves 2-5) | PRs OPEN, CI pending, not merged |
