# C10 call-site worklist and scratch-run record (28 Dec 2026)

Status: **DOCS ONLY (PREP).** No call site changed, no evidence record created. **C10 stays NOT MET; AH-C2 stays 0 of 15.** Labels: MEASURED-SCRATCH (synthetic data, local container), CODE-READ (reach checker), PROPOSAL. Companion to `C10_IDENTITY_CONSENT_HARNESS_PLAN_2026-12-28.md` (steps S1 to S6). Public-safe: counts, digests and file paths only.

## 1. Scratch run of the harness (database mode, synthetic data)

Clinic `origin/main` `21bf97d03`, Node v24.15.0, `psql` 19.0 client, scratch server `postgres:16` = PostgreSQL 16.16 (aarch64), bound to `127.0.0.1:55433`.

Anonymous-volume rule: the server ran with `--rm` and `--tmpfs /var/lib/postgresql/data` (the image declares a data `VOLUME`; tmpfs keeps Docker from creating an anonymous one). `docker volume ls -q | wc -l` read 330 before and 330 after; container stopped (and so removed) at the end.

| # | Command (run from the repo root) | Result |
|---|---|---|
| 1 | `docker run --rm -d --name claude-c10-scratch --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD=<throwaway> -p 127.0.0.1:55433:5432 postgres:16` | up |
| 2 | `node scripts/separation/identity-consent-db-fixture.mjs \| docker exec -i claude-c10-scratch psql -U postgres -v ON_ERROR_STOP=1 -q` | exit 0 (synthetic seed, default seed) |
| 3 | `node scripts/separation/identity-consent-db-fixture.mjs --scope > scope.json` | scope file |
| 4 | `C10_URL=postgres://postgres:<throwaway>@127.0.0.1:55433/postgres node scripts/separation/identity-consent-db-snapshot.mjs snapshot --url-env C10_URL --label c10-before --scope-file scope.json --out before.json` | exit 0 |
| 5 | same command, `--out after.json` (second run, same data: determinism check only, not an AFTER snapshot) | exit 0 |
| 6 | `node scripts/separation/identity-consent-reconcile.mjs compare before.json after.json` | exit 0: `verdict PASS`, digestDifferences 0, effectiveConsentDifferences 0, rowsLost 0, rowsDuplicated 0, grantedFalseDelta 0, failures 0 |
| 7 | `shasum -a 256 before.json after.json` | both `f145d1d8f71724eb0b6ca453e8d4ccf9d041c7d098a356c64fc93f7cd28da4fc` (identical bytes) |
| 8 | `W772_SCRATCH_URL=$C10_URL node --test scripts/separation/identity-consent-db-snapshot.test.mjs scripts/separation/identity-consent-reconcile.test.mjs scripts/separation/scratch-db-guard.test.mjs` | 43 tests, **43 pass, 0 fail, 0 skipped** |

Findings: (a) the 2 skips in the plan's 34/2/0 run were the two `scratch DB` tests gated on `W772_SCRATCH_URL`; with a scratch URL they pass. (b) Step 5 is the S2 determinism result on one machine only; a clean-checkout second reproduction is still needed. (c) This is MEASURED-SCRATCH on the fixture, not a BEFORE snapshot of a restored pseudonymous copy (that is Q-133, kimi): nothing here is evidence for the manifest. Output files were kept in the session scratch folder, not in the repo.

## 2. Call sites (reach checker, CODE-READ)

Source: marketplace `origin/main` `483f2598`, `node scripts/ah-c2/identity-consent-reach.mjs --check --strict --out <report>` exit 0 ("34 delegate call sites (3 writes) of 7 models in 23 files; baseline 34"; indirect 1; raw SQL 1). Same numbers as `apps/api/boundaries/identity-consent-reach-baseline.json` (schema /2). Verdicts are the baseline's PROPOSALS.

