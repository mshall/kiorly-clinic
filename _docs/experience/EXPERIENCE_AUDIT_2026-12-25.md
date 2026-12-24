# Experience audit: inventory of every Kiorly UI surface (25 Dec 2026)

Author: W207. Status: read-only inventory, counts and ownership only. Standard: `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md` (priority scale section 9, reuse classes section 7). Register to refresh from this file: `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md` (rows marked `W207 inventory`, owned by W208).
Public repo: no secrets, no defect paths, no security detail. Specific defects, paths and line references are in the private findings file (cited by id only: F01 to F25, X1 to X8). Evidence labels: MEASURED (deterministic count over git trees and blobs), CODE-READ (read in source), UNVERIFIED (not run or not checked).

## What this is and is not
- Method: `git ls-tree`, `git grep` and `git show` on `origin/main` of each repo (no checkout, no install, no CI use, no edits to any product repo). Snapshot SHAs at the end.
- NOT measured: accessibility conformance, colour contrast, visual quality, performance, translation quality. Every test number below is a count of files that exist, not a result and not proof that a check runs in a required CI job.
- Nothing is built or run. "Mocked or incomplete" means visible in code on `origin/main`.
- No competing design system is proposed. The owner stays `mshall/kiorly-ui-components` (0.5.1).

## 1. Headline counts
| Measure | Count | Label |
|---|---|---|
| UI surfaces inventoried | 19 (plus the canonical package) across 12 repos | MEASURED |
| Surfaces that import `@kiorly/ui-components` | 1 (Provider Sites console, pinned 0.5.1) | MEASURED |
| Surfaces that declare it but import nothing | 1 (Marketplace web, pinned 0.5.0) | MEASURED |
| Repos that run `consumer-check` | 1 of 12 (Provider Sites) | CODE-READ |
| Byte-identical UI source groups spanning 2 or more repos | 71 groups, 223 instances, 152 redundant copies, about 780 KB redundant | MEASURED |
| Surfaces whose `tokens.css` differs from canonical 0.5.1 | 8 (Clinic web, Clinic docs app, Pharmacy, Lab, Marketplace web and ops, Account home, Account dev IdP UI) | MEASURED |
| Shared UI delivery paths in use | 3 packages (ui-components, vertical-framework, mobile-foundation) plus a workspace copy script | CODE-READ |
| Logo geometry variants | 1 (model files byte-identical in 9 files, 6 repos; differ from canonical by 1 code line and a comment) | MEASURED |
| Retired legacy-brand names in UI source (code level) | 68 files / 106 matches in 10 surfaces | MEASURED |
| Legacy-brand names in user-visible output (download names, calendar identifiers) | 7 files, 10 sites, 2 surfaces | CODE-READ |
| Visual-regression baselines asserted in product repos | 4 PNG (one Clinic spec, platform-named); canonical package 0 | MEASURED |
| Findings | 31 distinct (P0 1, P1 9, P2 19, P3 2); 59 instances (50 in the per-surface rows, where one finding on N surfaces counts N times, plus 9 cross-cutting) | CODE-READ |

## 2. Per-surface table
Columns: ownership lane (per `docs/MIGRATION.md` in ui-components and the claims table; individual agent names are not assumed); adoption of ui-components; UI source files (non-test); files byte-identical to a copy in another repo; legacy-brand files (code level); test files that reference axe (A), RTL (R), total spec/test files (T) under the surface path; languages declared in code; budget file present; findings by priority. For the static webs and Aesthetics the axe/RTL tests sit outside the surface path, so repo-level numbers are shown with "repo".

