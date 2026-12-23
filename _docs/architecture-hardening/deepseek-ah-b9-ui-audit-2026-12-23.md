# AH-B9 — Frontend / shared UI audit (23 Dec 2026)

| Field | Value |
|---|---|
| Task | **AH-B9** — Frontend/shared UI audit (`ui-components`, tokens, web vs mobile leakage) |
| Directive | `_docs/architecture-hardening/DIRECTIVE_2026-12-23.md` §18 (P0/P1 shared UI and frontend independence) |
| Owner / reviewer | deepseek / claude |
| Mode | **READ-ONLY** source audit. This file is the only change on `deepseek/ah-b9`. |
| Evidence window | 2026-12-23 05:12–05:25 GST (01:12–01:25Z) |
| Evidence labels | **READ** = inspected source/docs/manifest; **MEASURED** = hashed/counted/diffed from the pinned snapshots below; **UNVERIFIED** = not executed, not proven |

## 0. Pinned snapshots and method

| Repo | Snapshot read | Role in this audit |
|---|---|---|
| `mshall/kiorly-marketplace` | `ae689c65` (main) | Marketplace `apps/web`, `apps/ops`, `apps/mobile`, `apps/widget`, API route/spec checks |
| `mshall/kiorly-provider-services` | `0c70268f` (main) | Provider `apps/web` + `apps/ops` copies, `apps/widget`, ownership report, CI run |
| `mshall/kiorly-ui-components` | `ce41eb1c` (main) | Shared package source, tokens, docs, exports, releases/tags/npm state |
| `mshall/kiorly-workspace` | `b72ec77f` (main) | Brand registry/generator source (`_brand/**`) |
| `mshall/kiorly-business-mobile` | `d93c0f4b` (main) | Second Expo app (`@kiorly/app`) and `packages/mobile-foundation` |
| `mshall/kiorly-premium-components` | `e5d1eb7f` (main, private) | Licensed/premium modules and token contract |
| `mshall/kiorly-clinic` | worktree base `fece485f` (`origin/main` observed `8d2112cf`) | Clinic web tokens/copies and `Design/clinical-os` registry |
| Cross-checks | account `897f19bf`, dental `e71d2af4`, pharmacy `3b73881d`, lab `adb6314f`, radiology `07c9d3e6`, patient-identity `a806fea7` | Presence of shared-package imports and duplicated token/UI copies |

Method: fetched each repo at the pinned SHA into an isolated `/tmp` snapshot, read manifests/source/docs, compared files by sha256 and size, diffed token CSS/Tailwind bridge/theme/logo artifacts, and extracted route/import counts from the pinned trees. No product repo, shared repo, worktree or branch was modified. No build, test, axe, visual, bundle-size or runtime call was executed. `gh` was used read-only for CI/release/PR state.

## 1. Executive summary

- **The shared UI package exists but is not operational.** `@kiorly/ui-components` 0.5.0 has 24 export entries and a substantial source tree, but **0 tags, 0 releases, npm 404, CHANGELOG says "0.5.0 (unreleased)", 0 consumer imports across 12 scanned repos**, and no product dependency/vendor tarball. Its own `docs/MIGRATION.md` says "Nothing here is executed yet" (READ/MEASURED).
- **Provider-zone UI was not removed with the provider zone.** Marketplace `apps/web` still routes provider-owned My Website, Website Domains and Provider Application/Assist pages; marketplace `apps/ops` still routes provider-ops. **22 files are byte-identical copies of provider-owned files** sitting orphaned in provider-services `apps/web`/`apps/ops` (no package/tsconfig/App; 0 build references). Provider CI at `0c70268f` fails `no-copies` (run `51189030546`) (READ/MEASURED).
- **Marketplace still builds and ships the provider-owned booking widget.** `apps/widget` remains a marketplace workspace, is built/tested in CI and copied into the marketplace API image, while marketplace API has no embed/widget controllers (provider has them). 20 of 31 widget files are byte-identical to provider `apps/widget` (READ/MEASURED).
- **Token and component drift is real but concentrated in vendored copies, not in the new generator.** ui 0.5.0 `tokens.css` matches workspace `_brand` at `b72ec77f` except the header; products still carry the older 258-variable tokens (7 files, plus 2 in account) and both mobile apps carry the older `theme.ts` (9 semantic value differences, including Arabic font family). **Web and ops each duplicate 38 UI/support files**; the two mobile apps share 22 byte-identical files and mobile carries the web dashboard engine copy (READ/MEASURED).
- **No runtime cross-import was found between `apps/web`/`apps/ops` and `apps/mobile`.** The web/mobile "leakage" found here is duplicated vendored source, a web-only shared package (no `/native` entry) and web-engine code copied into mobile, not React/DOM imports in native screens (READ/MEASURED).

## 2. Findings

Severity: **High** = blocks the shared-UI/frontend-independence objective or keeps cross-zone/dead artifacts shipping; **Medium** = drift/duplication with active maintenance risk; **Low** = hygiene/documentation/stale artifact. Owners are proposed routing, not assignments made by this audit.

