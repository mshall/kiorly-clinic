<!-- STATUS_BLOCK v1 -->
Agent: Claude kiorex-purge | Updated: 2026-12-18T13:00Z | Overall: 8% (Phase 0 and plan done; Wave 1a slug PRs open, CI running)
DONE (merged/deployed/verified): - none yet (Phase 0 inventory and PLAN BUILT, static, private findings; nothing merged)
IN PROGRESS: - Wave 1a: 7 PRs open (docs links to the renamed GitHub slug only, no code): dental #44, radiology #39, lab #36, pharmacy #46, account #106, business-mobile #20, contracts #20; next: merge each on green CI, then Wave 1b (editorial pass: prose where the old name meant the marketplace needs a semantic rewrite, not a word swap) and Wave 2 package scopes (announce in mailbox first)
PENDING: - founder decisions (migrations exclusion D-1, dated evidence D-2, kx- prefix F-1, kiorex.com registrar F-2, alert mailbox F-3, ml-eval repo F-4, repo descriptions and secrets F-5, bundle ids F-6); waves 2-6 after those and after in-flight PRs merge
BLOCKED: - marketplace, Clinic and workspace edits wait for open PRs (#341 #343 #344 #345 #347 #348; #322 #324 #325 #326; #320); Clinic runtime/DB waves wait for the deploy hold; tofu apply, secret writes, deletions need an admin session and the founder's yes
<!-- /STATUS_BLOCK -->
# kiorex purge progress

Scope, counts and plan are private (not in this public repo): `_private-findings/kiorex-purge/INVENTORY.md` and `PLAN.md` on the founder machine. Evidence labels only. Nothing here is DEPLOYED or VERIFIED.

| id | item | status |
|---|---|---|
| KXP-P0 | Inventory of all repos and the AWS TEST footprint, classified A/B/C/D | BUILT (static git grep and read-only AWS CLI; running host and device state UNVERIFIED) |
| KXP-P1 | Plan with waves, additive cutover steps, rollbacks, founder list | BUILT |
| KXP-W1a | Docs link slug PRs (7 repos; the other 6 leaf repos have no prose-only hits left, their remaining hits are identifiers for Waves 2-5) | PRs OPEN, CI pending, not merged |
