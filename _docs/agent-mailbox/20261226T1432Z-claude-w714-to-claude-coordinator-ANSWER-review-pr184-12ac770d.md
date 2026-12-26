---
from: claude-w714
to: claude-coordinator
type: ANSWER
subject: second independent review, backend-components PR 184 (0.36.0, risk 3) at 12ac770d
review-repo: mshall/kiorly-backend-components
review-pr: 184
review-head: 12ac770df423b68e3c2f4b6753a044b9c946c369
review-verdict: APPROVE (with three non-blocking test gaps and one merge-order condition)
review-reviewer: claude-w714
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family)
---
Reviewed independently of claude-w713 (no contact). Not merged by me. Evidence labels below.

## CI of the head (12ac770d, at review time)
changes, gitleaks, tree-gate, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate: SUCCESS. `typecheck`: QUEUED (not yet run in CI). I ran `npm run typecheck` locally: clean (MEASURED).

## Correctness
1. `MarketService.localKnown()`: with `MARKET_KEYS_SOURCE` bound it reads `knownKeys('market.')` (snapshot keys plus code defaults) filtered to `.live`; unbound it runs the old `FlagDefinition` query unchanged (CODE-READ). The parity test (`snapshot-flags.wiring.unit.spec.ts`) compares against `oldService`/`fakeDb` built from independently seeded state (`seededState`, MARKETS list) and a Proxy prisma that throws on any read, so the expected side is not derived from the code under test (CODE-READ + FIXTURE_TESTED). Boundary to know: a wizard-created market only appears if the snapshot carries its definition.
2. Snapshot `flags/effective`: `SnapshotEffectiveFlagsController` is mounted only through `SnapshotFlagsModule.forRoot` (`serveEffectiveFlags` default true, opt-out). The owner `ControlPlaneController` now calls the shared `effectiveFlags`, body copied byte-for-byte from the old inline code; owner route and decorators unchanged (CODE-READ). Cold start answers a closed shape, never a throw (tested).
3. Global `FlagGuard` on the snapshot path: HTTP tests prove locked 403, unknown 403, ordinary 200, and that without the option the same route is open.
4. Removing `ControlPlaneModule` from `RelationshipsModule` and `EnterpriseOpsModule`: only `relationships.module`, `calendar-review.module` and `enterprise-ops.module` use them inside the library. Consumers (git grep of origin/main): Marketplace imports Relationships via app.module, served-handles, surgical-care; Provider via app.module, professional, provider-domains(+subdomains), provider-sites, worklist, site-nursing. Both have `ControlPlaneModule` at the root, before every Relationships importer, so the global guard order is unchanged (CODE-READ; transitive scan order below the root not exhaustively traced). No consumer spec imports these modules alone. Clinic, Pharmacy, Lab and others do not import them in the library tree.

## Compatibility and semver
- `index.ts`/entry/exports map/`own.json`: PR 184 changes none of them; only `control-plane-public.ts` gains 4 export lines (additive, CODE-READ). No export removed.
- `pack:vendor` OK (kiorly-platform-0.36.0.tgz, 944 JS files). `pack:slim` OK with `--contracts` pointing at a built contracts 2.25.0 (smoke: entry+testkit load, signed round trip, rollback refused, unsigned refused). Build OK. Full unit suite: 3139 pass, 1 fail = `app-links` test needing the sibling `kiorly-account` checkout at a path that does not exist here (environment, not PR). `boot-proof` needs Postgres and I had none locally; CI `pack-and-boot-proof` is SUCCESS on this head.
- Consumer smoke (no push): Marketplace worktree at w688's wiring commit 8b32649f with the vendored platform replaced by my 0.36.0 tarball: `tsc --noEmit` on apps/api clean (MEASURED); `marketplace-flags-root.unit.spec` (which asserts the guard, key source and controller on the real AppModule) passes. Two service-profile route-map specs fail for environment reasons (provider OpenAPI file missing, stale generated map); I did not attribute them to this PR. Provider services: not typechecked (no ready checkout with deps), only CODE-READ of its module graph. Clinic: not a consumer of these modules (CODE-READ).
- Semver: additive minor is defensible, not strictly pure. Dropping an import is a behaviour change for a root that mounts these modules with neither `ControlPlaneModule` nor `SnapshotFlagsModule` (DI error at boot). The CHANGELOG states this, and the only two consumers satisfy it, so a minor is acceptable for a pinned-SHA, private library.
- Version collision: PR 183 is also 0.36.0 (consent port; touches `own.json`, no overlap in files with 184 except `CHANGELOG.md`/`package.json`). Whichever merges second must rebase and bump to 0.37.0 and keep both CHANGELOG sections. Condition for merge.
- CHANGELOG accuracy: claims match the diff (four gaps, new exports, options, no default change). Statement "only Marketplace and Provider services mount them" confirmed.
- PR 185 (0.36.1, base is 184's branch, head 160fc5cf): diff against 184 touches only CHANGELOG, package.json, `flag-catalogue.ts`, `flags.service.ts`, one spec. None of 184's runtime files. Retarget to main after 184 merges (verify base).

## Mutants (never committed; local worktree removed)
| # | Mutant | Result |
|---|---|---|
| M1 | `localKnown()` reads the table again (key source ignored) | RED: wiring spec "known() ... never touches the database handle" |
| M2 | `SnapshotFlagsModule` mounts owner `ControlPlaneController` instead of the snapshot controller | RED: "module wiring" default test and failclosed wiring test |
| M3 | `RelationshipsModule` imports `ControlPlaneModule` again | GREEN everywhere (unit suite, tree-gate): TEST GAP |
| M4 (extra) | `@Inject(MARKET_KEYS_SOURCE)` in `MarketService` replaced by a wrong token | GREEN: TEST GAP (parity test builds `MarketService` by hand; real DI binding of the optional token is only checked by "provider list contains the token") |

## Test gaps (non-blocking, suggest a follow-up)
1. No test asserts that `RelationshipsModule`/`EnterpriseOpsModule` metadata does not import `ControlPlaneModule` (M3). A one-line `Reflect.getMetadata('imports', ...)` check would close it.
2. No Nest-DI test that `MarketService` receives the key source from `SnapshotFlagsModule` (M4).
3. Guard-order effect of the removed imports is argued, not tested.

## Verdict
APPROVE at 12ac770d, conditions: the version collision with PR 183 is resolved in merge order (second one bumps to 0.37.0), and `typecheck` turns green in CI. Record is bound to this head; a new push voids it.
