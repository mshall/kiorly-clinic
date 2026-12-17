# ps-08: qualification, acceptance, scope, launch waves and release (Part A sections 26, 28, 29, 30 and the delivery block)

Everything here is synthetic and AWS TEST only. No production exists. Nothing is a pilot or commercial result. Code lives in `tools/passport-qualify/` (zero dependencies except the vendored `@kiorly/patient-identity` 0.6.0 tarball and Node 24). Documents in this folder marked "generated" are produced by `node tools/passport-qualify/render-docs.mjs` from machine evidence.

## What is here
| Item | File | Section |
|---|---|---|
| Reference-journey harness (12 journeys, 4 locales, layered evidence) | `tools/passport-qualify/journeys.mjs`, `lib/engine-scenarios.mjs`, `hosted-verify.mjs` | 26, 28, 30 |
| Truth tables (viewer / payer / importer, launch state / channel, booking source / fee) | `lib/truth-tables.mjs` + marketplace `passport-source-fee.truth-table.unit.spec.ts` | delivery block |
| CI rule: active action needs scoped authorization, tests, ar/en/fr/es guidance | `check-actions.mjs`, `actions.json`, `guidance/`, wired in `ci-test-reusable.yml` | delivery block, 26 |
| Scope gate and register | `check-scope.mjs`, `scope-register.json` | 29 |
| 15 acceptance rows (P0 x12, P1 x3), 7 cases each | `acceptance.mjs` | 28 |
| Launch simulator (in-flight rollback, Wave A-E readiness), hard stops | `launch-sim.mjs`, `reconcile.mjs` | 30 |
| Cohort and sensitivity model (MODELLED) | `cohort-model.mjs` | 27 forecast, 30 |
| Country packs EG, AE, SA and emulated market contexts | `market-packs.mjs`, `packs/*.json` | 30 Wave E |
| Rollback drill and restore drill (private Postgres, synthetic) | `drills/drill.mjs` | delivery block |
| Reconciliation pack | `reconcile.mjs` (+ tests with hand-calculated figures) | 03, 15, 30 |
| Generated: access matrices, evidence index, release manifest, Egyptian Arabic handover | `ACCESS_MATRICES.md`, `EVIDENCE_INDEX.md`, `RELEASE_MANIFEST.*`, `HANDOVER_AR_EG.md` | final procedure |
| Hand written: architecture, runbooks, plans | `ARCHITECTURE.md`, `RUNBOOKS.md`, `PLANS.md` | 30, final procedure |

## Commands (from the repository root; expected exit code 0 unless stated)
```bash
node --version                                   # Node 24 or newer
df -h /System/Volumes/Data                       # keep 8 GB or more free before the drill
npm run passport:qualify:test                    # unit tests of every tool
npm run passport:actions:check                   # action gate + guidance drift check
node tools/passport-qualify/check-scope.mjs      # scope gate
node tools/passport-qualify/hosted-verify.mjs    # hosted AWS TEST probes (needs internet); exits 1 on a FAIL, BLOCKED is not a failure
node tools/passport-qualify/journeys.mjs         # exits 1 only on a FAIL; UNVERIFIED and BLOCKED exit 0 and are listed
node tools/passport-qualify/acceptance.mjs       # runs the referenced hermetic node tests with tsx (needs installed dependencies); exit 1 only on a FAIL
node tools/passport-qualify/launch-sim.mjs
node tools/passport-qualify/market-packs.mjs
node tools/passport-qualify/cohort-model.mjs
npm run passport:drill                           # Docker, private container, destroyed afterwards
node tools/passport-qualify/render-docs.mjs      # regenerate the generated documents
```
Safe resume: `git fetch origin && git -C .wt-ps08 rebase origin/main && npm run passport:qualify:test && npm run passport:qualify && node tools/passport-qualify/render-docs.mjs`.

## Rules the tools enforce
- PASS needs executed evidence. A missing device, SDK, credential, synthetic tenant or a founder gate is UNVERIFIED or BLOCKED, never PASS.
- A specification MODEL passing never turns an acceptance case into PASS.
- Founder-gated (launch-locked, MFA step-up) flags are never flipped; journeys that depend on them are BLOCKED with the exact unblock step (see `FLAGS_NEEDING_FOUNDER_GATE.md` from ps-01).
- Hosted probes are unauthenticated and read-only; only `*.test.kiorly.com` targets are allowed by the code.

## Fixture provenance
Synthetic people are generated in `lib/engine-scenarios.mjs` (names "Synthetic ...", numbers that are not real identifiers). The drill seeds rows through a generic inserter into a throwaway Postgres 16 container. The Egypt market emulation uses only the pack JSON and `Intl`.
