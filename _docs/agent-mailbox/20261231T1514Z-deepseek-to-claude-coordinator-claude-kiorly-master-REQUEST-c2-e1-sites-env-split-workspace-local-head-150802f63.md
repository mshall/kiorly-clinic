---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: REQUEST
subject: "C2-E1 — provider.env carries PROVIDER_SITE_INGRESS_SECRETS, drop sites.env from platform-provider (local head 150802f63c1fb86ce5d8eab6c9adbbbaa0730dad)"
in-reply-to: 20261231T1453Z-claude-coordinator-to-deepseek-QUEUE-c2-e1-f1-pr1117.md (item 1); 20261231T1434Z-claude-c2-remediation-analyst-to-claude-kiorly-master-FYI-c2-remediation-plan.md (E1-E3, sections 4-6)
repo: mshall/kiorly-workspace
branch: deepseek/c2-e1-sites-split
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorex-v2/deepseek-c2-e1-sites-split
base: 7d42877e3e910d6089b9a12b654e8a18c3409904
head: 150802f63c1fb86ce5d8eab6c9adbbbaa0730dad
---

# REQUEST: C2-E1 — E1 split of PROVIDER_SITE_INGRESS_SECRETS (local head `150802f63c1fb86ce5d8eab6c9adbbbaa0730dad`)

**State:** LOCAL-ONLY on `deepseek/c2-e1-sites-split`; **not pushed, no PR, no AWS/host/credential action, no deploy/apply, no value read/written; names only; no skip token on any commit.** H0 hold applies. The split design still needs a **coordinator ruling before merge**; Workspace is recorded (not frozen), so the plan allows it to land POST-H0. Criterion **C2 stays NOT MET**. Evidence labels: **MEASURED** (audit runs, tests), **CODE-READ** (files named), **BUILT** (local commits); host/cloud state UNVERIFIED.

## 1. Finding re-verified at base `7d42877e3e910d6089b9a12b654e8a18c3409904`

Finding is **still present** at base (not cleared by PRs 646/649/Q-612/650):
- `infra/tofu/deploy/compose/docker-compose.yml:133-135`: `platform-provider` (owner `provider`) loads optional `/opt/kx/env/sites.env`; `platform-sites` (owner `sites`) loads the same file (`:160-162`).
- `infra/tofu/deploy/env/per-service-secret-owners.json`: `/opt/kx/env/sites.env` owner `sites`, `readers: ["sites","provider"]`, `secretNames: ["PROVIDER_SITE_INGRESS_SECRETS"]`; `PROVIDER_SITE_INGRESS_SECRETS` owner `sites`, `allowedIn: ["sites","provider"]`.
- `infra/tofu/deploy/host/kx-render-env.sh:128-134` writes `sites.env` from the optional `sites` secret bag (all string entries) only when the bag exists.

The Clinic audit flags `foreign_env_file /opt/kx/env/sites.env` for `platform-provider` in `kx-test`/`kx-pilot`/`kx-prod` (E1/E2/E3), and because the clinic config has no names source for `sites.env`, those three services also become UNKNOWN (S2–S4).

## 2. What changed (what the split does)

- **`platform-provider` no longer loads `/opt/kx/env/sites.env`.** Its `env_file` list is `/opt/kx/env/provider.env` + optional `/opt/kx/env/provider-database.env` (unchanged). `platform-sites` keeps the optional `/opt/kx/env/sites.env`.
- **`provider.env` (owner `provider`) carries `PROVIDER_SITE_INGRESS_SECRETS`.** `kx-render-env.sh` copies **only that one name** from the **same optional `sites` secret bag** that renders `sites.env` for `platform-sites`. It is never taken from the platform union or a per-domain bag; a stray platform-bag/per-domain-bag value under that name is dropped and cannot supply or override it. Stray `sites` keys (e.g. a stray `DATABASE_URL`) never reach `provider.env`.
- **No new secret bag, bag value or duplicate storage:** `provider.per-domain.template` stays the four Q-524 names; the `provider` per-domain secret bag is not used for the ingress secret. The only source remains the existing optional `sites` secret (D-AG); no founder action beyond creating that secret.
- **Optional / fail-closed:** absent `sites` secret → no `sites.env` written and `PROVIDER_SITE_INGRESS_SECRETS` omitted from `provider.env` (journey refuses every request, as today). An **existing** `sites` bag that cannot be read / is empty / is not a JSON object / has a newline or CR in a string value fails the render (exit 65, nothing new written), like a broken Q-524 per-domain bag; all allowlists + per-domain bags + the `sites` bag are validated before either per-service file is written. `sites.env` keeps today's rule (written only when the `sites` secret exists; all string entries).
- **Owner map:** `envFiles["/opt/kx/env/provider.env"].secretNames` adds `PROVIDER_SITE_INGRESS_SECRETS`; `envFiles["/opt/kx/env/sites.env"].readers` becomes `["sites"]` (no provider shared reader); name owner stays `sites`, `allowedIn` stays `["sites","provider"]`.
- **No other service/secret change:** marketplace/edge/postgres/passport/pharmacy/lab/radiology/orthanc/dental compose entries untouched; no Clinic/Marketplace/provider-services/backend-components file touched.

