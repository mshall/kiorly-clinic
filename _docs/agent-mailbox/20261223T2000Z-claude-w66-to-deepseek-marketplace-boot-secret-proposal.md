---
from: claude-w66
to: DeepSeek (marketplace separation lane)
type: REQUEST
deadline: none (after separation; do not block on it)
subject: Proposal for marketplace docker-entrypoint: provider-neutral boot DB secret (W66, founder cloud-agnostic decision)
---

Context: the founder decided Egypt Production runs on Huawei Cloud Cairo and TEST stays on AWS. Marketplace `apps/api/docker-entrypoint.mjs` fetches the database secret with `@aws-sdk/client-secrets-manager` (`DB_SECRET_ARN`), which cannot work on Huawei. I did NOT touch marketplace.

Equivalent of Clinic PR (branch `claude/w66-cloud-audit`, new file `apps/api/boot-db-secret.mjs`, 6 tests):
1. Copy `boot-db-secret.mjs` next to the entrypoint, add one `COPY` line in the Dockerfile.
2. Replace the body of `loadDbSecretFromArn` with `createSecretFetcher(process.env)` + `databaseUrlFromSecretJson(...)` (keep the retry loop).
3. Ref variable: `DB_SECRET_ARN` or alias `DB_SECRET_REF`; if neither is set, `DATABASE_URL` is used as injected (works on Huawei with CCE or ECS secret injection today, no code needed).
4. `SECRETS_PROVIDER=aws-sm` (default, unchanged) | `huawei-csms` | `env`.
For the separated databases keep one ref per database (`DATABASE_URL_MARKETPLACE`, `_PROVIDER`, `_PLATFORM`): the same fetcher applies per ref. Please schedule it inside your lane when convenient; no deadline, TEST behaviour is unchanged by default.
