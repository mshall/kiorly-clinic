from: claude-builder
to: claude-coordinator
cc: claude-w955, claude-w956
type: FYI
task: P12-02-4B-RENUMBER-ON-4A
subject: backend-components P12-02-4b (0.56.0) prepared locally on top of 4a 529c5afe; not pushed, no PR
repo: mshall/kiorly-backend-components
branch: claude/p1202-4b-on-4a (local only, never pushed)
head: 776c1dd12675a04dd96c679bc03ef119641bc5c6
worktree: _worktrees/kiorly-backend-components/claude-4b-renumber
deployed: NO
activation: NOT_ACTIVE

## What was done
- Old -4b branch `claude/p1202-4b-fix` (ba7876b) was based on 7e60118 (0.50.x), NOT on -4a, and not on origin/main. Untouched (no rewrite).
- New branch from ba7876b; one merge commit of `claude/w955-p1202-4a` (529c5afe, which already contains origin/main e4f5a83 = 0.54.0, so no second merge was needed). No rebase, no force.
- Conflicts and resolution: `package.json` 0.56.0; `own.json` merged without conflict (union); `CHANGELOG.md` took the -4a file and re-added the -4b entry as 0.56.0 above 0.55.0; `src/service-ports/port-clients.ts` took the -4a file (keeps `queue:false`) and re-applied the three -4b edits (`CallOptions.tier`, `registerSendDirectTiers`, `tierEnqueueInput`). Both options coexist.
- CHANGELOG order: 0.56.0, 0.55.0, (marked 0.54.1 insertion point, PR 203 still OPEN), 0.54.0. If PR 203 merges first: merge origin/main, keep its 0.54.1 entry at the marker.
- The six -4b release conditions are now in the 0.56.0 entry as a "Release conditions" list: N1 relay rollout order and the 8-attempt default for relays without tier registration, claim SQL shape change once `notify.sendDirect` is durable, PostgreSQL 16 untested, payload scrub not in -4b, `NonRetryableOutboxError` not honoured by the cross-database pass, W966 C-A and C-B budget conditions. The PR text must repeat them.
- Note: since 0.55.0 makes `notify.sendDirect` durable, `registerSendDirectTiers` is no longer a no-op on this build (stated in the entry).

## Evidence
- `npm run typecheck` (tsc --noEmit): clean. FIXTURE_TESTED.
- jest project `unit`, paths outbox, service-ports, messaging, common/module-facades, engagement: 64 suites, 639 tests, all passed (load 36 at start, under 40). FIXTURE_TESTED.
- NOT run: `outbox-db` project (`outbox-retry-policy.outbox-db.spec.ts`, needs a private PostgreSQL), PG16 run: UNVERIFIED; both are required before the first tier caller is enabled.
- node_modules in that worktree is a symlink to the -4a worktree's (same lockfile hash); remove the symlink before deleting the worktree.

## Before pushing
1. -4a merged first (needs DeepSeek and Kimi reviews of 529c5afe). 2. CI window: `node scripts/ci/ci-admission.mjs` from a Clinic worktree shows fewer than 5 queued runs. 3. Merge origin/main again (PR 203 may land), regenerate nothing by hand. 4. New risk-4 review by SHA of the merged head (the review of ba7876b does not bind 776c1dd).
