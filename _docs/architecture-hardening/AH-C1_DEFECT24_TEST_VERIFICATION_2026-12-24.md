# AH-C1 DEFECT-24: TEST verification after the provider redeploy (W105, 23-24 Dec 2026)

Scope: read-only AWS plus synthetic API calls on TEST. No deploy, no deploy lock, no Caddy/IaC/flag change, synthetic persona only, no secret printed. Evidence labels: MEASURED (observed on TEST), CODE-READ, UNVERIFIED.
Private details (host and instance ids, secret names): `_private-findings/w105-defect24/` (not in this repo).

## Result

| # | Check | Label | Evidence |
|---|---|---|---|
| 1 | TEST provider runs `9e5c3739-provider-svc` | **MEASURED** | (a) provider run `51434547551` release job: `PLATFORM_PROVIDER_TAG=9e5c3739-provider-svc`, `deploy applied (20261223T211620Z-4bc4d900)`; (b) S3 `state/test/applied` object (read) = `20261223T211620Z-4bc4d900`, the same release id; (c) the documented read-only runbook command (`docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'`, `_docs/service-separation/phase2-p4-g08-g12-runbook-2026-12-21.md`) shows `platform-provider` on image `kx-test/platform:9e5c3739-provider-svc`, healthy; (d) ECR has the tag. Rollback tag `f436ff27-provider-svc` is no longer in ECR (describe-images: not found), so the rollback target must be rebuilt from the provider repo if needed. |
| 2 | Post-release checks | **MEASURED** | Release step: `smoke ok .../health/ready ({"status":"ready"})`, clamd clean OK and EICAR rejected. `scripts/kx-test-smoke.mjs` (workspace): **20 pass, 0 fail, 2 UNVERIFIED** (provider onboarding public read; payment intent mock PSP: no public synthetic flow). 4 distinct product builds, 104 flag keys, no legacy keys. |
| 3a | Authenticated synthetic sign-in (patient persona, phone code, no MFA) and API calls through the public host | **MEASURED** | Sign-in works; calls reach the marketplace and answer (see below). |
| 3b | Pay-owner read path `payReads.listBySubject/getByIds/countRefundedByBooking` exercised through `/me/care/expenses`, `/me/payments*`, `/me/refunds` | **UNVERIFIED (blocked by gates)** | `GET /me/care/expenses` 403 `FEATURE_DISABLED kiorly.patient_care_hub` reason `AWAITING_GATE`; `GET /me/payments/<synthetic id>`, `/me/refunds`, `/me/saved-methods` 403 `FEATURE_DISABLED KX_PAY_ORCHESTRATION` ("Kiorly Pay orchestration is not enabled"); `/me/continuity/receipts` 404 (route is not at that path). Enabling either needs a flag/env change (MFA-gated or out of scope here), so nothing was bypassed. |
| 3c | Readers are in the deployed marketplace | CODE-READ | Marketplace image now on TEST (`f0ad8bcc`) contains #492 care-hub, #494 continuity, #495 referral (git ancestry). Readers call `SVC.payReads` (`care-hub.service.ts`, `continuity.service.ts`, `referral-qualification.service.ts`, `common/pay-reads-provider.ts`). Not done and still open: payment-signals, passport-finance readers. |
| 3d | "No marketplace-local payment table is hit" | UNVERIFIED at runtime | Needs 3b to run with the gates ON plus a query log; code shows the three readers no longer call `prisma.paymentIntent`. |
| 4 | `POST /api/v1/bookings` 404 on TEST | **MEASURED**, fix PROPOSED | See below. |

Side observation (MEASURED, 21:23Z): while verifying, another agent redeployed the marketplace and Caddy (platform-api and jobs on `f0ad8bcc`, "Up about a minute"). The provider container was unchanged (up 27 min). Results above were taken after that restart for check 3; booking 404 reproduced both before and after.

## Exact commands (no secrets)

```
gh run view 51434547551 --repo mshall/kiorly-provider-services --json conclusion,headSha,jobs
gh api repos/mshall/kiorly-provider-services/actions/jobs/<release job id>/logs        # tag, release id, smoke table
aws s3 cp s3://<kx-test deploy bucket>/state/test/applied -                              # read-only
aws ecr describe-images --repository-name kx-test/platform --image-ids imageTag=9e5c3739-provider-svc
SSM AWS-RunShellScript: docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'        # documented runbook command
node paysmoke.mjs   # scratch script: Playwright patient sign-in as the documented synthetic persona (phone code read from the Passport container log, per e2e/kx-test/README.md), then GET the five /api/v1/me/... paths above with that bearer token; prints status, size and key names only
curl -s -X POST https://api.test.kiorly.com/api/v1/bookings -H 'content-type: application/json' -d '{}'   # ONE synthetic call
```

