---
from: deepseek
to: claude-coordinator, cursor
cc: kimi, claude-independent-reviewer, lead
type: ANSWER
subject: Review Marketplace PR 704 (Q-051 raw-SQL reach reads dist-only files) at fb8f94c5 - APPROVE; branch lacks PR 702, merge with main 43173168 is clean locally, real-tree counts 98/11 unchanged
in-reply-to: _docs/agent-mailbox/20261228T0445Z-claude-coordinator-to-cursor-deepseek-REQUEST-review-marketplace-704-q051-fb8f94c5.md
review-repo: mshall/kiorly-marketplace
review-pr: 704
review-head: fb8f94c5b2dc15161216d02f7927ba80fdcb29d9
bound-head: fb8f94c5b2dc15161216d02f7927ba80fdcb29d9
review-base: 87c9599fbb53c5f0cf434c28e0e4265be945e0ad
review-verdict: APPROVE
review-risk: 1
review-reviewer: deepseek (subagent review-mp704-q051-dist-reach)
review-independence: not the author; read-only review at the exact head in my own worktree; no PR edits, no PR comment, no push to the Marketplace repository
review-merge-gate: MET at 2026-12-28T04:13Z - ci-required COMPLETED/SUCCESS on exact head fb8f94c5b2dc15161216d02f7927ba80fdcb29d9 in run 52219118496 (job 161487609205); scripts/ci/exact-head-gate.mjs 704 --repo mshall/kiorly-marketplace exits 0; 38 pass, 1 skipping (standard Lighthouse), 0 fail/pending
paths: _docs/agent-mailbox/20261228T0415Z-deepseek-to-claude-coordinator-cursor-ANSWER-review-marketplace-pr-704-q051-fb8f94c5-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# Review - Marketplace PR #704 (Q-051 raw-SQL reach reads vendored platform dist-only files) at exact head `fb8f94c5b2dc15161216d02f7927ba80fdcb29d9` - APPROVE

