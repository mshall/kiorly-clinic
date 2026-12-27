# P12-29 template-source read op: which owner answers "what is the ACTIVE source text of this comms template", how the Marketplace asks, and what fails closed

- **Task:** coordinator row R2 (P12-29 build, backend-components prerequisite first), follow-up to the merged design `_docs/separation/AH_C2_P12_29_CONTENT_TRANSLATION_DESIGN_2026-12-27.md` (Clinic PR 805, `db42de3d`) and the count note `_docs/agent-onboarding/evidence/P12-29-source-reader-count-current.md`. Cursor wave 20 order (`20261228T1200Z-claude-coordinator-to-cursor-ORDER-wave-20-evidence-and-reprobe.md`) says probe groups 7 and 8 stay blocked on a backend-components (BC) `content-i18n` replica publish and asks for a P12-29 design row instead of waiting. This note is that row, narrowed to the one op the earlier design left open: the `CommsTemplate` source read (`hasTemplateSourceOp:false`, coordinator decision D2).
- **Author:** claude sub-agent. **Docs only. No code, migration, flag, workflow, route-map, pin or deployment change.** Wording, translation lifecycle, maker-checker and review gates (class F) are untouched by this note.
- **Four statuses:** implementation `NOT_IMPLEMENTED` (design only) | tested `UNVERIFIED` for all proposed new code (the red tests in section 9 are a list, none written or run) | merged `NO` | deployed `NO`, activation `NOT_ACTIVE`.
- **Refs read (`CODE-READ` unless marked):** BC `origin/main` `2b30d90f64a5159136009215b6288ea1f5e566e4`, `package.json` version `0.81.0`; Marketplace (MP) `origin/main` `5f749a1c`, `libs.lock.json` platform pin `ac1874168859d71aa7788048619ca4a177fe4a05` version `0.76.0`; Clinic base `cb166191f`. Anything that needs a running container, a database or a live edge is `UNVERIFIED` and listed in section 11.

## 1. Decision summary (one screen)

| Question | Answer |
|---|---|
| Who owns the data? | The platform owner. `CommsTemplate` is `"PLATFORM"` in BC `src/model-databases.json:49` (`CmsContentDocument` `:30`, `CmsContentVersion` `:31`). The Marketplace database will not hold it after Phase B. |
| What does the Marketplace need? | One bounded read: the ACTIVE row of one template key, five fields (`version`, `subjectEn`, `subjectAr`, `textEn`, `textAr`), so `ContentI18nService.sourceOf('COMMS_TEMPLATE', key, field)` can compute `sourceRevisionOf` and decide STALE. |
| Recommended option | **Option A: an additive, non-mutating owner read op `getActiveTemplateSource` on the existing `comms-owner` port** (LOCAL default, REMOTE typed 503 fail-closed, no local fallback), with a per-key read-through cache no longer than the existing `CONTENT_I18N_CACHE_MS` default of 10 s. |
| Rejected | B (replicated `CommsTemplate` read model): a second replicated table, a second same-transaction publish site and a backfill, for a read that is a handful of calls per message. C (static pin of the in-code source): fail-open on drift, see section 6. |
| What this op alone unblocks | Only the `COMMS_TEMPLATE` source half of the S3 reader adapter. It does **not** by itself unblock probe group 7, and it has nothing to do with group 8. Section 10 is explicit. |

## 2. Who owns the template-source data

- `CommsTemplate` rows: `PLATFORM` database (`MEASURED` lookup of `src/model-databases.json`). Writers are all in `src/comms/comms-admin.service.ts` (8 delegate calls: reads `findFirst` 37 and 67, `findUnique` 76, `findMany` 97; writes `create` 70, `update` 84 and 90, `updateMany` 89; per the count note section 2.3). The owner process keeps all of them. The new op adds **zero** writes.
- The read the Marketplace needs is exactly `ContentI18nService.sourceOf`, branch `COMMS_TEMPLATE` (`src/content-i18n/content-i18n.service.ts:74`): `commsTemplate.findFirst({ where: { key: entityKey, status: 'ACTIVE' }, orderBy: { version: 'desc' } })`. The row is merged with in-code metadata (`staticSource`: domain, kind, maxLength), so the **metadata never has to cross the wire**; only the five text/version fields do.
- `NOTIFY_TEMPLATE`, `REFERENCE_CATALOGUE` and `HELP_ARTICLE` sources are in-code (`registerContentSources`) and need no op. `CMS_DOCUMENT` and `SEO_SETTING` are separate branches (CMS source op is optional per the earlier design; SEO stays on `ZoneReads`). They are out of scope here and listed in section 12.
- The port family already exists: `comms-owner`, `callee: 'SHARED'`, 8 ops (`COMMS_OWNER_OPS` in `src/common/ports/comms-owner-port.ts`), owner-side `LocalCommsOwnerPort` built from `EngagementService` plus a `CommsOwnerStore`, caller-side `RemoteCommsOwnerPort` over `HttpPortTransport` (HMAC, nonce, per-op timeout, circuit breaker). BC PR 190 that introduced it is merged (the earlier design had it OPEN).