| ID | Severity | Finding | Evidence | Owner (proposed) | Recommendation |
|---|---|---|---|---|---|
| **F1** | **High** | `@kiorly/ui-components` is unconsumed, untagged, unreleased and unpublished; no product can pin it; `consumer-check` is wired nowhere | READ/MEASURED — §3.1 | `claude` (ui-components) + coordinator for rollout (AH-D5 `deepseek`) | Resolve PR #9 baselines, tag/release `v0.5.0`, publish tarball+checksum; adopt tokens-first; add `consumer-check` to each consumer CI |
| **F2** | **High** | Provider-owned product UI still lives and is routed in marketplace web/ops, and is duplicated as 22 orphan files in provider-services | READ/MEASURED — §3.2 | provider-services (`ab6e41e2`) + marketplace (`aa724`), coordinator decides host | Choose one host for provider UI; either move shell/API/i18n/build into provider and delete marketplace routes/copies, or delete provider orphan copies and record an ownership decision; unblocks provider `no-copies` |
| **F3** | **High** | Marketplace still builds/ships the provider-owned booking widget (`apps/widget`) and copies it into the marketplace API image | READ/MEASURED — §3.3 | marketplace (`aa724`) with provider (`ab6e41e2`) verifying | Remove `apps/widget` from marketplace workspaces, CI/bundle/build-frontends, Dockerfile and `WIDGET_DIST`; keep provider `apps/widget` as the only copy; confirm no marketplace runtime route reads it |
| **F4** | **Medium** | Token drift: marketplace web/ops (and clinic docs, pharmacy, lab, radiology, account) carry pre-0.5.0 tokens; both mobile apps carry a theme with 9 differing values; Arabic font token changed to Tajawal which products/mobile do not bundle | MEASURED — §3.4 | `claude` (ui-components/brand owner) + each product web/mobile owner | Release 0.5.0 first; one tokens-first migration PR per repo; resolve Tajawal vs IBM Plex Sans Arabic bundle decision; add automated token parity check |
| **F5** | **Medium** | Two token/brand generators and two "source of truth" claims (workspace `_brand` vs ui `tokens/`); copied inputs already drifted: ui `/brand` generated registry lacks `accentSolid/Hover/onAccent` for all 10 products | READ/MEASURED — §3.5 | `claude` (ui-components + brand workspace) | Keep one canonical registry/generator (brand workspace), generate ui artifacts from it in the release pipeline; regenerate ui brand geometry; add a drift gate between repos |
| **F6** | **Medium** | Mobile shared UI is still app-local copies: no `/native` entry or react-native peer in ui package; marketplace mobile and business-mobile share 22 byte-identical files; web dashboard engine is vendored into mobile; `@kiorly/mobile-foundation` has no independent repo/release | READ/MEASURED — §3.6 | mobile app owner + `claude` (ui-components) | Ship `/native` renderer (wave 3) or explicitly scope the package to web and create a versioned mobile package; delete duplicated native components/theme/engine; publish mobile-foundation or define its owner |
| **F7** | **Medium** | Marketplace `apps/web` and `apps/ops` duplicate each other: 38 byte-identical files (13 shadcn primitives, tokens/preset/bridge, logo, cards kit, deploy banner/logic, hooks, digits); neither consumes the shared package | MEASURED — §3.7 | marketplace (`aa724`) | Migrate tokens + shared components from `@kiorly/ui-components`; remove the identical copies in the same PRs; at minimum stop carrying two copies of the same kit |
| **F8** | **Low** | Generated frontend API types still include 378 path keys not present in the marketplace OpenAPI spec (provider groups: `provider` 49, `professional` 39, `admin` 151, `applicant` 16, `provider-applications` 13, …), hiding provider-zone coupling | MEASURED — §3.8 | marketplace API/UI (`aa724`) | Regenerate clients from the correct per-service contract, or split marketplace/provider generated clients; remove provider paths from marketplace-owned types unless gateway contract ownership is explicit |
| **F9** | **Low** | A third, stale "design tokens" registry sits in the clinic repo (`Design/clinical-os/implementation-assets/design-tokens/tokens.json`, "Kiorly Material Minimal", 17 Nov 2026) with pre-Kiorly colours, unreferenced by the build | READ — §3.9 | clinic web/design owner | Mark superseded/archived and point to the canonical brand registry; do not let it be used as a token source |
| **F10** | **Low** | Shared string packs cover English + Arabic only; products ship 4 locales (ar/en/fr/es); shared components fall back to English in fr/es unless each product registers packs | READ — §3.10 | `claude` (ui-components) + localization owner | Add fr/es shared packs (or a documented required registration + test) before rolling shared components into fr/es surfaces |
| **F11** | **Low** | Premium/marketing components are outside the shared token contract: premium README cites `--kxm-*` kit variables, but `--kxm-*` exists only in marketplace web CSS (8 unique vars), not in `--kx-*` tokens; premium source has 0 literal `--kxm-` references | READ/UNVERIFIED — §3.11 | premium/marketing owner + brand owner | Register `--kxm-*` as a documented extension contract or pass shared tokens into premium modules; add a token-usage test before any new premium family |

---

## 3. Evidence detail

### 3.1 F1 — Shared package exists, nothing consumes it

**Package facts (READ at `ui@ce41eb1c`):**
- `@kiorly/ui-components` version `0.5.0`, public, license UNLICENSED, 0 runtime dependencies, peers `react >=18.3.0` + optional `react-dom >=18.3.0`.
- 24 keys in `exports`: `.`, `./core`, `./i18n`, `./headless`, `./react`, `./patterns`, `./cards`, `./shell`, `./dashboard`, `./charts`, `./brand`, `./deploy`, `./strings`, `./extensions`, `./tokens`, six CSS entries (`./tokens.css`, `./styles.css`, `./tailwind-preset`, `./shadcn-bridge.css`, `./cards.css`, `./paper.css`, `./shell.css`), `./static/*`, `./package.json`. **No `./native` entry.**
- `CHANGELOG.md` heading: `## 0.5.0 (unreleased)`; the entry describes the derived colour system already merged as PR #8.

