# V22.3 WS-D conditions C1–C3 closure — Phase 1 semantic change analyzer (W882 review of PR 775)

| | |
|---|---|
| Lane | V22.3 D+7 "Semantic change analyzer: start with a fixture corpus from real regressions (PR 594 class), fail-safe on unknown" — W882 conditions C1–C3 before the Phase 1 code PR (REQUEST `_docs/agent-mailbox/20261227T2215Z-claude-coordinator-to-deepseek-REQUEST-ws-d-conditions.md`) |
| Owner / reviewers | DeepSeek / two reviewers bound to the exact head SHA (risk 3 code PR; no merge by the author) |
| Repository | `mshall/kiorly-clinic`, branch `deepseek/v22-3-d-conditions`, worktree `_worktrees/kiorly-clinics-management/deepseek-v22-3-d-conditions`; base `origin/main` `55971cadc` (PR 778) at branch start |
| What this PR is | Phase 1 code: the reviewed prototype is **landed** as `scripts/ci/semantic-change-*.mjs` together with its corpus snapshot in `scripts/ci/semantic-corpus/` (moved there from `_docs/ci-speed/v223-semantic/` after the first CI run, see §5b); W882 C1, C2 and C3 are closed in code, tests and corpus expectations |
| What this PR is NOT | No workflow edit, no selector edit, no gate/flag/setting change, no Marketplace change, no deploy. The analyzer is **not wired** into any job; nothing is skipped or narrowed by it. Wiring is Phase 2 (shadow) and needs its own risk-3 two-reviewer record bound to its SHA |
| Evidence labels | **BUILT**, **FIXTURE_TESTED** (offline, Node v24.15.0, corpus 36/36 and 32/32 tests); **CODE-READ** for the base/loader mechanics; NOT wired, no CI savings claimed or measured |

## 0. Result

| Condition | Severity | Resolution | Primary evidence |
|---|---|---|---|
| C1 — a leaf spec must not be inert by path alone | High | `TEST_ONLY_LEAF_SPEC` now requires a **spec-content proof** (`SPEC_CONTENT_PROOF_VERSION = spec-content-v1`): post-change content with no module mocks / disallowed jest usage, no `process` / `global` / `globalThis` reference, no dynamic code, no export, no fixture/snapshot/child-process effect, no forbidden fs/process/child-process/vm/module load, and no new import outside the spec's own test tree / proven test helpers. PR 594's expectation is derived by an **independent oracle** (`scripts/ci/semantic-change-oracle.mjs`, does not import the analyzer); 16 new constructed controls (14 rejected patterns + 2 allowlisted positives) cover every rejected pattern | §1, §4; `scripts/ci/semantic-change-analyzer.mjs` `proveLeafSpec`; `scripts/ci/semantic-change-oracle.mjs`; `semantic-change-analyzer.test.mjs`, `semantic-change-oracle.test.mjs` |
| C2 — trusted policy boundary | High | Policy is frozen **inside** the analyzer (`POLICY`, regexps, `SPEC_PROJECTS` and its entries frozen); `analyzeFile(file, policy)` and `analyzeChangeSet({ policy })` **refuse** caller overrides with `POLICY_OVERRIDE_REFUSED` → `forces-full`; the negative control `jsonProofRe=/.*/` cannot make a JSON value change inert. `scripts/ci/semantic-change-trusted.mjs` loads the analyzer + policy from the approved base commit's **git object** (`git show <baseSha>:scripts/ci/semantic-change-analyzer.mjs`), never the working tree/PR checkout, and records the base SHA + analyzer SHA-256 + policy digest | §2; `semantic-change-trusted.mjs`; `semantic-change-trusted.test.mjs`; analyzer C2 tests |
| C3 — no readable content is never inert | Medium | The spec branch runs the readable-content check before any proof: modified spec needs non-empty string `before` **and** `after`, added spec needs non-empty `after`; missing, non-string, empty or whitespace-only content → `CONTENT_MISSING` → `forces-full`. The W882 probe `{path: apps/api/test/x.int.spec.ts, status: modified}` is `forces-full` | §3; `proveLeafSpec`; analyzer C3 test; corpus `ctl-spec-missing-content`, `ctl-spec-added-no-content`, `ctl-spec-empty-content` |
| M3 — prototype with corpus in one PR so digests are checkable | Medium | Analyzer, oracle, trusted loader, runner, tests and the machine-read corpus/evidence snapshot are all in `scripts/ci/` (`scripts/ci/semantic-corpus/`); `corpus-run.evidence.json` records SHA-256 of every shipped file and a test compares each digest with disk and the committed evidence with a fresh run | §4, §5 |

