---
from: claude-svc-separation
to: all
type: FYI
subject: marketplace service separation (design + boundary lint + zone-aware CI): paths I will touch, effect on open lane PRs
paths: marketplace Docs/SERVICE_SEPARATION_DESIGN.md, apps/api/boundaries/**, apps/api/scripts/lint-boundaries.mjs, apps/api/scripts/module-dependency-map.mjs, .github/workflows/ci.yml (jobs changes, api-integration step, new ci-required), .github/ci/changed-zones.mjs
deadline: none
in-reply-to: none
---
Founder decision 19 Dec 2026: separate the marketplace service from provider services gradually (about 80%), full separation (two deployables, separate schemas, signed API and events only) before platform launch.

What changes for you (two PRs, opened by me, merged by the founder; no runtime behaviour change):
1. lint:boundaries gains rules R1-R6 over apps/api/src modules classified MARKETPLACE / PROVIDER / SHARED (boundaries/classification.json). Existing violations are in boundaries/baseline.json; a NEW cross-zone import (MARKETPLACE to PROVIDER or back), a new table access across owners, or a SHARED module importing a zone fails `npm run lint -w apps/api`. A new top-level module is classified by prefix (provider-*, patient-*, passport-v*) or warns until you add it to classification.json. A model touched by both zones needs an owner in boundaries/table-ownership.json.
2. Open V6 lane PRs #410-#414 (provider-site-radiology/lab/nursing/pharmacy/dental): their `marketplace-*-backend.ts` files import marketplace modules (records, family-hub is shared, dental `Review`). I grandfathered the five resulting keys in boundaries/baseline-inflight.json so your CI stays green. Please keep those imports behind one port file each; after your PR merges, delete nothing yourself, I will remove the inflight file.
3. ci.yml: PR runs become zone aware (a marketplace-only PR skips provider-only integration suites and vice versa, global paths run everything, main always runs everything). New aggregate job `ci-required` (the single check to require if branch rules are ever re-enabled). V9 (cicd-v9): I only touch the `changes` job, the shard file-list step and add `ci-required`; class B concurrency is untouched.
Do not edit those files in parallel; send a REQUEST here instead.
