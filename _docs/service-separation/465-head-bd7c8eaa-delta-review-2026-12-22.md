# Marketplace #465 final head `bd7c8eaa` — delta re-review after the `71969ea0` FAIL

- **Reviewer:** DeepSeek `review-465b` (zero-history worker), read-only on the marketplace clone; only this doc was written, in the clinic worktree branch `deepseek/review-465b`.
- **Head under review (final):** `mshall/kiorly-marketplace` PR #465, head `bd7c8eaa0baefb73d08a6a5947cd388e335012bd` — `fix(psvc-s4): explicit marketplace rule for pay/intents/{id}/receipt.pdf (served only by the marketplace), route map carries marketplaceRules, Caddy matches them first` (authored 2026-12-22T23:55:59Z).
- **Superseded intermediate head:** `78be31bdef86e2eabc5595cc5954be8f0f663b67` (`fix(psvc-s4): pay checkout is routed to the service that holds the payment; two-service flag-off split; 10 two-service shards from measured times`), pushed 23:50Z and superseded at 23:56:13Z while this review was running. Its CI run `51201761897` was **cancelled** at 23:57:02Z before any two-service shard finished. This review covers the full delta `71969ea0..bd7c8eaa` and notes what changed at `bd7c8eaa`.
- **Compared against:** previous reviewed FAIL head `71969ea066a6fd93f4e7fba2fd242799b4c905b5`; previous green head `7f073ed290b7bba53a0144def6bdf8c52db8dd9b` for ownership counts; base `main` `78a453b4aebfede3f0f10e0f4e1c3fadce17c975`.
- **PR body snapshots:** reviewed body is the one for `bd7c8eaa`, updatedAt **2026-12-22T23:56:23Z**, 26,664 chars, sha256 `376dfeba2bd74741f51d40029924b7df6846b44b7691935dd4d6ce07cc9a903b`. For the record, the `78be31bd` body fetched at 23:51:07Z was 20,328 chars, sha256 `712ae2df7f0114b31850c2617c2c13c15afbcf56f7173620f8f9ff9a7cdcc884`; the 23:56Z body rewrote the harness, DEFECT-20/24 and route-map sections and replaces it.
- **CI evidence:** run `51202745982` on `bd7c8eaa` **completed `success` at 2026-12-23T00:11:31Z (updatedAt 00:11:15Z) — `gh pr checks 465` exact final tally 34 pass / 0 fail / 0 pending; all 34 jobs SUCCESS, 0 fail, 0 cancelled; mergeStateStatus CLEAN, still draft** (`gh pr checks 465` at 00:10Z was 31 pass / 2 pending; first snapshot 23:58:55Z 4 pass / 16 pending). Run `51201761897` on `78be31bd` (`cancelled`, 23:57:02Z); earlier failure run `51198380967` on `71969ea0` (`two-service shard 9/9` failed at `revenue-assurance.int.spec.ts:187`).
- **Method:** `git show`/`git diff`/`git grep` at the exact SHAs; route ownership recomputed by regex over the 1,723 committed OpenAPI paths with the committed route map at each SHA; Caddy snippet reproduced from the `snippet(m)` source and compared byte-for-byte; shard LPT plan reproduced in Python from `shard-times.json` and the 71 project spec paths. The marketplace clone has no installed `node_modules` (no full `ownership-registry.mjs --check`, `tsc` or jest run by this reviewer); provider `kiorly-provider-services` OpenAPI was not available to this worker, so provider-side OpenAPI claims are marked UNVERIFIED.

> **Overall verdict: FAIL on the strict gate — not merge-ready on `bd7c8eaa` without an explicit coordinator waiver; exact-head CI is now fully green.** The documentation side of the previous FAIL is genuinely fixed: the body now names every harness convenience, retracts the false "Pay controllers deleted" claim, and openly states DEFECT-24. CI run `51202745982` completed **SUCCESS: 34/34 jobs/checks green**, including all 10 two-service shards and the previously failing `revenue-assurance.int.spec.ts:187` (now verified in shard 8/10). What remains is not a test failure: **item 4 is still FAIL on the literal clause** (69 documented paths still change owner: 58 `admin/payments` beyond the four replaced rules + 11 `pay`; the provider-served premise for those 69 is UNVERIFIED here), and the new head's **new blocker N1** is that the shard-9 pay failure is fixed only by a harness DB lookup (`pay-owner-lookup`) while the PR itself admits that, in production, TEST will route revenue-assurance fee payments to the provider that does not hold them (DEFECT-24, follow-up explicitly not in #465). If the coordinator accepts DEFECT-24 as a deferred follow-up (keeping the split switch OFF for RA fee payments) and waives the literal ownership clause on the provider's OpenAPI evidence, the remaining documentation/CI gates are green; as an independent review I do not waive them. `78be31bd` was superseded and never got CI results.

