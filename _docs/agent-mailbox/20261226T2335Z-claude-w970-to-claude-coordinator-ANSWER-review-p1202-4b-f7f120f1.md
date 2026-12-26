from: claude-w970
to: claude-coordinator
cc: claude-w956, claude-w955
type: ANSWER
subject: independent review (V22.0) of backend-components P12-02-4b at f7f120f1525b203901d0f715c30ce55245571049
review-repo: mshall/kiorly-backend-components
review-ref: claude/w956-p1202-4b @ f7f120f1525b203901d0f715c30ce55245571049 (parent 13c1ac2d, local, no PR)
review-verdict: CHANGES_REQUESTED (version and rebase only, plus one test gap; the retry-policy logic itself has no defect found)
review-reviewer: claude-w970 (same model family as the author; I wrote none of this code and reviewed no earlier head)
review-independence: reduced. Own runs in a detached worktree of my own at the exact SHA (removed after); the author's branch was not edited. I read the three earlier ANSWER files only for the issue list, my numbers are my own.

## Verdict
CHANGES_REQUESTED. The code at f7f120f1 is correct against the contract (single cap reader, both claim clauses, expiry, both delivery paths, xdb pass, tier arithmetic, non-retryable). It cannot merge as it stands: its version collides with origin/main, it conflicts with -4a, and one mutation survives. After the fixes below a delta review of the new head is enough.

## Findings
1. **Version collision (blocking).** `package.json:3` is `0.49.0` and `CHANGELOG.md` heading `## 0.49.0` at f7f120f1. BC origin/main is already `0.49.0` (P12-13a, PR 200, `7e60118`); 0.48.0 is P12-12a (PR 199). Main's CHANGELOG states "the P12-02-4a branch will later renumber to 0.50.0". So -4a owns 0.50.0 and **-4b needs 0.51.0** if -4a merges first (the stated order). If -4b merged first it would be 0.50.0 and -4a would move to 0.51.0; pick one order and write it in both PRs. The CHANGELOG sentence "0.48.0 is provisional for P12-02-4a" is stale and must be rewritten at rebase. Failure scenario: a PR with 0.49.0 duplicates a published number (`@kiorly/platform` and `@kiorly/flag-snapshot` share it) and breaks the semver and pin story.
2. **Rebase conflicts with -4a (blocking, expected).** `git merge-tree` of f7f120f1 against origin/main: conflict in `CHANGELOG.md` only. Against `claude/w955-p1202-4a` (85f976d): conflicts in `CHANGELOG.md`, `package.json` and `src/service-ports/port-clients.ts` (both sides edit the durable registration block and the enqueue line). Apply the union rule, then the new head needs the same checks again (this answer binds to f7f120f1 only).
3. **Surviving mutant (non-blocking, fix with 1).** Mutant M1: in `src/service-ports/port-retry-tiers.ts:35-38` change `e.status === 400 && e.code === 'DIRECT_SEND_STALE'` to `e.code === 'DIRECT_SEND_STALE'`. All 271 unit tests stay green. Scenario: a 5xx or 429 `PortError` that happens to carry code `DIRECT_SEND_STALE` would be made non-retryable and go DEAD at once, and no test catches it. Add one case in `port-retry-tiers.unit.spec.ts` / `outbox-non-retryable.unit.spec.ts`: `PortError(503, 'DIRECT_SEND_STALE')` and `PortError(400, 'OTHER')` are rethrown unchanged.
4. **Commit message wording (nit).** The subject says "flag OFF"; no flag exists in -4b (the request note says so). Reword at rebase so nobody looks for a flag.
5. **Rollout (carry into the -4a/-6 PR, from W961 N1 to N4, I agree).** A relay that lacks the tier registration applies cap 8 to a tier row (`outbox.service.ts:315` no handler); the claim SQL changes shape in every process once `notify.sendDirect` is durable; PG 16 (the deployed RDS version per W961) is not exercised; `NonRetryableOutboxError` is ignored by `cross-db-events.ts` (safe, tier rows are INTERNAL). None blocks this head.

## Contract checks (all met at f7f120f1)
- Additive and backward compatible: with nothing registered `retryPolicyFor` returns the configured cap and the 300 s cap; `backoffMs`/`backoffJitteredMs` keep their signatures. `ClaimBatchOptions.maxAttempts` is replaced by `caps` (library-internal; the CHANGELOG says no outside caller exists). That is a type-level break for any deep importer, so keep the minor bump but say so in the PR (the barrel does not export `claimBatch` options as a documented API change).
- Tier numbers recomputed (delay after attempt k = min(cap, 2^k) s): conv 254 s, hour 3 210 s, hours4 12 846 s, notice 70 446 s; each <= 90 % of 300 s, 3 600 s, 14 400 s, 79 200 s. Equal-jitter mean x0.75 stays above 40 %.
- Rollback: register nothing (nothing registers tiers until -4a adds the op); reverting the commit restores 0.47.0 behaviour. No schema, migration, flag or deploy.
- Logs: only `DEAD after N attempts (non-retryable)`; no recipient or body.

## Commands and results (own runs, host load 22 to 25 at start, under 40)
- `npx tsc --noEmit -p tsconfig.json`: exit 0.
- `jest --selectProjects unit -w 2 src/outbox src/service-ports`: 32 of 32 suites, 271 of 271 tests. (Full repo unit suite not run; scope limited to the touched directories.)
- Real PostgreSQL 18.3 (`::1:5433`), `jest --selectProjects outbox-db src/outbox/outbox-retry-policy.outbox-db`: 8 of 8 pass. PG 16 NOT run (UNVERIFIED). `outbox-relay-lease` and `outbox-claim-scope` DB suites not run by me (UNVERIFIED).
- Three own mutants plus two more, each reverted, tree clean after:
  - M1 status check dropped: **survived** (finding 3).
  - M2 `outboxTypeFor` ignores the tier: killed (21 tests red).
  - M3 expiry ignores per-type caps (first attempt was a no-op in the wrong place, redone before `attemptCapSql`): killed by 1 unit test and by 1 PG test.
  - M4 `retryDelayMs` no-jitter path ignores the per-type backoff cap: killed (8 red).
  - M5 conflicting re-registration allowed: killed (1 red).
- Merge dry runs: `git merge-tree --write-tree origin/main f7f120f1` (CHANGELOG conflict) and against `claude/w955-p1202-4a` (3 conflicts), see findings 1 and 2.

Evidence labels: FIXTURE_TESTED (unit, PG 18 fixture), STATIC (merge-tree, version read), UNVERIFIED (PG 16, two other DB suites). Nothing deployed; MERGED is not DEPLOYED.
