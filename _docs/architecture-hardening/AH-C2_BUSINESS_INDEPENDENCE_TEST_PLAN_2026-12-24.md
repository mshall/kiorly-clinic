# AH-C2 Kiorly for Business independence test: plan (W84, 24 Dec 2026)

Status: PLAN plus a draft skeleton (Phase 1). Founder directive of 24 Dec 2026, section 6 MANDATORY INDEPENDENCE TEST: product separation is not complete until this test passes end to end. Public repo: no secrets, ids, hosts or IPs; synthetic data only; mock providers only; no cloud call.

Evidence labels: **CODE-READ** (read in `origin/main` of the repo named), **BUILT** (code exists, not yet run in CI), **UNVERIFIED** (not seen). Nothing in this document is VERIFIED or FIXTURE_TESTED by W84: no scenario was executed, because the isolated environment does not exist yet. A scenario that passes today against the existing integration suites does not prove independence (those suites use a marketplace double that answers), see section 7.

Inputs: W78 audit `AH-C2_PRODUCT_DB_INDEPENDENCE_AUDIT_2026-12-23.md` (section 2 dependencies, section 4 MD-01..MD-14), `AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md` (criteria 11 and 12), `kiorly-provider-services` (README, `scripts/smoke.mjs`, `.github/workflows/ci.yml`, `apps/api/src/marketplace-bridge/`, `docs/SEPARATION_BRIDGE.md`), `kiorly-marketplace` (`scripts/service-failure-drill.mjs`, `Docs/SERVICE_SEPARATION_RUNTIME.md`), `kiorly-workspace` (`infra/tofu/deploy/compose/`). The frontend and provider-sites audit is W82 (Business web code is in `kiorly-marketplace/apps/web`); the three-way database split is DeepSeek AH-C2. This plan depends on both and does not redo them.

## 1. What must be shown (founder bullets)

With Marketplace frontend, API and database unavailable, Kiorly for Business independently can:

| # | Founder bullet | Scenarios |
|---|---|---|
| a | authenticate and onboard providers | IND-02, IND-03 |
| b | manage organisations and staff | IND-04 |
| c | operate all applicable healthcare verticals (fixed denominator: the six product bindings CLINIC, DENTAL, LAB, NURSING, PHARMACY, RADIOLOGY; physiotherapy is the Clinic pack and is covered through CLINIC) | IND-05 |
| d | create, edit, preview and publish websites | IND-06, IND-07, IND-08, IND-09 |
| e | serve custom domains and provider subdomains | IND-10, IND-11 |
| f | process direct bookings | IND-12 |
| g | use enabled payment and notification integrations (mock only) | IND-13, IND-14 |
| h | deploy and roll back independently | IND-16, IND-17 |
| (all) | prove the isolation itself, so a hidden dependency fails loudly | IND-01, IND-15, IND-20 |
| (UI) | the Business web and mobile UI run without the Marketplace web | IND-18, IND-19 |

Reverse direction (Marketplace without Business) is section 5.

## 2. Environment design (the isolated environment)

Name: `kiorly-independence`. One compose project, one disposable stack per run, no shared state, no cloud. Owner repo: `kiorly-provider-services` (section 8), definition under `tools/independence/`.

**Present (Business side only)**

