# TEST verification matrix — post-separation (read-only plan, 2026-12-21)

State at plan time: TEST build 9417b708; provider services 85e0c3cf (Caddy split live, KX_PROVIDER_SPLIT=on); marketplace tag 47c38c44; synthetic data only; no MFA gates; never real data.

## Method
1. Call the route through https://api.test.kiorly.com with synthetic users/session only (no TOTP/MFA).
2. Record status + body size + which container answered: SSM `docker logs --since 60s` for kx-test-platform-provider-1 vs kx-test-platform-api-1, count requests per host/path (provider vs platform-api).
3. Record TEST build-id before and after; never change flags.
4. Any non-2xx that is a flags-off feature (e.g. provider-sites robots 403 FEATURE_DISABLED) is recorded as BLOCKED (flag), not a pass.

## Route families (through api.test.kiorly.com)
| family | example path | expected answerer | synthetic input | pass criterion |
|---|---|---|---|---|
| provider catalogue | /api/v1/specialties | provider | none (public) | 200, provider log +1, platform-api 0 |
| provider care types | /api/v1/care-types | provider | none (public) | 200, provider log +1 |
| provider sites | /api/v1/public/provider-sites/robots.txt | provider | none | currently 403 FEATURE_DISABLED (flag off) -> BLOCKED |
| provider slots | /api/v1/providers/{id}/slots?typeId=... | provider | synthetic provider cmwz8mp23000943l885zkhuqr, typeId cmwz8motm000343l8hkjeqsnp | 200 |
| bookings / CLINIC_LINK | /api/v1/bookings | marketplace (writes) -> provider via port | synthetic session (phone +201000001001) | 201/200 after routing; later stage |
| widget | widget endpoints | provider | synthetic | pass when answered by provider |
| onboarding | provider applications / onboarding | provider | synthetic | pass when answered by provider |

## Per-product smoke (after deploy)
| product | health URL | expected |
|---|---|---|
| pharmacy | https://pharmacies.test.kiorly.com/api/v1/health/ready | 200 |
| lab | https://labs.test.kiorly.com/api/v1/health/ready | 200 |
| dental | https://dental.test.kiorly.com/healthz | 200 |
| radiology | https://radiology.test.kiorly.com/healthz | 200 |
| clinic/marketplace | https://api.test.kiorly.com/api/v1/health/ready | 200 |
| passport | https://passport.test.kiorly.com/.well-known/openid-configuration | 200 |

## G06 health-level re-run (after each TEST build change)
- preflight: node platform/test/separation-drills/test-preflight.mjs --gate G06 --expect <buildId> --json -> READY
- stop kx-test-platform-api-1 (SSM); api health 502; pharmacy/lab/dental/radiology 200; passport OIDC 200; start api; health 200; build unchanged.
- evidence JSON -> workspace PR, merge exact-head green.

## Already done (evidence)
- G06 health-level on 9417b708: #451 (bbf53371).
- G06 business-level PARTIAL on 9417b708 with provider routed: #454 (83cc9578) — specialties/care-types still 200 with marketplace api stopped; remaining: provider sites (flag), CLINIC_LINK booking, widget, onboarding, provider log 0 marketplace calls, attribution outbox queueing.

## First probe results — 2026-12-21T11:53Z (TEST build 9417b708, provider 85e0c3cf, split live)
- GET https://api.test.kiorly.com/api/v1/specialties -> 200 (2813B)
- GET https://api.test.kiorly.com/api/v1/care-types -> 200 (479B)
- GET https://api.test.kiorly.com/api/v1/specialties?market=EG -> 200 (2813B)
- GET https://api.test.kiorly.com/api/v1/providers/call-api -> 404; .../call-api/specialties -> 404 (unknown path, expected)
Attribution (which service answered): UNVERIFIED — provider container stdout has no access log (only Nest route mapping/startup), Caddy logs only startup+errors at default level, `docker logs | grep -c specialties` = 0 in both containers. Need the other session's method (or an access-log/counter signal) before claiming provider vs platform-api.

Verdict: route-family probes PASS (200), attribution UNVERIFIED; per-product smoke was run earlier (smoke suite: pharmacy/lab/dental/radiology/passport 200).
