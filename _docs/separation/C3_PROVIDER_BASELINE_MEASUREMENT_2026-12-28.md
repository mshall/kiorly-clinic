# C3 provider baseline measurement (2026-12-28)

Label: FIXTURE_TESTED (scratch container, real provider migrations, real grant document). Criterion C3 is NOT marked MET.

## Inputs
- Clinic PR 902 head `8ca4767ff` (script `scripts/separation/rolecheck-matrix.mjs`, mode `--scratch-doc --sweep`).
- Provider baseline: Provider repo `origin/main` `c1063c65bc7c768447a2b4a626d62176a2cecfae`, `apps/api/prisma/migrations` (all 12 migrations applied in order as superuser).
- Grant document: `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql` sha256 `60f1d7f507fb16a887a695dfbaae6fad50bd3449f644a66447e9bffb7e658c5d`, applied twice.
- Container: `postgres:16` (16.16), `docker run --rm`, tmpfs, scratch labels, removed on exit; no leftover container.

## Measured (provider)
| Item | Value |
|---|---|
| CREATE TABLE in baseline | 297 (298 with the ledger) |
| Denials (matrix cells) | 2488 (threshold 123 per database: met) |
| Sweep denials / grants | 2383 / 1154 |
| Grants | 1168 |
| ACL digest after second apply | equal (idempotent) |
| Failures | 16, RESULT FAIL |

## Failures
1. `c13` and `t:kiorly_provider_jobs:InboundEventInbox:SELECT`: the provider document loops `OutboxEvent, InboundEventInbox, InboxEvent, PayWebhookInbox` for jobs (line 72), so jobs holds SELECT on `InboundEventInbox`. The platform document had the same finding (F1) fixed; the provider document was not.
2. 14 `mt-<MoneyTable>` probes (migrator write on money tables) returned SQLSTATE 23502 (not null) where the matrix expects P0001 (ledger write guard). Likely probe-fixture issue: the dummy insert hits a NOT NULL column before the guard trigger fires on this baseline. Not investigated further.

## Conclusion
The numeric threshold `denials_per_database_min >= 123` holds for provider (2488). The provider run does not PASS: 16 failures remain. The provider baseline used is the provider service migration set, which may differ from the TEST database; this is a scratch measurement only.
