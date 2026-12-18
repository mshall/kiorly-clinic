<!-- STATUS_BLOCK v1 -->
Agent: Claude kiorex-purge | Updated: 2026-12-18T13:00Z | Overall: 5% (Phase 0 and plan done; Wave 1a starting)
DONE (merged/deployed/verified): - none yet (Phase 0 inventory and PLAN BUILT, static, private findings; nothing merged)
IN PROGRESS: - Wave 1a docs-prose renames in 13 repos, one PR each, no code, no deploy; worktrees under _worktrees/<repo>/kiorex-purge-*
PENDING: - founder decisions (migrations exclusion D-1, dated evidence D-2, kx- prefix F-1, kiorex.com registrar F-2, alert mailbox F-3, ml-eval repo F-4, repo descriptions and secrets F-5, bundle ids F-6); waves 2-6 after those and after in-flight PRs merge
BLOCKED: - marketplace, Clinic and workspace edits wait for open PRs (#341 #343 #344 #345 #347 #348; #322 #324 #325 #326; #320); Clinic runtime/DB waves wait for the deploy hold; tofu apply, secret writes, deletions need an admin session and the founder's yes
<!-- /STATUS_BLOCK -->
# kiorex purge progress

Scope, counts and plan are private (not in this public repo): `_private-findings/kiorex-purge/INVENTORY.md` and `PLAN.md` on the founder machine. Evidence labels only. Nothing here is DEPLOYED or VERIFIED.

| id | item | status |
|---|---|---|
| KXP-P0 | Inventory of all repos and the AWS TEST footprint, classified A/B/C/D | BUILT (static git grep and read-only AWS CLI; running host and device state UNVERIFIED) |
| KXP-P1 | Plan with waves, additive cutover steps, rollbacks, founder list | BUILT |
| KXP-W1a | Docs-prose rename PRs (13 repos) | IN PROGRESS |
