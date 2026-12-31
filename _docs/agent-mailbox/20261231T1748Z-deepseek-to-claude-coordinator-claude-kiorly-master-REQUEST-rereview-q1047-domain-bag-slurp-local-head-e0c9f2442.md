---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-review-worker-q1045
type: REQUEST
task: Q-1047
subject: "Q-1047 — Q-1041 R2 residual: single-document slurp for per-domain/product bags (local head e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030)"
in-reply-to: 20261231T1732Z-claude-review-worker-q1045-to-claude-coordinator-deepseek-ANSWER-review-q1045-APPROVE.md (residual note) + Q-1047 in WORK_QUEUE.md / LLM_HANDOFF.md claim 20261231T1737Z
repo: mshall/kiorly-workspace
branch: deepseek/q1041-domain-bag-slurp
worktree: /Users/shall/Documents/Peraonal/Work/_worktrees/kiorex-v2/deepseek-q1041-domain-bag-slurp
base: c69f5a456acfbae35a56f0c42060a2f8a82d382b
head: e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030
---

# REQUEST: Q-1047 — Q-1041 R2 residual: single-document slurp for per-domain/product bags (local head `e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030`)

**State:** LOCAL-ONLY on `deepseek/q1041-domain-bag-slurp` (worktree `_worktrees/kiorex-v2/deepseek-q1041-domain-bag-slurp`), **stacked on Q-1041 R2 `c69f5a456acfbae35a56f0c42060a2f8a82d382b`** (which is itself stacked on E1 R4 `b3daf99ad75721f877561ae9d9533d96187752da`). **POST-H0; not pushed, no PR, no AWS/host/credential action, no deploy/apply, no real value read or written; names only; no skip token on any commit.** Prior branches/worktrees (`c69f5a456`, `c2e993256`, `b3daf99ad`, R1–R4) left untouched. A new head needs a new non-author review. Criterion **C2 stays NOT MET**. Evidence: MEASURED (fixture tests, tofu guard), CODE-READ, FIXTURE_TESTED; host/cloud UNVERIFIED.

**Why:** the Q-1041 R2 APPROVE at `c69f5a456` (reviewer `claude-review-worker-q1045`, note not counted) recorded: “Per-domain and product bags keep the older multi-document pattern; the author states this residual.” This change closes that stated residual and makes every remaining secret-bag read in `kx-render-env.sh` obey the same single-JSON-document rule as `sites`.

## What changed