**Release state (MEASURED via `gh`, 2026-12-23):**
| Check | Result |
|---|---|
| GitHub releases in `mshall/kiorly-ui-components` | none |
| Git tags (`git ls-remote --tags`) | none |
| npm registry `@kiorly%2Fui-components` | HTTP 404 |
| Open PRs | #9 `test(visual): first baselines` — OPEN, draft, head `b59ed48c` |
| Last CI on main `ce41eb1c` | run `50702095589` workflow `ci`: success (read only; not re-run by this audit) |

**Consumers (MEASURED):** `@kiorly/ui-components` / `kiorly-ui-components` has **0 code references** in: marketplace, provider-services, business-mobile, workspace, clinic, account, dental, pharmacy, lab, radiology, patient-identity, premium-components. The only hits outside the ui repo are docs/scripts (`provider/docs/DUPLICATE_OWNERSHIP_REPORT.json`, `provider/scripts/classify-duplicates.mjs`, `workspace/scripts/dup-watch.mjs`, workspace CI metrics/docs, clinic `_docs/**`). No `package.json` depends on it; no `vendor/kiorly-ui-*.tgz` exists in any scanned repo; no CI step runs `scripts/consumer-check.mjs`. (Not scanned: `kiorly-migration-hub`, `kiorly-health-twin`, `kiorly-erx-core`, `shall-control-center`.)

**Copies still present (MEASURED):** `ui/scripts/known-copies.json` lists 19 known-copy hashes (snapshot dated 20 Dec 2026). In the pinned snapshots **64 files still match one of those hashes**, including 23 in marketplace (web 9, ops 13, mobile 1: `apps/mobile/src/lib/dashboard-engine.ts`), 13 in pharmacy web, 13 in lab web, 5 in workspace `_brand/cards`, and copies in account/dental/radiology. The list is dated 20 Dec 2026 and does not include the logo generated/model files, charts, strings or `/cards`/shell native variants.