## 3. What read the Marketplace needs (fields, volume, freshness)

### 3.1 Call sites (`CODE-READ`)

| Reader | Site | Template-source need | Failure handling today |
|---|---|---|---|
| `CommsService.langFor` | `src/comms/comms.service.ts:103` `overlayFor('COMMS_TEMPLATE', tpl.key, ['text','subject'])` | `sourceOf` once per field (2 per `overlayFor`, same row) | no `catch` around `overlayFor`; callers: accept path line 174 (error reaches the HTTP caller), dispatch path line 259 (inside `tick`, whose per-communication `.catch` logs a warning, line 136) |
| `CommsService.langFor` | line 118 `pinnedText(... 'text' / 'subject' ...)` only when the published translation version moved on since the communication was pinned | `sourceOf` again per field | same |
| Admin routes (`ContentI18nController`, 14 routes: `preview`, `coverage`, `saveDraft`, ...) | `sourceOf` at lines 125, 145, 250, 315, 375 | owner only (S5: all 14 stay served by `platform-api`) | unchanged, local Prisma |

`NOTIFY_TEMPLATE` (engagement), `REFERENCE_CATALOGUE` and `HELP_ARTICLE` readers resolve from in-code sources and never reach the op. So the op has **one** production caller class: `CommsService.langFor` through `ContentI18nService`.

### 3.2 Volume (`MEASURED` from code shape; real traffic `UNVERIFIED`)

- Per rendered communication: 2 `sourceOf` calls on `overlayFor`, plus 2 more only when a pinned older translation is re-checked. Naively that is 2 to 4 op calls for one row. The op is keyed per template key and returns both fields, so one wire call can serve all of them: **target 1 wire call per key per cache window**, via per-key in-flight de-duplication plus the cache in section 7.4.
- Row size: five short strings and one integer. A template text is operations wording, not a patient record, and carries no address, no `sub`, no body of a sent message. (Whether any template source can contain an example with personal data is `UNVERIFIED`; section 11 U5 asks the reviewer to check the seed set.)
- Cardinality: the service comment says the entity row set is "small by construction (a few hundred)"; the count of built-in comms templates is `UNVERIFIED` (a grep for `purposes:` in `src/comms/comms-templates.ts` returns 3, so the registry is not a plain literal list; do not quote a template count).
- Production send rate on the Marketplace: `UNVERIFIED`, no metric was read. The cache makes the owner load independent of send rate.

### 3.3 Freshness requirement

- Today the owner caches `rowsOf` for `CONTENT_I18N_CACHE_MS` (default 10 000 ms, `content-i18n.service.ts:42`) but reads `sourceOf` **uncached** (a direct `findFirst`). So today's effective source freshness is "current row at read time" and translation freshness is "up to 10 s".
- Requirement chosen here: source staleness on the Marketplace must never exceed the **existing translation cache bound, 10 s**, i.e. the new cache TTL is `min(CONTENT_I18N_CACHE_MS, 10 000)` and never longer. A longer window would let the source text change on the owner while the Marketplace still judges a translation of the old text renderable.
- A source edit takes effect at the owner when ops activates a new `CommsTemplate` version; the owner then marks nothing by itself (staleness is computed at read time from the revision hash, `renderability` in `content-i18n.core.ts:58-60`), so **the only propagation path is this read**. That is why option C below is unsafe.

## 4. Why a plain "have the replica do it" is not enough

