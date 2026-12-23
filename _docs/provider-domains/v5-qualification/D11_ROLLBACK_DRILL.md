# D11 local rollback drill (23 December 2026)

Label: **FIXTURE_TESTED** (local, service level, synthetic data). Hosted: **BLOCKED**.

Code: `apps/api/test/provider-d11-rollback-drill.int.spec.ts` in `kiorly-provider-services` (PR #58), run on base `78f1f0f1`.

## Setup

- Private Postgres 16 container on `127.0.0.1:55447`, removed afterwards. The test kit creates its own database.
- Node v24.15.0 (the repo asks for 26 or later).
- Real Postgres repositories for the registry, site revisions, slot claims and attribution. DNS, certificate references and the cache purger are stand-ins.

```bash
docker run -d --name claude-v5h-pg -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55447:5432 postgres:16
npm run setup
cd apps/api
KX_TEST_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:55447/postgres \
  NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' \
  npx jest --selectProjects integration --runInBand --forceExit provider-d11
docker rm -fv claude-v5h-pg
```

## Steps and results (test output)

| # | Step | Result |
|---|---|---|
| 01 | Baseline: revision 1 published, included host serves (version 2, wildcard certificate ref), booking `bk-1` | pass |
| 02 | Change: custom host made primary, revision 2 live, slug renamed (version 5) | pass |
| 03 | `bk-2` (custom host) and `bk-3` (Marketplace); 3 claims and 3 attributions snapshotted | pass |
| 04 | Rollback A: slug renamed back | pass |
| 05 | Rollback B: included host primary again | pass |
| 06 | Rollback C: custom host detached | pass |
| 07 | Rollback D: content rolled back to revision 1 (as revision 3); `bk-4` accepted while A to C ran | pass |
| 08 | Original host serves and is canonical | pass |
| 09 | Renamed host redirects temporarily to the original; detached custom host is refused | pass |
| 10 | Legacy link `/p/d11-drill` answers 302 to the original host | pass |
| 11 | Version 7 is new (never reused); 4 purges cover the site and the original, renamed and custom hosts | pass |
| 12 | Wildcard certificate ref on the included host; custom certificate ref kept on the detached row | pass |
| 13 | Live content equals revision 1 | pass |
| 14 | `bk-1` to `bk-3` rows unchanged, `bk-4` kept, double booking of the `bk-2` slot refused | pass |

Jest: 1 suite, 1 test passed. With the V5 integration suites: 6 suites, 28 tests passed. Unit: 82 suites, 1114 tests passed.

## Rollback order used

1. Rename the slug back.
2. Make the included host primary.
3. Detach the custom host.
4. Roll the content back to the last good revision.

## Not covered

- A "booking" here is the slot claim plus attribution row. No appointment, payment or ledger entry.
- No HTTP server, browser, CDN, DNS or certificate authority. The deployed `CachePurger` is still a no-op.
- Code and migration rollback, and switching the feature flags off, were not drilled.
- After detach, links on the custom domain stop working. Only the Kiorly links stay compatible.
- The printed-QR route was not drilled.
