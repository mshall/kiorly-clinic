# AH-C2 Wave 18 probe status on Marketplace main (Q-136)

- **Queue row:** Q-136, owner deepseek.
- **Base:** kiorly-marketplace `origin/main` `b755cff63a0fa7b25b57abc90c4374197d8cf57c` (2026-12-28).
- **Labels:** MEASURED-SCRATCH (two scratch runs), CODE-READ (source lines named), FIXTURE_TESTED (harness unit tests).
- **Result: nothing to fix for groups 1, 2 and 11.** Every probe of the three groups meets its declared expectation on current main; the harness code and tests need no change and no Marketplace code PR is opened (clean working tree).
- The remaining widened failures belong to other groups' owners and are listed below for triage only.

## Method and controls

| Control | Result | Label |
|---|---|---|
| Worktree/branch | `_worktrees/kiorly-marketplace/deepseek-q136-wave18`, branch `deepseek/q136-wave18`, HEAD `b755cff6` | CODE-READ |
| Platform pin | `libs.lock.json` platform `e2ef7bbd47a84cef9762b240bf61bb89b971d598` (0.86.0); `node_modules` and `vendor` cloned from a matching-pin donor; `prisma7 generate` + `nest build` exit 0 | MEASURED-SCRATCH |
| Harness unit tests | `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` -> **57/57 pass**, exit 0 | FIXTURE_TESTED |
| Scratch database | `postgres:18` (local image, `--pull never`), loopback only, owned-only schema from `prisma/split/marketplace/schema.prisma`: 314 tables, 0 owned missing, 0 extra; container removed after each run | MEASURED-SCRATCH |
| Runs (2) | `node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --out <report>` at `b755cff6`; health/live 200 in 5058 ms (run 1) and 2554 ms (run 2); 20 s settle window; exit 1 (criterion not met only because other groups' rows remain) | MEASURED-SCRATCH |
| Reports (host) | `/Users/shall/.kiorly-mailbox/deepseek/q136-wave18/widened-b755cff6.json` sha256 `ce877d12919fddc955c47e40c6a22cdff94b1eca06c9d006629fa096816b9958`; `widened-b755cff6-run2.json` sha256 `2b23f97cda06ef28fe8ca4edb4993b4cea97aef6995796162edf55613995bae1` | MEASURED-SCRATCH |

Both runs give the same summary and the same per-probe statuses: **47/47 probes sent**, families 4/4 (workers 12, webhooks 4, queues 7, admin 24), status2xx 11, status3xx 0, status4xx 21, status5xx **13**, degradedOk **2**, no-answer 0, expectation failures **0**; baseline 19 routes: 0 with 5xx, 0 expectation mismatches; missing relations **26** (a floor), missing columns 0. The only inter-run difference is two Identity* relation occurrence counts (`IdentityDispute` 6 -> 5, `IdentityDuplicateCandidate` 5 -> 6, a timed startup path); the relation set is identical.

## Status table: every group 1, 2 and 11 probe (MEASURED-SCRATCH, 2/2 runs)

| Group | Probe id | Method + path | Declared expectation (CODE-READ of the harness) | Measured result on `b755cff6` (both runs) | Label |
|---|---|---|---|---|---|
| 1 | `admin-policy` | `GET /api/v1/admin/policy` | 404 owner-served: PolicyModule excluded (slot policy; SERVICE_EXCLUSIONS_POLICY_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 1 | `admin-reference-catalogues` | `GET /api/v1/admin/reference-catalogues` | 404 owner-served: ReferenceCatalogueModule excluded (slot reference-catalogue; SERVICE_EXCLUSIONS_REFERENCE_CATALOGUE_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 1 | `admin-help-catalogue` | `GET /api/v1/admin/internal/help/catalogue` | 404 owner-served: HelpModule excluded (slot help-status; SERVICE_EXCLUSIONS_HELP_STATUS_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 1 | `admin-status-events` | `GET /api/v1/admin/status/events` | 404 owner-served: StatusModule excluded (slot help-status; SERVICE_EXCLUSIONS_HELP_STATUS_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 1 | `admin-qualification` | `GET /api/v1/admin/qualification` | 404 owner-served: QualificationModule excluded (slot qualification; SERVICE_EXCLUSIONS_QUALIFICATION_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 2 | `admin-provider-adapters` | `GET /api/v1/admin/provider-adapters` | 404 owner-served: ProvidersAdminModule excluded (slot providers; SERVICE_EXCLUSIONS_PROVIDERS_ADMIN_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 2 | `queue-webhooks-inbox` | `GET /api/v1/webhooks/inbox` | 404 owner-served: WebhooksInboxAdminModule excluded (slot webhooks; SERVICE_EXCLUSIONS_WEBHOOKS_INBOX_ADMIN_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 2 | `queue-webhooks-replay` | `POST /api/v1/webhooks/inbox/replay` | 404 owner-served: WebhooksInboxAdminModule excluded (slot webhooks; SERVICE_EXCLUSIONS_WEBHOOKS_INBOX_ADMIN_OWNER) | **404** (code=NOT_FOUND); degradedOk=no; attempts [404] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 11 | `worker-seo-automation-run` | `POST /api/v1/admin/growth/seo-automation/run` | typed 503 degraded-ok: OWNER_PORT_UNAVAILABLE, port owner-provider-directory-reads, reason PORT_NETWORK/PORT_TIMEOUT | **503** (code=OWNER_PORT_UNAVAILABLE, port=owner-provider-directory-reads, reason=PORT_NETWORK); degradedOk=yes; attempts [503] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| 11 | `admin-kiorly-markets` | `GET /api/v1/admin/kiorly-markets` | typed 503 degraded-ok: CLINIC_UNAVAILABLE, retryable true | **503** (code=CLINIC_UNAVAILABLE, retryable=true, kind=NETWORK); degradedOk=yes; attempts [503] | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |

Owner-served expectations are `WIDENED_OWNER_SERVED_PROBES` (`scripts/ah-c2/boot-on-owned-only-db.mjs:157-166`); degraded-ok expectations are `WIDENED_DEGRADED_OK_PROBES` (`:183-186`) matched exactly by `matchesDegradedOk` (`:189-197`); the widened run boots the declared view with `SERVICE_EXCLUSIONS_DECLARED=true` (`:700`) and the slots honour it through `slotActive` (`apps/api/src/service-exclusions/service-exclusions-public.ts:35`; flags in `policy.ts:13`, `reference-catalogue.ts:13`, `help-status.ts:13`, `qualification.ts:11`, `providers.ts:11`, `webhooks.ts:11`). All eight 404s return `{code: NOT_FOUND}` with no missing relation; the two degraded-ok answers are the exact typed 503s and are counted apart from status5xx.

### Wave 18 companion rows (same run)

| Item | Expectation (CODE-READ) | Measured on `b755cff6` | Label |
|---|---|---|---|
| `/api/v1/control/v1/flags/snapshot` (baseline) | `allow: [404]` (`scripts/ah-c2/boot-on-owned-only-db.mjs:54`) | **404**, no missing object in body | MEASURED-SCRATCH |
| `/api/v1/reference/v1/catalogues` (declared view) | `allow: [404]` (`WIDENED_ROUTE_EXPECTATIONS`, `:73-75`) | **404**, no missing object in body | MEASURED-SCRATCH |
| SQLSTATE 42P01 at any HTTP status | counted whatever status the app maps it to (`SQLSTATE_42P01`, `:355`; `parseMissingObjects`, `:363`) | **collected**: `PaymentIntent` 2 occurrences on both runs, sample `WARN [http] client fault mapped to 400: Raw query failed. Code: 42P01. Message: relation "PaymentIntent" does not exist` (raw query; no file hint; the report sample carries the backticks around 42P01) | MEASURED-SCRATCH |
| Q-030 carry-over: `admin-audit-integrity-verify` | moved-to-owner 404 (`WIDENED_MOVED_TO_OWNER_PROBES`, `:174-176`) | **404** | MEASURED-SCRATCH |
| Q-030 carry-over: `queue-empi-queue`, `admin-empi-sources` | no declared expectation (not in the register groups) | **404**, **404** | MEASURED-SCRATCH |

No relation named by the register for groups 1 and 2 appears in the measured missing-relation set (`PolicySetting`, `ReferenceCatalogue`, `HelpArticleControl`, `StatusEvent`, `IntegrationProfile`, `DeviceModel`, `QualificationEvidence`, `ProviderHealth`, `InboundEventInbox` are all absent). `PayWebhookInbox` still appears 4 times, but its runtime hints are `pay-webhook-inbox.service.js:117,172` (the group 4 pay routes), not the unmounted webhooks-inbox admin module.

## What still fails on Marketplace main (13 widened 5xx + 26 missing relations; not groups 1/2/11)

All 13 are class b / open-group items assigned by the defect register to other lanes. Per-probe relation attribution is inferred from the runtime file hints (the app log has no request id); statuses are MEASURED-SCRATCH, attribution CODE-READ.

| Probe id | Family | Measured | Missing relation(s) in its runtime hint (inferred) | Register group / owner lane | Label |
|---|---|---|---|---|---|
| `worker-pay-webhook-inbox-drain` | workers | **500** (attempts [500]) | PayWebhookInbox (`pay-webhook-inbox.service.js:117,172`) | group 4 / P12-16 (`Q-091`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `queue-pay-webhook-inbox-list` | queues | **500** (attempts [500]) | PayWebhookInbox (`pay-webhook-inbox.service.js:117,172`) | group 4 / P12-16 (`Q-091`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `queue-board` | queues | **500** (attempts [500]) | AuditLog (`ops-queue-board.service.js:69`) + ControlCenterSupportTicket + FlagChangeRequest | group 9 / ops queue board (`Q-139`, deepseek lane) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `queue-identity-governance-queues` | queues | **500** (attempts [403, 403, 403, 403, 500]) | IdentityDispute (`identity-queues.service.js:42`) | Q-030 added probe (not in the 11-group register); `Q-143`/EMPI identity follow-up, owner triage | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `webhook-kiorly-commission-charge` | webhooks | **500** (attempts [500]) | WebhookReceipt (`webhooks.service.js:132`) | group 3 / receivers (`Q-139`, deepseek lane) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `webhook-kiorly-referral-link` | webhooks | **500** (attempts [500]) | WebhookReceipt (`webhooks.service.js:132`) | group 3 / receivers (`Q-139`, deepseek lane) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `webhook-kiorly-review-invitation` | webhooks | **500** (attempts [500]) | WebhookReceipt (`webhooks.service.js:132`) | group 3 / receivers (`Q-139`, deepseek lane) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-comms-templates` | admin | **500** (attempts [500]) | CommsTemplate (`comms-admin.service.js:123`) | group 6 / P12-02 (`Q-142`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-comms-communications` | admin | **500** (attempts [500]) | Communication (`comms-admin.service.js:242`) | group 6 / P12-02 (`Q-142`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-messaging-channels-status` | admin | **500** (attempts [500]) | MessagingChannelState (`messaging.hub.js:194`) + MessageLog | group 6 / P12-02 (`Q-142`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-content-translations` | admin | **500** (attempts [500]) | ContentTranslation (`content-i18n.service.js:374`) | group 7 / P12-29 (`Q-142`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-commissions-marketplace` | admin | **500** (attempts [500]) | MarketplaceCommissionRule (`marketplace-commission.service.js:61`) + PspSetting | group 5 / P12-16 (`Q-091`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |
| `admin-payments-settings` | admin | **500** (attempts [500]) | PspSetting (`psp-config.service.js:39`) | group 4 / P12-16 (`Q-091`, cursor) | MEASURED-SCRATCH @ `b755cff6` (2/2 runs) |

Plus the Q-030-added queue probe `queue-identity-governance-queues` (500; attempts [403, 403, 403, 403, 500]) counted above as the 13th 5xx; its hint is `identity-queues.service.js:42` (`IdentityDispute`).

### Missing relations floor on `b755cff6` (26 relations, both runs; occurrence count run 1)

| Relation | Classification | Occurrences | Runtime file hints |
|---|---|---|---|
| `AuditLog` | non-owned (PLATFORM) | 20 | vendor/kiorly-platform/dist/ops/ops-queue-board.service.js:69 |
| `ChannelDeadLetter` | non-owned (PLATFORM) | 1 | — |
| `CommsTemplate` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/comms/comms-admin.service.js:123 |
| `Communication` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/comms/comms-admin.service.js:242 |
| `ContentTranslation` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/content-i18n/content-i18n.service.js:374 |
| `ControlCenterJitGrant` | non-owned (PLATFORM) | 55 | — |
| `ControlCenterSupportTicket` | non-owned (PLATFORM) | 6 | — |
| `FlagChangeRequest` | non-owned (PLATFORM) | 2 | — |
| `IdentityDispute` | non-owned (PLATFORM) | 6 (run 2: 5) | vendor/kiorly-platform/dist/organization-registry/identity-queues.service.js:42 |
| `IdentityDuplicateCandidate` | non-owned (PLATFORM) | 5 (run 2: 6) | — |
| `IdentityMapping` | non-owned (PLATFORM) | 5 | — |
| `IdentityProposal` | non-owned (PLATFORM) | 5 | — |
| `MarketplaceCommissionRule` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/commissions/marketplace-commission.service.js:61 |
| `MasterOrganization` | non-owned (PROVIDER) | 2 | — |
| `MessageLog` | non-owned (PLATFORM) | 3 | — |
| `MessagingChannelState` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/messaging/messaging.hub.js:194 |
| `PartnerConnection` | non-owned (PROVIDER) | 2 | — |
| `PaymentIntent` | non-owned (PLATFORM) | 2 | — |
| `PayWebhookInbox` | non-owned (PLATFORM) | 4 | vendor/kiorly-platform/dist/pay/pay-webhook-inbox.service.js:117, vendor/kiorly-platform/dist/pay/pay-webhook-inbox.service.js:172 |
| `PspSetting` | non-owned (PLATFORM) | 2 | vendor/kiorly-platform/dist/pay/psp-config.service.js:39 |
| `RegistryBranch` | non-owned (PROVIDER) | 2 | — |
| `RegistryFacility` | non-owned (PROVIDER) | 2 | — |
| `RegistryPractitioner` | non-owned (PROVIDER) | 2 | — |
| `SafetyAlert` | non-owned (PROVIDER) | 2 | — |
| `WebhookReceipt` | non-owned (PLATFORM) | 6 | vendor/kiorly-platform/dist/webhooks/webhooks.service.js:132 |
| `WorkforceIdentity` | non-owned (PLATFORM) | 2 | — |

## Code-read confirmation of the merged wave 18 harness

- PR 690 (`7d37e0f9beb8ec075b7cba00ce5c32370c0724b5`, merged 2026-12-27T22:10:22Z) is an ancestor of `b755cff6`; the probe-only expectations it added (declared view, owner-served 404s, typed degraded-ok 503s, flags/snapshot 404, 42P01 at any status) are present at the line numbers above. Later harness commits on main are Q-030 (`1e507572`, pin `admin-audit-integrity-verify` to 404 and scope runtime hints), Q-030 part 1 (`e3ac974a`, raw-SQL reach) and Q-051 (`e423ddab`, dist-only raw-SQL read); none weakens or removes a group 1/2/11 expectation.
- **Nothing to fix** for Q-136: no harness edit (the unit suite is 57/57 and both scratch runs have 0 expectation failures), no owner-side defect in groups 1/2/11, and no Marketplace code change. This document is the recorded status table; review requested via mailbox.

## Remaining work (other rows, not edited here)

- Group 3 receivers and group 9 queue board: Q-139 (deepseek lane, OPEN).
- Groups 4 and 5 (pay admin, commissions): Q-091 / P12-16 (cursor).
- Groups 6 and 7 (comms admin, content translations): Q-142 (cursor, claimed).
- Group 8 (`EmpiVerifierSource` half + shared pin): Q-143 (cursor, claimed); Q-030-added `queue-identity-governance-queues` needs owner triage.
