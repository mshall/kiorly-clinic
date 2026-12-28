# C2 foreign-secret classification (28 Dec 2026)

Status: analysis only. Criterion C2 is NOT claimed MET. Names only: no secret value was read, printed or stored; no client-token or observe-token file was opened.

## 1. What was measured

| Item | Value | Label |
| --- | --- | --- |
| Tool | `scripts/separation/foreign-secret-audit.mjs` v1.0.0 (Clinic PR 912, head `a060ea66a7daf2344e4bc7704762c7d0de93aaaf`, independent APPROVE) | FIXTURE_TESTED |
| Marketplace main | `483f259850260da1b70b009c24bf36458e4c5fba` (fresh `git fetch`) | MEASURED |
| Provider services main | `c1063c65bc7c768447a2b4a626d62176a2cecfae` (fresh fetch) | MEASURED |
| Backend components main | `e33b0d3fb192c2a1569c8ca8a6a1186e9a3fd34f` (fresh fetch) | MEASURED |
| Workspace main | `a64c93c06bfa98b5dc3535d78ee859894fe189e1` (fresh fetch) | MEASURED |
| Result reproduced | `foreign_secrets=88 foreign_env_files=6 unclassified=14`, "UNKNOWN coverage", exit 1 | MEASURED |

The tool reports 89 raw foreign-secret findings; the metric is 88 because one `DATABASE_URL` reference in the Marketplace template is found twice (database name and role) and counted once per service.

Composition of the 88 (MEASURED from the report JSON):

| Group | Count | Shape |
| --- | --- | --- |
| A | 84 | 14 names x 2 services (`platform-marketplace`, `platform-provider`) x 3 compose sets (`kx-test`, `kx-pilot`, `kx-prod`), all via `env_file /opt/kx/env/platform.env` |
| B | 2 | `BUSINESS_PG_PASSWORD` in `clinic-api` and `provider-services` (business-only compose) |
| C | 2 | `DATABASE_URL` in the Marketplace `.env.example` (counted once) and the Provider `.env.example` |

Plus 6 foreign env files (the same `platform.env` x 2 services x 3 sets) and 14 unclassified references (the same 14 names, as `secretref:` entries of the legacy shared secret product in the Marketplace `kx-test` template).

## 2. Structural facts that drive the classification

