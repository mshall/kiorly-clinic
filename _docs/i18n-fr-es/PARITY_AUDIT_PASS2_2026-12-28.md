# i18n parity audit, pass 2 (Q-573)

- Run date: 2026-12-30 (queue-row date 2026-12-28). Agent: claude-kiorly-master (row owner kimi; no claim or commit existed on origin/main, branches or PRs at start).
- Baselines: pass 1 = `PARITY_MEASUREMENT_2026-12-26.md` (Clinic, revision `f7fe4ea3`) and `PRODUCTS_PARITY_MEASUREMENT_2026-12-26.md` (products). Baseline JSON files are read only and were not edited.
- Labels: MEASURED-SCRATCH = script output at the revisions below; CODE-READ = read from source; UNVERIFIED = not established. No catalogue edited, no machine translation produced, no flag touched.
- Measured revisions (`origin/main`): Clinic `c4f6658ab`, ui-components `58473cf`, pharmacy `5b5b4c3`, lab `30f5932`, dental `cc84937`, radiology `7d4dcb1`, marketplace `8d9debce`, business-mobile `b424ef1`.

## 1. Commands (reproduce)

```
node scripts/i18n-parity-report.mjs                    # Clinic + ui-components, exit 0
node scripts/i18n-parity-products.mjs --md             # six product repos
node scripts/i18n-parity-products.mjs --check _docs/i18n-fr-es/products-parity-baseline.json
   -> "i18n products ratchet: no regression", exit 0
```

`scripts/ci-admission.mjs` does not exist in this checkout (UNVERIFIED how the docs-push gate is run here); the commit is docs-only and carries the skip-ci token.

## 2. Headline: key parity against en (MEASURED-SCRATCH)

Key parity (every en key present and non-empty) is 100 percent for fr and es in every JSON surface except the items in section 4. Untranslated-copy share (value identical to en) is the real quality signal.

| Surface | fr key parity | es key parity | fr identical to en | es identical to en | Pass 1 fr / es identical | Delta fr / es |
|---|---|---|---|---|---|---|
| Clinic web main catalogue (6,844 en leaves) | 100% (0 missing, 0 empty) | 100% (0 missing, 0 empty) | 244 (3.6%) | 105 (1.5%) | 244 / 104 (of 6,818) | 0 / +1 |
| Clinic inline modules (2,337 en keys) | 99.96% (1 missing) | 99.96% (1 missing) | see section 4 | see section 4 | 1 missing of 2,335 | missing 0; denominator +2 |
| ui-components packs (75 en keys) | 0% (75 missing, no fr pack) | 0% (75 missing, no es pack) | n/a | n/a | 75 missing | 0 |
| pharmacy-web (3,503) | 100% | 100% | 105 (3%) | 32 (0.9%) | 105 / 32 | 0 / 0 |
| lab-web (3,657) | 100% | 100% | 145 (4%) | 50 (1.4%) | 145 / 50 | 0 / 0 |
| marketplace-web (3,058) | 100% | 100% | 119 (3.9%) | 88 (2.9%) | 119 / 88 | 0 / 0 |
| marketplace-web-public (190) | 100% | 100% | 5 (2.6%) | 3 (1.6%) | 5 / 3 | 0 / 0 |
| marketplace-mobile (2,057) | 100% | 100% | 36 (1.8%) | 21 (1%) | 36 / 21 | 0 / 0 |
| marketplace-ops (6,191, was 6,060) | 100% | 100% | 305 (4.9%) | 117 (1.9%) | 302 / 115 | +3 / +2 |
| business-mobile (619) | 100% | 100% | 25 (4%) | 15 (2.4%) | 25 / 15 | 0 / 0 |
| dental-web (1,429) | 100% | 100% | 67 (4.7%) | 28 (2%) | 67 / 28 | 0 / 0 |
| radiology-web (es only, vs fr) | n/a | 100% (1,273) | n/a | 12 (0.9%) | n/a / 12 | 0 |

Arabic (Clinic main, MEASURED-SCRATCH): 0 missing, 0 empty, 20 identical to en (pass 1: also 0 missing). Products: ar 0 missing everywhere; identical to en 0 to 19 (marketplace-ops 19 is the highest).

## 3. Clinic main catalogue detail (MEASURED-SCRATCH)

| Item | Pass 2 (`c4f6658ab`) | Pass 1 (`f7fe4ea3`) | Delta |
|---|---|---|---|
| en leaves | 6,844 | 6,818 | +26 |
| fr / es missing | 0 / 0 | 0 / 0 | 0 |
| Empty values | 0 / 0 | 0 / 0 | 0 |
| Extra plural variants (fr, es) | 20 | 20 | 0 |
| Held by repo T3 rule (not served) | 963 | 942 | +21 (all financial: 572 to 593) |
| Served as machine draft | 5,862 | 5,857 | +5 |

Held by class, pass 2: clinical 271, financial 593, legal 89, onboarding 10, other 0. Served machine draft by class: clinical 1,517, financial 456, legal 35, onboarding 280, other 3,574 (the 26 new en keys are mostly financial: +21 held, +5 served).

Untranslated-copy top namespaces (first path segment of the key, count of identical-to-en values):

