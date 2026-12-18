<!-- STATUS_BLOCK v1 -->
Agent: Claude V2 g7 | Updated: 2026-12-18T01:00Z | Overall: 0% (0/36 rows MERGED or higher)
DONE (merged/deployed/verified): nothing merged yet
IN PROGRESS: PR https://github.com/mshall/kiorly-marketplace/pull/345 is MERGEABLE/CLEAN after merging origin/main (g1, g4, g6 included); CI re-running; first in marketplace merge order (coordinator merges), then g5 #343; 29 rows FIXTURE_TESTED (56 unit + 20 integration; full unit suite 424 suites green locally)
PENDING: coordinator merge on green, Deploy to kx-test, build id check, hosted check (owner g7 after merge); then remove my worktrees and node_modules
BLOCKED: admin web UI for console and toolkit, device clients for queue/drafts, branded signup web page (not built; owners: Control Center web, mobile, patient web); per-tenant messaging cost attribution
<!-- /STATUS_BLOCK -->

# PROGRESS g7: V2 sections 22, 23, 24, 25

Worktrees: marketplace `/Users/shall/Documents/Peraonal/Work/kiorex-v2/_wt/v2-g7` (branch `passport/v2-g7`, PR 345), docs `.../_wt/v2-g7-clinic` (branch `passport/v2-g7-docs`). Migration prefix 20271218700000 (one migration used). Code: marketplace `apps/api/src/passport-v2-g7/`, tests `apps/api/test/passport-v2-g7.int.spec.ts`. Switches (env, default OFF, TEST template ON; no registry flag created or flipped): `PASSPORT_V2_CONNECTIVITY_ENABLED`, `PASSPORT_V2_OPS_CONSOLE_ENABLED`, `PASSPORT_V2_ACQUISITION_ENABLED`, `PASSPORT_V2_PROVIDER_TOOLKIT_ENABLED`.

## Reconciliation (parent reference, existing, delta)
| Section | Parent | Existing reused | Delta (g7) |
|---|---|---|---|
| 22 | closure B04 busy shift; ps-03 check-in | none for queues | new pure core + admission service; reuses AuthUser seats and assignment effectivity |
| 23 | P21 recovery and exceptions (ps-02), P22 supply/launch admin (ps-07) | Control Center workspace guard, OPS roles, audit log | new queues module under `admin/passport-v2/ops-console`; three seats added to `internal-roles.ts`; one workspace line |
| 24 | P27 growth measurement (ps-07 growth-core, PassportGrowthEvent/Cost) | V1 metrics left untouched | separate dimensioned store (product, facility, branch, channel, cohort) because V1 events carry no such dimensions; same rules (synthetic excluded, pseudonyms) |
| 25 | P05 registration, P08 branded portal | ps-07 growth view | tenant metrics, posters, training, branded context |

## Rows
Format: ID | parent | actor | expected | existing | delta/source | test | status | rollback (all rollback: switch the env var off; tables are additive and unused when off).

P22-V2-R001 | P05/B04 | device user | drafts are encrypted per owner and context, expire locally (max 72 h), unreadable after lock or logout | none | connectivity-core.ts sealDraft/openDraft (AES-256-GCM, HKDF key from an in-memory session secret) | connectivity-core.unit.spec | FIXTURE_TESTED | the server never holds drafts or keys; device wiring is R009
P22-V2-R002 | same | staff | only safe kinds are queued; payment, consent, identity verification, slot hold, booking confirmation, session redemption, result release and sharing are refused | none | NEVER_QUEUED, decideOnReconnect | unit + int (5 kinds over HTTP) | FIXTURE_TESTED | switch off
P22-V2-R003 | same | any | visible DRAFT, PENDING, SYNCING, SYNCED, CONFLICT, REJECTED, EXPIRED, CANCELED labels in ar/en/fr/es plus a never-assumed notice | none | STATE_LABELS (fr/es REVIEW_PENDING, ar needs native review) | unit | FIXTURE_TESTED | n/a
P22-V2-R004 | same | server | reconnect re-evaluates identity, lock, assignment, permission kind, branch, organization, consent withdrawal, closure and revision | none | connectivity.service.admit | unit + int (wrong branch, closed, consent revoked, unknown, conflict, expired assignment, locked, other person) | FIXTURE_TESTED | switch off
P22-V2-R005 | same | server | repeated upload is a duplicate; same key with other content is 409; simultaneous uploads give one row | none | unique (ownerSub, idempotencyKey), P2002 handling | int (4 concurrent) | FIXTURE_TESTED | n/a
P22-V2-R006 | same | device | foreground recovery order, retry backoff, local expiry, conflict returns to pending only after a person chooses | none | nextBatch, retryDelayMs, state machine | unit | FIXTURE_TESTED | n/a
P22-V2-R007 | same | tests | loss of connection during reception and home nursing, repeated upload, logout, expired assignment, permission change | none | home nursing is covered through the same admission path with a different assignment and branch; no device-level test | unit + int | FIXTURE_TESTED (no device or network-drop test: UNVERIFIED on hardware) | n/a
P22-V2-R008 | same | founder | broad offline replication | none | not built; demand trigger and decision owner in V2 P2_BOUNDARIES.md (g8) | n/a | DEFERRED | n/a
P22-V2-R009 | same | mobile/web | client queue, encrypted storage and UI states in the apps | none | not built here; the server contract and the draft envelope helper are ready | none | BLOCKED (owners: mobile and web clients) | n/a

