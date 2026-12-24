# i18n parity measurement — fr/es (BK-03)

- Date: 2026-12-26 (founder-register date; machine clock 2026-12-25)
- Measured by: `kimi` (task BK-03), branch `kimi/bk-03`
- Measured revision: `origin/main` = `f7fe4ea3dcd7e137b80144ba5b0d8c74384f8557`
- Scope: `kiorly-ui-components` (read-only) and the Clinic web app (`mshall/kiorly-clinic`)
- Method label: MEASURED (counts from the script below at the stated revision); classification rule: CODE-READ + documented derivation (see §7); no automatic translations were produced or committed.

## 1. Reproduce

```
node scripts/i18n-parity-report.mjs          # summary + JSON on stdout, read-only
node scripts/i18n-parity-report.mjs <path-to-kiorly-ui-components>
node --test scripts/i18n-parity-report.test.mjs
```

Validation on 2026-12-25 (this run): the script was executed twice and the two outputs are byte-identical (`diff` clean); unit tests 10/10 pass; `node --check` clean on both files. `npm run typecheck` cannot run in this sparse worktree (the `apps/api` and `@kiorly/field-visit` workspaces are not checked out; npm exits "No workspaces found"); the script is plain ESM JavaScript not covered by any tsconfig, so the unit test and the double run are the applicable validation.

## 2. Headline numbers (per package and locale)

| Package | Locale | Denominator (en keys) | Missing keys | Empty values | Held by repo T3 rule (not served) | Served as machine-draft |
|---|---|---|---|---|---|---|
| `kiorly-ui-components` (`src/strings/packs.ts`) | fr | 75 | **75 (100%)** — no fr packs exist | n/a | n/a | n/a (falls back to English, silently) |
| `kiorly-ui-components` | es | 75 | **75 (100%)** — no es packs exist | n/a | n/a | n/a (falls back to English, silently) |
| `kiorly-ui-components` | ar | 75 | 0 | 0 | n/a | n/a (ar pack is authored, CODE-READ) |
| Clinic web main catalogue (`apps/web/src/locales`) | fr | 6,818 en leaves | **0** | 0 | 942 | 5,857 |
| Clinic web main catalogue | es | 6,818 en leaves | **0** | 0 | 942 | 5,857 |
| Clinic web main catalogue | ar | 6,818 en leaves | 0 | 0 | (rule applied for reference only: 942) | n/a (ar is outside the fr/es programme) |
| Clinic web inline feature modules (21 wording modules, 2,335 en keys) | fr | 2,335 | **1** (`platform-markets.form.days`) | 0 | 824 | 1,510 |
| Clinic web inline feature modules | es | 2,335 | **1** (same key) | 0 | 824 | 1,510 |

Notes on denominators:

- Clinic main catalogue: 6,818 flattened en leaves at the measured revision. `NEEDS_NATIVE_REVIEW_QUEUE.md` documents 6,819 keys at its 22–23 Dec snapshot; the delta is revision drift plus the queue's different counting method (UNVERIFIED exact cause). fr/es catalogues carry 20 additional ICU plural-category variants each (`_many`) that en does not need; these are counted as extra plural variants, not gaps. ar carries 45.
- fr and es main catalogues have **identical key sets** and identical counts in every row (cross-check agrees with the queue's statement that fr and es key sets match).
- ui-components: the pack ships `en` and `ar` only (`export const en`, `export const ar` in `src/strings/packs.ts`); there are no fr/es packs at all, so every fr/es lookup in any product using the pack falls back to English. The package has no `LatinReviewNotice` mechanism, so this fallback is silent. Pack classes: 1 financial (`status.PAID`-family status word), 74 other (common actions, file, deploy, sign-in wording).

## 3. Flow-class table — Clinic web main catalogue, fr and es (identical counts)

Held = key matches the runtime T3 filter `apps/web/src/lib/i18n-critical.ts` (`isCriticalKey`, exact port, CODE-READ): the key is **not served** in fr/es; the UI shows the approved English source plus the `LatinReviewNotice` (`apps/web/src/lib/i18n.ts`). Served machine-draft = present key not held: its fr/es text **is served unreviewed** (all fr/es strings are MACHINE_DRAFT at catalogue level per `NEEDS_NATIVE_REVIEW_QUEUE.md`, CODE-READ).

| Flow class | Present (per locale) | Held by repo rule | Served machine-draft | Missing | Empty |
|---|---|---|---|---|---|
| clinical | 1,788 | 271 | **1,517** | 0 | 0 |
| financial | 1,028 | 572 | **456** | 0 | 0 |
| legal (incl. consent/identity) | 124 | 89 | **35** | 0 | 0 |
| onboarding | 290 | 10 | **280** | 0 | 0 |
| other | 3,569 | 0 | **3,569** | 0 | 0 |
| **total** | **6,799** | **942** | **5,857** | 0 | 0 |

(Present = unique normalized en keys also present in the locale catalogue; 6,799 of 6,818 after ICU plural normalization. Held keys in the onboarding row are onboarding-namespace keys that also match a T3 token.)

Cross-check against the queue: `NEEDS_NATIVE_REVIEW_QUEUE.md` records Clinic web held = 947 of 6,819 (UNVERIFIED, rule-derived, 22–23 Dec snapshot). This measurement with the repo's own runtime filter gives **942 held at revision `f7fe4ea3`** (6,818-key denominator). The −5 held / −1 denominator delta is consistent with catalogue edits between the snapshots plus the different rule application; the exact split is UNVERIFIED.

## 4. Clinic inline feature modules (per module)

21 wording modules (2,335 en keys) + 15 support modules (registration/key maps, no wording of their own). 20 of 21 wording modules ship fr and es catalogues; all fr/es values are MACHINE_DRAFT per module header markers (MACHINE_DRAFT / NEEDS_HUMAN / REVIEW_PENDING, CODE-READ).

| Module | en keys | fr missing | es missing | held (per locale) | Draft marker in source |
|---|---|---|---|---|---|
| `command-center/command-center-i18n` | 104 | 0 | 0 | 8 | MACHINE_DRAFT |
| `credits/credits-strings` | 69 | 0 | 0 | 69 | NEEDS_HUMAN |
| `dashboard/twinlit-strings` | 22 | **22 (ENGLISH-ONLY)** | **22 (ENGLISH-ONLY)** | n/a | none ("French and Spanish show English until reviewed") |
| `growth/b2b-strings` | 35 | 0 | 0 | 0 | none |
| `growth/growth-strings` | 295 | 0 | 0 | 43 | none |
| `growth/provider-marketing-strings` | 136 | 0 | 0 | 39 | none |
| `kiorly/kiorly-connect-strings` | 99 | 0 | 0 | 13 | none |
| `kiorly/kiorly-door-strings` | 57 | 0 | 0 | 2 | none |
| `kiorly/kiorly-marketing-strings` | 73 | 0 | 0 | 7 | NEEDS_HUMAN |
| `kiosk/kiosk-strings` | 53 | 0 | 0 | 5 | NEEDS_HUMAN |
| `lab-orders/lab-orders-strings` | 207 | 0 | 0 | 207 | none |
| `passport-portal/portal-strings` (locale record in TS) | 21 | 0 | 0 | 1 | MACHINE_DRAFT |
| `passport-v2/patient-360-strings` (locale record in TS) | 28 | 0 | 0 | 1 | MACHINE_DRAFT, REVIEW_PENDING |
| `patients/identity/identity-strings` | 180 | 0 | 0 | 9 | NEEDS_HUMAN |
| `patients/onboarding/onb-strings` | 196 | 0 | 0 | 10 | NEEDS_HUMAN |
| `patients/onboarding/onboarding-strings` | 139 | 0 | 0 | 24 | NEEDS_HUMAN |
| `pay/pay-strings` | 144 | 0 | 0 | 144 | NEEDS_HUMAN |
| `plan-billing/plan-billing-strings` | 143 | 0 | 0 | 143 | NEEDS_HUMAN |
| `platform/platform-markets-strings` | 146 | **1 (`form.days`)** | **1 (`form.days`)** | 12 | MACHINE_DRAFT |
| `promotions/promotions-strings` | 103 | 0 | 0 | 2 | NEEDS_HUMAN |
| `radiology-referrals/radiology-referrals-strings` | 85 | 0 | 0 | 85 | none |

Whole-module holds (namespace-level, everything held): `lab-orders` 207, `pay` 144, `plan-billing` 143, `radiology-referrals` 85, `credits` 69 — per locale. Total held across inline modules: 824 per locale; total served machine-draft: 1,510 per locale.

## 5. Gaps ranked by exposure

Rule under test: clinical, financial, legal and onboarding flows must not silently fall back. A held key is a signposted fallback (English + notice), not silent. A served machine-draft is unreviewed text shown as if final.

| # | Gap | Size (per locale) | Class | Why it matters |
|---|---|---|---|---|
| 1 | Clinical wording served as machine-draft (main catalogue) | **1,517 keys** | clinical | Largest unreviewed clinical surface: only 271 of 1,788 clinical-class keys are held by the repo rule; the rest is served to patients/clinicians unreviewed. |
| 2 | Onboarding wording served as machine-draft | **280 keys** (10 held) | onboarding | Registration, signup, pre-arrival and MFA-enrolment flows are almost entirely unreviewed and almost entirely **not** held — no fallback notice on a first-run surface. |
| 3 | Financial wording served as machine-draft | **456 keys** (572 held) | financial | Invoices, deposits, claims-adjacent wording outside the held namespaces/tokens is served unreviewed. |
| 4 | ui-components pack absent in fr/es | **75 keys (100%)** | 1 financial, 74 other | Silent English fallback in every product consuming the shared pack (sign-in, file, deploy, status wording); no notice mechanism in the package. |
| 5 | Generic T1/T2 copy served as machine-draft | **3,569 keys** | other | Largest volume, lowest severity; the queue plans native review for these after the T3 queues. |
| 6 | Legal/consent wording served as machine-draft | **35 keys** (89 held) | legal | Small residue outside the held rule (e.g. consent-adjacent keys in non-held namespaces). |
| 7 | Inline module gaps | **1 key** (`platform-markets.form.days`) fr + es | other | Single key missing in both Latin catalogues; the en `{{count}}`-style days label falls back silently. |
| 8 | English-only inline surface | **22 keys** (`dashboard/twinlit-strings`) | other | Home-dashboard widget has no fr/es catalogues at all; fr/es users see English silently. |

The inline-module held totals (824) and main-catalogue held totals (942) are additive at runtime (`heldCriticalCount()` accumulates both): **1,766 held keys per locale**, everything else present is served as machine-draft.

## 6. Machine-draft accounting (counted separately from human-reviewed)

- **fr/es main catalogue:** every present string is MACHINE_DRAFT at catalogue level per `NEEDS_NATIVE_REVIEW_QUEUE.md` (CODE-READ). Human-reviewed fr/es strings in the main catalogue: **0 documented**. The catalogues carry **no per-value marker** — a full-text search of `fr.json`/`es.json` for marker-like strings finds only legitimate content words (e.g. the `Draft` status, `draftReady`) — so per-key draft status is UNVERIFIED and no finer-grained claim is made.
- **fr/es inline modules:** draft status is documented per module in TS header comments: 13 of 21 wording modules carry explicit markers (`MACHINE_DRAFT`/`NEEDS_HUMAN`/`REVIEW_PENDING`); the remaining 8 have fr/es catalogues with no marker (their draft status follows the same programme policy; per-module label UNVERIFIED from source).
- **ar:** outside the fr/es machine-draft programme; the queue covers fr/es only. ar review status is **UNVERIFIED** here (ar is complete against en: 0 missing, 0 empty).
- **ui-components en/ar packs:** authored shared wording per the packs.ts docstring (CODE-READ); no marker needed, no fr/es packs exist.
- Informational cross-check: 244 fr and 104 es values are byte-identical to the en source (proper nouns, codes, intentionally untranslated strings); identical-to-en is **not** used as a draft detector.
- **No automatic translations were produced, written or committed by this task.**

## 7. Method and classification basis

1. Flatten each catalogue to dot keys (`scripts/i18n-parity-report.mjs`, `flatten`); compare with `diffKeys`, normalizing ICU plural categories (`_one/_other/_many/...`) so extra plural-category variants are not counted as gaps. Empty/whitespace values count as missing-for-display.
2. **Held rule:** exact port of `apps/web/src/lib/i18n-critical.ts` (`CLINIC_NAMESPACES`, `TOKEN_CLASSES`, `keyTokens`, `isCriticalKey`), CODE-READ at the measured revision. Held keys are the runtime T3 set actually filtered in `apps/web/src/lib/i18n.ts`.
3. **Flow classes:** held keys keep their repo-rule class (namespaces `lab-orders/radiology-referrals/pid` → clinical; `plan-billing/pay/credits` → financial; `identity` + consent tokens → legal); non-held keys are classified by extended documented token lists (`insurance`, `claim`, `dunning`, `nurse`, `encounter`, … — the extension is a documented derivation, label UNVERIFIED) and onboarding namespaces (`onboarding`, `signup`, `prearrival`, `mfaEnroll`). The canonical token file `mshall/kiorly-workspace/_docs/i18n-fr-es/critical-keys.json` is not available in this environment; the runtime port in this repo is used instead (stronger evidence, CODE-READ).
4. Inline modules: English baselines are parsed from TS wording exports (`*En`, `en`, `EN`, and `Record<locale, strings>` locale records) with a tolerant literal parser; sibling `*.fr.json` / `*.es.json` catalogues are read via `git show origin/main:<path>` (sparse worktree). Modules whose TS is a registrar/key map only are counted as support, not wording.
5. Everything is read-only: no file writes, no network, no catalogue edits.

## 8. UNVERIFIED / not covered

- Per-key machine-draft markers in the JSON catalogues (none exist; status is per catalogue policy and per inline-module header comment only).
- Exact cause of the 942-vs-947 held delta vs the queue snapshot (revision drift vs rule difference).
- ar native-review status (outside the fr/es programme documents).
- Semantic class of individual non-held keys (extended token lists are a documented derivation, not the canonical `critical-keys.json`).
- Runtime behaviour (which screens show which keys) — this is a static catalogue measurement; the held mechanism itself is CODE-READ from `apps/web/src/lib/i18n.ts`, not exercised at runtime.
- Other Kiorly product repos (Lab, Pharmacy, Dental, Radiology, Passport, marketplace) are out of scope for BK-03; their numbers remain those of `NEEDS_NATIVE_REVIEW_QUEUE.md`.