| Service | Role | Notes |
|---|---|---|
| `pg` | Postgres 16, one instance | Creates exactly two databases, `kiorly_provider` and `kiorly_platform`, and one login role per database (`provider_app`, `platform_app`; no superuser for apps). `log_connections` and `log_disconnections` on. |
| `provider-migrate` | one-shot job | `prisma migrate deploy` against `kiorly_provider` only (Dockerfile target `build`). |
| `provider` | the provider service from this repo's Dockerfile (target `run`) | `PSP_MODE=sandbox-fake`, `MESSAGING_MODE=mock`, `AI_PROVIDER=mock`, `MAPS_MODE=mock`, `JOBS_ENABLED` per scenario, `PROVIDER_SITES_ENABLED=true` only in the website scenarios. |
| `platform` | the shared platform service (Pay, Messaging, patient identity) with `kiorly_platform` | Does not exist as a standalone service today (blocker B8). Interim: the provider embeds SHARED and this service is absent; the plan keeps the slot so the test tightens when the service exists. |
| `idp` | Passport stand-in: a stub JWKS issuer (as in `scripts/smoke.mjs`); Phase 2 adds the real `kiorly-account` image | Tokens signed with a throwaway key. |
| `edge` | Caddy with `tls internal` (own throwaway CA) and the provider-site host rules from `infra/tofu/modules/aws/provider-site-edge/` contract | No ACME, no public DNS. |
| `dns-stub` | tiny DNS answering synthetic TXT and CNAME records for `*.test` zone names | Domain verification (`node-dns-probe.ts`) is pointed at it. |
| `mock-psp`, `mock-messaging` | capture sinks | Record every call for evidence; no real provider. |
| `runner` | node container running the scenarios | Only container that can reach the others by name. |

**Absent on purpose**
- No Marketplace API, jobs, web, ops or mobile container. No image for them is pulled.
- No `kiorly_marketplace` database and no marketplace role in `pg`. No container environment contains a marketplace connection string (checked, see IND-01).
- No Control Center. The flag snapshot URL is unset (UNMANAGED), or points at the tripwire in the cold-start scenario IND-15.

**Making hidden dependencies fail loudly (three independent rules)**
1. **Network**: the project network is `internal: true` (no route out of the host, so no cloud, no real PSP, no real DNS). Anything that is not a service name does not resolve.
2. **Tripwire**: a container `tripwire` carries the network aliases of every known marketplace address (`platform-api`, `platform-jobs`, `marketplace`, the marketplace API and web hostnames from the env templates). It listens on the usual ports, answers every request with `599 TRIPWIRE` and logs method, path, caller address and time. Hits are read by the runner at the end of every scenario. Allowed hits: zero. A caller that swallows the error still leaves the hit, so a try/catch cannot hide a dependency. The tripwire itself is proven by a deliberate probe in IND-01 (negative control: the probe must be counted).
3. **Database**: only `kiorly_provider` and `kiorly_platform` exist. A connection attempt to `kiorly_marketplace` produces a Postgres `FATAL: database does not exist` line that the runner searches for (zero allowed), and a catalog query proves the database and any marketplace role are absent.

For the reverse direction the same kit is mirrored (section 5).

## 3. Scenario list (Business without Marketplace)

Every scenario ends with the **isolation epilogue**: tripwire hits = 0, Postgres log has no `kiorly_marketplace`, no 5xx caused by a marketplace address, service log has no `ERROR`/`FATAL` that names a marketplace peer. A scenario fails if the epilogue fails, whatever its own assertions say. Evidence per scenario: a JSON result file (id, pass or fail, durations, request and response status table, tripwire hit count, log excerpt without identifiers) uploaded as a CI artifact, plus the run URL in the mailbox report.

"Today" column: **R** the capability exists and an existing spec or script exercises it, so the scenario can be written now against the isolated environment; **B(n)** blocked by blocker n in section 6; **S** covered by the Phase 1 skeleton.