P23-V2-R001 | P21 | ops | 13 queues: claims, duplicates, identity conflicts, recovery, correction, withdrawal, export, suspected unauthorized access, guardianship, sync, invitation failures, market relocation, document sharing | none | ops-console-core QUEUES + service | unit + int | FIXTURE_TESTED | switch off
P23-V2-R002 | same | ops | permission and scope: a seat sees only its queues; other market, organization or branch answers 404 | existing guard | SEAT_QUEUES, canSee, seats added to internal-roles.ts | unit + int (privacy seat, wrong-branch seat) | FIXTURE_TESTED | remove roles and env switch
P23-V2-R003 | same | ops | safe summary: coded reason, pseudonymous subject, opaque evidence refs; clinical or contact keys rejected | none | sanitizeSummary, sanitizeNote | unit + int | FIXTURE_TESTED | n/a
P23-V2-R004 | same | ops | priority, owner, SLA state (on track, at risk, breached, met), next step | none | priorityOf, slaState | unit | FIXTURE_TESTED | n/a
P23-V2-R005 | same | ops | claim, release, request evidence, escalate (valid target), resolve, reopen with history | none | transition table, event log | unit + int | FIXTURE_TESTED | n/a
P23-V2-R006 | same | ops | exceptional access: purpose, fresh MFA, expiry up to 4 h, second reviewer, audit; no content served | none | validateExceptional, decideExceptional | unit + int (stale MFA 403, bad purpose, long expiry, same person 409, approve, repeat 409) | FIXTURE_TESTED | n/a
P23-V2-R007 | same | tests | two operators acting concurrently: exactly one wins | none | compare-and-set on case version | int (parallel claims 200 + 409) | FIXTURE_TESTED | n/a
P23-V2-R008 | same | tests | disputed merge and recovery fraud need a different second person; escalation without opening a clinical document | none | requiresSecondReview; no clinical read path exists in this module | unit + int | FIXTURE_TESTED | n/a
P23-V2-R009 | same | ops | Control Center screens for the queues | none | not built (API only); the Control Center web owner wires `admin/passport-v2/ops-console/*` | none | BLOCKED (owner: Control Center web) | n/a
P23-V2-R010 | same | founder | seat names need the founder's seat naming review and real assignment through the identity steward | n/a | three roles added unscoped in auth/internal-roles.ts, registered in the ops console role table (apps/ops/src/lib/roleAccess.ts) and in ANY_INTERNAL of the dashboards controller; nobody holds them | none | REVIEW_PENDING | remove the three roles

P24-V2-R001 | P27 | ops | funnel by product, facility, branch, channel and cohort | ps-07 growth-core (no such dimensions) | acquisition-core.funnel + PassportV2AcquisitionEvent | unit + int | FIXTURE_TESTED | n/a
P24-V2-R002 | P27 | ops | invitations, unique eligible recipients, activated, verified, active patients, first marketplace bookings as separate units; dedupe only through verified mappings; unmapped records never merged | none | identityOf, ingest requires verifiedMapping for personKey | unit + int | FIXTURE_TESTED | n/a
P24-V2-R003 | P27 | ops | first-touch, assist, conversion credit with a lag window | none | attribution | unit | FIXTURE_TESTED | n/a
P24-V2-R004 | P27 | ops | invitation, activation, active-patient and first-booking unit costs from messaging, support and attributable opex; missing denominators stated | ps-07 costs (platform level) | unitCosts + PassportV2AcquisitionCost | unit + int | FIXTURE_TESTED | n/a
P24-V2-R005 | P27 | ops | retention and multi-product use without individual trails (suppressed under 10) | none | retention, multiProductUse | unit | FIXTURE_TESTED | n/a
P24-V2-R006 | P27 | ops | fixture: Clinic 10000/5500 (55%), Pharmacy 30000/6000 (20%), Lab 8000/5600 (70%), Dental 4000/2400 (60%), Radiology 3000/2100 (70%), Nursing 2000/1300 (65%); injected overlap shows the sum 22900 is not unique growth (4150 duplicate identities, 18750 unique) | none | FIXTURE_COUNTS, FIXTURE_OVERLAP, GET admin/passport-v2/acquisition/fixture | unit + int | FIXTURE_TESTED | n/a
P24-V2-R007 | P27 | ops | synthetic and staff data excluded from business reporting (COMMERCIAL view empty for the fixture) | ps-07 selectView rule | selectView | unit + int | FIXTURE_TESTED | n/a
P24-V2-R008 | P27 | ops | windows, lag, attribution and missing denominators documented in the API responses and ATTRIBUTION_NOTE | none | funnel().windows, lag, unitCosts.note | int | FIXTURE_TESTED | n/a
P24-V2-R009 | P27 | ops | acquisition dashboard screens and real producer wiring from each product | none | not built; products call POST events with verified mappings (owners: each product session) | none | BLOCKED (owners: Control Center web, product adopters) | n/a

