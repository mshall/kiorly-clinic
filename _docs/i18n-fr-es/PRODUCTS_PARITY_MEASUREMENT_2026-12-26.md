# i18n parity and hard-coded string measurement: products (lane L13, W458)

- Date: 25 Dec 2026 (machine clock). Agent: W458. Extends BK-03 (`PARITY_MEASUREMENT_2026-12-26.md`), which covered `kiorly-ui-components` and the Clinic web app only.
- Evidence label: MEASURED (script output at the revisions below), heuristics labelled. Read-only: no catalogue was edited, no machine translation was produced, no gate changed.
- Founder-held and untouched: native fr/es review, the PLATFORM-LANGUAGE-ROLLOUT lock lift (contracts PR 40, backend-components PR 141), the `platform.i18n_fr` / `platform.i18n_es` chain.

## 1. Reproduce

```
node scripts/i18n-parity-products.mjs            # JSON
node scripts/i18n-parity-products.mjs --md       # tables below
node scripts/i18n-parity-products.mjs --check _docs/i18n-fr-es/products-parity-baseline.json   # ratchet, exit 1 if a count rose
node --test scripts/i18n-parity-products.test.mjs   # 16 tests
```

The script reads `origin/main` of the sibling product checkouts with `git show` (override the parent folder with `KIORLY_WORK_ROOT`). Two consecutive runs are byte-identical. The ratchet is NOT wired into any CI job (it measures other repos, so it cannot gate their pipelines; wiring is a coordinator decision).

Measured revisions (`origin/main`): pharmacy `34a4919a`, lab `73a61a74`, dental `277b5d47`, radiology `2dbb89fa`, marketplace `53ce8678`, business-mobile `c87f1cf7`.

## 2. Results

| Surface | Locale | Denominator | Missing | Empty | Same as source | Placeholder drift | Extra |
|---|---|---|---|---|---|---|---|
| pharmacy-web | ar | 3503 | 0 (0%) | 0 | 0 (0%) | 0 | 0 |
| pharmacy-web | fr | 3503 | 0 (0%) | 0 | 105 (3%) | 0 | 0 |
| pharmacy-web | es | 3503 | 0 (0%) | 0 | 32 (0.9%) | 0 | 0 |
| lab-web | ar | 3657 | 0 (0%) | 0 | 0 (0%) | 0 | 0 |
| lab-web | fr | 3657 | 0 (0%) | 0 | 145 (4%) | 0 | 0 |
| lab-web | es | 3657 | 0 (0%) | 0 | 50 (1.4%) | 0 | 0 |
| marketplace-web | ar | 3058 | 0 (0%) | 0 | 1 (0%) | 0 | 0 |
| marketplace-web | fr | 3058 | 0 (0%) | 0 | 119 (3.9%) | 0 | 0 |
| marketplace-web | es | 3058 | 0 (0%) | 0 | 88 (2.9%) | 0 | 0 |
| marketplace-web-public | ar | 190 | 0 (0%) | 0 | 0 (0%) | 0 | 0 |
| marketplace-web-public | fr | 190 | 0 (0%) | 0 | 5 (2.6%) | 0 | 0 |
| marketplace-web-public | es | 190 | 0 (0%) | 0 | 3 (1.6%) | 0 | 0 |
| marketplace-mobile | ar | 2057 | 0 (0%) | 0 | 3 (0.1%) | 0 | 0 |
| marketplace-mobile | fr | 2057 | 0 (0%) | 0 | 36 (1.8%) | 0 | 0 |
| marketplace-mobile | es | 2057 | 0 (0%) | 0 | 21 (1%) | 0 | 0 |
| marketplace-ops | ar | 6060 | 0 (0%) | 0 | 19 (0.3%) | 0 | 0 |
| marketplace-ops | fr | 6060 | 0 (0%) | 0 | 302 (5%) | 0 | 2674 |
| marketplace-ops | es | 6060 | 0 (0%) | 0 | 115 (1.9%) | 0 | 2674 |
| business-mobile | ar | 619 | 0 (0%) | 0 | 2 (0.3%) | 0 | 0 |
| business-mobile | fr | 619 | 0 (0%) | 0 | 25 (4%) | 0 | 2755 |
| business-mobile | es | 619 | 0 (0%) | 0 | 15 (2.4%) | 0 | 2755 |
| dental-web | ar | 1429 | 0 (0%) | 0 | 3 (0.2%) | 0 | 0 |
| dental-web | fr | 1429 | 0 (0%) | 0 | 67 (4.7%) | 0 | 0 |
| dental-web | es | 1429 | 0 (0%) | 0 | 28 (2%) | 0 | 0 |
| radiology-web | es | 1273 | 0 (0%) | 0 | 12 (0.9%) | 0 | 0 |

| Surface | tsx files | Hard-coded literals | Files affected | Fixed-locale Intl | toLocale no locale |
|---|---|---|---|---|---|
| pharmacy-web | 89 | 2 | 2 | 1 | 5 |
| lab-web | 101 | 12 | 10 | 1 | 1 |
| marketplace-web | 240 | 8 | 7 | 4 | 0 |
| marketplace-ops | 283 | 34 | 16 | 7 | 8 |
| marketplace-mobile | 45 | 1 | 1 | 0 | 0 |
| business-mobile | 54 | 0 | 0 | 0 | 0 |


