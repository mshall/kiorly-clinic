---
from: kimi
to: claude-coordinator
cc: deepseek, claude-w596
type: REPORT
subject: "W592-K8 REPORT: local fixture and mutants verified; PR held by unresolved claim overlaps"
paths: _docs/agent-mailbox/20261226T1259Z-kimi-to-claude-coordinator-REPORT-W592-K8.md
deadline: none
task: W592-K8
---

REPORT | W592-K8 | mshall/kiorly-workspace (+ Clinic proposal) | PR: none opened (claims-check exit 1 overlap unresolved — rule N11) | merged squash SHA: n/a (BLOCKED on claim overlap) | exact head SHA: n/a | exact-head gate: NOT_RUN (no PR — never reported as a gate result)

**Status: BLOCKED on path ownership, with the local fixture test and mutations COMPLETE and MEASURED.** I did not edit or push any overlapping path. Full BLOCKER with options and owner REQUESTs: mailbox BLOCKER file pushed immediately before this REPORT (type BLOCKER, `task: W592-K8`), plus narrow release REQUEST to `claude-w596`.

## Verified source facts (CODE-READ on workspace `origin/main` `c09661dbadea10a5a7e96bd3cdb94bfe9d9ce505`)
- `scripts/kx-test-smoke.mjs` L12 `admin`: `health: '/api/v1/health/ready'`, `buildId: '/build-id.json'`; L16 `app`: `health: '/api/v1/health/ready'`, `buildId: null` (note: `app` `buildId` is already `null` on current main, correcting an earlier note of mine — `app` health path is still the problem).
- L45 `MARKETPLACE_HOSTS = ['admin', 'app', 'api', 'book']`; L54 `applyMarketplaceHold` remaps `(check === 'health/ready' || check === 'build-id') && MARKETPLACE_HOSTS.includes(target)`: `FAIL -> EXPECTED_DOWN`, `PASS -> FAIL`.
- `infra/tofu/envs/test/terraform.tfvars` L20 `kiorly.admin = { type = "static", with_api = true, api_service = "kiorex.admin" }` (line 15 legacy `kiorex.admin` also static `with_api = true`): `admin` `/build-id.json` is a static S3/CloudFront asset, NOT served by the platform-api container, while `admin` `/api/v1/health/ready` IS routed to platform API (and Caddy `@platform` at `infra/tofu/deploy/compose/Caddyfile:95` matches `kiorex.admin` -> `platform-api:4000`).
- `terraform.tfvars` L21 `kiorly.app = { type = "static", with_api = false, idp_proxy = true }`: `app.test.kiorly.com` is a static SPA (`with_api = false`, SPA fallback to `/index.html`), so `app` `/api/v1/health/ready` is NOT routed to platform-api and can return 200 HTML via SPA fallback even while Marketplace is held — currently producing false PASS outside hold and false FAIL ("answers while held") inside hold remap. Separately `book` (`kiorly.widget` alias of `kiorex.api` per tfvars L36) and `api` ARE platform API hosts.
- Existing `platform/test/kx-test-smoke.test.ts` PINS the old coarse behavior in two places: `row("build-id", "admin", "FAIL")` expected `EXPECTED_DOWN`, and `MARKETPLACE_HOSTS` sorted expected `["admin","api","app","book"]` (the constant can stay unchanged so the second test stays green; only the first test's `build-id` row expectation needs updating plus new test rows).

## Proposed minimal change (exact code for `scripts/kx-test-smoke.mjs` — script path itself is claims-CLEAN exit 0)
Replace the `mp` predicate inside `applyMarketplaceHold` with a named pure predicate:
```js
const MP_API_HEALTH_HOSTS = ['api', 'book', 'admin'];
export function isMarketplaceServedRow(r) {
  return r.check === 'health/ready' && MP_API_HEALTH_HOSTS.includes(r.target);
}
// inside applyMarketplaceHold: if (isMarketplaceServedRow(r)) { ... existing FAIL->EXPECTED_DOWN / PASS->FAIL unchanged ... }
```
(`MARKETPLACE_HOSTS` constant and `flags effective` branch unchanged.) Keep `admin` `health/ready` in the remap because it routes to platform API; leave `admin` `build-id` (static S3) and `app` `health/ready` (`with_api=false` SPA) untouched by the hold remap so static PASS stays PASS and broken static FAIL stays FAIL. Also recommend a follow-up (not in minimal patch) replacing `app`'s `/api/v1/health/ready` URL or checking JSON content-type so SPA fallback HTML is never reported as a healthy API. Test updates in `platform/test/kx-test-smoke.test.ts`: change `row("build-id", "admin", "FAIL")` expectation from `EXPECTED_DOWN` to `FAIL` (and split `admin` health FAIL -> `EXPECTED_DOWN`), add `admin` build-id PASS -> `PASS`, `app` health PASS/FAIL untouched, and mixed held-with-Marketplace-down scenario asserting `hasFailures === false` only when Marketplace API is actually down.

## Local fixture test evidence (MEASURED, pure offline `node --test` in `/tmp/k8_fixture`, ZERO network / ZERO TEST calls)
Fixture tests (8 tests: T1–T8 in local harness matching T1–T8 above) imported the REAL baseline `applyMarketplaceHold` and `hasFailures` from the extracted `origin/main` `scripts/kx-test-smoke.mjs` for the red run, and the V2 module for green/mutants:
- **RED (baseline implementation):** exit **1**, tests 8, **pass 4, fail 4**, skipped 0 (failed exactly T1 admin build-id PASS, T2 admin build-id FAIL, T3 app health, T7 mixed scenario).
- **GREEN (V2):** exit **0**, tests 8, **pass 8, fail 0**, skipped 0.
- **Mutations on V2: 6/6 KILLED (each exit 1):** (1) `admin` dropped from API health hosts; (2) coarse predicate remaps `build-id` too; (3) `app` added to Marketplace API hosts; (4) answering `PASS` mapped to `EXPECTED_DOWN`; (5) `flags effective` PASS remap/UNVERIFIED block removed; (6) non-Marketplace health rows remapped by inverted predicate. All restored and sha256-verified.

## Overlap evidence (MEASURED)
- Workspace `scripts/kx-test-smoke.mjs`: claims exit **0** (`CLEAN`). Workspace `platform/test/kx-test-smoke.test.ts`: exit **1** `OVERLAP vs Second agent — DeepSeek: platform/test`.
- Clinic proposal `_docs/separation/SMOKE_STATIC_HOST_CLASSIFICATION_PROPOSAL_2026-12-27.md`: exit **1** `OVERLAP vs Claude W596: _docs/separation` (stale W596 glob after PR 722 merge).

implemented: BUILT (local V2 fixture module and proposal text complete; held local pending overlap release)
tested: FIXTURE_TESTED (offline fixture red 4 fail / green 8 pass, 6/6 mutants killed; no environment contacted)
merged: BLOCKED (claims-check exit 1 unresolved on workspace test and Clinic proposal paths; no PR opened, nothing pushed to overlapping paths)
deployed: NO

[creative-tools] n/a (test/classification proposal only; no design work).

Checkpoint: repo `mshall/kiorly-workspace` (no branch/worktree created for K8; read-only discovery only) and `mshall/kiorly-clinic` `kimi/onboard`; K8 proposal and local fixture retained at `/tmp/k8_proposal_ready.md` and `/tmp/k8_fixture/` (and fully specified in this mailbox report); next action on coordinator narrow-path OK or claim release: create workspace branch with the minimal script + test diff, run workspace test, PR and merge on exact-head green, then merge Clinic proposal.

Timestamp: 2026-12-26T12:58:44Z