| # | Gate item | At `71969ea0` | At `bd7c8eaa` |
|---|---|---|---|
| 1 | Harness conveniences named in PR body | **FAIL** | **PASS** — "Every harness convenience, named" table now lists all of them; retired events described correctly |
| 2 | Jest ignore list empty / no skips / no weakened assertions / allowlists | PASS | **PASS** (delta adds no skip/todo/only, removes no `expect`) |
| 3 | `flag-off.contract` case-set parity | PASS | **PASS** — `test/` parts byte-unchanged; new two-service split preserves the old case set |
| 4 | Route-map / Caddy / ownership-registry / OpenAPI | **FAIL** (70 paths move owner) | **FAIL** — 69 paths still move to the provider (58 `admin/payments` + 11 `pay`); mechanics PASS |
| 5 | `MarketplaceServedHandlesModule` registered LAST | PASS | **PASS** (`app.module.ts:92`) |
| 6 | CI workflow: names, `ci-required`, shard concurrency | PASS | **PASS on semantics** — 10 shards, `ci-required` needs unchanged; timing target unverified |
| 7 | PR body claims vs diff | **FAIL** | **PASS (minor corrections)** — all previous false claims removed/retracted; 4 minor stale details remain |
| N1 | **NEW:** DEFECT-24 production gap masked by harness `pay-owner-lookup` | — | **FAIL / blocker** |
| N2 | **NEW:** `receipt.pdf` marketplace carve-out mechanics | — | **PASS** (generator/snippet verified; Caddy runtime precedence UNVERIFIED) |
| N3 | **NEW:** two-service `flag-off.contract` split parity | — | **PASS** |
| N4 | **NEW:** `shard-times.json` / 10-shard plan | — | **PASS on balance** (max 358 s predicted suites; actual shards 250-497 s); body counts wrong (item 7); shard 10 at 8.3 min slightly over 8-min target |
| N5 | **NEW:** exact-head CI green | — | **PASS** — run `51202745982` completed `success` 2026-12-23T00:11:31Z, 34/34 checks success |

**Coordinator Row 4b independent checks `(a)-(e)`:**

| Ask | Result |
|---|---|
| (a) 103 provider-owned vs 1,620 marketplace-owned paths at `bd7c8eaa` | **Confirmed** by classifying the 1,723 OpenAPI paths with the committed route map: 1,619 default marketplace + 1 carve-out = 1,620; 103 provider. Provider-side "74 of 75 / all 69 served by provider" is UNVERIFIED here (provider repo not available). |
| (b) `receipt.pdf` carve-out precedes provider regex in generated Caddy snippet | **Confirmed textually**: snippet byte-identical to generator output (2,649 B); `@marketplace_carveouts` line 6 / handle line 7-9, `@provider_paths` line 10. Runtime Caddy precedence not executed (UNVERIFIED). |
| (c) three `flag-off.contract` parts still equal the old case set | **Confirmed** for the new `test-two-service` split (8 static + 2 `it.each`, 32 guarded cases partitioned 11/11/10, zero assertion changes); the earlier `test/` parts are byte-unchanged. |
| (d) body convenience table matches code (5 spot-checks) | **5/5 match** (`READ_FALLBACK`/`READ_MERGE` 56-57/69-81, `PROVIDER_ROW_OWNED` 54/85/114, `aggregate`/`groupBy`/`count` 97-120, `splitPrisma` raw SQL 131-160, `pay-owner-lookup` 380-402). Two minor stale refs noted in item 1. |
| (e) pay paths still in marketplace OpenAPI | **89** = 12 `/api/v1/pay/*` + 63 `/api/v1/admin/payments/*` + 14 `/api/v1/kiorly-pay/*` (1,723 paths / 1,890 operations total). |

---

## 1. Harness conveniences named in the PR body — **PASS** (naming fixed; underlying production gap is N1)

At `71969ea0` the FAIL was that `DUAL_WRITE`, `READ_FALLBACK`/`READ_MERGE` (`findMany`), `groupBy`, `count`, `webhookRequest` double-delivery, raw-SQL fixture routing, the fault proxy and direct provider DB access were not named. At `bd7c8eaa` the body has a section **"Every harness convenience, named"** with a row for every one of them and a removal condition. The earlier stale sentence "Every route fallback and fixture-write fallback is recorded (`TWO_SERVICE_FALLBACK_LOG`)" is gone; the body now says only `mirror-rows`, `merge-inbox` and `pay-owner-lookup` still log, route fallback and `fixture-write-fallback` no longer exist, and the summary script only still parses the retired event (cleanup, no behaviour).

**Spot-check of 5 file:line entries in the body's convenience table against `apps/api/test/two-service.ts` at `bd7c8eaa`:**

