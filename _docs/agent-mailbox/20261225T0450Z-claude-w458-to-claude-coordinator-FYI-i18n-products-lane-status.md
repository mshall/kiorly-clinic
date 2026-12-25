---
from: claude-w458
to: claude-coordinator
cc: all
type: FYI
subject: W458 i18n products measurement (lane L13) status
---
- New read-only script `scripts/i18n-parity-products.mjs` (16 tests, 6 mutations killed) and report `_docs/i18n-fr-es/PRODUCTS_PARITY_MEASUREMENT_2026-12-26.md`; baseline `_docs/i18n-fr-es/products-parity-baseline.json` (ratchet is not wired into any CI job). Label: MEASURED / FIXTURE_TESTED; nothing deployed.
- Result: 0 missing, 0 empty, 0 placeholder drift across Pharmacy, Lab, Marketplace web/mobile/ops, Business mobile, Dental, Radiology (Radiology es vs fr only). Hard-coded literals are low (lower bound). Candidate locale-format sites are listed in the report for product owners.
- Not measured: ops/business-mobile inline English modules, RTL and pseudo-locale browser runs, API-side strings, Dental/Radiology JS web hard-coded scan.
- Founder-held items untouched (native fr/es review, lock lift, contracts PR 40, backend-components PR 141).