| Locale | Total | Top namespaces |
|---|---|---|
| fr | 244 | `nurse` 31, `admin` 29, `patients` 13, `platform` 11, `encounters` 10, `plans` 7, `enterpriseOrg` 6, `forms` 6 |
| es | 105 | `admin` 16, `plans` 7, `encounters` 6, `platform` 6, `nurse` 5, `app` 3, `auth` 3, `migrationHub` 3 |

Most are proper nouns, payment method names (for example `admin.billing.invoices.methodFawry`, `methodInstapay`) and short codes; identical-to-en is a native-review worklist signal, not a defect count (same caveat as pass 1). The full key lists are in the JSON printed by `scripts/i18n-parity-report.mjs` (`clinicMainCatalogue.locales.fr|es.sameValue`).

## 4. Inline feature modules and missing items (MEASURED-SCRATCH)

- 21 wording modules (pass 1: 21), 2,337 en keys (pass 1: 2,335; `kiosk-strings` 53 to 55). 20 of 21 ship fr and es catalogues.
- Missing: 1 key per locale, `form.days` in `apps/web/src/features/platform/platform-markets-strings` (fr and es JSON, line 99 holds `"days"`; en `.ts` line 40). The script reports it missing and lists `form.days.0` to `form.days.6` as extra. The en `.ts` holds a weekday array at line 30 (`days: [...]`), so this looks like a flatten collision between two `days` shapes, not a real gap (UNVERIFIED; cause not confirmed). Same as pass 1.
- English-only: `apps/web/src/features/dashboard/twinlit-strings`, 22 keys, fr and es both fall back to English (unchanged from pass 1).
- Held per module matches pass 1 where the pass 1 table was read (kiosk 5). `radiology-referrals/radiology-referrals-strings` (85 en keys, all 85 held in fr and es, markers: none) is part of the 21 wording modules; its pass 1 row was not re-read (UNVERIFIED). The +2 en keys come from `kiosk-strings` (53 to 55), both with fr and es.
- ui-components: no fr or es pack exists (`src/strings/packs.ts`), so every fr and es lookup falls back to English silently. Unchanged; this is the largest remaining structural gap.

## 5. Surfaces with a lower-bound denominator

marketplace-ops and business-mobile report 2,676 and 2,755 extra target keys (fr and es alike) because their English copy lives in inline TypeScript modules the script cannot import. Their real parity is UNVERIFIED (same as pass 1). Marketplace-ops grew 131 en keys (6,060 to 6,191) with 0 missing.

## 6. Hard-coded literals and locale formatting (MEASURED-SCRATCH, heuristic, lower bound)

| Surface | Literals (pass 2 / pass 1) | Files | Fixed-locale Intl | toLocale without locale |
|---|---|---|---|---|
| pharmacy-web | 2 / 2 | 2 | 1 | 5 |
| lab-web | 12 / 12 | 10 | 1 | 1 |
| marketplace-web | 8 / 8 | 7 | 4 | 0 |
| marketplace-ops | 34 / 34 | 16 | 7 | 8 |
| marketplace-mobile | 1 / 1 | 1 | 0 | 0 |
| business-mobile | 0 / 0 | 0 | 0 | 0 |

Dental and radiology staff web (plain JS and HTML) are not scanned (UNVERIFIED).

## 7. RTL and left/right risk (CODE-READ and MEASURED-SCRATCH, Clinic web only)

Command: `grep -rEho '\b(ml|mr|pl|pr)-[0-9]+|text-(left|right)|\b(left|right)-[0-9]+' apps/web/src --include='*.tsx'`.

- Physical-direction Tailwind utilities in `*.tsx`: 11 hits in 7 files (`left-N` 6, `text-left` 3, `right-N` 2). Top files: `features/assistant/role-assistant-widget.tsx` 2, `components/ui/dialog.tsx` 2, one each in `features/platform/platform-insights-tab.tsx`, `platform-growth-tab.tsx`, `features/operations/operations-page.tsx`. Logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `text-start`, `text-end`) are used 653 times. Whether each of the 11 sites mirrors wrongly in RTL is UNVERIFIED (position of overlays and dialog close buttons needs a visual check).
- Wording that carries left or right: 22 lines in `apps/web/src/locales/en*` contain the word left or right (`grep -rEn '"[^"]*\b(left|right)\b[^"]*"' apps/web/src/locales/en*`); the audit did not classify them one by one (UNVERIFIED which are clinical laterality, which are layout words such as "days left"). Rule to keep: clinical laterality (left eye, right arm) and imaging orientation are never mirrored; only layout direction mirrors.
- Not measured: marketplace, pharmacy, lab and dental physical-direction utilities (separate repos, not scanned in this pass).

## 8. Summary and delta versus pass 1

- fr and es key parity is unchanged: 100 percent on all JSON surfaces, 0 missing, 0 empty, 0 placeholder drift; the one missing key is a script artefact candidate.
- Clinic grew by 26 en keys with full fr and es coverage; fr identical-to-en unchanged (244), es +1 (105).
- marketplace-ops grew by 131 en keys with 0 missing; fr identical +3, es +2.
- No regression versus `products-parity-baseline.json` (ratchet exit 0).
- Open structural items (unchanged): no fr or es packs in ui-components (75 keys), `twinlit-strings` English-only (22 keys), lower-bound denominators for marketplace-ops and business-mobile, and all fr and es values remain machine draft pending the founder-held native review.
