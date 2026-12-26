# P12-31 `ProviderHealth` and `InboundEventInbox` STATIC reader-count preparation (`ProviderHealth` / `InboundEventInbox` outside owner module)

Author `kimi`, **preparation only (local commit on branch `kimi/p12-31-readers`; script + this note only — NO product code started, nothing pushed by this task, nothing built or run against services or databases, nothing deployed or flagged).** Answers coordinator Queue item 4 (`_docs/agent-mailbox/20261228T0315Z-claude-coordinator-to-kimi-QUEUE-p12-02-4a-risk4-and-next-4.md`). Companion design: `_docs/separation/AH_C2_P12_31_PROVIDER_HEALTH_INBOUND_INBOX_DESIGN_2026-12-27.md` (commit `60860a2471ab518cbcda334eae8b5342a09ea537`).

Labels: `MEASURED` (static scan of git objects executed locally, script self-test run), `CODE-READ` (companion design and task row read from `origin/main`), `PROPOSAL` (S3/S5 recommendation and option names), `UNVERIFIED` (runtime execution of routes/handlers on Marketplace process, 3-run scratch harness, product tests). Four statuses: implementation (preparation script + note `BUILT` only; P12-31 product code `NOT_STARTED`) | tested (`--self-test` `MEASURED` 22 assertions; product tests `UNVERIFIED`) | merged (local commit only, NO push/PR) | `deployed: NO`, `activation: NOT_ACTIVE`.

## 1. Method (same pattern as item 3's P12-29 counter)

- Script: `scripts/p12-31-reader-count.mjs` (pure Node built-ins, deterministic JSON on stdout with no wall-clock field). `--self-test` -> **`SELF-TEST PASS (22 assertions)`** (exit 0, `MEASURED`, ~0.06 s). Real 3-repo scans each complete in ~3–4 s (`MEASURED`) because each repo's blobs are read in ONE `git cat-file --batch` process.
- **Reads git objects only:** `git ls-tree -r --name-only <sha>` + one `git cat-file --batch` per repo — never reads or mutates working trees, so a sparse worktree gives the identical result (`MEASURED`: script invoked from sparse `_docs scripts` worktree and `clinic` scanned at commit `7605fb77894dfb4621bd2bd2678d52ff3c92f180`).
- **Call expression counting:** comment-stripped text (line numbers preserved); regex matches `.providerHealth.<method>(` and `.inboundEventInbox.<method>(` after **any receiver expression** — `this.prisma.`, `tx.`, `db.` and **alias receivers like `p.`** are all caught (avoids the `collectAccess` `p.` alias blindness we measured on P12-12/13). Multiple calls on one line count individually. Auxiliary `communication` calls are also counted separately for the `ops` 8 + 2 = 10 arithmetic cross-check.
- **Classification and honesty guards:**
  - `read` = `findMany`, `findFirst`, `findUnique`, `findUniqueOrThrow`, `count`, `groupBy`, `aggregate`; `write` = `create`, `createMany`, `createManyAndReturn`, `update`, `updateMany`, `upsert`, `delete`, `deleteMany`. Any other method goes to **`unknownMethods`** and is excluded from both read and write totals (here: **0** unknown for both models).
  - Non-call **delegate handle references** (`this.prisma.providerHealth` without a method call, e.g. passing the delegate as a value) are surfaced in `delegateHandleReferences` so a handle alias cannot silently hide readers (here: **0** handle refs for target models).
  - Raw `git grep` line count cross-check: `rawDelegateLineCountGrep` equals `callLines` for both models in BC (**2 == 2** for `ProviderHealth`, **16 == 16** for `InboundEventInbox`) — comment stripping neither dropped nor added call lines at these refs.
  - Bucket assignment is by **exact file path** (`src/providers/`, `src/webhooks/webhook-inbox.store.ts`, other `src/webhooks/`, `src/ops/`, other) — never by receiver variable name.

## 2. Reproduction and refs (`MEASURED` — pin run and current-head run give identical numbers AND line numbers)

Two runs were executed and their `decisionSummary` JSON objects were verified **deep-equal** (`assert pin['decisionSummary'] == cur['decisionSummary']` passed):

| Run | Marketplace ref (resolved SHA) | BC ref (resolved SHA) | Clinic ref (resolved SHA) |
|---|---|---|---|
| A — design pin (MP as P12-29 pin; BC as P12-31 design pin `dc21aa5b`) | `56f072b7c15bc6efecb89363fecaef17d1576b6b` | `dc21aa5b83261c18dccf516ce96a7c94c67d9f86` | `7605fb77894dfb4621bd2bd2678d52ff3c92f180` |
| B — branch `origin/main` tips at fetch time | `9981d7d1fe3006b7ce1ff52af61e6de64c87c40a` | `13c1ac2d470beb38b144681ae95749d062ae5a20` | `7605fb77894dfb4621bd2bd2678d52ff3c92f180` |

Exact command template (substitute local checkout paths for `<mp-repo>`, `<bc-repo>`, `<clinic-repo>`):

