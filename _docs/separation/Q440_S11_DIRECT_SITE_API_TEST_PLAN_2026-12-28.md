# Q-440 S11 Direct Site API: TEST activation plan for synthetic standalone verification (phase 1), 28 Dec 2026

Owner: cursor. Queue row: Q-440 (V22.5-D9 S11). Authority: `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` table 1.1 S11: "Authorised TEST validation and activation for synthetic standalone verification. Launch restrictions on public activation stay; launch-locked flags are not globally overridden."

Phase 1 scope: read-only investigation and plan. Nothing was activated, no flag, config, workflow, seed or code was changed, TEST and LIVE were not contacted. Approval is permission, not completion: S11 stays BLOCKED until phase 2 evidence exists.

Labels: **CODE_READ** = read in source at the heads below; **UNVERIFIED** = not read in code or not observed on an environment (includes every proposal in this document).

Heads read (fetched 28 Dec 2026, about 12:15Z to 12:20Z):

| Repo | Head | Note |
|---|---|---|
| kiorly-clinic | `50e95b2f92d7392ffec4dc9ac8cb4da053b39e7f` | flag, direct-site and journey files unchanged since `9fa709d19` (diff empty) |
| kiorly-marketplace | `9b1cafb5767eb8974754856ba3e277c292e5925d` | |
| kiorly-backend-components (`@kiorly/platform`, shared control plane) | `4a3a3a095c5a61144e478123e9387636a9a637ef` | |
| kiorly-workspace (host deploy scripts) | `2aa55c42381ca3c089a9769ca7bb3c7b82cccb6d` | |
| `@kiorly/contracts` | vendored `vendor/kiorly-contracts-2.24.0.tgz` in Clinic | |

## 0. Summary

1. There is no tenant-scoped "ON" for a launch-locked flag anywhere. In the Clinic resolver and in `@kiorly/contracts` `evaluateFlag`, global, market and org scopes can only switch a flag OFF; "ON" at org scope means inherit; gate evidence is one boolean per flag (`gateSatisfied`). **CODE_READ**
2. Gate evidence lives in the control-plane database of ONE environment (`FlagGateEvidence(flagKey, gateId)`), so recording it on TEST is environment-scoped by construction and cannot reach LIVE. Within TEST it satisfies the gate for every TEST organisation; the per-tenant boundary for S11 is the DIRECT_SITE credential allowlist (one synthetic client, synthetic clinics only), plus org OFF for a second synthetic tenant as the negative control. **CODE_READ** (mechanism); the interpretation that this is not a "global override" is a **PROPOSAL, UNVERIFIED**, for the coordinator to confirm.
3. On an unmanaged deployment (no control-plane snapshot) this flag can never open: it is in `UNMANAGED_KEEP_LOCKED`, and the signed launch-state path skips it too. Kiorly TEST is documented as unmanaged; the live TEST mode is **UNVERIFIED**.
4. Five code gaps block phase 2 (section 5): the flag is missing from the shared control-plane catalogue and from the contracts catalogue (so no gate evidence can be recorded); TEST cannot evaluate one key from a snapshot without switching every TEST flag to managed; there is no TEST-only way to issue the DIRECT_SITE credential; and the existing S11 journey check is a false green.
5. Agent vs founder: everything except recording the gate evidence (and revoking it at rollback) can be done by agents through PRs, CI and the existing Deploy to kx-test path. The gate write is a super-admin route with an MFA step-up (ADR-024); that one click needs the founder. It is already listed in FOUNDER-MFA-SESSION-1 ("the W104 gate") and fits F3 ("MFA step ... only if needed"). No other founder action is needed unless step 0 finds the Clinic TEST secret bag lacks the snapshot polling secret (section 4).

## 1. What "activation in TEST for synthetic standalone verification" means in code

### 1.1 The flag

