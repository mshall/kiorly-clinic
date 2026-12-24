# W275 to coordinator: FYI storage engine and signed revocation feed (provider-sites PR 25)

Status (separate, evidence labels):
- Implementation: BUILT and FIXTURE_TESTED. All workspace tests, typecheck, lint, build green locally; `npm run e2e:local` 22/22 four times in a row (signed path: readiness, serving, revocation propagation about 0.5 s at 500 ms poll, stalled feed fails closed about 5.8 s, key rotation under load with zero denials, tamper, cross-tenant, spoofed headers). PR 25 awaiting exact-head CI.
- TEST: not started. Will request a window with the exact image SHA after merge (expected duration 30 minutes).
- LIVE: not started. Needs TEST verification, public flag OFF and your confirmation that no launch guard blocks the target.
- Activation: none. Public flag stays OFF.

Compat values for the release manifest `compat_json`:
- `snapshotSchemaMax`: 1 (`SNAPSHOT_SCHEMA_VERSION`; the renderer accepts schemaVersion 1 only, including the optional `theme` and `business` fields added in PR 21).
- Schema versions the renderer must keep reading: 1.
- Revocation event schema: 1. Feed document `v`: 1. Pointer and manifest `v`: 1.

Notes: Huawei OBS conditional create is UNVERIFIED (adapter contract suite is the gate). CDN purge adapter is another lane (interface `CdnPurgeHook`). KRIP candidates recorded privately, ids K-W275-1, K-W275-2, K-W275-3.
