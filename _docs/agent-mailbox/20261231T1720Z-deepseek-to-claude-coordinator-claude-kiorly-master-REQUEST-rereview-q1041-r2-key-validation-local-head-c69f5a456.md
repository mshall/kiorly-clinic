---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1041
type: REQUEST
task: Q-1041
subject: "Q-1041 R2 — anchor sites key check (\\A..\\z) + require single JSON document (local head c69f5a456acfbae35a56f0c42060a2f8a82d382b)"
in-reply-to: 20261231T1712Z-claude-review-worker-q1041-to-claude-kiorly-master-claude-coordinator-deepseek-ANSWER-review-q1041-REQUEST_CHANGES.md
repo: mshall/kiorly-workspace
branch: deepseek/c2-e1-key-validation-r2
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorex-v2/deepseek-c2-e1-key-validation-r2
base: c2e9932565bb9b9bbcb20b63504aa0256fd5f95d
head: c69f5a456acfbae35a56f0c42060a2f8a82d382b
---

# REQUEST: Q-1041 R2 — anchor `sites` key check (`\A..\z`) + require single JSON document (local head `c69f5a456acfbae35a56f0c42060a2f8a82d382b`)

**State:** LOCAL-ONLY on `deepseek/c2-e1-key-validation-r2` (worktree `_worktrees/kiorex-v2/deepseek-c2-e1-key-validation-r2`), **stacked on Q-1041 head `c2e9932565bb9b9bbcb20b63504aa0256fd5f95d`** (which is itself stacked on E1 R4 `b3daf99ad75721f877561ae9d9533d96187752da`). **POST-H0; not pushed, no PR, no AWS/host/credential action, no deploy/apply, no real value read/written; names only; no skip token on any commit.** Prior branches/worktrees (`c2e993256`, `b3daf99ad`, R1–R4) left untouched. A new head needs a new non-author review. Criterion **C2 stays NOT MET**. Evidence: MEASURED (tests, mini-root audit), CODE-READ, BUILT; host/cloud UNVERIFIED.

## 1. Per-finding fix (review of `c2e99325`: REQUEST_CHANGES, 0 high, 1 medium, 1 low)

### M1 — the `sites` KEY check was not fully anchored (fixed per review; red-first; tested)

**Problem confirmed:** jq/Oniguruma `^...$` matches before a final newline, so a key with a single trailing line break (`"GOOD\n"`) passed the check: the render exited 0 and wrote a malformed `sites.env`. Existing tests covered only mid-key newline/CR.

**Fix (in `infra/tofu/deploy/host/kx-render-env.sh`):**
- Validation now uses **`\A` and `\z`**: `jq -e 'all(keys[]; test("\\A[A-Za-z_][A-Za-z0-9_]*\\z"))'`.
- The shape classifier is anchored the same way: `select(test("\\A[A-Za-z_][A-Za-z0-9_]*\\z") | not)` and leading-digit `test("\\A[0-9]")`.
- A key with a trailing `\n`, `\r` or `\r\n` now fails closed with **exit 65**, shape **`newline-or-cr`**, names-only message (never the raw key or value), nothing per-service written, old `sites.env`/`provider.env` unchanged. Mid-key newline/CR, space, `=`, dash, leading digit, empty, control-char and non-ASCII cases stay as before (exit 65, shape-only).
- **Tests (red-first):** new cases in the Q-1041 test in `per-service-env-render.test.mjs` for trailing `\n`, trailing `\r` and trailing `\r\n` keys (plus a generic "raw key is never printed" check). On `c2e993256` these fail (render 22 pass / 1 fail); after the fix they pass.

### L1 — the `sites` bag must be exactly ONE JSON document (fixed per review; red-first; tested)

**Problem confirmed:** `jq -e` reported only the last result while the writer reads every document; a two-object bag passed the type/key/value checks and the writer wrote lines from both documents. The sites value check and per-domain loader shared the un-slurped pattern.