The earlier design (section 4.2, PR 805) already routes `COMMS_TEMPLATE` source through `comms-owner` and names the op `getActiveTemplateSource`. Reading the code for this note surfaced six constraints the op must satisfy that the earlier text did not pin:

1. **The port header says every call is subject scoped** (`sub` required, "no list-all and no cross-subject read", `comms-owner-port.ts` header and every `case` in `assertCommsOwnerCall`). A template source has no subject. The op needs an explicit, narrow exception to that rule, written into the header and pinned by a test that the other 8 ops still require `sub`. Do not add a dummy `sub`.
2. **`COMMS_OWNER_OPS` parity:** the handler registers every key of `COMMS_OWNER_OPS` (`comms-owner-port-handlers.ts`), and `PORT_DEFS['comms-owner'].ops` must list the same keys; the existing test "the operations table of the port equals PORT_DEFS" (`comms-owner-port.contract.unit.spec.ts:218`) is the guard. A new op that is added in only one place fails or, worse, is registered but unreachable (`PortServerController` answers 404 `PORT_NOT_SERVED` for an op missing from `PORT_DEFS`).
3. **`LocalCommsOwnerPort` is built from `EngagementService` and a `CommsOwnerStore`** (`local-comms-owner-port.ts`). It has no `CommsAdminService`. The LOCAL implementation therefore needs one new store method (`activeTemplate(key)`) over the owner's Prisma, not a call into `CommsAdminService.resolve`.
4. **`CommsAdminService.resolve(key)` (line 36) is a second template reader on the same table** and `CommsService` depends on it (`admin` constructor parameter) to obtain `tpl` before `langFor` runs. On a Marketplace container whose database no longer holds `CommsTemplate`, `resolve` has the same missing-relation problem. The op in this note does **not** cover it (it returns five fields, `resolve` needs `purposes`, `variables`, `required`). This is a P12-02 comms question, not P12-29; it is recorded as open question Q2 so that nobody believes the source op alone makes `CommsService` boot on the owned-only database.
5. **Marketplace has no `COMMS_OWNER_PORT` wiring at all today:** `grep` over `apps/api` at MP `5f749a1c` finds `comms-owner` only in `boundaries/` json and `scripts/ownership-registry-lib.mjs`, none in `apps/api/src`. The REMOTE module registration, `COMMS_OWNER_PORT_REMOTE=true`, `SEPARATION_PEER_SHARED_URL` and `SEPARATION_PORT_SECRET` (32+ characters) all have to be added before the op can be called.
6. **Failure semantic that matters most (`content-i18n.core.ts:60`):** `renderability` skips the STALE check when `currentRevision` is `undefined`. If a failed read were turned into "no source", a translation of changed legal or clinical wording could be shown. See section 7.

## 5. Options

| | A. Owner read port op (recommended) | B. Replicated read model | C. Static pin |
|---|---|---|---|
| Idea | Add `getActiveTemplateSource` to `comms-owner`; the Marketplace adapter calls it per key with a short cache. | Owner publishes every ACTIVE `CommsTemplate` change through `ReplicaService.publishChange` in the same transaction; Marketplace reads its own replica table. | Marketplace uses only the in-code `staticSource` (the generic seed shipped in the pinned BC version) and never reads ops-edited rows. |
| Freshness | Bounded by the cache TTL, at most 10 s. | Bounded by replication drain; needs a monotonic version and a readiness gate (same traps as `ContentTranslation`: in-place updates, backfill, drain-before-ready). | Frozen at the BC pin; moves only when the pin is bumped. |
| Failure mode | Owner down: typed 503, no answer invented. The cost is availability of template rendering while the owner is down. | Owner down: replica still answers, availability is best. Risk: a lagging or empty replica answers wrongly unless a readiness gate is built. | Never fails. That is the problem: it also never notices drift. |
| Writes touched on owner | none | `CommsAdminService` writes at lines 70, 84, 89, 90 (4 sites) gain `publishChange` in the same transaction; plus a new table, sequence and backfill (migration prefix needed from the coordinator, decision D3 of the earlier design). | none |
| New moving parts | 1 op, 1 store method, 1 adapter call, 1 cache | replica table + publisher + backfill + drain + readiness + measure collector | none |
| Safety verdict | Fail-closed by construction when the adapter throws on any non-answer. | Safe only with the full replica machinery; a second copy of the same hazard `ContentTranslation` already carries. | **Fail-open on drift:** after ops activates a new template version, the owner treats old translations as STALE (`sourceRevision` differs) but a Marketplace pinned to the old text still computes the old revision, so it keeps showing an old translation of text that has already changed. For legal or clinical wording that is the wrong direction. Rejected. |
| Effort | S (one op + tests; BC additive minor) | L | XS but unsafe |
| Rollback | Unset `COMMS_OWNER_PORT_REMOTE`; no data to undo. | Drop replica table; backfill state to undo. | n/a |