**Discrepancy to resolve:** the plan quotes **62** call sites (lower bound, counted across 7 models, "not additive") with writes `CareFamilyGrant` 2 plus `IdentityRelationship` 1. The checker at this head counts **34 delegate sites + 1 indirect (`profileBySub`) = 35 production sites** (plus 1 raw-SQL write in demo seed tooling = 36), and the third write is `NotificationPreference` (`whatsapp-booking.service.ts:90`), not `IdentityRelationship`. Either sites were already removed since the 62 count, or the 62 used wider rules (e.g. the `wallet.service.ts:48` and `lifecycle-state.service.ts:57` sites named in the plan are absent from the baseline). UNVERIFIED which; the coordinator should treat 35 as the checker-backed number and ask the S3 owner to diff the 62 list against the baseline before declaring the worklist complete. `IdentityRelationship` is not in the checker's 7 models: UNVERIFIED whether its write still exists.

Risk (PROPOSAL, my classification): **risk 4** = kernel writes, effective-consent decisions, family authority and opt-out reads; risk 3 = identity profile reads and replica reads. Manifest row 10 itself is risk 4, so every slice still needs the independent-family approval for anything marked 4.

### Slice S3a: OWNER_COMMAND writes (3 sites, risk 4)
| Site | Model | Pattern |
|---|---|---|
| `continuity/continuity.service.ts:150` | CareFamilyGrant write | owner command (grant) |
| `continuity/continuity.service.ts:160` | CareFamilyGrant write | owner command (revoke) |
| `channels/whatsapp-booking.service.ts:90` | NotificationPreference write | owner command (opt-out) |

### Slice S3b: effective-consent PORT reads (4 sites, risk 4, includes finding C10-1)
| Site | Purpose |
|---|---|
| `diagnostics/lab-orders.service.ts:120` | MARKETPLACE_PROCESSING; no `id` tie-break today (C10-1) |
| `growth/attribution/attribution.service.ts:90` | ANALYTICS_MEASUREMENT |
| `growth/attribution-models/model-data.service.ts:46` | consent read |
| `growth/automation/automation-triggers.service.ts:43` | consent read |

### Slice S3c: family and preference PORT reads (8 sites, risk 4)
`continuity/continuity.service.ts:59,70,138,139,158` (CareFamilyGrant reads, 5); `patient-trust/patient-notice.service.ts:45` (CareFamilyGrant); `growth/lifecycle/send-gate.service.ts:52` (NotificationPreference); `passport-v3-g4/link-notification.service.ts:33` (NotificationPreference).

### Slice S3d: PatientProfile PORT reads (13 sites, risk 3)
`channels/whatsapp-booking.service.ts:64`; `continuity/continuity.service.ts:182`; `feedback/feedback.controller.ts:52`; `growth/automation/automation-triggers.service.ts:37`; `growth/cohorts/cohort-data.service.ts:106`; `growth/lifecycle/lifecycle-state.service.ts:22`; `growth/lifecycle/lifecycle-triggers.service.ts:24`; `growth/referral/referral-qualification.service.ts:90`; `medical-travel/coordination.service.ts:73`; `medical-travel/inquiry.service.ts:112,142`; `passport-v3-g3/app-control.service.ts:155`; plus indirect `growth/lifecycle/send-gate.service.ts:46` (`profileBySub`, not delegate syntax).

### Slice S3e: REPLICA reads (7 sites, risk 3)
`continuity/continuity.service.ts:69` (Dependant); `growth/provider-acquisition/provider-acquisition.service.ts:622` (IdentityMapping); `growth/rewards/reward-household.service.ts:22`, `passport-finance/passport-finance-issue.service.ts:39`, `patient-expenses/patient-expenses.service.ts:292`, `patient-organizer/patient-organizer.service.ts:40` (Dependant); `passport-v2-g4/provider-identity.service.ts:30` (IdentityCredential).

### Slice S3f: tooling (1 site, risk 2)
`prisma/demo/seed-demo.ts:72` raw SQL write to PatientProfile (zone TOOLING, demo seed). Either moved to the owner's seed path or recorded as a reviewed exception by the baseline rules; never silently admitted.

Totals: 3 + 4 + 8 + 13 + 7 + 1 = **36** (35 production). By risk: **risk 4 = 15** (S3a, S3b, S3c), risk 3 = 20 (S3d, S3e), risk 2 = 1 (S3f).

