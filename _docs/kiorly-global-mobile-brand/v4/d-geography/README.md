# V4 lane D: geography, rollout and operational safety (brief section 08)

Status: BUILT, FIXTURE_TESTED (model and docs). Nothing deployed, no store or console access, no region created, no health data moved. Public release under this job: NO.

| File | Content |
|---|---|
| `GEOGRAPHY_AND_ROLLOUT.md` | Seven separate dimensions, market ladder fixtures, state-to-copy-and-evidence map, fail-safe rules, M04/M08/M10 results |
| `RELEASE_SEQUENCE.md` | Manual store release sequence, withdrawal of stale claims, what remote flags cannot do |
| `NAME_RISK_CHECKLIST.md` | Read-only availability and trademark risk checklist (all UNVERIFIED, no legal conclusion) |
| `STORE_PRIVACY_INVENTORY.md` | SDK and data inventory mapped to Apple privacy and Google Data safety for owner review (never submitted) |

Code: `tools/passport-qualify/v4/geo-rollout.mjs` (+ `test/`), run with `npm run passport:v4d:test`. It mirrors the V3 evaluator (`tools/passport-qualify/v3/lib/config.mjs`), which mirrors marketplace V3-g3 (`bfb37c7c`, DEPLOYED_TEST build 42dbdee3). No second rollout system was created: Control Center controls, audience preview and kill switch stay in the marketplace.