| Surface (repo) | Ownership lane | ui-components | UI src | Identical | Legacy | A / R / T | Locales declared | Perf budget | P0 / P1 / P2 / P3 |
|---|---|---|---|---|---|---|---|---|---|
| Clinic web incl. Nursing, Physio packs, Pay (8 files), Growth (20) (`kiorly-clinic`) | Clinic UI lane | no (copies) | 894 | 38 | 3 | 17 / 39 / 194 | ar en fr es | yes | 1 / 2 / 2 / 1 |
| Clinic docs app | Clinic UI lane | no (copies) | 26 | 13 | 0 | 0 / 0 / 0 | none | no | 0 / 1 / 0 / 0 |
| Pharmacy web (`kiorly-pharmacy`) | Pharmacy lane | no (copies) | 191 | 47 | 3 | 15 / 23 / 70 | ar en fr es | yes | 0 / 1 / 1 / 1 |
| Lab web (`kiorly-lab`) | Lab lane | no (copies) | 207 | 47 | 3 | 12 / 18 / 68 | ar en fr es | yes | 0 / 1 / 1 / 1 |
| Radiology staff web, static (`kiorly-radiology`) | Radiology lane + vertical framework | no (framework kit) | 98 | 19 | 1 | repo 7 / repo 15 / repo n/a | base en ar; es fr behind flags | no | 0 / 0 / 2 / 1 |
| Dental staff web, static (`kiorly-dental`) | Dental lane + vertical framework | no (framework kit) | 57 | 5 | 0 | repo 1 / repo 7 / 1 | base en ar; es fr behind flags | no | 0 / 0 / 2 / 0 |
| Passport UI (`kiorly-account`) | Account lane | no (own kit) | 57 | 7 | 1 | 5 / 11 / 29 | ar en, es fr | yes (repo) | 0 / 0 / 1 / 1 |
| Account home | Account lane | no (copy) | 26 | 6 | 0 | 2 / 3 / 15 | ar en, es fr | yes (repo) | 0 / 2 / 0 / 0 |
| Account site, commercial | Account lane | no (own CSS) | 129 | 47 | 0 | 5 / 3 / 34 | ar en fr es | yes (repo) | 0 / 1 / 2 / 0 |
| Account dev IdP UI (dev and test only) | Account lane | no (copy) | 70 | 4 | 1 | 0 / 1 / 54 | none | no | 0 / 1 / 0 / 1 |
| Business mobile, Expo (`kiorly-business-mobile`) | Mobile lane | no | 327 | 12 | 11 | 0 / 7 / 98 | ar en fr es | no | 0 / 1 / 2 / 1 |
| Marketplace web incl. patient Pay (3 files) (`kiorly-marketplace`) | Marketplace UI lane | declared 0.5.0, unused | 615 | 32 | 27 | 29 / 45 / 163 | ar en fr es | yes | 0 / 2 / 3 / 1 |
| Marketplace ops incl. Growth (113 files), Pay admin (12) | Marketplace UI lane | no (copies) | 611 | 26 | 17 | 38 / 56 / 148 | ar en fr es | no | 0 / 1 / 1 / 1 |
| Marketplace mobile incl. Pay (4 files) | Marketplace UI lane | no | 282 | 21 | 1 | 0 / 4 / 72 | ar en fr es | yes | 0 / 2 / 1 / 1 |
| Migration Hub web (`kiorly-migration-hub`) | Migration Hub lane | no (scaffold only) | 1 | 0 | 0 | 0 / 0 / 0 | none | no | 0 / 0 / 1 / 0 |
| Shall Control Center (`shall-control-center`) | DeepSeek (register EXP-021) | no (own design system) | 154 | 0 | 0 | 2 / 206 / 481 | none found | CI time budgets only, no UI budget | 0 / 0 / 1 / 0 |
| Provider Sites console (`kiorly-provider-sites`) | Provider-sites lane | yes (0.5.1) | 11 | 0 | 0 | 0 / 0 / 3 | en ar (fr es typed, absent) | no | 0 / 1 / 1 / 0 |
| Provider Sites renderer (public site HTML) | Provider-sites lane | no | 6 | 0 | 0 | 0 / 0 / 2 | per snapshot | no | 0 / 1 / 0 / 0 |
| Aesthetics web, reference product (`kiorly-aesthetics`) | Aesthetics lead | no (own tokens) | 54 | 0 | 0 | repo 0 / repo 5 / 0 | ar en es fr | no | 0 / 0 / 1 / 0 |
| Cross-cutting (all surfaces) | Experience owner (role pending) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | 0 / 1 / 7 / 1 |
| Totals, surface-level instances | | | | | | | | | 1 / 18 / 29 / 11 (=59 incl. cross-cutting 9; 50 per surface) |

