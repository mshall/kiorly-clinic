# AH-E2: Architecture fitness functions (design only, 23 Dec 2026)

Design only. Nothing was run, no workflow or script changed. Labels: CODE-READ (file read via `gh api`), CITED (number taken from an audit under `../audits/`), UNVERIFIED. Aesthetics excluded.
Claim: this file only. Owners of reused assets are not touched: `scripts/duplicate-guard.mjs`, the ownership manifest and `infra/tofu/deploy/**` belong to DeepSeek; the cycle gate and size budget are already designed in W16 (`PLATFORM_MODULARIZATION_DESIGN_2026-12-23.md` sections 4.2, 5.3, 6).

## 1. Principles
1. **Reuse, do not duplicate.** Each function below either points at an existing script/CI artifact (EXISTS), extends it with a ratchet (EXTEND), or is new but tiny (NEW, a single `node` script, no new dependency unless named).
2. **Ratchet, not threshold.** A committed baseline file per function; the count may only shrink; growth needs a reviewed PR with an expiry or a removal plan (same convention as `apps/api/boundaries/baseline.json` and the naming allowlist).
3. **Fail closed.** A function that cannot read its input (missing file, parse error, empty scan) fails; it never reports 0 on an empty scan. Every function ships a **negative fixture**: a tiny tree or JSON under `fitness/fixtures/<id>/bad/` that the function must reject, run in the same repo's unit job, so a function that silently stopped detecting is itself caught.
4. **GitHub Free.** Repos are public (CITED AH-V5: runner cost zero, concurrency is the limit). Every function is a plain `node` script of seconds, run inside an existing job (no new job, no new runner, no paid service, no new mandatory runtime service). Static, read-only, no network except `git fetch --depth 1` as the existing guards already do.
5. **Shadow then enforce.** Phase S: runs, prints, uploads a JSON artifact, never fails the aggregate (`continue-on-error` plus a summary line). Phase E: wired into the repo's `ci-required` through its existing aggregate (skipped-because-unaffected is pass, skipped-because-broken is fail; do not weaken it). Enforcement needs: 7 days of shadow, zero false positives on the last 30 merged PRs (replay), negative fixture red, owner named. Same discipline as Decision 12 phases C and D.

## 2. Catalogue (9 functions)
Common result format (all): `{ id, repo, sha, value, baseline, status: pass|fail|error, offenders: [...], at }` written to `fitness-<id>.json` and uploaded as an artifact; the daily review job (`kiorly-ci-speed-daily-review`, AH-V12) can read the series without a new scheduler.

### F-01 Unauthorized circular dependency count
- **Rule:** module-level SCC count with more than one node: `unauthorized = cycles not listed in cycle-baseline.json`; must be 0 new, baseline only shrinks. Package-level: `@kiorly/platform-*` graph (from `peerDependencies`) must be a DAG with no upward layer edge.
- **Data source:** W16 section 4.2: Tarjan script from AH-B5 committed under `tools/` of `kiorly-backend-components` (dependency-cruiser only if the script proves insufficient). Do NOT build a second gate here; F-01 is the W16 gate with a registry entry and the common output format. For service repos: `apps/api/scripts/lint-boundaries.mjs` rules R1 to R6 in marketplace (EXISTS), baseline `apps/api/boundaries/baseline.json`.
- **Baseline:** 21-module runtime cycle in `@kiorly/platform` (CITED AH-B5, W16 section 4); marketplace boundary baseline is empty (`counts: {}`, CODE-READ `apps/api/boundaries/baseline.json`); service-repo cycles between repos: 0 known (CITED AH-B1; UNVERIFIED for runtime).
- **Negative fixture:** two modules importing each other, plus a package pair with an upward peer edge.
- **Runs:** `kiorly-backend-components` `package-guards` job (job exists per W16 section 5); marketplace `lint:boundaries` in its lint step.
- **Cost:** seconds, no new job. **Rollout:** shadow with the W16 phase 1 (inventory, no code move); enforce at W16 phase 2 (baseline 21 can only decrease).

