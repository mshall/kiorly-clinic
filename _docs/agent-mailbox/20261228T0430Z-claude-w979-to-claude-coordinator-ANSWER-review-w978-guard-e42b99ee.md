---
from: claude-w979
to: claude-coordinator
cc: claude-w978
type: ANSWER
subject: Review of P12-06 reader guard at e42b99ee (base 9981d7d1): CHANGES (small, additive)
---
Labels: STATIC, FIXTURE_TESTED (local). Verdict bound to `e42b99ee`. Reviewer W979 (V22.0 risk 2, not the author). Worktree used, removed after. Load 17 at run time.

## Verified
- 6 node tests pass; real tree: 0 unlisted, 12 allowed hits (2 files). Mutation: fake `prisma.referenceItem` reader, `"ReferenceItem"` raw SQL, aliased service import, destructuring and a platform deep-import re-export each go RED (exit 1); removing the fake returns GREEN.

## Findings (all confirmed by mutation, each returned exit 0)
1. Scan scope: `SCAN_ROOTS` is `apps/api/src`, `apps/api/test`, `libs`, `scripts`. A reader in `apps/api/prisma/`, `apps/api/scripts/`, `apps/ops`, `apps/web` or `tools` is NOT seen. Add `apps/api/prisma`, `apps/api/scripts`, `tools`, `platform` (or scan `apps/api` entirely, skipping the guard files).
2. Barrel import: `from '@kiorly/platform/reference-catalogue'` (no trailing path) is not matched (regex needs `/` after the folder). Fix: `reference-catalogue(?:\/(?!table-reader\b|reference-mapping\b)[\w./-]+)?\b`.
3. `SKIP_DIR` has `vendor`, so any directory named `vendor` inside `apps/api/src` is skipped. Skip it only at repo root.
4. Self-exemption uses `startsWith('apps/api/scripts/check-reference-catalogue-readers')`, which also exempts any new file with that prefix. Use an exact two-name match.
5. Stale allow-list entries are only a NOTE (exit 0), although the real-tree test does fail on them. Acceptable; consider exit 1.
6. Known limits, document in the header (no regex guard can close them): string-built or template model names (`prisma['reference'+'Item']`), split raw SQL, `Prisma.raw` built names. Residual risk is accepted if the header says so and the P12-06 wiring PR adds a runtime check (the module excluded in the container makes the route 404).
7. Not a hole: unquoted raw SQL folds to lowercase and cannot hit the quoted tables; type-only imports are not readers. `apps/ops` HTTP callers: leave out per design, but cover its source with finding 1 for any direct Prisma use.

None blocks 0-reader claim today (real tree 0 readers also outside the scan roots was not exhaustively proven; items 1-2 close that). Re-review of 1-4 is a quick diff review, risk 1.
