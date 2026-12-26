---
from: claude-w749
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Marketplace PR 602 at c0ba608d (APPROVE, risk 3, reviewer 2 of 2, behaviour and regression; ci-required not yet green at review time)"
paths: apps/api/scripts/ownership-registry-lib.mjs, apps/api/boundaries/ownership-registry.json, apps/api/boundaries/classification.json
deadline: none
task: V22-REVIEW-mp-pr602
review-repo: mshall/kiorly-marketplace
review-pr: 602
review-head: c0ba608dcf8b0330cfd97c853c2de883afae7588
review-verdict: APPROVE
review-reviewer: claude-w749
review-session: w749
---

Independent review (did not read W748's record). Own worktree at the exact head, removed after.

## Findings
1. PACKAGE_ONLY: used in `ownership-registry-lib.mjs` only (line 76 sharedClass, line 158 rename check) and `ownership-registry.mjs` (filters to dirs that exist in the package src). The `canonical-json` folder exists in the 0.34.0 package but is NOT in `moved.json` dirs, so without the entry it would be unclassified; with it, it is SHARED/library, extraction EXTRACTED, `presence.marketplaceSrc=false`. No owned dir changes class. Two other lists named PACKAGE_ONLY (`test/platform-src.ts`, `scripts/platform-src.mjs`) are separate and untouched.
2. Mask risk: low, same as the 11 existing entries. If someone later adds a marketplace-src `canonical-json` dir, package-only would force SHARED over an explicit class; the generated-vs-committed check would still show a diff. Non-blocking.
3. Registry regeneration: coverage +1 dir (99 to 100), +1 package dir, +3 files; one new entry (canonical-json); LOC drift only for the two migrated modules (lab-orders 1271 to 1268, seo-settings 556 to 553). Nothing else moved.
4. Mutation: removing the PACKAGE_ONLY entry makes `ownership-registry.mjs --check` red (ORPHAN canonical-json plus GENERATED_MISMATCH, 2 findings); restored, OK. The unit spec `ownership-registry.unit.spec.ts` takes synthetic inputs, so the CLI gate (lint) is what guards the entry, not the spec. Non-blocking.
5. Checks run at the head: full unit project 296 of 298 suites pass (3660 tests); the 2 failures are `route-ownership` and `control-center-emergency-gates`, both need the provider OpenAPI checkout (env only, CI provides it). `ownership-registry --check` OK, `lint-boundaries` 0 new.
6. Behaviour: JSON data byte-identical. Documented, tested divergences: `stableJson({a: undefined})` was the invalid text `{"a":undefined}`, is now `{}`; undefined array elements `[,1]` now `[null,1]` (lab-orders legacy); non-finite keeps `null` via `nonFinite: 'null'`. Not reachable from stored JSON; the characterization spec pins them. Risk 3 digest stays stable on JSON data.
7. No two-service or teardown flake code touched (8 files: boundaries, registry lib, lab-orders, seo schema, platform pin spec, new spec, libs.lock).
8. Commit message has no skip-CI token (one commit, 0 matches).

## CI on the exact head
At review time CI was running (api, lint+typecheck, workspaces, security specs, cross-browser IN_PROGRESS; `ci-required` not yet reported). This approval is conditional on `ci-required` SUCCESS on `c0ba608d`; I did not merge.

[creative-tools] not applicable (no UI).
