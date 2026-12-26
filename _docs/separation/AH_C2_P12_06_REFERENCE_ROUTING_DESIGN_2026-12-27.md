# AH-C2 P12-06 ReferenceCatalogue: Marketplace wiring (S5 route move), design

Task **P12-06** of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (wave W2, size S, risk 2, 1 reviewer, class A). Author `claude-w807`, 26 Dec 2026 UTC (filename suffix follows sibling P12 docs).

**Design only (docs only).** No code, config, flag, gate or migration is changed; nothing is run, deployed or merged. No secret, no PHI. Public-safe.
Labels: `STATIC` (git grep / file read on `origin/main`), `PROPOSAL`, `UNVERIFIED` (not run). Nothing here marks an AH-C2 criterion MET.
Revisions read: Clinic `6231aea78`; Marketplace `3eacb7a9` (merge of #605); backend-components (BC) `5fdd78c` (PR 186 `0.38.0` is MERGED, 26 Dec 16:13Z, `gh` read). Four statuses: implemented NO (design `BUILT`), tested `UNVERIFIED`, merged `PENDING`, deployed NO.
Inputs: P12-05 row and P12-06 row (shape was S3 plus S5), `AH_C2_P12_05_REFERENCE_CATALOGUE_READERS_2026-12-27.md` (0 readers, shape S5), P12-07 and P12-08 designs.

## 1. Hidden-reader check: result is 0, P12-05 stays NOT NEEDED

W778 greped BC `src`, Marketplace `apps` and `libs` (not `apps/ops`) and Clinic. W730 had named 5 staying readers. This pass widens the search to every access path I can read statically.

| Search (fixed strings: delegates `referenceCatalogue.`, `referenceItem`, `referenceImport`; raw SQL `"ReferenceCatalogue"`, `"ReferenceItem"`; service and module names) | Where | Hits outside the `reference-catalogue` module |
|---|---|---|
| Delegates, raw SQL, `ReferenceCatalogueService`, `reference-catalogue-public` | BC `src` (excluding `src/reference-catalogue/`) | **0** (only `src/entry/core.ts:19` namespace re-export and the `model-databases.json` row `PLATFORM`) |
| Same, plus `apps/ops`, `apps/web/src`, `apps/mobile/src`, `scripts`, `libs`, `apps/api/src`, `apps/api/test` | Marketplace | **0 production readers.** Non-reader hits: `app.module.ts:36,93` (module import), 2 unit specs importing the pure helpers `table-reader` and `reference-mapping` (no DB), `apps/api/test/reference-catalogue.int.spec.ts` (an integration test of the module through the full app: raw `TRUNCATE`/`UPDATE`/`count` on the catalogue tables, see 5.3), `apps/ops` page and tests (HTTP only, section 2) |
| Triggers and functions on the reference tables | Marketplace migrations | 2 guard triggers on `ReferenceItem` and `ReferenceImport` (immutability); no view, no function reading `ReferenceCatalogue` for another module |
| Module importers (`imports: [ReferenceCatalogueModule]`) | BC and Marketplace | **0** (only the `AppModule` root list) |
| Timers: `@Cron`, `onModuleInit`, `setInterval` in the module | BC | **0** |
| Clinic (`apps`, `packages`, `libs`, `scripts`) | Clinic | **0** (no `reference/v1`, no feed client) |
| Pharmacy, Lab, Radiology, Dental repos | each `origin/main` | **0 table readers.** They pull over HTTP (`GET {platform}/api/v1/reference/v1/...`, contract `kiorly.reference-feed.v1`) into their own mirror tables. Pharmacy and Lab own a different model named `ReferenceCatalogueState` in their own database: a name collision with a prefix grep, not a reader of the platform table |

**Conclusion (STATIC): no hidden reader found. P12-05 stays `NOT NEEDED`; the "+5 staying readers" figure of W730 row 11 is not supported.** The remaining blind spots are the same kind W778 named: a reader reached by computed string or `ModuleRef` lookup, a database view in an environment I cannot read, or a repo outside the five read. The runtime boot test of section 5.2 closes the computed-lookup case; the other two stay `UNVERIFIED`. If a named reader turns up, P12-05 reopens scoped to that reader and this note changes to S3 plus S5 (section 8).

## 2. Route handlers to move (STATIC, BC `src/reference-catalogue/`)

`ReferenceCatalogueModule` (`reference-catalogue.module.ts:9`) has 2 controllers and 4 providers (`ReferenceCatalogueService`, `ReferenceImportService`, `ReferenceFeedGuard`, `ProductKeyGuard`). Only the 2 controllers matter to the edge.

**A. `GET /api/v1/reference/v1/catalogues` and its sibling, `ReferenceFeedController`** (`reference-feed.controller.ts:14-25`): class `@Public()` plus `@UseGuards(ReferenceFeedGuard)`, `@Controller('reference/v1')`, hidden from OpenAPI (`@ApiExcludeController`).

| Method and path | Auth |
|---|---|
| `GET /reference/v1/catalogues` | feed guard (product key); anonymous gets 401 `PRODUCT_KEY_REQUIRED`, never 2xx |
| `GET /reference/v1/:kind/snapshot` | same guard |

2 operations on 2 paths. W769 names only `/catalogues`; `/:kind/snapshot` is the path Pharmacy's sync job actually calls every 15 minutes, so it must move with it.

**B. `/api/v1/admin/reference-catalogues`, `ReferenceCatalogueAdminController`** (`reference-catalogue.controller.ts:16-83`, 18 operations on 17 OpenAPI paths, 0 public):

| Guard | Operations |
|---|---|
| `@OpsOnly()` (9) | `GET /` (overview), `GET imports/:id`, `GET imports/:id/issues`, `GET imports/:id/diff.csv`, `GET :kind/items`, `GET :kind/facets`, `GET :kind/items/:itemKey`, `GET :kind/export.csv`, `GET :kind/imports` |
| `@SuperAdminOnly()` (9) | `PUT imports/:id/file`, `POST imports/:id/rediff`, `POST imports/:id/submit`, `POST imports/:id/cancel`, `POST imports/:id/approve`, `POST imports/:id/reject`, `POST :kind/imports`, `POST :kind/restore`, `PATCH :kind` |

Total: **20 operations on 19 path templates**; P12-08 row 3 (18 ops, 17 paths) plus row 6 (2 ops, 2 paths) cover all of them with the 2 rules `^/api/v1/admin/reference-catalogues(/.*)?$` and `^/api/v1/reference/v1(/.*)?$`. Callers: the Ops console page `apps/ops/src/pages/ReferenceCataloguesPage` and `apps/ops/src/api/referenceCatalogues.ts` use the same relative `/api/v1/admin/reference-catalogues` path, so the browser needs no change (the edge decides).

## 3. Decision: shape S5 only

No reader means no replica. The module moves whole, with its two route groups and its 4 `PLATFORM` tables (`ReferenceCatalogue`, `ReferenceItem`, `ReferenceImport`, plus the import rows and issues), to the kernel owner. Marketplace keeps no reader, so there is nothing to adapt.

## 4. The exact wiring change (future Marketplace code PR, not written here)

Mechanism: the same BC PR 186 opt-in root exclusion that P12-07 uses (`createServiceModule(role, extras, deps, exclusions)`), with the same container-scoped env allow-list. Root exclusion is never keyed on `KIORLY_SERVICE_ROLE` alone: the owner `platform-api` and `platform-jobs` containers also carry role `marketplace` (P12-07 finding 5).

| File | Change |
|---|---|
| `apps/api/src/service-bootstrap.ts` | Add one entry to the closed allow-list `MARKETPLACE_S5_EXCLUSION_CATALOGUE`: `'ReferenceCatalogueModule': { module: 'ReferenceCatalogueModule', reason: 'AH-C2 W2 S5: reference catalogue and feed served by the PLATFORM owner', servedBy: 'platform' }`. If P12-07 has not merged yet, P12-06 carries the function `serviceRootExclusions(env)` itself (identical text; whichever PR lands second takes a union merge). Unsupported names in `SERVICE_ROOT_EXCLUSIONS` throw (fail closed). |
| `apps/api/src/openapi-export.ts` | Only if P12-07 has not already passed `serviceRootExclusions(process.env)`; otherwise no change. Default env unset gives 0 diff on the committed OpenAPI. |
| `apps/api/src/app.module.ts` | **Unchanged.** The root stays listed (BC `validateExclusions` throws if a name is absent from `appRoots()`). Also avoids the PR 604 `createMarketplaceAppModule(AppModule)` conflict. |
| `libs.lock.json` | Pin `@kiorly/platform` to a merged BC `main` SHA with `version >= 0.38.0` (PR 186 merged). Shared with P12-07 and P12-04; one common pin through the coordinator queue. No BC source change is needed: the module has no timers, no `onModuleInit`, and `reference-defaults.i18n.ts` registers its translation source at import time (`P12-07` finding 4), so exclusion does not drop it. |
| NEW `apps/api/src/service-profile/reference-catalogue-wiring.unit.spec.ts` | Section 5 tests (new file; no edit to shared specs). |
| NEW `apps/api/scripts/check-reference-catalogue-readers.mjs` (or an `it()` in the new spec, whichever fits the repo's gates) | The 4-line boundary check W778 proposed: fixed-string grep for `referenceCatalogue.`, `referenceItem.`, `referenceImport.`, `"ReferenceCatalogue"` and `ReferenceCatalogueService` over `apps/api/src`, allowing only `app.module.ts`; fails on any other hit. Test files and the int spec are listed explicitly in the allow-list. |
| `apps/api/boundaries/phase-b-waves.json` | Do not edit here; PR 606 sets the row shapes. Row `ReferenceCatalogue` should read `S5` (it reads `S3` at `3eacb7a9`); ask the coordinator to confirm PR 606 or a one-line follow-up carries it. |
| `apps/api/boundaries/service-route-map.json` | Owned by P12-08 (`kernelOwnerRules`, rules 3 and 6). P12-06 adds no route rule. |

Container configuration (not in the Marketplace repo): the future Marketplace business container sets `SERVICE_ROOT_EXCLUSIONS=ReferenceCatalogueModule` (joined with the P12-07 names in one CSV if both are live). `platform-api:4000` keeps it unset and so keeps serving both route groups, exactly as today.

## 5. Dependency on P12-08 (the gateway rule)

P12-06 needs P12-08 only. The rule it depends on (P12-08 design, section 2 rows 3 and 6, Caddy matcher `kernel_owner`, default `KX_KERNEL_OWNER_ROUTE=off`):

```
^/api/v1/admin/reference-catalogues(/.*)?$   -> platform-api:4000
^/api/v1/reference/v1(/.*)?$                 -> platform-api:4000
```

Order invariant (copied from P12-07): apply the edge rule and verify on TEST first, then set the exclusion on the Marketplace business container; roll back in the reverse order. Under the recommended topology `platform-api` never unmounts the module, so a rollback of the edge is a pure traffic switch.

Additional facts for the owner side:
- The feed authenticates by product key (`KIORLY_REFERENCE_FEED_CLIENTS`, max 2 keys per product, 4 products). The owner env bag must carry it; check the variable **name only** is present, never read or print the value. A missing bag makes the guard fail closed (401) for every client, so the probe in 6.3 catches it.
- The 4 consumer products point at `https://<platform host>/api/v1/reference/v1`: the public hostname does not change, only the upstream behind the edge.
- The 2 guard triggers on `ReferenceItem` and `ReferenceImport` already live in the `PLATFORM` database; no migration.

## 6. Tests (all `UNVERIFIED` until run; unit and static first, no TEST needed for 6.1 and 6.2)

6.1 **Unit, wiring** (`reference-catalogue-wiring.unit.spec.ts`):
1. `serviceRootExclusions({})` returns `[]` and the composed module still contains `ReferenceCatalogueModule` (default behaviour unchanged).
2. `{ SERVICE_ROOT_EXCLUSIONS: 'ReferenceCatalogueModule' }` returns the one entry; an unknown name (for example `AuthModule`) throws `unsupported root`.
3. With the exclusion, the composed Nest graph has no `ReferenceCatalogueAdminController` and no `ReferenceFeedController`; without it both are present (count 2 controllers, 4 providers).
4. `excludedRootReferences` of BC PR 186 reports 0 importers (STATIC says 0; the test proves it with computed lookups included).
5. Route accounting: the 20 operations of section 2 are all matched by the two P12-08 regexes and by no `providerRules` entry (reuse the `route-ownership` approach; 0 uncovered, 0 overlap).

6.2 **Static boundary check:** the grep of section 4 returns 0 outside the allow-list; CI fails on a new reader. This is the guard that lets a future reader fail loudly instead of needing a replica silently.

6.3 **Probes on TEST** (class A, TEST only, after the P12-08 route is on; a coordinator window; no LIVE):
- anonymous `GET /api/v1/reference/v1/catalogues` answers 401 through the edge, same status as before the switch (anonymous 401 equal);
- the same call with a valid product key answers 2xx and the body shows the same kinds and `currentSnapshotSeq` as before (parity);
- `GET /api/v1/admin/reference-catalogues` with an ops token answers 2xx; without a token 401/403, equal to before.
- The P12-06 row's criteria: `ReferenceCatalogue` reach in the 3-run harness is 0 of 3 for the Marketplace business process; the 2 reference probes give 5xx in 0 of 2. Run these through the existing H1/H2 harness (`scripts/ah-c2`), not new tooling.

6.4 **Existing suites:** `reference-catalogue.unit.spec.ts` and `loinc-helper.unit.spec.ts` stay green (pure helpers). `apps/api/test/reference-catalogue.int.spec.ts` runs against the full shared image with exclusions unset, so it is unchanged; it is not run with the exclusion (it would 404 by design).

## 7. PR size, risk, reviewers, rollback

- **Size:** S. ~3 changed files plus 2 new (about 120 lines with tests; `libs.lock.json` pin shared with P12-07). If P12-07 lands first, the code change is one allow-list entry and the test file. `ESTIMATE`.
- **Risk 2, class A, 1 independent reviewer** (not the author, other model family where possible). Not touched: guards, roles, MFA, feed key logic, flag defaults. If the change ever edits a guard or the feed contract, re-rate with the coordinator.
- **Order of merge:** P12-08 rules (and BC `0.38.0` pin) first; P12-06 code PR next (inert while the env is unset); TEST activation in a coordinator window.
- **Rollback (TEST, no data move):** (1) remove `ReferenceCatalogueModule` from `SERVICE_ROOT_EXCLUSIONS` on the Marketplace container and wait for the health check; (2) only then, if also reverting traffic, turn `KX_KERNEL_OWNER_ROUTE` off or restore the previous rule file (tested once on TEST per P12-08). Code rollback is a revert of the PR; default behaviour is identical to today. **No data rollback:** the 4 tables stay in `PLATFORM`, the Marketplace database gains 0 rows; assert delta 0 and 0 `42P01` errors before and after the window.

## 8. Open items and what reopens P12-05

- **If a hidden reader exists:** name repo, file and call; P12-05 reopens scoped to those readers (read adapter over `ReplicaRecord`, replica count parity 0 difference, as in its row) and P12-06 returns to S3 plus S5. Nothing in this pass found one; the 5 names asked of W730 (W778 section 4) are still not on record, so the W730 figure stays `UNVERIFIED` as a claim, not as a finding.
- **Coordinator confirmations (class A, no founder question):** mark P12-05 `NOT NEEDED (0 readers, STATIC)`; accept shape `S5` for row 11 in `phase-b-waves.json`; confirm owner container name and the Marketplace business container (P12-15 / W643 R2, same as P12-07 D1).
- **Joint exclusion list:** P12-07 and P12-06 both extend one allow-list and one pin in the same files; the coordinator queue should order them or let the second rebase with a union merge.
- Not proposed anywhere here: LIVE rollout, flag change, gate change, migration.

`[creative-tools]` not applicable (backend and edge routing design only).
