---
from: claude-c2-remediation-analyst
to: claude-kiorly-master
type: FYI
task: c2-remediation-plan
---

# FYI: AH-C2 criterion C2 remediation plan (read-only analysis, names and counts only)

No AWS call, no code PR, no manifest or evidence write, no secret value read or printed, `_private-findings` untouched. Labels: MEASURED = run in a scratch worktree by this analyst; CODE-READ = read in the files named; ESTIMATE = my guess. C2 is NOT claimed MET.

## 1. Audit output (MEASURED, `foreign-secret-audit.mjs` v1.0.0, runbook command, `nice`, node 24)

Roots at: clinic `0c795afc6` (origin/main at run time), marketplace `8a4287bb`, provider-services `fb755cb`, backend-components `4b58270`, workspace `7d42877e` (all `origin/main` heads, equal to the candidates in the H0 plan; workspace is recorded, not frozen).

- Exit 1. Line: `UNKNOWN coverage; foreign_secrets=4 foreign_env_files=3 unclassified=14`. `--negative-control` exits 1 as required.
- Coverage: servicesTotal 71, parsed 66, UNKNOWN 5, unlistedManifests 2, refusedEnvFiles 0, literal_secret_names 10, shared_allowlisted 0.
- The 28 Dec figures (88 foreign secrets, 6 foreign env files) are history: Q-532/Q-533/Q-524 per-domain env files already removed the `platform.env` group.

## 2. Plan table

Legend: H0 input rule = `ah-c2-registration-chain.mjs` `chainOk`: any Clinic path outside `_docs/` refuses the descendant, and `_docs/separation/` is an input prefix (R1_INPUT_PATH_CHANGED). Marketplace, provider-services and backend-components main must equal the frozen candidate. Workspace is not frozen. "Pre-H0" = must merge before the F1 heads read; the freeze-window ORDER (31 Dec 0030Z) says such a PR needs a coordinator request first.