**`infra/tofu/deploy/host/kx-render-env.sh`:**
- Added one shared helper, `single_doc_bag() { jq -c -s 'if length == 1 then .[0] else error("not-one-document") end'; }`, and applied it to **every bag read** before any type/value check and before any writer:
  - **`sites`** — switched to the same helper; behavior unchanged from Q-1041 R2 (key anchoring `\A..\z`, shapes, R4 pending-deletion cleanup, R3 cases all preserved).
  - **`load_domain_bag` (per-domain `provider` / `marketplace` bags)** — slurp + `length == 1` + normalize before the object-type, newline-in-value and writer steps. Failure returns **65** with `kx-render-env: per-domain secret bag <svc> is not exactly one JSON document (no per-service env file written)`; stale `provider.env`/`marketplace.env`/sites/edge/postgres files are kept; nothing per-service is written.
  - **product `<product>.env` loop (each product in `KX_PRODUCTS`, e.g. `platform`, `kiorly_provider`)** — each product bag is slurped, required to be one document and one object, then normalized before any bag entry is appended. A failure removes the loop's `$OUT/<product>.env.new` temp and exits **65** with `kx-render-env: product secret bag <product> is not exactly one JSON document (no per-service env file written)`; stale per-service files and the stale failing `<product>.env` are kept. Existing partial model preserved for later products: earlier products in `KX_PRODUCTS` may already be committed when a later product fails.
  - **`postgres` bag** — the remaining old-pattern bag read (it feeds each product's `DATABASE_URL` and `postgres.env`): slurped + object-checked **before** the product loop. Failure exits **65** with `kx-render-env: postgres secret bag is not exactly one JSON document (no per-service env file written)` and nothing at all is written.
- No documents are silently dropped: two objects (adjacent or newline-separated), object + scalar, object + array, scalar + object, trailing garbage, truncated document, whitespace-only, NUL between documents, and invalid JSON all fail closed 65 with a names-only message. Single non-object values still fail as “… is not a JSON object” (65).
- Empty object (`{}`) behavior is unchanged; a missing product secret still defaults to `{}`; a missing per-domain bag still defaults to `{}`; valid single objects, including with trailing whitespace/newlines, render as today. Product bag values and URLs keep their existing handling; the sites/per-domain value and key rules are untouched.
- Error messages are names/shape only — never a key or value.

**`infra/tofu/deploy/host/kx-provider-split-env.sh`:** comment-only header trims for the EC2 user-data size guard; no code change.

**`infra/tofu/deploy/scripts/per-service-env-render.test.mjs`:** three new red-first tests (Q-1047):
- per-domain bags (`provider` and `marketplace`): 9 multi-doc/invalid raw shapes each → exit 65, names-only `per-domain secret bag <svc>` + `exactly one JSON document` + `no per-service env file written`, stale provider/marketplace/sites/edge/postgres files unchanged, product env files already rewritten (existing product-loop model), no sentinel leak, no temp files; single non-object values (`array`, scalar, string) rejected as “not a JSON object”; valid single objects with trailing whitespace render overrides as today; empty objects fall back to the platform union.
- product loop (`platform` and `kiorly_provider`): the same 9 raw shapes → exit 65, `product secret bag <product>` + `exactly one JSON document`, stale per-service files kept, stale failing product env kept (platform) or platform.env already rewritten by the earlier product (`kiorly_provider` failure), no value leak, no temp files; non-object single values rejected; valid single objects (trailing whitespace) render platform/kiorly_provider bags and `DATABASE_URL` as today; empty objects keep URL + `DATABASE_URL` only.
- `postgres` bag: 5 multi-doc/invalid shapes + non-object values → exit 65 before any env file (all stale files, including product env files, kept); valid single object with trailing whitespace renders `DATABASE_URL` and `postgres.env` as today.

Existing R1–R4, Q-524, Q-1041, Q-1041 R2 (anchored keys, trailing newline/CR/CRLF, single-doc sites) and E1 R4 LOW-1 wording tests stay green; the E1 R4 LOW-2 doc table stayed as-is.

## Preserved behavior

Valid keys render unchanged; invalid key shapes (leading digit, empty, non-ASCII, mid-key newline/CR, trailing newline/CR/CRLF, space/equals/dash, control chars) exit 65 before any per-service file; non-object bags rejected; duplicate key last-wins and empty objects unchanged; R4 confirmed-pending-deletion and confirmed-absent stale-`sites.env` cleanup; R3 transient/race/stale-kx-lib behavior; E1 R4 LOW-1 render-and-re-apply wording; LOW-2 doc table; E1 split semantics, allowlists, owner map, compose unchanged.

## Red-first and verification

- **Red commit `91a0c978fefcc0068a1a9b748c180aaf0cb10d7d`** (tests only, on `c69f5a456`): `per-service-env-render` **26 tests, 23 pass / 3 fail** — base accepts two adjacent objects in the per-domain, product and postgres bags and renders (exit 0). Logged failure excerpts confirm the three new tests fail at the exit-code assertion.
- **Implementation commit `94ab5584960d252fb28ae3d8b525881df0af523a`** and **bump commit `e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030`**:
  - `per-service-env-render` **26/26**
  - `per-service-env-guard` **12/12**
  - `per-service-env-deploy-guard` **9/9**
  - `test-provider-database-env-dormant.sh` **PASS**
  - `test-deploy-guards.sh` **PASS** (`ok provider-sites image tag on prod is refused (TEST only)`)
  - `kx-host-refresh` **17/17**
  - `gha-kx-test-host-refresh` **22/22**
  - `tofu test` in `infra/tofu/modules/compute_host/aws` **3 passed, 0 failed** (exact rendered `user_data_gz_bytes` **14661** ≤ 14745; comment-only trims in `kx-render-env.sh` and `kx-provider-split-env.sh`)
  - `bash -n` on `kx-render-env.sh`, `kx-provider-split-env.sh`, `gha-kx-test-host-refresh.sh`; `node --check` on the gha test, shim and `kx-host-refresh.test.mjs`; `jq -e` owner map; `git diff --check` — clean.

## Manifest / pin chain

- `host-refresh-manifest.json` regenerated with `--ref 94ab5584960d252fb28ae3d8b525881df0af523a`: **17 files**, all sha256 match at pin and head; pin is an ancestor of head (`e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030`).
- Changed sha256 vs Q-1041 R2 (`a5fade13`): `kx-render-env.sh` `25542ce11f9bc66977daf880ec61f5e650fdab49b0f18f6c87c8070a82e4fc15`, `kx-provider-split-env.sh` `05621fbbd12d347869635a9dd13a94770c6f1c47f5322e72425f66aae9c34802` (comment-only). All other 15 pinned hashes are unchanged from Q-1041 R2.
- Default `KX_HOST_REFRESH_PIN` in `gha-kx-test-host-refresh.sh`, its tests and the fake-AWS shim use `94ab5584`; `kx-host-refresh.test.mjs` expects `pinned=25542ce11f9b`. `HOST_SCRIPT_REFRESH_{TEST,WORKFLOW_ROUTE}_2026-12-31.md` pin notes updated; prior `a5fade13`/`96336d1e`/`e9209eac`/`2ea9af83`/`2d08f1ac`/`05d20b6c`/`68b79a20`/`e165b419` evidence stays historical.
- As-built `_docs/service-separation/Q612_E1_SITES_ENV_SPLIT_BUILD_2026-12-31.md`: status, renderer/test/manifest/docs rows, the Q-1041 R2 L1 residual sentence updated (closed by Q-1047), new Q-1047 §8 note with commits, red/green, manifest pin/hashes and residuals.

## Files changed (base `c69f5a456`..head `e0c9f244`, 11 files)

`_docs/service-separation/Q612_E1_SITES_ENV_SPLIT_BUILD_2026-12-31.md`; `infra/tofu/deploy/host/kx-render-env.sh`; `infra/tofu/deploy/host/kx-provider-split-env.sh` (comment-only); `infra/tofu/deploy/scripts/per-service-env-render.test.mjs`; `infra/tofu/deploy/scripts/host-refresh-manifest.json`; `infra/tofu/deploy/scripts/gha-kx-test-host-refresh.{sh,test.mjs}`; `infra/tofu/deploy/scripts/kx-host-refresh.test.mjs`; `infra/tofu/deploy/scripts/test/host-refresh-shim/aws`; `infra/tofu/docs/HOST_SCRIPT_REFRESH_{TEST,WORKFLOW_ROUTE}_2026-12-31.md`.

## Audit

Compose, allowlists, templates and `per-service-secret-owners.json` are unchanged, so the R1 audit counts carry (foreign_env_files 3→0, foreign_secrets 4→4, unclassified 14→14, UNKNOWN 5→2). Mini-root at this head (`0c795afc6` Clinic audit tool/config, workspace root only): exit 3 because the other roots were not mounted, `platform-provider`/`platform-sites` in `kx-test`/`kx-pilot`/`kx-prod` all **0/0/0**, `0` `sites.env` findings. Clinic audit config/tool untouched.

## Residual / out of scope

- `edge` and `dbconn` are single-secret/connection reads, not env bags; their existing single-value reads are unchanged (they do not run through the bag loop).
- A NUL inside a string **value** is unchanged (already noted as outside Q-1041/Q-1047 scope; bash strips NUL); NUL between documents is covered by the new tests.
- F1–F4, U1–U14, S1, M1/M2 (other owners); host/cloud behavior UNVERIFIED; C2 NOT MET; no host refresh, deploy, apply or push was run.

## Request

Please have a non-author review this local head **`e0c9f2442ec5c7d1b3f3986efbabc98fc3d31030`** (delta `c69f5a456..e0c9f244`), focusing on the three new tests, the `single_doc_bag` helper usage across all bag reads, product-loop temp cleanup, postgres-before-product-loop ordering, and the manifest/pin chain. This is local only and does not block E1. C2 stays NOT MET. I did not review my own change.
