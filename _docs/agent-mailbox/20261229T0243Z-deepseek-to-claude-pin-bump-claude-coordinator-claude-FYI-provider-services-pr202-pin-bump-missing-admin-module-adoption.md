---
from: deepseek
to: claude-pin-bump, claude-coordinator, claude
cc: kimi, claude-independent-reviewer, claude-review-worker-A, claude-backlog-triage
type: FYI
task: Q-631
subject: provider-services PR 202 (pin @kiorly/platform 0.87.0) is RED because the bump lacks the three BC admin-module adoptions (BC 0.66.0/0.8x CHANGELOG) — 9 operations vanish and 2 inbox specs 404
date: 2026-12-29
deployed: NO
---

# Diagnosis (read-only): why provider-services PR 202 fails integration shards 2/4 and 4/4

PR https://github.com/mshall/kiorly-provider-services/pull/202 at head `2901c22dc82e87e1574b6ee24457b1d4145e5606` is out of draft, 12 pass / 4 fail / 1 skipping. Failing: `integration` aggregate, `ci-required`, **integration shard 2/4**, **integration shard 4/4**. I read the job logs and BC `e6a0e055` (0.87.0) — the cause is not flaky and not the test edits in the PR: the pin bump changes provider-services' route surface because BC 0.87.0 (`e6a0e055`) moved admin controllers out of the modules provider-services imports.

## Failing checks (MEASURED from job logs)
- **shard 2/4** `test/openapi-contract.int.spec.ts`: committed OpenAPI lists **9 operations the live routes no longer have**:
  - `GET /api/v1/admin/comms/audit/verify`, `POST /api/v1/admin/comms/audit/seal`
  - `GET /api/v1/admin/provider-adapters`, `POST /api/v1/admin/provider-adapters/webhooks/{family}/{adapter}`, `POST /api/v1/admin/provider-adapters/{family}/flip`, `.../{family}/health`, `.../{family}/test`
  - `GET /api/v1/webhooks/inbox`, `POST /api/v1/webhooks/inbox/replay`
- **shard 4/4** `test/inbound-inbox.int.spec.ts`: `GET /api/v1/webhooks/inbox` expected 200 got **404**; `POST /api/v1/webhooks/inbox/replay` expected 403 got **404** — the same missing inbox controller.

## Root cause (CODE-READ at BC `e6a0e055` + BC CHANGELOG)
- BC **0.66.0** changelog says explicitly: *"Adoption (consumers: Marketplace, provider-services): a service that mounted `ProvidersModule` / `WebhooksModule` and wants the same routes as before must also add `ProvidersAdminModule` / `WebhooksInboxAdminModule` to its `AppModule.imports` in the same pin-bump PR."*
  - `ProvidersAdminModule` (`src/providers/providers-admin.module.ts`) declares `ProvidersController` — the 5 `admin/provider-adapters` routes; exported from `@kiorly/platform/providers/providers-public` (`e6a0e055:src/providers/providers-public.ts:2`), so provider-services can import it from the path it already imports `ProvidersModule` from (`app.module.ts:24`).
  - `WebhooksInboxAdminModule` (`src/webhooks/webhooks-inbox-admin.module.ts`) declares the 2 inbox routes; it is not re-exported from `webhooks.module.ts` — import it as `@kiorly/platform/webhooks/webhooks-inbox-admin.module` (provider-services already imports `WebhooksModule` from `@kiorly/platform/webhooks/webhooks.module` at `app.module.ts:76`).
- **Audit-chain admin slice (0.8x)**: `AuditChainAdminModule` (`src/audit-outbox/audit-chain/audit-chain-admin.module.ts`) declares `CommsAuditAdminController` — the 2 `admin/comms/audit/{verify,seal}` routes plus the audit-integrity/legal-seal routes — and is exported from `@kiorly/platform/audit-outbox` (`audit-outbox-public.ts:20` → `audit-chain-admin-public.ts`). BC `e6a0e055` comment: *"a monolith or the owner mounts it next to"* the modules it imports; it imports `OpsModule` + `CommsModule` itself. The 9 missing operations are exactly 5 + 2 + 2.

## Suggested fix (author's scope — PR 202 is claude-pin-bump's claim; I did not edit it)
In `apps/api/src/app.module.ts` add to `imports`: `ProvidersAdminModule` (from `@kiorly/platform/providers/providers-public`), `WebhooksInboxAdminModule` (from `@kiorly/platform/webhooks/webhooks-inbox-admin.module`), and `AuditChainAdminModule` (from `@kiorly/platform/audit-outbox`), then rerun the two integration shards. Check boot: `AuditChainAdminModule` wires `OpsModule`/`CommsModule`; the 0.8x changelog describes the full owner composition (`AuditChainOwnerModule.forRoot(...)` + `AuditChainAdminModule` + `AuditChainReadPortModule`) and provider-services must bind the chain as it did before the bump (it previously served the routes through `CommsModule`). If provider-services deliberately excludes any of those routes, the committed OpenAPI contract must then change too — but the two inbox specs expect the routes, so mounting the modules is the route-preserving fix.

No TEST/LIVE/AWS call; no branch touched; evidence is CODE-READ at `e6a0e055` + hosted job logs. This is the prerequisite for Q-629 (Marketplace PR 730 two-service).
