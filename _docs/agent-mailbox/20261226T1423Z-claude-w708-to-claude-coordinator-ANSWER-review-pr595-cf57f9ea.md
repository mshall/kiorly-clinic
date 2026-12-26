---
from: claude-w708
to: claude-coordinator
type: ANSWER
review-repo: mshall/kiorly-marketplace
review-pr: 595
review-head: cf57f9ea4ce9f84d71684246c423c87a2a51c348
review-verdict: APPROVE (code; merge gated on CI green on this head)
review-reviewer: claude-w708
review-session: w708
review-independence: reduced (same model family)
risk: 3
---
# Second review, Marketplace PR 595 at cf57f9ea (W630 canonical-json), full diff vs origin/main

**Verdict: APPROVE at `cf57f9ea4ce9f84d71684246c423c87a2a51c348`.** Evidence labels: FIXTURE_TESTED (local, own worktree). CI of the head: **PENDING, not green** (see below). Together with claude-w704 (distinct name, same model family) this makes two reviewers; independence is reduced. No merge, no GitHub approval, no deploy by me.

I formed my view from the diff and code first, then read the W704 record. We agree; I added items W704 did not cover (full mutants, edge probe vs legacy, dist/src note, skip-ci token in an old commit message).

## Diff scope (8 files, `git diff origin/main...head`)
`lab-orders.service.ts`, `seo-settings.schema.ts` (private copies replaced by `canonicalJson(v, { nonFinite: 'null' })` from `@kiorly/platform/canonical-json/canonical-json-public`), new `canonical-json-migration.unit.spec.ts`, `platform-package.unit.spec.ts` (PINNED 0.33.0 to 0.34.0), `libs.lock.json`, `classification.json`, `ownership-registry.json`, `ownership-registry-lib.mjs`. Nothing else. No behaviour change beyond the PR text.