| ID | Scenario (founder bullet) | Pass | Fail | Today |
|---|---|---|---|---|
| IND-01 | **Isolation proof** (all). Probe the tripwire from the runner (must be counted: negative control); catalog shows only the two databases; scan every container environment for marketplace database names or URLs; resolve a public name (must fail) | all four checks as stated | probe not counted, extra database, marketplace URL in any container, public name resolves | S (parts), R |
| IND-02 | **Authenticate** (a). Valid token reaches a protected route; no token 401; wrong audience 401; expired token 401; role missing 403 | all five outcomes | any other status | R (smoke.mjs covers the first two against a stub IdP) |
| IND-03 | **Onboard a provider** (a). Create application with `Idempotency-Key`, replay (200 same id), fill task pack, submit, ops approve, provisioning creates organisation and site | each transition returns the documented state; replay returns the same application; provisioning rows exist in `kiorly_provider` | any marketplace call; state not reached | R (`provider-applications.int`, `provider-provisioning.int`, smoke.mjs create) |
| IND-04 | **Organisations and staff** (b). Create branch, invite and grant staff roles (OWNER, BILLING, STAFF), outsider gets 404 (not 403), role downgrade takes effect, grant revoke | matrix of role by action matches contract; outsider indistinguishable from missing | outsider sees a site; wrong role allowed | R (`professional*.int`, `my-website.int`, v6k fail-closed spec) |
| IND-05 | **Operate each vertical** (c). For each of the six bindings: adapter registered, product binding listed, one core operation (catalog offering, availability read from provider data, one booking-side or order-side action) | six of six succeed; denominator fixed at six | any binding missing or failing; a seventh silently added | R for CLINIC, DENTAL, PHARMACY, RADIOLOGY, NURSING core; **B4** for LAB report relay |
| IND-06 | **Create a website** (d). Five-step quick launch (preset, brand, offerings, URL, preview and publish) for one organisation per vertical | draft site with the chosen template and offerings | step skipped or marketplace call | R (`my-website.int`, `provider-sites.int`) |
| IND-07 | **Edit a website** (d). Edit sections, text, field visibility, languages; invalid edit rejected; edit audit written | persisted and re-read equal; invalid refused with typed error | silent accept of invalid edit | R (`edit-ops.ts` unit, `my-website.int`) |
| IND-08 | **Preview a website** (d). Preview URL or token serves the draft only to the owner; public cannot see the draft | owner 200 with draft content, public 404 | draft visible to public | R backend; **B9** for rendered HTML |
| IND-09 | **Publish a website** (d). Publish gate: untranslated enabled language blocks (V6 B10), complete site publishes, unpublish returns 404 on the public host | gate refuses then accepts; public host flips 200/404 | publishes incomplete site; stays visible after unpublish | R backend (`provider-sites.int`, `v6k-...failclosed`); **B9** for rendered HTML |
| IND-10 | **Provider subdomain serving** (e). Reserve slug (policy, reserved words, quarantine), bind, request through `edge` with the subdomain `Host`; canonical, hreflang, robots and sitemap per host | 200 with correct canonical; reserved or quarantined slug refused; unknown host 404 | wrong site served; reserved slug accepted | R backend (`provider-domains.int`, `ingress-edge-conformance` unit, SEO module); **B9** for HTML |
| IND-11 | **Custom domain serving** (e). Add domain, verify via `dns-stub` (TXT and CNAME), edge issues internal-CA certificate, serve over TLS, wrong or stale record refused, remove returns 404 and quarantines | verified domain serves the right site; unverified refuses; removal effective | unverified domain serves; removed domain still serves | R backend; **B9** for HTML and the edge rules |
| IND-12 | **Direct booking from the site** (f). Slot claim, attribution, handoff, booking created on channel `CLINIC_LINK`, confirmation, cancel and slot release, concurrent claim of one slot (one wins) | booking confirmed without any marketplace call; exactly one winner on race | 503 `MARKETPLACE_HANDLE_UNAVAILABLE`; double booking | **B1** (expected FAIL today: known defect, must not be hidden) |
| IND-13 | **Payment with the mock provider** (g). Create deposit, capture, refund, webhook replay (idempotent), ledger debits equal credits, `PSP_MODE=sandbox-fake` asserted | ledger balanced, replay no-op, `mock-psp` saw every call, no real host contacted | any non-mock PSP host; ledger imbalance | R backend (`pay-edge.int`, `pay-stripe.int` sandbox, `financial-invariants.int`); **B8** where Pay is remote |
| IND-14 | **Notifications with the mock provider** (g). Booking confirmed and changed produce messages in `mock-messaging`; same dedupe key sends once; sink down queues and later delivers | exactly one message per event; queued then delivered | duplicate; silent drop | R in outbox terms; **B8** (notify port is remote per `.env.example`; embedded vs remote UNVERIFIED) |
| IND-15 | **Flags and config without the control plane** (all). (a) unset URL: UNMANAGED local flags; (b) managed URL pointing at the tripwire, cold start without cache: launch-locked flags OFF, service ready; (c) cached snapshot then tripwire down: STALE, then EXPIRED after `KIORLY_FLAGS_MAX_STALE_MS` | states as listed; core flows still pass | boot loop; launch-locked flag ON | R (`PROVIDER_FLAG_SNAPSHOT_LKG.md`, provider-flag-snapshot module) |
| IND-16 | **Independent deploy and rollback** (h). Start stack at image A; build image B; replace only `provider` with B (other containers keep id and start time); readiness 200; smoke passes; roll back to A; migrations additive (applied ledger unchanged on rollback, prior image still serves) | other containers untouched; B ready; A serves after rollback; zero data loss | any other container restarted; rollback needs data repair | R hermetic (Dockerfile, compose, `provider-d11-rollback-drill.int`); **B7** for the TEST host variant |
| IND-17 | **Fresh install and upgrade** (h). Empty `kiorly_provider` plus ledger deploy then `prisma migrate diff` exit 0; previous release dump plus new ledger then smoke | both exit 0 and service ready | drift, or marketplace table needed | R (CI already runs fresh baseline); upgrade path needs a fixture dump; **B6** for the real ledger |
| IND-18 | **Business web UI** (UI). Playwright through `edge`: sign in via stub IdP, onboarding, My Website editor, Website and Domains pages, with no Marketplace web container | each page loads and acts | any asset or API call to a marketplace host | **B9** (code is in `kiorly-marketplace/apps/web`) |
| IND-19 | **Business mobile** (UI). Product tabs and workspace sign-in with `EXPO_PUBLIC_PLATFORM_API` unset or pointing at the tripwire | product tabs work; sign-in shows the documented unavailable banner only | tabs blocked | B(audit item 12) |
| IND-20 | **Recovery and no residue**. Start the tripwire as a real marketplace double after the run; nothing is waiting to be delivered that the Business side lost; summary of all hits, zero | summary green; artifacts uploaded | any lost event | R (outbox, `inbound-inbox.int`) |

