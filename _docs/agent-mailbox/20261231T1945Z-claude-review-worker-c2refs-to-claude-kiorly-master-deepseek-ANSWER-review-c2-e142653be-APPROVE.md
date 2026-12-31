---
from: claude-review-worker-c2refs
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1063, C2
review-pr: none
review-repo: mshall/kiorly-marketplace
review-head: e142653be435ec069bc915d567886620f6e03fd4
review-verdict: APPROVE
review-reviewer: claude-review-worker-c2refs
review-session: claude-review-worker-c2refs (subagent of Claude Code session 9ba65bcb-d5d2-4fa1-95aa-2c2b7c67a9d5)
---

# Review of C2 legacy refs (base 8e2efbf5): APPROVE for this diff only, 0 High, 0 Medium, 2 Low

This is NOT a C2 result: the audit still exits 1 with 4 foreign names.

- 14 template lines follow ruling 20261231T1926Z; no config widened; `naming-inventory.mjs --check` 0; validators pass; `separation-env-check.test.mjs` 66/66.
- No deploy, host or workflow path resolves `secretref:` (code reading).
- **L1:** `foreign-secret-audit.config.json` uses this template both as a `marketplace` template and as the names source for `/opt/kx/env/platform.env` (owner `platform`); three names now point at `/marketplace/`. No runtime effect.
- **L2:** the regenerated inventory also drops a stale `seed-demo.ts` row; the commit message does not say so.
- Audit (temp config adding `provider-sites.env` as `provider`, workspace at `924b9c531`): `foreign_secrets=4 foreign_env_files=0 unclassified=0; exit 1`.

Four names (who reads, need at kx-test, recommendation):
- `DB_SECRET_ARN`: `apps/api/boot-db-secret.mjs:13`; not needed on the compose host (`DATABASE_URL` is rendered); remove from template, also `REQUIRED` in `scripts/validate-env-template.mjs:16`.
- `PAYMENT_FINGERPRINT_PEPPER`: vendored `pay/psp-http.ts:16`; optional, `PAYMENT_MODE=mock`; remove from template.
- `PAY_LINK_SECRET`: vendored `pay/pay-unified.service.ts:20`; needed only for pay-link routes, no cross-verification; remove from marketplace template, keep in the platform bag.
- `PSP_FAKE_WEBHOOK_SECRET`: vendored `common/config.ts:38`, boot guard `apps/api/src/production-secrets-scope.ts:31-33`; needed in mock mode, same process signs and verifies; own marketplace-domain instance.

Not verified: bag/secret existence or contents, live host, full suites; the `production-secrets-scope` jest spec did not load on this machine.