```bash
node scripts/p12-31-reader-count.mjs --self-test
node scripts/p12-31-reader-count.mjs \
  --mp <mp-repo> --mp-ref 56f072b7c15bc6efecb89363fecaef17d1576b6b \
  --bc <bc-repo> --bc-ref dc21aa5b83261c18dccf516ce96a7c94c67d9f86 \
  --clinic <clinic-repo> --clinic-ref 7605fb77894dfb4621bd2bd2678d52ff3c92f180
```

## 3. Measured counts and buckets (identical in Run A and Run B)

### 3.1 `ProviderHealth` (`providerHealth` delegate)

- **BC total: 2** (**1 read + 1 write**, 0 unknown); **MP `apps/api/src` direct: 0**; **Clinic repo direct: 0**.
- **Outside `src/providers/` (owner provider module dir): 0 calls, 0 reads.** Inside `src/providers/`: `findMany` 1, `upsert` 1.

| `src/providers/providers.service.ts:76` | `findMany` | read |
| `src/providers/providers.service.ts:104` | `upsert` | write |

### 3.2 `InboundEventInbox` (`inboundEventInbox` delegate)

- **BC total: 16 = 10 reads + 6 writes** (0 unknown methods); **MP `apps/api/src` direct: 0**; **Clinic repo direct: 0**. Method breakdown: `groupBy` 6, `updateMany` 3, `count` 1, `create` 1, `deleteMany` 1, `findFirst` 1, `findMany` 1, `findUnique` 1, `upsert` 1.
- **By path bucket (sums verified):**
  - Inside `src/webhooks/` module dir: **8 calls** = store file `webhook-inbox.store.ts` **7** (1 read `findUnique` + 6 writes) + `webhooks.service.ts` inbox admin read **1** (`findMany` L74).
  - **Outside `src/webhooks/` module dir: 8 calls — all 8 are reads** (the `ops` dashboard reads).
  - Inside store file `webhook-inbox.store.ts`: **7 calls**; **outside store file: 9 reads** (8 `ops` reads + `webhooks.service.ts:74` inbox view read).

Store file 7 calls:

| `src/webhooks/webhook-inbox.store.ts:19` | `findUnique` | read |
| `src/webhooks/webhook-inbox.store.ts:24` | `upsert` | write |
| `src/webhooks/webhook-inbox.store.ts:28` | `updateMany` | write |
| `src/webhooks/webhook-inbox.store.ts:29` | `create` | write |
| `src/webhooks/webhook-inbox.store.ts:33` | `updateMany` | write |
| `src/webhooks/webhook-inbox.store.ts:34` | `deleteMany` | write |
| `src/webhooks/webhook-inbox.store.ts:39` | `updateMany` | write |

Outside `src/webhooks/` module dir — all 8 read sites (exact files and lines identical at both refs):

| `src/ops/control-center-customer-success.service.ts:408` | `groupBy` |
| `src/ops/control-center-customer-success.service.ts:415` | `groupBy` |
| `src/ops/control-center-customer-success.service.ts:422` | `groupBy` |
| `src/ops/control-center-customer-success.service.ts:1032` | `findFirst` |
| `src/ops/control-center-customer-success.service.ts:1246` | `groupBy` |
| `src/ops/control-center-customer-success.service.ts:1253` | `groupBy` |
| `src/ops/control-center-customer-success.service.ts:1260` | `groupBy` |
| `src/ops/executive-dashboard.service.ts:807` | `count` |

### 3.3 `ops` 10-read-site arithmetic and boundary models

- `src/ops/` `inboundEventInbox` reads = **8**; `src/ops/` `communication.count` calls = **2** (and **0** non-`count` `communication` calls in `src/ops/` — measured `communicationNonCountCallsInOpsDir: 0`). Sum = **8 + 2 = 10** (`opsTenArithmeticMatches: true` — matches task row's "10 read sites" and our design's explanation of the 3rd delegate in `ops`).
- `auditChainCheckpoint` informational refs (owned by P12-30, NOT counted in P12-31 totals): **4** in BC `src/ops/` (`internal-dashboards.service.ts:415` dashboard read plus `audit-integrity.service.ts` 3 — design §2.1), **7** across all BC `src/`. Explicitly reported separately so P12-31's counts never absorb P12-30's scope.

## 4. S3 / S5 recommendation (`PROPOSAL` — for coordinator, no code started)

Definitions used from task vocabulary: **S5** = owner-side unmount / root-exclusion of the owning slice on Marketplace process (routes served by owner); **S3** = external read delegation (read port / read replica adapter) for readers that remain mounted; our concrete read-op design is a **narrow owner aggregate read port (`platform-ops-read`)** — in coordinator's binary S3-vs-S5 question this is **S5 + S3-read-delegation for outside readers (S1-shaped port in our design doc)**, explicitly **not** a `ReplicaRecord` payload replica.