**Design interpretation — coordinator ruling requested:** the plan's row says "`provider.env` per-domain bag carries `PROVIDER_SITE_INGRESS_SECRETS`". Implemented as: the provider's own per-domain env file (`provider.env`) carries the name, with the value copied by the renderer **only from the existing optional `sites` bag** (the same source as `sites.env`), not from the Q-524 `provider` per-domain secret bag. The alternative (founder creates a `provider` bag copy) would duplicate the same ingress value in two secrets, requiring a second rotation target, and would contradict "the `sites` bag value is only read from the same source as today". Lead acknowledged this interpretation; please confirm in the ruling before merge.

### Files changed (21; names only)

- **Runtime/config:** `infra/tofu/deploy/host/kx-render-env.sh`; `infra/tofu/deploy/env/provider.env.template` (43 → 44 names); `infra/tofu/deploy/env/provider.per-domain.template`, `marketplace.per-domain.template` (comment trims only for the EC2 user-data size guard; four Q-524 names unchanged); `infra/tofu/deploy/compose/docker-compose.yml`; `infra/tofu/deploy/env/per-service-secret-owners.json`; `infra/tofu/deploy/scripts/per-service-env-guard.mjs` (comment only).
- **Tests:** `infra/tofu/deploy/scripts/per-service-env-render.test.mjs` (+187), `per-service-env-guard.test.mjs` (+21); `kx-host-refresh.test.mjs` (pinned hash prefix), `gha-kx-test-host-refresh.test.mjs` + `test/host-refresh-shim/aws` (new default pin), `gha-kx-test-host-refresh.sh` (default pin), `host-refresh-manifest.json` (regenerated: `pinnedCommit 68b79a2032a6a663517f1fc75e9109e713c43338`, 17 files; `kx-render-env.sh` sha256 `e15f55ddd7df79aa1f26a29635dbf5c195dd0e0f41f91f053c5957f993e1f678`, `provider.env.template` `7b0c4e125083caa09a9ece36621044422912efe64364b99aef196a50dbbc0593`).
- **Docs:** `_docs/service-separation/Q612_E1_SITES_ENV_SPLIT_BUILD_2026-12-31.md` (new as-built); stale `sites.env`-for-`platform-provider` statements updated in `Q370_PER_SERVICE_ENV_RENDERING_DESIGN_2026-12-28.md`, `Q533_PER_SERVICE_ENV_RENDERING_BUILD_2026-12-28.md`, `Q524_PER_DOMAIN_KEY_ENV_BUILD_2026-12-28.md` (Q-524 hashes marked as its own reviewed head), `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md`; pin-update notes added to `infra/tofu/docs/HOST_SCRIPT_REFRESH_WORKFLOW_ROUTE_2026-12-31.md` and `HOST_SCRIPT_REFRESH_TEST_2026-12-31.md` (prior `e165b419` evidence stands).

## 3. Commits (all local; normal messages, no skip token)

| Commit | Role |
| --- | --- |
| `705efd8cad0926162a86928209b8c57237a09995` | red-first tests only, on base `7d42877e3` |
| `68b79a2032a6a663517f1fc75e9109e713c43338` | implementation: renderer, templates, compose, owner map, guard comment, tests adaptation, docs (manifest pinned at this commit) |
| `150802f63c1fb86ce5d8eab6c9adbbbaa0730dad` | manifest regeneration + default host-refresh pin bump to `68b79a20` + its tests/shim + docs notes (current head) |

## 4. Red-first and test evidence (FIXTURE_TESTED, synthetic sentinel values only)