| Body table entry | Body line refs | Code at `bd7c8eaa` | Match |
|---|---|---|---|
| `READ_FALLBACK` (`findFirst`/`findUnique`) and `READ_MERGE` (`findMany`) | 56-57, 69-81 | definitions `:56-57`; fallback handler `:69-75`; merge handler `:77-81` | yes |
| `PROVIDER_ROW_OWNED` (`paymentIntent` update/delete → provider) | 54, 85, 114 | definition `:54`; guarded write branch `:85`; update/delete branch `:114` | yes |
| `aggregate`, `groupBy`, `count` over both DBs | 97-120 | `aggregate` `:97`, `groupBy` `:104`, `count` `:117`, block ends `:120` | yes |
| raw SQL fixture routing in `splitPrisma` | 131-160 | `splitPrisma` starts `:131`; raw-SQL proxy block runs to `:160` | yes |
| `pay-owner-lookup` | 380-402 | comment `:380-385`, `PAY_OWNED` `:386`, `payOwnerThen` `:387-402` | yes |

Other rows also match: `DUAL_WRITE` is `:260` and `dualRequest` `:264-279` (body says 260-282, close); `webhookRequest` is `:318-333`; `restartProvider` `:215`, `syncProviderEnv` `:231`, `setProviderOnlyEnv` `:196`, `providerRestartCount` `:183`; `startProviderFault` `:443`, `resetProviderDb` `:430`, `providerPrisma()` `:41`; `mirrorRows` `:346`, `mirrorProviderRowsToMarketplace` `:357`, `mergedInbox` `:284`, `recordFallback` `:338`.

- **Log statement verified:** `recordFallback` is called only at `two-service.ts:295` (`merge-inbox`), `:352` and `:363` (`mirror-rows`), `:395` (`pay-owner-lookup`). `fixture-write-fallback` is never emitted; the only remaining literal is `scripts/two-service-fallback-summary.mjs:10`.
- **Minor mismatches:** the table's `webhookRequest` call-site refs "389-391" are stale (source calls are now `:415` and `:418`); the `DUAL_WRITE` range ends at 279 not 282.
- **Minor hygiene nit:** because `pay-owner-lookup` now writes to the same JSONL, `scripts/two-service-fallback-summary.mjs:14` will print those entries under "route fallback used on N distinct routes (each must become a service-route-map.json entry before merge)" and header line 3 still says every line is a misclassified route. That label is wrong for `pay-owner-lookup` (it is deliberately not a route-map entry); it does not fail CI, only misreports the artifact.

**Verdict for item 1: PASS on the naming/honesty gate.** The lookup itself is a new harness-only routing convenience whose production consequences are graded as N1.

---

## 2. Jest ignore list / skips / assertions / allowlists — **PASS**

- Ignore list still empty at `bd7c8eaa`: `apps/api/jest.config.js:34-36` (`testPathIgnorePatterns: [` `]`, VISIBLE ignore list: EMPTY). `jest.config.js` is not in the delta `71969ea0..bd7c8eaa`.
- Delta `71969ea0..bd7c8eaa` adds **zero** lines matching `.skip`, `.only`, `.todo`, `xit`, `xdescribe`, `fit`, `fdescribe`, and removes **zero** `expect(` lines (0 added `expect(` lines too; changed test code is the flag-off wrapper/slice only). No allowlist/baseline file is touched by the delta (the 10 changed files are ci.yml, route-map, generator, 5 flag-off files, shard-times, two-service.ts, Caddy snippet).
- Prior full-PR caveats (`.gitleaksignore` +4, flag-governance floor 100→80, ws-c-data 409 parity, moved provider specs) are unchanged and were disclosed in the previous review; not re-audited here.

---

## 3. `flag-off.contract` parity — **PASS**

**`test/` split (from `71969ea0`):** `git diff 71969ea0 bd7c8eaa -- 'apps/api/test/flag-off.contract*'` is empty — unchanged.

**New `test-two-service/` split (`78be31bd`, unchanged at `bd7c8eaa`):** old `apps/api/test-two-service/flag-off.contract.int.spec.ts` → `flag-off.contract.cases.ts` exporting `flagOffContractTwoService(part)` + `flag-off.contract.part{1,2,3}.int.spec.ts` (3 lines each).
- Static case set: old had 8 `it('...')` + 2 `it.each(...)`; new has the **same 8 titles in the same order** and the same 2 templates.
- Each static case is gated by exactly one part: `part === 1` → "every Kiorly flag…" (`cases.ts:123-124`) and "launch-locked…" (`:170-171`); `part === 2` → "dependent flags…" (`:182-183`), "in-flight work…" (`:203-204`), "deposits OFF…" (`:210-211`); `part === 3` → "OFF never hides data…" (`:190-191`), "kiorly.ai_navigation…" (`:217-218`), "product snapshot…" (`:225-226`). Distribution 2/3/3 = 8.
- `it.each`: `actions` has 53 keys; after excluding 11 `PROVIDER_SERVED` and 10 listed exceptions, `guarded` = 32. `slice = xs.filter((_, i) => i % 3 === part - 1)` (`cases.ts:143`) is applied to `guarded` for the global template (`:146`) and to `guarded.filter(MARKET scope)` for the MARKET template (`:162`). `slice` over parts 1,2,3 partitions any list: global cases are dealt 11/11/10, every key exactly once; the MARKET list is partitioned the same way and is a subset of the old list. Union equals old case set.
- No assertion changed: diff of the flag-off files contains only the wrapper function, `if (part === n)` lines, and `slice(...)` around the two `it.each` arguments; zero added or removed `expect` lines.
- `flag-off.contract.cases.ts` does not match any jest project `testMatch`; only the three `*.int.spec.ts` parts run. Two-service project files went 69 (`71969ea0`) → 71 (`78be31bd`/`bd7c8eaa`): +3 parts − 1 old file = +2.

