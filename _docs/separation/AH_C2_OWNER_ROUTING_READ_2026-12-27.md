# AH-C2 Phase B, T3: owner-process routing read (W666, 27 Dec 2026)

Status: **CODE-READ plus configuration read; nothing run, nothing deployed, no TEST or LIVE host touched.** Read-only analysis. No secret, host, account id, row value or PHI. Evidence labels only: BUILT, FIXTURE_TESTED, UNVERIFIED (plus CODE-READ for a static read of committed files, as the W643 and W655 notes use). Task T3 of `AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md` (section 7); closes the open question of `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION_2026-12-27.md` section 3.2 and the module list of `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.md` (66 reached modules).

Pinned refs read (all `origin/main` or the pinned library ref): marketplace `6928bec5` (`mp:`), platform library `c90df74d` = `libs.lock.json` pin 0.33.0 (`pl:`), workspace deploy configuration `c09661db` (`ws:`), provider services `2d21d97` (`pv:`). `zones:N` = line N of `mp:apps/api/boundaries/generated/module-zones.json`.

## 1. Answer (3 lines)

| # | Question of W643 3.2 | Answer | Label |
|---|---|---|---|
| 1 | Does the Clinic owner container still serve Marketplace business routes? | **Yes, all of them.** The owner container IS the Marketplace service: one container `platform-api`, `KIORLY_SERVICE_ROLE=marketplace`, serves every `/api/v1` path of the patient web, ops console and admin hosts (Caddy `@platform`), and the only exceptions are provider-owned prefixes when the TEST-only provider split is on. There is no second Marketplace process today: **0 of 66 modules are mounted in a separate Marketplace process, 66 of 66 are mounted in the owner container** (and the same 66 in `platform-jobs`, same role, scheduler on). | CODE-READ |
| 2 | Does the owner switch need a new service role in the library, or only path routing? | **Path routing alone is not enough to unmount anything.** The library knows three roles (`all`, `marketplace`, `provider`) and a role mounts every MARKETPLACE and SHARED root; the only per-module switch is the dependency-only 404 for the other zone. Routing moves traffic, not mounts: the T-A8 failures came from start-up and background work of modules that were mounted (`policy.service.js:35` load, hub and outbox ticks), not from requests. S5 (module not mounted on the Marketplace process) needs one additive library change in `pl:src/service-profile/service-profile.ts` (a role or root exclusion for the kernel set). It is possible for only **14 of the 66 modules** (13 by rule plus `policy` by manual override, 177 of 1,772 routes); 52 modules stay mounted. | CODE-READ |
| 3 | Of the 66 modules, which are mounted where? | Owner container 66; separate Marketplace process 0 (does not exist); jobs container 66; provider process 22 of 66 by import in its `AppModule` (it mounts the shared library slice on its own database). Verdicts for the Marketplace process after the switch: **STAY 32** (MARKETPLACE zone, they are the Marketplace), **STAY-DI 20** (SHARED, imported by a module that stays), **S5-CAND 13 + 1 manual** (SHARED, no importer that stays). | CODE-READ |

Counts printed (task "Done" asks for routes, modules, callers): **routes 1,772 (public 214, authenticated 1,558) in 162 controller files; modules 66 (STAY 32, STAY-DI 20, S5-CAND 14); callers: `MessagingHub` 31 files in 13 directories, `CommsService` 0 files outside `comms/`, `PolicyService.set` 1 caller (its own controller)**. Section 6 has the per-wave consequence.

## 2. Topology evidence (how the owner and the Marketplace are served today)