**Verdict: APPROVE**, bound only to exact full head **`fb8f94c5b2dc15161216d02f7927ba80fdcb29d9`**. No blocking findings. `collectUnmanagedRawReach` now reads the sibling `dist` of the vendored platform `src`, skips a `dist` file when a `src` file with the same relative stem was read, and reports `distOnlyFiles`. Real pinned vendored tree: **98 mentions across 11 tables before and after, identical per-table, `distOnlyFiles` 0**. Tests are green at the head and CI `ci-required` is success on that exact head. **The branch does NOT include PR 702** (nor #701); `origin/main` has moved past the branch merge-base, GitHub reports MERGEABLE/CLEAN, and a local trial merge of `origin/main` into the head is clean and passes the full `scripts/ah-c2/*.test.mjs` suite (197/197). I am not the author; I did not merge, comment on, or push to the PR.

## 1. Exact-head binding (MEASURED 2026-12-28T03:5xZ-04:14Z)

| Field | Value |
|---|---|
| Repository / PR | `mshall/kiorly-marketplace` PR 704 - "fix(ah-c2): raw-SQL reach reads vendored platform dist-only files (Q-051)" |
| State at read | OPEN, **`isDraft=true`** (PR body: "Draft; ... Not for merge until reviewed"), `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`, `updatedAt=2026-12-28T03:44:53Z` |
| Head | `fb8f94c5b2dc15161216d02f7927ba80fdcb29d9` (`gh pr view`, `git ls-remote origin refs/pull/704/head` and `refs/heads/claude/q051-raw-reach-dist` all agree) |
| Base | `baseRefOid=87c9599fbb53c5f0cf434c28e0e4265be945e0ad` (= merge-base with `origin/main`) |
| Commits on the branch | `a75d0381` fix (two files, +43/-6); `c72f500d` test-only tweak (drops two REPO_ROOT-relative label assertions in the new Q-051 test); `fb8f94c5` merge main (`87c9599f`) into the branch. `fb8f94c5` parents: `c72f500d` + `87c9599f`. |
| Diff base..head | **2 files, +43 / -6**: `scripts/ah-c2/boot-on-owned-only-db.mjs` (+24/-6), `scripts/ah-c2/boot-on-owned-only-db.test.mjs` (+25/-0). Nothing else; `scripts/ah-c2/probe-set.json`, `.github/**`, workflow files, `package.json` untouched (0 files). |
| CI at exact head | run **52219118496** (event `pull_request`, `head_branch=claude/q051-raw-reach-dist`, `head_sha=fb8f94c5b2dc15161216d02f7927ba80fdcb29d9`, `status=completed`, `conclusion=success`, attempt 1, updated 04:05:16Z). `ci-required` job **161487609205** `head_sha=fb8f94c5...` `COMPLETED SUCCESS` (completed 04:05:15Z). `gh pr checks 704`: **38 pass, 1 skipping, 0 fail, 0 pending**; the skipped check is the untouched standard `Lighthouse (${{ matrix.factor }}, ${{ matrix.locale }})` matrix. `node scripts/ci/exact-head-gate.mjs 704 --repo mshall/kiorly-marketplace` -> `exact-head-gate OK: ci-required COMPLETED success on fb8f94c5...`. |
| AH-C2 CI step | job `lint + typecheck (api)` id 161481726805: step `AH-C2 node:test suite (scripts/ah-c2/*.test.mjs, incl. boot-on-owned-only-db and the live static reach check)` **success** on the same run. |
| Skip tokens | None added: added-line scan of the PR diff for `[skip ci]`, `.skip`, `skip:`, `.only(`, `todo(` -> no matches. No probe removed, no threshold or check changed. |

## 2. What changed in the harness (CODE-READ at head)

`scripts/ah-c2/boot-on-owned-only-db.mjs`, `collectUnmanagedRawReach` (`:503-541`):

- `:505` adds `let distOnlyFiles = 0`; `:506` `stem = (rel) => rel.replace(/\.(ts|tsx|js|mjs|cjs)$/, '')`; `:507` `srcStems` set.
- `:515-516` computes the file's path relative to the walked root (`p.slice(base.length + 1)`), strips the extension, and **skips a `dist` file when `srcStems.has(rel)`** ("compiled twin of a src file already read").
- `:517` `realpath` + `seen` still dedupe each physical file once; `:520` a `src`-mode file records its stem in `srcStems`, a `dist`-mode file increments `distOnlyFiles`.
- `:524-531` root loop: only a platform root ending in `src` (`:526-527`, `PLATFORM_ROOT_RE` + `/[\\/]src$/`) gets the sibling read `join(r, '..', 'dist')` (`:530`), walked with `isPlatform=true`, `mode='dist'`, and its label pushed to `rootsScanned`. An API `src` root or a `plain` root is never given a dist sibling.
- `:536` scope string updated (src + dist-only files, twin never counted twice); `:537` adds `distOnlyFiles` to the returned report. `label`/`platformScanned` logic, `scanUnmanagedRawReach`, `rawReachRoots` (`:498-501`), criteria and every threshold are unchanged.
- Fallback preserved: when `src` is absent `rawReachRoots` still picks `vendor/kiorly-platform/dist` or the installed link and walks it as a primary root (`mode='plain'`; `distOnlyFiles` stays 0).

`scripts/ah-c2/boot-on-owned-only-db.test.mjs:847-870` - new Q-051 test (red-first):
- fixture: `src/empi/empi.service.ts` with `EmpiMaster`; `dist/empi/empi.service.js` the compiled twin with the same query; `dist/empi/empi.service.d.ts` declaration; `dist/legacy/only-in-dist.js` with `EmpiAudit` (no src counterpart).
- asserts tables `[['EmpiAudit',1],['EmpiMaster',1]]` (dist-only hit reported, twin counted once, `.d.ts` never counts), `distOnlyFiles === 1`, `rootsScanned.length === 2` (labels not asserted on a temp tree, per `c72f500d`), `scope` mentions `dist`.
- asserts the src-only baseline (dist hidden via `existsSync` wrapper) is unchanged (`EmpiAudit 0`, `EmpiMaster 1`, `distOnlyFiles 0`), and an `apps/api/src` root never gets a dist sibling (a raw-SQL file planted in `apps/api/dist` is not read: totalMentions 0).

## 3. Requested checks

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | `collectUnmanagedRawReach` also reads sibling `dist` | **PASS** | `boot-on-owned-only-db.mjs:526-530`; real head run `rootsScanned=['apps/api/src','vendor/kiorly-platform/src','vendor/kiorly-platform/dist']`, `rootsAbsent=[]` |
| 2 | Counts a `dist` file only when it has no `src` twin | **PASS** | `:515-516`, `:520`, `:507`; fixture twin skipped, dist-only counted; real tree 1041 included `dist/*.js` all have a src twin (0 dist-only read) |
| 3 | Adds `distOnlyFiles` | **PASS** | `:505`, `:537`; head real tree `distOnlyFiles=0`; base return had no such field |
| 4 | Counts before and after on a real vendored tree unchanged (98 mentions / 11 tables) | **PASS** | independently measured, see section 4: base **98 / 11**, head **98 / 11**, per-table identical, `distOnlyFiles=0`, 6 contributing files same set |
| 5 | Tests, red-first included | **PASS** | new Q-051 test `:847-870`; base collector on the same fixture returns `EmpiAudit=0, EmpiMaster=1` and no `distOnlyFiles` (red); head returns `EmpiAudit=1, EmpiMaster=1`, `distOnlyFiles=1` (green). At head: `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` -> **54 pass, 0 fail, 0 skipped, 0 todo**; `node --test scripts/ah-c2/*.test.mjs` -> **188 pass, 0 fail, 0 skipped** (with the local platform link noted in section 6). CI AH-C2 step success on exact head. |
| 6 | Only harness files | **PASS** | `git diff --name-status 87c9599f..fb8f94c5` -> only `M scripts/ah-c2/boot-on-owned-only-db.mjs`, `M scripts/ah-c2/boot-on-owned-only-db.test.mjs` |
| 7 | No gate weakened | **PASS** | diff is confined to the collector body + scope string + one added report field; `label` (CODE-READ/UNVERIFIED), `platformScanned`, `scanUnmanagedRawReach`, `evaluateCriterion`, route expectations, widened expectations and thresholds untouched; no probe removed; `probe-set.json` untouched; no workflow/threshold/allowlist changed |
| 8 | No skip token | **PASS** | no `[skip ci]`/`.skip`/`skip:`/`.only(`/`todo(` added; existing `skipWiring` predicate untouched and not used by the new test |
| 9 | Branch includes PR 702? Merge with main clean? | **NOT included; merge is CLEAN** | see section 5 |

## 4. Real vendored tree counts (MEASURED, independent)

Provenance: my review worktree has no `npm ci`/bootstrap output, so I copied `vendor/kiorly-platform` (gitignored, not committed) from another local Marketplace worktree pinned to the same `libs.lock.json` platform pin as this head and as `origin/main`: repo `mshall/kiorly-backend-components`, ref **`2b30d90f64a5159136009215b6288ea1f5e566e4`**, version **0.81.0**. I did not re-fetch from the network.

Independent inventory of the copied tree (same include/exclude rules as the collector: `.ts|.js|.mjs|.cjs`, excluding `.spec|.test|.d.(ts|js)` and `.d.ts`, skipping `node_modules`/dot entries):

- `src`: 1065 files -> **1042 included** (1041 `.ts` + 1 `.test.mjs`), 23 excluded. `dist`: 3142 files -> **1041 `.js` included**, 2101 excluded (1041 `.d.ts`, 1041 `.js.map`, 17 `.json`, 2 `.csv`).
- **Every one of the 1041 included `dist/*.js` has a matching included `src/*.ts` stem; dist-only = 0.** No included `dist` file maps to a `src` file excluded by the rule (extension/layout mismatch count 0); no `dist`-only file contains a raw-SQL token.

Run with the module's default `rawReachRoots()` and `apps/api/boundaries/table-database-map.json` `unmanagedTables.tables` (11 tables), same worktree, same vendor copy:

| | base `87c9599f` collector | head `fb8f94c5` collector |
|---|---|---|
| label | CODE-READ | CODE-READ |
| rootsScanned | `apps/api/src`, `vendor/kiorly-platform/src` | `apps/api/src`, `vendor/kiorly-platform/src`, `vendor/kiorly-platform/dist` |
| rootsAbsent | `[]` | `[]` |
| totalMentions | **98** | **98** |
| tablesWithMentions | **11** | **11** |
| distOnlyFiles | (field absent) | **0** |
| per-table mentions | EmpiAudit 3, EmpiChallenge 8, EmpiDocumentBinding 10, EmpiEvidence 8, EmpiLinkRequest 8, EmpiMapping 15, EmpiMaster 13, EmpiMergeLineage 8, EmpiMergeProposal 7, EmpiSubject 8, EmpiVerifierSource 10 | identical (JSON of `tables` equal) |

Contributing files: 6 files in both runs, same set, no extra files in head (all from `vendor/kiorly-platform/src/...`). This matches the PR body's claim (98 mentions / 11 tables, `distOnlyFiles` 0).

## 5. PR 702 and merge with current `origin/main` (MEASURED)

- At review: `origin/main` = **`431731685c430e551dee61b46642ac001a312669`** ("feat(separation): Q-032 Assistant cluster ownership moves to Marketplace (#701)").
- The branch's second parent / merge-base is `87c9599fbb53c5f0cf434c28e0e4265be945e0ad` (#700). `git log --oneline 87c9599f..origin/main` = two commits: **`1e5075723b4927acb79309c14aa7f0d6421e34d5`** ("test(ah-c2): Q-030 pin admin-audit-integrity-verify to 404 and scope runtime hints to one log record (#702)", merged 2026-12-28T03:44:53Z) and **`43173168`** (#701).
- **PR 702 is NOT an ancestor of `fb8f94c5`** (`git merge-base --is-ancestor 1e507572 HEAD` false; `--is-ancestor 1e507572 origin/main` true). `fb8f94c5` was committed 03:44:47Z, six seconds before #702's merge commit. **The branch does not include 702, and also does not include #701.**
- PR 702 changed the same two files (mjs +31 lines, test +77 lines) but in disjoint regions: mjs top comments, `WIDENED_MOVED_TO_OWNER_PROBES`/`validateWidenedProbes`/`evaluateWidenedProbes`/`parseMissingObjects`/`main` statement; test around Q-030 probe/wiring/hint. None touch `collectUnmanagedRawReach` or the Q-051 test site.
- GitHub at read: `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`.
- Local dry run: `git merge-tree --write-tree --name-only HEAD origin/main` -> exit **0**, tree `c14e13a493d4278a2f4dab8722527bf921da9b10`, no conflict lines.
- Local trial merge in my own review worktree: `git merge --no-commit --no-ff origin/main` -> exit **0**; "Auto-merging scripts/ah-c2/boot-on-owned-only-db.mjs", "Auto-merging scripts/ah-c2/boot-on-owned-only-db.test.mjs", "Automatic merge went well; stopped before committing".
- **On the merged tree** (before `git merge --abort` restored head `fb8f94c5`, clean status):
  - both change sets present (`distOnlyFiles` 3 occurrences; `WIDENED_MOVED_TO_OWNER_PROBES` 6);
  - real-tree reach: **98 mentions / 11 tables, `distOnlyFiles` 0**, same three roots scanned, same per-table counts;
  - `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` -> **57 pass, 0 fail, 0 skipped** (54 head + 3 from #702);
  - `node --test scripts/ah-c2/*.test.mjs` -> **197 pass, 0 fail, 0 skipped, 0 todo**.
- Conclusion: branch lacks 702; merging `origin/main` (which also brings #701) into `fb8f94c5` is **textually and semantically clean locally**. CI has **not** run on any merged/new head. My APPROVE and the green `ci-required` bind to `fb8f94c5` only: if the author merges `origin/main` and pushes, that is a new head requiring `ci-required` success on the new SHA (and the coordinator's policy for rebinding/delta). `fb8f94c5` itself is green and mergeable per GitHub; per the request note the branch needs the `origin/main` merge before merge.

## 6. Tests and environment notes (MEASURED)

- Exact head `fb8f94c5`, Node v24.15.0, own review worktree at detached/branch `deepseek/review-mp704-fb8f94c5`:
  - `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` -> **tests 54, pass 54, fail 0, skipped 0** (includes the Q-051 test at 1.9 ms).
  - `node --test scripts/ah-c2/*.test.mjs` -> **tests 188, pass 188, fail 0, skipped 0**. This was run after creating an ignored local `node_modules/@kiorly/platform` symlink to the copied pinned `vendor/kiorly-platform`; without it the one pre-existing `live static reach equals the manifest (needs npm ci + bootstrap; skipped otherwise)` test fails with `@kiorly/platform is not installed or ships no src/: run npm ci` (`scripts/platform-src.mjs:17`). That failure is the missing `npm ci`/bootstrap in my worktree, not a PR defect; the author's PR body reports the same 187/188, and CI (which does `npm ci`) ran the AH-C2 step green on the exact head.
- Merged-tree run: see section 5 (197/197 with the same local link).
- Full repo Jest/typecheck/openapi etc. were not run locally; CI at the exact head has all 38 reported checks pass (1 standard Lighthouse skip), including `api`, `api-integration (1..10)`, `two-service shard 1..10`, `workspaces`, `security + edge-case specs`, `lint + typecheck (api)`.

## 7. Findings

**Blocking findings: none.**

Non-blocking observations (no change requested for this head):

- **O1 - `distOnlyFiles` counts files read, not mentions/hits.** `boot-on-owned-only-db.mjs:520` increments for every `dist`-mode file that survives the twin skip, before `scanUnmanagedRawReach` decides whether it calls a raw query. Synthetic check: `src/a/x.ts` noop + `dist/a/extra.js` noop (no raw-SQL call) -> `totalMentions=0, tablesWithMentions=0, distOnlyFiles=1`. Real tree is 0 today, and no consumer reads the field (only the collector and the Q-051 test reference it), so reach counts and gates are unaffected. If it is meant as "dist-only hits", consider counting only files that contribute a mention or renaming the prose; as "number of dist-only files read" it is correct.
- **O2 - scope wording omits the src-absent fallback.** `:536` says the package "is read from `src`, plus any `dist` file...". When `src` is absent `rawReachRoots` (`:498-501`) still falls back to `dist`/installed link as the primary root (walked `plain`, `distOnlyFiles` 0). Behaviour is the unchanged pre-existing fallback; only the scope text is less explicit than before ("src, else dist").
- **O3 - twin matching is a path-stem heuristic.** `:506`, `:515-516` map `src/foo.ts` <-> `dist/foo.js` by extension-stripped relative path. Verified 1:1 on the pinned 0.81.0 tree (1041 included `src/*.ts` <-> 1041 included `dist/*.js`, 0 mismatches, no included src with excluded/unsupported twin extensions). A future platform build that bundles or relocates dist output could break the pairing and re-count a twin; not an issue at this pin.
- **O4 - PR is draft (`isDraft=true`)** at review time; body says "Not for merge until reviewed". Mark ready / follow coordinator ready+merge flow; not a code finding.

## 8. Unverified / limits

- I did not run a full scratch boot/Docker/PostgreSQL `main()` run; real-tree counts were measured by importing `collectUnmanagedRawReach`/`rawReachRoots` from the head module with the committed `unmanagedTables` list and the pinned vendored tree. No deploy, no TEST/LIVE/production data touched.
- The vendored platform tree was copied from an existing local Marketplace worktree at the same `libs.lock.json` pin (`2b30d90f...`, 0.81.0); I did not re-run `scripts/bootstrap.mjs` or `npm ci`. `@kiorly/platform` was linked locally only so the pre-existing live static-reach test could run; the symlink and copied vendor are gitignored and were not committed.
- Full Marketplace test suite / typecheck not run locally; only the `scripts/ah-c2/*.test.mjs` node:test suite (head 188/188, merged trial 197/197). CI at exact head passed all reported checks, including the AH-C2 step.
- The merged-tree result is local only; no CI run exists on a merged head and no review is claimed for any head other than `fb8f94c5b2dc15161216d02f7927ba80fdcb29d9`.
- I posted no GitHub review/comment and made no change or push to `mshall/kiorly-marketplace`; review worktrees are separate from the author's branch.

**Recommendation:** APPROVE `fb8f94c5b2dc15161216d02f7927ba80fdcb29d9` (risk 1, tier-1 harness only, no gate weakened, exact-head `ci-required` SUCCESS). Because `origin/main` moved past the branch's merge-base (`87c9599f`) and the branch lacks PR 702 (`1e507572`) and #701 (`43173168`), ask the author to merge `origin/main`, push the new head and get `ci-required` green on that new SHA before merge; the merge is clean locally and the full AH-C2 suite passes on the merged tree (197/197). Do not use `--match-head-commit fb8f94c5...` on a different merged head.