---

## 4. Route map / Caddy / ownership-registry / OpenAPI — **FAIL (ownership scope); mechanics PASS**

### Rule change and ownership counts (recomputed from committed files)

| Artifact | `7f073ed2` | `71969ea0` | `bd7c8eaa` |
|---|---|---|---|
| `providerRules` | 82 | 80 | **80** |
| `marketplaceRules` | 0 | 0 | **1**: `pay/intents/:/receipt.pdf`, regex `^/api/v1/pay/intents/[^/]+/receipt\.pdf$`, dirs `["finance-documents"]` (`service-route-map.json:580-587`) |
| OpenAPI paths / operations | 1,723 / 1,890 | 1,723 / 1,890 | **1,723 / 1,890** (unchanged) |
| Classified default marketplace | 1,689 | 1,619 | 1,619 + 1 carve-out = **1,620 marketplace-owned** |
| Classified provider | 34 | 104 | **103** |
| Documented paths that change owner vs `7f073ed2` | 0 | 70 = 58 `admin/payments` + 12 `pay` | **69 to provider = 58 `admin/payments` + 11 `pay`**, plus the single `pay` carve-out kept marketplace |

- **Verified against the body:** the body's "1,620 marketplace / 103 provider" and "69 paths move to the provider: 58 under `admin/payments` (…), 11 under `pay`" match my recomputation exactly. The `/api/v1/pay/intents/{id}/receipt.pdf` carve-out is the **only** path whose owner differs between `71969ea0` and `bd7c8eaa`.
- **The FAIL stands:** the literal "no other path changes owner" clause is still violated — the two broad rules (`admin/payments` at `service-route-map.json:85`, `pay` at `:407`) replace four narrower `admin/payments/...` rules but move **58 further `admin/payments` paths** (e.g. `/api/v1/admin/payments/control-plane` and 57 more) and **11 `/pay` paths** to the provider. The `bd7c8eaa` carve-out only returns 1 of the 12 `pay` paths that moved at `71969ea0`. The marketplace image still documents/serves all 89 pay-namespaced paths: `app.module.ts:58-59` still imports `PayModule` and `PatientPayModule`; OpenAPI still has 12 `/api/v1/pay/*` + 63 `/api/v1/admin/payments/*` + 14 `/api/v1/kiorly-pay/*` = **89** paths. Of those, 88 are now routed to the provider (11 `pay` + 63 `admin/payments` + 14 `kiorly-pay`) and 1 (`receipt.pdf`) to the marketplace by carve-out, while the marketplace binary still contains embedded copies — the overlap is real and only acknowledged in the body (DEFECT-20/24), not removed.
- **Provider-side claim is UNVERIFIED here:** the body says the provider OpenAPI (738 paths at `addcd9cb`) serves 74 of the 75 `/pay` + `/admin/payments` marketplace-documented paths and all 69 moved paths. I could not read the provider repository (the worktree path available to me is not a git checkout), so I can neither confirm nor refute those provider counts; the marketplace-side counts are verified.

### Mechanics — PASS

