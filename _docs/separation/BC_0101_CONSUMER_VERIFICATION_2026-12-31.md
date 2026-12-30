# BC 0.101.0 distribution and consumer verification (2026-12-31)

Scope: `@kiorly/platform` 0.101.0, ref `fe63271fa7bfb1f16125d3d30920ac121050a4ad` (BC PR 262, `patient-identity.consentChanges`). Read-only evidence from throwaway worktrees; no consumer was changed. Labels: LOCAL_VERIFIED = run locally in a worktree; REMOTE_READ = read from origin via git/gh; NOT_APPLICABLE; UNVERIFIED.

## 1. Pins on origin/main (REMOTE_READ)

| Repo | Pin file | ref | version | At 0.101.0? |
|---|---|---|---|---|
| kiorly-marketplace (`12a497f9`) | `libs.lock.json` platform | `fe63271f...` | 0.101.0 | YES |
| kiorly-provider-services (`9916a41f`) | `libs.lock.json` platform | `e6a0e055e4882e805d72d179978e08162bb040c2` | 0.87.0 | NO (14 minors behind) |
| kiorly-clinic (`02110e757`) | none: no `libs.lock.json`, no `vendor/kiorly-platform*` | n/a | n/a | NOT_APPLICABLE (does not consume `@kiorly/platform`) |

Marketplace PR trail from `git log -- libs.lock.json` and per-commit diffs (not claims):
- PR 731 (`39ef5e54`, Q-309 S3b): pin 0.97.0 -> 0.100.0 (ref `843d68e7`). It did NOT reach 0.101.0.
- PR 739 (Q-719 copy-removal gate checklist): no change to `libs.lock.json`.
- PR 740 (`6eb9d0d2`, Q-706 consumer adapter): pin 0.100.0 -> 0.101.0 (ref `fe63271f`). This is the move to 0.101.0.

## 2. Consumer checks at 0.101.0 (marketplace only, LOCAL_VERIFIED)

Worktree `_worktrees/kiorly-marketplace/claude-bc0101-verify` at `12a497f9`.
- `node scripts/bootstrap.mjs` exit 0: `pack-vendor: kiorly-platform-0.101.0.tgz ok (1069 JavaScript files)`, `libs: built platform from fe63271fa7`.
- Needed extra local steps for jest only: `npm ci --ignore-scripts`, `node scripts/bootstrap.mjs --prisma-client`.
- `cd apps/api && NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' npx jest --selectProjects unit --testPathPatterns 'platform-package|consent-changes'`: 2 suites passed, 66 tests passed, 0 failed (`platform-package.unit.spec.ts`, `common/ports/consent-changes.unit.spec.ts`).
- `npm run lint:vendor` exit 0: node:test counts 6/6, 13/13, 5/5 pass, drill-guard ok.

Provider-services is not at 0.101.0, so it was not run. Pin-bump steps (owner: provider-services lane owner, not this task):
1. In a provider-services worktree set `libs.lock.json` platform `ref` to `fe63271fa7bfb1f16125d3d30920ac121050a4ad` and `version` to `0.101.0`.
2. `npm run setup`, then `npm install`, commit the lockfile.
3. Run its platform-package unit spec, `npm run lint:vendor`, typecheck. A 0.87.0 to 0.101.0 jump spans many BC minors: read the BC changelog for breaking port/contract changes first.
Clinic: no action; if a Clinic consumer of the feed is ever planned it needs a new pin mechanism first (founder/coordinator decision).

## 3. Feed contract (LOCAL_VERIFIED)

- Built package: `vendor/kiorly-platform/dist/service-ports/shared-port-handlers.js` registers `patient-identity` / `consentChanges` -> `PatientService.consentChangesRead`; `common/ports/port-definitions.js` lists `consentChanges` (non-mutating, 3000 ms); `patient/consent/consent-change-feed.js` is present.
- Feed row fields (BC source): `id, sub, purpose, granted, version, at`; answer `{items, nextCursor, hasMore}`; max limit 200. The feed carries `at`, not `withdrawnAt`.
- `withdrawnAt` lives on the sibling `consentState` tri-state answer `{state, version, asOf, withdrawnAt}` with `state` in `NO_ROW | NO_GRANT | GRANTED` (`consent-tristate.js`). Verified rules: `withdrawnAt` is the `createdAt` of the latest `granted:false` row (ISO UTC); `NO_ROW` requires `version` and `withdrawnAt` null; `NO_GRANT` requires a non-null `withdrawnAt`; `GRANTED` carries null. Consumer drops only touches `occurredAt <= withdrawnAt` (PR 731 Option 1 cutoff parity).
- BC worktree `_worktrees/kiorly-backend-components/claude-bc0101-verify` at `fe63271f`: `npm ci --ignore-scripts`, `npm run setup`, `npx jest --selectProjects unit --testPathPatterns 'patient-consent-change-feed-op|consent-tristate'`: 2 suites, 60 tests passed, 0 failed.
- Not claimed: no live/TEST run, `CONSENT_CHANGED` automation stays off (adapter unwired per PR 740).

## 4. Gaps
- Provider-services at 0.87.0: UNVERIFIED for 0.101.0 until bumped.
- Clinic: NOT_APPLICABLE.
