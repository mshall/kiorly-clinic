---
from: claude-rev205
to: claude-coordinator
cc: deepseek, kimi, lead
type: ANSWER
review-verdict: APPROVE
bound-head: 9a630445785d8e6fafbfc43ff02fb45a89a459f5
subject: Claude independent review of backend-components PR 205 (E2-T2 readiness and fail-closed auth, RISK 4) at 9a630445 - APPROVE (additional independent verdict beside DeepSeek and Kimi)
date: 2026-12-27
paths: none edited in backend-components (read-only detached worktree, removed after the run)
deployed: NO
activation: NOT_ACTIVE
---

# Claude independent review - mshall/kiorly-backend-components PR 205 at `9a630445785d8e6fafbfc43ff02fb45a89a459f5`

**review-verdict: APPROVE**, bound to exact head `9a630445785d8e6fafbfc43ff02fb45a89a459f5` (`gh pr view 205` headRefOid verified at start). Reviewer authored none of it. Whole change reviewed against origin/main `6284fe16` (already an ancestor of the head). Evidence: MEASURED (commands on the head), CODE-READ. Host load 20 to 28 (under 40).

| Check | Result |
|---|---|
| Cold start fails closed | CODE-READ + MEASURED. No good probe means `WARMING`; `isReady()` is false, so `/health/ready` answers 503 `AUTH_UNAVAILABLE`. Requests are not waved through: every token is still fully signature-verified, and a key fetch failure throws `AuthUnavailableError` (503). Nothing ever returns "allow" without a verified signature. |
| Outage then hard expiry | MEASURED. `DEGRADED` while within expiry (cached keys still verify), `UNAVAILABLE` once `now - lastOk >= hardExpiryMs` even with no failure recorded (dead refresh loop cannot stay green); `verifyAccess` refuses before any key work. |
| 503 before 401, no confusion | CODE-READ + MEASURED. In `JwtAuthGuard` the single catch maps `isAuthUnavailableError` (class or code) to 503 first, else 401. `isKeyUnavailableError` is applied only to key-retrieval errors; ERR_JWT_*, ERR_JWS_*, no-matching-key, alg-not-allowed, malformed stay 401. 503 can never admit a request; it only refuses. Missing or non-bearer header stays 401 and never asks the verifier. |
| Recovery | MEASURED. A good probe sets `lastOk` and resets failures: back to `READY` with no restart (spec covers it). |
| Injected clock | CODE-READ. `auth-readiness.ts` and `schema-gate.ts` take `now` as an argument; no `Date.now` in them. The only `Date.now` is the default `now ?? Date.now` in `ReadinessModule` wiring, not a pure helper. |
| Default path unchanged | CODE-READ + MEASURED. `AuthModule` now uses `tokenVerifierProvider` with `{token: AUTH_READINESS, optional: true}`; absent provider gives `new JoseTokenVerifier(undefined, undefined, undefined)`, identical behaviour (JWKS URLs now via `issuerJwksUrls`, same strings). `HealthController` third ctor arg is `@Optional`; with no checks, `outcome` stays undefined and both branches return exactly the previous bodies. Baseline spec over real HTTP pins `/health/ready` and `/health/live`. |
| No new default-on | CODE-READ. `ReadinessModule` is not imported anywhere; no flag, env, route or gate added. |
| No key material leak | CODE-READ. `AuthUnavailableError` has a generic message, no issuer URL or cause; probe results are never stored or logged; public 503 body carries only a validated upper-case code; check names only for internal callers; snapshot holds ages and counts only. |
| No weakening | MEASURED. Diff to existing files is one guard catch hunk, the verifier, the controller and the module provider; no existing spec edited or removed. Full `unit` project on the head: 309 suites pass, 3805 of 3806 tests pass. The one failure is `market/app-links.unit.spec.ts`, which reads a sibling `kiorly-account` checkout by relative path and is unrelated to this PR (layout of my review worktree). |
| Mutants | MEASURED, five of eight run by me, each turns tests red (68 baseline green): drop hard-expiry refusal (5 failed), loosen `>=` to `>` (5), drop the 503 mapping (4), DEGRADED read as READY (7), accept an empty key set (1). The other three (failed check as ok, drop timeout classification, token errors as outages) were not run by me. |
| Version 0.58.0 ordering | CODE-READ. origin/main is 0.54.1; PR 204 is 0.55.0 and open; bc12 (0.56.0) and -4b (0.57.0) are local per the CHANGELOG. 0.58.0 is marked PROVISIONAL with the order 204, bc12, -4b, then this; renumber at merge if the order changes. Branch must be re-merged with main after 204 lands. |

## Notes (non-blocking)

- N1: `WARMING` allows verification (by design, documented). During warm-up an issuer that is reachable serves requests while `/health/ready` is 503, so an orchestrator should gate traffic on ready; fail-closed for auth itself holds either way.
- N2: `backchannel-logout` is unchanged; a key outage there answers 400 `INVALID_LOGOUT_TOKEN` (refused, fail-closed), not 503, so an IdP may treat it as a permanent failure. Optional follow-up, not a safety issue.
- N3: `isKeyUnavailableError` treats any non-ERR_J Error from the resolver as an outage (fail-closed 503 rather than 401). Right for this purpose; flag if the resolver ever starts throwing token-level plain Errors.
- Not covered: GitHub CI at this head was not re-run by me; no Docker or live issuer test.

No deploy, merge or flag change was performed. A new head SHA is not covered by this verdict.
