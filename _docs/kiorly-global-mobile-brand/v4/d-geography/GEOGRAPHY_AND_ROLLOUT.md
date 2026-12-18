# Geography and rollout model

## 1. Seven dimensions that are never conflated
| Dimension | Decides | Never decided by |
|---|---|---|
| language | UI and store-metadata locale (en, ar, fr, es) | location, SIM, market |
| storefront | which store listing the user installed from | GPS, language |
| account home region | which market config applies, entitlement and residency | where the phone is |
| current location | only optional, consented, local help (nearby search) | entitlement, identity, storage |
| tenant region | where a provider organisation lives | patient location |
| clinical data residency | where records are stored (follows account/tenant region) | travel, language |
| service availability | per service, country, cohort, minimum build | navigation visibility |

Rules: traveling or changing language migrates no record, creates no second identity, grants no access. No automatic cross-border transfer of records. Launcher names do not change by region or language (D3).

## 2. Market ladder fixtures (`LADDER` in `geo-rollout.mjs`)
Egypt (stage 1) -> Gulf AE, SA, KW, QA (2) -> wider Middle East JO (3) -> Europe FR, ES (4) -> United States (5). Only Egypt carries a visible state (teaser, the V3 default); every other row is `hidden`. Hosting is a label, not a resource: EG production planning Huawei Cloud Cairo; UAE AWS; Saudi undecided; others undecided. Everything executes in isolated AWS TEST with synthetic subjects. Country packs live in `_docs/kiorly-passport-scale/ps-08/packs/` (ae, eg, sa); packs for the other rows do not exist and activation is refused until every pack dimension is VERIFIED_LOCAL.

## 3. Rollout state -> TEST visibility -> eligible copy -> evidence
| State | Visibility (V3) | Eligible copy | Store stage | Evidence needed before setting |
|---|---|---|---|---|
| hidden | HIDDEN | none | A | no promise in store, app or web |
| teaser | COMING_SOON | coming-soon only | A | approved text; no booking/pay control rendered |
| waitlist | WAITLIST | waitlist join | A | waitlist consent text; no marketing without opt-in |
| limited launch | BETA / INVITE_ONLY | limited availability | A | named cohort, min build, service really available, support path |
| active | ACTIVE | full claims for listed services only | B | every advertised service verified in that market; pack VERIFIED_LOCAL; hosting not PLAN_ONLY |
| paused | PAUSED | paused notice | A | active orders and obligations preserved |
| rollback | previous signed config re-issued as a NEW version | previous safe copy | A | previous version, direct care open, obligations preserved |

`eligibleCopy()` rejects stage B copy for a market without the advertised services, and stage A copy that advertises an inactive service.

## 4. Gates and fail-safe
Gates: per service (vertical/service), country, cohort (pseudonymous, deterministic), minimum build, platform. On missing, corrupt, expired, stale, out-of-order or conflicting config: direct care (`core`) stays true; new commerce is blocked (`commerce` false); conflicting scopes resolve to the stricter. Active orders, appointments, refunds, statements and results are never touched by a state change (V3-g3 `pauseEffects`). The server rechecks every sensitive action; client claims are ignored.

## 5. Results (FIXTURE_TESTED, 13/13, `npm run passport:v4d:test`)
| Test | Expected | Observed |
|---|---|---|
| M04 teaser, waitlist, limited, active, paused, restored | commerce F,F,T,T,F,T | PASS |
| M04 stage B copy without services | rejected | PASS |
| M08 EG account located in AE | no migration, no new identity, no entitlement, residency EG | PASS |
| M08 language en/fr/es/zz | decision unchanged | PASS |
| M08 AE, SA, FR, US home accounts under EG config | exposure none, core true | PASS |
| gates min build, platform, cohort | commerce blocked, core true | PASS |
| config missing/corrupt/expired/bad signature/conflict | commerce blocked, core true | PASS |
| M10 rollback | new version carries previous body, core true, binary unchanged | PASS |

Layers: MODEL only. Native build, device, hosted (needs admin session with MFA step-up, founder gate) and storefront behavior are UNVERIFIED. This is not a pass for M04/M08/M10 on devices.

## 6. Limits (documented, tested as text)
- Remote flags cannot rename an installed app, change its icon or bypass store review.
- Remote flags cannot roll back an installed native binary; recovery is a compatible forward-version build through the store.
- minBuild blocks new commerce for old binaries; direct care remains.