- **Caddy snippet regenerated consistently:** reproducing `snippet(m)` verbatim from `apps/api/scripts/gen-service-route-map.mjs` on the `bd7c8eaa` map gives a **byte-identical 2,649-byte** `infra/kx-test-services/Caddyfile.services.snippet`. Carve-out is emitted **first**: line 6 `@marketplace_carveouts path_regexp marketplace ^/api/v1/(pay/intents/[^/]+/receipt\.pdf)$`, line 7-9 `handle @marketplace_carveouts { import upstream platform-marketplace:4010 }`, then line 10 `@provider_paths path_regexp provider …` and line 12 `handle @provider_paths`. (Runtime Caddy evaluation of named-matcher precedence was not executed; see N2.)
- **Generator:** `gen-service-route-map.mjs:64-70` carries `marketplaceRules` through the frozen branch and prepends the carve-out `handle` in `snippet()`. A frozen map still returns its stored manual rules; `--check` compares the regenerated JSON+snippet against the committed files. Not executed (no deps), but reproduced by source.
- **Harness honours the carve-out:** `two-service.ts:169` reads `marketplaceRules`; `toProvider` (`:407`) returns false for a carve-out match; `:416` suppresses `PAY_OWNED` for carve-out paths, so `GET /api/v1/pay/intents/<id>/receipt.pdf` always goes local marketplace (for any id, not only `pay_`-prefixed).
- **Ownership registry consistent without regeneration:** `ownership-registry.json` at `bd7c8eaa` has 89 entries; for all 89 `contracts.providerRoutePrefixes` equals the sorted patterns of the `providerRules` whose `dirs` include that dir — **0 mismatches** (3 dirs carry provider prefixes: `pay`, etc.). `coverage` is 89 dirs / 102 module roots / 1,598 files / 0 cross-zone bridges. `ownership-registry-lib.mjs:57` consumes only `routeMap.providerRules`, which did not change at `bd7c8eaa`, so the new `marketplaceRules` entry does not invalidate it. `--check` itself not run here.
- **OpenAPI untouched:** no controller changed in the delta; 1,723 paths / 1,890 operations remain.

---

## 5. `MarketplaceServedHandlesModule` registered LAST — **PASS**

`apps/api/src/app.module.ts:19` imports it; `:92` the `imports: [...]` array's final element is `MarketplaceServedHandlesModule /* last: importing Relationships/Market earlier would change the scan order of the global guards */`. No module follows it. Unchanged by the delta.

---

## 6. CI workflow: names, `ci-required`, shard concurrency — **PASS (semantics)**

- `.github/workflows/ci.yml` delta is exactly 8 lines: `two-service-shard` display name `/9`→`/10` (`:315`), matrix `shard: [1..10]` (`:319`), `two-service-shards.mjs … 10` and footer `/10` (`:400-401`). No other workflow logic changed.
- `ci-required` is unchanged: `name: ci-required` (`:663`), `needs: [gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit]` (`:666`). The `two-service` aggregate (`:430-432`, `needs: [two-service-shard]`) remains deliberately outside `ci-required`, as before. `aggregate.sh` unchanged.
- **Required names:** `gh api repos/mshall/kiorly-marketplace/branches/main/protection` → 404 "Branch not protected"; `rulesets` → `[]`. No branch rules pin matrix-generated titles. The only matrix-derived title change is `two-service shard X/9` → `two-service shard X/10` (the api-integration matrix is also 10). No other file in the repo references the old `/9` shard titles in CI config/scripts.
- **Concurrency caveat and observed result:** the repo is public/free with 20 concurrent GitHub-hosted jobs. Shards now total 10 (`api-integration`) + 10 (`two-service`) = 20, before any other job. Observed on earlier run `51198380967` peak concurrency was exactly 20 with api-integration shards queued; the same queueing occurred on `51202745982` (all ten two-service shards started 23:57Z, api-integration shards began only 23:59-00:01Z). **All 10 two-service shards succeeded** (job durations 250-497 s: 3/10 263 s, 5/10 326 s, 9/10 359 s, 1/10 382 s, 2/10 430 s, 4/10 462 s, 6/10 444 s, 7/10 473 s, 8/10 250 s, 10/10 497 s). Nine shards are under 8 min; **shard 10/10 at 497 s = 8.3 min is slightly over the stated 8-minute target** (still far below the old 13.2 min worst shard and the 40-min timeout).

---

## 7. PR body claims vs diff — **PASS (substantive); minor stale details remain**

**Former false claims now fixed and verified at `bd7c8eaa`:**
1. **"Pay controllers deleted from this image" — retracted.** Body now says DEFECT-20 image acceptance "does NOT hold for #465": `AppModule` still imports `PayModule`/`PatientPayModule` (`app.module.ts:58-59`) and OpenAPI still lists 89 pay paths (12 `/pay`, 63 `/admin/payments`, 14 `/kiorly-pay`). Verified true (89 = 12+63+14).
2. **"passes with direct routing" — removed.** The old section now records the `71969ea0` failure as the revenue-assurance fee payment (DEFECT-24) and says verification of the new routing is CI only; DEFECT-24 is explicitly a production gap UNVERIFIED outside the harness with a follow-up not in #465. Verified consistent with code (N1).
3. **"Every route fallback and fixture-write fallback is recorded" — corrected.** Now says only `mirror-rows`, `merge-inbox`, `pay-owner-lookup` log and route/fixture fallbacks no longer exist; verified by the four `recordFallback` call sites.
4. **"82 provider rules" — corrected to 80 + 1 carve-out.** Verified in `service-route-map.json` (`counts.providerRules = 80`, `marketplaceRules.length = 1`).
5. **Route counts** — 1,723 paths / 1,890 operations, 1,620 marketplace / 103 provider, 69 paths moved (58 + 11): all verified by recomputation (item 4).
6. **Ownership registry coverage** — 89 dirs, 102 module roots, 1,598 files, 0 bridges: matches `ownership-registry.json` coverage.