| Fact | Where | Label |
|---|---|---|
| `clinic.direct_site_api_v1`: class `Launch-locked`, scopes global, market, org, `launchLocked: true`, no dependencies | `apps/api/src/feature-flags/feature-flag-keys.ts` l.391-404 | CODE_READ |
| Gate text: "Security approval (W104, founder decision 5): the first DIRECT_SITE client, its per-client secret and its clinic allowlist are reviewed and recorded in the control plane before any organisation is enabled" | same | CODE_READ |
| Category `SECURITY_SENSITIVE_ACCESS` (new authentication scope, never swept on) | `flag-categories.ts` l.80 | CODE_READ |
| In `UNMANAGED_KEEP_LOCKED` ("never swept on, even unmanaged") | `feature-flags.service.ts` l.386-402 | CODE_READ |
| Pending in the contracts catalogue (`PENDING_CONTRACT_FLAG_KEYS`) | `ff01-registry.node.test.ts` l.25; not present in contracts 2.24.0 | CODE_READ |
| NOT in the shared control-plane `FLAG_CATALOGUE` (only a comment in `kiorly-link/kiorly.client.ts` mentions it) | backend-components `src/control-plane/flag-catalogue.ts` | CODE_READ |
| By the Clinic definition it is NOT "MFA-gated": `isMfaGatedFlag` tests `/mfa/i` on the gate text, which has no "MFA". Earlier docs call it MFA-gated; what is true is that EVERY gate write needs an MFA step-up (1.4) | `launch-state.ts` l.103 | CODE_READ |
| Enforced per call: allowlist first (`assertClinicAllowed`, returns the clinic's tenant), then `requireFeature(flags, tenantId, key)` = 403 `{statusCode, code: FEATURE_DISABLED, key, scope, message, messageAr}` | `direct-site.service.ts` l.36-39, `require-feature.ts`, `feature-disabled.exception.ts` | CODE_READ |
| No web or mobile consumer of the flag (grep of `clinic.direct_site_api_v1` hits only the API module, flag files and docs) | Clinic `git grep` | CODE_READ |

### 1.2 Evaluation rules (why there is no per-tenant ON)

`resolveFlag` (`feature-flag-resolution.ts`): 1 global OFF, 2 market OFF, 3 org OFF, 4 plan, 5 `launchLocked && !gateSatisfied` gives OFF with `scope: "global"`, 6 dependencies, 7 ON. "Explicit ON at a lower scope is equivalent to inherit." **CODE_READ**

`@kiorly/contracts` 2.24.0 `evaluateFlag(snapshot, key, ctx)`: same seven rules; `SnapshotFlag.values` carries only `global?: "OFF"`, `markets: {code: "OFF"}`, `orgs: {id: "OFF"}`; no allowlist, cohort-ON or per-org gate. **CODE_READ** (`dist/flags.d.ts`)

Consequence: a launch-locked flag is effective for org X only when the snapshot says `gateSatisfied: true` for the key and no scope above X says OFF. Enabling for ONE tenant therefore means: gate satisfied in that environment, and OFF (or no credential) everywhere else. **CODE_READ**

### 1.3 Managed vs unmanaged Clinic

| Mode | Behaviour for this key | Label |
|---|---|---|
| Unmanaged (no `KIORLY_CONTROL_PLANE_URL` / `KIORLY_FLAGS_URL`, no persisted snapshot) | `evalKey` unlocks launch-locked flags only through `unmanagedProductUnlock`, which returns false for `UNMANAGED_KEEP_LOCKED`; the signed launch-state path goes through the same function. Result: always 403 `FEATURE_DISABLED` scope `global`. No config, env var or seed can open it | CODE_READ (`feature-flags.service.ts` l.309-322, l.404-411) |
| Managed (control plane configured or a snapshot exists) | `gateSatisfied` comes from the signed snapshot; a key absent from the snapshot keeps `launchLocked` from code and stays OFF; a stale or cold snapshot holds launch-locked flags OFF (`holdsFlagOff`) | CODE_READ |
| Kiorly TEST today | `_docs/flags/FLAG_INVENTORY.md` says "unmanaged deployment (AWS TEST today, code defaults)", 132 of 169 flags ON there, this key OFF. Repo config `infra/config/kx-test.json` and the workspace host env renderer (`kx-render-env.sh`: URL registry plus the product secret bag) carry no control-plane URL for the Clinic; the secret bag content is not in git | CODE_READ (docs and config); live mode **UNVERIFIED** |

Switching the whole Clinic TEST to managed would put all 169 keys under the TEST snapshot: every launch-locked key that is ON today through the unmanaged defaults would close unless TEST gate evidence exists for it. That is a TEST-wide change outside S11 and is NOT proposed. **CODE_READ** (mechanism), blast-radius size **UNVERIFIED**.

### 1.4 Config stores and who may write them

| Store | What | Writer | Label |
|---|---|---|---|
| Control-plane DB `FlagGateEvidence(flagKey, gateId, approver, approvedOn, documentUrl or approvalTicketId, recordedBy)` | gate evidence | `PUT admin/flags/:key/gate` (or `PUT admin/gates/:gateId`), `@SuperAdminOnly() @StepUp()`, "STOP flag: only a human may call this". Revoke: `POST admin/flags/:key/gate/revoke`, same guards. The `DEV-ONLY` gate prefix is refused only in production, but recording evidence from code or a seed is forbidden by the founder rule ("never record evidence in code") and is NOT used | CODE_READ (backend-components `control-plane.controller.ts` l.126-172, `flags.service.ts` l.303-318) |
| Control-plane DB `FlagValue` | OFF at global, market, org, cohort | `PUT admin/flags/:key/values`, super admin plus MFA step-up | CODE_READ |
| Control-plane catalogue `FLAG_CATALOGUE`, `GATE_CATALOGUE`; `FlagDefinition` and `LaunchGate` rows seeded by additive migrations | definitions and gate labels | code, through PRs (agents) | CODE_READ |
| Clinic DB `TenantFeatureFlag` | the organisation's own OFF switch (org scope; this key has org scope) | `FeatureFlagsService.setTenantFlag` via `AdminService.setTenantFeatureFlag` (HTTP route and role **UNVERIFIED**); not blocked by managed mode | CODE_READ |
| Clinic DB `PlatformIntegrationClient` (scope `DIRECT_SITE`, `allowedClinicIds`, `allowedTenantIds`, `secretHash`, `deactivatedAt`) | the DIRECT_SITE credential | `DirectSiteClientService.create / rotateSecret / setAllowlist / deactivate`; "deliberately no HTTP provisioning route"; no seed action calls it | CODE_READ |
| Clinic runtime env on kx-test | control-plane URL, product key, snapshot secret | non-secret values: release URL registry (agent, through push to main, CI and Deploy to kx-test); secret values: product secret bag (an agent holds no AWS keys and writes no secret) | CODE_READ (`kx-render-env.sh`); which keys the Clinic bag holds **UNVERIFIED** |
| Snapshot origin on TEST | which service serves `/control/v1/flags/snapshot` for `kiorly-clinic` | `platform-api` (Marketplace role) mounts `ControlPlaneModule` by entry point; provider-services can mount it too | CODE_READ (`marketplace-flags-root.ts`, AH-V20.2-S11 doc); TEST origin **UNVERIFIED** |

## 2. Gate evidence the launch lock requires and where it is recorded

| Item | Content | Label |
|---|---|---|
| Requirement (gate text) | security review of the first DIRECT_SITE client, its per-client secret handling and its clinic allowlist, recorded in the control plane before any organisation is enabled | CODE_READ |
| Gate id | none today (the key is not in the shared catalogue). Proposed: `W104-DSITE`, approver `FOUNDER_AFTER_TECHNICAL_REVIEW`, English and Arabic labels, requirement "independent security review of the synthetic DIRECT_SITE client and allowlist, then founder super-admin with MFA step-up" | PROPOSAL, UNVERIFIED |
| What the founder records | `gateId: W104-DSITE`, `approver`, `approvedOn`, and either `documentUrl` (https link to the independent security review ANSWER and this plan on Clinic main) or `approvalTicketId` | CODE_READ (body shape), values PROPOSAL |
| Where | TEST control-plane database only (row plus audit row event `GATE`, snapshot version bump). Never in code, a seed, a migration, a flag file or an env var | CODE_READ |
| What makes it effective in the Clinic | the next signed snapshot carries `gateSatisfied: true` for the key and the Clinic evaluates that key from the snapshot (gap G4) | CODE_READ (mechanism) |
| LIVE | no evidence is recorded on the LIVE control plane; LIVE stays OFF (public activation restriction unchanged) | CODE_READ (per-environment DB); LIVE not contacted |

## 3. Synthetic standalone verification script (phase 2, not run)

Synthetic data only: tenant names start with `[TEST]`, e-mail domain `kx-e2e.kiorly.test`, licence prefix `KXE2E-` (`apps/api/prisma/kx-e2e-org.seed.ts`). No PHI, no real provider, never the pilot stack or any live provider data. **CODE_READ** (fixture tags), plan **UNVERIFIED**.

| Synthetic object | Value | Label |
|---|---|---|
| Tenant A (enabled) | `[TEST] KX E2E Clinic (removable)` (existing fixture `fixture.kx-e2e-org`); ids resolved at run time and recorded in the evidence file | CODE_READ (fixture), ids UNVERIFIED |
| Tenant B (negative, org OFF) | `[TEST] KX E2E Clinic B (removable)`, new, created by the gap G5 action with `TenantFeatureFlag(clinic.direct_site_api_v1) = OFF` | PROPOSAL |
| Clinic C (not allowlisted) | a clinic of tenant B that is left out of `allowedClinicIds` (client allowlists clinic A1 and clinic B1 by clinic id, not by tenant id) | PROPOSAL |
| DIRECT_SITE client | name `[TEST] S11 synthetic site (removable)`, key prefix `ic_dsite_`, scope `DIRECT_SITE` only, allowlist clinics A1, B1 | CODE_READ (prefix, scope), PROPOSAL (name) |
| Synthetic patient | `[TEST]`-tagged name, reserved test phone, e-mail `@kx-e2e.kiorly.test`; nothing patient-related written to the evidence file | PROPOSAL |

Signing: every call is signed with `signKiorlyRequest` from `@kiorly/contracts` (headers `X-Kiorly-Client-Key`, `X-Kiorly-Client-Secret`, `X-Kiorly-Timestamp`, `X-Kiorly-Nonce`, `X-Kiorly-Signature`; canonical `TIMESTAMP\nNONCE\nMETHOD\nPATH\nsha256(body)`, path is the full path with global prefix and without the query). The Clinic guard verifies the same canonical string (`direct-site-auth.guard.ts`, local copy in `marketplace-hmac.ts`). **CODE_READ**

Secret handling: the verifier creates the client, holds the one-time secret only in process memory, runs the calls, deactivates the client and returns status codes only. No secret in a file, log, artifact, issue or chat. **PROPOSAL**

| # | Step | Expected | Label |
|---|---|---|---|
| 0 | Preflight (read-only): one TEST window free, host lock free, disk above the deploy floor; record Clinic build id (`WEB_BUILD_ID`) = candidate SHA, platform-api `@kiorly/platform` version, Marketplace SHA, persisted Clinic snapshot version and this key's `launchLocked`/`gateSatisfied` (from the `KiorlyFlagSnapshot` row), Clinic flag mode managed or unmanaged | heads recorded; key `gateSatisfied: false` | PROPOSAL |
| 1 | N0 before the gate: signed `GET /direct/v1/clinics/{A1}/slots?...` | 403 `FEATURE_DISABLED`, `key: clinic.direct_site_api_v1`, `scope: global` | CODE_READ (rule 5 scope), run UNVERIFIED |
| 2 | Founder: record `W104-DSITE` evidence on the TEST control plane (section 4) | snapshot version bumps; key `gateSatisfied: true` | founder |
| 3 | Readback: Clinic applied a snapshot version at or above the bumped one (poll interval) and the key evaluates ON for A, OFF scope `org` for B | as stated | PROPOSAL |
| 4 | P1 slots for A1 | 200, `channel: DIRECT` | CODE_READ (client type), run UNVERIFIED |
| 5 | P2 hold for A1, `Idempotency-Key = <synthetic booking id>` | 2xx; same key and slot again returns the same hold (exact status code UNVERIFIED) | CODE_READ (controller docs) |
| 6 | P3 confirm with the SAME key | 2xx; booking source `CLINIC_LINK` (any channel in the body ignored); a repeat returns the same booking (exact status code UNVERIFIED) | CODE_READ |
| 7 | P4 timeout path: `GET /direct/v1/bookings/{ref}` with the same ref, never a new key | 200, same booking | CODE_READ |
| 8 | N1 tenant B (org OFF), slots for B1 | 403 `FEATURE_DISABLED`, `scope: org` | CODE_READ |
| 9 | N2 clinic C not on the allowlist | 403 `DIRECT_SITE_CLINIC_NOT_ALLOWED` (the allowlist runs before the flag, so not `FEATURE_DISABLED`) | CODE_READ |
| 10 | N3 bad signature; N4 replayed nonce; N5 timestamp outside skew; N6 missing headers | 401 each | CODE_READ (guard) |
| 11 | N7 `/marketplace/v1` with the DIRECT_SITE client | refused (DIRECT_SITE cannot call the Marketplace route) | CODE_READ (guard comment), run UNVERIFIED |
| 12 | Cleanup: cancel the synthetic booking | 200; repeat returns the same result | CODE_READ |
| 13 | Rollback R1: deactivate the client (`deactivatedAt`) | every signed call 401 at once | CODE_READ |
| 14 | Rollback R2 (founder, same session): revoke the gate | next snapshot `gateSatisfied: false`; a fresh client gets 403 `FEATURE_DISABLED` scope `global` again (re-run N0) | CODE_READ (route), run UNVERIFIED |
| 15 | Rollback R3: remove tenant B's org OFF row; retire tenant B and the client; readback: zero active DIRECT_SITE clients on TEST, key `gateSatisfied: false` in the persisted snapshot | readback recorded | PROPOSAL |

Evidence file (outside the repo, sha256 recorded in the closing mailbox): run id, the heads from step 0 (all must be equal at steps 0 and 15, else the run is void), snapshot versions, per step status code and error code, timestamps. No secret, no patient field, no client key value. **PROPOSAL**

If the coordinator rules that the gate may stay recorded on TEST after the run (for S11 inside the closure run C1), R2 moves to the end of that run; R1 still runs every time. **PROPOSAL**

## 4. Agent steps vs founder steps

Existing deployment authorisation for agents: push to `main`, product CI, Deploy to kx-test; no laptop AWS deploy or poll, no AWS keys, providers mock, additive migrations. **CODE_READ** (`AGENTS.md`)

| # | Step | Actor | Why | Label |
|---|---|---|---|---|
| A1 | Gaps G1 to G6 as PRs (red tests first), review, merge | agent | code | PROPOSAL |
| A2 | Version bumps and pins (backend-components release, Marketplace or provider-services pin, Clinic pin) and Deploy to kx-test through CI | agent | existing deployment authorisation | PROPOSAL |
| A3 | Non-secret Clinic TEST env (control-plane URL, per-key list of G4) through the release URL registry | agent | config in git, deployed by CI | PROPOSAL; exact file UNVERIFIED |
| A4 | Step 0 preflight, N0, steps 3 to 13, R1, R3, evidence file, through a CI-triggered run (never a laptop AWS call) | agent | synthetic data, TEST only | PROPOSAL |
| A5 | Register, queue, mailbox, independent review requests | agent | docs | CODE_READ (pattern) |
| F-a | Record `W104-DSITE` gate evidence for `clinic.direct_site_api_v1` on the TEST control plane (Control Center, super admin, MFA step-up) | **founder** | the gate route accepts only a human super admin with a fresh MFA step-up (ADR-024); agents never hold MFA | CODE_READ |
| F-b | Revoke the same gate at rollback (same page, same session) | **founder** | same guards | CODE_READ |
| F-c | ONLY IF step 0 shows the Clinic TEST secret bag has no snapshot polling secret and product key: write them to the TEST bag | founder (secret store write) | agents write no secret and hold no AWS keys | UNVERIFIED (may be unnecessary) |

Mapping: F-a and F-b are the "W104 gate" already listed in FOUNDER-MFA-SESSION-1 (`FOUNDER_PENDING_DECISIONS.md`) and fit F3 of the V22.5 directive ("any MFA or protected-settings step ... only if needed"). F3 as written names C14 and branch protection; the coordinator should add S11 F-a/F-b to F3 rather than create a new founder item. F-c maps to F3 only if step 0 proves it is needed. The directive's "S11 (TEST) is agent work" holds for everything else. **PROPOSAL**

Never done by anyone in this row: recording evidence in code or seed, removing the key from `UNMANAGED_KEEP_LOCKED`, adding it to `UNMANAGED_DEFAULT_ON` or to a launch-state file, a global flag sweep, any LIVE control-plane write, any change to the pilot stack. **CODE_READ** (the mechanisms exist and stay untouched)

## 5. Code gaps that block phase 2 (proposed red-first rows)

| Id | Repo | Gap | Red tests first (must fail on current main) | Blocks | Label |
|---|---|---|---|---|---|
| G1 | kiorly-backend-components | `clinic.direct_site_api_v1` missing from `FLAG_CATALOGUE`; gate `W104-DSITE` missing from `GATE_CATALOGUE`. Without it `recordGate` answers `FLAG_NOT_FOUND` and no snapshot carries the key | catalogue spec: key present, product `kiorly-clinic`, `LAUNCH_LOCKED`, scopes G M O, `gateIds: ['W104-DSITE']`; gate-catalogue drift spec; `recordGate` with another gate id answers `GATE_ID_NOT_REQUIRED`; the `kiorly-clinic` snapshot carries the key with `gateSatisfied: false` until evidence, `true` after | F-a, every later step | CODE_READ (gap), fix UNVERIFIED |
| G2 | kiorly-marketplace (or provider-services, whichever serves the TEST snapshot) | pin bump to the G1 release plus an additive migration seeding the `FlagDefinition` and `LaunchGate` rows; Deploy to kx-test | spec: the served Clinic snapshot includes the key, launch-locked, gate unsatisfied; migration is additive only | F-a | CODE_READ (seed-by-migration rule), TEST origin UNVERIFIED |
| G3 | kiorly-contracts, then Clinic | key missing from the contracts `FLAG_CATALOGUE` (`PENDING_CONTRACT_FLAG_KEYS`); with no snapshot, `CATALOGUE_CODE_DEFAULTS` cannot mark it launch-locked, so contracts-based evaluation diverges from the Clinic resolver | contracts catalogue test for the key (launch-locked); Clinic `ff01` moves the key out of the pending list; E06 parity case for this key | parity of evidence; required by the "use `@kiorly/contracts` for flag evaluation" rule | CODE_READ |
| G4 | kiorly-clinic | TEST can evaluate a key from the snapshot only by making the whole Clinic managed (1.3). Proposed: per-key snapshot authority, e.g. `KIORLY_FLAGS_MANAGED_KEYS` (names only), honoured only when `KIORLY_ENV`/`ENV_TAG` declares a non-production test environment; listed keys use the signed snapshot (absent, unsigned, stale or cold = OFF); every other key keeps today's behaviour | (a) unmanaged TEST, key listed, no snapshot: 403 scope `global`; (b) snapshot `gateSatisfied: false`: OFF; (c) signed snapshot with the gate: ON for A, 403 scope `org` for B with org OFF; (d) all other keys unchanged (inventory counts 132 of 169 equal before and after); (e) `production`, `pilot`, undeclared: variable ignored, key OFF; (f) tampered snapshot ignored; (g) the variable alone never opens anything | A3, step 3 onward | CODE_READ (gap), design PROPOSAL; unnecessary only if step 0 proves the Clinic TEST is already managed with a working snapshot (UNVERIFIED) |
| G5 | kiorly-clinic | no TEST-only DIRECT_SITE issuer: no HTTP route, no seed action, no second synthetic tenant. Proposed additive seed-contract action `fixture.direct-site-synth` (`ensure`, `verify-pre`, `verify-post`, `retire`, `describe`) under the existing db-seed contract: refuses undeclared or production environments, allowlist limited to `[TEST]` tenants, secret held in memory only, `describe` reports active DIRECT_SITE client count and the persisted snapshot version and key state | refused in production env; refused for a non-`[TEST]` tenant; output and logs never contain the secret or client key (grep test); `retire` leaves zero active clients and removes B's org OFF; `verify-*` returns status codes only | steps 1 and 4 to 15 | CODE_READ (gap); the transport that runs it on TEST (seed Lambda invoked by the CI deploy role, or a one-shot job in the host release) is UNVERIFIED: choose the one that needs no IAM or secret change, otherwise it becomes a founder item |
| G6 | kiorly-clinic | false green in `scripts/business-only/journey/aws-test-journey.sh` S11: an unsigned `GET $BO_DIRECT_BASE_URL/direct/v1/slots` (not a real route; the route is `clinics/:clinicId/slots`) and any `4??` counts as PASS | `aws-test-journey.test.sh`: 401, 403 and 404 answers give S11 FAIL; PASS only for the signed P1 to P4 sequence plus the N0/N1 403 shapes | C1 closure evidence quality | CODE_READ |

Non-blocking doc correction: `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` section 2.3 calls the flag "MFA-gated"; by `isMfaGatedFlag` it is not; the MFA requirement comes from the gate-recording route. **CODE_READ**

Suggested order: G1, then G3 and G2, G6 and G5 in parallel, G4 last (needs G2 deployed). Then step 0 on TEST, independent security review of the synthetic client design (the gate's own requirement), F-a, steps 3 to 15, F-b.

## 6. Decisions requested from the coordinator before phase 2

1. Confirm that a TEST-only gate record (environment-scoped, one flag) with the DIRECT_SITE allowlist as the tenant boundary is not a "global override of launch-locked flags" under V22.5-D9 S11.
2. Confirm G4 (per-key snapshot authority on declared test environments) rather than switching the Clinic TEST to managed.
3. Fold F-a and F-b (and F-c only if needed) into F3 / FOUNDER-MFA-SESSION-1.
4. Whether the gate is revoked straight after the run or kept for the C1 closure run.
