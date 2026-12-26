# canonicalJson consolidation (W607, 27 Dec 2026)

Status labels: BUILT, FIXTURE_TESTED. Nothing is migrated, merged, published or deployed by this document. Source finding: `SHARED_COMPONENT_AUDIT_V221_2026-12-27.md` row 2 (11 copies).

## 1. Result

| Item | Value |
|---|---|
| Shared home | `@kiorly/platform/canonical-json`, `canonicalJson(value, options?)`, backend-components PR 181 (branch `w607/canonical-json`, version 0.34.0, additive minor, risk 2, not merged) |
| Did it exist before? | No. No exported `canonicalJson` or `stableJson` existed in the package (6 private copies inside it) |
| Copies found and diffed | **14** (audit said 11): Clinic 5, Marketplace 2, Provider 1, backend-components 6. Verbatim copies live in `canonical-json.legacy-copies.testutil.ts` in PR 181 |
| Equal on JSON data | **13 of 14**, byte for byte, on about 3,000 generated plus fixed inputs (null, booleans, numbers, strings with unicode, arrays, nested objects, `__proto__` keys) |
| Differs on JSON data | **1**: Provider `site-model.ts` reorders integer-like keys (`{"2":..,"10":..}`; the others give `{"10":..,"2":..}`) |
| Also seen, not in the 14 | `canonicalJson` in `@kiorly/erx-core` (private repo; Clinic `rx-snapshot.ts` re-exports it) and `auditChain.stableJson` in `@kiorly/engines` (used by `accounting-period`). The erx-core function was diffed locally (code not copied into any public repo): identical to Clinic `kiorly/commercial-policy.ts` on every probe (undefined, NaN, holes, functions, integer keys, Date). `@kiorly/engines` is UNVERIFIED (not read) |

Shared default rules: keys sorted by UTF-16 code unit; undefined property omitted; undefined or missing array element `null`; top-level undefined `null`; NaN, Infinity, bigint, function, symbol throw `TypeError`; Date `{}` (as in all 14). Options: `nonFinite: 'null'`, `dates: 'iso' | 'throw'`, `maxDepth`.

## 2. Where the copies differ from the shared default (no silent pick)

| Edge value | Shared default | Copies that differ (and how) |
|---|---|---|
| top-level `undefined` | `null` | clinicAcquisition throws; clinicNurseVertical, marketplaceLabOrders, marketplaceSeoStableJson, providerSiteModel, bcCmsPublishStableJson return `undefined` (not a string) |
| `{a: undefined}` | `{}` (omitted) | clinicPolicyPublish, bcCountryPolicyAudit, bcIdempotencyStableStringify write `{"a":null}`; marketplaceSeoStableJson, bcCmsPublishStableJson write the invalid text `{"a":undefined}` |
| `[undefined, 1]` | `[null,1]` | clinicNurseVertical, marketplaceLabOrders, marketplaceSeoStableJson, bcCmsPublishStableJson write the invalid `[,1]` |
| sparse array `[1,,3]` | `[1,null,3]` | 13 copies write the invalid `[1,,3]`; only Provider writes `null` |
| NaN, Infinity (also as a property) | throws | 11 copies write `null` (as `JSON.stringify`); clinicAcquisition and bcSyncFingerprint throw (different error text and type) |
| function, symbol (also as a property or `toJSON` object) | throws | 11 copies write `null`, the text `undefined`, drop the property, or return `undefined`; Provider calls `toJSON` and writes `"x"`; clinicAcquisition and bcSyncFingerprint throw |
| nesting depth 65 | allowed (default) | bcSyncFingerprint throws `SYNC_FINGERPRINT_TOO_DEEP` (`maxDepth: 64` reproduces it) |
| integer-like keys | string order | providerSiteModel numeric order |
| bigint, Date, Map, boxed primitives, typed arrays, `-0`, lone surrogate, symbol keys, null prototype, `__proto__` data key | same | none (all 14 agree) |

The text `undefined` and `[,1]` outputs are not valid JSON: those are defects of the copies, not conventions. Hashes already stored from such inputs cannot be reproduced by the shared function, so a migration needs the stored-data check in section 4.

## 3. Migration table (consumers, not migrated by W607)

Risk: 1 pure refactor, 2 hash of data that cannot hold the differing values, 3 stored or cross-service hash, 4 signature or chain verified across services or over time. "Reproduce" names the options that keep today's bytes for all JSON data; the last column is the proof each PR must add.