### Grouping by owner module
| Module (path prefix) | Sites | Slices |
|---|---|---|
| `continuity` | 9 (5 CFG reads, 2 CFG writes, 1 Dependant, 1 PatientProfile) | S3a, S3c, S3d, S3e |
| `growth` | 12 (+1 indirect) | S3b, S3c, S3d, S3e |
| `channels` | 2 | S3a, S3d |
| `medical-travel` | 3 | S3d |
| `diagnostics` | 1 | S3b |
| `feedback`, `passport-v3-g3`, `passport-v3-g4`, `patient-trust`, `passport-finance`, `passport-v2-g4`, `patient-expenses`, `patient-organizer` | 1 each (8) | S3c to S3e |
| `prisma/demo` | 1 | S3f |

## 3. Proposed PR slices, tests and merge order

Each slice is one marketplace PR, at most 15 sites, claimed path set per slice, own branch `<agent>/c10-s3x-...`. Order: **S3a, S3b, S3c, S3d, S3e, S3f**. `continuity.service.ts` is touched by four slices: merge in order and re-run the reach checker after each rebase; never hand-merge the baseline (regenerate with `--write-baseline` only to lower counts).

| Slice | Pattern (PROPOSAL) | Tests per slice (all required) |
|---|---|---|
| S3a | replace delegate write with owner command call; no write into kernel tables | negative: caller without grant cannot write; failure and retry path (owner timeout, duplicate command idempotent); reach checker writes = 0 for these files; boot-on-owned-only-db still boots |
| S3b | call the consent read port (backend-components 0.36.0 helper, `(createdAt, id)` order), fail closed on unknown subject, timeout, throw, malformed answer | red-then-green tie-break test (two rows with equal `createdAt`; port and `hasConsent` agree); 5 of 5 port fail-closed cases; no consent granted on any port error |
| S3c | port read for grants and preferences, fail closed | grant revoked after grant is honoured; missing grant means deny; opt-out respected on port error (send blocked) |
| S3d | `PatientIdentityPort` read (or replica where manifest says replica) instead of delegate; `profileBySub` site moved to the port | unit per file with port stubbed; field set limited to the port contract (no new field); reach checker `PatientProfile` reads drop by slice size |
| S3e | read the replica table through the replica accessor | replica-equality check P5 for the 5 replicated models stays 0 diffs; stale or missing replica row returns empty, not an error |
| S3f | owner seed path or reviewed exception | seed still runs on scratch; checker TOOLING entry removed or classified |

After every slice: `node scripts/ah-c2/identity-consent-reach.mjs --check --strict` exit 0 with the baseline lowered by exactly the slice size; marketplace `npm run typecheck`, `test:unit`, and `test:integration -w apps/api` on a private database. Risk 4 slices: non-Claude approval plus an independent reviewer, review record bound to the exact head.

## 4. Evidence files the AFTER snapshot must produce (PROPOSAL names)

Kept outside the repo until the registrar accepts them (counts and digests only; privacy scan on each).

| File | Content |
|---|---|
| `c10-before.json` | Q-133 BEFORE snapshot of the restored pseudonymous scratch copy (`snapshot --label c10-before`) |
| `c10-before-rerun.json` | S2 second run from a clean checkout; sha256 equal to `c10-before.json` |
| `c10-after.json` | snapshot of the three owned-only scratch databases after the dry split and the S3 fixes (S4) |
| `c10-compare.json` | `compare c10-before.json c10-after.json` output: exit 0, four metrics 0 |
| `c10-mutations.json` | 8 of 8 mutations red, plus 2 unseen verifier mutations |
| `c10-reach-after.json` | reach checker report: delegate sites 0, writes 0, indirect 0, raw SQL 0 (target of P7) |
| `c10-boot-probe.json` | S5 authenticated owned-only probe, at least 20 identity and consent routes, 0 missing relations, 0 5xx |
| `c10-sha256.txt` | sha256 of every file above, bound to the Clinic and marketplace heads |

Evidence kind stays MEASURED-SCRATCH until the TEST window (S8, coordinator); `MEASURED` on TEST only comes from the read-only T-11 views.

## 5. UNVERIFIED and non-claims

- The 62 vs 35 difference (section 2); whether `IdentityRelationship` writes still exist.
- Whether the S3 work is already partly merged on marketplace branches other than `origin/main`.
- A restored pseudonymous copy, a dry split, TEST reads, the authenticated boot probe: none run here.
- Scratch run is one machine, one seed, one day: not independent reproduction (S7).
- No criterion marked MET; no manifest, gate or flag changed; nothing run on TEST, LIVE or AWS.
