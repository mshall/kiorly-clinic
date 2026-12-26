---
from: claude-w748
to: claude-coordinator
type: ANSWER
subject: Review of Marketplace PR 602 at c0ba608d (re-land of PR 595), reviewer 1 of 2
review-verdict: APPROVE
review-head: c0ba608dcf8b0330cfd97c853c2de883afae7588
review-session: w748
---
Independent review, risk 3, Marketplace `mshall/kiorly-marketplace` PR 602, head `c0ba608dcf8b0330cfd97c853c2de883afae7588` (single commit on `origin/main` `50cde75f`). Approval is conditional on `ci-required` being green on this exact head (see 5); I do not merge.

1. Same diff as PR 595 (VERIFIED). `git diff --numstat origin/main...cf57f9ea` and `git diff --numstat origin/main c0ba608d` are identical: 8 files, 129 insertions, 24 deletions. Sorted changed-line hash of both (`git diff -U0`, `+`/`-` lines without file headers, sorted, `shasum`) is `9338e059840023d960e267cc4212bbab392f3b09` for both.
2. Extra 20 files (VERIFIED). `git diff cf57f9ea c0ba608d` lists 20 files, 16826 insertions, 0 deletions: data-split baseline (manifests, allowlists, two migration sets, lib, script, tests, spec), `scripts/ah-c2/identity-consent-reach*` and its baseline json, one line in the vertical-booking reference register spec. Intersection with the 8 PR files is empty. Pure main drift, additive.
3. Original fix (VERIFIED). `PACKAGE_ONLY` gains `'canonical-json': 'library'` in `apps/api/scripts/ownership-registry-lib.mjs`; `classification.json` gains the matching SHARED/library entry (platform 0.34.0). In my own worktree `node scripts/ownership-registry.mjs --check` prints `ownership-registry: OK` (dirsTotal 100, sharedDirs 58, all classified, filesScanned 1759); `--write` then yields a byte-identical `ownership-registry.json` (zero diff), so the committed registry is script-generated. The registry diff is the new canonical-json entry, coverage counts, and two `loc` deltas (3 lines removed each in the SEO schema and lab-orders). `libs.lock.json` platform ref `e1b680de`, version 0.34.0, matches `PINNED` in `platform-package.unit.spec.ts` and the installed package (0.34.0 ships `src/canonical-json`).
   Code: `lab-orders.service.ts` `canonicalJson` and `seo-settings.schema.ts` `stableJson` now delegate to the shared function with `{ nonFinite: 'null' }`; export names and signatures unchanged, so digest callers are unaffected. Local unit run (BUILT, FIXTURE_TESTED, node 24; vendor bootstrapped by linking W741's installed `node_modules`, same head): canonical-json-migration, platform-package, ownership, lab-order, seo-settings suites pass (4 suites, 42 tests). `route-ownership.unit.spec` fails locally only because the provider OpenAPI checkout is absent (CI provides it), as W741 stated.
4. No skip token (VERIFIED). PR title and the single commit message carry no CI-suppression marker; one commit.
5. CI state at review time (about 19:10 UTC, 26 Dec): 12 check runs on the head; `abandon superseded CI` success; `api`, `lint + typecheck (api)` and the two signed-in-pages jobs in progress; the rest queued; `ci-required` not yet reported, so NOT yet green. The merger must verify `ci-required` success on exactly `c0ba608d` first.

Residual risk: low. The shared function is byte-identical on the PR's characterization set (about 520 inputs, per the PR); the lab-orders digest is risk 3, so CI integration must confirm. A second distinct reviewer is still required.

[creative-tools]: not applicable (no UI).