Why not B even though R2 names a replica for `ContentTranslation`: the same-transaction publish is justified there because the Marketplace **reads translation rows on every hot render** and the table is the data the admin workflow edits. The template source is a **single-row, key-addressed read of a few strings** that changes rarely. Replicating it buys availability under owner outage at the price of the largest correctness risk in the whole design. If the coordinator later requires rendering to survive a platform outage, B is the upgrade path and can be added behind the same adapter seam without changing the contract below (the adapter, not the caller, chooses the store).

## 6. Recommended option A: behaviour, fail-closed rules

Rules (each is a red test in section 9):

| # | Rule |
|---|---|
| F1 | Owner reachable and ACTIVE row exists: answer `{ key, version, subjectEn, subjectAr, textEn, textAr, asOf }`, exactly these keys (the handler projects; extra columns such as `purposes`, `variables`, `required`, `status`, `createdBy` never leave the owner). |
| F2 | Owner reachable and **no** ACTIVE row: answer `null`. This is a real answer ("source is the in-code generic seed or does not exist"), identical to today's `findFirst` returning `null`. `sourceOf` then falls back to `staticSource` exactly as it does now. |
| F3 | Owner **not** reachable (timeout, network, 5xx, 429, open circuit, unconfigured peer, malformed answer): the REMOTE client throws `CommsOwnerPortError(503, 'COMMS_OWNER_UNAVAILABLE')`. It never returns `null`, never a cached row older than the TTL, never the in-code seed. (`commsOwnerHttpError` already maps all of these; the new op must route through it.) |
| F4 | The Marketplace adapter lets that 503 **propagate** out of `sourceOf`/`overlayFor`/`pinnedText`. It must not `catch` it into `src = undefined`: that would disable the STALE check (`content-i18n.core.ts:60`). A static-grep test forbids a `catch` around the adapter's source call that returns `undefined` or the seed. |
| F5 | **No local fallback:** a Marketplace process with `COMMS_OWNER_PORT_REMOTE=true` must have zero `prisma.commsTemplate` calls on the source path. A spy test asserts 0 delegate calls after a forced 503. |
| F6 | Cache: per key, TTL `min(CONTENT_I18N_CACHE_MS, 10_000)` ms, in-flight de-duplication, **no stale-serve after expiry on failure** (an expired entry plus a failing owner is a 503, not the old value). Negative answers (`null`) are cached for the same TTL only. A cache never survives a process restart. |
| F7 | Mode flag: `COMMS_OWNER_PORT_REMOTE` already throws on any value other than empty, `true`, `false` (`commsOwnerPortMode`). Reuse it; do not add a second flag and do not use `isPortRemote` as a "strict" helper (the DeepSeek finding on BC PR 234: it is not strict). |
| F8 | Serving: the owner serves the op only where `SEPARATION_PORT_COMMS_OWNER_SERVE=true` **and** `SEPARATION_PORT_ALLOWED_CALLERS` is non-empty (boot refusal already exists in `CommsOwnerPortModule.register`, "F3c" in the existing spec). The new op inherits it; a test must show the op is among the ops that refuse when the allow-list is empty. |
| F9 | Wire format: reads, no idempotency key (`mutating: false`), no `Date` objects (the answer carries only strings and one integer; `asOf` is an ISO string as in the other answers), so no `encodeWire` question arises. A test asserts the answer survives `JSON.parse(JSON.stringify(x))` unchanged. |
| F10 | Caller impact: a 503 in `langFor` makes the accept path (line 174) fail to the HTTP caller and the dispatch path (line 259) fail inside `tick`'s catch. What state the communication is left in after the dispatch throw is `UNVERIFIED` (Q3); the design requires it to stay retryable, never FAILED, and never sent with an unreviewed or default wording. |