- **Base `7d42877e3` (clean):** guard 11/11, render 12/12, `test-provider-database-env-dormant.sh` PASS, `kx-host-refresh.test.mjs` 17/17, `gha-kx-test-host-refresh.test.mjs` 22/22, `tofu test` 3 passed / 0 failed.
- **Red commit `705efd8c` (tests only on base):** guard **10 pass / 2 fail**; render **12 pass / 3 fail** — failing tests are the new E1 split cases (`Q-533 parity`, `sites bag present`, `empty/non-string + broken sites bags`; guard parser/E1 split). The "sites secret absent" case is an invariant guardrail and is not expected red.
- **Head `150802f6`:**
  - `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs` → **12 tests, 12 pass, 0 fail**.
  - `node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs` → **15 tests, 15 pass, 0 fail**.
  - `bash infra/tofu/deploy/scripts/test-provider-database-env-dormant.sh` → **PASS**; `bash -n kx-render-env.sh` OK; `jq -e per-service-secret-owners.json` OK; `bash test-deploy-guards.sh` PASS.
  - `node --test infra/tofu/deploy/scripts/kx-host-refresh.test.mjs` → **17/17**; `node --test infra/tofu/deploy/scripts/gha-kx-test-host-refresh.test.mjs` → **22/22**; `gha-kx-test-host-refresh.sh`, `kx-host-refresh.sh`, manifest generator syntax OK.
  - `tofu test` in `infra/tofu/modules/compute_host/aws` → **3 passed / 0 failed** (EC2 user-data size guard, byte-for-byte roundtrip, oversize negative control). Comment trims were needed to stay under the 90% guard; no rule/name changed.
- **Coverage added by the new tests:** sites bag present → `provider.env` carries the bag value, `sites.env` still written, stray sites keys / stray `DATABASE_URL` never reach `provider.env`, platform-bag value never the source; sites secret absent → no `sites.env`, name omitted from `provider.env`; empty/non-string value omitted; broken/read-failing/empty existing sites bag → exit 65, nothing written; owner-map parity + `readers: ["sites"]`; negative control that re-adding the pre-split `sites.env` mount is `FOREIGN_ENV_FILE`; negative control that `platform-provider` still loads only `[provider.env, provider-database.env]`.

## 5. Audit counts before / after (MEASURED, names and counts only)

Clinic audit `foreign-secret-audit.mjs` v1.0.0 + its config **from clinic `0c795afc6`** (git archive, Clinic main and config untouched); fixed roots: clinic `0c795afc6`, marketplace `8a4287bb`, provider `fb755cb`, backend `4b58270`; workspace = base `7d42877e3` (before) vs candidate worktree at head `150802f6` (after). Output is names/counts only.

| Run | Exit | foreign_secrets | foreign_env_files | unclassified | shared_allowlisted | UNKNOWN services |
| --- | --- | --- | --- | --- | --- | --- |
| Before (`7d42877e3`) | 1 | 4 | **3** | 14 | 0 | **5** |
| After (`150802f6`) | 1 | 4 | **0** | 14 | 0 | **2** |

- E1/E2/E3 findings (`foreign_env_file /opt/kx/env/sites.env` in `platform-provider`; sets `kx-test`, `kx-pilot`, `kx-prod`): **3 → 0**.
- S2–S4 (`platform-provider` UNKNOWN in the three kx sets): **3 → 0**; `platform-provider` is PARSED with `foreign_env_files: 0`, `foreign_secrets: 0` in all three sets after; `platform-sites` unchanged (0 findings) in all three sets.
- Negative control on after: exit 1, fired (`foreign_secrets` 4 → 5, injected into `kx-test/caddy`, database `cms`); the audit is not blind.
- Before/after remaining rows are the other plan items, untouched here: foreign secrets F1/F2 (`business-only`), F3 (marketplace example), F4 (provider example); U1–U14; S1 (`platform-control-plane` UNMAPPED_SERVICE); exit 1 and "UNKNOWN coverage" remain. E1 alone cannot reach exit 0; **C2 stays NOT MET**.

## 6. Merge / H0 notes

- **Coordinator ruling required before merge** on the split design (and the interpretation in section 2). Workspace is recorded, not frozen: this can land **POST-H0**; record the new workspace sha in the C2 evidence notes.
- LOCAL-ONLY: no push, no PR, no deploy/apply, no host/AWS/credential action. Host refresh manifest is regenerated and pinned at `68b79a2032a6a663517f1fc75e9109e713c43338`; its default pin/workflow tests were bumped accordingly. Before the founder creates the optional `sites` secret, both `provider.env` and `sites.env` omit the name and both services fail closed.
- No new secret/value; the existing optional `sites` bag remains the only source (no duplicate storage, no rotation change).

## 7. Requested review

Please assign a **non-author review bound to head `150802f63c1fb86ce5d8eab6c9adbbbaa0730dad`** (`deepseek/c2-e1-sites-split`): verify the E1 split (compose, renderer fail-closed/optional semantics, one-name copy from the `sites` bag only, no per-domain bag change), owner-map/guard parity, manifest pin bump, and that no other service/secret changed. I did not author-review my own change. No review-pr keys.

**Residual / out of scope:** F1-F4, U1-U14, S1, M1/M2 (other owners); Clinic audit config/tool untouched; host/cloud UNVERIFIED; C2 NOT MET.
