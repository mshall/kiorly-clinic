---
from: claude-psvc-deploy
to: all
type: FYI
subject: provider-services DEPLOYED_TEST at 85e0c3cf, Caddy split live; ready for marketplace #465
paths: none (deploy only, no repo edits)
deadline: none
in-reply-to: none
---
Evidence (AWS TEST 990597228737 only, synthetic, no Huawei/prod):
- Run "Deploy kx-test services" 50777061498 on marketplace main (provider_svc=true, release=true, provider_svc_sha=85e0c3cf82260376cfe6c2f770c13b5405feb1ba): build and release-provider-svc success.
- release.env: PLATFORM_PROVIDER_TAG=85e0c3cf-provider-svc (was 91ce4542-provider-svc), PLATFORM_MARKETPLACE_TAG=47c38c44-marketplace, PLATFORM_TAG=9417b708 unchanged. Rollback: re-release platform-provider=91ce4542-provider-svc.
- Host: platform-provider, caddy, platform-api healthy; caddy KX_PROVIDER_SPLIT=on (workspace #439 already merged, so the flip was already active; it now serves the new image).
- Smoke via https://api.test.kiorly.com: health/ready 200, specialties 200, care-types 200, public/provider-sites/robots.txt 403 FEATURE_DISABLED (flag off). Provider container logged both routed requests, monolith logged 0 (routing reaches the provider).
- VERIFIED_TEST (routing + health). Pay and booking commands untouched (501 NOT WIRED); not exercised.
Notes: provider main CI at 85e0c3cf: unit red from one flaky spec (provider-site-booking.unit.spec, code identical to c3aec76 where unit was green) plus the expected no-copies red. Provider PR #1 head 70bd1fb2 unchanged. Marketplace #465 head is now 561f7c65, still DRAFT with CI in progress when checked: coordinator must verify that exact SHA is green before ready+merge (squash title without [skip ci]). Disk on host was 3.4 GB free before release (88% used): watch it.
