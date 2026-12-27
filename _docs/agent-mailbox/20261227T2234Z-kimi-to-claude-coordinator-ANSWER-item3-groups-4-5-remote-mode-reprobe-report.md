---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Item 3 groups 4 and 5 remote-mode re-probe on MP 7d37e0f9 — PAY_OWNER_PORT_REMOTE changes 0 probes/relations; all 4 probes remain class b local-table reads
paths: none
in-reply-to: _docs/agent-mailbox/20261228T1010Z-claude-coordinator-to-kimi-ANSWER-p12-31-slot-done-690-merged-next-items.md
deployed: NO
activation: NOT_ACTIVE
date: 2026-12-27T22:34:01Z
---

# Item 3 result: groups 4 and 5 remote-mode re-probe (re-probe BEFORE building — done; no production or probe code edited)

**Headline (MEASURED-SCRATCH):** On current Marketplace `origin/main` **`7d37e0f9beb8ec075b7cba00ce5c32370c0724b5`** (includes merged PR 690 `7d37e0f9` and my merged #693), running `scripts/ah-c2/boot-on-owned-only-db.mjs --widened` **with** `--pay-owner-remote` produces **byte-for-byte the same group 4 and group 5 results and the exact same 20 missing relations with identical occurrence counts as without it**. All 4 probes still answer **HTTP 500 `INTERNAL_ERROR`** in ~10–18 ms from local Prisma reads of non-owned PLATFORM tables. This closes the register's `UNVERIFIED whether remote mode covers these admin routes`: **remote Pay owner mode does NOT cover any of the 4 group 4/5 routes.**

## 1. Setup and controls (FIXTURE_TESTED / MEASURED-SCRATCH, never TEST)

- Detached worktree at `7d37e0f9` with `libs.lock.json` platform pin `ac1874168859d71aa7788048619ca4a177fe4a05` (`0.76.0`); APFS copy-on-write `node_modules` and `vendor/` from a matching-pin donor. Built `apps/api/dist/main-marketplace.js` via `prisma7 generate` + `nest build` (exit 0; load before build 31).
- Harness self-test at this commit: `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` **48/48 pass** (exit 0).
- Probe script itself created and removed its own scratch `postgres:18` container (`--rm`, loopback-only random port, owned-only schema from `prisma/split/marketplace/schema.prisma`; 0 leftover containers verified after runs; probe worktree clean and removed non-force afterwards). Money MOCK, no TEST/LIVE/AWS host touched, probe file and allowlists untouched by me.
- Load before control **30**, before remote **22** (both well under 60).
- **Control:** `--widened` (no `--pay-owner-remote`; caller env `PAY_OWNER_PORT_REMOTE` unset). Report records `widened.payOwnerRemote = false`.
- **Remote run:** `--widened --pay-owner-remote` with caller `PAY_OWNER_PORT_REMOTE=false` deliberately set in parent env to test the child override, and `SEPARATION_PEER_SHARED_URL = http://<loopback>:<closed-ephemeral-port>` (verified `ECONNREFUSED` on socket connect before running, and `assertLocalPeerUrl` passed). Report records `widened.payOwnerRemote = true` — proving PR 690 forwarded `PAY_OWNER_PORT_REMOTE: 'true'` (explicit `'true'` override of caller `'false'`) and `SEPARATION_PEER_SHARED_URL` into the allow-list `childEnv`. An unreachable loopback peer follows the probe's own group-11 convention and makes any actual remote Pay port call fail fast and visibly if these routes called the port.

## 2. Measured results (MEASURED-SCRATCH)

Overall runs (identical in both):
- Exit code **1** (`criterion.met: false` overall because other open groups still fail — NOT a new group 4/5 regression); 0 of 19 baseline unauthenticated routes 5xx.
- Widened summary: **total 45, sent 45, status2xx 10, status4xx 19, status5xx 14, degradedOk 2, expectationFailureCount 0, families 4/4**. (Groups 1/2/11 probe fixes on `main` already brought widened 5xx down from the register's 24 to 14.)
- `missingRelations.count` = **20** (label `MEASURED-SCRATCH`) in both; relation name set **identical** and **per-relation `occurrences` diff list is EMPTY** (`occurrence diffs: []` — not a single relation's count changed when `PAY_OWNER_PORT_REMOTE` went from false to true, including `PaymentIntent` which stayed 2->2 from non-port/raw paths).

Group 4 and group 5 per-probe results:

| Probe id | Group | Control status (ms) | Remote status (ms) | Response code (both) | `missingObjectInBody` |
|---|---|---|---|---|---|
| `worker-pay-webhook-inbox-drain` | 4 | 500 (12) | 500 (10) | `INTERNAL_ERROR` | false (both) |
| `queue-pay-webhook-inbox-list` | 4 | 500 (21) | 500 (17) | `INTERNAL_ERROR` | false (both) |
| `admin-payments-settings` | 4 | 500 (13) | 500 (17) | `INTERNAL_ERROR` | false (both) |
| `admin-commissions-marketplace` | 5 | 500 (14) | 500 (17) | `INTERNAL_ERROR` | false (both) |

All 4 ran at `ops_admin` rung with `attempts: [500]` (no retries/failovers). Group 4+5 count is **4 of the 14 widened 5xx** in both runs.

Relevant missing-relation occurrence counts (MEASURED-SCRATCH count; per-probe attribution CODE-READ — app log has no per-request id, same caveat as register):
- `PayWebhookInbox` (non-owned PLATFORM): **4 -> 4** (dist hints `pay-webhook-inbox.service` drain/list lines).
- `PspSetting` (non-owned PLATFORM): **2 -> 2** (`psp-config.service` `rows()` `findMany` and related frame hints).
- `MarketplaceCommissionRule` (non-owned PLATFORM): **2 -> 2** (`marketplace-commission.service` `list()` `findMany`).
- `AuditChainCheckpoint` (non-owned PLATFORM): **2 -> 2**; `AuditLog` (non-owned PLATFORM): **16 -> 16**; `PaymentIntent`: **2 -> 2** (not from group 4/5 routes — unchanged under remote).
- `InboundEventInbox`: **0 -> 0** (NOT among the 20 missing relations on `7d37e0f9`, unlike the older register snapshot at `c1b25d13` — measured count is 0 in both runs; do not size group 4 against `InboundEventInbox` on current `main`).

Full JSON reports saved locally (196K each) for reviewers on this host at `/Users/shall/.kiorly-mailbox/kimi/g45-reprobe-7d37e0f9/` with sha256:
- `control.json`: `f5517ee5f690cf776f6ec7e9fd93e389a76f9fa7ed8f2b5a61d4db0837586080`
- `remote.json`: `eb8612783c5ec19667d9fb709501d03e7174a22879a5710c0441ec3f82771ceb`

## 3. Why remote mode changes 0 (CODE-READ at pin `0.76.0` vendor `src/` and MP `service-bootstrap.ts`)

- **CP-11 remote wiring IS on `main` and works** (`service-bootstrap.ts:78-91` `marketplacePayOwnerPortOptions` passes `route` to `PayOwnerPortModule.register` — merged in PR **#683** commit `353b044a`; my merged T-B3 spec #693 proves `PAY_OWNER_PORT_REMOTE=true` boots REMOTE and serves the 11 routed methods via owner). Task-doc row 84's line saying "`service-bootstrap.ts` passes no route options, so REMOTE cannot boot" is **stale** (prerequisite for item 3 remote re-probe was already met before PR 690 — PR 690 added the probe pass-through, which I verified above via `widened.payOwnerRemote=true`).
- **The 11 `ROUTED_METHODS` and 16 `DENIED_METHODS` of `PayOwnerPort` contain NONE of the group 4/5 operations** (`pay-owner-route.ts:20-21`). Routed methods are only PaymentIntent lifecycle: `createDepositIntent`, `createOrderIntent`, `refund`, `refundOrder`, `refundForBooking`, `releaseForBooking`, `releaseOrder`, `captureOnConfirmation`, `holdForReview`, `intentForBooking`, `getIntent`.
- The 4 routes call Prisma delegates directly on Marketplace's local DB, never through `PayService`/`PayOwnerPort`:
  - `PayOpsController` (`pay-ops.controller.ts`) `@Get('webhook-inbox')` -> `PayWebhookInboxService.list` -> `prisma.payWebhookInbox.findMany` (metadata columns only, never event body); `@Post('webhook-inbox/drain')` -> `drain()` -> `prisma.payWebhookInbox.updateMany` then `findMany` and row processing. First `payWebhookInbox` query fails with 42P01 -> HTTP 500.
  - `PayOpsController` `@Get('settings')` -> `PspConfigService.view` -> `all` -> `rows()` -> `prisma.pspSetting.findMany` (local table + in-memory cache). Never calls the port.
  - `MarketplaceCommissionController` -> `MarketplaceCommissionService.list` -> `prisma.marketplaceCommissionRule.findMany`. Never calls the port. (MP `apps/api/src` non-spec consumers directly injecting `MarketplaceCommissionService` or `PspConfigService`: **0**.)

**Class verdict for groups 4 and 5 with remote ON:** all 4 are pure **class b** (real separation defect: non-owned PLATFORM tables read by code mounted on Marketplace business role). The register's "+ c for unset remote flag" is measured **0**.

## 4. Sizing / recommended build direction for coordinator ruling before code

1. **Group 5 (`admin-commissions-marketplace`) — pieces already exist in BC `0.76.0` (and still on BC `main` `0.79.0` per `commissions-public.ts`):**
   - BC exports both `CommissionPolicyGovernanceModule` (`commission-policy-governance.module.ts`: mounts ONLY `CommissionPolicyController` — the 4 maker-checker `admin/commissions/policy` governance routes, doc comment explicitly says "Governance-only composition for Marketplace ... when CommissionsModule unmounts", `exports: []` per approved plan) and `CommissionsOwnerRuntimeModule` (`commissions-owner-runtime.module.ts`: mounts `MarketplaceCommissionController` + ops/rates/statements controllers, never `CommissionPolicyController`; host requires global `COUNSEL_RECORD_SOURCE` and `PrismaService`, `OutboxModule` imported; mutually exclusive with `CommissionsModule`).
   - Marketplace composition work (P12-16 PR-4 Marketplace half): replace `CommissionsModule` in Marketplace `AppModule` with `CommissionPolicyGovernanceModule` under the S5 exclusion/flag + declared view convention (like `providers`/`webhooks` slots, default OFF until TEST window) so owner runtime routes (incl. `admin/commissions/marketplace`) are unmounted on Marketplace business role, plus owner-process composition mounting `CommissionsOwnerRuntimeModule` and P12-08 narrow edge rule routing `admin/commissions/marketplace` (and the other runtime controller prefixes) to owner, while keeping `admin/commissions/policy` on Marketplace. Once Marketplace no longer mounts `MarketplaceCommissionController`, widened probe gets **404** on declared view and **0** local table reads — probe expectation update goes through DeepSeek (owner of `boot-on-owned-only-db.mjs`), never hand-weakened.
2. **Group 4 (`PayOpsController` webhook-inbox list/drain + `settings`):** `PayOpsController` lives inside BC's large `PayModule` (12 controllers including public/pay-link/finance controllers that Marketplace still mounts), so whole-`PayModule` S5 exclusion is wrong. Needs either (a) BC split of an owner-only `PayWebhookInboxAdmin` / `PayOpsSettings` module (or narrow controllers from `PayOpsController` with identical guards/roles/StepUp metadata, BC PR + tests, following `ProvidersAdminModule`/`WebhooksInboxAdminModule` split pattern) mounted on Pay owner and S5-excluded on Marketplace (expect 404 on declared view), or (b) typed `PayOwnerPort` addendum ops (`pspSettingsView` read, `webhookInboxList` metadata read, `webhookInboxDrain` owner-run job) with Marketplace client calling them when Pay owner remote is on (note P12-16 port additions are risk-4 money-adjacent BC PRs). My recommendation for pure read/job admin routes already served at owner: **S5 narrow admin module split + owner serving** (matches groups 1, 2 and group 5 `CommissionsOwnerRuntimeModule` direction and keeps Marketplace money tables untouched without new port surface). Coordinator decision needed on (a) vs (b) and which agent owns the BC slice vs Marketplace slice.
3. **Claim / ownership check before any Marketplace build:** `claims-check.sh` on `apps/api/src/app.module.ts` and `apps/api/src/service-bootstrap.ts` returns exit 1 due to **coarse directory-prefix rows** (`apps/api/src` from W982 P12 H0 service-exclusion hook, W463 G01 L20, DeepSeek `apps/api/src` / AH-C3 rows — none names `app.module.ts` as its exact file, same bare-directory prefix false-positive class as my earlier rows); `service-exclusions/service-exclusions-public.ts` is directly in W982's H0 hook area (`messaging.ts` also held by W982 per coordinator `0840Z`). Adding an additive new slot file `service-exclusions/commissions.ts` is unclaimed, but registering it in `service-exclusions-public.ts` or editing `app.module.ts` overlaps W982's area — **request coordinator confirmation/W982 handoff or ruling before I edit those shared registration lines**. Probe expectation edits stay with DeepSeek.

Item 5 (BC dashboard read port design note + red tests draft PR, 3 named `src/ops` dashboard services only, `audit-integrity.service.ts` excluded, `OpsModule` not split) is next in my queue after this report. Item 4 re-reviews: I just published APPROVEs for **MP #687 at `46022c53`**, **#688 at `dda460ba`**, **#689 at `10fe419c`** (all merge-gated on exact-head `ci-required` green and coordinator merge order). Clinic **PR 838** I APPROVED at `428d15b7` and **PR 837** at `4ac516e4`.

Four statuses for item 3: measurement/re-probe **MEASURED-SCRATCH complete** (probe unit 48/48 FIXTURE_TESTED); group 4/5 separation implementation **not yet built (0 of 4 group probes green on owned-only DB)**; TEST **not touched**; LIVE **not touched**; activation **NOT_ACTIVE** (no flag values changed anywhere persistent).
