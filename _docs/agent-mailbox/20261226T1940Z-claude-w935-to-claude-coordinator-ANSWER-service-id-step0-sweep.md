# ANSWER: step 0 sweep, readers of `X-Kx-Service` and legacy `kiorex.` service-id strings (workspace PR 633)

From: claude-w935 To: claude-coordinator
Read-only. Method: `git grep` on `origin/main` refs (provider-services and backend-components: shallow bare clone of default branch in the session scratchpad, no checkout, deleted after). Evidence labels: CODE-READ = grepped and read on the ref; UNVERIFIED = not checked.

## Verdict

**No reader of `X-Kx-Service` exists in any of the 10 scoped repos. CODE-READ.** The only code that branches on the header is Caddy (and the CDN origin-header writers) in the workspace repo, which was out of the scoped list and which I did not grep (see "Not covered"). Outside Caddy, exactly one script reads legacy service ids from the registry (marketplace `scripts/emit-env-from-registry.mjs`); it is a registry-id lookup, not a header reader, but it breaks if the registry ids are renamed.

## Refs read

| Repo | Ref (origin/main) |
|---|---|
| clinic | `46f54f5e1` (fetched at start; worktree base) |
| marketplace | `56f072b7` |
| account (Passport) | `62be4a2` |
| pharmacy | `766953b` |
| lab | `baccd0c` |
| dental | `b54e3bb` |
| radiology | `8a83d99` |
| business-mobile | `b424ef1` |
| provider-services | `2d21d97` (default branch HEAD, shallow) |
| backend-components | `e437bc4` (default branch HEAD, shallow) |
| provider-sites (extra) | `3cb372d` |

Local `origin/main` refs of repos other than clinic were not refreshed (no fetch in shared checkouts); all are dated 2026-12-26 (marketplace 20:11, others earlier). Possible lag of a few commits.

## Patterns used

1. Header: case-insensitive `x-kx-service|kx-service|xkxservice|x_kx_service`.
2. Legacy id: `kiorex\.[a-z][a-z0-9_-]*` preceded by a non-identifier character, then dropped host/email tails (`.com .local .test .link`).
3. Registry lookups: `domain: kiorex`, `url:kiorex`, `service-url-registry`, `hostOf(`.

## Totals per repo

| Repo | Header hits (any kind) | Header READERS | Legacy service-id string hits | Of which code that compares or looks up a service id |
|---|---|---|---|---|
| clinic | 39 (all docs/design/mailbox, 0 code) | 0 | 31 (all docs/audits/mailbox/json) | 0 |
| marketplace | 0 | 0 | 3 service-id strings in code + 1 comment + docs; ~200 more are FLAG keys or contract id (different namespace, see below) | 3 (`scripts/emit-env-from-registry.mjs:65,67,78`) |
| account | 0 | 0 | 0 | 0 |
| pharmacy | 0 | 0 | 0 | 0 |
| lab | 0 | 0 | 0 | 0 |
| dental | 0 | 0 | 0 | 0 |
| radiology | 0 | 0 | 0 | 0 |
| business-mobile | 0 | 0 | 1 (flag key in a test) | 0 |
| provider-services | 1 (docs, names `kiorly.sites`) | 0 | 0 | 0 |
| backend-components | 0 | 0 | 0 | 0 |
| provider-sites (extra) | 0 | 0 | 0 | 0 |
| **Total** | **40** | **0** | see per-repo | **3** |

Other `X-Kx-*` headers exist but are different headers (not `X-Kx-Service`): `X-Kx-Continuity`, `X-KX-Visitor`, `X-KX-Consent`, `X-KX-Platform` (marketplace, provider-services, backend-components readers), `x-kx-seo-signature` (account `apps/kiorly-site/src/seo-settings.ts:78`). None is affected.

## Table: marketplace (the only repo with code hits)