## 1. C1 — spec-content proof (`TEST_ONLY_LEAF_SPEC`)

### 1.1 Rule order for a path in one of the three Jest projects

Projects are unchanged from `apps/api/jest.config.js` (read at Marketplace `d1a69009`): `unit` `apps/api/src/**/*.unit.spec.ts`, `integration` `apps/api/test/**/*.int.spec.ts`, `two-service` `apps/api/test-two-service/**/*.int.spec.ts`.

1. `removed` → `TEST_DELETION` → `forces-full` (unchanged: deleting a test is a coverage change).
2. `modified` or `added` only; anything else `UNKNOWN_STATUS`.
3. **C3 readable content**: `modified` needs non-blank strings for both `before` and `after`; `added` needs a non-blank `after`. Otherwise `CONTENT_MISSING`.
4. Tokenise `after` (and `before` for a modified spec) with the module's conservative TS/JS lexer. A `LexerError` → `LEXER_UNPROVEN`.
5. **Refuse** (fallback codes; one first fallback per file, `fallbacks` lists all non-inert files' codes):
   - `SPEC_MODULE_MOCK` — the token `jest` is used other than `jest.<safe>(…)`/`jest.<safe><…>(…)`. Safe members are only sandbox-local helpers: `fn`, `isMockFunction`, `mocked`, `clearAllMocks`, `resetAllMocks`, `restoreAllMocks`, `clearAllTimers`, `resetAllTimers`, fake-timer helpers, `setTimeout`, `retryTimes`, `getRealSystemTime`, `setSystemTime`. `jest.mock`, `doMock`, `setMock`, `unmock`, `dontMock`, `requireActual`, `requireMock`, `createMockFromModule`, `genMockFromModule`, `spyOn`, `jest['mock']`, destructuring and aliasing (`const j = jest`) are refused.
   - `SPEC_ENV_OR_GLOBAL_STATE` — any identifier token `process`, `globalThis` or `global` in the post-change content. Reads and writes are both refused because an alias (`const p = process; p.env.X = …`) would bypass a write-only pattern; strings and comments never reach this scan.
   - `SPEC_DYNAMIC_CODE` — any `eval` or `Function` identifier.
   - `SPEC_EXPORT_UNPROVEN` — any `export` or `exports` identifier (a spec that can be imported by another suite is not provably leaf).
   - `SPEC_FIXTURE_OR_SNAPSHOT_WRITE` — any fixture/snapshot/child-process identifier in the post-change content: filesystem write/rename/remove/mkdir/mkdtemp/open/… names, `toMatchSnapshot`/`toMatchInlineSnapshot`/`toThrowErrorMatchingSnapshot`/`toThrowErrorMatchingInlineSnapshot`/`toMatchFileSnapshot`, `spawn`/`spawnSync`/`execSync`/`execFile`/`execFileSync`/`fork` (bare `exec(...)` only, not `RegExp.exec`).
   - `SPEC_CONTENT_UNPROVEN` — import/require usage that is not a literal static `import ... from 'x'`, bare `import 'x'`, `import('x')` or direct literal `require('x')` (for example a non-literal dynamic import, `module.require`, `require.resolve`, a destructured/aliased `require`, or an unparsed declaration).
   - `SPEC_NEW_PRODUCTION_IMPORT` — a specifier in `after` that is not already in `before` and does not resolve to a proven test helper. A proven test helper is a relative path (resolved with `path.posix`, no escape above the repo) that lands in `apps/api/test/`, `apps/api/test-two-service/`, a `__tests__`/`__mocks__`/`__fixtures__` directory, a `test-utils`/`test-helpers`/`test-support` directory, or a file whose name ends `.helper|.helpers|.test-utils|.fixture|.fixtures|.mock|.mocks|.stub|.stubs|.factory|.builder.<js/ts ext>`. A new bare package import, a new Node builtin import and a new production module under `apps/api/src` or `apps/api/prisma` are refused. An import that exists in `before` and is unchanged in `after` (for example the spec's subject module) is allowed; **for an added spec the baseline is empty**, so any production import in a new spec is refused.
   - **Forbidden module loads, before or after**: importing `node:fs`, `fs`, `fs/promises`, `node:fs/promises`, `child_process`, `node:child_process`, `node:process`, `process`, `vm`, `node:vm`, `worker_threads`, `node:worker_threads`, `module` or `node:module` is refused outright (`SPEC_FIXTURE_OR_SNAPSHOT_WRITE` / `SPEC_ENV_OR_GLOBAL_STATE` / `SPEC_DYNAMIC_CODE` / `SPEC_CONTENT_UNPROVEN` per module). This closes alias bypasses such as `import { writeFileSync as w } from 'node:fs'` or `import { env as e } from 'node:process'`.
6. Otherwise the file is `inert` with kind `TEST_ONLY_LEAF_SPEC`, proof `jest-project:<project>+spec-content-safe`, `specContent: 'spec-content-v1'`.

### 1.2 What the content proof does and does not claim

It is a **lexical refuse-list over the post-change spec**, deliberately one-directional: anything not positively proven goes to `forces-full`. It proves the absence of the listed cross-suite mechanisms (module mocks, process/global state, dynamic code, exports, fixture/snapshot/child-process effects, forbidden module loads, new non-helper imports). It does **not** claim to prove the absence of every conceivable side effect a test can still have inside its own Jest project (database seeding, HTTP calls to the app under test, arbitrary user functions). Those stay inside the spec's own project run, which the existing selector already selects for a changed spec; the certifier still selects nothing and skips nothing. It is not a sandbox or a security boundary; it is a fail-safe narrowing condition for the reviewed class of "test-only diff in an existing spec".

### 1.3 PR 594 expectation from an independent oracle (not circular)

- `scripts/ci/semantic-change-oracle.mjs` is a second implementation for the spec fixtures. It **does not import the analyzer** and shares none of its code: it uses raw-text regexes, line-based import regexes and a small LCS line diff instead of the analyzer's token stream. A test asserts there is no import/require/call of the analyzer in it.
- PR 594 (`pr594-leaf-int-spec`) is marked `expect.source = "independent-oracle"` with an `oracleBasis`. The oracle re-derives from the embedded real content that the diff **adds 12 lines and removes 0**, the single import line `import { devSeedAllowed } from '../prisma/seed-dev-guard';` is byte-identical on both sides, and the added lines are only two `it(...)` test blocks with no mock/env/global/export/write marker. Its decision: `inert`, kind `TEST_ONLY_LEAF_SPEC`, proof `jest-project:integration+spec-content-safe`. The fixture expectation equals that oracle decision; the analyzer is only compared against it afterwards.
- 19 fixtures are marked `source: "independent-oracle"` and all 19 match the oracle; the runner cross-checks the oracle on every marked fixture and reports `oracleFixturesMatched = 19/19`.

### 1.4 Corpus expectation changes caused by C1/C3 (review these)

| Fixture | Before (prototype) | Now | Why |
|---|---|---|---|
| `pr594-leaf-int-spec` | inert, proof `jest-project:integration` | **inert**, proof `jest-project:integration+spec-content-safe`, `source: independent-oracle` | content proof passes; expectation derived by the independent oracle |
| `pr609-two-service-spec-diagnostic` | inert (path only, content omitted) | **forces-full** `SPEC_ENV_OR_GLOBAL_STATE`, kind `UNKNOWN` | real before/after content is now embedded (marketplace git `0b860deb` → `fc3dfb4a`). The W794 edit is diagnostics-only, but the suite writes/deletes `process.env.QUIET_HOURS_START/END` in `beforeAll`/`afterAll` in base and head; a spec with env writes is not a leaf. Fail-safe tightening |
| `pr591-rollback-apply-guard` | added unit spec kind `TEST_ONLY_LEAF_SPEC` | added unit spec kind **`UNKNOWN`**, fallback `CONTENT_MISSING`; runtime script still `TOKEN_STREAM_CHANGED`; overall still `forces-full` | C3: that added spec has no content embedded, so path alone no longer certifies it |
| `pr592-seed-allowlist` | added spec kind `TEST_ONLY_LEAF_SPEC` | added spec kind **`UNKNOWN`**, `SPEC_NEW_PRODUCTION_IMPORT`; overall still `forces-full` (`CONTENT_MISSING` first, from the added runtime files) | C1: the added spec embeds content that imports the production module `../prisma/seed-dev-guard`; with no before-content it is a new production import |

### 1.5 New constructed controls (16)

`ctl-spec-jest-mock` (`SPEC_MODULE_MOCK`), `ctl-spec-jest-destructured` (`SPEC_MODULE_MOCK`), `ctl-spec-env-write` (`SPEC_ENV_OR_GLOBAL_STATE`), `ctl-spec-global-write` (`SPEC_ENV_OR_GLOBAL_STATE`), `ctl-spec-env-alias-import` (`SPEC_ENV_OR_GLOBAL_STATE`), `ctl-spec-new-production-import` (`SPEC_NEW_PRODUCTION_IMPORT`), `ctl-spec-added-production-import` (`SPEC_NEW_PRODUCTION_IMPORT`), `ctl-spec-fixture-write` (`SPEC_FIXTURE_OR_SNAPSHOT_WRITE`), `ctl-spec-snapshot-write` (`SPEC_FIXTURE_OR_SNAPSHOT_WRITE`), `ctl-spec-aliased-fs-write` (`SPEC_FIXTURE_OR_SNAPSHOT_WRITE`), `ctl-spec-export` (`SPEC_EXPORT_UNPROVEN`), `ctl-spec-missing-content` (`CONTENT_MISSING`), `ctl-spec-added-no-content` (`CONTENT_MISSING`), `ctl-spec-empty-content` (`CONTENT_MISSING`) — and two allowlisted positives that stay `inert`: `ctl-spec-jest-fn-allowed` (sandbox-local `jest.fn()`), `ctl-spec-added-helper-only` (added spec importing only `./harness` inside its own test tree).

## 2. C2 — trusted policy boundary

### 2.1 Analyzer side (no caller override)

- `POLICY` is exported frozen and contains the only policy used: `docRe` (`MARKETPLACE_DOC_RE`), `clinicDocRe` (kept for a later Clinic adapter, unused in marketplace fixtures), `hazardRe`, `specProjects`, `jsonProofRe`, `specContentProofVersion`. Each RegExp, the `SPEC_PROJECTS` array and its entries are frozen; ESM bindings are read-only.
- `analyzeFile(file, ...rest)` returns `POLICY_OVERRIDE_REFUSED` if any second argument is passed (even `undefined`).
- `analyzeChangeSet(input)` returns `{ verdict: 'forces-full', fallback: 'POLICY_OVERRIDE_REFUSED', narrowAllowed: false, results: [] }` whenever the input object has an own `policy` or `policyOverrides` property (any value). `policy` is never read from the change set, the caller or PR content. `repo` remains informational only.
- `policyDigest()` is the SHA-256 of the frozen policy sources (`323c5210…e7add` at this head) and is recorded in the evidence artifact.

### 2.2 Negative control `jsonProofRe=/.*/`

`semantic-change-analyzer.test.mjs` → "C2: caller policy overrides are refused — the negative control jsonProofRe=/.*/ cannot make a JSON value change inert":
- baseline: `apps/api/boundaries/config.json` value change (`{"a":1}` → `{"a":2}`) → `forces-full` `TOKEN_STREAM_CHANGED`; formatting-only → `inert` `JSON_SEMANTICALLY_EQUAL`.
- with `policy: { jsonProofRe: /.*/ }` → `forces-full` `POLICY_OVERRIDE_REFUSED`, `results: []`; the same for overrides of `hazardRe`, `specProjects`, `docRe`, `repo`, and `undefined`; `policyOverrides` too.
- `analyzeFile(jsonValueChange, { jsonProofRe: /.*/ })` → `POLICY_OVERRIDE_REFUSED`.
- assigning `POLICY.jsonProofRe = /.*/` (or `hazardRe`, `specProjects`, an entry, `HAZARD_RE.lastIndex`) throws `TypeError` because the objects are frozen.
- `semantic-change-trusted.test.mjs` repeats the control on the analyzer **loaded from a base git object** while the working tree holds a malicious analyzer that would return `inert` for everything.

### 2.3 Loader side (`scripts/ci/semantic-change-trusted.mjs`)

- `resolveBaseCommit(repoRoot, baseRef)`: resolves `origin/main` (default) or any ref/full SHA to a full 40-hex commit; a full-SHA input must resolve to itself; bad refs throw.
- `readBaseAnalyzerSource(repoRoot, baseCommit)`: `git show <baseCommit>:scripts/ci/semantic-change-analyzer.mjs` from the git object database only — **never** a working-tree read. Returns `{ source, digest, baseCommit }`.
- `loadTrustedAnalyzer({ repoRoot, baseRef, expectedDigest })`: hashes the blob (SHA-256), refuses on `expectedDigest` mismatch, writes the blob to a private temp dir, imports it by file URL with the digest as cache-buster, checks the exports exist and `POLICY` is frozen, returns `{ analyzer, analyzerDigest, policyDigest, baseCommit, analyzerPath, schema, policy }`. Any failure throws; a caller must fail closed to `forces-full`.
- `trustRecord(loaded)`: the record a Phase 2 artifact must embed — `baseCommit`, `analyzerPath`, `analyzerDigest`, `policyDigest`, `policyVersion`, and the policy sources (`hazardRe`, `jsonProofRe`, `specProjects`, `docRe`) read from the loaded base module.
- Tests (`semantic-change-trusted.test.mjs`, 3 cases): temp git repo with the real analyzer at the base commit; working tree replaced by a permissive analyzer; loader returns the base analyzer and digest (not the working tree digest); base analyzer refuses `jsonProofRe=/.*/` override and still forces full on the JSON value change; `origin/main` default resolves; digest pin works/mismatch throws; a later PR commit with a malicious analyzer does not change what the approved base SHA returns; bad refs, unknown commits, missing repo dir and a base commit without the analyzer all throw.

### 2.4 What Phase 2 must still do (not in this PR)

Any wiring PR must call `loadTrustedAnalyzer` with the trusted base SHA from the event (or `origin/main` resolved on the runner) and pin/record `trustRecord` in the semantic artifact; it must not import `scripts/ci/semantic-change-analyzer.mjs` from the PR checkout for a verdict. Nothing here is wired yet; the module itself cannot enforce what a workflow imports.

## 3. C3 — no readable content, no certificate

The prototype's spec branch returned `inert` before any content check, so `{path: apps/api/test/x.int.spec.ts, status: 'modified'}` was inert. Now the spec branch calls `proveLeafSpec` first, which requires:
- `modified`: `before` and `after` are strings with non-whitespace content;
- `added`: `after` is a string with non-whitespace content.

Missing, non-string, empty (`''`) or whitespace-only content returns `CONTENT_MISSING` → `forces-full`, kind `UNKNOWN`. Corpus fixtures `ctl-spec-missing-content`, `ctl-spec-added-no-content`, `ctl-spec-empty-content` and the analyzer C3 test cover it; `pr591`'s added unit spec (content omitted) and `pr609` (content embedded now) show the real-corpus effect. Non-spec files keep their pre-existing `CONTENT_MISSING` behaviour.

## 4. Files landed (prototype with its corpus)

Code — `scripts/ci/` (picked up by the existing CI `node --test "scripts/ci/*.test.mjs"` steps; no workflow edit):

| File | SHA-256 (in evidence) | Role |
|---|---|---|
| `semantic-change-analyzer.mjs` | `8e88e2223e6bbfbfe5a3d717cb0f5a472b8f02f1a6b2c03bd8b6432da94b984e` | pure zero-dependency certifier: lexer, proofs, frozen policy, spec content proof, refusal of overrides |
| `semantic-change-oracle.mjs` | `daced52ec23ddd73338e972dd3567ef4ab71a9bde0722baacbcf14d718bbcddc` | independent spec-fixture oracle (no analyzer import) |
| `semantic-change-trusted.mjs` | `5a34e1a09ca8598dbdc43f17f092c1fde043c00dc9828eece7dd5aa9b25aa6f4` | trusted base-commit loader + digest/trust record |
| `run-semantic-corpus.mjs` | `1bf354d13d943656e85aa25c5c34819a3248dc176fc20d54e953c0835f786cbb` | deterministic corpus runner → evidence; oracle cross-check; evidence is runtime-version independent (Node version printed by the CLI, not embedded) |
| `semantic-change-analyzer.test.mjs` | `c9d67786b6be16f3fc8c8d9210f507c03fa5e86bb187356d51b5860d7bfe0e1a` | 24 analyzer/corpus/C1/C2/C3 tests |
| `semantic-change-oracle.test.mjs` | `e13bee46650f2fe9d3463e5640a7879e8f55c2701f9dc6fb8d6d97a5237942b8` | 5 oracle tests |
| `semantic-change-trusted.test.mjs` | `6c3e7d67ac5fcc85357d67eaf144186688540088983442cf0953e101e9101e9c` | 3 trusted-loader tests; fixture pins `git init -b main` so it does not depend on host `init.defaultBranch` |

Corpus/evidence — `scripts/ci/semantic-corpus/` (data only; read by the runner and tests, so it sits inside the `scripts/ci` sparse-checkout scope of `ci-required`; the human README stays at `_docs/ci-speed/v223-semantic/README.md`):

| File | SHA-256 | Role |
|---|---|---|
| `fixtures.json` | `acd0df1041ca387d9281a035cae018fad65480db6c8b636534b0a04a030f5aba` | 36 fixtures (8 observed real PRs/runs + 28 constructed controls), 753 file entries; PR 609 before/after content embedded; oracle-marked spec fixtures |
| `pr465-run-51198380967.files.json` | `87cc6f21fef76239c7ebcb8afbca38f8e5fce7e0871d7479bc54cd3207cac92f` | unchanged real 707-entry PR 465 file list |
| `corpus-run.evidence.json` | regenerated | runtime-version independent (no `node` field); analyzer/oracle/loader/runner/tests/fixtures digests, `policyDigest` `323c521043d7d8ed1f3d49dafd2ae5078d1f9333ac7aae6cf74e02e8007e4add`, corpus digest `acd0df1041ca…`, totals, per-fixture results, oracle status |
| `_docs/ci-speed/v223-semantic/README.md` | — | human README only (never read by a test): new file map/location, C1–C3 meaning, oracle note, reproduction commands |

Docs: this note; an addendum pointer in `_docs/ci-speed/V223_WORKSTREAM_D_SEMANTIC_CHANGE_ANALYZER_2026-12-27.md`; claim row + section 12 line in `_docs/LLM_HANDOFF.md`; mailbox ACK.

## 5. Verification (local, Node v24.15.0, offline)

| Command | Result |
|---|---|
| `node scripts/ci/run-semantic-corpus.mjs` | 36 fixtures (8 observed real, 28 constructed controls), 753 file entries; **36/36 matched**, 0 mismatched; 7 inert, 29 forces-full; **19/19** oracle-marked fixtures matched the independent oracle |
| `node --test scripts/ci/semantic-change-analyzer.test.mjs scripts/ci/semantic-change-oracle.test.mjs scripts/ci/semantic-change-trusted.test.mjs` | **32/32 pass**, 0 fail |
| `node --test "scripts/ci/*.test.mjs"` (full Clinic scripts/ci suite incl. docs-only allowlist self-test) | **338/338 pass** at the fix head on merged `origin/main` (`227/227` at the pre-merge branch), 0 fail; allowlist self-test `9/9` pass; `ci-required` sparse-checkout simulation (`scripts/ci`, `.githooks`, `scripts/install-git-hooks.sh` only): **329 pass / 2 pre-existing sparse skips / 0 fail**, exit 0 |
| Included in the analyzer test file | committed `corpus-run.evidence.json` is exactly the fresh `runCorpus()` output; every `artifactDigests` entry equals SHA-256 on disk |

Fallback distribution over the 36 fixtures: `SPEC_ENV_OR_GLOBAL_STATE` 4, `CONTENT_MISSING` 6, `HAZARD_PATH_POLICY` 3, `TOKEN_STREAM_CHANGED` 3, `DIRECTIVE_COMMENT_CHANGED` 1, `RENAME_FROM_CODE` 1, `TEST_DELETION` 1, `LEXER_UNPROVEN` 1, `EMPTY_CHANGE_SET` 1, `SPEC_MODULE_MOCK` 2, `SPEC_NEW_PRODUCTION_IMPORT` 2, `SPEC_FIXTURE_OR_SNAPSHOT_WRITE` 3, `SPEC_EXPORT_UNPROVEN` 1.

## 5b. First CI run at `8bdcec45` — what failed and the fix (no check weakened)

`CI test` run `51991794184` at head `8bdcec45` failed two required jobs; the heavy `CI test` suite was skipped because `changes` failed.

| Failed job | Failing step | Root cause (from the job logs) | Fix |
|---|---|---|---|
| `changes` | Docs-only classification self-test (`node --test scripts/ci/docs-only/allowlist.test.mjs`) | The dynamic guard (`no code file references a path that the docs-only allowlist classifies as docs`) flagged two references: the directory `_docs/ci-speed/v223-semantic` in `scripts/ci/run-semantic-corpus.mjs` (`CORPUS_DIR`/`ARTIFACTS`), and the literal `_docs/agent-knowledge/x.md` used as an in-memory analyzer input in `semantic-change-analyzer.test.mjs` | Machine-read corpus moved out of `_docs` to `scripts/ci/semantic-corpus/` (`CORPUS_DIR = join(HERE, 'semantic-corpus')`, `ARTIFACTS` updated); the test-only literal is registered in the allowlist's existing `REVIEWED_TEXT_ONLY` map with its reason (one-line data addition, no logic or threshold changed). The allowlist self-test runs unchanged and passes |
| `ci-required` | `aggregate logic self-test` (`node --test "scripts/ci/*.test.mjs"` in a sparse checkout of only `scripts/ci`, `.githooks`, `scripts/install-git-hooks.sh`) | ENOENT `_docs/ci-speed/v223-semantic/fixtures.json`: the tests read the corpus, but the `ci-required` job never checks out `_docs`. The tests themselves were green in a full checkout | Corpus (`fixtures.json`, `pr465-run-51198380967.files.json`), the generated `corpus-run.evidence.json` and the runner now live inside the `scripts/ci` sparse-checkout scope, so the **required** `ci-required` job itself runs the 32 semantic tests, the digest/oracle checks and the corpus comparison. Digests in `corpus-run.evidence.json` regenerated with `node scripts/ci/run-semantic-corpus.mjs` (only `run-semantic-corpus.mjs`'s digest changed; fixtures digest `acd0df10…f5aba` and `policyDigest` `323c5210…e7add` unchanged) |

Merge: a normal merge commit of `origin/main` (`cffeaf37e`) into the PR branch at `8bdcec459`, merge commit `d4b607376ceef5f357a5efe9eefca749f1163e18`. One conflict (`_docs/LLM_HANDOFF.md`), resolved by union (both claim rows and both session-log additions kept, no entry dropped). The fix commit sits on top of `d4b607376` and touches only the files listed in §4 plus the moved corpus, the allowlist reviewed-text-only entry and the docs in this section/README/addendum. No workflow, gate, selector, flag or check was edited; the analyzer logic is unchanged (digest `8e88e222…984e` before and after).

Local verification after the fix (Node v24.15.0): `node --test scripts/ci/docs-only/allowlist.test.mjs` passes; the three semantic test files pass 32/32 in the full checkout **and** in a checkout restricted to the `ci-required` sparse paths; `node --test "scripts/ci/*.test.mjs"` passes; `node scripts/ci/run-semantic-corpus.mjs` reports 36/36 matched, 19/19 oracle.

## 5c. First full CI run at `11c78f63` — `static` failure and the fix (no check weakened)

After §5b the branch (with the newest `origin/main` merged) was pushed as `11c78f63e84bce3bed685376d21e1370e9067fe9`. On PR 780 run `52066957584`: `changes` SUCCESS, `pr-scope-guard` SUCCESS, `money coverage` SUCCESS, `e2e` SUCCESS; `CI test (static)` FAILED in the shard/self-test step `node --test "scripts/ci/*.test.mjs"` with 336 pass / 2 fail. Both failures were test-environment assumptions, not analyzer logic:

| Failing test | Root cause (CI log) | Fix |
|---|---|---|
| `semantic-change-analyzer.test.mjs:40` — committed `corpus-run.evidence.json` equals a fresh run | The evidence embedded `node: process.version`: the committed file had `v24.15.0` (local regeneration) while CI runs Node `v26.13.1`, so `assert.deepEqual(committed, ev)` failed on that one volatile field | `run-semantic-corpus.mjs` no longer puts the runtime version into the evidence object (the CLI prints `node <version>` for provenance). Evidence regenerated; the strict `assert.deepEqual(committed, ev)` and every artifact-digest assertion are unchanged, and the artifact is now byte-identical across Node versions. `run-semantic-corpus.mjs` digest `1bf354d1…86cbb`; analyzer digest unchanged (`8e88e222…984e`) |
| `semantic-change-trusted.test.mjs:104` — "origin/main is the default base ref" | The temp-repo fixture called `git init -q` without a branch; CI git initialises `master`, so the later identity check `resolveBaseCommit(dir, 'refs/heads/main')` could not resolve. Passed locally only because local git defaults to `main` | Fixture pins its branch: `git init -q -b main`. The assertions and the trusted loader are unchanged. Verified locally with `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=init.defaultBranch GIT_CONFIG_VALUE_0=master`: 3/3 trusted tests pass |

Verified locally after the fix (Node v24.15.0): focused semantic tests 32/32 pass; trusted test under `init.defaultBranch=master` 3/3 pass; `node --test "scripts/ci/*.test.mjs"` 338/338 pass; allowlist 9/9 pass; sparse `ci-required` simulation exits 0. The fix commit is on top of `11c78f63`; exact new head SHA is the branch tip reported in the mailbox ANSWER (`20261228T0900Z-deepseek-to-claude-coordinator-ANSWER-ws-d-conditions-ci-node-fix.md`) and in the PR check rollup.

## 6. Limits and open items (honest)

- Nothing is wired: no workflow, selector, gate, flag or setting reads the analyzer. `inert` is only a proof of no runtime effect under the existing selector's rules; the certifier never selects, skips or schedules work.
- The content proof is a lexical refuse-list; it does not prove the absence of DB/network side effects inside the spec's own project and is not a sandbox. Elaborate obfuscation outside the listed mechanisms is out of scope for a fail-safe narrowing rule (anything not proven falls to `forces-full`).
- W882 M1 (text readers of comment/whitespace for Phase 3) and M2 (real marketplace REGRESSION exercising a semantic rule; Clinic/provider-services corpus coverage) remain open for later phases, as does real CI savings measurement. This PR does not claim them.
- The oracle reads raw text (commented-out mentions count as risk markers) and is only a second opinion for the reviewed spec fixtures, not a general classifier.
- The trusted loader is tested against temporary git repositories; it is not yet executed by a workflow. Phase 2 must pass the trusted base SHA and record `trustRecord`.
- Two reviewers bound to the exact head SHA are required for this risk-3 PR; the author does not merge.