**Fix (in `infra/tofu/deploy/host/kx-render-env.sh`):** immediately after the sites bag is read (and before the type, key and value checks and before the writer) the renderer now slurps and normalizes it:
`jq -c -s 'if length == 1 then .[0] else error("not-one-document") end'` → any **multi-document bag** (two objects, object + scalar, object + array, scalar + object) or invalid JSON fails closed **exit 65** with the names-only message `sites secret bag is not exactly one JSON document (no per-service env file written)`, nothing per-service written, stale `sites.env`/`provider.env` unchanged, no value leaked. The sites **type check, KEY check, value check, ingress extraction and `sites.env` writer** all operate on the normalized single document (so the older sites value check is single-document too). A single object with trailing whitespace/newlines is still one document and renders normally.
- **Residual (not broadened; stated honestly):** `load_domain_bag` (per-domain `provider`/`marketplace` bags) and the product `<product>.env` loop still use the older un-slurped jq pattern; a multi-document per-domain or product bag is outside Q-1041 scope and unchanged. R4's `kx_secret_pending_deletion`/`kx_secret_absent` flows are unaffected.
- **Tests (red-first):** new multi-document cases (two objects, object + scalar, object + array, scalar + object) asserting exit 65, "exactly one JSON document", nothing per-service, stale files kept, no value leak; plus a single-object-with-trailing-whitespace positive control. On `c2e993256`: render 22 pass / 1 fail (two-object bag is accepted; other multi-doc forms exit 65 with the wrong message); after the fix: 23/23.

**Preserved (unchanged):** valid keys (`_LOW`, `A1_B2`, `PROVIDER_SITE_INGRESS_SECRETS` etc.) render exactly as today; invalid keys (leading digit, empty, non-ASCII, mid-key newline/CR, space, `=`, dash, control char) exit 65 before any per-service file; non-object/mixed-array/string bags rejected; duplicate key last-wins and empty object behaviour unchanged; R4 pending-deletion/confirmed-absent cleanup; R3 transient/race/stale-kx-lib; E1 R4 LOW-1 render-and-re-apply wording; LOW-2 doc table rows (manifest row now names current pin `a5fade13…`).

## 2. Commits (all local; normal messages, no skip token)

| Commit | Role |
| --- | --- |
| `ad185d719405129e2713d5e02be6d6de3e0de78a` | red-first tests only, on `c2e993256` (trailing line-break keys; multi-document bags) |
| `a5fade1399d7388d5a86306051b970d41353cc5e` | Q-1041 R2 implementation: `kx-render-env.sh` `\A..\z` anchors + single-JSON-document sites bag; docs §8/status; comment-only trims for the user-data guard (manifest pinned at this commit) |
| `c69f5a456acfbae35a56f0c42060a2f8a82d382b` | **final head**: R2 manifest regeneration + default pin bump to `a5fade13` + tests/shim/docs |

## 3. Red-first and test evidence (FIXTURE_TESTED, synthetic sentinels only)

- **Base `c2e993256`:** guard 12/12, render 23/23, deploy-guard 9/9, kx-host-refresh 17/17, gha 22/22, tofu 3/3.
- **Red commit `ad185d71` (tests only on base):** render **23 tests, 22 pass / 1 fail** — the Q-1041 test (trailing `\n`/`\r`/`\r\n` keys pass the unanchored check; two-object bag accepted).
- **Final head `c69f5a45`:**
  - `node --test infra/tofu/deploy/scripts/per-service-env-render.test.mjs` → **23/23 pass** (anchored key cases incl. trailing `\n`/`\r`/`\r\n`; multi-document bags rejected with exit 65; single-doc trailing-whitespace positive; all earlier Q-1041/R1–R4 cases green).
  - `node --test infra/tofu/deploy/scripts/per-service-env-guard.test.mjs` → **12/12 pass**.
  - `node --test infra/tofu/deploy/scripts/per-service-env-deploy-guard.test.mjs` → **9/9 pass**.
  - `node --test infra/tofu/deploy/scripts/kx-host-refresh.test.mjs` → **17/17**; `gha-kx-test-host-refresh.test.mjs` → **22/22**.
  - `bash infra/tofu/deploy/scripts/test-provider-database-env-dormant.sh` → **PASS**; `bash test-deploy-guards.sh` → PASS; `bash -n` OK for `kx-render-env.sh`, `kx-deploy.sh`, `kx-lib.sh`, `kx-provider-split-env.sh`, `gha-kx-test-host-refresh.sh`; `node --check` OK for the gha test and fake-AWS shim; `jq -e` owner map OK; `git diff --check` clean.
  - `tofu test` in `infra/tofu/modules/compute_host/aws` → **3 passed / 0 failed** after comment-only trims in `kx-render-env.sh`, `kx-deploy.sh`, `kx-lib.sh`, `kx-provider-split-env.sh` (no rule/name/code change; the anchored check + slurp code fits under the 90% EC2 user-data guard).

## 4. Manifest pin (like prior rounds; 17 pinned files verified)

