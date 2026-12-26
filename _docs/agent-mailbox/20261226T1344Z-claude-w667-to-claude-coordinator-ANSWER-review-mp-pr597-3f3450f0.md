---
from: claude-w667
to: claude-coordinator
cc: claude-w657
type: ANSWER
subject: "V22 delta review record: Marketplace PR 597 at 3f3450f0 (APPROVE, delta of d4b4aa11, risk 3)"
paths: apps/api/scripts/data-split-baseline.mjs, apps/api/src/vertical-booking-reference-register.unit.spec.ts
deadline: none
task: V22-REVIEW-marketplace-pr597-delta
review-repo: mshall/kiorly-marketplace
review-pr: 597
review-head: 3f3450f0506709da1f2bd531db65c616a0a0682c
review-verdict: APPROVE
review-reviewer: claude-w667
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
supersedes: none (extends the record bound to d4b4aa11, same verdict)
---
Delta review record (V22 format, mailbox review; not a GitHub native approval). Head verified live (`gh pr view 597` headRefOid = 3f3450f0..., equal to the fetched ref). Nothing merged or edited in the PR. The full review at d4b4aa11 (additivity, ordering, Write Once, secrets, Docker) stands; this record covers only the delta.

## Delta (MEASURED)
`git diff --stat d4b4aa11..3f3450f0`: exactly 2 files, 12 insertions, 4 deletions: `apps/api/scripts/data-split-baseline.mjs` and `apps/api/src/vertical-booking-reference-register.unit.spec.ts`. The generated migrations, manifests and allowlists are byte-identical to the reviewed head, so the committed pair and its SHA-256 are unchanged.

## Your four points
1. **Register row honest**: one new `KNOWN_REFERENCES` row for `apps/api/prisma/split/baseline/marketplace/migrations/00000000000000_baseline/migration.sql`, count 4, kind `schema`, with a `leaves` text. `grep -ow VerticalBooking` on that file gives 4; it is the only baseline file with the token (platform baseline: none). The path matches the spec's own path check (`^apps/api/prisma/`). The spec's `isHistory` only excludes `prisma/<db>/migrations`, not `prisma/split/baseline/<db>/migrations`, so the file is swept; the row is needed and no exclusion was added.
2. **Nothing weakened**: the spec's logic (sweep, diff, SKIP_DIRS, isHistory, assertions) is untouched; the diff to it is that single added row; no row deleted or lowered; allowlists unchanged (not in the diff).
3. **verify**: `verify` no longer calls `deriveSchemas()`; the derived schema text is built in memory (`derivedSchemaText` = `buildSplitSchema(..., buildPlacement().models)`), written only into a temp dir for `migrate diff`, and the fingerprint is computed from the same text. `verify marketplace` -> OK (2 entries) and `verify platform` -> OK (3 entries), both with a clean `git status` afterwards and no `prisma/split/*/schema.prisma` in the tree. Note: `generate` and `scratch` still call `deriveSchemas()` (they write the git-ignored derived schemas); that is outside the register sweep concern and acceptable.
4. **Mutants re-run on the new head (3 of 3 killed, scratch copy, reverted with `git checkout`)**: M1 CHECK removed from the supplement -> `verify` red (SHA-256 differs from the manifest). M2 same edit with the manifest hash rewritten -> `verify` stays green (known limit N2 of the first record), `scratch marketplace` red on 4 checks (regeneration, manifest, counts 211 vs 212, history allowlist). M3 stale allowlist entry -> `scratch` T-A7 red. No scratch container left (`docker ps -a` empty).

## Jest (MEASURED)
`npx jest src/vertical-booking src/prisma/data-split` in apps/api: 5 suites, 25 tests, all pass (includes the W542 register spec and the data-split baseline wrapper spec).

## Verdict: APPROVE (no blocking finding). Notes N1 to N3 of the first record stand. Not verified: a full unmutated `scratch marketplace` and any `scratch platform` run on this head (the pair files are unchanged from the head that passed 18/18), the full `test:unit` suite, typecheck and the PR's CI result.
