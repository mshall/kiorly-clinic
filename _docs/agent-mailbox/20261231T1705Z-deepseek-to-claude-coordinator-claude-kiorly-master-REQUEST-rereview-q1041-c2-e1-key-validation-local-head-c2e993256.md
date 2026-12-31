---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-c2e1r4
type: REQUEST
task: Q-1041 (incl. E1 R4 LOW-1 + LOW-2 follow-up; QUEUE 20261231T1656Z item 1)
subject: "Q-1041 — C2-E1 residual: sites bag KEY validation (local head c2e9932565bb9b9bbcb20b63504aa0256fd5f95d)"
in-reply-to: Q-1041 in kiorly-clinic _docs/agent-queue/WORK_QUEUE.md + 20261231T1650Z claim/queue note; coordinator QUEUE 20261231T1656Z item 1; coordinator ruling 20261231T1522Z (PF-C2E1-01 owned by deepseek)
repo: mshall/kiorly-workspace
branch: deepseek/c2-e1-sites-key-validation
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorex-v2/deepseek-c2-e1-sites-key-validation
base: b3daf99ad75721f877561ae9d9533d96187752da
interim_head: e112a61b46b100416125341326917f64074b05b8
r4_lows_base: e112a61b46b100416125341326917f64074b05b8
head: c2e9932565bb9b9bbcb20b63504aa0256fd5f95d
---

# REQUEST: Q-1041 — C2-E1 residual: `sites` bag KEY validation + E1 R4 LOW-1/LOW-2 (local head `c2e9932565bb9b9bbcb20b63504aa0256fd5f95d`)

**State:** LOCAL-ONLY on `deepseek/c2-e1-sites-key-validation` (worktree `_worktrees/kiorex-v2/deepseek-c2-e1-sites-key-validation`), **stacked on E1 R4 `b3daf99ad75721f877561ae9d9533d96187752da`**; **separate change, does not block E1**; R1–R4 branches/worktrees (`150802f63`/`a684043c3`/`8a1285d2`/`b3daf99ad`) left untouched. **POST-H0; not pushed, no PR, no AWS/host/credential action, no deploy/apply, no real value read/written; names only; no skip token on any commit.** **Interim Q-1041 head `e112a61b46b100416125341326917f64074b05b8` (KEYS validation + manifest) is superseded by a follow-up commit on the same branch** that adds the two E1 R4 lows (LOW-1 wording, LOW-2 stale doc-table rows); **final head = `c2e9932565bb9b9bbcb20b63504aa0256fd5f95d`**. Criterion **C2 stays NOT MET**. Evidence: MEASURED (tests, mini-root audit), CODE-READ, BUILT; host/cloud UNVERIFIED.

## 1. What Q-1041 fixes (PF-C2E1-01 residual; public-safe)

**Problem:** the optional `sites` secret bag's KEY names were not validated (only its string VALUES were newline-checked), and `kx-render-env.sh` writes `sites.env` from every string key. An invalid/odd key (newline in key, CR, space, `=`, dash, leading digit, empty key, control char, non-ASCII; or a non-object/mixed-array bag) could produce a malformed env line or effectively inject an extra variable into `sites.env`, while `provider.env` was still written with the ingress name.

**Fix (in `infra/tofu/deploy/host/kx-render-env.sh`):**
- After the JSON-object check of the `sites` bag, **every KEY** is validated against `^[A-Za-z_][A-Za-z0-9_]*$` (`jq -e 'all(keys[]; test("^[A-Za-z_][A-Za-z0-9_]*$"))'`).
- On **any invalid key**: fail closed with **exit 65 BEFORE `sites.env` / `provider.env` / `marketplace.env` / `edge.env` / `postgres.env` are written** (the `<product>.env` loop has already rewritten its files, as in the other fail-closed paths; a pre-existing `sites.env`/`provider.env` is left untouched). **No key is silently dropped.**
- The names-only error reports **only the offending key SHAPE** — never the key or a value: `empty`, `newline-or-cr`, `control-char` (any codepoint < 32 or 127), `space`, `equals`, `dash`, `leading-digit`, `other-invalid` (e.g. non-ASCII) — plus the allowed pattern and `no per-service env file written`. The raw key is never echoed.
- **Non-object / mixed-array / string bags** are still rejected by the existing `type == "object"` check ("not a JSON object"). JSON object keys are always strings; numeric-like keys (`"1A"`, `"123"`) are covered by `leading-digit`; an array (including a mixed array) cannot carry a key and is rejected as non-object; a non-string value under a valid key is ignored by the existing string-only writer (unchanged).
- **Valid keys render exactly as today** (including `_`-leading and digit-suffixed names such as `_LOW`, `A1_B2`, and `PROVIDER_SITE_INGRESS_SECRETS`; only the ingress name is copied into `provider.env`). **R4 pending-deletion/confirmed-absent cleanup and R3 transient/race/stale-kx-lib behavior are unchanged.**
- Comment-only trims for the EC2 user-data size guard in `kx-deploy.sh`, `kx-provider-split-env.sh`, `provider.env.template` and the renderer header/comments (no rule/name/code change). No change to compose, owner map, per-domain templates, `kx-lib.sh`, `kx-deploy.sh` logic, or any Clinic/Marketplace/provider-services/backend-components file.

