# Admin Control Center contract seams (phase A1)

Date: 27 Dec 2026. Owner: claude-coordinator (programme), Claude A1 (this document). Programme: `_docs/separation/ADMIN_CONTROL_CENTER_SEPARATION_PROGRAMME_2026-12-27.md`, phase A1. Status: `DESIGN` (documents and a test specification only; no product code, no migration, no flag, no gate, no deploy, no data touched). The independent private local-only product is out of scope and not named.

Evidence labels used: `CODE-READ` (taken from the A0 inventory, which itself cites file and line), `MEASURED` (a count produced by the inventory generator), `PROPOSAL` (a design choice made here), `UNVERIFIED` (not observable from the inputs). Nothing here is `BUILT`, `FIXTURE_TESTED` or `DEPLOYED`. Contract names, versions and rule ids below are `PROPOSAL`: they become real only when the contract PR that adds them merges.

Inputs read: programme file; `ADMIN_RUNTIME_AND_EDGE_DESIGN_2026-12-27.md` (revision 2, on `origin/main` `e58b02b7`); `G06_ADMIN_502_ROOT_CAUSE_2026-12-27.md`; the founder-addendum STEER (mailbox `20261226T2342Z`); the A0 inventory (`.md` and `.json`) at PR 788 head `b6ce9048` (PR still open: every count below is the inventory's and moves with it; the inventory's marketplace input is `44fce9a2`, platform package ref `75e4728b`). I did not re-read the Marketplace or platform source: each `CODE-READ` below is inherited from the inventory and each exact name list marked `UNVERIFIED` must be re-read at the start of its batch.

## 0. Summary

| Item | Result |
| --- | --- |
| Seams defined | 45 (family I 8, II 4, III 5, IV 3, V 9, VI 6, VII 4, VIII 3 events, 3 workers); six of them are library contracts shared by several seams (L1 `SF-04`, L2 `SM-02`, L3 `SM-03`, L4 `SM-04`, L5 `SM-05`, L6 `SM-06`) |
| Admin-owned models covered | 35 of 35 (section 4), each with a seam, a batch or an explicit hold |
| Fitness rules | 11 (`AFR-01` to `AFR-11`), each with a negative fixture description (section 6) |
| Batches | A2 (contracts and frontend), A3a (cut the Marketplace to Admin edges, Admin runtime), A3b (Admin to owner edges), A4-1 to A4-4 (data), one HELD item (`ControlCenterJitGrant` enforcement) |
| Exit criterion of A1 | Every in-process edge, handle and table access between Admin and any other owner in the inventory `ownerGraph` has a named replacement seam, a failure mode and a rule that forbids the original. The graph has 0 uncovered edges in section 3 (checked by the table of section 3.9) |
| Open class D to G questions | 4, none blocks A2 (section 8) |
| Corrections to the inventory plan found while writing this | 4 (section 7.4) |

Principle that decides every row: Admin is a management plane. It orchestrates, owners execute and authorise. So (1) Admin never copies an owner's authoritative record, it holds a projection that carries source, version, freshness and completeness; (2) no owner ever calls Admin on a request path (Admin may publish events and published read tables, owners never wait for Admin); (3) a command from Admin to an owner is idempotent, owner-authorised, owner-audited and acknowledged by the owner before Admin shows it as applied; (4) a missing answer is `unavailable`, `stale` or `unknown`, never `0`, never `OK`.

## 1. Seam conventions (apply to every seam in sections 3 and 4)

### 1.1 Seam kinds and where the contract lives

| Kind | Meaning | Contract home (PROPOSAL) | Runtime piece |
| --- | --- | --- | --- |
| `Q` query | Synchronous read, idempotent, cacheable by the caller as a projection | `kiorly-contracts` module `admin/<owner>-read` (request, response, error schemas, OpenAPI fragment, `schemaVersion`) | generated client in `kiorly-backend-components` (BC) `clients/<owner>` |
| `C` command | State change requested by Admin, executed and authorised by the owner | same module, plus `approvalRef` schema | BC client plus Admin outbox row (section 1.4) |
| `E` event | Fact published by an owner, consumed into a consumer-owned read table | `kiorly-contracts` `events/<name>` on the existing `KiorlyEventEnvelope` (`apps/api/openapi/events/envelope.schema.json`) | BC outbox on the producer, BC inbox plus de-dup on the consumer |
| `L` library | Pure code (no I/O, no clock, no table) that two owners both need | `kiorly-contracts` (pure TypeScript, tested there) or, when it needs Nest providers, BC | imported by version, never copied |
| `R` route move | An admin-facing route that belongs to another owner but is hosted in the Marketplace process today | the owner's own repository and OpenAPI, edge map in A5 | none in Admin |

Contract names read `kc:<module>@<major>` (a module of `kiorly-contracts`) or `bc:<Port>@<major>` (a port of `kiorly-backend-components`). The package minor that ships a module is assigned when its PR merges; every module is an additive minor of the current `kiorly-contracts` line (vendored `2.24.0` at `origin/main`) and the BC line pinned in Marketplace `libs.lock.json` (UNVERIFIED current value, mailbox mentions 0.50.0). A breaking change is a new module major plus a migration note in the mailbox. N and N-1 are both served by an owner for one release train (F-series skew drill).

### 1.2 Envelope and signing (events and commands)

- Events use the existing `KiorlyEventEnvelope` body `{eventId, type, aggregateType, aggregateId, target, occurredAt, data}`. The body is not extended (the envelope schema fixes it). Version rides in `data.schemaVersion` (integer, the module major) and in the type name suffix only for a breaking split (`cms.content.published` stays, a v2 would be `cms.content.published.v2`). `eventId` is the producer outbox row id and is the de-dup key (at-least-once, consumers de-duplicate).
- Signature: transport header `X-Kiorly-Signature: kid=<key id>;alg=<alg>;ts=<epoch ms>;sig=<base64url>` over the canonical JSON of the body plus `ts`. Two key ids are valid at once during rotation. A consumer rejects a missing, unknown-kid, bad or out-of-window signature with `401` and writes nothing. Window and algorithm are set by the Passport or platform key policy (UNVERIFIED which signer the existing outbox delivery uses; reuse it, do not invent a second signer). No secret value appears in any document.
- Commands and queries use a service credential (audience = the owner service, subject = `admin`), plus the end user's subject carried as `actor` claims for audit. The owner re-authorises the command against its own policy; Admin's own role check is a convenience, never the authority. Commands that Admin approved through a governed action carry `approvalRef = {governedActionId, approverSubs[], decidedAt, hash}` which the owner records in its own domain audit.
- Idempotency: every `C` carries `Idempotency-Key` (a UUID minted when the Admin outbox row is created, stable across retries). The owner stores `(caller, route, key) -> response` for at least the longest retry horizon of the caller. Same key with a different body answers `422 IDEMPOTENCY_CONFLICT`. Every `E` is idempotent on `eventId`.

### 1.3 Projection vocabulary (`kc:admin-projection@1`, seam L1)

Every Admin read of another owner's data returns `Projection<T> = {state, value?, source, sourceVersion, observedAt, ageSeconds, completeness, reason?}` where `state` is exactly one of `ok`, `zero`, `unknown`, `unavailable`, `partial`, `stale`, `unauthorized`. `zero` is only ever produced when the owner answered "none". A transport failure is `unavailable`, an owner `401/403` is `unauthorized`, a cached value older than its budget is `stale`, an owner answer with a failed sub-check is `partial`. The type is seeded by the dependency report of the runtime design (section 3.3) and is written once in `kiorly-contracts`. The SPA renders every state distinctly; no tile renders `unavailable` as `0`.

### 1.4 Failure vocabulary (what the caller does when the callee is down)