Relationship to the W78 scenarios MD-01..MD-14: those run on the TEST host with real containers and a stopped Marketplace and answer "does the deployed system hold". This plan is the hermetic CI proof that answers "can the code ever depend on it". MD-07 and MD-11 (known defects) correspond to IND-12, IND-13 and the B-list; the same gate rule applies: IND-12 FAIL is reported as FAIL with its blocker until fixed, never waived.

## 4. Gate rule

The independence test passes only if IND-01 to IND-17 pass, and IND-18 and IND-19 pass or are listed with a merged plan owned by W82, and the reverse scenarios RV-01 to RV-04 pass. Nothing is waived by an allowlist, `continue-on-error`, a skipped step or a lowered threshold. A scenario with an open blocker is reported `BLOCKED(Bn)` with its evidence, never green.

## 5. Reverse direction (Marketplace without Business), where applicable

Mirror environment `kiorly-independence-marketplace`: marketplace API (`KIORLY_SERVICE_ROLE=marketplace`, own database `kiorly_marketplace`), its web, and Control Center registration absent or stubbed; **no** provider, Clinic, Pharmacy, Lab, Radiology, Dental or Migration Hub container, no `kiorly_provider` database or credentials, tripwire aliases for `platform-provider` and every Business host.

| ID | Scenario | Pass | Today |
|---|---|---|---|
| RV-01 | Isolation proof (mirror of IND-01) | tripwire counted, only `kiorly_marketplace` and `kiorly_platform` exist, no Business credentials in env | not started; design only |
| RV-02 | Marketplace boots ready and serves health, patient auth (Passport stand-in), content, flags and control endpoints with every Business service absent | readiness 200, no boot loop | R (`kiorly-marketplace/scripts/service-failure-drill.mjs`, "PROVIDER services down" row; CODE-READ, not run by W84) |
| RV-03 | Patient journeys that need provider data degrade, they do not crash: search and provider pages answer typed `503` or a documented empty or cached result, never a 500 | typed degradation; zero unhandled exceptions | partly R (drill asserts the marketplace keeps core journeys); detail UNVERIFIED |
| RV-04 | Marketplace-owned flows complete on their own tables (account, wallet or marketplace-side records, admin console) | pass with Business down | UNVERIFIED |
| RV-05 | Recovery: provider returns, queued outbound events deliver once | no loss, no duplicate | R in drill terms |

