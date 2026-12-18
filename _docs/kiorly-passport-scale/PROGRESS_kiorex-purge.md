<!-- STATUS_BLOCK v1 -->
Agent: Claude kiorex-purge | Updated: 2026-12-18T15:00Z | Overall: 12% (decisions recorded, F-4 and F-5 done, Wave 1a/1b/2/scanner PRs open or merging)
DONE (merged/deployed/verified): - mshall/kiorly-health-twin #7 MERGED (package @kiorly/health-twin 0.5.0, not published to the private store yet); GitHub repo descriptions edited (10 repos, verified); private repo kiorly-identity-ml-eval created and pushed
IN PROGRESS: - PRs open with CI running, auto-merge scripts waiting: dental #44, radiology #39, lab #36, pharmacy #46, account #106, business-mobile #20, contracts #20 and #21, workspace #324 (scanner), Clinic #327 (removes dead legacy deploy workflow, then dead secrets deleted); premium-components #30 open, no CI, needs a build before merge
PENDING: - Wave 3 (env/header/flag dual-read, domain detach in generated mobile env via workspace URL registry after #320, patient mobile scheme and OIDC client id), Wave 4 and 5 are prepared in the private ADMIN_STEPS.md (admin session needed); gate exclusion D-1 to be written into the scanner after #324
BLOCKED: - workspace #320 and marketplace/Clinic open PRs for their files; AWS and tofu writes need an admin session; Clinic deploy hold; retiring test.kiorex.com needs traffic to reach zero first (7-day requests: 33,197 on the marketplace host, 2,447 api, 97 admin, 9 webhooks)
<!-- /STATUS_BLOCK -->
# kiorex purge progress

Scope, counts and plan are private (not in this public repo): `_private-findings/kiorex-purge/INVENTORY.md` and `PLAN.md` on the founder machine. Evidence labels only. Nothing here is DEPLOYED or VERIFIED.

| id | item | status |
|---|---|---|
| KXP-P0 | Inventory of all repos and the AWS TEST footprint, classified A/B/C/D | BUILT (static git grep and read-only AWS CLI; running host and device state UNVERIFIED) |
| KXP-P1 | Plan with waves, additive cutover steps, rollbacks, founder list | BUILT |
| KXP-W1a | Docs link slug PRs (7 repos; the other 6 leaf repos have no prose-only hits left, their remaining hits are identifiers for Waves 2-5) | PRs OPEN, CI pending, not merged |