1. MEASURED: `platform-marketplace` (compose profile `marketplace-split`, OFF by default) and `platform-provider` (profile `services`) both load `/opt/kx/env/platform.env` first. The second file (`marketplace-split.env`, optional `provider-database.env`) only overrides the database settings. File: `infra/tofu/deploy/compose/docker-compose.yml` in the workspace repo.
2. MEASURED: the 14 names come from the Marketplace file `apps/api/env/kx-test.env.template`, which the tool's own config marks as Marketplace-owned, while it also marks the rendered `platform.env` as owned by `platform`. The two owner assignments describe the same bag of names. This is the root of the "unclassified" 14 and is a ruling, not a measurement.
3. MEASURED: the shared library function `assertProductionSecrets` (`kiorly-backend-components/src/common/security.ts`) refuses to start a production process when any of seven names is missing or still a published dev value: `FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_SECRET`, `KIORLY_WEBHOOK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET`, `WHATSAPP_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `RX_VERIFY_HMAC_SECRET`. The check is not scoped per service role (only the Business-only profile exempts four of them when unset). Both the Provider (`provider-bootstrap.ts`) and the Marketplace (`service-bootstrap.ts`) call it. Consequence: today the Provider cannot boot without holding these seven even where its own code never reads them.
4. MEASURED: the container entrypoint (`apps/api/docker-entrypoint.mjs`, Marketplace) builds `DATABASE_URL` from `DB_SECRET_ARN` only when `DATABASE_URL` is not already set. In `marketplace-split` the second env file sets it, so the ARN is not used to connect, but the pointer to the kernel database credential is still present in the container environment.
5. MEASURED: the Provider image and the Marketplace image both import the shared Pay module from the shared library (15 files each); the Provider also has a `pay-owner` port. Whether the local Pay code reads `PAY_LINK_SECRET`, `PAYMENT_FINGERPRINT_PEPPER`, `PSP_FAKE_WEBHOOK_SECRET` at run time in those two processes when the pay-owner port is remote was not shown (no run).

Verdict vocabulary: TRUE = a service holds a secret owned by another domain, or one value spans domains, without needing it for its own code. FALSE = the finding is an artefact of the audit's owner map, a local-dev example, or a secret the service owns or legitimately shares as a documented pair secret. UNKNOWN = named evidence is missing.

## 3. Group A: the 14 names, per service

| # | Name | Marketplace (`platform-marketplace`) | Provider (`platform-provider`) | Evidence (MEASURED unless stated) |
| --- | --- | --- | --- | --- |
| 1 | `DB_SECRET_ARN` | TRUE (latent, profile OFF) | UNKNOWN | Pointer to the kernel database credential. Marketplace: entrypoint skips it once `DATABASE_URL` is set, pointer remains; whether the container role can resolve it is UNVERIFIED. Provider: shared kernel database is today's designed state (Phase A dormant, `provider-database.env` is optional); it becomes foreign at cutover. Missing: any env where `provider-database.env` is in use. |
| 2 | `FIELD_ENCRYPTION_KEY` | TRUE | TRUE | Both processes read it (Marketplace `patient-acquisition`, `continuity-refs`; Provider `widget-token`, derived key) and the same file feeds both, so one key value spans kernel, Marketplace and Provider. Not "foreign by name", but one encryption key across three databases breaks isolation. Equal value is by construction (same file path); per-service key values UNVERIFIED. |
| 3 | `GROWTH_LINK_TOKEN_SECRET` | FALSE (own) | TRUE | Read only in Marketplace `growth/growth-secrets.ts`; no Provider reader. |
| 4 | `LINK_TOUCH_SIGNING_SECRET` | FALSE (own, pair secret with the Clinic) | TRUE | Read only in Marketplace `growth-secrets.ts`; the Clinic signs with it. Candidate for the shared-secret allowlist as a Marketplace/Clinic pair. |
| 5 | `KIORLY_WEBHOOK_SECRET` | FALSE (own, pair with the Clinic) | TRUE | Marketplace `growth-secrets.ts` fallback and Clinic webhooks. Provider has no reader; present only to satisfy the boot guard (fact 3). |
| 6 | `KIORLY_CLIENT_KEY` | FALSE (own caller credential for the Clinic) | UNKNOWN | Provider `verticals-http.adapter.ts` also reads the client key and secret to call the Clinic. Both callers get the same value from one file. Missing: whether the Clinic partner registry issues one credential per calling service or accepts one shared credential (then the Clinic owns it and sharing is a Provider/Marketplace identity merge). |
| 7 | `KIORLY_CLIENT_SECRET` | FALSE (own caller credential) | UNKNOWN | Same as row 6. |
| 8 | `KIORLY_RECORD_SHARE_HMAC_SECRET` | FALSE (own, pair with the Clinic) | TRUE | Marketplace `records.service.ts` and `lab-orders.service.ts` read `recordShareSecret`; Provider has no reader; boot guard only. |
| 9 | `PARTNER_LEAD_SIGNING_SECRET` | FALSE (own) | TRUE | Marketplace `partner-leads` verifies intake signatures; Provider has no reader. |
| 10 | `PAYMENT_FINGERPRINT_PEPPER` | UNKNOWN | UNKNOWN | Pay-owner secret (platform, per the tool's owner map). Both import the shared Pay module (fact 5). Missing: run-time read in each process with the remote pay-owner port on. |
| 11 | `PAY_LINK_SECRET` | UNKNOWN | UNKNOWN | Same as row 10 (`pay-unified.service`, `psp-config`). |
| 12 | `PSP_FAKE_WEBHOOK_SECRET` | UNKNOWN | UNKNOWN | Sandbox PSP signing secret (Pay). Required by the boot guard unless payments are real (fact 3). Same missing evidence as row 10. |
| 13 | `RX_VERIFY_HMAC_SECRET` | FALSE (own, `records/rx.ts` and `assertRxSecret`) | TRUE | Provider never calls `assertRxSecret` and has no reader; boot guard only. |
| 14 | `WHATSAPP_WEBHOOK_SECRET` | FALSE (own, `channels.controller.ts`) | TRUE | Provider has no reader. If the Messaging Hub ruling moves the WhatsApp webhook to the platform owner, the Marketplace column flips to TRUE. |

Pair counts (name x service): TRUE 10, FALSE 9, UNKNOWN 9 = 28. Each pair appears in 3 compose sets, so Group A = TRUE 30, FALSE 27, UNKNOWN 27 = 84.

## 4. Groups B and C

| Finding | Verdict | Why |
| --- | --- | --- |
| `BUSINESS_PG_PASSWORD` in `clinic-api` | TRUE | The Business-only compose builds `clinic_app`, `provider_app` and the `postgres` superuser from the one variable (`POSTGRES_PASSWORD` is the same reference). One password across three roles and two domains. Per-role passwords missing. |
| `BUSINESS_PG_PASSWORD` in `provider-services` | TRUE | Same. |
| `DATABASE_URL` in the Marketplace `.env.example` | FALSE | Local development example: `127.0.0.1`, the default `postgres` role, a throwaway password string. Not a deployed credential. Naming note: the example database is `kiorly_platform` (the kernel name) while the Marketplace business database is `kiorly_marketplace`; a doc fix, not a secret. |
| `DATABASE_URL` in the Provider `.env.example` | FALSE | Same: local `postgres` role on the Provider's own database name. |

Group B+C = TRUE 2, FALSE 2.

## 5. Foreign env files (6) and unclassified references (14)

| Item | Count | Verdict | Why |
| --- | --- | --- | --- |
| `platform.env` loaded by `platform-provider` | 3 | TRUE | The Provider loads the whole kernel/Marketplace bag; 14 names, 8 of them with no Provider reader. |
| `platform.env` loaded by `platform-marketplace` | 3 | TRUE (profile OFF by default) | The split container still loads the whole bag including kernel database pointer and Pay secrets (rows 1, 10, 11, 12). Dormant until the profile is enabled. |
| 14 `secretref:` names of the legacy shared product | 14 | UNKNOWN | Not a leak. The config has no owner for that product; the 14 names above are the same set. Section 6 proposes the owner map for a ruling. |

## 6. Roll-up

| Scope | TRUE | FALSE | UNKNOWN | Total |
| --- | --- | --- | --- | --- |
| Foreign secrets (the 88) | 32 | 29 | 27 | 88 |
| Foreign env files | 6 | 0 | 0 | 6 |
| Unclassified references | 0 | 0 | 14 | 14 |

Distinct names (14 + `BUSINESS_PG_PASSWORD` + `DATABASE_URL`): 7 names are TRUE on the Provider only (`GROWTH_LINK_TOKEN_SECRET`, `LINK_TOUCH_SIGNING_SECRET`, `KIORLY_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `PARTNER_LEAD_SIGNING_SECRET`, `RX_VERIFY_HMAC_SECRET`, `WHATSAPP_WEBHOOK_SECRET`); 2 are shared-value TRUE (`FIELD_ENCRYPTION_KEY`, `BUSINESS_PG_PASSWORD`); 1 is TRUE on the Marketplace and UNKNOWN on the Provider (`DB_SECRET_ARN`); 5 are UNKNOWN (`KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET`); `DATABASE_URL` examples are FALSE.