"Where applicable" means: anything whose data is owned by a Business product is expected to degrade (AH-F1 experiment A); the reverse test proves degradation is typed and bounded. The kit (tripwire, catalog checks, epilogue) is written once and shared, see section 8.

## 6. Today: runnable versus blocked (with evidence)

All CODE-READ at the SHAs of `origin/main` on 24 Dec 2026 unless marked.

| ID | Blocker | Evidence | Blocks | Owner / coordination |
|---|---|---|---|---|
| B1 | Booking asks the Marketplace availability handle on every booking and every hold confirmation. The bridge handle is `deny` when the Marketplace is absent, so a direct booking answers 503. | provider-services `apps/api/src/booking/booking.service.ts:241` (`assertBookingOpen`, no channel exemption) and `:369`; `apps/api/src/marketplace-bridge/marketplace-handles.ts:47`; search decision at `catalog/catalog.service.ts:370`. The `CLINIC_LINK` channel is exempt only from the Passport launch gate (`booking.service.ts:237-240`), not from availability. | IND-12 (and IND-05 booking side) | AH-C3 removes handle `availability` (audit MD-11); decision needed: provider-owned market-open read model |
| B2 | Review invitation and complaints use the `trust` handle; homecare injects it non-optionally. | `booking/review-invite.service.ts:17`; `homecare/homecare.controller.ts:60`; `marketplace-handles.ts:49` | NURSING homecare path in IND-05; not the core booking path | AH-C3 |
| B3 | Provider reviews inbox needs `feedback` (`receivedFor`, `replyFor` deny). Non-core. | `professional/review-guard.service.ts:10`; `marketplace-handles.ts:50` | none of IND-01..17 | AH-C3 |
| B4 | Lab report relay needs the `records` handle (`upload` deny). | `provider-site-lab/provider-site-lab.module.ts:29`; `marketplace-handles.ts:52` | LAB part of IND-05 | AH-C3 |
| B5 | Provider flags: the control plane is Marketplace-hosted; unmanaged or cached mode is required to pass. | `.env.example` flag block; `docs/PROVIDER_FLAG_SNAPSHOT_LKG.md`; W78 audit section 2 item 1 | none if IND-15 passes | none (test only) |
| B6 | Database split not done: the provider process runs on the shared `platform` database on TEST; `kiorly_provider` appears only in `.env.example` and in the hermetic CI database. The applied ledger is the platform ledger. | W78 audit headline 3; `AH-C2` WS2 reconciliation doc; ledger folder `apps/api/prisma/split/provider/migrations` is not the applied one | TEST variant of IND-01 and IND-17; hermetic CI is not blocked (it already uses its own database, `ci.yml` job `build-and-boot-smoke`) | DeepSeek AH-C2 |
| B7 | TEST compose deploys `platform-provider` as part of the monolith stack: it waits for `platform-api` healthy, shares `platform.env` and uses the monolith image tag. A Marketplace outage or deploy blocks provider deploys there. | kiorly-workspace `infra/tofu/deploy/compose/docker-compose.yml` lines 79 to 87 (`env_file`, `image`, `depends_on: platform-api: service_healthy`) | IND-16 on TEST (hermetic IND-16 not blocked: uses the provider Dockerfile) | workspace owner; part of AH-C2 deploy independence (criterion 11) |
| B8 | There is no standalone shared platform service. `.env.example` says Pay, notify and patient identity MUST be remote; `Docs/SERVICE_SEPARATION_RUNTIME.md` line 48 says both services embed SHARED. Which one applies to the provider without a Marketplace peer is not proven. | provider-services `.env.example` (`SEPARATION_PORT_PAY_REMOTE`, `..._NOTIFY_REMOTE`, `..._PATIENT_IDENTITY_REMOTE`, `SEPARATION_PEER_SHARED_URL`); marketplace `Docs/SERVICE_SEPARATION_RUNTIME.md:48` | IND-13, IND-14 conclusions (UNVERIFIED) | AH-C1 (Pay ownership) and the platform service decision |
| B9 | The Business web UI and the public site renderer are in the Marketplace repository: provider-sites HTML (`apps/web/src/provider-site/{ProviderSitePage.tsx,server.ts,handler.ts}`), Website and Domains UI (`apps/web/src/features/website-domains/`), onboarding (`apps/web/src/lib/onboarding.ts`). The provider service only has the read endpoint (`provider-site-page/provider-site-page.controller.ts`). With the Marketplace frontend unavailable there is no HTML for any published site or any Business screen. | kiorly-marketplace `apps/web/**`; provider-services `apps/api/src/provider-site-page/` | IND-08, IND-09, IND-10, IND-11 end to end, IND-18 | **W82** (frontend and provider-sites audit); decision: which repo owns the Business web |
| B10 | Real staff sign-in is Passport (`kiorly-account`), a separate repo and service; the test uses a stub IdP. | `scripts/smoke.mjs` IdP stub; compose service `passport` | real-IdP variant of IND-02 (Phase 2) | account repo owner |
| B11 | `business-mobile` workspace sign-in calls `EXPO_PUBLIC_PLATFORM_API`. | W78 audit section 2 item 12 (`src/workspace/platform.ts`) | IND-19 | business-mobile owner |