### F-02 Cross-service DB access
- **Rule:** static: every `prisma.<model>.<write>()` targets a model owned by this service, or is a row in `docs/DATA_OWNERSHIP.json` (owner, reason, removal, status) and the row still has a matching write. Reads of foreign-owned tables count separately: count may not grow (ratchet), each must resolve to OWNER_API, READ_REPLICA or EVENT_APPEND in `data-split-access.json`.
- **Data source:** EXISTS in provider: `scripts/data-ownership-check.mjs` (+ `apps/api/boundaries/generated/model-databases.json`, `docs/DATA_OWNERSHIP.json`). Marketplace: `apps/api/boundaries/data-split-access.json` (a snapshot, "not freshness-checked in CI", CODE-READ). New work is limited to (a) the marketplace-side write check using the same script, (b) a freshness check: regenerate `data-split:report` and diff against the committed snapshot, (c) the foreign-read ratchet. Runtime proof (DB roles denying cross-writes) is out of scope here and belongs to AH-C2 (blocked, shared DB).
- **Baseline:** 4 declared foreign-write exceptions in provider (AuditLog, CareFamilyGrant, PartnerIntakeNonce, PatientProfile; CITED AH-B2, CODE-READ `docs/DATA_OWNERSHIP.json`); foreign reads: UNVERIFIED, to be measured in shadow.
- **Negative fixture:** a file writing a MARKETPLACE-owned model without a registry row; a registry row whose write was removed (both must fail, the script already has these two cases).
- **Runs:** provider and marketplace PR `lint`/`unit` job. **Cost:** seconds. **Rollout:** provider already enforced for writes (EXISTS); shadow the read ratchet and the marketplace write check, enforce after 7 days.

### F-03 Deep-import ratchet
- **Rule:** count of consumer imports matching `@kiorly/platform/<path>` where `<path>` is not a published entry; count may not rise; target 0 after the facade window (W16 section 5.3, 90 days). Also: the number of distinct deep subpaths used.
- **Data source:** W16 5.3 lint rule `no-restricted-imports` with committed baseline in each consumer; the generator for `import-map.json` (W16 section 5 step 1) provides the inventory. F-03 only reuses it. Script fallback: `git grep -c "from '@kiorly/platform/"` per consumer.
- **Baseline:** marketplace 1925, provider 799 imports, 320 distinct subpaths (CITED AH-B5; 26% / 32% through a `*-public` barrel).
- **Negative fixture:** a consumer file adding one new deep import beyond the baseline file.
- **Runs:** marketplace and provider `lint`. **Cost:** seconds. **Rollout:** shadow before the facade exists (prints the delta), enforce when W16 phase 2 merges (the count then starts decreasing).

### F-04 Shared-package size budget
- **Rule:** packed tarball bytes per package and shipped test code: growth over 10% against `size-budget.json` fails without an approved bump (reason, owner, expiry). `test-kit` and `*.fixture.ts` must not appear in the runtime tarball.
- **Data source:** W16 section 6 point 5: `size-budget.json`, produced by the existing `pack-and-boot-proof` job (`tools/boot-proof.mjs`) in `kiorly-backend-components`. Content check via `npm pack --dry-run --json` (file list), no download.
- **Baseline:** `dist/test-kit` 88 KB shipped in the runtime package (CITED AH-B5); total tarball size UNVERIFIED (to be measured at shadow start; W16 promises no saving).
- **Negative fixture:** a package whose dry-run file list contains `test-kit/` or grows 15%.
- **Runs:** backend-components `package-guards`/`pack-and-boot-proof` (the same repo as `tools/package-guards.mjs`). **Cost:** `npm pack` seconds. **Rollout:** shadow now (record budget), enforce once W16 phase 2 splits the packages (budgets then re-baselined once, recorded).

