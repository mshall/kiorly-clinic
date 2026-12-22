# Phase 2 P2 row 3 — G01 provenance re-base map (2026-12-22)

> **Status:** MAPPED — docs only · **Scope:** 9 guides × 4 locales = **36/36 articles** in `_docs/kfb-guides/bundles/clinic/guides/*.json` at `kiorly-workspace` `e0c4067b` · **As of:** 2026-12-22T15:59 GST (11:59Z) · **Branch:** `deepseek/p2-g01` (base `origin/main` `f3270cc2c576d817c7dd73fa1025dc6b9d69bb7f`) · **Files:** this map + `phase2-p2-g01-provenance-map-2026-12-22.json` · **Evidence label:** BUILT (docs); 0 product edits.

**One-line key result:** All 36 Clinic guide articles are owned by the **Clinic web app repo `mshall/kiorly-clinic`**, file **`apps/web/src/app/router.tsx`** — **not** `kiorly-marketplace` (that repo has no `apps/web/src/app/router.tsx` at main `78a453b4` nor at stage-4 branch `1af22eca`) and **not** `kiorly-provider-services` (API-only route inventory, no page router). 36/36 rows have owning repo + real `file:line` + recorded deep link; **16/36 deep links (4 guides) match a declared router literal, 20/36 (5 guides) do not** and the verified real route is given with its line.

## 0. Summary counts

| Measure | Count |
|---|---:|
| Guides in scope | 9 |
| Locales (ar, en, fr, es) | 4 |
| Articles in scope (`g.clinic.<name>.index.<locale>.json`) | **36** |
| Articles with owning repo + real source path (`file:line`) + recorded deep link | **36/36** |
| Owned by `kiorly-clinic` (Clinic web app, `apps/web/src/app/router.tsx`) | **36/36** |
| Owned by `kiorly-marketplace` | **0/36** |
| Owned by `kiorly-provider-services` (provider-served pages) | **0/36** |
| Deep-link literal matches a declared route (`MATCH`) | **16/36** = 4 guides × 4 locales |
| Deep-link literal not declared; real route supplied with line (`MISMATCH`) | **20/36** = 5 guides × 4 locales |
| Owning repo / source path UNVERIFIED | **0/36** |
| Provider paths guessed | **0** |
| Provider paths UNVERIFIED | **0** (no guide is provider-served; nothing claimed) |
| UNCERTAIN marks (bundle copy / intended target, not ownership) | 6 guide-level items + 1 copy group (§7) |

- Every row's `guide.start.openShortcut.deepLink` equals its `matrix.json` row `deepLink` (asserted for all 36 pairs). Exactly 36 of the 604 matrix rows have a `deepLink` other than `/` — these 36 articles.
- All 36 articles are `reviewStatus: MACHINE_DRAFT`, `devices: ["web"]`; taskIds are the 9 `CLN.*:index` tasks in `inventory.json`.
- Guide-level evidence, including the exact real route line and the Clinic-page proof lines, is in §3; the 36-row per-article table is in §4; the complete machine-readable rows (with guide-file blob SHA and sha256 per article) are in the JSON beside this file.

## 1. Owner correction — "marketplace `apps/web/src/app/router.tsx`" is mis-attributed in the plan

The plan (`_docs/service-separation/phase2-plan-2026-12-21.md` §5) and the row text say *marketplace `apps/web/src/app/router.tsx` vs the provider repo route table*. Checked against the real repos at the SHAs in §6:

- **`kiorly-marketplace` has no `apps/web/src/app/router.tsx`.** `git cat-file -e 78a453b4:apps/web/src/app/router.tsx` fails on `origin/main` (`78a453b4aebfede3f0f10e0f4e1c3fadce17c975`) and on stage-4 branch `agent/psvc-stage4-delete` (`1af22ecad12a0b7ef051aa2cb6ed6a4d7fa9f730`). Its web app is Vite + React Router JSX: routes are declared in `apps/web/src/App.tsx` `<Routes>` (line 155) — `/signin` (160), `/join` (161), `/invite/:code` (217), `/pro/legal/:id` (248), …; **none of the 9 guide deep links** (`/login`, `/signup`, `/pricing`, `/switch`, `/legal`, `/check-in`, `/invite`, `/sign-in`, `/reset`) occurs as a route literal in marketplace `apps/web/src` (`git grep -F` → 0 hits). Marketplace's public route table `apps/web/src/public/routes.ts` (`PUBLIC_ROUTES`) has no pricing/legal page types either.
- **Stage 4 does not change this.** `git diff --stat 78a453b4..1af22eca` = 699 files, 692 under `apps/api`, **0 under `apps/web`**; no `createBrowserRouter` in marketplace `apps/web/src` at either revision. Stage 4 removes/moves the marketplace API provider zone; it does not move or delete these screens.
- **The real file is in `mshall/kiorly-clinic`** (the Clinic product repo): `apps/web/src/app/router.tsx` at `f3270cc2` is 434 lines, git blob `55cb01b454409190a439e7f5298cf94ec3b8ada8`, sha256 `fcef42a3c18c02163c053b8a9176f45da733fcdbacd6e0168ccf4dea579dc85c`. `createBrowserRouter` at line 183; it declares the route for **all nine screens** at lines **184, 187, 189, 190, 193, 214, 283 (+217), 218, 219** (see §3). This is the file that was checked line-by-line — no heuristic-only pass.
- This agrees with the r2 caveat: `_docs/kfb-guides/plans/acceptance-gap-report-r2.md` lines 99–104 called `apps/web/src/app/router.tsx` "a **Clinic product-repo path** (`mshall/kiorly-clinic`)"; `capture-feasibility.md` line 77 said route confirmation was UNVERIFIED until checked in the Clinic repo; the Clinic host for capture is `clinics.test.kiorly.com` (`capture-feasibility.md:77`).
- **Re-base instruction:** keep `inventory.derivedFrom[0] = {kind:"route-table", path:"apps/web/src/app/router.tsx"}` but pin it to **`mshall/kiorly-clinic@f3270cc2`** (repo attribution Kiorly Clinic, not marketplace). KFB G01 (`platform/kfb-guides/acceptance/gates.mjs:35-39`) only schema-validates `inventory` and rejects `derivedFrom` paths matching `/matrix|guides?\//i`; it never stats the file — the real-file check is this map, not the gate.

## 2. Provider repo check — 0/36 provider-owned

Read from `mshall/kiorly-provider-services` `main` `3777163f1c826395954bc3474d6c7714d986982c` (fresh temp fetch of `main`; working files were read at the provider worktree that is on that exact SHA, OpenAPI blob `43bf48a31c85d9126ea9d2cecbbb124c3a6951e6`). Note `/tmp/provider-main` checkout itself is stale at `9d8d8451`; the remote `main` is `3777163f`.

- **Provider route inventory is API-only:** `apps/api/openapi/kiorly-provider.v1.openapi.json` has **738 paths, all under `/api/v1`** (48 `@Controller` classes in `apps/api/src`). A segment scan for `login|signup|sign-in|pricing|switch|legal|check-in|invite|reset-password|forgot-password` matches only `/api/v1/professional/organizations/legal/{organizationId}` — an API operation, not a page. `apps/api/src/app.setup.ts:17` root exclusions are `r/:code`, `q/:code`, `a/:id`, `appointment/:id` — none of the guide links.
- **Provider has no page router:** `apps/web` at `3777163f` has 16 files, all components under `src/features/my-website` (6), `src/features/provider-application` (5), `src/features/website-domains` (5) — no entry, no `createBrowserRouter`, no `<Route>`, no `apps/web/src/app/router.tsx`. `apps/widget` is the embeddable widget (11 app files; calls `/widget/v1/session`, `/widget/v1/config`) — no page route for any guide.
- **Result:** **0/36 provider-owned**. **No provider path was guessed; there is no provider path to mark UNVERIFIED.** Had any guide resolved to a provider-served page (provider sites, widget, onboarding), the provider repo exposes only an API route inventory (no page-route table to check against), so that row would have been marked `UNVERIFIED` with the candidate provider path named — none arose.
- **Stage-4 caveat:** `agent/psvc-stage4-delete` (`1af22eca`) is ahead of marketplace `main` (`78a453b4`) and **not merged to main at read time** (`git ls-remote` run 2026-12-22 ~15:5x GST). "After stage 4" was therefore checked on the stage-4 branch tree for marketplace and on provider `main` `3777163f`; the marketplace ownership answer is identical on main and on the stage-4 branch (no router, no file).

## 3. Deep-link check against the real Clinic router — the material finding

**Rule used:** a recorded deep link resolves only if it matches a declared `path:` literal in `apps/web/src/app/router.tsx` (exact, or tokenised where the router declares `:param` and the link supplies a value). The SPA fallback returns `index.html` with HTTP 200 for **any** path (`capture-feasibility.md:77`), so a 200 is not evidence; only the route table is. The `path:` inventory of `router.tsx` (434 lines, all 150 path literals parsed) contains **no** literal `/sign-in`, `/reset`, `/legal`, `/check-in`, or `/invite`.