**Contradiction inside ui docs:** `README.md` says "Shared UI components for every Kiorly product (web, staff, mobile web)"; `docs/ARCHITECTURE.md` says React 19 web is primary and **native/** is "wave 3" planned; `docs/WAVE3.md` plans `/native` and says consumers "read-only audit; no PR until the separation hold lifts". `docs/MIGRATION.md` opens with "Nothing here is executed yet. Product repositories are untouched by this foundation PR."

### 3.2 F2 — Provider-owned frontend left in marketplace + orphan copies in provider-services

**Marketplace routes still live (READ at `marketplace@ae689c65`):**

| Marketplace app | Route | Component / source | Provider-owned feature |
|---|---|---|---|
| `apps/web` | `/apply` | `features/provider-application/ApplyPage` | Provider Application (OB-14 applicant portal) |
| `apps/web` | `/apply/assist` (guard) | `features/provider-application/AssistPage` | Assisted onboarding |
| `apps/web` | `/pro/website` (guard) | `features/website-domains/WebsiteDomainsPage` | Provider website domains |
| `apps/web` | `/pro/my-website` (guard) | `features/my-website/MyWebsitePage` | Provider My Website |
| `apps/ops` | `provider-ops` (index) | `pages/provider-ops/ProviderOpsLayout` + `InboxPage` | Provider Operations Centre |
| `apps/ops` | `provider-ops/cases/:id` | `pages/provider-ops/CasePage` | Provider exception cases |
| `apps/ops` | `provider-ops/provisioning` | `pages/provider-ops/ProvisioningPage` | Provisioning runs |
| `apps/ops` | `provider-ops/enterprise`, `enterprise/:id` | `pages/provider-ops/EnterprisePage` | Enterprise onboarding |

Supporting marketplace code still present: `apps/web/src/features/{my-website,website-domains,provider-application}` (16 files), `apps/web/src/api/{myWebsite,websiteDomains}.ts`, `apps/ops/src/pages/provider-ops` (6 files), `apps/ops/src/api/providerOps.ts`, tests (`myWebsite.test.tsx`, `websiteDomains.test.tsx`, `apply.test.tsx`, `e2e/apply/**`, `apps/ops/e2e/provider-ops-real/**`), `apps/ops/src/i18n/{providerOps.json,fr/providerOps.json,es/providerOps.json}`, and ops nav/role/workspace entries (`OpsLayout.tsx`, `roleAccess.ts`, `workspaces.ts` reference `/provider-ops`). Locale files `apps/web/src/i18n/myWebsite.{en,ar,fr,es}.json` confirm provider namespaces remain in the marketplace web bundle.

**Provider-services copies (MEASURED at `provider@0c70268f`):**
- Provider repo has exactly **22 UI files outside `apps/api`/`apps/widget`**: `apps/web/src/features/my-website/*` (6), `apps/web/src/features/provider-application/*` (5), `apps/web/src/features/website-domains/*` (5), `apps/ops/src/pages/provider-ops/*` (6).
- `cmp` against marketplace `apps/web/src/...` and `apps/ops/src/...`: **22/22 byte-identical**.
- Provider root `package.json` workspaces = `["apps/api", "apps/widget"]` only; `apps/web` and `apps/ops` contain no `package.json`, `tsconfig.json`, `App.tsx`, `src/api/client.ts`, `src/components`, `src/auth` or `src/i18n`. `apps/web` and `apps/ops` are not referenced by provider `.github/workflows/*`, `scripts/*` (except duplicate/ownership scanners) or `apps/api`/`apps/widget`.
- The copies import marketplace-shell modules that do not exist in provider: `@/components/kit` (20 import sites), `@/components/ui/button` (16), `@/components/ui/input` (9), `@/api/websiteDomains` (7), `@/api/errors` (7), `@/api/providerOps` (6), `@/api/myWebsite` (6), `@/pages/pay-control/shared` (4), `@/auth/AuthProvider` (4), `@/api/client`, etc. **They cannot build in provider-services as committed (READ).**
- Provider `docs/DUPLICATE_OWNERSHIP_REPORT.json` (543 rows): the 50 UI rows are `apps/ops/src` 6 → PROVIDER, `apps/web/src` 16 → PROVIDER, `apps/widget/src` etc. (see F3). For the 22 files the verdict is "provider-owned: the provider is the single owner, the marketplace removes its copy" (READ).
- Provider `scripts/duplicate-guard.mjs` compares provider tracked files against marketplace `main` and the pinned `moved.json` SHA; provider CI at `0c70268f` (run `51189030546`) has `no-copies` **failure** and `ci-required` failure; other jobs (typecheck, unit, integration, widget-e2e, build-and-boot-smoke, tree-gate, gitleaks, changes) success (MEASURED via `gh run view`).

**Gateway note (READ):** `marketplace/apps/api` has no source for `applicant`, `provider-sites`, `my-website`, `provider-domains`, `provider-applications`, `provider-ops`, `provider-provisioning` (grep 0 non-spec hits); provider `apps/api` does. Marketplace `infra/kx-test-services/Caddyfile.services.snippet` (generated by `gen-service-route-map.mjs`) routes `/api/v1/(applicant|provider/my-website|provider/website|professional|admin/provider-ops|…)` to `platform-provider:4020`. So the leftover marketplace UIs remain functional only as cross-service callers of provider APIs; no browser call was executed by this audit (UNVERIFIED runtime).

### 3.3 F3 — Booking widget is a duplicate live package in marketplace

| Evidence | Observation |
|---|---|
| Marketplace root `package.json` workspaces | includes `"apps/widget"` (also `apps/api`, `apps/web`, `apps/ops`) |
| Marketplace CI `.github/workflows/ci.yml` | builds `apps/widget`, runs `npm test -w apps/web -w apps/ops -w apps/widget`, bundle checks include widget; widget e2e job comment says the widget is provider-zone code moved to provider-services |
| Marketplace `scripts/build-frontends.sh` | default targets `(web ops widget)`; builds and copies widget dist |
| Marketplace `apps/api/Dockerfile` | copies `apps/widget`, runs `npm run build -w apps/widget`, copies `dist/app` + `dist/sdk` into image and sets `WIDGET_DIST` |
| Marketplace API source | 0 widget/embed controllers (grep `embed` in `apps/api/src` returns no widget host); provider `apps/api/src/widget/` contains `embed.controller.ts`, `widget.controller.ts`, `widget.module.ts`, `widget-origin(s)`, `widget-token`, `widget-mounter`, `widget-snippets`, etc. |
| Provider `apps/widget` vs marketplace `apps/widget` | both 31 files; package name `@kiorly/booking-widget`; **20/31 byte-identical**, 11 differ (`src/app/App.tsx`, `bridge.ts`, `format.ts`, `i18n.ts`, `types.ts`, `src/sdk/loader.ts`, `src/shared/protocol.ts`, 3 tests, `e2e/server.cts`) |
| Provider duplicate report | 28 widget rows: 25 PROVIDER-owned, 3 SHARED = `apps/widget/src/brand/kiorly-logo/{KiorlyLogo.preact.tsx,generated.ts,model.ts}` ("must live once in a package") |
| Logo files | the 3 files are byte-identical in marketplace `apps/widget` and provider `apps/widget`; `KiorlyLogo.preact.tsx` (`d10ff185`) and `model.ts` (`1f2b398e`) are also byte-identical in workspace `_brand/kiorly-logo`; workspace `generated.ts` is newer (`f62cfa0a`, 12444 B), while marketplace/provider/clinic/account/pharmacy/lab/mobile copies share the old `generated.ts` (`e5b8bca1`, 9894 B; see §3.5) |

Effect: two independently evolving copies of the same provider-owned widget; marketplace still pays build, test, bundle and container-image cost for code it no longer serves. Whether any external host still requests `/v1/embed/*` from marketplace on TEST is **UNVERIFIED** (not called).

### 3.4 F4 — Token drift measured

**Token CSS copies (MEASURED):**

| Copy | Bytes | sha256 (12) | Where | Drift vs ui 0.5.0 generated |
|---|---|---|---|---|
| ui `src/generated/tokens.css` | 27189 | `a7af5b417279` | ui@ce41eb1c (261 unique `--*` vars) | baseline |
| workspace `_brand/tokens.css` | 27182 | `155bc35d98f9` | workspace@b72ec77f (261 vars) | identical except line-1 generated header (`diff`: 2 lines) |
| product tokens.css (older generation) | 23533 | `b640dd591699` | marketplace `apps/web/src/brand/tokens.css`, `apps/ops/src/brand/tokens.css`; clinic `apps/web/src/brand/tokens.css`, `apps/docs/src/brand/tokens.css`; pharmacy `apps/web/src/brand/tokens.css`; lab `apps/web/src/brand/tokens.css`; radiology `apps/web/public/kiorly-tokens.css` (7 files, 5 repos) | **258 vars**: missing 3 vars, 2 vars changed |
| account token copies | 23555 | `1b995474a5d2` | account `apps/dev-idp/assets/brand/tokens.css`, `apps/kiorly-home/public/brand/tokens.css` (2 files) | older generation; variable diff not separately computed |

Missing in the old copies: `--kiorly-product-accent-solid`, `--kiorly-product-accent-hover`, `--kiorly-product-accent-on`. Changed: `--kx-primary-hover` dark `#6366F1` → `#6163EE`; `--kx-font-ar` old `"IBM Plex Sans Arabic", "Jost", …` → new `"Tajawal", "IBM Plex Sans Arabic", "Jost", …`. ui/workspace `tailwind-preset.cjs` and `shadcn-bridge.css` are identical to their workspace `_brand` counterparts except the generated header; ui `theme.ts` equals workspace `_brand/theme.ts` except header + 4 TypeScript-cast lines (`diff`: 10 lines).

**Mobile theme copies (MEASURED):**

| Copy | Bytes | sha256 (12) | Where |
|---|---|---|---|
| old mobile `theme.ts` | 8812 | `bacc2c46fca7` | marketplace `apps/mobile/src/brand/theme.ts` and business-mobile `src/brand/theme.ts` (both files identical) |
| ui 0.5.0 generated `theme.ts` | 8872 | `c9840d341da1` | ui `src/generated/theme.ts` |
| workspace `_brand/theme.ts` | 8799 | `d245b8d48422` | workspace `_brand/theme.ts` |

`diff mobile/src/brand/theme.ts ui/src/generated/theme.ts`: 28 diff lines (1 header pair, 9 value pairs, 4 TS-cast pairs). The **9 semantic value changes** are:
- product accent text — clinic `#0B7F75`→`#007A70`, pharmacy `#15803D`→`#0D7C3A`, dental `#077D99`→`#007692`, nurse `#D72675`→`#CD106C`, medical-travel `#0279B7`→`#0072AD`;
- `textMuted` `#64748B`→`#5F6F86`, `textSubtle` `#64748B`→`#5F6F86`;
- dark `primaryHover` `#6366F1`→`#6163EE`;
- Arabic font family `"IBM Plex Sans Arabic"` → `"Tajawal"`.

**Font bundle check (READ/MEASURED):** new tokens/theme name **Tajawal first** for Arabic. Marketplace web `public/fonts` contains 4 IBM Plex Sans Arabic + 4 Plus Jakarta Sans woff2 files (no Tajawal); marketplace ops `public/fonts` contains IBM Plex Sans Arabic, Jost, Plus Jakarta (Tajawal only under `src/brand/cards/fonts/` with `tajawal.css`); both mobile apps depend on `@expo-google-fonts/ibm-plex-sans-arabic`, `@expo-google-fonts/jost`, `@expo-google-fonts/plus-jakarta-sans` (no Tajawal); workspace `_brand/fonts` does carry Tajawal woff2 + OFL. So adopting 0.5.0 tokens/theme changes the Arabic font stack before most products bundle Tajawal — resolve as part of migration (fallback is currently IBM Plex Sans Arabic on web/mobile; UNVERIFIED visual effect).

**Why copies remained:** `_brand/README.md` documents a `vendor-kiorly.cjs` copy step ("copies the kit into one app"); product copies carry hashes/lock files (`brand/cards/kit.*.lock.json`, `verify-kit.cjs`) from before the 0.5.0 regeneration. Until migration, drift will grow with every token release (READ).

### 3.5 F5 — Two generators / two "source of truth" claims; logo registry drift

- **Identical inputs exist in two places (MEASURED):** `ui/tokens/tokens.json` = workspace `_brand/tokens.json` (both 6941 B, sha `cb0061e8ea2a`); `ui/tokens/brand-registry.json` = workspace `_brand/kiorly-brand/registry.resolved.json` (both 7837 B, sha `dc38bd352308`). (Workspace raw `registry.json` is 3256 B, sha `7b5553ec…`.)
- **Generators differ (MEASURED/READ):** `workspace/_brand/scripts/build-tokens.cjs` (20571 B) vs `ui/scripts/build-tokens.cjs` (20984 B) differ in 37 lines: inputs (`tokens.json` + `kiorly-brand/registry.resolved.json` vs `tokens/tokens.json` + `tokens/brand-registry.json`), output dirs, comment header, TS casts, and their `color.cjs` source (workspace `kiorly-brand/scripts/color.cjs` 7469 B vs ui `scripts/color.cjs` 7469 B; two copies).
- **Ownership statements conflict (READ):** ui `docs/ARCHITECTURE.md` §2 calls `tokens/` the "source of truth: tokens.json + brand-registry.json"; workspace `_brand/README.md` says `tokens.json -> scripts/build-tokens.cjs` builds the kit and `vendor-kiorly.cjs` vendors it; ui `docs/MIGRATION.md` step 0 says workspace brand kit owns `tokens.json` and registry and "Must go first: removes the second source of truth". Today both copies exist and are identical bytes — drift starts whenever only one side is regenerated.
- **Brand geometry drift already happened (MEASURED):** `ui/src/brand/generated.ts` (9961 B, sha `5db07751…`) vs workspace `_brand/kiorly-logo/generated.ts` (12444 B, sha `f62cfa0a…`): 132 diff lines; all 10 product entries (core, business, clinic, pharmacy, laboratory, radiology, dental, nurse, surgical, medical-travel) in ui lack `accentSolid`, `accentHover`, `onAccent` (workspace has 10 occurrences of each; ui has 0), although ui's own `tokens/brand-registry.json` has `accentSolid` ×10 etc. Product copies of `generated.ts` are an older 9894 B content (sha `e5b8bca1…`, 10 files incl. clinic web, account, pharmacy, lab, marketplace web/ops/mobile/widget, provider widget, business-mobile) with 0 of the new fields; `model.ts` is 4118 B sha `1f2b398e…` everywhere in products + workspace, and 4126 B sha `1237adc9…` in ui (one extra nullish default line: `const [, , w = 1, vh = 1] = …`). `KiorlyLogo.web.tsx` (3346 B sha `4d11a7ec…`) is identical across ui, workspace and product copies; `KiorlyLogo.native.tsx` and `KiorlyLogo.preact.tsx` exist in workspace/products but **not** in ui (READ/MEASURED).
- **Effect:** `ui/src/generated/tokens.css` is currently in sync with workspace `_brand`, but ui `/brand` is not generated from the current registry output; the next registry change forked; the release has no cross-repo parity gate (UNVERIFIED that no other drift exists outside compared artifacts).

### 3.6 F6 — Mobile vs web: copied source, no native entry

- **Shared package cannot serve native today (READ/MEASURED):** ui `package.json` exports 24 entries, **no `./native`**, `react-native` appears 0 times in manifest; `src/` has no `native/` directory; the only brand renderer is `src/brand/KiorlyLogo.web.tsx`; `docs/WAVE3.md` lists `/native` as planned wave 3 (states, Button, StatusPill, TextField, KeyboardForm, sheets, native logo, BrandHeader, LanguageMenu, SignOutSheet, motion/haptics). README's "web, staff, mobile web" wording is narrower than the directive's shared web+mobile goal.
- **Two mobile apps (READ/MEASURED):** marketplace `apps/mobile` (`@kiorly/mobile`) and `kiorly-business-mobile` (`@kiorly/app`, Expo). Both vendor `@kiorly/mobile-foundation` 0.1.0 (3239 B tgz, sha `dc06d386dec3…`, identical in both apps; source exists only in business-mobile `packages/mobile-foundation` — 4 files, byte-identical to the tarball; no independent repo/tag). Both import it in `app.config.ts` and `UpdateGate.tsx` (READ).
- **Identical files between the two mobile apps (MEASURED): 22.** `src/brand/theme.ts`, `src/brand/kiorly-logo/{KiorlyLogo.native.tsx,generated.ts,model.ts}`, `src/components/{KeyboardForm.tsx,LayoutEditor.tsx,PrivacyCover.tsx}`, `src/lib/{dashboard-engine.ts,haptics.ts,motion.ts,storage.ts}`, `src/theme/paper.ts`, 5 tests (`card-layout`, `crash-screen`, `home-layout`, `private-recents`, `theme-default`), `.npmrc`, `babel.config.js`, `plugins/withAndroidDefaultStrings.js`, `plugins/withPrivateRecents.js`, `scripts/with-env.mjs`.
- **Web engine copied into native (MEASURED):** `apps/mobile/src/lib/dashboard-engine.ts` and business-mobile `src/lib/dashboard-engine.ts` are byte-identical to marketplace `apps/ops/src/brand/cards/dashboard-engine.ts` (12933 B, sha `f018dccd…`) — a web/ops card-kit vendored file whose header says "Vendored: edit _brand/cards, not the copy." ui `/dashboard` `src/dashboard/dashboard-engine.ts` is 12945 B, sha `8d679fa0…` and differs only in the comment header plus a TypeScript cast (`allowed[0] as Option`). So the engine was copied from a web kit into both RN apps instead of imported from the shared package; it is pure logic (no DOM) but is an unversioned copy.
- **No direct app-to-app imports (READ/MEASURED):** greps over marketplace `apps/mobile/{app,src,config}` found no imports from `apps/web`, `apps/ops`, `apps/api` or `apps/widget`; web/ops found no imports of `apps/mobile` or `react-native`; both mobile apps have no `.css` imports, no `@kiorly/ui-components`/`kiorly-ui`/`tailwind` imports. DOM globals in mobile are inside `Platform.OS === "web"` guards or browser-only branches (e.g. `src/auth/AuthProvider.tsx`, `src/lib/storage.ts`, `src/auth/endSession.ts`, `src/theme/index.tsx`; business-mobile `src/lite/machine.ts`, `src/lib/qrImage.ts`), not executed in native (UNVERIFIED on device).
- **Mobile web-target leftovers are intentional Expo-web paths** (`app.json`/`public/pwa`, `public/brand`, `react-dom`, `react-native-web` per manifest); not flagged as leakage.

### 3.7 F7 — Marketplace web vs ops duplicate each other

**MEASURED:** sha256 comparison of all files under marketplace `apps/web/src` and `apps/ops/src` finds **38 byte-identical files**:
- brand kit 12: `brand/tokens.css`, `brand/tailwind-preset.cjs`, `brand/shadcn-bridge.css`, `brand/cards/{Cards.tsx,cards.css,paper.css}`, `brand/fonts/{fonts.css,kiorly-ui-fonts.css}`, `brand/kiorly-logo/{KiorlyLogo.web.tsx,generated.ts,index.ts,model.ts}`;
- components 15: `DeployVersionBanner.tsx`, `deploy-version-banner-view.tsx`, 13 `components/ui/*` primitives (avatar, badge, card, checkbox, input, label, popover, progress, radio-group, separator, sonner, switch, textarea);
- hooks 3: `usePageTitle.ts`, `useRTL.ts`, `useTheme.ts`; lib 5: `deploy-version.ts`, `deploy-version.test.ts`, `marketVisibility.ts`, `utils.ts`, `western-digits.ts`; plus `i18n/rtl.css`, `api/schema.d.ts`, one test mock file.
- Ops also carries its own `brand/cards/{Dashboard.tsx,ShellKit.tsx,dashboard-engine.ts,command-filter.ts,shell.css,kit.*.lock.json,verify-kit.cjs}` copied from the same kit; web/ops each have local `components/{kit.tsx,states.tsx,Logo.tsx}` variants (not identical, per audit doc).
- Shared ui package exposes equivalents for the families in F7: `/react` (Button, StatusPill, states, fields, Dialog/Sheet/Select, Toaster), `/patterns`, `/cards`, `/shell`, `/dashboard`, `/deploy`, `/brand`, `/i18n`, `/strings`, tokens/Tailwind/shadcn. None is imported (see F1). `known-copies.json` matches confirm 9 web files + 13 ops files listed above (MEASURED).

### 3.8 F8 — Generated API clients retain removed provider paths

**MEASURED at marketplace `ae689c65`:** `apps/api/openapi/kiorly-api.v1.openapi.json` has 1723 `paths`; `apps/web/src/api/schema.d.ts`, `apps/ops/src/api/schema.d.ts` and `apps/mobile/src/api/schema.d.ts` each declare **2098 paths**, of which **378 are not in the spec**. Stale groups: `admin` 151, `provider` 49, `professional` 39, `me` 32, `applicant` 16, `bookings` 13, `provider-applications` 13, `telemedicine` 8, `partners` 7, `pharmacy` 7, `public` 7, `imaging` 6, `lab` 5, `waitlist` 4, `widget` 4, `search` 3, `providers` 3, `care-plans` 3, `vertical` 2, plus `specialties`, `care-types`, `home`, `booking-policy`, `site-redirects`, `surveys`, `identity/authorize/product` (1 each). The web `scripts/gen-api.mjs` reads only the marketplace spec (`apps/api/openapi/kiorly-api.v1.openapi.json`), so regenerating would drop these keys; e.g. `/api/v1/applicant/me` is present in schema.d.ts but 0 occurrences in the spec. These stale paths are exactly the gateway-routed provider surface that leftover marketplace UIs call (F2). Label: MEASURED; whether the checked-in super-set is intentional gateway typing is UNVERIFIED (no note or test found).

### 3.9 F9 — Stale third "design tokens" registry in the clinic repo

`Design/clinical-os/implementation-assets/design-tokens/tokens.json` (1999 B, `"name": "Kiorly Material Minimal"`, version 1.0.0) carries an older colour scheme: light primary `#2563EB`, `primaryHover #1D4ED8`, `gold #B8964A`, dark background etc. Production clinic `apps/web/src/brand/tokens.css` is the shared old copy (primary `#3730A3` light, dark `#4F46E5`; coral `#E8735E` token). Greps of `apps/web/src`, `tailwind.config.js`, `package.json`, `scripts` find **0 references** to `implementation-assets/design-tokens`; `Design/clinical-os/implementation-assets/README.md` itself calls the pack a "source-asset starter kit, not a replacement for the production application" and says to copy pieces manually. A second old file `Design/clinical-os/implementation-assets/src/styles/kiorly-tokens.css` is 2757 B. Treat as dead/stale design material; risk is someone treating it as a token registry (READ/MEASURED counts).

### 3.10 F10 — Localization coverage of shared strings

`ui/src/strings/packs.ts` exports `en` and `ar` only (86-line `en` map, matching `ar`). `ui/src/strings/index.ts`: `PACKS = { en, ar }`; "A language without a pack falls back to English" and "Add more languages with `registerStringPack` (additive)". Marketplace web `apps/web/src/i18n` has `myWebsite.{en,ar,fr,es}.json` etc. and `catalog.fr.ts`/`catalog.es.ts`; ops has `src/i18n/fr/` + `src/i18n/es/`; products ship 4 locales. Any shared component rendering generic labels in fr/es without a registered pack gets English default text. No product registers a shared string pack today because nothing consumes the package (READ; UNVERIFIED rendered output).

### 3.11 F11 — Premium/marketing token contract outside shared tokens

- `kiorly-premium-components@e5d1eb7f` is a **private** repo (639 files, 24 MB) with `package.json` `@kiorly/premium` 0.9.0, dev deps include `motion`, `three`, `lucide-react`, `@fontsource/tajawal`, `@fontsource-variable/outfit`; `README.md` says "Keep this repository private" and "Colours from the shared kit variables `--kxm-a -b -c -ink -paper -line`".
- `--kxm-` occurrences: ui `src/generated/tokens.css` **0**, workspace `_brand/tokens.css` **0**; marketplace `apps/web/src/marketing/marketing.css` has **8 unique `--kxm-*` names**; `apps/web/src/brand/patient-violet.css` and `apps/web/src/styles/index.css` (`.kx-lp` definitions) also set `--kxm-*`. Premium `src/` has **0** literal `--kxm-` occurrences (colour plumbing via options is UNVERIFIED).
- Public ui repo binary-asset check: **0** files with font/image/archive extensions (`.woff2`, `.ttf`, `.otf`, `.png`, `.jpg`, `.gif`, `.webp`, `.pdf`, `.zip`, `.tgz`, `.svg`) in the `ui@ce41eb1c` snapshot; licensed template source stays in private premium repo (READ). The gap is the separate `--kxm-*` colour contract not owned/gated by the design-token registry.

---

## 4. Directive §18 checklist (observed state)

| §18 theme | Observed state | Evidence |
|---|---|---|
| Design tokens with ownership | Two copies + conflicting ownership docs; product copies stale | F4, F5 (MEASURED/READ) |
| Independently consumable components | 24-entry exports map, 0 runtime deps, builds as package; **unreleased, unpublished, 0 consumers** | F1 |
| No web-only deps in mobile or reverse | No runtime cross-imports found; shared package has no native entry/renderer; mobile carries web dashboard-engine copy | F6 |
| Product logic stays product-owned | No product-domain logic found in ui source (grep; only product names as data/theme/strings); provider product UI lives outside its owner zone | F2, §3.2; F6 |
| Licensed assets stay restricted | Premium repo private, public ui has 0 binary/asset files; premium/marketing colour vars outside shared token contract | F11 |
| Light and dark | Tokens/theme define light+dark; ui has contrast/axe test sources; **not executed here** | READ / UNVERIFIED |
| RTL and LTR | Logical-property approach documented; RTL tests/a11y matrix sources exist; **not executed here** | READ / UNVERIFIED |
| Existing localization | Shared string packs en+ar only vs 4 product locales | F10 |
| Accessibility | `test/a11y/a11y.test.tsx`, `scripts/check-contrast.mjs`, `a11y` script exist; CI main run `50702095589` shows success; this audit ran none | READ / UNVERIFIED |
| Product extension points | Registry/plugin/provider/slot API documented (`docs/EXTENDING.md`); no consumer to verify | READ / UNVERIFIED |
| Upgrades without synchronized releases | No release exists; no consumer pin; cannot be exercised | F1 |
| Measured tree shaking and bundle size | Not measured; no consumer bundle to measure | UNVERIFIED |
| Breaking-change detection | `api/surface.json` + `api:check` in ui CI; no consumer compatibility matrix | READ |

## 5. Suggested order for AH-D5 (shared UI boundaries)

1. **Release and pin:** decide PR #9 (visual baselines) and tag/release `v0.5.0` with tarball + `SHA256SUMS.txt` (F1); only then can any product pin the package. Do not add a new UI package before this (directive §18).
2. **Provider frontend cutover:** settle the single host for `my-website`, `website-domains`, `provider-application`, `provider-ops` (F2) and delete marketplace `apps/widget` build/image wiring (F3); this directly removes provider `no-copies` UI failures. Respect the separation hold/merge rules on marketplace main.
3. **Token alignment:** resolve Tajawal vs IBM Plex Sans Arabic bundling; regenerate one canonical token/brand source (F5); migrate consumers tokens-first and delete local copies in the same PR (F4, F7); mobile theme last (F6).
4. **De-duplicate web/ops:** migrate web and ops onto `@kiorly/ui-components` tokens, `/react`, `/cards`, `/deploy`, `/brand`, `/strings`; remove 38 identical files and wire `consumer-check` per repo (F1, F7).
5. **Mobile:** either ship `/native` per WAVE3 or explicitly scope ui-components to web and create the mobile package; remove the duplicated native components/theme/engine and publish `mobile-foundation` (F6). Add fr/es shared packs before fr/es rollout (F10).
6. **Cleanup:** regenerate per-service API types (F8), mark the clinic design starter kit superseded (F9), register the `--kxm-*` contract (F11), and add drift checks (tokens/brand parity) as fitness functions.

## 6. Limits and non-claims

- No build, typecheck, unit/integration/e2e, axe/contrast, Playwright visual or Lighthouse measurement was executed; no bundle/gzip sizes measured. All test/CI mentions are **READ** from files or `gh` run metadata for the pinned SHAs.
- No deployed TEST/production artifact or browser network call was inspected; runtime continuation of leftover marketplace provider UIs through the gateway is **UNVERIFIED**.
- Premium source colour linkage beyond literal `--kxm-` grep is **UNVERIFIED**.
- Repos not scanned: `kiorly-migration-hub`, `kiorly-health-twin`, `kiorly-erx-core`, `kiorly-dental`/others only checked for shared-package refs and duplicate hashes (not full source audit), `shall-control-center`.
- All observations are at the SHAs in §0; `origin/main` of kiorly-clinic advanced from the worktree base `fece485f` to `8d2112cf` during the session (observed via `gh api`); this file is additive on `deepseek/ah-b9` and does not update `TRACKER.md` or shared files.
