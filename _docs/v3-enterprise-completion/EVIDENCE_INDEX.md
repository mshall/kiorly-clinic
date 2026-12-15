# V3 Enterprise Completion — Evidence Index

**Date:** 15 December 2026 (Asia/Dubai)  
**Scope:** Kiorly product/UI/E2E (Migration Hub / Switch = EXTERNAL_SCOPE for V3 credit — V2 Hub Waves 0–9 shipped separately on `mshall/kiorly-migration-hub`)  
**Clinic tip at branch create:** `8e1654a01bbbd6f136db8114fcfe8dd02a773595` (merged #221)

## Denominators (machine-counted; do not hand-total)

| Lane | Meaning |
|------|---------|
| implemented | Code + tests landed on a V3 branch |
| locally_proven | Unit/integration green in this agent runtime |
| aws_tested | Exercised against deployed TEST hosts |
| externally_certified | Independent market/prod approval (out of scope unless granted) |

## Protected / excluded paths

- Migration Hub, Kiorly Switch, intake wizards, connectors, RPA, cutover/rollback packs, J06, R10–12, R23, R48, R53 → **EXTERNAL_SCOPE** (for V3 scoring)
- V2 Hub status (not V3 credit): Waves 0–3 on Hub `main` `424d923`; PRs #1–#3 for Waves 4–9; contracts #12

## Batch progress

| ID | Item | Status | Product | Evidence |
|----|------|--------|---------|----------|
| R01 | Equal-version divergent deliveries quarantine | PASS (local) | Clinic | `financial-integrity-r01-r04.node.test.ts` |
| R02 | Currency identity; no EGP→AED same-tx finalize | PASS (local) | Clinic | `CURRENCY_IDENTITY_VIOLATION` + R02b tests |
| R03 | Integer minor units; reject 30000.25 | PASS (local) | Clinic | `assertIntegerMinor` / `FRACTIONAL_MINOR` |
| R04 | Independent financial inputs only if product-owned | N/A pending ownership scan | — | MH CSV readers EXTERNAL |
| ROI-RAD | Imaging calculator 180×30%×15%×1500 → 12150 | PASS (local) | Account site | Account #84 CI green; `sector-roi.test.ts` |
| J01.02 | Exact EG PRELAUNCH + AR/EN notice | PASS (aws_tested) | Marketplace | `scripts/j01/journey.sh` |
| J01.03 | Paediatrics Maadi AR+EN search contract | PASS (aws_tested) | Marketplace | journey smoke |
| J01.01/04–06 | Passport + synthetic live market | BLOCKED | Marketplace | needs tokens / scoped live market |
| J01.07–17 | Clinic staff journey | SKIPPED | Clinic | needs `SMOKE_LOGIN_*` / `CLINIC_E2E_*` |
| J01.18–21 | Vertical connected slices | BLOCKED (journey) | multi | readiness **PASS** aws_tested; drivers not implemented |
| pharmacy/lab/radiology/dental.ready | Vertical readiness | PASS (aws_tested) | multi | `scripts/j01/product-*.sh` |
| J02.03 / J02.04 / J04.04–05 / J07.01–02 / J08.01 / J09.01 | Companion L2 | PASS (local) | Clinic | `companion-journeys-summary.txt` (8 PASS / 0 FAIL) |
| Deploy #221 | AWS Deploy after merge | SUCCESS | Clinic | GH run `49414596193` (36m35s) |

## Commands

```bash
# Financial regressions (Clinic API unit)
cd apps/api && node --import tsx --test src/enterprise/financial-integrity-r01-r04.node.test.ts

# Radiology ROI (Account)
cd apps/kiorly-site && npx vitest run test/sector-roi.test.ts

# J01 against AWS TEST (never opens public booking)
J01_STRICT=0 bash scripts/j01/journey.sh

# Companions L2
bash scripts/j01/companion-journeys.sh
```

## Machine-readable rows

See `EVIDENCE_INDEX.json`, `j01-smoke-summary.txt`, `companion-journeys-summary.txt`.
