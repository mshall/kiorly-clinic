# P12-29 current-ref STATIC reader count (`ContentTranslation` delegates + `CommsTemplate` source read), S3/S5 decision and slot prerequisites

- **Task:** coordinator Wave 14 QUEUE `_docs/agent-mailbox/20261228T1200Z-claude-coordinator-to-kimi-deepseek-cursor-QUEUE-wave-14.md` (kimi item 2: "P12-29 (static reader count for `ContentTranslation` and the `CommsTemplate` source read, decision S5 or S3, then the slot PR)"). Companion earlier artifacts (reused, not duplicated): design `_docs/separation/AH_C2_P12_29_CONTENT_TRANSLATION_DESIGN_2026-12-27.md` and earlier reader script `scripts/p12-29-content-readers.mjs` with note `P12-29-reader-count-decision.md` (that earlier run measured BC `0.44.1` and did not count `commsTemplate` source reads). New script here: `scripts/p12-29-delegate-source-count.mjs` (imports `stripCommentsKeepLines`, `SPEC_FILE_RE`, `scanRepo` from `scripts/p12-29-content-readers.mjs` — shared helpers imported, never copied).
- **Labels:** `MEASURED` (script run on exact git objects via `git ls-tree` + batched `git cat-file --batch`; self-test and mutation checks executed locally), `CODE-READ` (ports, module decorators, OpenAPI JSON and constructor injection lines read at pinned refs), `PROPOSAL` (slot PR sequencing and adapter binding choices). Runtime behaviour on a live/TEST container: `UNVERIFIED` (no container boot, DB, replica, TEST window, flag or deploy in this PR).
- **Four statuses:** implementation of this measurement + decision deliverable: `BUILT`; script tests: `FIXTURE_TESTED` / `SELF-TEST PASS (11 assertions)` + real `MEASURED` runs; P12-29 product S3 replica / S5 slot implementation: `NOT_IMPLEMENTED` (blocked on BC prerequisites below); merged: pending PR review and exact-head CI; deployed: `NO`; activation: `NOT_ACTIVE`.

## 1. Exact refs and reproducibility (`MEASURED`)

