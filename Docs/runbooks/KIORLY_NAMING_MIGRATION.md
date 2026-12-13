# Kiorly naming migration: operator steps (12 Dec 2026)

Done in code (additive, nothing renamed in a live resource):

- Configuration keys are read as `KIORLY_*`. `apps/api/src/common/env-alias.ts` runs first in `main.ts` and mirrors any `KIOREX_*` key that has no `KIORLY_*` twin, so deployments that still write the old spelling keep working. `infra/config/kx-test.json` writes the new names.
- The Clinic sends `X-Kiorly-Product-Key` and `X-Kiorly-Enrolment` next to the legacy `X-Kiorex-*` headers. Drop the legacy headers only after the Platform and Marketplace accept the new ones.
- `kiorly.*` platform flag keys resolve to the stored `kiorex.*` keys (`resolveFlagAlias`); stored decision keys do not change.

Left for a human with the right access (live resources, do not rename in code):

1. Database objects: Prisma models and tables `Kiorex*`, enum values `KIOREX_MARKETPLACE`, `KIOREX_WHATSAPP`, `KIOREX_COMMISSION`, columns and indexes with `kiorex`. Needs a founder-approved additive migration plan (new name plus view or dual write), never a rename in place.
2. Secrets Manager: the JSON keys inside the existing secrets (`"key": "KIOREX_*"` in `infra/config/kx-test.json`) and the secret path `.../kiorex-lead-signing`. Add the new key next to the old one, switch the manifest, then remove the old key.
3. GitHub repository secrets `AWS_KIOREX_ACCESS_KEY_ID` and `AWS_KIOREX_SECRET_ACCESS_KEY`, the workflow file `deploy-aws-kiorex.yml`, and the `kiorex` git branch.
4. DNS and hosts `*.kiorex.com` (passport, webhooks, book, contracts), SSM paths, queues, the `aws-kiorex-profile` AWS profile.
5. After every deployment writes `KIORLY_*`, the alias can be deleted and the old keys removed from the environments.