Priority meaning (standard section 9): P0 clinical-safety or privacy defect, inaccessible critical path, mirrored clinical orientation; P1 core workflow broken for a language, direction or assistive technology, or brand or token violation on a shared component; P2 degraded or inconsistent; P3 polish. Priorities here are proposals for the coordinator. P0 here is a launch-blocking legal wording gate that already exists as an open NEEDS_HUMAN item, not a newly found code defect.

Related areas the request names, mapped to rows above (no separate app exists): Pay UI is inside Clinic web, Marketplace web, ops and mobile and Lab web; Growth is inside Clinic web, Pharmacy, Lab and Marketplace ops (largest admin surface); Passport pages are Passport UI; commercial sites are Account site and Account home; there is no standalone Growth app and no site-renderer UI beyond the console and renderer rows.

## 3. Cross-cutting findings (counts only)
| id | P | Finding | Label |
|---|---|---|---|
| F02x | P1 | Adoption gap: 1 of 19 surfaces consumes the canonical package; the migration order in `docs/MIGRATION.md` has not started | CODE-READ |
| X1 | P2 | Visual regression absent or not portable (4 platform-named baselines in product repos; 0 in the canonical package, bootstrap mode) | MEASURED |
| X2 | P2 | Performance budget files absent for Dental, Radiology, Business mobile, Provider Sites, Migration Hub, Aesthetics; enforcement in required CI UNVERIFIED for those that have files | CODE-READ |
| X3 | P2 | Two sources for tokens and registry (workspace `_brand` and ui-components, byte-identical today) and three shared UI delivery paths | CODE-READ |
| X4 | P2 | Icon and library skew: one icon library in 5 web surfaces at 3 versions, custom icons in 2 mobile apps, no shared set (register EXP-017) | MEASURED |
| X5 | P2 | `format.ts` has 8 variants in 4 repos; currency and date display policy undecided | MEASURED |
| X6 | P2 | Locale structure: key parity measured for 5 locale sets (0 missing for Clinic, Pharmacy, Lab; 4 missing for each of fr and es in Marketplace mobile); quality of fr and es unverified; shared strings pack has en and ar only | MEASURED |
| X7 | P3 | Logo model drift: 9 copies identical to each other, 1 code line and a comment from canonical | MEASURED |
| X8 | P2 | Canonical package gaps: no React Native entry, no icons, strings en and ar only, 0 visual baselines | CODE-READ |