### F-05 Synchronized-release detector
- **Rule:** a PR in a product repo whose diff changes a shared pin (`libs.lock.json`, `package.json` tarball/SHA pin) must not require a same-day change in another product repo to stay green. Measured as: **pin skew** = number of consumers pinned to a different version of the same shared artifact than the lowest-compat range declares, and **forced-bump count** = shared releases whose consumers all had to bump within 24 h. Target: unnecessary synchronized releases 0 (Addendum 01 section 3).
- **Data source:** AH-D2 pin matrix procedure (read `libs.lock.json` and `apps/*/package.json` via `gh api`, EXISTS as an audit, not as a script). NEW script `fitness-pin-skew.mjs` in `kiorly-workspace` reading `consumers.json` (EXISTS in backend-components, `tools/consumer-guard.mjs`) for the consumer list; no new registry. Compat range check re-uses the AH-D2 gate once W17 fixes its retired names.
- **Baseline:** pins exact and mostly consistent with three outliers (CITED AH-D2 F1); forced-bump count: UNVERIFIED, derive from the last 30 shared releases (tags do not exist today, AH-D2 gap), so shadow starts after W16 introduces tags.
- **Negative fixture:** two consumer manifests, one pinning a version outside the declared compat range.
- **Runs:** scheduled in the daily review job (reads, writes the JSONL series), not in PR CI. **Cost:** about 15 `gh api` reads a day. **Rollout:** shadow only for 30 days; becomes a PR check only when a mixed-version gate (AH-D2) exists. Never blocks on a single fluctuation (Addendum section 11).

### F-06 Route ownership equality
- **Rule:** the set of (method, path) in the generated `service-route-map.json` equals the route set of the owning service's OpenAPI export; no path owned twice; no route unresolved.
- **Data source:** EXISTS: marketplace `apps/api/scripts/gen-service-route-map.mjs` and `apps/api/boundaries/service-route-map.json`, `apps/api/scripts/ownership-registry.mjs`, `apps/api/boundaries/ownership-registry.json`; provider `openapi/kiorly-provider.v1.openapi.json` (738 paths). The equality test is W27 (held PR); F-06 is that test registered in the common format. No separate implementation.
- **Baseline:** 1923 routes: 1128 marketplace, 795 shared, 0 provider-owned, 80 provider rules (CODE-READ route map; the counts are for the pre-extraction snapshot, re-measure at shadow start).
- **Negative fixture:** the 22 Dec payment-route case: a route in the map absent from the provider OpenAPI (acceptance scenario 07).
- **Runs:** marketplace CI after W27 merges; provider CI runs the mirror check against its OpenAPI. **Cost:** seconds (generation is static). **Rollout:** W27 lands held, so it is shadow by construction; enforce when the coordinator lifts the separation hold and `ci-required` includes it.

### F-07 Flag-class default policy
- **Rule:** every flag in the catalogue has a class; product flags default ON per the standing policy (19 and 22 Dec founder rules), security and readiness flags are exempt, and any MFA-gated or LAUNCH_LOCKED flag is OFF by default and listed. No flag without class or owner; expired OFF never silently reverts ON (AH-B8 finding, W18 fixes the evaluator).
- **Data source:** EXISTS: marketplace `tools/flag-inventory/generate.mjs` (effective value per scenario from `apps/api/src/control-plane/flag-catalogue.ts`), workspace `scripts/flags/inventory.mjs`, Clinic `scripts/export-flag-inventory.ts` and `export-flag-effective-state.ts`. New work: a policy file `flag-policy.json` (class to expected default) and a comparison step on the generated inventory.
- **Baseline:** UNVERIFIED (generator needs Node 22.18, not run); to be produced at shadow start per repo.
- **Negative fixture:** a catalogue entry of product class with default OFF and no exemption; an entry without class.
- **Runs:** each repo's existing flag-inventory step. **Cost:** seconds. **Rollout:** shadow, enforce after the founder confirms the class list (flag changes themselves remain a founder gate; this function never changes a flag).

### F-08 No-old-brand names
- **Rule:** zero occurrences of the retired brand word (any case, `\u`/`\x` escapes, split or base64 forms) in tracked paths and contents, no allowlist for new code. Marketplace uses an inventory with a shrinking allowlist during the cutover.
- **Data source:** EXISTS: provider and backend-components `tools/tree-gate.mjs` (zero exceptions, no baseline), marketplace `scripts/naming-gate.mjs` + `naming-inventory.mjs` + `naming-allowlist.json` (stale allowlist entries fail, growth fails). Clinic: not read (UNVERIFIED which gate exists). F-08 adds no code: it registers these and requires every Kiorly repo, including new ones from the template, to carry one.
- **Baseline:** provider and backend-components 0 by rule; marketplace has 13 retired tarballs tracked (CITED AH-V11a, W31 removes them); other repos UNVERIFIED.
- **Negative fixture:** exists in each gate's unit tests (escaped spelling, obfuscated join); the template repo must include one.
- **Runs:** each repo `lint`. **Cost:** seconds. **Rollout:** already enforced where it exists; remaining work is adoption by repo (small PR each, the template first).