## 7. Contract shape (types and rules only, nothing implemented)

### 7.1 Port definition

```ts
// src/common/ports/comms-owner-port.ts  (additive; PROPOSAL)
export interface ActiveTemplateSourceQuery { key: string }   // exactly one key; no sub, no list, no prefix
export interface ActiveTemplateSourceView {
  key: string; version: number;
  subjectEn: string; subjectAr: string | null;   // nullability copied from the model once read (UNVERIFIED, Q4)
  textEn: string;    textAr: string | null;
}
export interface ActiveTemplateSourceAnswer { source: ActiveTemplateSourceView | null; asOf: string }

// CommsOwnerPort gains:  getActiveTemplateSource(q: ActiveTemplateSourceQuery): Promise<ActiveTemplateSourceAnswer>;
// COMMS_OWNER_OPS gains: getActiveTemplateSource: false      // not state-changing, no idempotency key
// PORT_DEFS['comms-owner'].ops gains: getActiveTemplateSource: { mutating: false, timeoutMs: 3000 }
```

- `{ source: null }` carries the F2 meaning; the 503 carries F3. Two different shapes so a caller can never confuse "no row" with "no answer".
- Validation (`assertCommsOwnerCall`, both sides of the wire): `q` is a plain object whose only key is `key`; `key` matches `^[A-Za-z0-9*][A-Za-z0-9:_.\-@*]{0,119}$` or the existing `SAFE_ID` if the real keys fit (UNVERIFIED which; real keys look like `clinic.otp`, from the `commsKeyCandidates` comment). **`sub`, `limit`, any extra key: 400 `COMMS_OWNER_BAD_INPUT`.** The exact-key rule is intentional: `sourceOf` queries by the exact `entityKey`, the `*.name` candidates apply only to the in-code seed lookup.
- Answer validation on the caller side (a validator, not a cast): `source` is `null` or an object with exactly the six answer keys, `version` a positive integer, the four texts strings (`Ar` nullable only if the model is), `asOf` an ISO string; anything else is 503 `COMMS_OWNER_UNAVAILABLE` with extra `reason: 'BAD_RESPONSE'`. (The DeepSeek review of BC PRs 234 and 235 asked for exactly this on every read op: "result validator", "closed projection".)
- Size bounds: each text at most the owner's existing template text limit (`UNVERIFIED`, Q4); the validator rejects an answer over a fixed cap (proposal 20 000 characters, same as the `html` `maxLength` in `cmsSource`) so a runaway row cannot be amplified through the cache.

### 7.2 Owner side

- `LocalCommsOwnerPort.getActiveTemplateSource(q)`: `assertCommsOwnerCall`, then `store.activeTemplate(q.key)`, then project to the six keys. `CommsOwnerStore` gains `activeTemplate(key): Promise<{ key; version; subjectEn; subjectAr; textEn; textAr } | null>`; `PrismaCommsOwnerStore` implements it with the **same** query as `sourceOf` (`key`, `status: 'ACTIVE'`, `orderBy version desc`, a `select` of those fields only, never `findFirst` without `select`). A parity test compares it with `ContentI18nService.sourceOf` on a fixture matrix (section 9 T3).
- Handler: `CommsOwnerPortHandlers` already iterates `COMMS_OWNER_OPS`, so the op is registered with no new handler code; the existing `NOT_LOCAL` 503 applies if the process does not own the tables.

### 7.3 Marketplace side (a later PR, not this note)

- A `TranslationSourceStore` implementation for the replica reader whose `COMMS_TEMPLATE` branch calls `COMMS_OWNER_PORT.getActiveTemplateSource` and builds the same `SourceItem` that `sourceOf` builds (`{ ...generic, entityKey, en, ar }`, subject vs text selection by `field`), and whose other branches throw typed `CONTENT_I18N_SOURCE_UNSUPPORTED_ON_REPLICA` only when called, per the earlier design 4.2.
- `CommsOwnerPortModule.register()` REMOTE in the Marketplace composition, behind the same slot flag that excludes `ContentI18nModule` (flag name `SERVICE_EXCLUSIONS_CONTENT_I18N_OWNER`, default OFF, per the P12-31 slot pattern the coordinator named). With the flag OFF nothing changes byte for byte.