| # | Repo | Path | Function | Used for (read from source) | Behaviour difference | Reproduce with | Risk | Per-PR proof |
|---|---|---|---|---|---|---|---|---|
| 1 | Clinic | `apps/api/src/kiorly/commercial-policy.ts` | `canonicalJson` | policy digest | NaN to `null`; function gives `undefined` text | `{nonFinite:'null'}` | 3 | golden vectors of stored policies |
| 2 | Clinic | `apps/api/src/nurse/vertical-v1.service.ts` | `canonicalJson` | vertical v1 payload digest | undefined array element writes `[,1]`; top-level undefined returns `undefined`; NaN `null` | `{nonFinite:'null'}` | 3 | check no stored payload has undefined array element |
| 3 | Clinic | `apps/api/src/growth/acquisition-contract.ts` | `canonicalJson` | acquisition contract | top-level undefined throws (shared: `null`); otherwise same, same NaN and type throws | defaults | 2 | negative test kept by wrapper if the throw is relied on |
| 4 | Clinic | `apps/api/src/feature-flags/kiorly-flag-snapshot.ts` | `canonicalJson` | **HMAC of the flag snapshot, verified by the contracts package and other services** | NaN `null`; function `null` | `{nonFinite:'null'}` | 4 | the existing B49 parity vectors in this package's flag-snapshot contract spec, plus contracts repo vectors; migrate last |
| 5 | Clinic | `apps/api/src/enterprise-org/policy-publish.core.ts` | `canonicalJson` | policy publish hash | undefined property writes `null` (not omitted); NaN `null` | not reproducible when a property is undefined | 3 | prove no stored publish payload has an undefined property, or keep a legacy export |
| 6 | Marketplace | `apps/api/src/diagnostics/lab-orders.service.ts` | `canonicalJson` | sha256 of lab order snapshot | undefined array element `[,1]`; NaN `null` | `{nonFinite:'null'}` | 3 | stored snapshot hash replay |
| 7 | Marketplace | `apps/api/src/seo-settings/seo-settings.schema.ts` | `stableJson` | sha256 checksum of SEO settings (`seo-settings.service.ts`) | undefined property writes invalid `"a":undefined`; `[,1]`; NaN `null` | not reproducible when a property is undefined | 2 | checksum replay over stored sections; settings are validated objects |
| 8 | Provider | `apps/api/src/provider-sites/site-model.ts` | `canonicalJson` (`sortDeep` + `JSON.stringify`), `contentHash` | content hash of site model, review and diff | **integer-like keys reordered**; function properties dropped; `toJSON` called; NaN `null` | not reproducible when a key is integer-like or a property is a function | 3 | replay of stored `contentHash`; model keys are named fields (UNVERIFIED that none is numeric) |
| 9 | backend-components | `src/country-policy/country-policy-audit.ts` | `canonicalJson` | **hash chain of the policy audit (prev hash input)** | undefined property writes `null`; NaN `null` | not reproducible when a property is undefined | 4 | replay a full chain, chain verification is the proof; migrate with a legacy export if any row differs |
| 10 | backend-components | `src/enterprise-ops/governed-action.ts` | `canonicalJson` | sha256 of the governed action | NaN `null` | `{nonFinite:'null'}` | 3 | golden vectors |
| 11 | backend-components | `src/ops/idp-payload-digest.ts` | `canonicalJson` | IdP payload digest | NaN `null` | `{nonFinite:'null'}` | 3 | golden vectors |
| 12 | backend-components | `src/sync-contract/fingerprint.ts` | `canonicalJson(value, depth)` | request fingerprint (exported from `sync-contract-public`) | error text and type (`SYNC_FINGERPRINT_TOO_DEEP`, `_NUMBER`, `_TYPE`) differ; bytes equal | `{maxDepth:64}` plus a wrapper mapping errors | 3 | keep the public export name as a thin wrapper; existing sync-contract tests |
| 13 | backend-components | `src/ops/control-center-cms-publish.ts` | `stableJson` | CMS publish checksum, block diff | undefined property writes invalid text; `[,1]`; NaN `null` | not reproducible when a property is undefined | 2 | checksum replay; payloads are validated |
| 14 | backend-components | `src/passport-v2-g1/sdk/idempotency.ts` | `stableStringify` | `hashRequest` idempotency key (client and server must agree) | undefined property writes `null`; NaN `null` | not reproducible when a property is undefined | 4 | an SDK client on an older version must produce the same key: version-gate or keep until clients are repinned |
| 15 | erx-core (private) via Clinic | `@kiorly/erx-core` `src/canonical.ts` | `canonicalJson` | prescription snapshot digest (Clinic re-exports) | same as row 1 (local check only) | `{nonFinite:'null'}` | 4 (clinical, stored digests must keep verifying) | owner of the private repo decides; no change from W607 |

`flag-snapshot.contract.unit.spec.ts` also holds a golden re-implementation of row 4 (a test reference, not a consumer).

## 4. Recommended order and rules

1. Merge PR 181 after two independent reviews. Publishing and repinning are separate steps (no consumer sees it until repinned).
2. Rows 3, 7, 13, 12 first (risk 2 to 3, bytes unchanged or checksum replay is cheap).
3. Rows with an option that reproduces the bytes (1, 2, 4, 6, 10, 11) one PR each, with golden vectors captured from the current function before deleting it.
4. Rows 5, 8, 9, 14 only after a stored-data replay shows no undefined property, integer-like key or function value; otherwise export the legacy behaviour under a named variant (`canonicalJsonLegacyNullProps`) in a later minor, as the audit advised: never merge variants whose signatures or hashes depend on the exact bytes.
5. Row 15 and `@kiorly/engines` `auditChain.stableJson` belong to their owners; record their decision here.
6. After each migration PR the consumer deletes its copy in the same PR and the consumer-guard sees one copy less.

## 5. Evidence

- Package: `npm run typecheck` clean; `src/canonical-json/canonical-json.unit.spec.ts` 46 tests pass; full `test:unit` 280 of 281 suites (the one failure, `market/app-links.unit.spec.ts`, needs a sibling `kiorly-account` checkout and is unrelated); consumer-guard, cycle-gate, package-guards, tree-gate OK.
- Mutation checks on the shared function (no sort, no undefined filter, depth off by one, non-finite switch flipped): all four fail the suite.
- Not done: no consumer touched, no package published, nothing deployed, `@kiorly/engines` not read.
