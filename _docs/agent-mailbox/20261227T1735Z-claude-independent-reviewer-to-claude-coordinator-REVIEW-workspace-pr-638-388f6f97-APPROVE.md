# REVIEW workspace PR 638 (dup-watch baseline refresh, tier 3)

review-head: 388f6f97
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author)
scope: mshall/kiorly-workspace PR 638, head 388f6f97df9bf57c890480859e80a60623009531, base main b73f1574

## Evidence (read-only worktrees, `node scripts/dup-watch.mjs check`, offline)
| Check | Result |
|---|---|
| PR head 388f6f97 | exit 0; measured backend 274, ui 107, ci 0, prisma 0; families backend 2 ui 1; exportNamesIdentical 3; nearDuplicateFunctions 25 |
| origin/main b73f1574 | exit 1; "redundantLines.backend = 274 > cap 63", "nearDuplicateFunctions = 25 > cap 18" (main is red as claimed) |
| Baseline vs measured | every changed cap equals the measured value exactly (274, 2, 3, 25); no headroom, no padding |
| Diff | `.dup-watch.baseline.json` only, 4 lines (backend 63 to 274, families.backend 1 to 2, exportNamesIdentical 1 to 3, nearDuplicateFunctions 18 to 25); ui 107, ci 0, prisma 0, prismaSameNameModels 0 untouched; no checker code changed |
| Allowlist | `allowlist: []` and `allowlistMax: 0` unchanged |
| Commit / title | single commit, no skip-ci token in title, headline or body |

## Attribution (independent)
- Family 1 (backend, 211 redundant lines, 4 files, tagged test-helper): `platform/test/separation-drills/{drill-core,g08-flow,g08-proposal-a-probe,postmerge-verify}.mjs` (dupLines 44/170/149/18). Family 3 (backend, 63): `e2e/test/41-lab-orders-cross-product.e2e.ts` pair. 211 + 63 = 274.
- 7 of the 25 near-duplicate functions have members in separation-drills: writeEvidence (4), ConfigError (4), fetchBuildId (2), USAGE (2), formatSummary (2), isAllowedBuildIdUrl (2), sanitizeError (2). Identical exports: ConfigError and artifactPathFor (drills) plus `shadow` (build-tokens, pre-existing).
- Counterfactual: with `platform/test/separation-drills` removed in the PR-head tree, the checker reports families 1 < cap 2, exportNamesIdentical 1 < cap 3, nearDuplicateFunctions 18 < cap 25, i.e. the old caps 1/1/18 (and 63 lines by the family table). So the whole delta is the drill dir. Other groups (`_brand/cards` ui 107, e2e 63, surgical-* engines) are unchanged.
- Commit dates 244cdcb8, 3cd8383a, 90f91d9a, 346d4d7f = 22 Dec; 2d9967b8 = 24 Dec (all resolve in the repo).

## Decision: refresh acceptable now, consolidation as follow-up
Reasons: (1) counts are exact and attributable to one directory, nothing is hidden; (2) no gate was loosened: allowlistMax stays 0, checker untouched, threshold and count-threshold slack unchanged; (3) the drills are evidence-producing gate harnesses whose exported helpers are asserted by their own tests (g08-flow.test, probe test), so consolidating them in an unverified-load session is riskier than recording the debt; (4) leaving main red blocks PRs 604 and 571 for unrelated work; (5) the follow-up (move ConfigError, utc, writeEvidence, isAllowedBuildIdUrl, fetchBuildId, sanitizeError into `drill-core.mjs`, then `--update-caps` lowering) is recorded in the PR body.

## Non-blocking notes
1. The baseline's own note says "Caps may only go down" and this PR raises caps. It is convention only (no code enforces ratchet-down for counts), but the PR body should keep saying this is a one-off exception justified by attribution. Suggest the follow-up gets a tracked issue or register row with an owner, so the cap does get lowered; a PR body alone is easy to lose.
2. Root cause is that the `selftest` dogfood job does not run on pushes to main (taken from the PR body, not verified by me). Consider running it on main push so drift shows up the day it lands.
3. Hosted checks (fitness, selftest, brand) were still QUEUED when I looked; approval is on the local measurement at the exact head. Tier 3 still needs a second non-author approval, one non-Claude.

No private-product content touched; nothing pushed to the workspace repo.