Column meaning: Missing = English key with no target key (plural categories folded; a plural form the target language does not use, such as the English dual form, counts as covered). Empty = key present, value blank. Same as source = target text identical to English with letters in it, short common words not waived (so this over-counts: brands, units and cognates such as "Total" are included; it is a worklist for the native reviewer, not a defect count). Placeholder drift = `{{x}}`, `{x}`, `%s` or tags differ; singular/dual/zero plural forms may spell the number out (Arabic "one day"). Extra = target keys with no English key in the measured source.

## 3. What the numbers say

1. **No missing, empty or placeholder-drift key** in any measured JSON or dictionary surface for ar, fr or es (all 0). The only structural findings are informational.
2. **Extra keys (marketplace-ops 2,674, business-mobile 2,755, fr and es alike)**: the English copy for these keys lives in inline TypeScript modules that this script does not import (ops merges `growth.*`, `pay.*`, `messaging.*` and `core` files in `fr/` and `es/`; business-mobile merges 24 module files). So the English denominator for those two surfaces is a LOWER bound and their real parity is UNVERIFIED by this script. Closing it needs a TS-aware loader (the runtime `i18n/index.ts` files cannot be imported without a bundler); proposed follow-up, not done.
3. **Same-as-source (fr 1.8-5%, es 0.9-2.9%)** is the machine-draft review worklist signal; all fr/es values stay MACHINE_DRAFT pending the founder-held native review. Highest rates: dental fr 4.7%, ops fr 5%, lab fr 4%, business-mobile fr 4%.
4. **Radiology staff web** can only be compared fr to es (es 1,273 keys, 0 missing, 12 same-as-fr): the en/ar catalogue is inline in `app.js`. **Dental** compares ar/fr/es against its English `ROWS` in `dict.js`; held lists (`HELD_FR`, `HELD_ES`) are counted by the product, not re-derived here. The held-key (T3) split used by BK-03 for Clinic was not re-computed for these products.
5. **Hard-coded literals (heuristic, JSX/TSX text and `placeholder` / `title` / `aria-label` / `alt` / `label` attributes outside a translation call)**: pharmacy-web 2, lab-web 12, marketplace-web 8, marketplace-ops 34, marketplace-mobile 1, business-mobile 0. This is a LOWER bound: tags with attribute braces nested deeper than three levels are skipped, template-string markup is not scanned, and the Dental and Radiology staff web (plain JS and HTML) are not scanned at all (UNVERIFIED). Language autonyms, brand names and `Rx` are exempt by design. Lab examples are English `aria-label` words (`menu`, `clear`, `select all`) and clinical-adjacent placeholders in `NewOrderPage` / `OrderExtras` (`E11 / thyroid / سكر`), which are a clinical-copy review item, not a translation item.
6. **Locale formatting smells** (candidate sites, whether each reaches a user is UNVERIFIED): fixed Intl locale tag: shared `brand/cards/Cards.tsx:75` (the same file in pharmacy, lab, marketplace web and ops), marketplace web `SlotPicker.tsx:9`, `CarePlansPage.tsx:22`, `MyCarePage.tsx:73`, ops `components/dash/Dash.tsx:16,22`, `ControlCenterBusinessCalendarPage.tsx:63`, `ControlCenterExecutivePage.tsx:82,94`, `ReferenceCataloguesPage.tsx:58`. `toLocale*String()` without a locale (uses the browser language, not the app language): pharmacy `ImportCatalogueWizard.tsx:99`, `ResetCatalogueDialog.tsx:24`, `Pos.tsx:372,395`, `RxDetail.tsx:179`; lab `ControlTowerPage.tsx:47`; ops `ControlCenterAuditPage.tsx:139`, `ControlCenterJitPage.tsx:191` and six growth experiment/recommendation pages.

## 4. Not measured (explicit gaps)

- Pseudo-locale and RTL layout checks need a browser run per product; not done here (UNVERIFIED). Dental, Radiology and Pharmacy have no pseudo-locale test in the measured trees.
- Clinical left/right and imaging mirroring rules: not exercised (no layout run); the script never touches them.
- Marketplace API-side strings (`apps/api`, surgical-care, patient-expenses i18n modules) and the Dental/Radiology API document catalogues (`documents-i18n.ts`, `sealed-labels-i18n.ts`).
- Per-key held (T3) split and flow classes for the products (BK-03 did this for Clinic only).

## 5. Proposed follow-ups (none started)

1. TS-aware loader for ops and business-mobile English inline modules (closes finding 2).
2. Replace the listed `toLocale*String()` / fixed-tag sites with the shared `kiorly-ui-components` `src/i18n/datetime.ts` formatters, one small PR per product with red-first tests (owners: product agents; REQUEST to the coordinator).
3. Wire `--check` as a non-blocking report step in the product workspace CI only if the coordinator accepts a cross-repo read in CI (today it needs sibling checkouts).