| Code | Caller behaviour |
| --- | --- |
| `DEGRADE_STALE` | serve the last good projection with `state: stale` and its age; never beyond the per-seam age budget, then `unavailable` |
| `DEGRADE_UNAVAILABLE` | answer the typed `unavailable` projection or error (`503 UPSTREAM_UNAVAILABLE`, `owner: <name>`), no fallback value |
| `FAIL_CLOSED` | deny the operation and say why (used for authorisation, safety and money) |
| `QUEUE_RETRY` | the command is committed to the caller's outbox in the same local transaction as the intent, delivered at least once with backoff and jitter, visible as `PENDING`; Admin shows `APPLIED` only after the owner acknowledgement; an ambiguous outcome (timeout after send) becomes `UNKNOWN` and is resolved by a query on the idempotency key, never by blind re-execution of a non-idempotent step |
| `SKIP` | optional enrichment only; the main answer is complete without it and says so (`partial`) |

Defaults, `PROPOSAL`, tuned by the F-series drills: query timeout 2 s with one retry with jitter; command timeout 5 s, delivery by outbox; circuit opens after 5 failures in 30 s and probes with one request per 10 s; the dependency report (runtime design section 3.3) is the only place a peer's health appears and never turns Admin `ready` red.

## 2. The three families of coupling and their order of attack

| Order | Family | Measured size | Why this order |
| --- | --- | --- | --- |
| 1 | Marketplace to Admin in-process imports (34 statements: 3 composition mounts, 2 inventory-zone, 29 domain imports; 22 of them in `growth-ops`) and the Admin to Marketplace ports (6 injections) that form the only prohibited synchronous cycle (`ownerGraph.prohibitedSynchronousCycles`) | 34 + 6 | Cuts the cycle first: until it is cut, Admin cannot be released or rolled back alone (G06 root cause). Needs contracts only, no data move |
| 2 | Admin to every other owner (Passport 32 edges, Pay 17, Platform 67, Provider 6, Product 10, Marketplace 6) | 138 edges plus the SPA's 522 endpoints | Reads first, commands second; the audit and outbox seams are prerequisites for data moves |
| 3 | Shared code and other owners that read Admin tables (`jwt-auth.guard` reads `ControlCenterJitGrant`, platform content-i18n reads CMS tables, control-plane actor-directory reads `InternalStaffMember`, public-site reads CMS and DAM tables, patient service deletes `DashboardLayout` rows) | 5 reverse table accesses | These block table moves, not process moves |

## 3. Seam catalogue by coupling family

Reading guide: each family has a shape table (what is replaced, the contract, direction) and a behaviour table (failure mode, rule, batch, dependencies). `AFR-n` rules are defined in section 6. `Bx` is the batch of section 5.

### 3.1 Family I: Marketplace imports Admin (34 statements, direction Admin to nobody)

Target direction after the cut: no Marketplace code imports anything from the Admin package surface; Marketplace reads Admin facts only from tables it owns and Admin fills by event, and Admin reads Marketplace only by `Q` or `C`.

| Seam | Replaces (CODE-READ via the inventory `inboundToAdmin`) | Contract (PROPOSAL) | Shape and direction |
| --- | --- | --- | --- |
| `SM-01` composition mounts | `app.module.ts:25,30,87` mount `OpsModule`, `OpsSafetyConsolePresenceModule`, `EnterpriseOpsModule` into the Marketplace process | none (deletion) plus the Admin runtime of the runtime design (E1 to E5) and the edge map of A5 | Admin serves its 171 routes from its own process; Marketplace boots without the three modules. The purpose of `OpsSafetyConsolePresenceModule` is `UNVERIFIED`: read it first; if Marketplace needs its function, split it into an Admin-owned write plus a Marketplace read table filled by event, never a call |
| `SM-02` inventory zone | `ops/inventory-zone.ts` imports `assertDomainCoverage`, `AdminOperationRecord`, `CONTROL_CENTER_EMERGENCY_GATES`, `EmergencyGate` | `kc:admin-route-registry@1` (L2): the record type, the coverage assertion and the emergency-gate catalogue as read-only constants | Pure. Each owner declares its own admin operations and the shared assertion checks coverage against the registry. The gate catalogue is owned by the control-plane owner (Platform) and Admin consumes it from the same module |
| `SM-03` market and resource scope helpers | `resolveResourceMarkets`, `RESOURCE_PRODUCT` (used by `leads`, `passport-scale`, `passport-v2-g6` x2, `growth-ops`), `allowedMarketsForRoles`, `deploymentSupportedMarkets`, `csScopeFor`, `csOrgRowInScope`, `assertRowMarketInScope` | `kc:market-scope@1` (L3, pure) | Pure functions plus constants; both owners import by version. Roles used here come from `kc:admin-authz@1` (SF-02) |
| `SM-04` activity-policy rules | `ACTIVITY_POLICY_READ_ROLES`, `ACTIVITY_POLICY_WRITE_ROLES`, `AUTHORIZED_MARKER`, `PROPOSED_DEFAULT_MARKER`, `activityPolicyDenial`, `classifyActivityBucket`, `proposedDefaultPolicyPayload`, `signalInputFromActivityPort`, `validateThresholds`, `ActivityPolicyThresholds` | `kc:activity-policy@1` (L4, pure) | Class A decision recorded here: activity policy is Marketplace-owned (its controller, service and scope files live in Marketplace `growth-ops`); the pure rules move to `kiorly-contracts` so Admin and Marketplace import the same code, and the role sets come from `kc:admin-authz@1` |
| `SM-05` export artifacts | `leads.service` imports `buildExportAuditMetadata`, `getExportArtifact`, `issueExportDownloadToken`, `putExportArtifact`, `verifyExportDownloadToken` | `bc:ExportArtifactPort@1` (L5): artifact store plus HMAC download token, a shared library port, not an Admin function | Admin keeps `ControlCenterExportRequest` as its request and status record; the artifact bytes and tokens belong to the library port that Marketplace leads and Admin both use. Token verification is local (no call) |
| `SM-06` DAM public delivery rules | `public-site` imports `damPublicImageSrcAllowed`, `damPublicDeliveryEligible`, `damResolvePublicDeliveryUrl` | `kc:cms-delivery-rules@1` (L6, pure) plus events `cms.asset.published` and `cms.asset.revoked` (seam `SE-02`) | The pure eligibility rule is imported by the consumer as a defensive re-check; the authoritative decision is made by Admin at projection time (only CLEAN and published assets are projected) |
| `SM-07` customer-success and Product read types used by `growth-ops` | `ControlCenterCustomerSuccessService`, `ProductPartnerReadClient`, `pickOrgSubscriptionProjection`, `partnerKindForVertical`, `ProductBillingKind`, `BillingSubscriptionProjection`, `BillingSubscriptionStatus`, `CsOrgFacts`, `ACTIVITY_SIGNAL_PORT`, `ACTIVITY_POLICY_PORT`, `ActivitySignalPort`, `ActivitySignalAvailability` | Product-owned `kc:product-partner-read@1` (seam `SV-04`), Passport-owned `kc:passport-activity-signal@1` (seam `SP-03`), Marketplace-owned activity-policy port inside Marketplace | Class A decision: Marketplace evaluates activity policy against signals it fetches itself from the two owners that own them (Passport activity signal, Product billing projection) through their contracts. Marketplace never calls Admin's customer-success service. Where a Marketplace screen needs a customer-success fact (`CsOrgFacts`), the fact is a Marketplace read table filled by an Admin event `admin.customer-success.facts.changed` (`SE-03`), or the screen stays an Admin screen (the Admin SPA already calls Marketplace routes directly). Which of the two per call site is decided by reading the 22 `growth-ops` import sites at the start of A3a (`UNVERIFIED`; each name above maps to exactly one of: pure helper (`SM-03/04`), owner client (`SV-04/SP-03`), customer-success fact (`SE-03`)) |
| `SM-08` DI module import | `growth-ops.module.ts` imports `OpsModule` so Nest can inject the Admin services | none (deletion) | Follows `SM-07`; the module imports nothing from Admin once the names above are re-homed |

