# TEST two-service health, read-only public GET check (28 Dec 2026)

Scope: public unauthenticated GET only, TEST hosts only. No write, no deploy, no credential, no flag, no gate. Labels: MEASURED-TEST-READONLY, UNVERIFIED.

## Method
- Smoke suite: workspace `scripts/kx-test-smoke.mjs` (kiorly-workspace, read-only mode, no `--release-env`, output to a scratch file). It is not in the Clinic tree.
- Direct `curl` GETs with `--max-time 20` for the host rows below.

## Smoke suite result (MEASURED-TEST-READONLY)
20 pass, 0 fail, 2 unverified, 0 skip, 0 expected down.
- health/ready HTTP 200: admin, clinics, pharmacies, labs, app, api, book, dental, radiology, passport (10 of 10).
- build ids reported by 4 hosts (admin, clinics, pharmacies, labs): 4 distinct product builds (admin `b755cff6`, clinics `b41dba7e`, pharmacies `766953b5`, labs `2589a81b`).
- flags effective: 110 keys, no legacy-brand keys.
- public site routes HTTP 200: test, app, clinics, business.

## Direct GETs (MEASURED-TEST-READONLY, single sample each, not a latency baseline)
| URL | Status | Time (s) | Public headers |
|---|---|---|---|
| `api.test.kiorly.com/api/v1/health/ready` | 200 | 0.37 | via Caddy, CloudFront |
| `api.test.kiorly.com/api/v1/health/live` | 200 | 0.35 | via Caddy, CloudFront |
| `test.kiorly.com/` | 200 | 0.61 | server AmazonS3, CloudFront |
| `clinics.test.kiorly.com/` | 200 | 0.43 | server AmazonS3, CloudFront |
| `clinics.test.kiorly.com/api/v1/health/ready` | 200 | 0.44 | server envoy, `x-kiorly-web-build-id: b41dba7e` |
| `clinics.test.kiorly.com/build-id.json` | 200 | 0.42 | server AmazonS3 |

## Provider Services host
No separate public Provider Services URL is named in the Clinic docs read. Provider routes are reached through the TEST API host above; a per-service split is therefore NOT distinguishable from outside. UNVERIFIED.

## UNVERIFIED
- Container start and which container answers each host (needs host access, a coordinator TEST window).
- Memory floor, row Q-019: no host memory read made; earlier figures (564 to 615 MB) are historical, not today.
- Provider onboarding public read: no candidate endpoint answered 200.
- Mock-PSP payment intent: no public synthetic flow.
- Latency: single samples only.