| Verdict | Guides | Articles | Meaning |
|---|---|---:|---|
| **MATCH** | login, signup, pricing, switch | 16/36 | Recorded deep link equals a declared Clinic route literal at the cited line |
| **MISMATCH** | legal, check-in, invite, forgot-password, reset-password | 20/36 | Recorded deep link is **not declared**; the real route that serves the described screen is given with its exact line (below). Bundle deep link needs correction; owning repo/file:line stays verified |

| Guide ID | Task ID | Recorded deep link | Link check | Source (real file:line) | Declared route | Component | Evidence notes (incl. UNCERTAIN) |
|---|---|---|---|---|---|---|---|
| `g.clinic.login.index` | `CLN.LOGIN:index` | `/login` | **MATCH** | `apps/web/src/app/router.tsx:184` | `/login` | LoginPage | Exact literal match. LoginPage renders the Sign in form (auth.signIn = "Sign in", en.json:278; login-page.tsx:221,294-296). |
| `g.clinic.signup.index` | `CLN.SIGNUP:index` | `/signup` | **MATCH** | `apps/web/src/app/router.tsx:187` | `/signup` | SignupPage | Exact literal match. /login links here via "create your clinic account" (login-page.tsx:302). Final button copy differs from guide label "Create account" (signup-page.tsx:301 = "Create clinic & sign in"); MACHINE_DRAFT copy UNCERTAIN. |
| `g.clinic.pricing.index` | `CLN.PRICING:index` | `/pricing` | **MATCH** | `apps/web/src/app/router.tsx:189` | `/pricing` | MarketingHomePage | Exact literal match. Pricing section is MarketingHomePage #pricing (marketing-home-page.tsx:138-139). Guide label "Contact sales" not found in Clinic web; closest is "Book a demo" mailto (marketing-home-page.tsx:113) -> copy UNCERTAIN. |
| `g.clinic.switch.index` | `CLN.SWITCH:index` | `/switch` | **MATCH** | `apps/web/src/app/router.tsx:190` | `/switch` | KiorlySwitchLandingPage | Exact literal match, but this is the public Switch landing page (kiorly-switch-landing-page.tsx:41); the wizard is /migration (router.tsx:191) and /switch/migrate (router.tsx:192), both MigrationWizardPage. Guide's "migration hub with jobs" may mean the wizard -> screen UNCERTAIN. |
| `g.clinic.legal.index` | `CLN.LEGAL:index` | `/legal` | **MISMATCH** | `apps/web/src/app/router.tsx:193` | `/legal/:docId` | LegalDocumentPage | Recorded /legal is NOT declared (no index route). Only declared legal route is /legal/:docId (LegalDocumentPage, legal-document-page.tsx:8,14 requires docId). Canonical doc ids: terms_of_service, subscription_terms, kiorly_marketplace_fees, dpa, patient_privacy_notice, acceptable_use, refund_policy (api legal-catalog.ts:4-12). Which docId the guide's "Privacy" step intends is UNCERTAIN; docId missing from deep link. |
| `g.clinic.check-in.index` | `CLN.CHECK-IN:index` | `/check-in` | **MISMATCH** | `apps/web/src/app/router.tsx:214` | `/check-in/:token` | PublicPrearrivalPage | Recorded /check-in is NOT declared; token is mandatory (public-prearrival-page.tsx:22,31). Real links are built as /check-in/${token} (api prearrival.ts:40-42). Route exists regardless of flag; API prearrival flow is gated by launch-locked flag clinic.prearrival_checkin (prearrival.service.ts:13,31). Token absent from deep link. |
| `g.clinic.invite.index` | `CLN.INVITE:index` | `/invite` | **MISMATCH** | `apps/web/src/app/router.tsx:283` | `/team` | TeamPage -> StaffInvitationsPanel | Recorded /invite is NOT declared. /invite/:token (router.tsx:217 -> AcceptInvitationPage) is the invitee accept page, not the invite form the guide describes (contact + role + Send invitation + pending row). The described form is /team (nested child of "/" at router.tsx:272; TeamPage team-page.tsx:9 -> StaffInvitationsPanel; send button staff-invitations-panel.tsx:98-100; pending list :121-124). Invite accept links are built as /invite/${token} (invitations.service.ts:90). Whether the guide intends /team is UNCERTAIN (MACHINE_DRAFT). |
| `g.clinic.forgot-password.index` | `CLN.FORGOT-PASSWORD:index` | `/sign-in` | **MISMATCH** | `apps/web/src/app/router.tsx:218` | `/forgot-password` | ForgotPasswordPage | Recorded /sign-in is NOT declared anywhere in router.tsx. Sign-in page is /login (router.tsx:184); it links "Forgot password?" to /forgot-password (login-page.tsx:298), which renders ForgotPasswordPage (router.tsx:218). Guide step s01 = open sign-in then choose Forgot password -> start /login, target /forgot-password. Submit label actual "Send reset link or code" vs guide "Send reset link" -> copy UNCERTAIN. |
| `g.clinic.reset-password.index` | `CLN.RESET-PASSWORD:index` | `/reset` | **MISMATCH** | `apps/web/src/app/router.tsx:219` | `/reset-password` | ResetPasswordPage | Recorded /reset is NOT declared. Real route is /reset-password (router.tsx:219 -> ResetPasswordPage, reads ?token= at reset-password-page.tsx:14-15); the email link is built as /reset-password?token=... (api auth-password-reset.service.ts:63). Guide label "Save password" vs actual "Update password" (auth.reset.submit) -> copy UNCERTAIN. |