**Runnable now** (capability exists, can be written against the isolated environment once the strict harness of section 7 step 2 exists): IND-01 (skeleton covers part), IND-02, IND-03, IND-04, IND-05 except the LAB relay, IND-06, IND-07, IND-13 and IND-14 at outbox level, IND-15, IND-16 hermetic, IND-17 fresh install, IND-20. **Blocked**: IND-12 (B1), IND-08 to IND-11 end to end and IND-18 (B9), IND-19 (B11), IND-16 and IND-17 on TEST (B6, B7), IND-13 and IND-14 conclusions (B8).

## 7. Order of work (incremental, reversible)

1. **Phase 1 (this task)**: this plan, plus the skeleton (section 9): an isolation smoke that boots the provider service with the Marketplace unreachable and proves it stays ready and answers.
2. **Strict harness (cheapest discovery, before building the full stack)**: in the provider integration suite, replace `apps/api/test/fake-marketplace.ts` (answers OPEN, serves owned reads) by a throwing double plus a hit counter, behind an env switch. The existing 174 specs then list, with their own assertions, every core path that still needs a Marketplace answer. This turns B1 to B4 from CODE-READ into measured, without any new infrastructure. Labelled as the first Phase 2 step.
3. **Compose stack**: `tools/independence/` (compose, tripwire, dns-stub, mock sinks, runner) and scenarios IND-01 to IND-07, IND-13 to IND-17 as they become runnable.
4. **Website and domain scenarios** after W82 decides the owner of the renderer (B9).
5. **Reverse direction** in the Marketplace repo using the shared kit.
6. **TEST-host variant** (MD-01..14) after AH-C2 cutover; run by the verifier, not by the implementer.

## 8. CI, cost and ownership

**Owner (evaluated, no new repo)**
| Candidate | Verdict |
|---|---|
| `kiorly-provider-services` (public) | **Owner of the Business harness.** Has the own Dockerfile, its own database in CI, a boot smoke with a stub Marketplace, an independent deploy workflow, and the README claim "independent service". Free standard runners (public repo). |
| `kiorly-marketplace` | Owner of the **reverse direction** (it already has `scripts/service-failure-drill.mjs`). Not the owner of the Business test: the test must not live in the thing it proves independent of. |
| `kiorly-workspace` | Shared CI library and the compose of the TEST host; supplies pinned actions. Not owner: it is infrastructure. |
| Clinic (this repo) | Docs, plan, evidence index only. |
| Shared kit | The tripwire, catalog-check and epilogue helpers are needed by both directions: written once in `@kiorly/platform` test kit (`kiorly-backend-components`, additive, semver) and consumed by pinned version. Until then they live in `tools/independence/` of provider-services and are moved, never copied. |
| Business web (UI scenarios) | Decided by W82 (B9). |