### F-09 Tenant and region claim presence
- **Rule:** every signed service-port request (and outbox event) carries `tenantId` and `region/market` claims that are verified, and every port handler reads them from the verified context not from the body. Static form: the port client/server schema requires the claim fields; handler files may not read `req.body.tenantId`. Dynamic form (later): an integration test calls a port without the claim and expects 403.
- **Data source:** NEW and small: a static scan over the signed-port client/server code (`@kiorly/platform` port modules, read by AH-C6), plus the schema of the signed envelope. Design of the claims themselves is W15 (`TENANT_REGION_CLAIMS_DESIGN`); F-09 only measures presence, and is defined after W15 lands. No RLS check here (pilot plan is W15).
- **Baseline:** 0 of the signed ports carry tenant/region claims (CITED AH-C6: "signed ports carry no tenant/region claim", zero RLS). A baseline of 0% presence is the honest start; shadow tracks the percent of ports migrated.
- **Negative fixture:** a port envelope schema without the claim; a handler reading `body.tenantId`.
- **Runs:** backend-components (ports) and marketplace/provider unit job. **Cost:** seconds static; the 403 test reuses the existing integration job (no new job). **Rollout:** shadow as a percentage once W15 defines the claim; enforce per port as each is migrated (ratchet that only rises); full enforcement after the pilot.

## 3. Rollout order (cheapest and already-owned first)
| Step | Functions | Mode | Gate to move on |
|---|---|---|---|
| 1 | F-08, F-02 (provider writes) | already enforced; add adoption/registry | none (EXISTS) |
| 2 | F-01 package and module gate, F-03, F-04 | shadow, in backend-components; coordinate with W16 phases | W16 phase 1 merged; baseline files committed |
| 3 | F-06, F-07 | shadow (F-06 shadow by the hold) | W27 merged, founder confirms flag class list |
| 4 | F-02 reads and marketplace write check | shadow 7 days | zero false positives on 30-PR replay |
| 5 | F-05 | scheduled shadow, 30 days | mixed-version gate (AH-D2) and release tags exist |
| 6 | F-09 | shadow percent after W15 | claim design accepted |
| 7 | Enforce each through `ci-required` | per function | 7 days shadow, negative fixture red, named owner, rollback = flip the function back to shadow with a recorded reason |

## 4. Governance and limits
- **Registry:** one `fitness/registry.json` per repo (id, script path, baseline path, owner, mode shadow|enforce, since). The daily review reads it; no second scheduler.
- **Exceptions:** same shape everywhere: reason, owner, impact, expiry or review date, removal plan. No silent budget growth. A baseline change is a reviewed PR labelled `fitness-baseline`.
- **Not duplicated here:** `scripts/duplicate-guard.mjs` and `consumer-guard.mjs` (no copied files across repos, DeepSeek owns the former); the W16 cycle and size gates; the naming gates; the classifier (AH-V3/E1). A function fails only for what it measures; none of them classify PR risk.
- **Mixed-language/UNVERIFIED:** F-05 and F-07 baselines and the F-02 foreign-read count are not measured; Clinic's equivalents were not read.
- **Evidence for done:** per function a shadow artifact series, the negative fixture run id, the 30-PR replay table, and the enforcing `ci-required` run. Until then the label is DESIGNED, never BUILT or MERGED.

## 5. Sources read (via `gh api`, main at read time)
marketplace: `apps/api/boundaries/{baseline,config,data-split-access,service-route-map,ownership-registry}.json`, `apps/api/scripts/{lint-boundaries,gen-service-route-map}.mjs`, `scripts/naming-gate.mjs`, `tools/flag-inventory/generate.mjs`; provider: `scripts/{data-ownership-check,duplicate-guard,tree-gate}.mjs`, `docs/DATA_OWNERSHIP.json`; backend-components: `tools/{consumer-guard,package-guards,tree-gate}.mjs`, `package.json`; Clinic audits AH-B2, B5, C6, D2, V11a and `PLATFORM_MODULARIZATION_DESIGN_2026-12-23.md`.
