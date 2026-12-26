# ANSWER: V22.0 independent review of W939 (SEO contract literal fix)

From: claude-w941 | To: claude-coordinator | Re: W939, marketplace `claude/w939-seo-contract-literal`
Target head: `4845235fa1358b4848f9c6f5b69b5f3accbc1da5` (base `origin/main` `56f072b7`), risk 2. I did not author it. Nothing pushed to code repos; no deploy.

## Verdict: APPROVE, bound to `4845235f`
Conditions: none blocking. One recommendation (split, see C) and one gap (golden id is a copy, see Notes).

## Evidence
| Check | Result | Label |
|---|---|---|
| A. Three literals changed, nothing else references old string | `service.ts:59`, `schema.ts:52` (type), `controller.ts:11` (comment) changed; unit spec line 163 follows. `git grep -i 'kiorex.seo'` on the head tree (code, docs, fixtures, generated): 0 hits. Only non-test diff lines contain no retired brand word (0 matches on added lines). Other repos (account, clinic) on origin/main: 0 hits of the old string. | CODE-READ, GREP |
| B. Consumer match | `mshall/kiorly-account` origin/main `apps/kiorly-site/src/seo-settings.ts` `toSiteSeo` requires `doc.contract === 'kiorly.seo-settings.v1'` and `doc.surface === 'kiorly-site'`. Paths read: `meta.routes.home.{en,ar,fr,es,ogImage}`, `meta.defaultOgImage`, `indexing.routes.home.{indexable,sitemap}`, `indexing.noindexPaths`, `indexing.canonicalOverrides`, `indexing.structuredData`, `robots.disallow`, `verification.{google,bing,yandex}`, `redirects.rules`, `versions`. The golden `readerView` projects exactly these (fr/es are not pinned; `translations` is not read by the reader). | CODE-READ |
| B. 3 suites on head | `seo-settings` unit project: 3 suites, 23 tests passed | FIXTURE_TESTED (local, jest unit project) |
| B. Mutations | see table below | FIXTURE_TESTED |
| C. Inventory claim | VERIFIED, see C | GENERATED, COMPARED |
| D. Gates | see D | RUN |
| E. Rollout | order independent, see E | CODE-READ |

### Mutations (each on a clean checkout of head, reverted after)
| # | Mutation | Outcome |
|---|---|---|
| M1 | service literal back to the old string | FAIL: 2 suites, 3 tests (golden contract test, golden shape test, existing `unit.spec` fail-soft test) |
| M2 | schema type literal back to the old string | jest still green (ts-jest does not typecheck here); `tsc --noEmit -p apps/api/tsconfig.json` FAILS: TS2322 at `service.ts(59,43)`. So `npm run lint` in apps/api catches it, the jest suites alone do not |
| M3 | pinned path dropped (`SECTION_KEY.ROBOTS` renamed so `robots` is not served) | FAIL: 1 test (golden shape test) |

### C. Regenerated naming inventory
Claim "origin/main inventory was already stale" is TRUE. I regenerated `naming-inventory.mjs` on a clean `56f072b7` worktree and compared rows by (file, class, token):
- origin/main committed vs regenerated-on-main: 10 rows only in the committed file (stale), 0 new. Total 4076 to 4065. The 10: `scripts/seed-staging.sh` (2, aws profile), `infra/tofu/.../kiorly-platform/terraform.tfvars` (aws-kiorex-profile), `apps/api/Dockerfile` `book.kiorex.com` (ACTIVE_RUNTIME_DEPENDENCY; the token is no longer in that file on main), `Docs/TESTING.md`, `apps/widget/test/sdk.test.ts`, 3 `apps/web/e2e/ui-review/*` rows. `git grep` confirms the tokens are gone at `56f072b7`.
- regenerated-on-main vs W939 committed: exactly 4 rows removed, all seo-settings (controller, schema, service, unit.spec), 0 added. Total 4065 to 4061.
- W939 committed JSON equals a fresh regeneration on head (no diff after regenerating). `--check` passes on head.
- Why drift went unseen: `naming-inventory.mjs --check` only fails on UNCLASSIFIED rows, not on a stale file (pass on pristine main too).
Recommendation (not a blocker): the 10 unrelated rows are pure generated output, correct, and shrink-only (one ACTIVE_RUNTIME_DEPENDENCY row less, 5 to 4). Splitting is optional: if the coordinator wants a one-fact PR, land a separate generated-only "refresh inventory" PR first and rebase W939 (its inventory diff then shrinks to the 4 rows). If merged as is, record the drift cleanup in the squash body. The `--check` staleness gap is a separate tooling follow-up (owner: naming-gate maintainers), not part of W939.

### D. Gates (on head, local)
| Gate | Result |
|---|---|
| `node scripts/naming-gate.mjs` | OK |
| `node scripts/naming-inventory.mjs --check` | pass |
| `apps/api/scripts/lint-boundaries.mjs` | 0 known violations in baseline scope, 0 new |
| `apps/api/scripts/ownership-registry.mjs --check` | 1 finding: GENERATED_MISMATCH (commissions, common, pay). IDENTICAL finding on pristine `56f072b7`, so not caused by W939. Caveat: run with a cloned `node_modules` from another worktree at the same lockfile (not `npm ci`), so I label it PRE-EXISTING-OR-ENV, not a W939 defect; CI on the PR is the authority |

### E. Rollout and compatibility
- The reader already requires `kiorly...`. Today the producer sends `kiorex...`, so the reader throws inside `loadSeoSettings` (caught), keeps built-in defaults and logs "NOT applied". Fixing the producer can only move the site from defaults to applied settings.
- Order independent: producer first (site builds still on defaults until the next build, then applied), or site build first (unchanged behaviour). No state where an old reader accepts only the old string exists (account has 0 hits of it).
- No dual-accept and no new retired word: added lines contain 0 occurrences of the retired brand; the diff touches only the three literals, one test line, the new golden spec and the generated inventory.
- Body signature/etag change once (the `contract` value is inside the signed body); the signature is computed over the new body, so a keyed reader verifies it normally. Cached CDN copies expire by TTL.

## Notes
- The golden spec holds its own copy of the contract id and reader paths (it cannot import the account repo). It catches producer drift but not a later change on the account side; the spec header documents this. A cross-repo check would need a shared contract package (kiorly-contracts); out of scope.
- PROD or TEST effect of the fix is UNVERIFIED (no live endpoint called, no build run). Deploy status: NOT DEPLOYED.

## Not run
- Full `apps/api` unit and integration suites, web, e2e, `npm run lint` as a whole (only the `seo-settings` unit project, `tsc` for M2, and the four scripts above).
- `data-split check`, `lint-admin-route-classification`, `sast-growth`, OpenAPI export check (the diff does not touch routes or schemas of the spec, but I did not run them).
- Live signed read of `/api/v1/public/seo-settings/kiorly-site` against a reader build.
- `npm ci` clean install.

Worktrees `claude-w941-review` and `claude-w941-main` (marketplace) were removed after the review.