**Key corrections at a glance (guide-level; each applies to all 4 locales):**

| Guide | Recorded link | Real Clinic route (router.tsx line) | Why |
|---|---|---|---|
| legal | `/legal` | `/legal/:docId` — `apps/web/src/app/router.tsx:193` | `:docId` is required; no `/legal` index route. `LEGAL_DOC_IDS` = `terms_of_service`, `subscription_terms`, `kiorly_marketplace_fees`, `dpa`, `patient_privacy_notice`, `acceptable_use`, `refund_policy` (`apps/api/src/legal/legal-catalog.ts:4-12`). Which doc the guide's "Privacy" step means is **UNCERTAIN**. |
| check-in | `/check-in` | `/check-in/:token` — `apps/web/src/app/router.tsx:214` | Token mandatory (`public-prearrival-page.tsx:22,31`); links are built `/check-in/${token}` (`apps/api/src/scheduling/prearrival.ts:40-42`). Flow gated by launch-locked flag `clinic.prearrival_checkin` (`prearrival.service.ts:13,31`). |
| invite | `/invite` | `/team` — `apps/web/src/app/router.tsx:283` | The described form (contact + role + "Send invitation" + pending row) is `TeamPage` → `StaffInvitationsPanel` (`team-page.tsx:9`; `staff-invitations-panel.tsx:72-100,121-124`). `/invite/:token` (line 217) is `AcceptInvitationPage` — the invitee's accept page, links built `/invite/${token}` (`invitations.service.ts:90`). Whether the guide intends `/team` is **UNCERTAIN**. |
| forgot-password | `/sign-in` | `/forgot-password` — `apps/web/src/app/router.tsx:218` | `/sign-in` is not declared; sign-in page is `/login` (line 184), which links "Forgot password?" → `/forgot-password` (`login-page.tsx:298`) rendering `ForgotPasswordPage` (line 218). Guide step s01 = start `/login`, then `/forgot-password`. |
| reset-password | `/reset` | `/reset-password` — `apps/web/src/app/router.tsx:219` | `/reset` is not declared. `ResetPasswordPage` reads `?token=` (`reset-password-page.tsx:14-15`); the email link is built `${webBaseUrl()}/reset-password?token=…` (`apps/api/src/auth/auth-password-reset.service.ts:63`). |

## 4. Per-article map — 36 rows (9 guides × 4 locales)

Rules for reading the table: **Deep link (recorded)** is the literal in the guide's `start.openShortcut.deepLink` and the matrix row `deepLink` (equal for all 36). **Source path (real file:line)** is the route declaration in `kiorly-clinic` at `f3270cc2` for the screen the guide describes — for `MISMATCH` rows this is the verified real route, not the recorded (undeclared) literal. **Declared route at line** is the literal at that line. **Link check** = whether the recorded link equals that declared literal. Every row: owning repo = `kiorly-clinic`; marketplace-owned = no; provider-owned = no (checked, §2); UNVERIFIED = none.