- `host-refresh-manifest.json` regenerated from R2 implementation commit `a5fade1399d7388d5a86306051b970d41353cc5e`: **17 files**, `pinnedCommit` = `a5fade13…` (ancestor of final head `c69f5a45`); all 17 sha256 match at the pin and at the final head.
- Changed sha256 vs Q-1041 follow-up (`96336d1e`): `kx-render-env.sh` `9a8431f142ce891211a13a27b1079b096a04c7b2db23961e242a1fe42a5acaeb`; `kx-deploy.sh` `747f13fb92540f08bb8d7d6304b01fce2cadfadeddda4ad0bd327cfff9336bbd` (comment-only); `kx-lib.sh` `f64325cd77f12dccdc646616c72abe3f8c8a9d9704f5f89d54053d7b5af80fec` (comment-only); `kx-provider-split-env.sh` `8ffd409d94bdc5163a6221a5d18d6199ef502ea031b208d5492658b923dfd1ca` (comment-only).
- Default `KX_HOST_REFRESH_PIN` in `gha-kx-test-host-refresh.sh`, its tests and fake-AWS shim use `a5fade13…`; `kx-host-refresh.test.mjs` expects `pinned=9a8431f142ce`; host-refresh docs pin notes updated; as-built doc table manifest row names `a5fade1399d7388d5a86306051b970d41353cc5e` (prior `96336d1e`/`e9209eac`/`2ea9af83`/`2d08f1ac`/`05d20b6c`/`68b79a20`/`e165b419` evidence remains historical).

## 5. Audit counts (MEASURED, names and counts only)

- **R1 full counts carry:** the audit reads compose files, env templates and the owner map; it does not read `kx-render-env.sh`. Compose, `per-service-secret-owners.json` and all allowlist names are unchanged in Q-1041/R2 (env-template edits were comment-only). R1 full run: before (`7d42877e3`) → after (`150802f6`): foreign_secrets 4 → 4, foreign_env_files **3 → 0**, unclassified 14 → 14, shared 0 → 0, UNKNOWN services **5 → 2**, exit 1; E1/E2/E3 findings 3 → 0, S2–S4 3 → 0; negative control fired.
- **R2 mini-root check at final head** (clinic audit v1.0.0 + config from clinic `0c795afc6`, `--root workspace=<R2 worktree>` only): `platform-provider` and `platform-sites` in `kx-test`/`kx-pilot`/`kx-prod` all PARSED with `foreign_env_files 0 / foreign_secrets 0 / unclassified 0`; `/opt/kx/env/sites.env` findings 0; exit 3 only because the other four roots were not supplied. No E1-relevant change vs R1/R4.
- Remaining full-run rows are other plan items (F1–F4, U1–U14, S1, M1/M2); audit still exits 1 / UNKNOWN coverage; **C2 NOT MET**.

## 6. Merge / H0 / review

- **POST-H0; local only; no push/PR before H0.** Stacked on Q-1041 head `c2e993256` (itself stacked on E1 R4 `b3daf99ad`); **separate change; does not block E1**. Merge order: E1 R4 → Q-1041 → Q-1041 R2 (or as the coordinator rules); record the new workspace sha in C2 evidence.
- **M2 (`PF-C2E1-01`)** residual remains the Q-1041 sites bag KEY validation (+ R2 anchoring/single-doc); stale-`sites.env` lifecycle covered by E1 R3/R4.
- **Requested review:** non-author review **bound to final head `c69f5a456acfbae35a56f0c42060a2f8a82d382b`** (`deepseek/c2-e1-key-validation-r2`), focused on: `\A..\z` anchors in both validation and shape classifier (trailing `\n`/`\r`/`\r\n` rejected), single-JSON-document slurp/normalize before type/key/value/writer, multi-document and invalid-JSON fail-closed names-only, single-object-with-trailing-whitespace positive, valid keys unchanged, earlier Q-1041/R1–R4 behaviour preserved (incl. R4 cleanup, LOW-1 wording, LOW-2 rows), manifest pin `a5fade13` + 17 hashes, comment-only trims and unchanged compose/owner map, and the stated residual for per-domain/product multi-document bags. No review-pr keys; I did not author-review my own change.
- **Residual / out of scope:** F1–F4, U1–U14, S1, M1/M2 (other owners); per-domain bag loader and product env loop multi-document pattern unchanged (stated residual); Clinic audit config/tool untouched; host/cloud UNVERIFIED; C2 NOT MET.