### 7.4 Cache

A module-private `Map<key, { at, value }>` plus `Map<key, Promise>` for in-flight de-duplication, constructed with an injected clock (so the TTL test needs no sleeps). TTL from `CONTENT_I18N_CACHE_MS` capped at 10 000 ms. `invalidate()` clears it (the owner calls `invalidate` after writes today; the Marketplace has no such signal, which is why the TTL, not an event, is the freshness guarantee).

## 8. Version, claims and sequencing

- BC change is **additive, minor**: `comms-owner-port.ts`, `port-definitions.ts`, `local-comms-owner-port.ts`, `remote-comms-owner-port.ts`, a store file, tests, `CHANGELOG.md`, `package.json`. BC is at `0.81.0`; the version number is assigned by the merge queue at merge time (do not hard-code `0.82.0` in the design).
- Consumers must pin the new BC minor **before** turning the flag on, and the slot PR needs a pin that contains BC PR 186 (`RootExclusion`) as well. The MP pin today is `0.76.0` at `ac187416`.
- Order (PROPOSAL; each row independently mergeable, flags OFF):
  1. BC: this op (risk 2, additive).
  2. BC: `ContentI18nReplicaModule` pieces from the earlier design (pure read core, row-store seam, replica adapter, same-transaction publish, backfill, readiness) with the `COMMS_TEMPLATE` branch consuming op 1.
  3. MP: pin bump, REMOTE `CommsOwnerPortModule` wiring, `ContentI18nService` token bound to the adapter, the exclusion slot (flag default OFF).
  4. Workspace edge: `@kernel_owner_route` for `admin/content-translations`.
  Steps 2 to 4 are the earlier design's work and are unchanged by this note except that step 2 no longer has an open source-op question.
- Claims: before any build PR the implementer claims the BC paths above in the claims table and re-runs `claims-check`; the P12-30 and P12-31 BC work claim other `src/ops` and `src/audit-*` paths and does not overlap `src/comms-owner-port/**`.

## 9. Tests to write first (red-first list, none written yet)

Each test must fail today for the stated reason. "Today" = BC `2b30d90f`.

| # | Test (file) | Fails today because | Mutant that must also fail it |
|---|---|---|---|
| T1 | `COMMS_OWNER_OPS` contains `getActiveTemplateSource: false` and `PORT_DEFS['comms-owner'].ops` has the same key set with `mutating:false`; handler registers it (`comms-owner-port.contract.unit.spec.ts`, extends the existing parity test) | the op does not exist; `hasTemplateSourceOp:false` | op added to one table only |
| T2 | Validation: exactly `{ key }` accepted; `sub`, `limit`, extra keys, empty or oversize key, non-string key each 400 `COMMS_OWNER_BAD_INPUT` before any store call; the other 8 ops still require `sub` (header rule exception is narrow) | no such validation | validator accepts `sub`; validator drops the `sub`-required rule for all ops |
| T3 | Owner parity matrix: for fixtures (no row; one ACTIVE row; several versions with a higher DRAFT version; a higher INACTIVE version; `ar` null; key present only as `*.name` seed) the LOCAL op answer equals `ContentI18nService.sourceOf` per field, and `sourceRevisionOf` of both is equal | no store method, no op | store orders by `version asc`; store ignores `status` |
| T4 | Projection: answer keys are exactly the six plus `asOf`; a store row with `purposes`, `variables`, `required`, `status`, extra columns never appears | no projection | projection removed |
| T5 | F2 vs F3 distinctness: store returns `null` gives `{ source: null }`; store throws, transport timeout, 5xx, 429, open circuit, unconfigured peer, malformed answer (`{}`, string, missing key, `version: -1`, `textEn: 1`, over-cap text) each give a 503 `COMMS_OWNER_UNAVAILABLE` and **never** `{ source: null }` | no op | client maps failure to `null`; validator skipped |
| T6 | Adapter fail-closed: with a port that throws 503, `overlayFor('COMMS_TEMPLATE', k, ['text','subject'])` rejects with that 503 (it does not return an overlay built from `src = undefined`), and a previously `PUBLISHED` translation is **not** returned as renderable | no adapter | adapter catches into `undefined`; adapter falls back to `staticSource` |
| T7 | Staleness parity: owner activates a new `textEn` version; with the owner answering, a translation pinned to the old revision is `renderable:false, reason:'STALE'` on adapter and on the owner service alike; with the owner down, it is a 503 on the adapter, not renderable and not served | no adapter | cache TTL ignored (served after expiry); stale-serve on failure |
| T8 | Cache: TTL cap (`CONTENT_I18N_CACHE_MS` 60 000 is capped to 10 000; 0 disables), in-flight de-duplication (10 parallel calls on one key give 1 wire call), `null` cached for the TTL only, expiry plus failing owner is 503, restart clears (injected clock, no sleeps) | no cache | TTL uncapped; stale-serve on failure |
| T9 | No local fallback: with `COMMS_OWNER_PORT_REMOTE=true` and a forced 503, a spy on `prisma.commsTemplate` shows 0 calls; a static grep asserts the adapter file has no `commsTemplate` reference | no adapter | adapter reads local Prisma on error |
| T10 | Serve guards: op refuses with 404 `PORT_NOT_SERVED` when `SERVE` is off, 403 `CALLER_NOT_ALLOWED` for a caller off the list, and `register()` refuses to boot with SERVE on and an empty allow-list (op included in the existing F3c case) | op absent | allow-list check skipped for the new op |
| T11 | Wire: answer round-trips `JSON.parse(JSON.stringify(x))` equal; header idempotency key is not required; no `Date` in the answer | no op | answer carries a `Date` |
| T12 | Mode flag: `COMMS_OWNER_PORT_REMOTE` unset gives byte-identical LOCAL behaviour (existing tests unchanged); `ture` is a boot error | covered by existing test, kept as a regression | n/a |
| T13 | Nest DI (MP slice, later): with `ContentI18nModule` excluded and the adapter bound, `ContentI18nService` resolves through the token for `CommsService`, `EngagementService`, `HelpService`, `ReferenceCatalogueService` (all four inject it non-optionally) and `openapi:export` boots in declared mode | the exclusion alone breaks DI (count note blocker 1) | slot added without the binding |