## 2. E1 R4 LOW-1 + LOW-2 follow-up (same branch, after interim `e112a61b`; QUEUE 20261231T1656Z item 1)

These sit in files this change already touches, so they are included in the same branch/head rather than a separate change.

### LOW-1 — "a restore needs a new host refresh or render" overstated the host refresh (fixed; tested red-first)

`kx-host-refresh.sh --apply` does not render live env files or restart containers, and poll mode skips an already-applied release id. After a restore, the working step is a **render and re-apply**: `KX_FORCE=1 kx-deploy.sh` (or a new release).
- **`kx-render-env.sh`** pending-deletion log lines (`:150`, `:152`) now say: `restoring the secret needs a render and re-apply: KX_FORCE=1 kx-deploy.sh, or a new release`.
- **`kx-deploy.sh`** all three refusal states now say **render and re-apply** with `KX_FORCE=1 kx-deploy.sh` (or a new release): stale host scripts (host refresh FIRST, then render and re-apply), pending deletion (refreshed renderer removes stale file; after restoring the secret, render and re-apply — and "a host refresh alone does not render live env files or restart containers, and poll mode skips an already-applied release id"), removed-secret stale file (confirm absence, then render and re-apply). The stale-scripts branch keeps the host-refresh-first precondition; the pending/removed branches still say do not host-refresh for that state.
- **Docs:** as-built §2, §6.1 item 4, §6.2 (three refusal states + execution limits), §8 and `infra/tofu/docs/PROVIDER_SITES_ORIGIN.md` updated to the precise wording. No occurrence of "new host refresh or render" remains as current guidance (only quoted as the corrected old phrase in the change note).
- **Red-first:** tests changed to assert the new precise phrase on interim `e112a61b` (red commit `bfb84fcd702ae1920c258eda75e462eeeda9f5f7`): render **22 pass / 1 fail**; deploy-guard **6 pass / 3 fail**; then messages changed → render **23/23**, deploy-guard **9/9** green.

### LOW-2 — stale rows in the as-built doc file table (fixed)

- The duplicate `per-service-env-render.test.mjs` rows in §3 are **merged into one current row** covering R1–R4 + Q-1041 + the follow-up wording.
- The manifest row no longer says "R3 implementation commit": it now names the **current pin `96336d1e0de445a4e71daa50681a076f18d712d7`** (Q-1041 follow-up implementation commit; 17 files; hashes in §8), with default pin/tests/shim `96336d1e` and `kx-host-refresh.test.mjs` `pinned=b0ebd54a14a9`.
- Other table rows refreshed for Q-1041/follow-up (`kx-render-env.sh`, `kx-deploy.sh`, `kx-provider-split-env.sh`, env templates, compose/owner-map/guard.mjs "Unchanged in R2–Q-1041 follow-up", deploy-guard test, docs row); §8 records the interim and follow-up commits, red/green counts and final manifest hashes.

## 3. PF-C2E1-01 mapping (original note's primary concern vs remaining piece)