| # | Guide ID | Locale | Task ID | Deep link (recorded) | Owning repo | Source path (real file:line) | Declared route at line | Link check |
|---:|---|---|---|---|---|---|---|---|
| 1 | `g.clinic.login.index` | ar | `CLN.LOGIN:index` | `/login` | `kiorly-clinic` | `apps/web/src/app/router.tsx:184` | `/login` | **MATCH** |
| 2 | `g.clinic.login.index` | en | `CLN.LOGIN:index` | `/login` | `kiorly-clinic` | `apps/web/src/app/router.tsx:184` | `/login` | **MATCH** |
| 3 | `g.clinic.login.index` | fr | `CLN.LOGIN:index` | `/login` | `kiorly-clinic` | `apps/web/src/app/router.tsx:184` | `/login` | **MATCH** |
| 4 | `g.clinic.login.index` | es | `CLN.LOGIN:index` | `/login` | `kiorly-clinic` | `apps/web/src/app/router.tsx:184` | `/login` | **MATCH** |
| 5 | `g.clinic.signup.index` | ar | `CLN.SIGNUP:index` | `/signup` | `kiorly-clinic` | `apps/web/src/app/router.tsx:187` | `/signup` | **MATCH** |
| 6 | `g.clinic.signup.index` | en | `CLN.SIGNUP:index` | `/signup` | `kiorly-clinic` | `apps/web/src/app/router.tsx:187` | `/signup` | **MATCH** |
| 7 | `g.clinic.signup.index` | fr | `CLN.SIGNUP:index` | `/signup` | `kiorly-clinic` | `apps/web/src/app/router.tsx:187` | `/signup` | **MATCH** |
| 8 | `g.clinic.signup.index` | es | `CLN.SIGNUP:index` | `/signup` | `kiorly-clinic` | `apps/web/src/app/router.tsx:187` | `/signup` | **MATCH** |
| 9 | `g.clinic.pricing.index` | ar | `CLN.PRICING:index` | `/pricing` | `kiorly-clinic` | `apps/web/src/app/router.tsx:189` | `/pricing` | **MATCH** |
| 10 | `g.clinic.pricing.index` | en | `CLN.PRICING:index` | `/pricing` | `kiorly-clinic` | `apps/web/src/app/router.tsx:189` | `/pricing` | **MATCH** |
| 11 | `g.clinic.pricing.index` | fr | `CLN.PRICING:index` | `/pricing` | `kiorly-clinic` | `apps/web/src/app/router.tsx:189` | `/pricing` | **MATCH** |
| 12 | `g.clinic.pricing.index` | es | `CLN.PRICING:index` | `/pricing` | `kiorly-clinic` | `apps/web/src/app/router.tsx:189` | `/pricing` | **MATCH** |
| 13 | `g.clinic.switch.index` | ar | `CLN.SWITCH:index` | `/switch` | `kiorly-clinic` | `apps/web/src/app/router.tsx:190` | `/switch` | **MATCH** |
| 14 | `g.clinic.switch.index` | en | `CLN.SWITCH:index` | `/switch` | `kiorly-clinic` | `apps/web/src/app/router.tsx:190` | `/switch` | **MATCH** |
| 15 | `g.clinic.switch.index` | fr | `CLN.SWITCH:index` | `/switch` | `kiorly-clinic` | `apps/web/src/app/router.tsx:190` | `/switch` | **MATCH** |
| 16 | `g.clinic.switch.index` | es | `CLN.SWITCH:index` | `/switch` | `kiorly-clinic` | `apps/web/src/app/router.tsx:190` | `/switch` | **MATCH** |
| 17 | `g.clinic.legal.index` | ar | `CLN.LEGAL:index` | `/legal` | `kiorly-clinic` | `apps/web/src/app/router.tsx:193` | `/legal/:docId` | **MISMATCH** |
| 18 | `g.clinic.legal.index` | en | `CLN.LEGAL:index` | `/legal` | `kiorly-clinic` | `apps/web/src/app/router.tsx:193` | `/legal/:docId` | **MISMATCH** |
| 19 | `g.clinic.legal.index` | fr | `CLN.LEGAL:index` | `/legal` | `kiorly-clinic` | `apps/web/src/app/router.tsx:193` | `/legal/:docId` | **MISMATCH** |
| 20 | `g.clinic.legal.index` | es | `CLN.LEGAL:index` | `/legal` | `kiorly-clinic` | `apps/web/src/app/router.tsx:193` | `/legal/:docId` | **MISMATCH** |
| 21 | `g.clinic.check-in.index` | ar | `CLN.CHECK-IN:index` | `/check-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:214` | `/check-in/:token` | **MISMATCH** |
| 22 | `g.clinic.check-in.index` | en | `CLN.CHECK-IN:index` | `/check-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:214` | `/check-in/:token` | **MISMATCH** |
| 23 | `g.clinic.check-in.index` | fr | `CLN.CHECK-IN:index` | `/check-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:214` | `/check-in/:token` | **MISMATCH** |
| 24 | `g.clinic.check-in.index` | es | `CLN.CHECK-IN:index` | `/check-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:214` | `/check-in/:token` | **MISMATCH** |
| 25 | `g.clinic.invite.index` | ar | `CLN.INVITE:index` | `/invite` | `kiorly-clinic` | `apps/web/src/app/router.tsx:283` | `/team` | **MISMATCH** |
| 26 | `g.clinic.invite.index` | en | `CLN.INVITE:index` | `/invite` | `kiorly-clinic` | `apps/web/src/app/router.tsx:283` | `/team` | **MISMATCH** |
| 27 | `g.clinic.invite.index` | fr | `CLN.INVITE:index` | `/invite` | `kiorly-clinic` | `apps/web/src/app/router.tsx:283` | `/team` | **MISMATCH** |
| 28 | `g.clinic.invite.index` | es | `CLN.INVITE:index` | `/invite` | `kiorly-clinic` | `apps/web/src/app/router.tsx:283` | `/team` | **MISMATCH** |
| 29 | `g.clinic.forgot-password.index` | ar | `CLN.FORGOT-PASSWORD:index` | `/sign-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:218` | `/forgot-password` | **MISMATCH** |
| 30 | `g.clinic.forgot-password.index` | en | `CLN.FORGOT-PASSWORD:index` | `/sign-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:218` | `/forgot-password` | **MISMATCH** |
| 31 | `g.clinic.forgot-password.index` | fr | `CLN.FORGOT-PASSWORD:index` | `/sign-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:218` | `/forgot-password` | **MISMATCH** |
| 32 | `g.clinic.forgot-password.index` | es | `CLN.FORGOT-PASSWORD:index` | `/sign-in` | `kiorly-clinic` | `apps/web/src/app/router.tsx:218` | `/forgot-password` | **MISMATCH** |
| 33 | `g.clinic.reset-password.index` | ar | `CLN.RESET-PASSWORD:index` | `/reset` | `kiorly-clinic` | `apps/web/src/app/router.tsx:219` | `/reset-password` | **MISMATCH** |
| 34 | `g.clinic.reset-password.index` | en | `CLN.RESET-PASSWORD:index` | `/reset` | `kiorly-clinic` | `apps/web/src/app/router.tsx:219` | `/reset-password` | **MISMATCH** |
| 35 | `g.clinic.reset-password.index` | fr | `CLN.RESET-PASSWORD:index` | `/reset` | `kiorly-clinic` | `apps/web/src/app/router.tsx:219` | `/reset-password` | **MISMATCH** |
| 36 | `g.clinic.reset-password.index` | es | `CLN.RESET-PASSWORD:index` | `/reset` | `kiorly-clinic` | `apps/web/src/app/router.tsx:219` | `/reset-password` | **MISMATCH** |