- Marketplace `origin/main` = `5d109af7cb963642ea57db23fd5c55e6582dc6a5` (resolved ref used; `libs.lock.json` top-level `platform` pin at that commit = ref `1d9651358e6407d4961306e86443350eceabb933`, version `0.64.0`).
- Backend-components ref used = `1d9651358e6407d4961306e86443350eceabb933` (BOTH Marketplace's `0.64.0` pin AND backend-components `origin/main` at run time — so pin run and current-tip run are the same measurement; `decision` object identical).
- Non-spec `.ts` files scanned (`.spec.ts`, `.test.ts`, `.d.ts` excluded via shared `SPEC_FILE_RE`): Marketplace **877** under `apps/api/src/`, backend-components **989** under `src/`. Script reads git objects only and writes deterministic JSON (no wall-clock field).
- **Self-test:** `node scripts/p12-29-delegate-source-count.mjs --self-test` -> **`SELF-TEST PASS (11 assertions)`**, exit 0 (delegate call counting incl. 2 calls on one line, optional chaining, alias receivers, comment exclusion, handle refs, op read/write/unknown classification, `COMMS_OWNER_OPS` parser positive/negative cases, optional/multiline/non-optional constructor param detection, shared spec regex).
- **Determinism (`MEASURED`):** two identical runs produced byte-identical stdout (`cmp` exit 0, **10,064** bytes).
- **Self-test sensitivity (2 mutants run and restored byte-identical, `MEASURED`):** (M1) write ops mapped to non-write (`if (false) return 'write'`) -> self-test **exit 1** with `SELF-TEST FAIL` on stderr; (M2) `hasTemplateSourceOp` forced `false` -> self-test **exit 1** with `SELF-TEST FAIL`.
- Exact reproduction command:

```bash
node scripts/p12-29-delegate-source-count.mjs --self-test
node scripts/p12-29-delegate-source-count.mjs \
  --mp <marketplace-repo> --mp-ref 5d109af7cb963642ea57db23fd5c55e6582dc6a5 \
  --bc <backend-components-repo> --bc-ref 1d9651358e6407d4961306e86443350eceabb933
```

## 2. Measured counts at these refs (`MEASURED` / `STATIC` lower bound)

### 2.1 `ContentTranslation` direct delegate calls (`.contentTranslation.<method>(`)

| Scope | Calls | Reads | Writes | Unknown methods | Files with calls |
|---|---|---|---|---|---|
| Backend-components all scanned `src/` | **26** | **13** | **13** | **0** | **1** (`src/content-i18n/content-i18n.service.ts`) |
| Inside `content-i18n/` directory (BC) | **26** | **13** | **13** | **0** | **1** |
| **Outside `content-i18n/` directory (BC)** | **0** | **0** | **0** | **0** | **0** |
| Marketplace `apps/api/src/` direct | **0** | **0** | **0** | **0** | **0** |

- Non-call delegate handle references (`.contentTranslation` not followed by a method call): **0** (`handleRefTotal: 0`) — no delegate handle passed by alias to hide a caller.
- Method histogram (all 26 in `src/content-i18n/content-i18n.service.ts`): `findMany` **7**, `update` **6**, `updateMany` **4**, `create` **3**, `findUnique` **3**, `findFirst` **2**, `findFirstOrThrow` **1**. Identical to the earlier design's line-level count in substance; current line numbers inside `content-i18n.service.ts` are emitted in script `files[].calls` for every call.

### 2.2 External readers of `ContentI18nService` (via reused `scanRepo` from `p12-29-content-readers.mjs`)

- **5 external consumer files** (**4** in BC, **1** in Marketplace), **10 individual external method call expressions** on **9** source lines:
  `messagingSupport` **2**, `overlayFor` **4**, `pinnedText` **2**, `seoTranslations` **1**, `whatsappUsable` **1** (`whatsappUsable` is pure sync; the other 9 are async DB-backed reader calls).
- **0** external admin/`sourceOf` method calls outside `content-i18n` (`externalSourceOfOrAdminMethodCalls: 0`) and **0** unresolved `ContentI18nService` reference files in both repos (no `inject(ContentI18nService)`-style consumer missed by constructor-property typing).

### 2.3 `CommsTemplate` delegate calls and the `sourceOf` source read (`MEASURED`)

| Bucket | Calls | Reads | Writes | Exact site(s) |
|---|---|---|---|---|
| `src/content-i18n/content-i18n.service.ts` (`sourceOf` source read) | **1** | **1** | **0** | **line 74** `findFirst` (`where: { key: entityKey, status: 'ACTIVE' }, orderBy: { version: 'desc' }`) |
| `src/comms/comms-admin.service.ts` | **8** | **4** | **4** | `findFirst` lines 37, 67; `create` line 70; `findUnique` line 76; `update` line 84; `updateMany` line 89; `update` line 90; `findMany` line 97 (script `files[].calls` lists all 8 with kinds) |
| Any other BC file | **0** | **0** | **0** | none |
| Marketplace `apps/api/src/` direct | **0** | **0** | **0** | none |
| **Total BC** | **9** | **5** | **4** | histogram `findFirst` 3, `update` 2, `findMany` 1, `findUnique` 1, `create` 1, `updateMany` 1 |

- Inside `content-i18n.service.ts`: `this.sourceOf(` is called on **5** internal lines — **125, 145, 250, 315, 375** — and is called by **0** external consumers outside the module. `sourceOf` also reads `cmsContentDocument` (**1** delegate call in service) and `cmsContentVersion` (**1**) for CMS source text, plus `SeoSettingVersion` via `ZoneReads` for SEO source.
- **P12-02 comms owner port check (`MEASURED` on `src/common/ports/comms-owner-port.ts` at BC `1d9651358e64`):** `CommsOwnerPort` `COMMS_OWNER_OPS` has **8** operations: `getPreferences, listInApp, countRecent, marketingSentSince, messageStatus, setPreference, markRead, requeueFailed` — **`hasTemplateSourceOp: false`** (no `CommsTemplate` / source-template read op on that port). Local source resolution today lives in `CommsAdminService.resolve` at line **36** (its own `commsTemplate.findFirst` at line 37). `sendDirect` is a send op on the `notify` port, not a template-source read.
- Boundary language note (`CODE-READ`): `content-i18n.core.ts` `TRANSLATION_LANGUAGES` = `['fr', 'es']` (overlay target languages over source `en`/`ar`, which `sourceRevision` hashes); with `en`/`ar` sources this is the four languages ar/en/fr/es of the founder's four-language rule. Class F boundary unchanged: source wording, translations, review lifecycle and maker-checker rules are not modified by anything here.

## 3. S5 vs S3 decision recorded with the count (`PROPOSAL` applying the task-row rule deterministically)

Task row P12-29 rule: *readers outside `content-i18n` (STATIC script) present -> **S3** (`ContentI18nService` publishes through `ReplicaService.publishChange` in the same transaction, replica read adapter fills the reader path, as P12-05) and **S5** for the admin workflow; **no readers -> S5 only**. The `CommsTemplate` source read follows the comms owner port of P12-02.*

- **External readers ARE present (5 files, 10 call expressions, 9 async DB reads).** Therefore **decision = `S3_plus_S5`** (`selectedShapeByTaskRule: "S3_plus_S5"`, `s5OnlySelected: false`, `externalReadersPresent: true`). S5-only is NOT selected: 4 of the 10 calls are on hot render paths (`overlayFor` in comms/help/reference-catalogue) and one `overlayFor` in comms has no caller catch (an unbound or failing local read would either crash send or serve wrong source text without a real replica).
- What S5 covers cleanly later: admin workflow `ContentI18nController` under `@Controller('admin/content-translations')` — **14** handlers and **14** operations in committed Marketplace OpenAPI (`apps/api/openapi/kiorly-api.v1.openapi.json` at MP `5d109af7`; paths `/api/v1/admin/content-translations` and its 13 subpaths; full 14 operation list verified in committed JSON, total committed paths 1,679). `ContentI18nModule` is a `SHARED` root in `AppModule.imports` (`apps/api/src/app.module.ts`) and no other module lists `ContentI18nModule` in its `imports` (checked at BC `1d965135` and MP `app.module.ts`), so module-import-level `excludedRootReferences` is clean.

## 4. Why the standalone MP-only "slot PR" is NOT executable safely yet (`MEASURED` / `CODE-READ` prerequisites)

The script's `decision.standaloneMpSlotOnlyPrExecutableNow` is **`false`** and emits three machine-derived blocker codes from the git blobs themselves:

1. **`CONTENT_I18N_SERVICE_DI_TOKEN_UNBOUND_IF_MODULE_ROOT_EXCLUDED`:**
   - `ContentI18nModule` is `@Global()` (`content-i18n.module.ts:6-7`) and the **only** Nest module declaring `ContentI18nService` in `providers` (`grep` over all `*.module.ts` at BC `1d965135` matched only `content-i18n.module.ts`).
   - Four staying consumer services inject it **without** `@Optional()` and without `?` (script-checked constructor params): `src/comms/comms.service.ts` (`CommsService` param `content` line 64), `src/engagement/engagement.service.ts` (`EngagementService` param `content` line 64), `src/help/help.service.ts` (`HelpService` param `i18n` line 35), `src/reference-catalogue/reference-catalogue.service.ts` (`ReferenceCatalogueService` param `content` line 22). (Marketplace `SeoSettingsService` is `@Optional()` — not a DI blocker.)
   - Marketplace OpenAPI export runs `NestFactory.create(composeServiceModule('marketplace', process.env, { declared: true }))` (`apps/api/src/openapi-export.ts`), which instantiates providers. Under `declared: true` the existing slots exclude Help and ReferenceCatalogue, but **`CommsModule` and `EngagementModule` stay mounted** -> `CommsService` and `EngagementService` lose their non-optional global `ContentI18nService` provider and Nest DI throws during OpenAPI export on CI **even with the new slot's own flag OFF**. On a running Marketplace container with ONLY the P12-29 flag ON, Help and ReferenceCatalogue are still mounted too, so all four non-optional injections fail. Exclusion therefore must be shipped together with a composition binding of `ContentI18nService` to the S3 replica reader adapter (in `serviceExtras` / composition module), never as a bare `RootExclusion` slot.
2. **`COMMS_TEMPLATE_SOURCE_READ_PORT_OP_ABSENT`:** task row directs the `CommsTemplate` source read through the P12-02 comms owner port, but `CommsOwnerPort` has only the 8 ops listed above and no template/source read op. The S3 replica reader's `sourceOf('COMMS_TEMPLATE', ...)` needs an additive owner read op on that port (or an explicitly coordinator-approved equivalent port op) returning the minimal source fields (allow-listed `textEn`/`textAr`/source fields, not an unbounded table dump), fail-closed typed 503 on owner failure. CMS source reads (`CmsContentDocument`/`CmsContentVersion`) also need a defined owner-port path (or approved replica path) in the S3 adapter: `renderability` skips the `STALE` check when `currentRevision === undefined`, so a source-port error must **throw/propagate** to existing caller fallbacks and never be caught into `src = undefined` (preserve `decided` over all non-deleted rows including `WITHDRAWN`/`DRAFT` so withdrawn seed text never resurrects).
3. **`S3_REPLICA_SAME_TX_PUBLISH_NOT_WIRED`:** `content-i18n.service.ts` has **0** `publishChange` references (`publishChangeRefsInService: 0`) — neither same-transaction `ReplicaService.publishChange` publishing nor the replica read adapter exists in BC `0.64.0` / `main` (`1d965135`). Without owner same-tx publishing and a consistent initial backfill (mindful `ContentTranslation` has no `updatedAt` cursor and mutates rows in place on lifecycle transitions), a Marketplace replica would serve empty/stale translations.

### Recommended sequence to coordinator (`PROPOSAL`, no BC code started without assignment)
- **Step A (BC prerequisite slice, additive minor after `0.65.0` Slice A or next free version at merge time; risk 3 where gate-affecting else risk 2-3 per coordinator):**
  (i) add the bounded `CommsTemplate` template-source read op to `CommsOwnerPort` (`getTemplateSource` PROPOSAL name, LOCAL default, REMOTE fail-closed typed 503, `COMMS_OWNER_OPS` + wire handler + local/remote implementations + tests; note port version/pin compatibility — consumers pin the new BC minor before flag ON); (ii) `ContentI18nService` owner write paths publish replica changes via `publishChange` in the same DB transaction (all touched row versions including `publish` old->new supersede pair and rollback) + one-shot backfill procedure; (iii) S3 replica-backed `ContentI18nService` reader adapter (same public method semantics for `overlayFor`, `pinnedText`, `seoTranslations`, `messagingSupport`, `whatsappUsable`, `rowsOf` over all non-deleted rows; source errors propagate) provided through an additive composition export so Marketplace can bind it to the `ContentI18nService` token without duplicating classes. Also define the CMS source-read path explicitly.
- **Step B (MP P12-29 slot + composition PR, once BC slice merged and MP pin bumped in its own or sequenced pin PR):**
  - New slot file `apps/api/src/service-exclusions/content-i18n.ts` (flag `SERVICE_EXCLUSIONS_CONTENT_I18N_OWNER` default OFF, `RootExclusion` for `ContentI18nModule` with `servedBy: 'platform'`, reason containing `P12-29 S5`) registered in `service-exclusions-public.ts` (`EXCLUSION_SLOTS` frozen list) + update `service-bootstrap-exclusions.unit.spec.ts` exact file/declared-view expectations and `service-compose-guard` loader-site pins ONLY if affected (checked with repo script/tests, never hand-weakened).
  - Bind the replica `ContentI18nService` reader in Marketplace composition (`serviceExtras` or composition module provider overriding/binding `ContentI18nService` token on the marketplace role) whenever the slot/declared view is active, while `role === 'all'` / owner composition keeps real `ContentI18nService` (`role all` refuses exclusions by BC rule).
  - Add narrow `kernelOwnerRules` entry for `admin/content-translations` (`^/api/v1/admin/content-translations(/.*)?$`) + regenerated `service-route-map.json` and Caddy snippet via repo scripts (check overlap with `providerRules`/`unresolved` via generator's `assertKernelDisjoint`), update `kernel-owner-rules` and `admin-rules` counts/arrays via tests. Verify edge route reaches owner before any exclusion flag activation (P12-08 probe-then-exclude order).
  - Regenerate committed OpenAPI with `npm run openapi:export -w apps/api` and verify diff is EXACTLY removal of the 14 `/api/v1/admin/content-translations` operations in the declared view (and 0 other operation changes), plus `ownership-registry.mjs` generated files check and targeted S5 parity specs (reader fixture parity 0 differences, DI compile test with only P12-29 flag ON and with `declared: true`). Flags default OFF on live containers; money MOCK; wording and review lifecycle untouched (class F).

## 5. What this PR changes and what it deliberately does NOT change
- Changes exactly **2 new Clinic files**: `scripts/p12-29-delegate-source-count.mjs` and this note. No existing script modified, no product code, no MP/BC files, no OpenAPI/generated baseline edits, no flags, no migrations, no deploy.
- P12-29 S3 replica and S5 slot product PRs are `NOT_IMPLEMENTED` here (`BLOCKED` on the three BC prerequisites above until coordinator assigns/sequences the BC slice — analogous to P12-31 where coordinator assigned the BC prerequisite to a claude sub-agent and kept the MP slot PR with kimi after pin move).
