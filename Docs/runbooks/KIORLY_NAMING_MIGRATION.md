# Kiorly naming migration: operator steps (updated 20 Dec 2026)

Founder rule: every legacy-brand name becomes Kiorly, no standing aliases on wire names, additive for data.

Done in code (Clinic rename PR):

- Configuration keys are read as `KIORLY_*` only. The env alias bridge (`common/env-alias.ts`) is removed: every deployment must write `KIORLY_*` before this release is deployed.
- Prisma models, fields and enum members use Kiorly names; no table, column or enum label was renamed (`@@map` / `@map`). Migration `20271231210000_brand_values_kiorly` rewrites stored values (batched, idempotent) and JSON keys; it can be re-run after a rolling deploy.
- Signed-request headers for the product key and the enrolment code come from the pinned `@kiorly/contracts` constants (`apps/api/src/common/contract-wire.ts`); every other header is `X-Kiorly-*`.
- `apps/api/src/common/contract-wire.ts` is the ONLY file that writes the previous spelling (event enums, two flag keys and their parents, review-reply field, provider-onboarding spec file name). Delete its pairs when the Clinic consumes contracts 2.0.0 and engines 1.0.0.

Left for a human with the right access:

1. Secrets Manager `/kx/test/clinic`: add `KIORLY_OIDC_CLIENT_SECRET`, `KIORLY_OUTBOX_WEBHOOK_SECRET`, `KIORLY_MARKETPLACE_CLIENT_KEY`, `KIORLY_MARKETPLACE_CLIENT_SECRET` (the manifest `infra/config/kx-test.json` now reads them), then remove the old keys. The lead-signing secret container is now `/<product>/<env>/kiorly-lead-signing` (tofu creates it; set the value; remove the old container).
2. OIDC bearer audience `kiorly-api` must be issued by Passport (kiorly-account config) before tokens are accepted.
3. OpenTofu state bucket and KMS alias (`kiorex-tofu-state-*`, `alias/kiorex-tofu-state`) and the `kiorex.com` Route 53 zone are physical resources: moving them needs a state migration / plan by the infra owner, so those lines were kept.
4. Local: AWS CLI profile `aws-kiorly-profile`, the `kiorly` git branch, workspace directory `kiorly-v2`.