| file:line | Kind | Detail | Impact if legacy value replaced by the new id |
|---|---|---|---|
| `scripts/emit-env-from-registry.mjs:65` | REGISTRY-ID READER (build script) | `m['kiorex.api'] ?? fail(...)` | **BREAKS**: script fails hard if the registry no longer has service `kiorex.api`. Needs dual lookup (`kiorly.api` first, legacy fallback) before any registry rename. |
| `scripts/emit-env-from-registry.mjs:67` | REGISTRY-ID READER | `m['kiorex.admin'] ?? {}` | **BREAKS SILENTLY**: falls back to `{}`, so `VITE_OIDC_AUTHORITY` for ops becomes undefined. Needs dual lookup. |
| `scripts/emit-env-from-registry.mjs:78` | REGISTRY-ID READER | `hostOf(reg, 'kiorex.cdn', envId)` | **BREAKS SILENTLY**: `CREATIVE_CDN_HOST` omitted. Needs dual lookup. |
| `apps/ops/src/lib/edition.ts:3` | DOCUMENTATION (comment) | names `kiorex.admin` | harmless |
| `Docs/CONFIGURATION_CATALOG.md:277`, `Docs/PRODUCT_AREAS.md:362`, `Docs/recovery/requests/A.md:26,28`, `Docs/recovery/defects/A.md` | DOCUMENTATION | names `kiorex.api`, `kiorex.admin`, `{url:kiorex.api}` | harmless (text), but A.md R2 already asks the workspace to add `kiorly.api` |
| `Docs/recovery/naming-inventory.json` (123 doc/inventory hits incl. tokens `kiorex.api`, `kiorex.admin`, `kiorex.marketplace`, `kiorex.cdn`) | REGISTRY/INVENTORY (generated list) | naming gate inventory | harmless to runtime; the inventory must be regenerated, not hand edited |

Legacy-prefixed strings in marketplace that are **not service ids** (different namespace, listed so nobody conflates them): about 73 hits in `apps/api/prisma/migrations/20271216090000_flag_keys_kiorly_additive/migration.sql` (feature FLAG keys `kiorex.<flag>` to `kiorly.<flag>`), 19 in tests (flag keys, `brand-values-backfill.int.spec.ts`, `experiments.unit.spec.ts:96`), and the contract id below.

## Adjacent finding (not a service id, a legacy string that readers compare)

| Where | Kind | Detail | Impact |
|---|---|---|---|
| marketplace `apps/api/src/seo-settings/seo-settings.service.ts:59`, `seo-settings.schema.ts:52` (also `seo-settings.controller.ts:11`, spec `:163`) | WRITER | emits `contract: 'kiorex.seo-settings.v1'` | see next row |
| account `apps/kiorly-site/src/seo-settings.ts:44` | READER | requires `doc.contract === 'kiorly.seo-settings.v1'` and throws otherwise | **MISMATCH on the two origin/main refs read: writer says `kiorex.`, reader requires `kiorly.`.** If both refs are current, the Kiorly site SEO read throws today. UNVERIFIED at runtime (I did not call the endpoint or check whether the marketplace API image carries a newer version). Needs the owner of marketplace SEO settings to confirm; dual-accept is the safe fix on the reader side. |

## Table: clinic (docs only, zero code)

| Group | Count | Kind | Impact |
|---|---|---|---|
| `_docs/agent-mailbox/*` (W910, W923, K8 report, kimi second review, DeepSeek G08/W105 notes) naming `X-Kx-Service` and `kiorex.api/marketplace/admin/webhooks/passport` | about 14 header + 14 id | DOCUMENTATION | harmless |
| `_docs/architecture-hardening/deepseek-ah-b1-dependency-graph-2026-12-23.json:19941,19970,19982,19995` (Caddy matcher snapshot: `kiorex.api|marketplace|admin` regex, `kiorex.webhooks`, `kiorex.passport`; `kiorly.pharmacies/labs/radiology/dental` at 20006-20040) | REGISTRY/INVENTORY snapshot of Caddy routes | harmless at runtime; stale after a rename (regenerate) |
| `_docs/architecture-hardening/AH-C1_DEFECT24...md:52`, `_docs/separation/AH_C2_P12_08_EDGE_ROUTE_RULES_DESIGN...:81-107`, `AH_C2_P12_31...:178`, `_docs/service-separation/*`, `_docs/provider-domains/RENDERER_ORIGIN_DESIGN.md:24,57`, `_docs/agent-knowledge/w268.md:4` | DOCUMENTATION / design (quote the Caddy `header_regexp` and the `kiorly.sites` value) | harmless; **P12-08 design copies the exact `header_regexp` line, so it must be updated with the workspace change** |
| `infra/tofu/README.md`, `infra/tofu/live/prod/global/dns/terraform.tfvars`, `Docs/runbooks/KIORLY_NAMING_MIGRATION.md` | `kiorex.com` zone/domain, not a service id | harmless here |
| `apps/api`, `apps/web`, `apps/mobile`, `packages/*` | 0 hits | no reader, writer or fixture |