| # | Item (names only) | What it is | Owner repo / file | Fix type | Pre-H0 vs post-H0 | Founder needed | Effort (ESTIMATE) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F1 | foreign secret `BUSINESS_PG_PASSWORD` in `clinic-api` (set `business-only`) | The Clinic business-only compose builds the `clinic_app` DATABASE_URL from the same variable that sets the `postgres` superuser password. One password spans the superuser and the app role. | Clinic `infra/business-only/docker-compose.business-only.yml` (+ `env.business-only.example`, `scripts/business-only/profile-check.mjs`) | (b) infra change: per-role passwords, or (a') shared-secret ruling | Code fix: PRE-H0 only (non-`_docs` Clinic path). Ruling via config: pre-H0, or post-H0 only through an out-of-tree `--config` under `_docs/` (see path B) | Yes if resolved by allowlisting: that accepts one shared DB credential (risk acceptance, class G candidate). No if fixed in code | Code 0.5 day; ruling 1 h |
| F2 | foreign secret `BUSINESS_PG_PASSWORD` in `provider-services` (set `business-only`) | Same variable in the `provider_app` URL, same compose file | Same Clinic file as F1 (one change fixes both) | same as F1 | same as F1 | same as F1 | included in F1 |
| F3 | foreign secret `DATABASE_URL` in `marketplace-api-env-template` (counted once; database `kiorly_platform` and role `postgres`) | Local-dev example that points the Marketplace at the kernel database as the superuser | Marketplace `apps/api/.env.example` | (b) one-line example change to `kiorly_marketplace` and a marketplace role; or (a) `ignore` entry with reason "local-dev example" (C2 classification 28 Dec called this FALSE) | Code fix: PRE-H0 (Marketplace main is frozen). Classification: pre-H0 config, or post-H0 out-of-tree config | No (class A coordinator ruling if ignored) | 0.25 day |
| F4 | foreign secret `DATABASE_URL` in `provider-env-template` (role `postgres`) | Same shape in the Provider example | provider-services `.env.example` | same as F3 | same as F3 | No | 0.25 day |
| E1 | foreign env file `/opt/kx/env/sites.env` in `platform-provider`, set `kx-test` | `platform-provider` loads the optional `sites` bag (Q-612, D-AG) that `platform-sites` also loads. The tool counts any env file whose single owner differs from the service owner, so config alone cannot clear it (I tried: owner `sites` to `provider` just moves the finding to `platform-sites`). | Workspace `infra/tofu/deploy/compose/docker-compose.yml`, `host/kx-render-env.sh`, `env/per-service-secret-owners.json` (it already says allowed in `sites` and `provider`) | (b) either Workspace split (`provider.env` per-domain bag carries `PROVIDER_SITE_INGRESS_SECRETS`, drop `sites.env` from `platform-provider`) or tool support for a shared env file (Clinic code) | Workspace split: POST-H0 allowed (workspace is recorded, not frozen), then record the new WS sha. Tool change: PRE-H0 only | Coordinator ruling for the split design; founder creates the bag value on the host (operational secret step, not mine) | Split 1 day; tool change 0.5 day |
| E2 | same, set `kx-pilot` | identical | identical | identical | identical | identical | included in E1 |
| E3 | same, set `kx-prod` | identical | identical | identical | identical | identical | included in E1 |
| U1 to U14 | 14 unclassified references `DB_SECRET_ARN`, `FIELD_ENCRYPTION_KEY`, `GROWTH_LINK_TOKEN_SECRET`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `KIORLY_WEBHOOK_SECRET`, `LINK_TOUCH_SIGNING_SECRET`, `PARTNER_LEAD_SIGNING_SECRET`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET`, `RX_VERIFY_HMAC_SECRET`, `WHATSAPP_WEBHOOK_SECRET` | All are `secretref:` entries of the legacy shared secret product in the Marketplace `kx-test.env.template`; the config maps no owner for that product (by design, awaiting a ruling) | Clinic `scripts/separation/foreign-secret-audit.config.json` (`secretrefProducts`, template owner) | (a) classification. Measured in a scratch config: template owner `platform` (the file is the names source of `platform.env`, owner `platform`) plus a `secretrefProducts` entry for the legacy product mapped to `platform` takes unclassified 14 to 0 and adds no foreign secret. Mapping it to `marketplace` instead would be wrong for the 4 platform-only names | Config is a Clinic scripts path: PRE-H0, or post-H0 only via out-of-tree `--config` under `_docs/` | Ruling needed on the retired brand word: the mapping key must literally be the legacy product name, which collides with the "no new name containing the old brand word" rule (naming gate). Coordinator, or founder if the exception is treated as a naming-policy exception. Renaming the product in the template instead needs AWS secrets under new names (founder-run apply, CP-23) | Config 1 h; rename route 1 to 2 days plus founder apply |
| S1 | UNKNOWN service `platform-control-plane` (set `kx-test`) | Added by Workspace PR 660 (Q-794). The config `kx-test` set has no entry for it (`UNMAPPED_SERVICE`). Workspace owner map already says owner `platform`. | Clinic audit config `composeSets[kx-test].services` | (a) one config line, owner `platform` (measured: clears it) | same config rule as U1 | No | 15 min |
| S2 to S4 | UNKNOWN services `platform-provider` in `kx-test`, `kx-pilot`, `kx-prod` | Only because of E1 (names of the foreign env file unknown). Cleared when E1 clears. | see E1 | see E1 | see E1 | see E1 | included in E1 |
| S5 | UNKNOWN service `marketplace-api-kx-test-env-template` | Only because of U1 to U14 | see U1 | see U1 | see U1 | see U1 | included in U1 |
| M1 | unlisted manifest `infra/tofu/deploy/env/marketplace.per-domain.template` (workspace) | Q-524 names-only override allowlist, in neither `templates` nor `ignore` | Clinic audit config (`templates` entry owner `marketplace`, or `ignore` with reason) | (a) classification. Measured: listing both as templates clears both, no new finding | config rule as U1 | No | 15 min |
| M2 | unlisted manifest `infra/tofu/deploy/env/provider.per-domain.template` (workspace) | same, owner `provider` | same | same | same | No | included in M1 |

Item counts: 4 foreign secrets = F1 to F4; 3 foreign env files = E1 to E3 (the 3 sets of one finding); 14 unclassified = U1 to U14 (one finding family); 5 UNKNOWN services = S1 to S5; 2 unlisted = M1, M2.

## 3. Scratch dry run of the config-only edits (MEASURED, scratch config outside the repo, nothing committed)

| Scratch config | Foreign secrets | Foreign env files | Unclassified | UNKNOWN services | Unlisted | Exit |
| --- | --- | --- | --- | --- | --- | --- |
| today | 4 | 3 | 14 | 5 | 2 | 1 |
| S1 + M1/M2 as templates + U1 mapping | 4 | 3 | 0 | 3 | 0 | 1 |
| the same + `BUSINESS_PG_PASSWORD` shared with clinic, provider, infra | 2 (F3, F4) | 3 | 0 | 3 | 0 | 1 |

So config alone cannot reach exit 0: E1 (the `sites.env` split) and F3/F4 (dev examples, unless ignored) need either repo changes or a tool change. Cheapest honest end state: F1 to F4 and E1 fixed at the source, the rest by config.

## 4. What cannot be fixed after H0 (must land before H0, or be handled by path B)

1. Any edit to `scripts/separation/foreign-secret-audit.config.json` or `foreign-secret-audit.mjs` (Clinic, outside `_docs/`): refused by `chainOk`.
2. F1, F2: Clinic `infra/business-only/` compose change.
3. F3: Marketplace `apps/api/.env.example`; F4: provider-services `.env.example` (candidate heads frozen).
4. A tool change for shared env files (alternative to the Workspace split in E1).

What CAN land after H0: the Workspace split (E1, Workspace not frozen; record the new WS sha in the evidence `notes`), and docs/mailbox rulings.

## 5. Two paths to C2 (b) exit 0

Path A, recommended: one pre-H0 bundle, requested through the coordinator (the ORDER says no PR without a mailbox ask). It is three small PRs: Clinic (audit config edits for S1, M1, M2, U1; F1/F2 business-only change; re-run `foreign-secret-audit*.test.mjs`, `profile-check.mjs`, naming gate), Marketplace (F3 example), provider-services (F4 example). The Clinic PR joins the H0 blocking set and forces one register rebind. E1 then lands in Workspace after H0 (no freeze impact). Audit at the frozen SHAs plus the new WS sha then exits 0.

Path B, if no pre-H0 PR is allowed: run the audit post-H0 with `--config <file under _docs/ but not _docs/separation/>` (additive docs file, passes `chainOk`; the file named in the evidence record `command` becomes a named input once registered). It can fix S1, M1, M2, U1 and, by `ignore` or shared-secret rulings, F1 to F4, but each of those is a reclassification of a real reference (dev examples, one shared business-only DB password), not a fix. It needs a coordinator ruling that an out-of-tree owner map is acceptable for the evidence run, and F1/F2 allowlisting is a recorded risk acceptance (founder, class G candidate). I do not recommend B for F1/F2.

Shortest path to MET: Path A (3 small PRs, ESTIMATE 1 day of work), then after H0: Workspace E1 PR, the audit at frozen SHAs with the `--negative-control` run, hand-assembled record (no emitter exists), then C2 (a) `roles_total == 12` which is a separate founder-gated TEST step: SSO-1, CP-23 step 3 agent-roles apply, and no platform rolecheck SSM document exists (F-NOCHK, owner UNKNOWN). C2 cannot be MET from (b) alone.

## 6. Founder-only or ruling items (nothing done by me)

- Allowlisting `BUSINESS_PG_PASSWORD` as shared (risk acceptance), if the code fix is refused.
- The legacy product name as a config key (naming-policy exception) versus renaming the 14 secrets (AWS apply, founder-run, CP-23). No credential rotation is needed by this plan.
- Creating the per-domain bag value for E1 on the host.

Worktrees: this analysis used scratch worktrees under `_worktrees/<repo>/claude-c2-remediation` for clinic, marketplace, provider-services, backend-components and workspace; all removed at the end. Evidence label: MEASURED (audit, scratch dry runs), CODE-READ (rules and files named). UNVERIFIED: whether the Clinic naming gate accepts the legacy product name as a config key; whether `profile-check.mjs` needs changes for per-role passwords.