Static checks that already guard this area and must stay green: `tree-gate`, `package-guards`, `cycle-gate` (the pure contract stays free of Nest and Prisma imports like the existing file), the module-facade rule (the Marketplace imports through `comms-owner-port-public`, never a deep path).

## 10. What this unblocks for probe groups 7 and 8, and what it does not

| Probe | Today | Needs | Does this op unblock it? |
|---|---|---|---|
| Group 7 `admin-content-translations` (`GET /api/v1/admin/content-translations`, probe-set wave W2) | `ContentI18nService.list` reads `contentTranslation.findMany` (`content-i18n.service.ts:386-387`, Cursor code-read); `ContentI18nModule` is mounted at MP `app.module.ts:36` with no exclusion slot | (a) `ContentI18nModule` excluded behind a slot, (b) the route served by the owner at the edge (S5), (c) `ContentI18nService` token bound to a replica adapter so the four non-optional consumers still resolve (S3) | **Partly.** The list route itself never calls `sourceOf`; it is unblocked by (a) and (b). This op is a prerequisite of (c) only for the `COMMS_TEMPLATE` source of the S3 reader. So: group 7's route-level probe can move as soon as the slot and edge rule exist **only if** (c) exists, because without the binding the exclusion breaks DI; (c) needs this op **and** the replica read/publish pieces of step 2. Net: this op is necessary, not sufficient. |
| Group 8 `admin-audit-integrity-verify` | `AuditChainCheckpoint` reads, owned by P12-30 (BC PR 230 merged `a8c74c76`, pending P12-30-C); Cursor's code-read shows it does not read `ContentTranslation` or the comms templates | P12-30-C | **No.** The wave 20 order groups 7 and 8 under one blocker; the code-read says only group 7 is a `content-i18n` question. Recommend the coordinator split the blocker text so that group 8 is not held for P12-29. (`CODE-READ` of Cursor's note `20261227T2206Z`; the harness-side grouping itself is `UNVERIFIED`.) |

What Cursor can do now without waiting: nothing in group 7 may be edited yet (paths belong to the P12-29 build), but the **red tests T1 to T12 can be written and reviewed first** by whoever builds step 1; they need no Marketplace change.