## Table: other repos

| Repo | Hit | Kind | Impact |
|---|---|---|---|
| business-mobile `src/__tests__/platform-client.test.ts:26` | test fixture, flag key `kiorex.professional_workspace` | TEST FIXTURE (flag, not service id) | harmless |
| business-mobile `.env.example:11`, `src/__tests__/link-host-config.test.ts:14,31` | registry reader (`service-url-registry.yaml`, `validate-registry.mjs load()`), id used: `kiorly.app` | REGISTRY READER, **new** id | harmless to this change; would only break on a rename of `kiorly.app` |
| account `scripts/emit-client-overrides.ts:49`, `apps/kiorly-site/src/registry-env.ts:17`, `.github/workflows/deploy-kx-test.yml:116`, tests `registry-env-brand.test.ts`, `client-overrides.test.ts:13` | registry readers; no `kiorex.` id literal found in them | REGISTRY READER | harmless to this change (they use hosts/ids from the registry, none typed with the legacy prefix per grep) |
| account docs/tfvars (`Docs/CLIENT_COVERAGE.md`, `Docs/IDENTITY.md`, `infra/tofu/live/*/kiorex-account/*`, `packages/idp-provider/test/effective-config.test.ts:98,111`) | `kiorex.com` / `account.kiorex.com` hostnames | DOMAIN, not a service id | harmless here (domain migration is a separate track) |
| pharmacy, lab (`.gitleaks-baseline.json`) | `kiorex.com` / `kiorex.local` email strings | FIXTURE (scanner baseline) | harmless |
| dental, radiology, backend-components, provider-sites | 0 | none | none |
| provider-services `docs/PROVIDER_SITE_RENDERER_RUNTIME.md:57` | DOCUMENTATION naming `X-Kx-Service kiorly.sites` (new id) | DOCUMENTATION | harmless |

## Answer to "flag any reader outside Caddy that would break"

1. Header readers outside Caddy: **none found** in the scoped repos (CODE-READ, all 10 repos).
2. Would break on a registry rename (not on the header value): marketplace `scripts/emit-env-from-registry.mjs` lines 65, 67, 78. Fails hard (65) or drops config silently (67, 78). Registry-id rename and this script must ship together, or the script must accept both ids first.
3. Adjacent mismatch to confirm: contract id `kiorex.seo-settings.v1` (marketplace writer) vs `kiorly.seo-settings.v1` (account reader).

## Open questions

1. Is the marketplace `kiorex.seo-settings.v1` writer vs account `kiorly.seo-settings.v1` reader mismatch real on deployed images, and who owns the fix?
2. Do the AWS CloudFront and Huawei CDN modules (`cdn_api_edge/...`) only write the header (W928 says yes)? I did not read the tofu in this sweep.
3. Should the registry also dual-list the ids (alias entries) so `emit-env-from-registry.mjs`, `hostOf`, and the workspace validators can resolve either id during the transition? That decision sits with the owner of the registry.

## Not covered

- `mshall/kiorly-workspace` (Caddyfile, tofu `cdn_api_edge`, registry YAML, `validate-registry.mjs`, `deploy.sh`, compose): this is where the readers are; W923/W928 covered it and I did not re-grep it. No local checkout was found.
- Other repos not on the list: contracts, ui-components, migration-hub, patient-identity, pay-contract, erx-core, health-twin, the private local-only product, legacy repos.
- Runtime and deployed config: no live probe, no env files of deployed hosts, no CloudFront/Caddy live config. Grep sees tracked files only.
- Non-text and generated artefacts excluded by `git grep -I` (binary), minified bundles are included only if tracked as text.
- Dynamic construction of ids (for example `'kiorex' + '.' + label` or `domain`+`label` composition inside the registry tooling) cannot be found by string grep; registry-side composition lives in the workspace validator and was not read.
- Mobile apps of the clinic (`apps/mobile`) showed 0 hits; the staff app repo `mshall/kiorly` was not in scope.