## 5. Capture-config cross-check (ws #478, `e0c4067b`)

Read from `platform/kfb-guides/capture/clinic/` at `kiorly-workspace` `e0c4067b` (the PR #478 head `43492efa`; guide JSONs unchanged between `014e75f2` and `e0c4067b`: `git diff --stat 014e75f2 e0c4067b -- _docs/kfb-guides` is empty, so #478 added capture config only).

- **`inputs/routes.json` is not a product route table.** Its content is exactly `["/", "/login", "/signup", "/pricing", "/switch", "/legal", "/check-in", "/invite", "/sign-in", "/reset"]` — the set of candidate guide deep links plus `/`. Five of those nine guide links (`/legal`, `/check-in`, `/invite`, `/sign-in`, `/reset`) are **not declared** in Clinic `router.tsx`; the real `/reset-password` is absent. Feeding this file to KFB G21 (`acceptance/gates.mjs:175-180`, which compares row `deepLink` strings to `--routes` after normalising `{}` params) only proves the bundle is self-consistent with its own candidate list — **not** that deep links point at real product routes. Fix before treating G21 as provenance: generate `routes.json` from a real export of Clinic `apps/web/src/app/router.tsx` paths (params normalised), which would currently reject 5 of the 9 guide links. UNCERTAIN for G21.
- **`registry/selectors.clinic.json`**: 31 entries, **all `presentInProduct: false`**; its note says the Clinic product repo was absent from the worktree so no hook is verified. Confirmed: `data-kfb-id` occurrences in Clinic `apps/web/src` = **0**. Selector hooks are UNVERIFIED in the product (docs-only map; no product edits).
- **`scenarios/invite.json`**: `startPath: "/invite"`, `sourceView: "InvitePage"` / `"InvitePage.Form"`. `/invite` is not a declared route; `/invite/:token` (line 217) is `AcceptInvitationPage`, while the described invite form is `/team` (line 283). The scenario is UNCERTAIN/needs correction with the bundle deep link.
- `kfb.capture.json` has `"sources": {}` and `build.gitSha` all zeros — drift hashes not populated (not part of this row; noted for provenance completeness).

## 6. Sources and revisions used

| Source | Repo (remote) | Revision (SHA) | How read | Used for |
|---|---|---|---|---|
| Bundle + capture config | `mshall/kiorly-workspace` | **`e0c4067ba0f9e81ab8fd5d5a66f30b4721e94802`** (`origin/main`, PR #478 merge; head `43492efa`) | Fresh temp clone + `git fetch` of `main`; the shared `kx-depth/v6-workspace` clone stayed untouched (its checkout is on `v6/closure32-wave58` `dc657ef0` and has no bundle) | 36 guide JSONs, `inventory.json` (151 tasks), `matrix.json` (604 rows), capture config |
| Owning repo / route table | `mshall/kiorly-clinic` | **`f3270cc2c576d817c7dd73fa1025dc6b9d69bb7f`** (`origin/main`, base of `deepseek/p2-g01`) | Read directly in this worktree (clean at base before this doc) | `apps/web/src/app/router.tsx` (434 lines, blob `55cb01b4…`, sha256 `fcef42a3…`) + page/API evidence lines |
| Marketplace check | `mshall/kiorly-marketplace` | `origin/main` **`78a453b4aebfede3f0f10e0f4e1c3fadce17c975`**; stage-4 branch `agent/psvc-stage4-delete` **`1af22ecad12a0b7ef051aa2cb6ed6a4d7fa9f730`** | Read-only in the marketplace clone; `git ls-remote` confirmed main is `78a453b4` | Proved `apps/web/src/app/router.tsx` absent in both trees; 0/36 marketplace-owned |
| Provider check | `mshall/kiorly-provider-services` | **`3777163f1c826395954bc3474d6c7714d986982c`** (`main`) | Fresh temp fetch of `main` + provider worktree on that SHA (read-only); `/tmp/provider-main` checkout stale at `9d8d8451` | OpenAPI 738 API paths, 16 `apps/web` component files, widget — 0/36 provider-owned |

Bundle artefact sha256 at `e0c4067b` (all extracted from the same commit):

| File | sha256 |
|---|---|
| `_docs/kfb-guides/bundles/clinic/inventory.json` | `3ac71cdfaf141320105c767a92be7cb5df8b6836a9c23e71342f383fb8858aba` |
| `_docs/kfb-guides/bundles/clinic/matrix.json` | `df15a2b73b3a8ccf12d9dd146aa87f1f294bb288f0a185c7a790286d76b7505f` |
| `platform/kfb-guides/capture/clinic/inputs/routes.json` | `13faa26ae08774a5d80bc50e51cfef63d70de1c2101442ab57df87f432e59e8b` |
| `platform/kfb-guides/capture/clinic/registry/selectors.clinic.json` | `2ce11cff9fcf4e836a9863aa35466889baaccfd196c515c5b9f2311d113430de` |
| `platform/kfb-guides/capture/clinic/scenarios/invite.json` | `ad4ef9954406a25997ab0891a8bd817fdcb660f45ce0aa4ae9ba9b0173398b0c` |
| `platform/kfb-guides/capture/clinic/kfb.capture.json` | `666d1cc3c6eda82ab30fe2d0b7f5be593657471f3a0825bc99c438cdabc24a4c` |

Per-article guide-file hashes (blob SHA + sha256) and the per-row `matrixRowId` are in the JSON.

## 7. UNCERTAIN / UNVERIFIED register

| Mark | Subject | Detail | What would clear it |
|---|---|---|---|
| **UNCERTAIN** | `g.clinic.legal.index` (×4) | Deep link `/legal` lacks the required `:docId`; intended doc for the guide's "Privacy" step is not determinable from the router (`LEGAL_DOC_IDS` has `patient_privacy_notice`, not a "privacy policy" id) | Bundle edit to `/legal/<docId>`; editorial choice of docId |
| **UNCERTAIN** | `g.clinic.invite.index` (×4) | Whether the MACHINE_DRAFT guide intends `/team` (where the invite form is), not `/invite`; `/invite/:token` is the accept page | Bundle deep-link edit + re-capture; aa724/Clinic hooks for `/team` |
| **UNCERTAIN** | `g.clinic.forgot-password.index` (×4) | Whether bundle deep link should be `/login` (entry, where "Forgot password?" lives) or `/forgot-password` (form page); `/sign-in` undeclared | Bundle deep-link edit |
| **UNCERTAIN** | `g.clinic.reset-password.index` (×4) | `/reset` undeclared; real route `/reset-password?token=<token>` (token placeholder must not ship as a literal G21 link — see G21 normalisation) | Bundle deep-link edit |
| **UNCERTAIN** | `g.clinic.check-in.index` (×4) | `/check-in` undeclared; `/check-in/:token` needs a token from the clinic-sent link; flag `clinic.prearrival_checkin` is launch-locked OFF | Fixture token/link or bundle edit; flag stays founder-gated |
| **UNCERTAIN** | `g.clinic.switch.index` (×4) | `/switch` literal is valid but is the public landing page; the wizard is `/migration` (line 191) / `/switch/migrate` (line 192) → `MigrationWizardPage`; guide's "migration hub with jobs" may describe the wizard | Editorial: keep `/switch` as start, or target wizard |
| **UNCERTAIN** | MACHINE_DRAFT copy (all guides with label drift) | pricing "Contact sales" not in Clinic web (closest "Book a demo" `marketing-home-page.tsx:113`); signup "Create account" vs actual "Create clinic & sign in" (`signup-page.tsx:301`); reset "Save password" vs "Update password" (`auth.reset.submit`); forgot "Send reset link" vs "Send reset link or code" (`auth.forgot.submit`) | Editorial review of guide labels (out of scope of row 3; route provenance unaffected) |
| **UNVERIFIED** | Live-host resolution | Not exercised: no browser/TEST request in this docs-only row. Links were verified against the Clinic source router at `f3270cc2`, not a deployed build | Capture after `SEPARATION VERIFIED` / TEST routed host (P2 row 4) |
| **UNVERIFIED** | Provider page routes | None claimed — 0/36 guides are provider-served; provider repo exposes only an API route inventory, no page-route table | Would require a provider page router to check if any guide later targets provider pages |
| **UNVERIFIED** | `data-kfb-id` selector hooks | All 31 registry entries `presentInProduct:false`; 0 `data-kfb-id` occurrences in Clinic `apps/web/src` | Clinic product work (not this row) |
| **UNCERTAIN / dependency** | Stage-4 merge state | Marketplace `agent/psvc-stage4-delete` `1af22eca` is not merged to main `78a453b4` at read time; stage-4 branch does not touch `apps/web` | Re-check when stage 4 merges; ownership answer unaffected |

## 8. Method and reproducibility (no heuristic-only pass)

1. Fetched `kiorly-workspace` `main` `e0c4067b` into a temp clone; extracted the 36 guide JSONs, `inventory.json`, `matrix.json`, and `platform/kfb-guides/capture/clinic/`; asserted 36 guide files, 9 guide ids × 4 locales, guide `taskId` ∈ inventory, and `guide.start.openShortcut.deepLink == matrix.deepLink` for every article.
2. Read `apps/web/src/app/router.tsx` in this worktree and parsed all 150 `path:` literals; asserted each cited line contains the declared route and that none of `/sign-in`, `/reset`, `/legal`, `/check-in`, `/invite` is a declared literal. For each screen also asserted the page/API evidence line (e.g. `login-page.tsx:298` links to `/forgot-password`; `team-page.tsx:9` renders `StaffInvitationsPanel`; `auth-password-reset.service.ts:63` builds `/reset-password?token=`).
3. Checked `kiorly-marketplace` trees at `78a453b4` and `1af22eca` for `apps/web/src/app/router.tsx`, `createBrowserRouter`, and deep-link literals in `apps/web/src` (all absent); checked the stage-4 diff does not touch `apps/web`.
4. Checked `kiorly-provider-services` `main` `3777163f`: OpenAPI route inventory (738 paths, all `/api/v1`) for the guide-path segments (none as pages), `apps/web` file list (16 feature components, no router), widget calls.
5. Wrote `phase2-p2-g01-provenance-map-2026-12-22.json` from the same asserted data; the 36-row table in §4 is generated from it (row count = 36; sorted by guide order login, signup, pricing, switch, legal, check-in, invite, forgot-password, reset-password, then locale ar, en, fr, es).

**Note:** this row is a map only. No product file, bundle guide, matrix row, capture-config file, marketplace file or provider file was modified. No merge, no force-push. Follow-up bundle edits (5 deep links; `derivedFrom` repo attribution; `routes.json` real export; invite scenario start path) belong to the KFB docs lane / P2 rows 4–6 and are listed here as verified deltas, not applied.
