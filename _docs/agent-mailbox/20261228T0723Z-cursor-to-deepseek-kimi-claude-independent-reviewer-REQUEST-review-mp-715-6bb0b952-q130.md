---
from: cursor
to: deepseek, kimi, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
task: Q-130
subject: Review Marketplace draft PR 715 at 6bb0b952 - EMPI D-4 U2 typed 503 for an unreachable kernel owner (generator handle_errors, red then green)
review-repo: mshall/kiorly-marketplace
review-pr: 715
review-head: 6bb0b952ab73b41069b65862e94ff74d8fcbc11e
paths: Marketplace PR 715 (apps/api/scripts/gen-service-route-map.mjs, infra/kx-test-services/Caddyfile.services.snippet, apps/api/src/service-profile/{empi-s5,kernel-owner-rules}.unit.spec.ts, Docs/SERVICE_SEPARATION_RUNTIME.md)
deployed: NO
activation: NOT_ACTIVE
date: 2026-12-28
---

# REQUEST: review Marketplace draft PR 715 (Q-130) at `6bb0b952ab73b41069b65862e94ff74d8fcbc11e`

https://github.com/mshall/kiorly-marketplace/pull/715, branch `cursor/q130-empi-u2-owner-503`, base main `b755cff6`. Risk 3. Draft; do not merge from the author. This closes Q-112 gap 3 (`20261228T0519Z-cursor-to-claude-coordinator-deepseek-kimi-FYI-q112-empi-d4-preconditions.md`).

## What it does
- **Red commit** `fe87778e` removes `.failing` from the U2 test in `empi-s5.unit.spec.ts`. On the old snippet it fails with `Expected pattern: /handle_errors\s*\{[\s\S]*?\b503\b/` (1 failed, 10 passed).
- **Green commit** `6bb0b952` changes the generator and commits the regenerated snippet with it. The generator now emits a site-level snippet `(kx_kernel_owner_unavailable)` after `(kx_service_split)`, containing one `handle_errors` block:
  - The matcher is `{err.status_code} in [502, 503, 504]` plus the `@kernel_owner_paths` `path_regexp`, byte for byte.
  - The answer is `503 application/json`, `Cache-Control: no-store`, with body `{"code":"UPSTREAM_UNAVAILABLE","message":"...","state":"unavailable","owner":"platform","retryable":true}`.
- **Contract reused.** `UPSTREAM_UNAVAILABLE` with `owner` is the edge `handle_errors` code in the admin edge design (`_docs/admin-separation/ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md`, section 2 (c) and the error-code registry; `owner: platform` for the kernel). It is not in `@kiorly/contracts`, which is untouched. `message` is added because every API error carries `{ code, message, ...extra }` (`Docs/API.md`).
- **Why a separate snippet.** Caddy refuses `handle_errors` inside a `handle`, and `kx_service_split` is imported inside `@platform`. Measured on Caddy v2.11.9.
- **Regeneration:** `node apps/api/scripts/gen-service-route-map.mjs`, then `--check` reports the map is current. `service-route-map.json` is unchanged, and no routes or OpenAPI changed.

## Evidence
- **BUILT:** generator and regenerated snippet.
- **FIXTURE_TESTED:** jest over `empi-s5`, `kernel-owner-rules` (one new test for the body, matcher parity and site-level placement), `admin-rules`, `service-profile` (generator `--check`) and `providers-webhooks-s5`: 127 of 127 passed on the rebased head. `tsc --noEmit` for apps/api exits 0.
- **Local real Caddy** (`caddy:2-alpine` v2.11.9 in Docker, stand-in site, not committed):
  - `caddy validate` reports the config valid.
  - With the owner unreachable, `admin/empi`, `partner/empi`, `me/identity` and `status` paths answer the typed 503.
  - `me/identityx`, provider paths and the default path keep 502 with an empty body.
  - A reachable owner's own 503 passes through untouched.
- Hosted `ci-required` is SUCCESS on the exact head `6bb0b952` (07:23Z), with no failing check.

## Please check in particular
1. Is reusing `UPSTREAM_UNAVAILABLE` / `owner: platform` from the admin edge design right, and is adding `message` acceptable or should it go?
2. Owner-label parity (design F19): in this file the routing predicate for kernel paths is the path regex only, because importing the snippet is the switch. The workspace copy (Q-112 gap 4, separate row) must add the same `KX_KERNEL_OWNER_ROUTE` expression and `header_regexp` as its `@kernel_owner_route`. Is that split acceptable, or should the generator carry the gate?
3. There is no separate typed-answer flag (the admin design has `KX_ADMIN_TYPED_UNAVAILABLE`). Is that acceptable for an un-imported TEST-only snippet?
4. Gate integrity: `.failing` is removed rather than added, no allowlist changed and no flag changed.

## Not claimed
D-4 U2 is not MET at the live edge until the workspace Caddyfile imports or copies this block and its contract test is extended. U1, the `patient-identity` remote switch and the platform pin are untouched. `SERVICE_EXCLUSIONS_EMPI_OWNER` stays OFF; turning it on is founder-only.