| Seam | Failure mode | Rule that forbids the old import | Batch and dependencies |
| --- | --- | --- | --- |
| `SM-01` | Marketplace down: Admin routes keep answering (that is the A3a goal). Admin down: Marketplace routes unaffected; Admin paths answer the typed `503 UPSTREAM_UNAVAILABLE owner: admin` at the edge | `AFR-01` (no import of the Admin surface), `AFR-06` (no cycle) | A3a; needs the runtime design E1 to E4 |
| `SM-02` | Build-time only | `AFR-01` | A2; none |
| `SM-03` | None (pure) | `AFR-01` | A2; needs `kc:admin-authz@1` for the role names |
| `SM-04` | None (pure); the policy data stays in Marketplace | `AFR-01` | A2 contract, A3a cut; needs `SM-03` |
| `SM-05` | Store down: the export request fails with `503`, no partial artifact is issued; a token is verified locally so a download link keeps working while the store is up | `AFR-01`, `AFR-04` | A3a; needs the BC port release |
| `SM-06` | Admin down: public site keeps serving the last projected assets from its own table; a revoke event not yet delivered is the only window and the consumer table has a `maxAge` after which it treats the asset as withdrawn (`FAIL_CLOSED` for images) | `AFR-01`, `AFR-10` | A2 rule, A4-2 events (it cannot be active before `SE-02`) |
| `SM-07` | Owner down: the Marketplace screen shows `unavailable` for that panel; activity-policy evaluation fails closed (no bucket is changed, no notification is sent) | `AFR-01`, `AFR-06`, `AFR-04` | A3a; needs `SM-03`, `SM-04`, `SV-04`, `SP-03`, `SE-03` |
| `SM-08` | none | `AFR-01` | A3a; last step of the family |

### 3.2 Family II: Admin injects Marketplace-owned ports (6 injections, 7 routes of the `OpsController` facade)