## 4. Shared-component consolidation candidates, ranked
Rank is by redundant bytes times number of repos, weighted by the cost of the bug it prevents (the standard's section 5 procedure applies; no extraction is started by this audit). "Redundant" = bytes of the non-largest copies, matched by file name and blob (generic names make rows 4 and 9 an upper bound). File-level paths are in the private file, following the convention of `kiorly-ui-components/docs/AUDIT.md`.

| Rank | Family | Copies / repos / variants | Redundant KB | In ui-components 0.5.1 | Proposed class | Stable API possible now |
|---|---|---|---|---|---|---|
| 1 | Token bundle (tokens, shadcn bridge, Tailwind preset) | 17 / 5 / 4 | 172 | yes | RETIRE_DUPLICATE | yes, exists |
| 2 | Card kit and shell (cards, paper, shell kit, command filter, dashboard engine) | 33 / 6 / 10 | 200 | yes | RETIRE_DUPLICATE | yes, exists |
| 3 | Logo model, web and native components, logo assets | 25 / 6 / 5 | 118 | web and Preact yes, native no | RETIRE_DUPLICATE plus EXTEND_EXTENSION_POINT (native entry) | yes for web; native needs design |
| 4 | React Native kit (kit, ui, states, icon, keyboard form, layout editor, privacy cover, haptics, motion, storage, theme, paper) | 37 (name-based) / 2 main mobile repos | 138 | no (`/native` not built; separate mobile-foundation package) | EXTRACT_GENERALISE | yes after a design pass; 12 files already byte-identical between the two mobile apps |
| 5 | Sign-in family (unified sign-in, method tabs, product switch link, org identity bar, default method) | 24 / 3 / 12 | 51 | `SignInShell` pattern, different API | EXTEND_EXTENSION_POINT, security review | yes with slots |
| 6 | Numerals, page title, deploy-version banner, direction hook | 22 / 5 / 9 | 63 | yes | RETIRE_DUPLICATE | yes, exists |
| 7 | Brand backdrop and controls | 6 / 3 / 4 | 23 | no | EXTRACT_GENERALISE | probable |
| 8 | Empty, error, loading states and status pill | 4 / 2 / 4 | 10 | yes | RETIRE_DUPLICATE (status code maps stay in products) | yes, exists |
| 9 | Primitive layer (button, dialog, card, table, tabs) | 15 (name-based) / 2 / 14 | 23 | button, dialog, sheet, select yes; table and tabs no | EXTEND_EXTENSION_POINT | partly |
| 10 | Format helpers | 8 / 4 / 8 | 13 | no (date-time only) | DECISION_NEEDED (currency and date policy first) | not yet |
| 11 | Charts | 2 / 2 / 2 | 6 | yes | RETIRE_DUPLICATE | yes, exists |
| 12 | Static framework-free kit (vertical framework vs `/static`) | 1 package pair | n/a | yes (`/static`) | RETIRE_DUPLICATE after re-pin | yes, exists |
| 13 | Locale loaders (3 static or console loaders plus the Account locale package and the contracts i18n entry) | 5 implementations | n/a | `/i18n`, `/strings` (en, ar) | DECISION_NEEDED (one locale contract) | not yet |
| 14 | Health-twin panel | 6 / 3 / 6 | 8 | no | KEEP_PRODUCT_SPECIFIC until the private package stabilises | not yet |

Must stay product-local (KEEP_PRODUCT_SPECIFIC): clinical visuals and orientation logic (dental odontogram and tooth view, physio body chart, imaging quality screens, Aesthetics viewer, comparison and consent screens); money and settlement screens (Pay control, commission, credit, fees: share primitives only); the Clinic conflict-aware phone and duplicate-patient wrapper (wrap the shared phone field with slots); all product wording, status code maps, routes, and medication, consent and legal text packs; the provider public-site HTML renderer (its security contract forbids script and inline style, so it may link a stylesheet but must not import the React package); licensed marketing effects (private premium package); the Shall Control Center operator UI until the founder or coordinator decides (F18); Account dev IdP screens.

## 5. Proposed next steps (for the coordinator; none started)
1. Order of adoption follows `kiorly-ui-components/docs/MIGRATION.md` (Pharmacy, Lab, Clinic, Account, vertical framework, Marketplace last). Each step is its own small PR owned by the product lane, with `consumer-check` added to that product's CI. Rank 1, 2, 6 and 8 families are deletions, not rewrites.
2. Decide: one owner role for the Experience area; whether to retire the workspace `_brand` generator in favour of ui-components (X3); the icon decision (X4); the format policy (X5); Shall Control Center brand (F18).
3. Ship a React Native entry (rank 4) only after a design pass; until then the two mobile apps keep their 12 identical files and move together.
4. Close the P0 gate (counsel wording) through the founder gate; it is not a code task.
5. Each product lane re-runs this inventory's counting script after its adoption PR (the script is described in the private file; it is read-only).

## 6. Snapshot
`origin/main` at reading time: clinic 95ad18de, account 30ae4d71, aesthetics 19db1c7f, dental f0fbf3b9, marketplace a30f23a8, provider-sites 97c38aa9, radiology 00583e12, ui-components 4ab4c0fa (0.5.1), shall-control-center b5d7d019, business-mobile 30a38f51, lab 83bd466b, migration-hub 0145cda8, pharmacy 7850e480, workspace 9ecb4753. Counts may drift by a few files as other agents merge. Not read: backend-components, pay-contract, provider-services (no UI). The Aesthetics classification note from its lead is pending (register EXP-023 to EXP-026); nothing patent-sensitive is recorded here.