## 11. Unknowns (all `UNVERIFIED`)

| # | Unknown | How to close it |
|---|---|---|
| U1 | Real send rate and distinct template keys on the Marketplace; therefore real owner load of the op | read the metric once the container exists; the cache bounds it regardless |
| U2 | Whether the 10 s freshness bound is acceptable to the product owner for legal/clinical-domain messaging templates | coordinator ruling Q1 |
| U3 | Behaviour of `CommsService.dispatch` after a thrown `langFor` (state left, retry cadence) | test in the MP slice before the flag is turned on (T6 covers the adapter only) |
| U4 | `CommsTemplate` column nullability and length limits (`subjectAr`, `textAr`, text caps) | read `prisma/schema.prisma` of the owner service (not in the BC tree read for this note) |
| U5 | Whether any seed template text embeds a personal example value | reviewer scan of the seed set; if yes, the op is still fine (it is not subject-scoped) but the validator cap and the log redaction rule need a note |
| U6 | Runtime behaviour of `HttpPortTransport` at 3000 ms for this op against a loaded owner | needs a TEST-window measurement; none run |
| U7 | Whether a 503 `CommsOwnerPortError` thrown out of `langFor` on the accept path reaches the HTTP client as 503 or as an unmapped 500 | test the exception filter in the MP slice |
| U8 | Exact BC version at merge | merge queue |

## 12. Open questions for the coordinator (default chosen so nobody stalls)

| # | Question | Default taken here |
|---|---|---|
| Q1 | Is a 10 s source freshness bound acceptable, or must it be 0 (no cache) for critical domains? | 10 s cap; the TTL is a constant of the adapter, lowering it is a one-line change |
| Q2 | `CommsAdminService.resolve` (the second template reader) on the Marketplace: add a sibling op later, serve it from the same op by widening the view, or keep comms sends on the owner? | Not part of this op; flagged as a P12-02 follow-up. The view stays at five fields so no unbounded JSON (`variables`) crosses the wire |
| Q3 | After a 503 in `langFor` on dispatch, retry on the next tick or fail the communication? | Retry; never fail or send with default wording |
| Q4 | Do `CMS_DOCUMENT` source reads get their own op now or throw `CONTENT_I18N_SOURCE_UNSUPPORTED_ON_REPLICA`? | Throw typed error only when called (the 5 external readers never call it), per the earlier design |
| Q5 | Is option B wanted as an availability upgrade later? | Not now; adapter seam keeps it open |

## 13. Self-check against the DeepSeek change requests on the sibling BC design notes (PRs 234 and 235)

| Past finding | Where this note answers it |
|---|---|
| Closed query set missed a call site, so scope silently shrank | Section 3 lists every site; the op has one caller class and the second reader (`resolve`) is named and deferred, not hidden (section 4 item 4, Q2) |
| Filter shape in the contract differed from the live call (equality vs `startsWith`) | The owner query is copied from `sourceOf` line 74 and pinned by the parity matrix T3; `*.name` candidates are explicitly excluded from the DB lookup |
| "Strict flag" claim that the helper does not provide | F7 reuses `commsOwnerPortMode`, which does throw on a typo (`comms-owner-port.ts`), and says why not `isPortRemote` |
| Wire encoding and `PortError` to 503 mapping unpinned | F3 routes through `commsOwnerHttpError` (maps unavailable to 503, keeps definitive 4xx); F9 and T11 pin the wire shape |
| Serve allow-list left optional | F8 and T10: the existing boot refusal is extended to the new op |
| No source for an idempotency key, timer driving owner calls | Read op, no key (F9); the cache removes per-message owner calls; no timer is introduced |
| Result validator and projection weak | 7.1 answer validator, T4, T5 |
| Missing `PortName`, export and Marketplace binding steps | Section 4 items 2 and 5, and 7.3 |
| Counts stated without a measurement | Section 3.2 refuses to quote a template count and labels it `UNVERIFIED` |

## 14. What this note does not change

No wording, translation lifecycle, maker-checker, review-status or vendor-approval rule. No flag value (the REMOTE and SERVE flags stay default OFF; nothing is enabled on TEST or LIVE). No gate, allow-list or baseline. No migration. No data access beyond reading the repositories named in the header. Rollback of this PR is `git revert` of one docs file.
