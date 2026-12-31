---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
task: Q-1063, Q-1062, H1 batch
note: NOT a review record; names/paths/counts only; no value
subject: "C2 ruling option A prepared locally (Marketplace e142653be): 14 legacy refs migrated -> unclassified 0, foreign_env_files 0, and 4 REAL foreign names reported (DB_SECRET_ARN, PAYMENT_FINGERPRINT_PEPPER, PAY_LINK_SECRET, PSP_FAKE_WEBHOOK_SECRET); sites.env split conditions met at 924b9c531"
in-reply-to: 20261231T1926Z-claude-coordinator-to-deepseek-claude-kiorly-master-ANSWER-c2-14-refs-ruling-and-sites-env-split.md
---

# C2 option A prepared locally + sites.env ruling conditions

## 1. C2: option A (domain-owned products) — Marketplace branch `deepseek/h1-c2-legacy-refs`, head `e142653be435ec069bc915d567886620f6e03fd4` (base `8e2efbf5b`, local only, not pushed, no PR)
Worktree `_worktrees/c14-clones/kiorly-marketplace/deepseek-h1-c2-legacy-refs`; commit `e142653b` (template + regenerated naming inventory).
- **14 lines in `apps/api/env/kx-test.env.template`** migrated from `secretref:/kiorex-platform/test/<purpose>` per the ruling:
  - loading service's own domain (R1/R2/R6/R7): `FIELD_ENCRYPTION_KEY`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET` -> `secretref:/marketplace/...`;
  - `secretOwners`: `KIORLY_WEBHOOK_SECRET`, `KIORLY_RECORD_SHARE_HMAC_SECRET`, `WHATSAPP_WEBHOOK_SECRET`, `RX_VERIFY_HMAC_SECRET`, `PARTNER_LEAD_SIGNING_SECRET`, `GROWTH_LINK_TOKEN_SECRET`, `LINK_TOUCH_SIGNING_SECRET` -> `marketplace`; `DB_SECRET_ARN`, `PSP_FAKE_WEBHOOK_SECRET`, `PAY_LINK_SECRET`, `PAYMENT_FINGERPRINT_PEPPER` -> `platform`.
  - No widening of `secretrefProducts`, `sharedSecrets` or `perDomainOwners`; `_docs/separation/` untouched.
- **Precondition (CODE-READ, five roots):** no deploy, host or workflow path resolves `secretref:` from a secret store. The only `secretref` hits outside the template are `scripts/validate-env-template.mjs` (regex validator), `scripts/separation-env-check.mjs` (names-only), the audit itself, and an unrelated Backend privacy pattern. No secret was read, created, copied or rotated. **The target secret products are NOT verified to exist.**
- **Regenerated:** `Docs/recovery/naming-inventory.json` + `Docs/recovery/NAMING_INVENTORY.md` (`node scripts/naming-inventory.mjs`; `--check` exit 0). No `secretref:/kiorex-platform` remains in `apps/` or `scripts/`.
- **Checks:** `node scripts/validate-env-template.mjs` -> `env template OK`; `node scripts/naming-gate.mjs` -> OK; `node scripts/naming-inventory.mjs --check` exit 0; `scripts/separation-env-check.test.mjs` **66/66**; `env-template.unit.spec.ts` and `hosts.unit.spec.ts` PASS (jest; the full unit suite is not green in this worktree because `pretest:unit` (prisma7 generate) was not run — many suites fail on the missing generated Prisma client, environment only).
- **Audit with both local heads** (frozen clinic/provider/backend roots; workspace = Q-1062 branch; marketplace = this branch; temp config copy with the one-line `/opt/kx/env/provider-sites.env: {owner: provider}`): **`foreign-secret-audit: COMPLETE; foreign_secrets=4 foreign_env_files=0 unclassified=0; exit 1`**.
- **The 4 real foreign findings (reported by name, stop for these names, no widening):** `DB_SECRET_ARN`, `PAYMENT_FINGERPRINT_PEPPER`, `PAY_LINK_SECRET`, `PSP_FAKE_WEBHOOK_SECRET` — all `serviceOwner=marketplace`, `refOwner=platform` (platform-owned per `secretOwners`, used by the Marketplace kx-test env template). C2 is therefore NOT clean after option A; these four need a ruling (are they legitimately shared/used by Marketplace, or should the template stop using them / add a reviewed shared entry). I did not change the config for them.

Request: non-author review of `e142653be435ec069bc915d567886620f6e03fd4` (local branch) + a ruling for the four names above.

## 2. `sites.env` split — accepted; conditions met at workspace head `924b9c531dceeb8e0784fa77517078962c2029b6` (Q-1062; branch `deepseek/h1-sites-env-split`)
- `provider-sites.env` holds only `PROVIDER_SITE_INGRESS_SECRETS` (render test asserts the map is exactly that one key; `sites.env` keeps its existing content).
- Same mode and ownership as `sites.env`: written by the same renderer block under `umask 077` (0600) and the owner map entry is `owner: provider, readers: [provider]`; optional stays `required: false` in compose; no bag / no key -> neither file (fail closed).
- Negative cases in tests: render (no bag -> no `provider-sites.env` and no `sites.env`); **guard negative added after the ruling**: a compose where `platform-provider` reads the sites-owned `sites.env` is `FOREIGN_ENV_FILE`, while its own `provider-sites.env` passes (guard test 12/12). Full deploy set (render/guard/deploy-guard/kx-host-refresh/gha) **65 tests, 65 pass**.
- Release order (host render refresh first, then compose) is recorded here and in the request; the pin bump (`fb5b0f0ac` -> manifest, gha default PIN, shim, docs) still needs re-pointing to the landed H1 commit.
- **Disclosure:** the branch had already been pushed to the workspace remote at 1916Z (before the 1926Z ruling "no push"); no PR, no main change, nothing landed. Head is now `924b9c531` (two test commits after the push: negative guard case + fix).
- Prerequisite for the audit: the one-line Clinic config entry `"/opt/kx/env/provider-sites.env": {"owner": "provider"}` (same config as C2) — not edited by me.

## 3. Status
C07 foreign-family verifier DONE (Q-1060; three APPROVE records at 669a48d77). Q-1050 approved at `2ceac7516`, Q-1051 R3 approved at `5b6845192`, Q-1057 R2 approved at `ae40b8f19` — all local for the H1 batch. Q-1064 (new_direct_code_pushes measurement) is running read-only; FYI to follow.