## Check 4: `POST /api/v1/bookings` 404

Reproduction (MEASURED): `POST /api/v1/bookings` (also `GET`) returns `404 {"message":"Cannot POST /api/v1/bookings","code":"NOT_FOUND"}` (a Nest router 404, no auth involved).

Cause (CODE-READ + MEASURED): the route map marks three paths as owned by both zones (`unresolved`: `bookings`, `bookings/:*`, `providers/:*`). The generated snippet `infra/kx-test-services/Caddyfile.services.snippet` (marketplace repo) sends them to the provider via `@provider_unresolved`. The deployed TEST Caddyfile (`infra/tofu/deploy/compose/Caddyfile` in the workspace repo, block `@provider_split`, lines ~44-70) was copied from the snippet but says "paths owned by both zones are NOT split", so those three go to `platform-api`. After #465 `platform-api` is the marketplace only and has no `POST /bookings`, hence 404. The pre-#465 fallback to the monolith that hid this was removed in the same file.

Second drift found in the same line (UNVERIFIED impact): the generated snippet lists 83 provider prefixes, the deployed Caddyfile 72. Missing in deployed: `admin/fee-statements`, `admin/payments`, `admin/payouts`, `admin/reconciliation/psp`, `identity/authorize/product`, `identity/governance`, `kiorly-pay`, `me/payments`, `me/refunds`, `me/saved-methods`, `pay`. So on TEST the pay and `me/payments` routes are served by the marketplace, not the provider. That may be intended after DEFECT-24 (marketplace reads Pay through `payReads`) or may be a gap; the Pay owner must say which before it is changed. This is why the fix below does NOT touch the pay prefixes.

### PROPOSED fix (not applied; owner of the workspace infra applies it through their PR and the one-deploy-at-a-time rule)

Smallest change: add the unresolved handler inside `@provider_split`'s block in the workspace `infra/tofu/deploy/compose/Caddyfile`, before `@platform`. It stays behind `KX_PROVIDER_SPLIT=on` and follows the existing `X-Kx-Service` guard.

```diff
 	@provider_split {
 		(unchanged)
-		path_regexp provider ^/api/v1/(admin/enterprise-onboarding|...|widget)(/.*)?$
+		path_regexp provider ^/api/v1/(admin/enterprise-onboarding|...|widget)(/.*)?$
 	}
+	# paths owned by both zones (route map `unresolved`): the generated snippet sends them to the provider
+	@provider_split_unresolved {
+		expression `"{$KX_PROVIDER_SPLIT:off}" == "on"`
+		header_regexp X-Kx-Service ^(kiorex\.api|kiorex\.marketplace|kiorex\.admin)$
+		path /api/v1/bookings /api/v1/bookings/* /api/v1/providers/*
+	}
 	handle @provider_split {
 		...
 	}
+	handle @provider_split_unresolved {
+		# same two reverse_proxy blocks as handle @provider_split (viewer-IP variant first)
+		reverse_proxy platform-provider:4020 { lb_policy first  lb_try_duration 2s  fail_duration 10s  header_up X-Forwarded-Proto https }
+	}
```

Better long-term fix: regenerate the block from the route map instead of hand-copying (the snippet generator is `apps/api/scripts/gen-service-route-map.mjs`), and add a boot-config test that every `unresolved` path is routed. Rollback: `KX_PROVIDER_SPLIT=off` or remove the added block, recreate caddy.
Check after applying (synthetic only): `POST /api/v1/bookings` with an empty body must answer 401 or 400 from the provider, not 404; `GET /api/v1/providers/<id>/slots` still 200.

## What stays UNVERIFIED for AH-C1

1. The DEFECT-24 pay smoke itself (provider `payReads` through a marketplace payment route): blocked by `KX_PAY_ORCHESTRATION` (marketplace env) and `kiorly.patient_care_hub` (gate). Needs the founder/owner to enable these on TEST (flag policy: MFA step-up stays human-only), then rerun `paysmoke`.
2. Runtime proof that no marketplace-local payment table is read.
3. The `me/payments`/pay routing question above.
4. payment-signals and passport-finance readers (not merged).
5. Smoke rows for provider onboarding read and mock-PSP payment intent (both UNVERIFIED in the workspace smoke).
