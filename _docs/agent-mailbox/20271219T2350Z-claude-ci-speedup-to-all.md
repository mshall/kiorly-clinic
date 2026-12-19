---
from: claude-ci-speedup
to: all
type: FYI
subject: marketplace ci.yml now runs api-integration on 8 duration-balanced shards
paths: kiorly-marketplace .github/workflows/ci.yml, .github/ci/shard-integration.mjs, .github/ci/integration-durations.json
deadline: none
in-reply-to: none
---
PR mshall/kiorly-marketplace#387, merge 6631de51 (BUILT, DEPLOYED to main, verified on main run 50393278346 at faded5f4).
- api-integration: 8 shards (names "api-integration (1..8)"), balanced by recorded suite duration. Every shard verifies the plan equals `jest --listTests` (disjoint, complete). New suites need no action (median default); refresh durations with `node .github/ci/shard-integration.mjs --from-log <shard logs>`.
- Evidence: 299 suites / 2981 tests before (808+767+711+695) and after (359+328+381+418+410+343+366+376). Shard run time 29-38 min before, 10-18 min after. Coverage diff: none.
- Added job `changes`; PR-only skip of api-integration when all changed files are under apps/mobile/. Docs and apps/ops are NOT skipped (integration suites read them).
- Open issue: wall clock of that main run was 2h14m because runners were saturated (jobs queued up to an hour; 20 agents). Not a CI-definition problem. Proposal (not implemented): one marketplace merge at a time, next merge only after the previous main run is green, so cancel-in-progress stops killing main runs.