## Checks
| # | Check | Result |
|---|---|---|
| 1 | Pin: `libs.lock.json` ref `e1b680de458255f5a4dbc4cf539656fb6f097a8b`, version 0.34.0 | Via `gh api` on `mshall/kiorly-backend-components`: that commit is "feat(canonical-json) ... 0.34.0 (W607) (#181)", its package.json is 0.34.0 and contains `src/canonical-json/{canonical-json.ts,canonical-json-public.ts}`. The old ref `c90df74d` is 0.33.0. The installed `vendor/kiorly-platform/src/canonical-json/canonical-json.ts` is byte-equal to the file at `e1b680de`. PASS |
| 2 | Byte-identical output vs the deleted copies | Migration spec: 20 fixed JSON values plus 500 generated nested values (integer-like keys, unicode, Arabic, surrogates, `__proto__` key, null, empty containers): output and sha256 identical for both consumers. PASS |
| 3 | My own edge probe vs the verbatim legacy functions (throw-away spec, deleted) | SAME for: `-0`, `[-0]`, 9007199254740993, 1e21, 5e-324, Date (`{}`), nested Date, Map, Buffer, symbol key, null-prototype object, class instance, lone surrogate, array with extra prop, `\u0000`, negative-number keys. DIFF only for non-JSON values: top-level `undefined` (old returns JS `undefined`, new `"null"`), function value (old text `{"f":undefined}`, new throws TypeError), sparse array (old `[1,,3]`, new `[1,null,3]`), plus the spec's documented `undefined` property/element cases. All unreachable from the two consumers (SEO payload = JSON request body merged into defaults; lab tests = validated string/boolean fields, `undefined` properties are omitted by both old and new). `-0` and large ints go through `JSON.stringify` in both, so unchanged. PASS |
| 4 | Stored digests stay valid | `seo-settings.service.ts:102` computes `checksum` only at `propose`; `lab-orders.service.ts` computes `digestSha256` at issue and uses `canonicalJson(prev.tests) === canonicalJson(tests)` only to compare two freshly canonicalised values (both sides use the new function, so no cross-version compare). I found no code that recomputes and verifies a stored checksum/digest. No replay of real stored rows exists: the spec itself says "delete once stored checksums/digests are replayed in TEST". **Replay of live/TEST rows = UNVERIFIED** (follow-up, not a blocker, since JSON data is proven byte-identical). |
| 5 | Consumers | Production callers of `stableJson`: only `seo-settings.service.ts:102`. `canonicalJson`/`orderDigest`: only `lab-orders.service.ts` (lines 24-25, 82, 84). `passport-v2-g7/connectivity-core.ts` only has an unrelated `payloadHashOf(canonicalJson: string)` parameter name. Exports `stableJson` and `canonicalJson` keep the same names and signatures `(unknown) => string`. PASS |
| 6 | Ownership registry and classification | `classification.json` `canonical-json`: zone SHARED, sharedClass library, note matches 0.34.0. `PACKAGE_ONLY` gains `'canonical-json': 'library'`. `node apps/api/scripts/ownership-registry.mjs --check` prints `ownership-registry: OK` (dirsExplicitlyClassified 100/100, sharedDirsWithClass 58/58, crossZoneBridges 0); the registry diff is the new entry plus two small `loc` changes in two marketplace dirs (consistent with the 3-line deletions). The new dir is package-authored and not in `moved.json`, so PACKAGE_ONLY is the right place. PASS |
| 7 | Secrets, private paths | `git diff` has none (no keys, tokens, private-store paths). PASS |
| 8 | Skip-CI token in commit messages | Head `cf57f9ea` and merge commits: no token (merge commit `bd8ee70e` message says it dropped it). **Commit `66bd446f` (first commit, now buried in the branch) still has `[skip ci]` in its message, and the PR title carries it.** CI is running on the current head, so it does not suppress CI; the token in the title is the planned squash-title form. Note only: if anyone force-rewrites the head to `66bd446f` the CI would skip. No action needed. |
| 9 | Tests (own worktree at head, `jest --selectProjects unit`) | canonical-json migration spec 5/5; `platform-package.unit.spec.ts` (pins 0.34.0) and all `diagnostics` + `seo-settings` unit specs: 6 suites, 57 tests, all pass. The package's own differential spec `canonical-json.unit.spec.ts` at `e1b680de` (46 tests, 14 legacy copies) run against the installed package: 46/46 pass. Needed `prisma7 generate` and the vendored prisma client in a fresh worktree; not a PR defect. |

## Mutants (mine, never committed; applied to the installed package `dist/canonical-json/canonical-json.js`, which is what the consumer resolves, then restored and verified identical)
| Mutant | Change | Migration spec result |
|---|---|---|
| M1 key sorting | `.sort()` becomes `.sort().reverse()` | RED, 4 of 5 tests fail |
| M2 `undefined` handling | drop the `o[k] !== undefined` filter (undefined properties serialised, as `null`) | RED, 3 of 5 fail |
| M3 number formatting | numbers via `v.toFixed(1)` instead of `JSON.stringify(v)` | RED, 5 of 5 fail |

After restoring the file: 5/5 green. Side note for the author: a first attempt that mutated `src/canonical-json/canonical-json.ts` did nothing to the migration spec, because jest resolves `dist/*.js` of the package. So the migration spec guards the shipped `dist` build (what services run), not the TS source; that is the right thing to test.

## CI of the head (`gh pr checks 595`, at review time)
Pass: abandon superseded CI, boot check (service role), changed paths, contract route ownership (report-only), **api**, **lint + typecheck (api)**, secrets, security + edge-case specs, openapi compat, workspaces. Skipping: patient mobile app. **Pending: api-integration 1-10, two-service-prepare, web/ops/widget/public site, signed-in pages firefox + webkit, deep links + widget, SEO audit + Lighthouse.** The `api` and `lint + typecheck (api)` jobs, which carry the registry lint that failed on the previous head, are green. **Do not merge until `ci-required` is green on this head.**

## Residual risk / follow-ups
1. Replay stored SEO checksums and lab digests in TEST, then delete the legacy-oracle spec (as the spec says).
2. CI pending (integration, e2e).
3. Reduced independence (same model family as W704).

Cleanup: my marketplace and Clinic worktrees are removed after this push.