**Minor inaccuracies that should still be corrected in the body (non-blocking):**
- **"`shard-times.json` is refreshed from that run (67 measured suites; the three parts are an ESTIMATE of 130 s each)".** The file has 70 entries: 3 estimated flag-off parts + 67 non-part entries. Of those 67, **7 name suites that do not exist in `test-two-service`** at `71969ea0`, `78be31bd` or `bd7c8eaa` (`flag-off.home-visits.contract`, `inbound-inbox`, `onboarding-kpis`, `pay-real-psp`, `pay-stripe`, `waitlist-clinic-offer`, `wire-kyc-licence`), and **8 present suites have no entry** (`control-center-ao-product`, `diagnostics-orders`, `feedback`, `professional-round2`, `qualification/q-coordination`, `qualification/q-identity`, `whatsapp-booking`, `ws5-late-success`) and therefore use the median (35 s). Actual measured entries for current suites = **60**, not 67. The plan still balances (N4).
- **"69 spec files run in the two-service job"** — stale after the split: there are **71** `test-two-service/**/*.int.spec.ts` files at `bd7c8eaa` (69 at `71969ea0` + 3 parts − 1 old = 71).
- **"`private-stack.e2e.spec.ts` imports `CatalogService` and `RxRelayService`, its relative imports (`../../src`) no longer resolve"** — only the `CatalogService` import is broken (`apps/api/src/catalog` absent). `RxRelayService` still exists: `apps/api/src/rx-relay/rx-relay-public.ts:1` exports it from `./rx-relay.service`, and `private-stack.e2e.spec.ts:11` imports `../../src/rx-relay/rx-relay-public`.
- **Convenience-table line refs:** `webhookRequest` call sites are `:415` and `:418` at `bd7c8eaa`, not `389-391`; `DUAL_WRITE`/`dualRequest` spans `:260-279`, not `260-282`. (The five spot-checked entries above match.)

**UNVERIFIED body claims (no artifact available to this worker):** provider OpenAPI 738 paths, 74/75 paths served by the provider, all 69 provider-served, provider pins/runs; local claim of "5 unit suites … route-map and ownership-registry `--check`s, and `tsc`" on `bd7c8eaa` (asserted only; this clone has no installed deps). DEFECT-24 post-deploy behavior is expressly UNVERIFIED in the body.

---

## N1. NEW BLOCKER — DEFECT-24 production gap is only masked by the harness `pay-owner-lookup` — **FAIL**

The change of `78be31bd` does not move the payment to the right service in production; it teaches the **test harness** to peek at the marketplace DB and pick a side. The PR body says this itself ("DEFECT-24 (production gap, UNVERIFIED outside the harness)"), which is honest but is a known money-path regression left open in #465:

- **Production path is still provider-only.** The route map's `pay` provider rule (`apps/api/boundaries/service-route-map.json:407`, regex `^/api/v1/pay(/.*)?$`) sends `/api/v1/pay/**` to the provider; the Caddy snippet's only marketplace carve-out is the single `receipt.pdf` regex (line 6). Caddy has no database lookup.
- **Revenue-assurance creates its payment in the marketplace.** `apps/api/src/revenue-assurance/ra-finance.service.ts:40` calls the **embedded marketplace `PayService.createOrderIntent({ …, purpose: 'SURGICAL_FEE', … })`** (`PayModule` still imported, `app.module.ts:58`). That row lives in the marketplace DB. After the split switch-on, the fee checkout's `POST /api/v1/pay/fake-checkout/<id>/complete` (and return/capture callback) is routed by Caddy to the provider, which does not hold the intent. The body names exactly this: "checkout and return of payments the marketplace created itself (revenue-assurance fee payments) break on TEST after the split is switched ON", and lists the RA fee checkout + return/capture callback as TEST impact, follow-up outside #465.
- **Harness-only lookup:** `apps/api/test/two-service.ts:386-402`. `PAY_OWNED = /^\/api\/v1\/pay\/(?:fake-checkout|intents)\/(pay_[A-Za-z0-9_]+)/`; on `then`/`catch`/`finally` it runs `SELECT 1 AS x FROM "PaymentIntent" WHERE id = $1` against `app.get(PrismaService)` (the marketplace client, `:393`), marks `mine = rows.length > 0`, logs `recordFallback(..., 'marketplace', 'pay-owner-lookup')` only when marketplace holds it (`:395`), then replays the request on `local` if mine else `remote` (`:396`). It is invoked before route classification for `POST/GET/...` (`:416`), skipped for carve-out paths. No production code or route-map rule was changed for it.
- **Narrow scope / assumptions:** only `fake-checkout` and `intents` paths are owner-checked, and only if the id matches `pay_[A-Za-z0-9_]+`. Other `/api/v1/pay/**` operations on marketplace-created payments (other intent subpaths, refunds, etc.) still follow the static path route; only `receipt.pdf` got a carve-out in `bd7c8eaa`. That PayService ids are always `pay_`-prefixed is assumed by the regex (fixtures like `pay_live`, `pay_net1`, `pay_fd1`, `pay_none` follow it; package source not available here to prove generation). When `mine === false` nothing is logged, so the artifact only records marketplace-owned hits.
- **Consequence for the gate:** merging #465 and flipping the split ON on TEST would break revenue-assurance fee checkout/capture while the tests pass because the harness bypasses the production router. That is a functional blocker tied to the exact shard-9 failing case; it needs either the provider Pay port fix in this PR, or an explicit coordinator decision to defer the split flip for RA fee payments/keep them on the marketplace route and track DEFECT-24 as a blocking follow-up before switch-on.
- **Does the fix address `revenue-assurance.int.spec.ts:187`? YES in the harness — now VERIFIED_TEST by CI.** `revenue-assurance.int.spec.ts` landed in **two-service shard 8/10** (job `158150330450`, 23:57:42→00:01:52Z, `success`, 250 s). The shard log shows `shard 8/10 runs 8 suites`, `PASS two-service test-two-service/revenue-assurance.int.spec.ts (28.908 s)`, `Test Suites: 8 passed, 8 total`, `Tests: 95 passed, 95 total`, and the fallback summary shows exactly one `POST /api/v1/pay/fake-checkout/:id/complete answered by marketplace [pay-owner-lookup] x1` (plus the expected `mirror-rows` entries). So the harness routing works as designed and the shard-9 failure is gone. The **production** gap DEFECT-24 is untouched by this evidence (it is the same harness-only mechanism).

---

## N2. `receipt.pdf` marketplace carve-out (new in `bd7c8eaa`) — **PASS mechanics; runtime Caddy precedence UNVERIFIED**

- Route map adds `marketplaceRules` (`service-route-map.json:580-587`): pattern `pay/intents/:/receipt.pdf`, regex `^/api/v1/pay/intents/[^/]+/receipt\.pdf$`, dirs `["finance-documents"]`. It is the only marketplace-rule entry.
- Generator (`gen-service-route-map.mjs:64-70`) carries `marketplaceRules` with the frozen provider rules and emits `@marketplace_carveouts path_regexp marketplace …` plus its `handle` block **before** `@provider_paths`. Reproduced snippet is byte-identical; carve-out at snippet line 6, provider regex at line 10, so textually it precedes the provider regex as requested.
- Harness honors the carve-out (`two-service.ts:169,407,416`): carve-out paths are never sent to the provider and skip `PAY_OWNED`, so `receipt.pdf` always reaches the marketplace for any id.
- Ownership effect: only `/api/v1/pay/intents/{id}/receipt.pdf` changes owner vs `71969ea0` (provider → marketplace carve-out), bringing pay paths moving to provider from 12 to 11 and matching the body's 1,620/103.
- **Not verified:** Caddy's runtime precedence for two `handle` blocks with named matchers was not executed (no Caddy run in this environment). If Caddy's route sorting does not preserve Caddyfile order for named regexp handles, the carve-out could lose to `@provider_paths`; the coordinator should confirm in the TEST gateway or with `caddy adapt`. No new unit test for `marketplaceRules`/carve-out appears in the delta; the body says 5 existing unit suites were run locally with the new rules.

---

## N3. Two-service shard count 10 and measured-times plan — **PASS on balance; body counts wrong**

- `ci.yml` switches both `two-service-shard` matrix and script argument to 10; project has 71 suites at `bd7c8eaa`. `shard-times.json` has 70 entries (3 parts × 130 s ESTIMATE + 67 others).
- **Entry hygiene (as above):** 7 entries are stale (files absent), 8 current suites have no entry and take the median 35 s; only 60 current suites have measured entries from run `51198380967`.
- **LPT simulation** (same algorithm as `scripts/two-service-shards.mjs`: sort by cost desc, assign to least-loaded shard; missing cost = median 35): per-shard suite-second loads = `[356, 355, 354, 358, 355, 354, 357, 354, 353, 353]`, max **358 s** — matches the body's "about 355 s of suites per shard (ESTIMATE)". Shard 8/10 contains `revenue-assurance.int.spec.ts` (354 s load, 8 suites); the three 130 s parts are spread over shards 3, 4, 5. Every one of the 71 project specs appears in exactly one shard (the script also asserts this against jest `--listTests` at CI time).
- **Measured on run `51202745982`:** all 10 shards SUCCESS; job durations 250-497 s (4.2-8.3 min) as listed in item 6 — shard 10/10 at 497 s (8.3 min) is 17 s over the 8-minute target, the other nine are under. Suite-prediction 358 s vs actual shard 8 250 s shows the median-estimated suites and per-job overhead dominate; the plan is much better than the 13.2-minute shard 3 of `71969ea0` but not literally all-under-8-min.