| # | Fact | Evidence | Label |
|---|---|---|---|
| 2.1 | One image, three roles read from `KIORLY_SERVICE_ROLE`; an unset role boots the marketplace service (`main.js` runs `runService('marketplace')`, since #465) | `mp:apps/api/docker-entrypoint.mjs:72-73`, `mp:apps/api/src/main-marketplace.ts:4`, `pl:src/service-profile/service-profile.ts:14-21` | CODE-READ |
| 2.2 | A role mounts the zone's roots plus SHARED plus UNCLASSIFIED; the 'marketplace' role therefore mounts 58 MARKETPLACE and 45 SHARED module classes of the 103 in the zone map; generated dependency-only roots: 0 for both roles | `pl:service-profile.ts:42-49`, `mp:apps/api/boundaries/generated/module-zones.json` (103 classes), `mp:.../service-dependencies.json` (`marketplace: []`, `provider: []`) | CODE-READ |
| 2.3 | The only per-module runtime switch is `ServiceRouteGuard`, which answers 404 `ROUTE_NOT_SERVED_HERE` for controllers of a dependency-only other-zone root; there is no switch for a SHARED module and the providers of an unmounted-by-route module still start | `pl:service-profile.ts:75-105` | CODE-READ |
| 2.4 | All 66 module directories have at least one module class that is a root in `AppModule.imports` (so all 66 are mounted by the 'marketplace' role) | `mp:apps/api/src/app.module.ts:93` (roots line), `zones:` column of section 4 | CODE-READ |
| 2.5 | Owner container: `platform-api`, image `platform`, `PORT 4000`, `KIORLY_SERVICE_ROLE: marketplace`, `JOBS_ENABLED: "false"`, `PRISMA_MIGRATE_ON_BOOT: "true"`, env file rendered per product with the database named after the product | `ws:infra/tofu/deploy/compose/docker-compose.yml:45-56` (line 53 env), `ws:infra/tofu/deploy/host/kx-render-env.sh:17` | CODE-READ |
| 2.6 | `platform-jobs`: same image, same role, `JOBS_ENABLED: "true"`, one replica, starts after `platform-api` is healthy (the scheduler for the 66 modules lives here) | `ws:.../docker-compose.yml:66-86` (line 75) | CODE-READ |
| 2.7 | Provider process: `platform-provider`, role `provider`, profile `services`, own database; reaches the Marketplace through `SEPARATION_PEER_MARKETPLACE_URL` pointing at `platform-api` | `ws:.../docker-compose.yml:94-106`, `ws:.../test/docker-compose.override.yml:61` | CODE-READ |
| 2.8 | Edge: the three CDN service ids (`api`, `marketplace`, `admin` hosts) go to `platform-api`; the webhook host exposes only `/api/v1/webhooks/*`, also to `platform-api`. No other upstream serves marketplace or kernel paths | `ws:.../compose/Caddyfile:95-97` (`@platform`), `:102-105` (`@webhooks`) | CODE-READ |
| 2.9 | Only on TEST (`KX_PROVIDER_SPLIT: "on"`) the 85 provider path prefixes plus 3 unresolved paths go to `platform-provider`; pilot and prod overrides change only `platform-api` memory and log level, so on those the whole API still goes to `platform-api`. No fallback to `platform-api` for provider paths | `ws:.../Caddyfile:44-92`, `ws:.../test/docker-compose.override.yml:39`, `ws:.../prod/docker-compose.override.yml:3`, `ws:.../pilot/docker-compose.override.yml:3`, `mp:infra/kx-test-services/Caddyfile.services.snippet:6-16` | CODE-READ |
| 2.10 | The generated route map (all MARKETPLACE and SHARED dirs, not only the 66): 1,923 routes, 1,146 marketplace, 777 shared, 0 provider, 85 provider rules (frozen), 3 unresolved | `mp:apps/api/boundaries/service-route-map.json` `counts` | CODE-READ |
| 2.11 | The Marketplace service on its own database does not exist outside the scratch harness of W655 (8 relations hit in 45 s, union over runs) | `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.md` section 3 | MEASURED-SCRATCH (by W655) |
| 2.12 | The host configuration read is the committed source on workspace `main`; what runs on a given TEST, pilot or LIVE host at this moment was not read | n/a | UNVERIFIED |

**Reading of 2.5 to 2.9 for R2.** Today `platform-api` is, at the same time, the Pay owner (W643 3.1), the kernel (control plane, comms, policy, identity) and the whole Marketplace business surface. After the Marketplace switch of W643 a second container of the same image, role `marketplace`, will mount the same 66 modules on `kiorly_marketplace`; unless a new root selection is added (2.3), the owner container keeps mounting all 66 as well, so the hazard "one Marketplace-owned table written on two databases" is controlled only by the edge (2.8) for HTTP and by `JOBS_ENABLED` for schedulers (the jobs container must follow the database it is meant to write: UNVERIFIED how the switch repoints it).

## 3. Verdict rule and what it means (CODE-READ, a static lower bound)

| Verdict | Rule | Modules | Controllers | Routes | Public | What the Marketplace process does |
|---|---|---|---|---|---|---|
| STAY | the module's zone is MARKETPLACE (it is the Marketplace business) | 32 | 77 | 1,004 | 112 | stays mounted; its reach of non-owned models is closed by a port, replica or snapshot (S1, S2, S3), never by unmounting |
| STAY-DI | zone SHARED and at least one module that stays imports it (import edge, resolved path) | 20 | 69 | 591 | 72 | stays mounted as a whole; a port or replica per wave, or a later split of a slice (for example `ops` keeps the `ops-growth-public` slice that `growth-ops` injects) |
| S5-CAND | zone SHARED and every importer is itself an S5 candidate (fixed point), 0 MARKETPLACE importers | 13 | 15 | 174 | 30 | can be left out of the Marketplace roots and served by the owner, after the library change of answer 2 |
| S5-CAND* | manual override of one module: `policy` has 0 injection sites outside `policy/`; the only import edge is the pure function `minorExponent` used by `finance-documents` (`pl:src/finance-documents/finance-documents.ts:8`) | 1 | 1 | 3 | 0 | candidate once the pure function moves to a shared file; marked manual so the rule count stays honest |
| Total | | 66 | 162 | 1,772 | 214 | |

Limits of the rule: an import edge is not proof of a runtime call, and a Nest provider injected through a string token (for example `SVC.configReaders`) leaves no import edge to the provider module, so an S5 candidate must be confirmed by T2's boot check with the module removed (a seeded import must turn it red). `app.module.ts` imports are not counted as callers (it is the composition root). Public means a route under `@Public()` on the method or the class; authenticated is routes minus public (guards beyond auth, such as `@Roles`, `@OpsOnly`, `@StepUp`, `@RequiresFlag`, are not split out).

## 4. Per-module table (66 modules, CODE-READ)

Columns: Zone; Owner = mounted in the owner container `platform-api` (and the same in `platform-jobs`); Provider = also imported by the provider service `AppModule` (`pv:apps/api/src/app.module.ts`, import level only); Ctl, Routes, Public, Auth = static counts of controller files, HTTP method decorators, public and authenticated routes in the module directory of both the marketplace app and the platform library; M-imp = number of MARKETPLACE-zone directories that import the module; Models = non-owned models the module reaches (T-A8 static reach). **Separate Marketplace process: none exists, 0 of 66 in every row.** Evidence: `zones:N` (zone line), then the first controller `repo:file:line` (`mp` = marketplace app, `pl` = platform library) or "no controller".

| Module | Zone | Owner | Provider | Ctl | Routes | Public | Auth | M-imp | Models | Verdict | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|---|
| address | SHARED | yes | yes | 1 | 5 | 0 | 5 | 0 | 1 | S5-CAND | `zones:2`, `pl:address/address.controller.ts:37` |
| ai-gateway | SHARED | yes | no | 3 | 12 | 1 | 11 | 2 | 10 | STAY-DI | `zones:6`, `mp:ai-gateway/ai-gateway.controller.ts:12`, `+2 more` |
| auth | SHARED | yes | yes | 1 | 2 | 1 | 1 | 2 | 3 | STAY-DI | `zones:22`, `pl:auth/auth.controller.ts:21` |
| availability | MARKETPLACE | yes | no | 1 | 14 | 4 | 10 | 0 | 1 | STAY | `zones:30`, `mp:availability/availability.controller.ts:33` |
| care-hub | MARKETPLACE | yes | no | 1 | 21 | 0 | 21 | 0 | 1 | STAY | `zones:42`, `mp:care-hub/care-hub.controller.ts:42` |
| channel-config | SHARED | yes | yes | 1 | 7 | 0 | 7 | 0 | 2 | STAY-DI | `zones:46`, `pl:channel-config/channel-config.controller.ts:18` |
| channels | MARKETPLACE | yes | no | 1 | 2 | 2 | 0 | 0 | 2 | STAY | `zones:50`, `mp:channels/channels.controller.ts:27` |
| commissions | SHARED | yes | yes | 5 | 44 | 2 | 42 | 3 | 17 | STAY-DI | `zones:58`, `pl:commissions/commission-policy.controller.ts:19`, `+4 more` |
| common | SHARED | yes | no | 0 | 0 | 0 | 0 | 39 | 1 | STAY-DI | `zones:402`, `no controller` |
| comms | SHARED | yes | yes | 2 | 20 | 7 | 13 | 0 | 11 | S5-CAND | `zones:62`, `pl:comms/comms-admin.controller.ts:13`, `+1 more` |
| content-i18n | SHARED | yes | yes | 1 | 14 | 0 | 14 | 1 | 5 | STAY-DI | `zones:66`, `pl:content-i18n/content-i18n.controller.ts:17` |
| continuity | MARKETPLACE | yes | no | 1 | 26 | 2 | 24 | 1 | 5 | STAY | `zones:70`, `mp:continuity/continuity.controller.ts:60` |
| control-plane | SHARED | yes | yes | 4 | 26 | 2 | 24 | 21 | 12 | STAY-DI | `zones:74`, `pl:control-plane/admin-options.controller.ts:14`, `+3 more` |
| diagnostics | MARKETPLACE | yes | no | 2 | 29 | 6 | 23 | 0 | 5 | STAY | `zones:86`, `mp:diagnostics/lab-identity.controller.ts:11`, `+1 more` |
| empi | SHARED | yes | no | 2 | 35 | 6 | 29 | 1 | 2 | STAY-DI | `zones:94`, `pl:empi/empi.controller.ts:32`, `+1 more` |
| engagement | SHARED | yes | yes | 2 | 8 | 1 | 7 | 8 | 3 | STAY-DI | `zones:98`, `pl:engagement/engagement.controller.ts:25`, `+1 more` |
| enterprise-ops | SHARED | yes | no | 1 | 33 | 0 | 33 | 0 | 13 | S5-CAND | `zones:102`, `pl:enterprise-ops/enterprise-ops.controller.ts:15` |
| family-hub | SHARED | yes | no | 1 | 11 | 0 | 11 | 0 | 5 | S5-CAND | `zones:110`, `pl:family-hub/family-hub.controller.ts:37` |
| feedback | MARKETPLACE | yes | no | 1 | 22 | 10 | 12 | 2 | 2 | STAY | `zones:114`, `mp:feedback/feedback.controller.ts:47` |
| finance-documents | SHARED | yes | yes | 1 | 5 | 2 | 3 | 1 | 5 | STAY-DI | `zones:118`, `pl:finance-documents/finance-documents.controller.ts:24` |
| growth | MARKETPLACE | yes | no | 37 | 278 | 13 | 265 | 4 | 9 | STAY | `zones:18`, `mp:growth/corporate/corporate-admin.controller.ts:65`, `+36 more` |
| growth-ops | MARKETPLACE | yes | no | 2 | 18 | 0 | 18 | 0 | 1 | STAY | `zones:134`, `mp:growth-ops/activity-policy.controller.ts:15`, `+1 more` |
| help | SHARED | yes | no | 1 | 10 | 0 | 10 | 0 | 4 | S5-CAND | `zones:142`, `pl:help/help.controller.ts:18` |
| kiorly-markets | SHARED | yes | no | 1 | 15 | 0 | 15 | 0 | 1 | S5-CAND | `zones:154`, `pl:kiorly-markets/kiorly-markets.controller.ts:14` |
| leads | MARKETPLACE | yes | no | 1 | 30 | 6 | 24 | 0 | 1 | STAY | `zones:162`, `mp:leads/leads.controller.ts:20` |
| market | SHARED | yes | yes | 4 | 9 | 9 | 0 | 7 | 1 | STAY-DI | `zones:174`, `pl:market/bootstrap.controller.ts:8`, `+3 more` |
| medical-travel | MARKETPLACE | yes | no | 2 | 106 | 6 | 100 | 0 | 2 | STAY | `zones:186`, `mp:medical-travel/extras.controller.ts:30`, `+1 more` |
| messaging | SHARED | yes | yes | 3 | 20 | 10 | 10 | 6 | 8 | STAY-DI | `zones:190`, `pl:messaging/dev-messaging.controller.ts:34`, `+2 more` |
| ops | SHARED | yes | yes | 20 | 210 | 3 | 207 | 5 | 56 | STAY-DI | `zones:194`, `pl:ops/control-center-business-calendar.controller.ts:16`, `+19 more` |
| organization-registry | SHARED | yes | yes | 3 | 35 | 1 | 34 | 1 | 14 | STAY-DI | `zones:202`, `pl:organization-registry/identity-resolver.controller.ts:39`, `+2 more` |
| partner-leads | MARKETPLACE | yes | no | 1 | 11 | 2 | 9 | 0 | 2 | STAY | `zones:210`, `mp:partner-leads/partner-leads.controller.ts:20` |
| passport | SHARED | yes | yes | 2 | 9 | 2 | 7 | 8 | 8 | STAY-DI | `zones:226`, `pl:passport/passport-partner.controller.ts:33`, `+1 more` |
| passport-finance | MARKETPLACE | yes | no | 2 | 12 | 4 | 8 | 1 | 1 | STAY | `zones:222`, `mp:passport-finance/passport-finance.controller.ts:18`, `+1 more` |
| passport-scale | MARKETPLACE | yes | no | 2 | 39 | 7 | 32 | 5 | 1 | STAY | `zones:230`, `mp:passport-scale/passport-scale-public.controller.ts:20`, `+1 more` |
| passport-v2-g1 | SHARED | yes | no | 1 | 7 | 0 | 7 | 0 | 4 | S5-CAND | `zones:234`, `pl:passport-v2-g1/hub/hub.controller.ts:20` |
| passport-v2-g4 | MARKETPLACE | yes | no | 1 | 45 | 15 | 30 | 1 | 2 | STAY | `zones:238`, `mp:passport-v2-g4/passport-v2-g4.controller.ts:24` |
| passport-v2-g5 | MARKETPLACE | yes | no | 1 | 44 | 19 | 25 | 1 | 1 | STAY | `zones:242`, `mp:passport-v2-g5/passport-v2-g5.controller.ts:19` |
| passport-v2-g6 | MARKETPLACE | yes | no | 1 | 22 | 3 | 19 | 0 | 1 | STAY | `zones:246`, `mp:passport-v2-g6/passport-v2-g6.controller.ts:14` |
| passport-v2-g7 | MARKETPLACE | yes | no | 0 | 0 | 0 | 0 | 0 | 1 | STAY | `zones:250`, `no controller` |
| passport-v3-g2 | MARKETPLACE | yes | no | 1 | 13 | 0 | 13 | 0 | 1 | STAY | `zones:254`, `mp:passport-v3-g2/passport-v3-g2.controller.ts:17` |
| passport-v3-g3 | MARKETPLACE | yes | no | 1 | 16 | 0 | 16 | 0 | 1 | STAY | `zones:258`, `mp:passport-v3-g3/passport-v3-g3.controller.ts:16` |
| passport-v3-g4 | MARKETPLACE | yes | no | 1 | 10 | 3 | 7 | 0 | 3 | STAY | `zones:262`, `mp:passport-v3-g4/passport-v3-g4.controller.ts:19` |
| passport-v3-g5 | MARKETPLACE | yes | no | 0 | 0 | 0 | 0 | 0 | 1 | STAY | `zones:266`, `no controller` |
| patient | SHARED | yes | yes | 2 | 17 | 0 | 17 | 8 | 8 | STAY-DI | `zones:278`, `pl:patient/patient.controller.ts:49`, `+1 more` |
| patient-acquisition | MARKETPLACE | yes | no | 1 | 6 | 2 | 4 | 0 | 1 | STAY | `zones:270`, `mp:patient-acquisition/patient-acquisition.controller.ts:28` |
| patient-expenses | MARKETPLACE | yes | no | 1 | 15 | 0 | 15 | 0 | 2 | STAY | `zones:274`, `mp:patient-expenses/patient-expenses.controller.ts:14` |
| patient-organizer | MARKETPLACE | yes | no | 1 | 31 | 0 | 31 | 0 | 2 | STAY | `zones:282`, `mp:patient-organizer/patient-organizer.controller.ts:12` |
| patient-pay | SHARED | yes | yes | 1 | 6 | 0 | 6 | 2 | 3 | STAY-DI | `zones:286`, `pl:patient-pay/patient-pay.controller.ts:17` |
| patient-trust | MARKETPLACE | yes | no | 1 | 5 | 1 | 4 | 0 | 2 | STAY | `zones:290`, `mp:patient-trust/patient-trust.controller.ts:16` |
| pay | SHARED | yes | yes | 11 | 101 | 30 | 71 | 6 | 22 | STAY-DI | `zones:298`, `pl:pay/dev-pay.controller.ts:34`, `+10 more` |
| policy | SHARED | yes | yes | 1 | 3 | 0 | 3 | 0 | 2 | S5-CAND* | `zones:302`, `pl:policy/policy.controller.ts:46` |
| providers | SHARED | yes | yes | 1 | 5 | 1 | 4 | 1 | 7 | STAY-DI | `zones:318`, `pl:providers/providers.controller.ts:15` |
| public-site | MARKETPLACE | yes | no | 5 | 14 | 3 | 11 | 0 | 3 | STAY | `zones:322`, `mp:public-site/seo-ops.controller.ts:25`, `+4 more` |
| qualification | SHARED | yes | no | 1 | 6 | 0 | 6 | 0 | 3 | S5-CAND | `zones:326`, `pl:qualification/qualification.controller.ts:12` |
| records | MARKETPLACE | yes | no | 1 | 14 | 1 | 13 | 7 | 2 | STAY | `zones:334`, `mp:records/vault.controller.ts:29` |
| reference-catalogue | SHARED | yes | no | 2 | 20 | 2 | 18 | 0 | 5 | S5-CAND | `zones:338`, `pl:reference-catalogue/reference-feed.controller.ts:16`, `+1 more` |
| relationships | SHARED | yes | yes | 2 | 26 | 1 | 25 | 2 | 8 | STAY-DI | `zones:34`, `pl:relationships/relationships.controller.ts:28`, `+1 more` |
| reliability | SHARED | yes | yes | 1 | 19 | 4 | 15 | 0 | 8 | S5-CAND | `zones:350`, `pl:reliability/reliability.controller.ts:44` |
| revenue-assurance | MARKETPLACE | yes | no | 1 | 69 | 0 | 69 | 1 | 2 | STAY | `zones:354`, `mp:revenue-assurance/revenue-assurance.controller.ts:21` |
| rx-relay | MARKETPLACE | yes | no | 3 | 13 | 1 | 12 | 0 | 1 | STAY | `zones:362`, `mp:rx-relay/rx-consent.controller.ts:25`, `+2 more` |
| rx-verify | MARKETPLACE | yes | no | 1 | 2 | 1 | 1 | 0 | 1 | STAY | `zones:366`, `mp:rx-verify/rx-verify.controller.ts:21` |
| sandbox | SHARED | yes | no | 1 | 7 | 7 | 0 | 0 | 1 | S5-CAND | `zones:370`, `pl:sandbox/sandbox.controller.ts:9` |
| seo-settings | MARKETPLACE | yes | no | 1 | 9 | 1 | 8 | 1 | 1 | STAY | `zones:378`, `mp:seo-settings/seo-settings.controller.ts:16` |
| status | SHARED | yes | no | 1 | 14 | 5 | 9 | 0 | 5 | S5-CAND | `zones:390`, `pl:status/status.controller.ts:28` |
| surgical-care | MARKETPLACE | yes | no | 1 | 68 | 0 | 68 | 1 | 2 | STAY | `zones:394`, `mp:surgical-care/surgical-care.controller.ts:17` |
| webhooks | SHARED | yes | yes | 1 | 7 | 5 | 2 | 0 | 3 | S5-CAND | `zones:406`, `pl:webhooks/webhooks.controller.ts:16` |

Machine-readable copy of the same counts for T2's checker (module, mounted places, routes, verdict):

```csv
module,zone,owner_container,separate_marketplace_process,provider_process,controllers,routes,public,authenticated,verdict
address,SHARED,yes,no,yes,1,5,0,5,S5-CAND
ai-gateway,SHARED,yes,no,no,3,12,1,11,STAY-DI
auth,SHARED,yes,no,yes,1,2,1,1,STAY-DI
availability,MARKETPLACE,yes,no,no,1,14,4,10,STAY
care-hub,MARKETPLACE,yes,no,no,1,21,0,21,STAY
channel-config,SHARED,yes,no,yes,1,7,0,7,STAY-DI
channels,MARKETPLACE,yes,no,no,1,2,2,0,STAY
commissions,SHARED,yes,no,yes,5,44,2,42,STAY-DI
common,SHARED,yes,no,no,0,0,0,0,STAY-DI
comms,SHARED,yes,no,yes,2,20,7,13,S5-CAND
content-i18n,SHARED,yes,no,yes,1,14,0,14,STAY-DI
continuity,MARKETPLACE,yes,no,no,1,26,2,24,STAY
control-plane,SHARED,yes,no,yes,4,26,2,24,STAY-DI
diagnostics,MARKETPLACE,yes,no,no,2,29,6,23,STAY
empi,SHARED,yes,no,no,2,35,6,29,STAY-DI
engagement,SHARED,yes,no,yes,2,8,1,7,STAY-DI
enterprise-ops,SHARED,yes,no,no,1,33,0,33,S5-CAND
family-hub,SHARED,yes,no,no,1,11,0,11,S5-CAND
feedback,MARKETPLACE,yes,no,no,1,22,10,12,STAY
finance-documents,SHARED,yes,no,yes,1,5,2,3,STAY-DI
growth,MARKETPLACE,yes,no,no,37,278,13,265,STAY
growth-ops,MARKETPLACE,yes,no,no,2,18,0,18,STAY
help,SHARED,yes,no,no,1,10,0,10,S5-CAND
kiorly-markets,SHARED,yes,no,no,1,15,0,15,S5-CAND
leads,MARKETPLACE,yes,no,no,1,30,6,24,STAY
market,SHARED,yes,no,yes,4,9,9,0,STAY-DI
medical-travel,MARKETPLACE,yes,no,no,2,106,6,100,STAY
messaging,SHARED,yes,no,yes,3,20,10,10,STAY-DI
ops,SHARED,yes,no,yes,20,210,3,207,STAY-DI
organization-registry,SHARED,yes,no,yes,3,35,1,34,STAY-DI
partner-leads,MARKETPLACE,yes,no,no,1,11,2,9,STAY
passport,SHARED,yes,no,yes,2,9,2,7,STAY-DI
passport-finance,MARKETPLACE,yes,no,no,2,12,4,8,STAY
passport-scale,MARKETPLACE,yes,no,no,2,39,7,32,STAY
passport-v2-g1,SHARED,yes,no,no,1,7,0,7,S5-CAND
passport-v2-g4,MARKETPLACE,yes,no,no,1,45,15,30,STAY
passport-v2-g5,MARKETPLACE,yes,no,no,1,44,19,25,STAY
passport-v2-g6,MARKETPLACE,yes,no,no,1,22,3,19,STAY
passport-v2-g7,MARKETPLACE,yes,no,no,0,0,0,0,STAY
passport-v3-g2,MARKETPLACE,yes,no,no,1,13,0,13,STAY
passport-v3-g3,MARKETPLACE,yes,no,no,1,16,0,16,STAY
passport-v3-g4,MARKETPLACE,yes,no,no,1,10,3,7,STAY
passport-v3-g5,MARKETPLACE,yes,no,no,0,0,0,0,STAY
patient,SHARED,yes,no,yes,2,17,0,17,STAY-DI
patient-acquisition,MARKETPLACE,yes,no,no,1,6,2,4,STAY
patient-expenses,MARKETPLACE,yes,no,no,1,15,0,15,STAY
patient-organizer,MARKETPLACE,yes,no,no,1,31,0,31,STAY
patient-pay,SHARED,yes,no,yes,1,6,0,6,STAY-DI
patient-trust,MARKETPLACE,yes,no,no,1,5,1,4,STAY
pay,SHARED,yes,no,yes,11,101,30,71,STAY-DI
policy,SHARED,yes,no,yes,1,3,0,3,S5-CAND*
providers,SHARED,yes,no,yes,1,5,1,4,STAY-DI
public-site,MARKETPLACE,yes,no,no,5,14,3,11,STAY
qualification,SHARED,yes,no,no,1,6,0,6,S5-CAND
records,MARKETPLACE,yes,no,no,1,14,1,13,STAY
reference-catalogue,SHARED,yes,no,no,2,20,2,18,S5-CAND
relationships,SHARED,yes,no,yes,2,26,1,25,STAY-DI
reliability,SHARED,yes,no,yes,1,19,4,15,S5-CAND
revenue-assurance,MARKETPLACE,yes,no,no,1,69,0,69,STAY
rx-relay,MARKETPLACE,yes,no,no,3,13,1,12,STAY
rx-verify,MARKETPLACE,yes,no,no,1,2,1,1,STAY
sandbox,SHARED,yes,no,no,1,7,7,0,S5-CAND
seo-settings,MARKETPLACE,yes,no,no,1,9,1,8,STAY
status,SHARED,yes,no,no,1,14,5,9,S5-CAND
surgical-care,MARKETPLACE,yes,no,no,1,68,0,68,STAY
webhooks,SHARED,yes,no,yes,1,7,5,2,S5-CAND
```

## 5. Marketplace-internal callers for the W1 and W2 inventories (CODE-READ)

| Target | Files outside the owner directory that use it | Where | Verdict for the port |
|---|---|---|---|
| `MessagingHub` (platform single sender) | **31 files in 13 directories** (outside `messaging/` and the `entry/` barrels). MARKETPLACE-zone callers: `growth` 7 files, `leads` 3, `passport-v3-g4` 3, `channels` 2, `availability` 1, `partner-leads` 1 = 17 files in 6 directories. SHARED callers: `ai-gateway` 4, `engagement` 3, `comms` 2, `auth` 1, `channel-config` 1, `control-plane` 1, `ops` 1 = 13 files in 7 directories. Composition root: `app.module.ts` 1 file | `mp:apps/api/src/{growth,leads,passport-v3-g4,channels,availability,partner-leads,ai-gateway}/**`, `pl:src/{engagement,comms,auth,channel-config,control-plane,ops}/**` | W1 cannot be S5: 17 Marketplace-zone call sites need the `notify` port (`send`) or the planned `comms-owner` port; the 13 SHARED call sites move with their modules. The port surface needed is the one the hub already exposes to these callers (send with idempotency key); inventory of the exact methods per file is the first step of the T5 task |
| `CommsService` | **0 files** outside `comms/` (6 files inside). `CommsModule` is imported only by `mp:apps/api/src/app.module.ts:26` and `pl:src/webhooks/webhooks.module.ts:4` | `pl:src/comms/**` | no Marketplace-internal caller of the service itself; the Marketplace reaches comms only through `MessagingHub`. `comms` is an S5 candidate; the failing `Communication` and `MessageLog` reads in T-A8 come from the hub and the module's own jobs while mounted |
| `PolicyService.set` | **1 caller**: `PolicyController.set` (`PUT policy/:key`, `@OpsOnly`) at `pl:src/policy/policy.controller.ts:61-63`, calling `pl:src/policy/policy.service.ts:83`. `PolicyService` itself is injected in 0 files outside `policy/` (growth has its own `GrowthPolicyService`, growth-ops its own `ActivityPolicyService`) | `pl:src/policy/**` | W2 policy needs no read replica for a Marketplace caller today: there is no Marketplace-internal reader of `PolicyService`. The module's `onModuleInit` load (`policy.service.js:35` in T-A8) is what fails; unmounting it (S5*) closes that. The replica design of W2 stays valid only if a reader is added later or if the process-wide synchronous registries are fed from `PolicySetting` (UNVERIFIED, not found in this read) |


## 6. Consequence for waves W1 to W6 (and W0)

Modules per wave are those that reach at least one model of the wave (the wave assignment by name is the one of the port plan section 3; sums reproduced here: 10, 19, 20, 38, 31, 2, 44 models, 164 of 164). A module can appear in several waves.

| Wave | Modules reached | STAY | STAY-DI | S5-CAND | Consequence |
|---|---|---|---|---|---|
| W0 flags | 3: `control-plane`, `market`, `ops` | 0 | 3 | 0 | S5 impossible: `control-plane` is imported by 21 Marketplace-zone directories (guards, `RequiresFlag`) and `market` by 7. S2 (signed snapshot) is the only shape, as the plan already has it. Marketplace-side flag writes and approvals are served by the owner (S5 applies to the admin routes of `control-plane`, not to the module) |
| W1 comms | 17 | 6 | 7 | 4 (`comms`, `webhooks`, `qualification`, `passport-v2-g1`) | 6 of the 17 modules are Marketplace business and 7 more are imported by modules that stay, so the S1 port is required for 13 modules; S5 serves `comms` admin and `webhooks`. 31 `MessagingHub` call sites (section 5) are the inventory; `CommsService` has 0 outside callers, so the port is a hub port, not a service port |
| W2 policy, config | 11 | 1 (`public-site`) | 4 (`content-i18n`, `ops`, `organization-registry`, `patient`) | 5 + `policy`* | 6 of 11 can leave the Marketplace roots (`policy`*, `help`, `qualification`, `reference-catalogue`, `reliability`, `status`). Policy needs no read replica for a Marketplace caller (section 5); the replica of S3 is needed for reference, content and organisation reads of the 5 staying modules |
| W3 identity, patient | 31 | 15 | 10 | 6 | 25 of 31 modules stay mounted: S1 plus the `PLATFORM` owner zone (N6) is required, S5 only for 6 admin modules |
| W4 money, commissions | 8 | 1 (`revenue-assurance`) | 5 (`pay`, `commissions`, `patient-pay`, `finance-documents`, `ops`) | 2 (`enterprise-ops`, `family-hub`) | `pay` is imported by 6 Marketplace-zone directories (`care-hub`, `continuity`, `growth`, `passport-finance`, `revenue-assurance`, `surgical-care`), so the Pay module stays mounted on the Marketplace process in remote-client mode (W643 R2); it cannot be unmounted. Commissions the same (3 Marketplace importers) |
| W5 audit | 49 | 26 | 13 | 10 (incl. `policy`*) | 39 of 49 modules stay mounted, so a per-module S5 cannot remove the audit writes; the central hook (S6) is required, confirming the plan |
| W6 long tail | 11: `ai-gateway`, `auth`, `diagnostics`, `enterprise-ops`, `help`, `ops`, `pay`, `providers`, `reliability`, `sandbox`, `webhooks` | 1 (`diagnostics`) | 5 (`ai-gateway`, `auth`, `ops`, `pay`, `providers`) | 5 (`enterprise-ops`, `help`, `reliability`, `sandbox`, `webhooks`) | The plan's default "S5 by default (the module is not mounted on the Marketplace process)" holds for **5 of 11**, not for 6 of 11: `ai-gateway` (2 Marketplace importers: `channels`, `revenue-assurance`), `auth` (`growth`, `leads`), `ops` (5), `pay` (6), `providers` (`records`) and `diagnostics` (a Marketplace module) stay mounted, so each needs a named S1 op or a split of the slice |

**Whole-programme read.** S5 can remove 14 of 66 modules (177 of 1,772 routes, 10%). 52 modules and 1,595 routes (90%) stay mounted on the Marketplace process, so the Phase B ports are the main road and S5 is a supplement for admin and ops surfaces. Closure of T-A8 (0 missing relations) still needs, for the 52 staying modules, every non-owned model they reach to be served by a port, replica or snapshot.

**Order change suggested to the coordinator (engineering, class A).** (a) Add the root-exclusion capability to `pl:src/service-profile/service-profile.ts` before W2 and W6 rely on S5 (one additive change, red-first test: a seeded root that must not mount, 404 not produced because the module is absent). (b) Treat W1 as two tasks: the 17 Marketplace-zone `MessagingHub` call sites through a port, then `comms` unmounted. (c) For W6, replace "S5 by default" by the 5/6 split above and list the 6 staying modules in the wave manifest of T2 with verdict STAY or STAY-DI so the checker does not expect them to disappear.

## 7. UNVERIFIED items of the plan that T3 closes or leaves open

| Item (port plan, ledger note) | Status after T3 |
|---|---|
| S5 route: how the owner is routed today (plan section 1, S5 row; W643 3.2) | **Closed, CODE-READ**: one container serves owner and Marketplace; edge sends all API paths to it; only TEST splits provider prefixes (section 2) |
| "Owner is still reachable by the Marketplace business traffic, so one table is written on two databases" (plan risk table) | **Closed as to today, CODE-READ**: yes, reachable and it is the same database today (no dual write exists yet). The hazard begins at the Marketplace switch; controls: edge routing plus the jobs container |
| W643 3.2 "new service role in the library, or only path routing" | **Closed, CODE-READ**: path routing is necessary for traffic and not sufficient to unmount; a library root-exclusion (role or list) is needed for S5 (answer 2) |
| W6 "S5 by default" and W6 "S1 only where T3 shows a Marketplace-internal caller" | **Closed**: 5 of 11 modules S5, 6 of 11 stay (section 6) |
| W1 and W2 caller inventories | **Closed at class level**: 31 `MessagingHub` files, 0 `CommsService`, 1 `PolicyService.set`; per-method signature inventory stays with T5 |
| What really runs on TEST, pilot or LIVE hosts now, and how `platform-jobs` is repointed at the switch | **UNVERIFIED** (configuration read only) |
| Whether any string-token provider hides a dependency on an S5 candidate | **UNVERIFIED**; needs the T2 boot check with the module removed |
| Authenticated route behaviour (9 of 19 probes stop at the guard in T-A8) | **UNVERIFIED**; T2 |
| Provider process: which of its mounted shared modules reach non-owned tables of its own database | **UNVERIFIED** (22 modules are imported there; not measured here) |

## 8. Method and reproduction

1. Module list: `staticReach.modulesReachingNonOwned` of `AH_C2_T_A8_BOOT_OWNED_ONLY_REPORT_2026-12-27.json` (66 keys). Zone: directory to zone through `module-zones.json` (all 66 have a zone, 0 PROVIDER, 0 unmapped). Mounted: a class of the directory is listed in `app.module.ts:93`.
2. Routes: for every non-spec `*.controller.ts` in `mp:apps/api/src/<module>` and `pl:src/<module>`, count the decorators `@Get @Post @Put @Patch @Delete @All @Head @Options` at line start after trimming (several per line counted). Public: `@Public(` on the same line, on a decorator-only line stacked immediately above, or on the class. Authenticated = routes minus public. Dev-only controllers (for example `dev-samples.controller.ts`) are included; this is a static count and can differ from the booted route table.
3. Importers: for each `.ts` file of a directory, resolve `@kiorly/platform/<dir>/...` and relative imports to their top directory; a directory importing a different module directory is an importer; the zone of the importer comes from the zone map.
4. Verdict: STAY, STAY-DI, S5-CAND by the rule of section 3 (fixed point over SHARED modules); `policy` is the single manual override.
5. Callers: file-level grep of `MessagingHub`, `messaging/messaging-public` and `messaging/messaging.hub`, `CommsService` and `comms/comms-public`, `PolicyService` and `policy/policy-public`, excluding specs.
6. A reviewer re-runs steps 1 to 5 on the pinned refs above and compares the CSV of section 4; expected difference 0. The scan script was run from a scratch directory and is not committed (this task adds documents only).

Nothing here changes a flag, a gate, a ledger, a route or a deployment; no TEST window was opened; money stays MOCK.