| Seam | Replaces (CODE-READ) | Contract (PROPOSAL) | Shape and direction |
| --- | --- | --- | --- |
| `SO-01` provider acquisition and provider 360 reads | `ProviderAcquisitionReadPort`, `ActivityPolicyPort` in `control-center-provider-360.service.ts` | Marketplace-owned `kc:marketplace-admin-read@1` (Q): `GET provider-acquisition/{providerId}`, `GET activity-policy` | Admin to Marketplace, signed service call, returns `Projection`; Marketplace publishes the routes in its own OpenAPI |
| `SO-02` marketplace-owned access for customer success and exception lifecycle | `MarketplaceOwnedAccess` in `control-center-customer-success.service.ts` and `control-center-exception-lifecycle.service.ts` | same module: reads (`provider-followup`, `listing-status`) as `Q`, and `C` `marketplace.exception.apply-action` for the exception lifecycle | The exact shape of `MarketplaceOwnedAccess` is `UNVERIFIED`: decompose it at the start of A3b into reads and commands. Rule: a command that resolves a Marketplace-side exception is executed by Marketplace; Admin records its own exception record and only marks it resolved after the Marketplace acknowledgement |
| `SO-03` catalogue and trust ports of the `OpsController` facade | `OpsCatalogPort`, `OpsTrustPort` (the 7 Marketplace routes inside the 21-route facade) | route move (`R`) to Marketplace; read model, if the Admin SPA needs one, through `SO-01` | The facade is dissolved by owner: Marketplace 7, Provider 5, Product 1, Platform 8. Each route follows its owner; Admin keeps none of them |
| `SO-04` Admin to Marketplace SPA calls | 376 call sites (229 Marketplace endpoints) | `R` plus SF-01 | The SPA calls the owner directly through the edge map with the user's token; Admin backend is not in the path |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SO-01` | `DEGRADE_STALE` up to 15 min age budget (PROPOSAL), then `unavailable`; never an invented activity bucket | `AFR-01`, `AFR-02`, `AFR-04` | A3b; needs `L1`, Marketplace publishes the module (REQUEST to the Marketplace owner) |
| `SO-02` | Reads as `SO-01`. Commands `QUEUE_RETRY`; the exception stays `OPEN` with `PENDING_OWNER_ACTION`, never auto-resolved | `AFR-01`, `AFR-04`, `AFR-09` | A3b; needs `SL-01` (audit) and the outbox library |
| `SO-03` | Route is served by its owner only; Admin down has no effect on it | `AFR-07` (SPA endpoint must be in the owner's classified map) | A3b (route move), A5 (edge) |
| `SO-04` | Marketplace down: the SPA panel shows `unavailable owner: marketplace` from the edge typed 503, not a bare 502 | `AFR-07` | A2 (client regeneration), A5 |

### 3.3 Family III: Admin to Passport (32 edges: 17 table reads, 7 imports, 4 injections, 4 signed clients)

| Seam | Replaces (CODE-READ) | Contract (PROPOSAL) | Shape and direction |
| --- | --- | --- | --- |
| `SP-01` organisation registry | `OrganizationRegistryService` injected and `organization-registry-public` imported (7 imports, enterprise-ops module, service, appliers, governed-action) | Passport-owned `kc:passport-org-registry@1`: `Q` lookup and list, `C` `org.apply-governed-change` | Admin to Passport. Passport authorises and writes; Admin's `ControlCenterGovernedAction` is the approval workflow and the evidence is `approvalRef` |
| `SP-02` session control | `AuthSessionService` injected in seat-assignment apply, internal dashboards, enterprise appliers; direct reads of `AuthSession` | Passport-owned `kc:passport-session@1`: `C` `session.revoke` (idempotent on a `revokeRequestId`), `Q` `session.list` masked (subject, device class, last seen; no token material) | Admin to Passport. Session revocation is a security action |
| `SP-03` existing signed clients | `PassportMaprReader`, `PassportIdpControlPlaneClient`, `PassportActivityClient`, `ActivitySignalPort` (4 signed-http-client edges) | Passport-owned `kc:passport-mapr-read@1`, `kc:passport-idp-control-plane@1`, `kc:passport-activity-signal@1` | These already speak HTTP; the seam only moves the client and schema out of the Admin package into the owner's contract (written once, imported by Admin and Marketplace) |
| `SP-04` masked patient and identity reads | direct table reads of `PatientProfile`, `AuthSession`, `IdentityCredential` (17 reads in 4 files: patient-account-lookup, enterprise appliers, patient admin, business calendar) | Passport-owned `kc:passport-account-lookup@1`: `Q` masked lookup by operator-supplied key, field set fixed by the contract, every call writes the owner's access audit | Admin to Passport. Admin stores nothing returned (no cache, no projection table) |
| `SP-05` JIT grant enforcement | `jwt-auth.guard.ts:93,99` reads `ControlCenterJitGrant` on every request (shared library reads an Admin table) | Passport-owned grant contract `kc:passport-grant@1` (request, approve, revoke events from Admin; enforceable grant in Passport) | HELD: moving enforcement is a privileged-access change (class G, section 8, question Q1). Until then the read is a recorded temporary compatibility with an exact, shrinking baseline entry in `AFR-03` |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SP-01` | Reads: `unavailable`. Governed change: `QUEUE_RETRY`, `PENDING`, applied only on acknowledgement | `AFR-01`, `AFR-02`, `AFR-04`, `AFR-09` | A3b; needs Passport to publish the module (REQUEST), `SL-01` |
| `SP-02` | Revoke is `FAIL_CLOSED` in the sense that the seat or grant is not shown as revoked until Passport acknowledges: retried with backoff, a visible `PENDING` badge, an Admin alert when the pending age passes its budget (PROPOSAL 5 min). Offboarding is never completed in Admin on a failed revoke | `AFR-01`, `AFR-02`, `AFR-04`, `AFR-09` | A3b; needs Passport module |
| `SP-03` | Seat apply: reads `unavailable` stops the apply run (no partial projection); the run resumes on the next tick; reconcile job (SW-01) re-derives | `AFR-04` | A2 (move client definitions), A3b (wire) |
| `SP-04` | `DEGRADE_UNAVAILABLE`, no stale fallback (patient data is never cached in Admin); the operator sees `Passport unavailable` and the case stays open | `AFR-02`, `AFR-04` | A3b; needs the specialist privacy review (Q2, class F) before the contract ships, because it carries person data across a service boundary |
| `SP-05` | Unchanged (shared guard, same process) | `AFR-03` baseline entry only | HELD; not in A4-1 |

### 3.4 Family IV: Admin to Pay (17 edges: 14 table reads, 2 imports, 1 injection) and 112 Pay admin routes

| Seam | Replaces | Contract | Shape and direction |
| --- | --- | --- | --- |
| `SY-01` payment and commission reads | direct reads of `PaymentIntent` (patient-account-lookup, patient admin), `MarketplaceCommissionAccrual` (revenue feed), `CommissionClaim` (executive dashboard) | Pay-owned `kc:pay-admin-read@1`: `Q` `payment-intents/by-account` masked, `Q` `commission/summary` (counts and totals with `asOf`, currency, rate-table version), `Q` `revenue/summary` | Admin to Pay. Money amounts are integers in minor units with currency; the response carries `sourceVersion` and `completeness` |
| `SY-02` pay calls in the facade | `PayService` injected in `OpsController` | `R`: the Pay-owned admin routes (112 admin-facing routes) live in Pay; the facade routes that used `PayService` follow | No Admin code calls Pay in process |
| `SY-03` commission math | `commission-math-public` imported by `control-center-commercial-sim.ts` | `kc:commission-math@1` (L, pure, owned by Pay) | Pure; the simulator imports the same math Pay uses and carries its version in the simulation output so a rate-table change is visible |
| (data) `CommissionClaim`, `MarketplaceCommissionAccrual` | stay with Pay forever (class B, section 4a of the inventory) | never in `kiorly_admin` | `ControlCenterRevenueSnapshot` in Admin is a labelled projection of `SY-01`, never ledger truth |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SY-01` | Executive dashboard tile: `DEGRADE_STALE` from the last `ControlCenterRevenueSnapshot` with its age, then `unavailable`; no money figure is ever rendered as `0` on failure. Account lookup: `DEGRADE_UNAVAILABLE` | `AFR-02`, `AFR-04`, `AFR-08` | A3b; Pay owner publishes the module (REQUEST); the Pay data-ownership map entry for the commission family is a Pay-owner action (inventory section 4a, open for the Pay owner) |
| `SY-02` | Pay down: only Pay screens fail, with the typed owner error | `AFR-07` | A3b |
| `SY-03` | None (pure) | `AFR-01` | A2 |

### 3.5 Family V: Admin to Platform (67 edges) and Platform shared code to Admin tables

| Seam | Replaces (CODE-READ) | Contract (PROPOSAL) | Shape and direction |
| --- | --- | --- | --- |
| `SL-01` audit append | direct writes of `AuditLog` from 24 admin files (27 platform files write it in total) | Platform-owned `bc:AuditAppendPort@1` (`C`): `append({auditKey, actor, action, target, requestId, approvalRef?, at, before?, after?})` returning the chain position | Admin to Platform. The chain (`AuditLog`, `AuditChainCheckpoint`) stays Platform-owned and ordered by the owner |
| `SL-02` outbox and event backlog | Admin writes `OutboxEvent` directly (JIT, seat revocation); enterprise-ops reads `OutboxEvent`; `jwt-auth.guard` writes it (shared) | Admin gets its own outbox through the BC outbox library (CONTRACT_REQUIRED in the inventory); backlog view is `Q` `platform.event-backlog@1` | Own table per owner, same library; no owner writes another owner's outbox |
| `SL-03` flags and control plane | `FlagsService` (6 Admin files), `control-plane-public` imports | Platform-owned `kc:control-plane-flags@1`: `Q` signed flag snapshot (id, issuedAt, signed), `C` flag-change request (idempotent, returns the owner's approval state) | Admin reads the snapshot like Marketplace does; it never applies a flag locally. MFA-gated and launch-locked flags are enforced by the control plane exactly as today (unchanged, founder-only) |
| `SL-04` reliability and sanctions | `ReliabilityService` injected, reads of `AccountSanction`, `ConductReport` | Platform-owned `kc:reliability-admin@1`: `Q` conduct reports (masked), `C` `sanction.apply` and `sanction.lift` idempotent on `sanctionRequestId` | Admin to Platform |
| `SL-05` messaging and engagement | `MessagingHub`, `EngagementService` injected in the facade | Platform-owned `kc:messaging-enqueue@1` (`C`): single communication layer, `enqueue({idempotencyKey, template, recipientRef, ...})` | Admin to Platform; the template and recipient resolution stay in the layer |
| `SL-06` commercial management handles | `ServiceHandles` `SVC.sitePlans`, `planPriceProposals`, `productPlans`, `offers`, `planInputs`, `commercial` (29 routes, class `TEMPORARY_COMPATIBILITY`) and `SVC.partnerOnboarding` | `R`: the owner of each handle serves its own admin routes. The owner of three handles is `UNVERIFIED` (commerce kernel assumed): owner resolution is step 0 of this seam | Admin keeps no commercial-management code. If the owner is the commerce kernel, the 29 routes move there |
| `SL-07` reverse: actor directory | platform `control-plane/actor-directory.service.ts` reads `InternalStaffMember` | Admin-owned `kc:admin-actor-directory@1` (`Q`, signed, versioned snapshot) | Platform to Admin, one of the very few owner-to-Admin calls; it is a read of a signed snapshot that the control plane caches, so it is not a request-path dependency |
| `SL-08` reverse: content i18n reads CMS | `content-i18n.service.ts:98,100` reads `CmsContentDocument` and `CmsContentVersion` | the CMS event and consumer table (`SE-02`) | Platform reads its own consumer copy |
| `SL-09` reverse: patient layouts | `patient.service.ts:259` deletes `DashboardLayout` rows by `sub` (mixed table) | table split by audience (section 4), erase filter by key prefix as an interim fix | Patient owner uses its own table after the split |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SL-01` | Fail-closed on privileged writes: the audit row is written to Admin's outbox in the same local transaction as the mutation, so the mutation cannot commit without it; delivery is at-least-once, de-duplicated on `auditKey`; while Platform is down the chain lags but nothing is lost, and the lag is visible in `admin/runtime/status`. This is the prerequisite for every table move (a cross-database transaction with `AuditLog` is impossible after the split) | `AFR-02` (no `auditLog` delegate in Admin), `AFR-09` | A3b-1 (first seam of A3b); needs the BC port and Platform consumer. Risk 3 (audit integrity): independent review required |
| `SL-02` | Own outbox never blocks a request; delivery retried; backlog view `unavailable` degrades to a labelled tile | `AFR-02`, `AFR-05` | A3b-1; needs the BC library |
| `SL-03` | Snapshot cache with `DEGRADE_STALE`; cold snapshot means catalogue defaults, unknown keys closed (runtime design AD-4); change requests `FAIL_CLOSED` when the control plane is unreachable | `AFR-01`, `AFR-04` | A3b-2; needs the AD-4 measurement of the runtime design (P11). Anything that would move flag writes of MFA-gated or launch-locked flags is class G and not done |
| `SL-04` | Apply and lift `QUEUE_RETRY` with `PENDING`; reads `unavailable` | `AFR-01`, `AFR-02`, `AFR-04`, `AFR-09` | A3b-2 |
| `SL-05` | `QUEUE_RETRY`; a safety-relevant operator notice (for example a suspension) shows `NOT SENT` until acknowledged | `AFR-04` | A3b-2 |
| `SL-06` | Owner down: only those screens fail, typed owner error | `AFR-07` | A3b-3 after owner resolution |
| `SL-07` | Control plane keeps the last signed snapshot (age budget 24 h PROPOSAL, a runtime parameter not a gate); beyond it, flag-change authorisation fails closed. Unknown actor fails closed | `AFR-03` (baseline entry removed when this lands) | A4-3 (table move); needs `kc:admin-actor-directory@1` |
| `SL-08` | Consumer table read; Admin down changes nothing for content-i18n | `AFR-03`, `AFR-10` | A4-2 |
| `SL-09` | Patient owner only | `AFR-03` | A4-4 |

### 3.6 Family VI: Admin to Provider and Product (16 edges)

| Seam | Replaces | Contract | Shape and direction |
| --- | --- | --- | --- |
| `SV-01` safety alert summary | direct reads of `SafetyAlert` in `executive-dashboard`, `internal-dashboards`, `ops-queue-board` (writer not found in scanned source, `UNVERIFIED`) | Provider-owned `kc:provider-safety-read@1` (`Q`): counts by severity and age band with `asOf` and `completeness` | Admin to Provider |
| `SV-02` bookings port | `OpsBookingsPort` in the facade | `R` (Provider routes follow their owner) plus `Q` `kc:provider-admin-read@1` for any dashboard figure | Admin to Provider |
| `SV-03` partner onboarding apply | `SVC.partnerOnboarding` in `enterprise-appliers` | Provider-owned `kc:provider-onboarding-admin@1` (`C`, idempotent on `governedActionId`) | Admin to Provider; Provider authorises |
| `SV-04` Product partner read client | `ProductPartnerReadClient` (9 signed-http edges: billing, business calendar, customer success, executive dashboard, provider 360) | Product-owned `kc:product-partner-read@1` (client and schema owned by Product, imported by Admin and Marketplace) | Admin (and Marketplace, `SM-07`) to Product |
| `SV-05` Migration Hub client | `MigrationHubClient` (business calendar, provider 360) | Product-owned `kc:migration-hub-read@1` | Admin to Product |
| `SV-06` clinic circuits | `OpsClinicCircuitsPort` in the facade (1 Product route) | `R` | Follows the owner |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SV-01` | Safety counts are never shown as zero on failure: `unavailable` is shown in the alert colour with the age of the last good value (`DEGRADE_STALE` budget 5 min, then `unavailable`). This is clinical-adjacent: the failure behaviour is the mitigation and needs no risk acceptance | `AFR-02`, `AFR-08` | A3b-1 |
| `SV-02`, `SV-06` | owner screens only | `AFR-07` | A3b-3 |
| `SV-03` | `QUEUE_RETRY` with `PENDING` | `AFR-02`, `AFR-04`, `AFR-09` | A3b-2 |
| `SV-04`, `SV-05` | `DEGRADE_STALE` up to 1 h (billing and calendar are not real-time), then `unavailable`; customer-success tasks keep their own stored state | `AFR-04`, `AFR-08` | A2 (contract moves), A3b-1 (wire) |

### 3.7 Family VII: the SPA and shared authorisation (935 call sites over 522 endpoints; 164 routes)

| Seam | Replaces | Contract | Shape |
| --- | --- | --- | --- |
| `SF-01` per-owner contracts and generated clients | one Marketplace-wide OpenAPI (1,723 paths) that the SPA client is generated from (`gen-api.mjs:8`) | each owner publishes `<owner>-admin.openapi.json` in `kiorly-contracts`; the Admin repo pins them under `contracts/consumed/<owner>` and generates one client per owner; Admin's own OpenAPI covers its 171 routes | The SPA calls each owner directly through the edge map. The 16 endpoints with dynamic action segments (UNVERIFIED owner) are resolved into explicit routes before the client is generated |
| `SF-02` authorisation catalogue | route-to-workspace and role tables duplicated in the shared package and the SPA (27 console roles, 3 workspaces, hand-kept drift tests) | `kc:admin-authz@1` (L): roles, permissions, workspace map and route keys, generated once, imported by the Admin API, the BC guard and the SPA | Pure; the guard still enforces (owner authorises); hostnames never grant authority |
| `SF-03` edition and host logic | `apps/ops/src/lib/edition.ts` refuses by host family | none (deletion) | The SPA selects UX by workspace claim, not by host |
| `SF-04` projection rendering | the SPA treats failed reads as empty | `kc:admin-projection@1` (L1) | One component per `state`, shared UI package |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SF-01` | Owner down: per-panel error boundary renders the typed `unavailable owner: <name>`; the shell and other panels keep working | `AFR-07` | A2; needs each owner's `openapi` publication (REQUEST x5) |
| `SF-02` | Build-time; a role missing in the catalogue is denied (`FAIL_CLOSED`) | `AFR-11` | A2 |
| `SF-03` | none | `AFR-07` | A2 |
| `SF-04` | n/a | `AFR-08` | A2 |

### 3.8 Family VIII: workers and events

| Seam | Replaces | Contract | Shape |
| --- | --- | --- | --- |
| `SE-01` Admin-produced events enumerated | `jit.service.ts:63` writes an outbox event with a dynamic type (`${e.type}`); seat apply writes `ControlCenterSeatProjectionRevocation` (`:182`) | `kc:admin-events@1`: `admin.jit-grant.requested`, `admin.jit-grant.approved`, `admin.jit-grant.revoked`, `admin.seat-projection.revoked` as literal types (E) | Admin to Passport (consumer `UNVERIFIED`; the inventory found no consumer in the scanned source) |
| `SE-02` CMS publication | `control-center-cms-publish.job.ts` and publish service with 7 `$transaction` blocks; public-site and content-i18n read CMS tables | `kc:cms-published@1`: events `cms.content.published`, `cms.asset.published`, `cms.asset.revoked`; consumer tables owned by Marketplace public-site and Platform content-i18n | Admin is sole writer; each publish emits one signed event per document or asset; the consumer upserts by `(documentId, version)`, ignores older versions, and `revoke` removes the asset (decision of inventory section 4a) |
| `SE-03` customer-success facts | `ControlCenterCustomerSuccessService` consumed in process by Marketplace | `kc:admin-customer-success@1` event `admin.customer-success.facts.changed` (only if a Marketplace screen needs it, `SM-07`) | Admin to Marketplace consumer table; optional |

| Seam | Failure mode | Rule | Batch and dependencies |
| --- | --- | --- | --- |
| `SE-01` | Producer outbox retries; consumer idempotent; revocation events are the security-relevant ones: the revoke API call (`SP-02`) is authoritative, the event is a notification | `AFR-05` | A3b-2 |
| `SE-02` | Admin down: consumers serve their last copy; revoke older than the consumer `maxAge` hides the asset (fail closed); a missed `published` event only delays visibility. Replay: consumer asks `Q cms.content.since(cursor)` after downtime, the same query serves the initial backfill | `AFR-01`, `AFR-05`, `AFR-10` | A4-2; needs `SM-06`, `SL-08`, and the whole CMS table set moves together (section 7.4) |
| `SE-03` | Consumer keeps last fact with age; absent fact means `unknown`, not `no tasks` | `AFR-05` | A3a (only if needed) |

### 3.9 Cross-check against the inventory owner graph

| Inventory edge (kind, count) | Covered by |
| --- | --- |
| Marketplace to Admin in-process import (29 owner-graph edges, 34 statements) | `SM-01` to `SM-08` |
| Admin to Marketplace in-process injection (6) | `SO-01` to `SO-03` |
| Admin to Passport direct table read (17), import (7), injection (4), signed client (4) | `SP-01` to `SP-04` |
| Admin to Pay direct table read (14), import (2), injection (1) | `SY-01` to `SY-03` |
| Admin to Platform direct table read (18), direct table write (24), import (11), injection (14) | `SL-01` to `SL-06` |
| Admin to Product injection (1), signed client (9) | `SV-04` to `SV-06` |
| Admin to Provider direct table read (3), injection (3) | `SV-01` to `SV-03` |
| Admin to anyone, SPA call sites (376 + 4 + 128 + 92 + 141 + 14) | `SF-01`, `SO-04`, `SY-02`, `SV-02`, `SL-06` |
| Reverse table reads of Admin tables (5) | `SP-05`, `SL-07`, `SL-08`, `SM-06`, `SL-09` |

## 4. The 35 Admin-owned models, one seam each

Decision column: `A4a` = the coordinator decision recorded in inventory section 4a; `none` = no decision needed, Admin is sole writer and has no external reader (CODE-READ: `writerModulesOutsideAdmin` and `readerModulesOutsideAdmin` empty for all rows marked `none`). The `Move` column states when the table may go to the future `kiorly_admin` logical database (expand and contract, additive, owned migration prefix). Common precondition for every row: (a) `SL-01` and `SL-02` landed, because 24 admin files write `AuditLog` and one writes `OutboxEvent` in the same transaction as their own tables today; (b) no Prisma relation or foreign key from the model to a table of another owner (`UNVERIFIED`, scripted check at the start of A4, section 7.2).

| Model | Decision | Replacement seam and what an outsider sees | When Admin or the owner is down | Move |
| --- | --- | --- | --- | --- |
| `CmsContentDocument` | A4a | `SE-02` event into consumer tables; content-i18n and public-site read their own copy | Consumers serve last copy | A4-2 |
| `CmsContentVersion` | A4a | same, append-only history, version in the event | same | A4-2 |
| `CmsDamAsset` | A4a | `SE-02` asset events; only CLEAN and published assets projected; revoke removes; bytes stay on the CDN path | Revoke older than `maxAge` hides asset | A4-2 |
| `CmsDamAssetVersion` | none, but joins CMS | internal to the publish transaction | n/a | A4-2 (correction 7.4-a) |
| `CmsPublishRun` | none, but joins CMS | internal | n/a | A4-2 (correction 7.4-a) |
| `CmsPublishStaging` | A4a | consumer reads its own table filled by event, never a call to Admin | Last copy | A4-2 |
| `ControlCenterAccessReviewCampaign` | none | reads seats through `SP-03` (`kc:passport-mapr-read@1`); Admin owns campaign and decisions | seat read `unavailable`: campaign cannot be started or closed with a gap (`FAIL_CLOSED`) | A4-1 |
| `ControlCenterComplianceItem` | none | Admin-only; owner references by opaque id | none | A4-1 |
| `ControlCenterCostEvent` | none | Admin-only (FinOps); `SL-01` for audit | none | A4-1 |
| `ControlCenterCostLine` | none | same | none | A4-1 |
| `ControlCenterCustomRole` | A4a | Admin owns the workflow; Passport owns the claim; read-only role-definition snapshot `kc:admin-role-definitions@1` (Q, signed, versioned) consumed by Passport and the guard | Consumer fails closed on a missing definition (the role grants nothing) | A4-3 |
| `ControlCenterExceptionEvent` | none | Admin-only; fed by owner exceptions through `SL-03` and `SO-02` reads | none | A4-1 |
| `ControlCenterExceptionRecord` | none | Admin-only; commands to owners through `SO-02` | owner command `PENDING` | A4-1 |
| `ControlCenterExportRequest` | none | `SM-05` (artifact store is a library port, not this table) | store down: request fails `503` | A4-1 |
| `ControlCenterGovernedAction` | none | approval workflow; owners execute through `C` seams with `approvalRef` | owner down: action `PENDING` then `FAILED` after the retry bound, never `APPLIED` | A4-1 after `SL-01` (its appliers audit in the same transaction today) |
| `ControlCenterIncident` | none | Admin-only | none | A4-1 |
| `ControlCenterJitGrant` | A4a, HELD | Admin owns request, approve, revoke workflow; enforceable grant is Passport (`SP-05`); today the shared guard reads this table on every request | unchanged | HELD, not before `SP-05` and founder item Q1 |
| `ControlCenterProductDefect` | none | Admin-only | none | A4-1 |
| `ControlCenterProviderRegistryIndex` | none | Admin-owned index built from `SO-01` reads and Provider registry events; rebuildable | stale index shown with its age | A4-1 |
| `ControlCenterProviderRegistryIndexState` | none | same (cursor and state) | rebuildable | A4-1 |
| `ControlCenterReportShare` | none | Admin-only; shared report body delivered through `SM-05` | n/a | A4-1 |
| `ControlCenterRevenueSnapshot` | none | labelled projection of `SY-01` with `sourceVersion`, not ledger | last snapshot with age | A4-1 |
| `ControlCenterRoleDelegation` | A4a | with `ControlCenterCustomRole`; Passport stays authority for issued claims and expiry | fail closed | A4-3 |
| `ControlCenterSavedReport` | none | Admin-only | none | A4-1 |
| `ControlCenterScheduledReport` | none | Admin-only, run by the reporting worker (`SW-02`) | worker skips and records `skipped: owner unavailable` | A4-1 |
| `ControlCenterSeatAssignment` | A4a | Admin apply worker owns the projection and journal; Passport MAPR (`SP-03`) is truth; reconcile job added (`SW-01`); rebuildable | resume next tick; reconcile re-derives | A4-3 (not batch 1) |
| `ControlCenterSeatAssignmentApplyRun` | none, but joins seat assignment | journal of the apply worker | n/a | A4-3 (correction 7.4-b) |
| `ControlCenterSupportDefectLink` | none, but joins support | links ticket and defect (both Admin) | none | A4-1 with ticket and defect (correction 7.4-c) |
| `ControlCenterSupportTicket` | A4a | Help is an Admin module, both writers are Admin; no external writer | none | A4-1 |
| `ControlCenterTrustSafetyCase` | none | Admin case record; conduct reports by id through `SL-04` masked `Q` | `unavailable` for the linked report | A4-1 |
| `CustomerSuccessLifecycleNote` | none | Admin-only; opaque provider and organisation ids | none | A4-1 |
| `CustomerSuccessTask` | none | Admin-only; facts from `SO-01`, `SV-04`, `SP-03` as projections; optional `SE-03` event | tile shows `stale` or `unavailable` | A4-1 |
| `DashboardLayout` | A4a | console layouts stay in Admin; patient rows stay with the patient owner; erase-by-`sub` filters by key prefix (`SL-09`) | patient owner only | A4-4 (console rows only, after the split) |
| `InternalAccessReview` | none | reads seats through `SP-03`; Admin-only decisions | as campaign | A4-1 |
| `InternalStaffMember` | A4a | Admin owns the roster workflow; Passport stays authority for identity and role claims; offboarding calls `SP-02` and the Passport roster contract; control plane reads `kc:admin-actor-directory@1` (`SL-07`) | snapshot age budget then fail closed | A4-3 |

Never moved or duplicated: the 2 Pay commission models, the 9 Passport, 9 Platform and 1 Provider models the Ops code touches (inventory section 4), the 7 `CONTRACT_REQUIRED` tables (`AuditLog` via `SL-01`, `OutboxEvent` via `SL-02`, `AuthSession` via `SP-02`, `PatientProfile` via `SP-04`, `DataRequest` and `AccountSanction` and `ConductReport` via `SL-04`; `DataRequest` is a Passport-owned privacy table and gets a read in `kc:passport-account-lookup@1` if the console needs it, `UNVERIFIED`).

### 4.1 Workers (2 timers plus one module-init job)

| Seam | Replaces | Behaviour | Failure mode | Batch |
| --- | --- | --- | --- | --- |
| `SW-01` seat apply | runs at module init, injects `AuthSessionService` and `PassportMaprReader` | becomes a worker in the Admin runtime: reads MAPR (`SP-03`), writes session revocations through `SP-02`, journals each run, reconcile job compares projection with MAPR | stops the run on any owner `unavailable`, no partial projection, resumes next tick | A3b-2 |
| `SW-02` reporting job | `control-center-reporting.job.ts` (`setInterval`) | worker reads owners through `Q` seams; outputs through `SM-05` | skips a section with `partial` and says which owner | A3a |
| `SW-03` CMS publish job | `control-center-cms-publish.job.ts` (`setInterval`) | publishes by `SE-02`; one claim per document so two replicas never double-publish (lease row) | stop on failure, retry the document | A4-2 |

## 5. Batches A2 to A4 and their dependencies

```
A2 (contracts + frontend)  ->  A3a (cut the cycle, Admin runtime)  ->  A3b-1 (audit, outbox, reads)
                                                                          |
                                                          A3b-2 (commands to owners) -> A3b-3 (route moves)
                                                                          |
                         A4-1 (24 plain tables + support) -> A4-2 (CMS) -> A4-3 (identity-adjacent) -> A4-4 (DashboardLayout split)
HELD: ControlCenterJitGrant enforcement (needs SP-05 and founder item Q1)
```

| Batch | Seams | Depends on | Exit evidence (measured, no calendar wait) |
| --- | --- | --- | --- |
| A2 contracts and frontend | L1 `kc:admin-projection`, SF-02 `kc:admin-authz`, L2 `SM-02`, L3 `SM-03`, L4 `SM-04`, `SY-03`, L6 `SM-06` rule, SP-03 and SV-04, SV-05 client definitions moved to owner contracts, SF-01 (owner OpenAPI publication REQUESTs and client regeneration), SF-03, SF-04 | this document reviewed; contract PRs in `kiorly-contracts` (additive minors); A0 inventory merged (PR 788) | contract tests green in `kiorly-contracts`; the SPA builds from per-owner clients; byte-equal API responses before and after (no behaviour change); `AFR-07` and `AFR-11` pass with negative fixtures |
| A3a cut the cycle and give Admin a runtime | `SM-01`, `SM-05`, `SM-07`, `SM-08`, `SE-03` (if needed), `SW-02`, Admin runtime E1 to E4 of the runtime design | A2 (`SM-03`, `SM-04`, `SM-06` helpers; `SV-04`, `SP-03` clients); BC release of `bc:ExportArtifactPort`; `SO-01` contract published by Marketplace (a read, so Admin can replace its six injections in the same batch) | `ownerGraph` has zero in-process edges from Marketplace to Admin and zero prohibited cycles; F01 and F02 drills (runtime design section 4) pass with Admin independent; rollback of Admin alone verified |
| A3b-1 audit, outbox and reads | `SL-01`, `SL-02`, `SO-01`, `SV-01`, `SV-04`/`SV-05` wired, `SY-01` reads, `SP-04` | A3a; Platform consumer for audit append; Pay and Provider publish read modules; privacy review Q2 for `SP-04` | zero Admin delegates for `AuditLog` and `OutboxEvent`; zero direct table reads of Pay and Provider tables; `AFR-02` baseline falls by the measured counts |
| A3b-2 commands to owners | `SP-01`, `SP-02`, `SL-03`, `SL-04`, `SL-05`, `SV-03`, `SO-02`, `SE-01`, `SW-01` | A3b-1 (audit and outbox); owner modules; AD-4 measurement for `SL-03` | governed actions reach `APPLIED` only on owner acknowledgement in a fixture; drill with the owner stopped leaves the action `PENDING`, then `APPLIED` once restored, without a duplicate effect |
| A3b-3 route moves | `SO-03`, `SY-02`, `SV-02`, `SV-06`, `SL-06` (after owner resolution) | A3b-2; A5 edge map in parallel | the 930 admin-facing routes of other owners are served by their owners; `OpsController` facade deleted |
| A4-1 data batch 1 | 24 tables without a decision flag minus the CMS and seat-journal members, plus `ControlCenterSupportTicket` and its defect link (22 tables: the 24 unflagged minus `CmsDamAssetVersion`, `CmsPublishRun`, `ControlCenterSeatAssignmentApplyRun`, plus `ControlCenterSupportTicket`; section 4 lists them) | A3b-1 (the audit and outbox seams are the gate: a table cannot leave the shared database while its writers share a transaction with `AuditLog`), the no-foreign-relation check, the placement decision (inventory `views.placementDecision`, `UNVERIFIED`, class A) | Admin process runs with no handle to the shared tables; expand-contract migration verified in a fixture database |
| A4-2 CMS | the 6 CMS tables together, `SE-02`, `SM-06` events, `SL-08`, `SW-03` | `SE-02` contract and consumer tables merged first (consumer before producer); A4-1 not required | public-site and content-i18n read only their own tables; Admin stopped: public site serves; revoke fixture hides the asset |
| A4-3 identity-adjacent | `ControlCenterCustomRole`, `ControlCenterRoleDelegation`, `ControlCenterSeatAssignment`, `ControlCenterSeatAssignmentApplyRun`, `InternalStaffMember`; `SL-07` | `kc:admin-role-definitions@1` snapshot exists and is consumed; `kc:admin-actor-directory@1`; reconcile job live | consumers fail closed on a missing definition in a negative test |
| A4-4 `DashboardLayout` split | console rows to Admin, patient rows stay; `SL-09` | audience split migration in two steps (add the audience column and the prefix filter first) | patient erase touches patient rows only |
| HELD | `ControlCenterJitGrant`, `SP-05` | Passport grant contract; founder item Q1 | not scheduled |

Parallelism: A2 contract work and the Marketplace/Provider/Pay/Passport owner publication REQUESTs run in parallel with each other; A3a Admin runtime work (E1 to E4) can start with A2 because the runtime design needs no contract except `SM-01`; A4-2 can start after A2 without waiting for A3b because the CMS seam is independent of the Admin-to-owner edges.

## 6. Fitness rules (forbid the old edge; negative fixtures are the specification)

These are rule definitions and fixture descriptions, not scanners. Kimi's extended-fitness design (STEER item for Kimi) owns the scanner implementation; the rule ids below are the requirement it must satisfy, the existing R1 to R7 scanners and their baseline counts stay, and no allowlist grows. A negative fixture is a small source tree that MUST make the rule fail; the rule is not accepted without every one of them. Each rule also needs a positive fixture (the legal replacement passes).

| Rule | Forbids | Negative fixtures (each must fail) |
| --- | --- | --- |
| `AFR-01` no import of another owner's internals | Any module outside the Admin surface importing a path of `ops/*`, `enterprise-ops/*`, `help/*` or the Admin repo packages; any Admin module importing another owner's internal path; only `kiorly-contracts` modules and BC client ports are legal cross-owner imports | (1) direct `import {OpsModule}`; (2) deep path `.../ops/control-center-customer-success.service`; (3) a third module that re-exports (`export * from` / `export {X as Y}`) an Admin symbol and Marketplace imports the re-export; (4) dynamic `await import('...ops-growth-public')` and `require`; (5) a tsconfig path alias or a renamed barrel (`ops-public` copied under another name); (6) a type-only import of a service class (legal only from `kiorly-contracts`) |
| `AFR-02` no foreign table access | Admin code reaching any Prisma delegate or raw table that is not an `ADMIN_OWNED` model (handle-based and aliased access included) | (1) `prisma.paymentIntent.findMany`; (2) `prisma['auditLog']`; (3) `const p = this.prisma; p.auditLog.create` (alias); (4) a helper `getDelegate(name)` returning a delegate by string; (5) `$queryRaw` and `Prisma.sql` naming a foreign table; (6) an injected `ServiceHandles` / `SVC.x` foreign handle or a DI token of an owner class that is not a contract port; (7) a delegate received as a function argument from a foreign module |
| `AFR-03` no foreign access to Admin tables (shrinking baseline) | Another owner or the shared library reading or writing an Admin model | (1) `prisma.controlCenterJitGrant` in a shared library file; (2) `cmsContentDocument` read in content-i18n; (3) a new delegate read added anywhere that is not in the exact baseline list; baseline file entries carry a seam id and are deleted by the batch that lands the seam; a count that rises or an entry without a seam id fails |
| `AFR-04` contract-bound calls | Any call to a peer owner that does not go through a client declared in the contract manifest (owner, module, version, failure mode, timeout, retry, idempotency) | (1) raw `fetch`/`axios` to a peer base-URL variable in Admin; (2) a client without a timeout; (3) a `C` client call without `Idempotency-Key`; (4) a client whose failure is mapped to `[]` or `0`; (5) a manifest entry without a failure-mode code from section 1.4; (6) a consumer pinned to a module major that the owner no longer serves (N and N-1 skew test) |
| `AFR-05` literal and registered events | Event types built dynamically or not in `kc:*` event modules; consumers without de-dup on `eventId` | (1) the `${e.type}` pattern of `jit.service.ts:63`; (2) a consumer handler without an inbox write; (3) an event type not in the registry; (4) a consumer that does not verify the signature |
| `AFR-06` no synchronous cycle | The inventory generator (`inventory-ops.mjs --strict`) exits 1 when the owner graph has an edge pair in both directions of kind in-process injection, in-process import, direct table access or handle; zero is the A1 exit target | (1) re-add one Marketplace import of an Admin barrel; (2) a Platform to Admin table read plus the Admin to Platform injection; (3) a cycle through a third owner (A to B to C to A) |
| `AFR-07` SPA endpoint ownership | Every SPA call must resolve to a route in exactly one owner's classified map; no hand-written client; no endpoint without a route | (1) SPA calls a Pay path that is not in the Pay contract; (2) `fetch('/api/v1/admin/...')` outside the generated client; (3) a dynamic action segment that cannot be resolved; (4) an owner client imported from another owner's generated folder |
| `AFR-08` honest projections | A read handler returning data of another owner must return `Projection`; a failure must never map to an empty or zero value | Contract-test double that makes the owner fail, per projection: (1) handler returns `0` or `[]` on error (must fail); (2) a stale value returned without `ageSeconds`; (3) SPA component renders `unavailable` as `0`; (4) money tile without `sourceVersion` |
| `AFR-09` audit and approval in the same transaction | A privileged Admin mutation (governed action apply, session revoke, sanction, role change) must enqueue its audit row in the same local transaction and carry `approvalRef` to the owner | (1) a mutation that commits and then writes audit (must fail); (2) an applier that calls an owner `C` seam without `approvalRef`; (3) a mutation that catches the audit enqueue error and continues |
| `AFR-10` consumer tables only | Marketplace public-site and Platform content-i18n must not call Admin or read Admin tables; they read their consumer tables, which only the event handler writes | (1) public-site code issuing an HTTP call to the Admin host; (2) a second writer to the consumer table outside the handler; (3) a consumer table row without `sourceVersion` |
| `AFR-11` one authorisation catalogue | Route-to-role/workspace tables exist only in `kc:admin-authz@1`; no copy in the SPA or the guard | (1) a role string literal not in the catalogue in a controller decorator; (2) a hand-copied workspace table in the SPA; (3) a route with no catalogue key (must fail closed in a runtime test, not only in the scanner) |

Handle-based and aliased access (`AFR-02` fixtures 3, 4, 6, 7), hidden scheduler and module registration (`AFR-01` 3 to 5, plus a fixture registering an Admin `setInterval` job from a Marketplace module), duplicate writers (`AFR-03` 2, plus two modules writing the same Admin model) and runtime dependency cycles (`AFR-06`) are exactly the cases listed in the STEER for the Kimi lane; this document supplies the Admin-specific fixture content.

## 7. Method, limits and corrections

### 7.1 What this document does not decide or build

- No contract module, port, client, rule or test file is created here. Each contract needs its own PR in `kiorly-contracts` or `kiorly-backend-components` and an owner REQUEST (Marketplace, Pay, Passport, Provider, Product, Platform) because those owners publish their side. The owners' agreement to publish is not assumed.
- Inventory numbers are those of PR 788 head `b6ce9048`; if that PR changes before merge, recount.
- Names whose shape I could not see are `UNVERIFIED` and marked: `MarketplaceOwnedAccess`, `OpsSafetyConsolePresenceModule`, the owner of three commerce handles, the consumer of Admin outbox events, `SafetyAlert` writer, which `growth-ops` name is used where, the existing event signer. Each is the first task of the batch that needs it and is class A.

### 7.2 Scripted preconditions to add before A4 (class A)

1. Relation check: Prisma schema scan proving no relation or foreign key leaves the Admin model set (and none enters it from outside, except `DashboardLayout`).
2. Transaction check: list each `$transaction` that writes an Admin model together with another owner's model or `AuditLog` (the CMS publish has 7; `UNVERIFIED` which tables each touches).
3. Placement decision for `kiorly_admin` (inventory `views.placementDecision`) and the migration prefix.

### 7.3 Test specification (tests-as-spec)

The acceptance of each seam is the failing fixture of its rule in section 6 plus these contract tests, written in the batch that implements the seam, red first:
- per `Q` seam: owner fails (timeout, 503, 401, malformed body, old schema version) and the projection state is `unavailable`, `unauthorized`, `partial` or `stale` exactly as section 1.3 says; never `zero`;
- per `C` seam: same `Idempotency-Key` twice yields one effect; owner timeout after send ends `UNKNOWN` then resolves by query; owner restored leads to exactly one `APPLIED`; the mutation cannot commit without its audit row;
- per `E` seam: duplicate delivery, out-of-order version, bad signature, unknown key id, replay outside the window, revoke after publish;
- N and N-1 skew per contract module (one test per module with the previous major's fixture);
- Admin stopped, Marketplace probes unchanged; Marketplace stopped, Admin-owned routes unchanged (the F01 and F02 drills of the programme, each probe recorded as its own row).

### 7.4 Corrections to the inventory's phase plan (found while mapping models to seams)

a. `CmsDamAssetVersion` and `CmsPublishRun` carry no decision flag in the inventory, so section 6.4 of the inventory puts them in batch 1, but they sit in the CMS publish transactions (7 `$transaction` blocks, coupling 4) and must move with the other CMS tables in A4-2.
b. `ControlCenterSeatAssignmentApplyRun` is the journal of `ControlCenterSeatAssignment` and moves with it in A4-3, not in batch 1.
c. `ControlCenterSupportDefectLink` joins `ControlCenterSupportTicket` and `ControlCenterProductDefect` in the same batch.
d. Batch 1 is gated by `SL-01` and `SL-02`, not only by the placement decision: today 24 admin files write `AuditLog` in the same transaction as their own tables, which is impossible across two databases.

## 8. Open questions (genuinely class D to G; classes A to C were decided above)

Class per `FOUNDER_DECISION_GOVERNANCE.md` section 10. None of the four blocks A2. Nothing is asked of the founder by this document.

| Id | Question | Class | What it blocks | Recommendation |
| --- | --- | --- | --- | --- |
| Q1 | Move enforcement of the JIT grant out of the shared auth guard into a Passport grant contract (`SP-05`): a privileged-access change on every authenticated request | G (founder only; also MFA gate unchanged) | only `ControlCenterJitGrant` and `SP-05` (HELD); A4-1 to A4-4 do not need it | keep it HELD; the temporary read stays as a counted, shrinking baseline entry; do not ask until the other seams are done |
| Q2 | Professional privacy review of `kc:passport-account-lookup@1` (`SP-04`), which carries masked person data (patient profile fields, sessions, payment-intent references) between services under an operator's access | F (professional validation, advisory per `SPECIALIST_REVIEW_POLICY.md`; agents without the plugins follow its checklist and never claim plugin access) | the `SP-04` and `SY-01` account-lookup part of A3b-1 only; screens that need no person data are unaffected | field set minimised in the contract, no caching, owner-side access audit; request the review when the contract draft exists |
| Q3 | Creation of the repository `kiorly-admin-control-center` (standing rule: no new GitHub repo without the founder's OK; runtime design AD-2) | D or G as the standing repo rule applies (the preferred-repo decision itself is already fixed) | A3b onwards for code that must live in the Admin repo; A2 contracts live in `kiorly-contracts` and are unaffected | the contract PRs go to existing repositories; ask for the repo at the A3a to A3b hand-over |
| Q4 | Any managed event broker or queue service as an alternative to the existing outbox plus signed HTTP delivery (new recurring cost, E; privileged apply, D) | E, D | nothing: the design uses the existing outbox library and no new infrastructure | not proposed; revisit only if the F-series event-infrastructure drill shows the outbox cannot meet the delivery bound |

Decided here as class A to C and not escalated (recorded so the coordinator can override): Marketplace owns activity policy and Admin reads it (`SM-04`, `SM-07`); the export artifact and token are a shared library port (`SM-05`); customer-success facts reach Marketplace only by event or stay an Admin screen (`SM-07`, `SE-03`); the admin-facing routes of other owners move to their owners (`R` seams); audit and outbox seams precede any table move (7.4 d); safety and money figures fail visible (`SV-01`, `SY-01`); seat apply stays an Admin worker with Passport as truth (inventory 4a); CMS has one writer and a signed `cms.content.published` event (inventory 4a); commission claim and accrual stay with Pay (inventory 4a, class B); JIT grant is not in batch 1 (inventory 4a).

## 9. Review

Independent review requested from DeepSeek and Kimi (V22.0: the author is not a reviewer), against the exact commit of this file. Suggested focus: DeepSeek, completeness of the model and edge mapping and the failure modes of the commands (sections 3, 4); Kimi, the fitness rules and negative fixtures against the R1 to R7 scanners and the baseline counts (section 6). Findings are answered by a delta commit, never an overwrite.