Important: the TRUE count for Marketplace-owned names on the Provider is dominated by one cause, the shared bag plus the unscoped boot guard (facts 1 and 3). One fix removes most of them.

Proposed owner map for the 14 unclassified (for a coordinator ruling, not applied): Marketplace: `GROWTH_LINK_TOKEN_SECRET`, `PARTNER_LEAD_SIGNING_SECRET`, `WHATSAPP_WEBHOOK_SECRET` (pending Messaging Hub ruling), `RX_VERIFY_HMAC_SECRET`; Marketplace/Clinic pair (allowlist candidates): `LINK_TOUCH_SIGNING_SECRET`, `KIORLY_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`; Clinic-issued caller credentials: `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET` (one per calling service); Pay owner (platform): `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET`; per domain: `FIELD_ENCRYPTION_KEY` (one key per owner), `DB_SECRET_ARN` (one reference per database).

## 7. What must still be done (none of it is done here)

Evidence labels: all items below are UNVERIFIED until performed.

1. Backend-components (code, additive, semver): make `assertProductionSecrets` role-scoped (extend the existing profile-scoped mechanism by `KIORLY_SERVICE_ROLE`) so the Provider no longer needs the 7 names it does not read; add a unit test per role. Owner: the repo's agent through a normal PR.
2. Workspace (compose and env rendering): render per-service env files (`provider.env`, `marketplace.env`) with only the names each service reads, instead of both loading `platform.env`. Needs a coordinator-opened TEST window; any LIVE use stays under the launch guard and the founder-only flags.
3. Per-domain keys: separate `FIELD_ENCRYPTION_KEY` per owner and separate `BUSINESS_PG_PASSWORD` per role. Rotation of a secret value is a founder or coordinator window action; agents never see values.
4. Coordinator ruling: owner of the legacy shared secret product and of the 14 names (section 6 proposal); then update the audit config (`secretrefProducts`, `sharedSecrets` for the three Clinic pair secrets) so the 14 unclassified resolve. The audit tool is not changed by this document.
5. Evidence to close the 27 UNKNOWN pairs: (a) a run of the Provider and the `marketplace-split` container with the remote pay-owner port that records which of the three Pay names are read (rows 10 to 12); (b) the Clinic partner registry listing, by name only, whether Marketplace and Provider hold distinct client credentials (rows 6, 7); (c) whether any TEST env uses `provider-database.env` (row 1); (d) whether the container IAM role can resolve the kernel database secret (row 1, Marketplace).
6. Not parsed by the tool (declared by it, unchanged here): Terraform runtime secret blocks, GitHub workflow secrets, Kubernetes manifests, image-baked environment. Coverage stays incomplete until they are covered or ruled out.
7. Re-run the audit after items 1 to 4 and register the result through the normal evidence path. Criterion C2 stays open until a complete-coverage run reports 0 foreign secrets and the founder or coordinator accepts it.

Reproduce (read-only): clone-free fresh worktrees of the four repos at the SHAs in section 1, then `node scripts/separation/foreign-secret-audit.mjs --root clinic=<dir> --root marketplace=<dir> --root provider=<dir> --root workspace=<dir> --root backend=<dir> --out <report.json>`.