**CI shape (zero extra spend, GitHub Free, public repos on standard runners)**
- A separate workflow `independence` in provider-services (not part of `ci-required` in Phase 1, so no gate is weakened and no aggregate is edited; promoted to required after two green weeks, by the owner).
- Trigger: `pull_request` and `push` to main with a `paths` filter (`apps/api/src/**`, `apps/api/prisma/**`, `Dockerfile`, `libs.lock.json`, `tools/independence/**`, `scripts/independence-*`, the workflow itself), `workflow_dispatch`, and a nightly schedule on main. Docs-only changes do not trigger it. Draft PRs skip the compose stack (same rule as CI PR 68).
- Concurrency: group per ref, `cancel-in-progress` for PRs only (never for a main run); counts as one run in flight, so it fits the 6-runs-in-flight limit; it must not start while the main `ci` run for the same SHA is still queued behind the limit (start with `needs` on nothing, but schedule nightly at an off-peak slot).
- Phase 1 skeleton: one job, about 3 minutes (ESTIMATE, from the existing `build-and-boot-smoke` job at 70 seconds plus setup).
- Full suite (ESTIMATE, not measured): image build with layer cache 4 to 6 min, stack start 1 min, scenarios 6 to 9 min: **12 to 16 minutes in one job**. Two shards only when it exceeds 15 minutes: shard A (IND-01..11, 15), shard B (IND-12..14, 16, 17, 20), each with its own stack, about 9 to 11 minutes each, about 20 runner minutes per run in total. Frequency: PR with affected paths (a few per day) plus nightly; at 16 minutes this is free on public repositories. The runner minutes figure is an estimate to be replaced by the first three real runs (then recorded here).
- Artifacts: result JSON per scenario, tripwire and Postgres logs (redacted, synthetic), 14-day retention. No secrets, no cloud credentials, no `id-token` permission.

## 9. Phase 1 skeleton (draft PR, provider-services)

Content (FIXTURE_TESTED: green CI run 51437395462 on provider-services PR 76, 24 Dec 2026, one job; standard runner):
- `scripts/independence-smoke.mjs`: runs the existing `scripts/smoke.mjs` unchanged, with the Marketplace made unreachable and a marketplace-database leak scan around it.
  - pre-checks: the configured Marketplace peer host does not resolve; nothing listens on its port; the database in `SMOKE_DATABASE_URL` is not a marketplace database; the environment has no variable that names a marketplace database or role.
  - run: all of `smoke.mjs` (live, ready, onboarding write and replay, signed port call, degraded handle 503) with peer URLs pointing at the unreachable host.
  - post: the service stayed up for the whole run; no log line names a Marketplace connection error beyond the documented typed `MARKETPLACE_HANDLE_UNAVAILABLE` answers.
- `.github/workflows/independence.yml`: separate, path-filtered, own Postgres service container, standard runner, not part of `ci-required`.
- No dependency on Marketplace code or services, no cloud call, no secret.

It is the first step of IND-01, IND-02 and IND-03 only; everything else stays in this plan.

## 10. Decisions and risks

- **D1 (W82/founder)**: who owns the Business web and the public site renderer once it leaves `kiorly-marketplace/apps/web` (B9). The test cannot pass for UI and website serving before this.
- **D2 (AH-C3)**: how `availability.assertBookingOpen` is satisfied for direct and clinic-link bookings without the Marketplace (B1): provider-owned market-open read model, or a channel exemption for `CLINIC_LINK`. A product decision, not a test decision.
- **D3**: standalone shared platform service versus embedded SHARED for Pay and notify (B8).
- Risk: green hermetic tests with a lenient double create false confidence; hence the tripwire counts hits and the strict harness replaces the answering double (section 7 step 2).
- Risk: runner minutes; mitigated by path filter, one shard until measured over 15 minutes.
- Not done: no scenario executed; no TEST host contacted; reverse direction not designed beyond section 5.