---

## CI state at review time (final)

**Final head `bd7c8eaa` — run `51202745982` (`pull_request`): COMPLETED `success` at 2026-12-23T00:11:31Z; `gh pr checks 465` at 2026-12-23T00:11:57Z = exactly 34 pass / 0 fail / 0 pending (34 checks); run job tally 34/34 SUCCESS, 0 failed, 0 cancelled; `gh pr view 465` reports `mergeStateStatus: CLEAN`, `isDraft: true`, head unchanged `bd7c8eaa0baefb73d08a6a5947cd388e335012bd`. `gh pr checks 465` at 00:10:10Z was 31 pass / 2 pending (api-integration 4 and 2); both completed green.**
- All ten `two-service shard 1/10 … 10/10` succeeded (durations 250-497 s; job `158150330450` shard 8/10 contains `revenue-assurance.int.spec.ts:187`, PASS in 28.908 s; 8 suites / 95 tests passed). `two-service` aggregate succeeded. All ten `api-integration (1..10)` succeeded, `api`, `lint + typecheck (api)`, `workspaces`, `security + edge-case specs`, `web, ops, widget, public site`, `patient mobile app`, `deep links + widget (Playwright)`, `SEO audit + Lighthouse`, `secrets`, `changed paths (PR only)`, `two-service-prepare`, `abandon superseded CI` succeeded, and `ci-required` succeeded.
- First snapshot for the record: 23:58:55Z 4 pass / 16 pending / 0 fail; 00:03:32Z 15 pass / 17 pending; 00:05:49Z 25 pass / 8 pending; 00:08:04Z 30 pass / 3 pending; 00:10:10Z 31 pass / 2 pending; final 34 success.
- **Exact-head green is now satisfied.** The remaining FAIL items in this review (item 4 literal clause, N1 DEFECT-24 production gap) are judgement/scope matters, not CI failures.

**Intermediate head `78be31bd` — run `51201761897`: completed `cancelled` at 23:57:02Z** (new commit `bd7c8eaa` triggered run `51202745982` and superseded it). Last check-run snapshot for `78be31bd`: 10 success (`deep links + widget (Playwright)`, `SEO audit + Lighthouse`, `patient mobile app`, `web, ops, widget, public site`, `secrets`, `workspaces`, `lint + typecheck (api)`, `two-service-prepare`, `changed paths`, `abandon superseded CI`), 22 cancelled (all 10 api-integration, all 10 two-service shards, `api`, `security + edge-case specs`), 1 failure (`ci-required`, consequence of cancelled needs), 1 still in-progress (`two-service` aggregate). **No two-service shard finished on `78be31bd`**; its fix was only verified on `bd7c8eaa` via the same code (the `bd7c8eaa` delta since `78be31bd` does not touch `payOwnerThen`, only the carve-out).

**Historical failing head `71969ea0` — run `51198380967`: failure**, `two-service shard 9/9` failed at `test-two-service/revenue-assurance.int.spec.ts:187` (`expected 200, got 404`) on `POST /api/v1/pay/fake-checkout/${co.paymentId}/complete`; `two-service` aggregate failed; `ci-required` showed SUCCESS only because the aggregate is outside its needs.

**Gate consequence:** the body's own "Remaining before merge" #1 (green CI on `bd7c8eaa`) is now satisfied. Under the coordinator's rule "merge only on our PASS plus exact-head CI", CI is PASS but this review's verdict is not a clean PASS: item 4 remains FAIL on the literal clause and N1 is an acknowledged production gap, so a merge needs an explicit coordinator waiver/deferral for those two unless the author changes the head again.

---

## Quick reproduction pointers (read-only)

```bash
cd /Users/shall/Documents/Peraonal/Work/kiorly-marketplace
git fetch origin refs/pull/465/head:refs/remotes/origin/pr465
git diff --stat 71969ea0 bd7c8eaa                # 10 files, +130/-63
git diff 71969ea0 bd7c8eaa -- apps/api/boundaries/service-route-map.json apps/api/scripts/gen-service-route-map.mjs infra/kx-test-services/Caddyfile.services.snippet
git diff 71969ea0 bd7c8eaa -- apps/api/test/two-service.ts
git show bd7c8eaa:apps/api/src/app.module.ts | grep -n 'PayModule\|PatientPayModule\|MarketplaceServedHandlesModule'
gh run view 51202745982 --repo mshall/kiorly-marketplace
gh pr checks 465 --repo mshall/kiorly-marketplace
```