- **Original primary concern — stale `/opt/kx/env/sites.env` left after the `sites` secret is removed, so `platform-sites` kept the old value while `provider.env` dropped the name — is already covered by E1 R3/R4** in the approved R4 head `b3daf99ad`, untouched here: R3 `kx_secret_absent` + renderer removal of stale `sites.env` on confirmed absence (AWS only `ResourceNotFoundException`; Huawei only documented `CSMS.0106`; transient/race/stale-kx-lib keep the file and fail 65); R4 `kx_secret_pending_deletion` (AWS describe OK with non-empty `DeletedDate`) → delete recovery window treated as absent for cleanup, plus the guard's state-specific messages.
- **Remaining piece fixed here:** `sites` bag **KEY** validation so `sites.env` can only receive well-formed variable names. This closes the malformed-line/extra-variable injection path; the stale-file lifecycle was R3/R4.
- As-built doc §8 carries this mapping; §7 notes Q-1041 is a separate branch stacked on R4.

## 4. Commits (all local; normal messages, no skip token)

| Commit | Role |
| --- | --- |
| `d68467382c99f16f4bb8a715ed779cd344a58aca` | red-first test only, on R4 base `b3daf99ad` (KEY validation) |
| `e9209eac50c728621be92a4a982eb852db95e9b1` | Q-1041 implementation: `kx-render-env.sh` sites KEY validation; docs §8; comment-only trims (manifest pinned at this commit) |
| `e112a61b46b100416125341326917f64074b05b8` | **interim Q-1041 head** (superseded): manifest regen + pin bump to `e9209eac` |
| `bfb84fcd702ae1920c258eda75e462eeeda9f5f7` | red-first test update for E1 R4 LOW-1 wording, on `e112a61b` |
| `96336d1e0de445a4e71daa50681a076f18d712d7` | Q-1041 follow-up implementation: LOW-1 precise wording (`kx-render-env.sh`, `kx-deploy.sh`, docs, `PROVIDER_SITES_ORIGIN.md`) + LOW-2 stale doc-table rows; comment-only trims (manifest pinned at this commit) |
| `c2e9932565bb9b9bbcb20b63504aa0256fd5f95d` | **final head**: follow-up manifest regen + default pin bump to `96336d1e` + tests/shim/docs |

## 5. Red-first and test evidence (FIXTURE_TESTED, synthetic sentinels only)

- **Base `b3daf99ad` (E1 R4 approved head):** guard 12/12, render 22/22, deploy-guard 9/9, kx-host-refresh 17/17, gha 22/22, tofu 3/3.
- **Red `d6846738` (KEY validation test on R4 base):** render **23 tests, 22 pass / 1 fail**.
- **Interim `e112a61b`:** guard 12/12, render 23/23, deploy-guard 9/9, dormant PASS, test-deploy-guards PASS, kx-host-refresh 17/17, gha 22/22, tofu 3/3.
- **Red `bfb84fcd` (LOW-1 wording assertions on `e112a61b`):** render **22 pass / 1 fail**; deploy-guard **6 pass / 3 fail**.
- **Final head `c2e99325`:**
  - `node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs` → **23/23 pass** (Q-1041 bad keys newline/CR/space/`=`/dash/leading digit/empty/control char/non-ASCII → exit 65, stale `sites.env`/`provider.env` untouched, no marketplace/edge/postgres, `platform.env` already rewritten, names-only `shape:` message, no key/value leak; non-object/mixed-array/string bags rejected; valid-key control renders as today; R4 pending-deletion/confirmed-absent/transient/race/stale-kx-lib cases green; LOW-1 precise recovery wording asserted).
  - `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs` → **12/12 pass**.
  - `node --test infra/tofu/deploy/scripts/per-service-env-deploy-guard.test.mjs` → **9/9 pass** (all three refusal states assert render-and-re-apply / `KX_FORCE=1 kx-deploy.sh` / "or a new release"; pending asserts the host-refresh limit text).
  - `node --test infra/tofu/deploy/scripts/kx-host-refresh.test.mjs` → **17/17**; `gha-kx-test-host-refresh.test.mjs` → **22/22**.
  - `bash infra/tofu/deploy/scripts/test-provider-database-env-dormant.sh` → **PASS**; `bash infra/tofu/deploy/scripts/test-deploy-guards.sh` → PASS; `bash -n` OK for `kx-render-env.sh`, `kx-deploy.sh`, `kx-provider-split-env.sh`, `kx-lib.sh`, `gha-kx-test-host-refresh.sh`; `node --check` OK for the gha test and fake-AWS shim; `jq -e` owner map OK; `git diff --check` clean.
  - `tofu test` in `infra/tofu/modules/compute_host/aws` → **3 passed / 0 failed** (EC2 user-data guard, roundtrip, oversize negative control); comment-only trims in embedded files kept it green.