P25-V2-R001 | P05/P08 | provider | tenant metrics: linked patients, activation, self check-in, direct rebooking, digital invoices, follow-ups, friction, profile completeness, satisfaction, communication cost, each labelled | none | growth-toolkit-core.tenantMetrics | unit + int | FIXTURE_TESTED (communication cost UNAVAILABLE: no per-tenant cost attribution yet) | n/a
P25-V2-R002 | P05 | provider | time saved shown with formula, baseline and MEASURED (30+ timed samples each side) or ESTIMATED (assumed 90 s baseline, stated) | none | timeSaving | unit + int | FIXTURE_TESTED | n/a
P25-V2-R003 | P08 | provider | print-ready QR posters and cards: A4, A5, 85.6x54 mm card, display; module size at or above 0.5 mm; four languages with RTL; Powered by Kiorly | none | renderPosterSvg, printCheck | unit + int | FIXTURE_TESTED (scan and print on physical devices UNVERIFIED) | n/a
P25-V2-R004 | P08 | patient | QR routing: code resolves to public organization and branch context in the poster language; revoked codes stop; read-only so previews and repeat scans redeem nothing; tenant isolation (other org gets 404) | none | PassportV2JoinCode, public/passport-v2/join/:code | int | FIXTURE_TESTED | revoke codes
P25-V2-R005 | P05 | staff | training in four languages (desk registration, helping a patient link, patient says no) | none | TRAINING (fr/es REVIEW_PENDING, ar needs native review) | unit + int | FIXTURE_TESTED | n/a
P25-V2-R006 | P08 | patient | branded signup | none | public context endpoint only; the web signup page that consumes it is not built | none | BLOCKED (owner: patient web) | n/a
P25-V2-R007 | P05 | provider | no public patient names, no coerced activation or incentives tied to sharing | none | aggregates only; checkInvitationCopy rejects incentive or coercive copy in four languages | unit + int | FIXTURE_TESTED | n/a
P25-V2-R008 | P05 | provider | toolkit screens | none | not built (API only) | none | BLOCKED (owner: provider web) | n/a

## Evidence
- Unit: 56 tests in four specs (connectivity 27 incl. NEVER_QUEUED matrix, ops-console 10, acquisition 9, growth-toolkit 10). Integration: 20 tests, `apps/api/test/passport-v2-g7.int.spec.ts`, Postgres 16 in a private container, synthetic data.
- Local checks run: typecheck (clean), route classification, boundaries, naming gate, OpenAPI export, auth unit suites (199 tests). CI on PR 345 is the merge gate.
- Not run: hosted checks, device tests, accessibility audit of printed posters, visual review of posters in a browser or on paper.

## Flags needing the founder
None created. The four env switches follow the ps-07 mechanism (default OFF in code, TEST template ON). No launch-locked flag is touched.

## Checkpoint
Branch `passport/v2-g7` in `/Users/shall/Documents/Peraonal/Work/kiorex-v2/_wt/v2-g7`. Next: `gh pr checks 345 --repo mshall/kiorly-marketplace`; on green merge by `gh api -X PUT repos/mshall/kiorly-marketplace/pulls/345/merge -f merge_method=squash`, then run workflow Deploy to kx-test (check no run in progress), verify `https://admin.test.kiorly.com/build-id.json` equals the merged SHA and `https://api.test.kiorly.com/api/v1/health/ready` is 200, then hosted-check `me/passport-v2/connectivity/policy` and `public/passport-v2/join/<code>` with a synthetic seat. Local DB container `v2-g7-pg` (port 55741) can be removed with `docker rm -f v2-g7-pg`.