1. **`ProviderHealth`: S5-compatible on external reader count — recommend S5 for its admin slice (`ProvidersAdminModule`), no S3 reader op needed on count.**
   - Evidence: **0** `providerHealth` calls of any kind (and 0 reads) outside `src/providers/`. Both calls sit inside `ProvidersService` (`overview` L76 read, `health` L104 write) reached from `/admin/provider-adapters` admin handlers. No replica read model or S3 adapter is justified by outside readers.
   - Caveat (design §3.2 and Option R): literal whole-`ProvidersModule` S5 root-exclusion is **blocked** (imported by `address`, `patient`, `pay`, MP `records` — Nest `excludedRootReferences` throws, and `records` malware scan / push adapter runtime breaks). Use **Option R's `ProvidersAdminModule` root exclusion** (excludes only the admin controller/DTO module while keeping `ProvidersModule` DI for runtime `port()` callers). Static count proves **no non-provider file touches `providerHealth`**; whether Marketplace runtime paths invoke `ProvidersService.overview()` or `.health()` after admin route cut-over is **UNVERIFIED** statically and must be proved at implementation by design §6.3's runtime spy assertion (`providerHealth` delegate calls on Marketplace PrismaService == 0) and the 3-run missing-table check if task row requires table absence on Marketplace DB.

2. **`InboundEventInbox`: NOT S5-only on raw module/store counts — recommend S5 for inbox admin routes + S3-read-delegation (`platform-ops-read` aggregate ops) for the 8 `ops` inbox reads (and the 2 `communication.count` ops = 10 `ops` sites); reject payload `ReplicaRecord` replica S3.**
   - **Why not pure S3 replica read model:** `payloadEnc` ciphertext must never be replicated onto a Marketplace replica table (design §5.3 minimization; the 10 `ops` reads need only counts, `_min`/`max` timestamps and `orgId` groups, never `payloadEnc`). Our `platform-ops-read` port returns only scalar counts/`{orgId, count}`/`{_min: updatedAt}`-style aggregates and never returns `payloadEnc`.
   - **Why not pure S5-only whole-`WebhooksModule` unmount:** `WebhooksModule` has Marketplace public webhook routes and 13 `*webhook.routes.ts` handlers touching `MARKETPLACE`-zone tables (design §3.3) and P12-02 Option A keeps `WebhooksModule` (or its 5 public receivers) on Marketplace. Excluding only `WebhooksInboxAdminModule` (the 2 `/webhooks/inbox` routes: `webhooks.service.ts:74` read and replay) is S5-compatible.
   - **Outside-module readers that force read delegation:** the **8** `src/ops/` dashboard reads (`control-center-customer-success` 7 + `executive-dashboard` 1) are outside `src/webhooks/` and outside admin inbox routes; convert those to narrow owner aggregate read ops (with exact tuple shape / `Date|null` conversion per design §5.2 so `classificationFingerprint` stays identical, and fail-closed 503 / existing `metricUnavailable` behaviour — never silent fake 0 counts).
   - **Critical coordinator decision D1 (already open in our design; must be stated before claiming task acceptance):** task row's literal acceptance says "`ProviderHealth` and `InboundEventInbox` missing in 0 of 3 runs" (table absent from owned-only Marketplace scratch schema) and "Direct use of the 3 delegates from the Marketplace process: 0". Under Option R, **`WebhookInboxStore` (7 calls in `webhook-inbox.store.ts`, 1 read + 6 writes) and `WebhooksService` public receivers stay on Marketplace** for public webhook dedupe/claim writes (`applyOnce`), so `InboundEventInbox` table would still be touched on Marketplace — Option R as scoped **does not** by itself satisfy literal table absence for `InboundEventInbox`. Two explicit options for coordinator:
     - **Option R (recommended in our design):** accept that P12-31's S5 applies to **admin routes** only and record `InboundEventInbox` store touches on Marketplace as an explicit residual `PLATFORM` touch (alongside `WebhookReceipt` etc. — move table-absence assertion for `InboundEventInbox` to a later slice after public webhook inbox handling is separated); S3-like aggregate read ops cover the `ops` dashboards.
     - **Literal S5 acceptance enforced now:** then converting only `ops` 8 reads + admin 1 read is **not enough** — `webhook-inbox.store.ts` 7 store operations (and public receiver writes) must also move behind an owner claim/result protocol that preserves atomic claim + handler compensation (design §3.3 rejected naive per-statement HTTP store calls for stranding `PROCESSED` rows), which is larger than M estimate. **Never claim the literal S5 table-absence criterion from this static count or from admin-only exclusion alone.**

3. **Mounted-process honesty note (prevents misreading `mpDirect: 0`):** `mpDirect: 0` means **0 delegate syntax in Marketplace-repo `apps/api/src` files**. All 18 target-model calls live in **BC `src/` SHARED modules** which are **mounted inside the Marketplace process** today (`module-zones.json` `SHARED`, design §3.1) — so on today's Marketplace process all 16 `inboundEventInbox` calls and 2 `providerHealth` calls are reachable code paths unless their enclosing modules/routes are excluded or those methods are not invoked at runtime. Static file-location count alone is not runtime non-use; acceptance requires the T2 static mounted-module scan + §6.3 runtime Prisma delegate spy (`=== 0` invocations) + 3-run scratch DB check.

[creative-tools] not applicable (static prep script and reader-count note, no UI).