## 6. Manifest pin (like R1–R4; 17 pinned files verified)

- `host-refresh-manifest.json` regenerated from **follow-up implementation commit `96336d1e0de445a4e71daa50681a076f18d712d7`**: **17 files**, `pinnedCommit` = `96336d1e…` (ancestor of final head `c2e99325`); all 17 sha256 match at the pin and at the final head.
- Changed sha256 vs E1 R4: `kx-render-env.sh` `b0ebd54a14a903213549f6e323d04839263647d0797760f1951e720e6607fb7d`; `kx-deploy.sh` `58ba18bc96ed29895f7a975b11155568fc3f0ad9a92c45cf3f65be849965cd03`; `kx-provider-split-env.sh` `c48e4dbd69686294c441e9e0919353e7fa25d016666ad3562d974e69f57f11cd` (comment-only); `provider.env.template` `926f1346955ee56adf63e09416c806a75fd8dd605a87dabfd3ae0af4abae8c81` (comment-only). (Interim Q-1041 pin `e9209eac` / hashes are superseded and recorded in the as-built doc §8.)
- Default `KX_HOST_REFRESH_PIN` in `gha-kx-test-host-refresh.sh`, its tests and fake-AWS shim use `96336d1e…`; `kx-host-refresh.test.mjs` expects `pinned=b0ebd54a14a9`; host-refresh docs pin notes updated (prior `e9209eac`/`2ea9af83`/`2d08f1ac`/`05d20b6c`/`68b79a20`/`e165b419` evidence remains historical).

## 7. Audit counts (MEASURED, names and counts only)

- **R1 full counts carry:** the audit reads compose files, env templates and the owner map; it does not read `kx-render-env.sh`/`kx-deploy.sh`. Compose, `per-service-secret-owners.json` and all allowlist names are unchanged in Q-1041 (env-template edits are comment-only). R1 full run: before (`7d42877e3`) → after (`150802f6`): foreign_secrets 4 → 4, foreign_env_files **3 → 0**, unclassified 14 → 14, shared 0 → 0, UNKNOWN services **5 → 2**, exit 1; E1/E2/E3 findings 3 → 0, S2–S4 3 → 0; negative control fired.
- **Q-1041 final-head mini-root check** (clinic audit v1.0.0 + config from clinic `0c795afc6`, `--root workspace=<worktree>` only): `platform-provider` and `platform-sites` in `kx-test`/`kx-pilot`/`kx-prod` all PARSED with `foreign_env_files 0 / foreign_secrets 0 / unclassified 0`; `/opt/kx/env/sites.env` findings 0; exit 3 only because the other four roots were not supplied. No E1-relevant change vs R1/R4.
- Remaining full-run rows are other plan items (F1–F4, U1–U14, S1, M1/M2); audit still exits 1 / UNKNOWN coverage; **C2 NOT MET**.

## 8. Merge / H0 / review

- **POST-H0; local only; no push/PR before H0.** Stacked on E1 R4 `b3daf99ad`; **separate change; does not block E1**. Merge order: E1 R4 first, then this (or as the coordinator rules); record the new workspace sha in C2 evidence.
- **M2 (`PF-C2E1-01`)** residual is this Q-1041 change (sites bag KEY validation; E1 R4 LOW-1/LOW-2 included in the follow-up on the same branch); the stale-`sites.env` lifecycle part is already covered by R3/R4 as mapped in §3.
- **Requested review:** non-author review **bound to final head `c2e9932565bb9b9bbcb20b63504aa0256fd5f95d`** (`deepseek/c2-e1-sites-key-validation`), covering: Q-1041 key regex + fail-closed order/no-per-service-write, names-only key-shape message (no key/value leak), non-object/mixed-array handling, valid keys unchanged, R4 cleanup preserved; E1 R4 LOW-1 precise render-and-re-apply wording + host-refresh limit in renderer logs/guard messages/docs; LOW-2 merged/refreshed doc table rows and current manifest pin; manifest pin `96336d1e` + 17 hashes; comment-only trims and unchanged compose/owner map. (Interim `e112a61b` was not separately reviewed; the final head supersedes it.) No review-pr keys; I did not author-review my own change.
- **Residual / out of scope:** F1–F4, U1–U14, S1, M1/M2 (other owners); Clinic audit config/tool untouched; host/cloud UNVERIFIED; C2 NOT MET.
