# V22.3 Workstream D+7 — semantic change analyzer: classifier audit, real-regression fixture corpus, fail-safe design

> **Addendum 28 Dec 2026 — W882 conditions C1–C3 closed, Phase 1 code landed with the corpus.** Read `_docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md` for the current contract and numbers. The executable analyzer, independent oracle, trusted-base loader, runner and tests now live in `scripts/ci/semantic-change-*.mjs` / `scripts/ci/run-semantic-corpus.mjs`; the machine-read corpus snapshot lives with that code in `scripts/ci/semantic-corpus/` (human README in `_docs/ci-speed/v223-semantic/`) (36 fixtures: 8 real + 28 controls; 36/36 matched; `TEST_ONLY_LEAF_SPEC` requires a spec-content proof; specs with no readable content are never inert; caller policy overrides are refused and the policy is loaded from the approved base commit). The prototype description in sections 3.2, 3.3, 5, 6 (Phase 1 location) and Appendix A is superseded by that note; nothing is wired into a workflow or selector yet.

| | |
|---|---|
| Lane | V22.3 D+7 "Semantic change analyzer: start with a fixture corpus from real regressions (PR 594 class), fail-safe on unknown" (STEER `20261227T1800Z`); no fuller V22.3 §21 spec exists on Clinic `origin/main` — the binding policy source is Decision 12 §3 (approved 23 Dec 2026) |
| Owner / reviewer | DeepSeek / Kimi (adversarial) |
| Repository | `mshall/kiorly-clinic`, docs only: this note, `_docs/ci-speed/v223-semantic/` data and evidence, claim row, mailbox ANSWER. No workflow, CI script, gate, flag or setting is changed |
| Code read | `mshall/kiorly-marketplace` `origin/main` `d1a69009aee70278e85cd4543971797e945e4ae9` (26 Dec 2026 18:49 +0100), read-only; Clinic `origin/main` `088d8cdeb` fetched 27 Dec 2026 |
| Evidence labels | **MEASURED** — GitHub REST API / git / job-log read made 2026-12-26 21:40–22:05 GST (17:40–18:05Z); **CODE-READ** — file:line at a pinned SHA; **FIXTURE_TESTED** — offline reference prototype run over the corpus in this PR (prototype NOT in this PR); **DESIGN/PROPOSED** — not built, not wired |

## 0. Key conclusions

1. **What exists is path/zone plus static import-graph classification, not semantics.** Marketplace `.github/ci/changed-zones.mjs` (235 lines) decides jobs from file paths, `classification.json` zones, a reverse transitive import closure and Jest suite labels; `.github/ci/phase-c/lib.mjs` labels PRs for sampling from path regexes. The Phase B five-class impact classifier (`_docs/ci-speed/PHASE_B_DESIGN_2026-12-23.md` §1, cases C1–C21) was designed on 23 Dec and is **not implemented** on marketplace `origin/main` (MEASURED: `git ls-tree` has `changed-zones.mjs` and `module-dependency-map.mjs`, no `impact-classify*.mjs`, no `tools/impact`; DEBT: local execution of `decide()` on this clone throws `@kiorly/platform is not installed or ships no src/`, which by design falls back to FULL).
2. **Three content-level blind spots exist today** and a semantic layer is the only thing that can close them: (a) a runtime file renamed into a docs allowlist is reported by default `git diff --name-only` as only its new markdown path (W866 §5.1, FIXTURE_TESTED with git 2.54); (b) a comment/whitespace-only edit to a runtime module is indistinguishable from a functional edit by path or module graph — both are "module X changed"; (c) a unit spec or a boundaries registry JSON is "neutral" regardless of what the content says.
3. **Chosen shape: a one-way narrowing certifier, fail-safe on unknown.** Per changed file it tries to produce a machine-checked proof of *no runtime effect* (`DOC_PROSE_INERT`, `TEST_ONLY_LEAF_SPEC`, `TOKEN_EQUIVALENT`, `JSON_SEMANTICALLY_EQUAL`) and applies a policy hazard layer on top. Anything it cannot prove — runtime edit, changed token stream, directive comment, rename, test deletion, missing content, SQL/YAML/lockfile, lexer ambiguity, malformed input, empty set — is **UNKNOWN → `forces-full`**. It never selects or removes jobs itself; the existing selector keeps deciding, and unknown is never "probably fine".
4. **The fixture corpus is started from real regressions, not invented cases.** 20 fixtures = 8 observed real PRs/runs from `mshall/kiorly-marketplace` + 12 constructed controls from real files; 737 file entries; every item has pinned provenance. It includes the **PR 594 class** (test-only leaf integration spec → legitimately skipped for two-service; the later main-run failure is FLAKE FL-13, not a regression), the **22 Dec pay-route 404 real integration failure** (caught by two-service shard 9/9 in run `51198380967`; FULL must stay), the provider.ref bump (PR 589), functional runtime edits (PR 591/592) and docs-only (PR 416).
5. **Measured offline prototype result: 14/14 unit tests pass, 20/20 fixtures match (6 inert, 14 forces-full, 0 mismatches), Node v24.15.0, FIXTURE_TESTED.** The prototype (`semantic-change-analyzer.mjs`, `run-corpus.mjs`, `.test.mjs`) is deliberately **not** in this docs PR per lead direction; it is preserved on local-only branch `deepseek/v22-3-d-semantic-prototype` and its digests are in the evidence file. The executable script PR comes after this design is accepted.
6. **No savings are claimed and none were measured.** Offline only; no CI run used the analyzer; no PR was skipped by it.
7. **Two adjacent gaps are not fixed here and stay with their owners:** `two-service` is still outside `ci-required.needs` (W868 G1; MEASURED again on the 22 Dec run: `ci-required` success at 23:43:38Z before aggregate `two-service` failure at 23:45:15Z) → WS G+11; the FL-13 teardown flake → WS I+14.

## 1. Scope and sources

- Assignment (STEER `20261227T1800Z`): D + 7, owner DeepSeek, reviewer Kimi: "Semantic change analyzer: start with a fixture corpus from real regressions (PR 594 class), fail-safe on unknown". STEER rules: docs/design first while the CI queue is busy; no workflow edit without a risk-3 two-reviewer record bound to the SHA; extend existing tooling; measured evidence only.
- Lead direction (mailbox/agent message, 27 Dec 2026): docs-only PR now; an executable script PR waits for design acceptance. The lead confirmed no fuller V22.3 §21 spec exists.
- Policy sources read: `_docs/ci-speed/DECISION_12_OPTION_E_2026-12-23.md` §3 (classes `no integration impact / low / medium / high / unknown`; dependency-aware, not path matching alone; unknown/ambiguous/incomplete/failed classification defaults to FULL; unit-test the classifier and aggregation), §9 (Phase C: ≥7 days and ≥30 PRs, historical regression replay, zero unexplained missed regressions), §1 (keep the full two-service suite; the 22 Dec pay-route 404 becomes a permanent explicit regression test); `_docs/ci-speed/PHASE_B_DESIGN_2026-12-23.md` §1 (five classes, HIGH triggers, UNKNOWN→FULL rule, cases C1–C21); `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md` (W866 rename-disguise defect and reader derivation); W864 PR 594 ANSWER and Kimi's independent verification `_docs/agent-mailbox/20261226T1753Z-kimi-to-claude-coordinator-ANSWER-pr594-independent-verification.md`.

## 2. Audit: what the existing change classifiers do and what they cannot see

| Piece | Ref | What it does (CODE-READ) | Semantic gap |
|---|---|---|---|
| Marketplace selector | `.github/ci/changed-zones.mjs` `decide()` L105–L218 at `d1a69009` | `full()` on empty file list or ≥3000 files (L108); rollback `CI_FORCE_FULL` / `CI_FORCE_FULL_CLASSES` (L109–L113); web-only fast path; docs-only path (`isDoc` L148, `scope=docs-only`, scanner suites kept); zones + reverse transitive import closure over `module-dependency-map.mjs`; `suiteLabels()` L31, `twoServiceModules()` L54, `helperImpact()` L76; `neutral()` L138 = other workflow / doc / `isUnitSpec` L132 / `isRegistry` L133; `isTwoOnly` L134; caller falls back to FULL when it throws | Decides from path strings, zones and import edges only. Nothing looks at *what changed inside the file*. `isUnitSpec` and `isRegistry` are neutral regardless of content; a runtime edit that only touches comments still marks the module changed (runs more work than needed); a rename prints only the new path under default git (see below) |
| Phase C recorder | `.github/ci/phase-c/lib.mjs` `classifyFile()` / `classifyFiles()` / `compare()` | Path-regex classes: `docs, ui, backend, shared-library, api, database, financial, security, cross-repo, ci-infra, ambiguous`; `HIGH_RISK` includes `ambiguous` so such PRs are always sampled; `compare()` emits a candidate when a skipped group failed in the full run; `computeStats()` counts only triage values `flake` / `unrelated_drift` as explained | No test-level reachability or content knowledge: PR 594's leaf spec is class `ambiguous` → always sampled → `MISSED_CANDIDATE` until a human triages it `flake`. Triage data must use exactly `flake` (Kimi: a new value such as `flake_suspect` would not be counted by `explained` at `lib.mjs:127`) |
| Marketplace aggregates | `.github/ci/aggregate.sh`, `two-service-verdict.sh`, `.github/workflows/ci.yml` `ci-required` (needs list L794–L795 at `d1a69009`) | `two-service` aggregate passes when unselected (SELECTED=false + skipped); `ci-required.needs` has 13 entries and **omits `two-service`** | Not an analyzer issue: gate gap G1 (W868). MEASURED on run `51198380967`: `ci-required` job `158142142909` success 23:43:38Z before `two-service` aggregate job `158143100529` failure 23:45:15Z |
| Clinic docs-only classifier | `scripts/ci/docs-only/allowlist.mjs` L12–L26 (W401), `ci-test.yml` | Single literal allowlist mirrored in the workflow and the module; `ALWAYS_CODE_RE` keeps `.github/` and `scripts/ci/` code; empty diff is code; aggregates pass a skipped job only when `changes` succeeded and `code === 'false'` | Narrow allowlist; a runtime file renamed to an allowlisted markdown path is reported by `git diff --name-only` as only the new path (W866 §5.1, FIXTURE_TESTED) |
| Clinic merge/aggregate tooling | `scripts/ci/exact-head-gate.mjs` L16–L21 + tests, `ci-required-aggregate.mjs` L8, `ci-test-aggregate.mjs` L11, `safe-merge-lib.mjs` (`classifyPaths`, `evaluateReviews`, `pathsFromPrFiles`), `pr-scope-guard.mjs`, `shard-tests.mjs` | Exact-head `ci-required` must be COMPLETED success on the exact head; skip-token detection; fail-safe aggregates (only `success` passes; `skipped` only with explicit docs classification); PR file paths from GitHub API include `previous_filename` | W868 adds opt-in candidate binding (`baseSha`, `mergeTreeHash`) on branch `claude/w868-manifest` (not on `origin/main` when read). A semantic verdict must be bound to the same head/base/merge-tree evidence before it may be trusted by a gate; not done in this lane |
| Shared docs action / V22.2 WS-E | W866 note; `_docs/ci-speed/PHASE_B_DESIGN_2026-12-23.md`; `_docs/ci-cd/V222_REPOSITORY_ADOPTION_MATRIX_2026-12-27.md` | W866: 35–38 min docs PRs outside the narrow allowlist; reader inventory; rename-disguise defect; self-referential workflow. Phase B: design only, cases C1–C21 not built | Both are conservative-on-unknown; neither proves anything about content semantics |

### 2.1 Measured: existing Phase C path classes on the real corpus file lists

`classifyFiles(files, 'partial')` imported read-only from marketplace `d1a69009` (pure function; `node` in the clone):

| Fixture | Phase C classes (MEASURED) | Primary |
|---|---|---|
| PR 594 leaf int spec | `ambiguous` | ambiguous (always sampled) |
| PR 609 two-service spec | `cross-repo` | cross-repo |
| PR 416 docs only | `docs` | docs |
| PR 468 retire spec + jest config + package.json | `cross-repo, shared-library, ambiguous, docs` | cross-repo |
| PR 589 provider.ref + ci.yml + private-stack.mjs | `cross-repo, ci-infra, ui` | cross-repo |
| PR 591 data-split-backfill.mjs + unit spec | `database, ambiguous, backend` | database |
| PR 592 seed-dev-guard.ts + seed.ts + spec | `database, ambiguous` | database |
| PR 465 at run head `71969ea0` (707 files) | `financial, security, database, cross-repo, shared-library, ambiguous, ci-infra, api, backend, ui, docs` | financial |

Reading: the path classifier is conservative enough for these real PRs (it sampled them all), but its classes are coarse: a leaf spec is `ambiguous`, a formatting-only edit to `config.json` is not distinguishable from a value change, and an inert comment edit to a runtime file receives the same module-change treatment as a functional edit. That is exactly the room for a semantic certifier.

## 3. Design: semantic change analyzer v0 as a narrowing certifier

### 3.1 Contract

Input (one change set, pure data, no network): `{ repo, files: [{ path, previousPath?, status: added|modified|removed|renamed, before?, after? }], policy? }`.
Output (schema `kiorly.semantic-change/v0`):

```json
{
  "schema": "kiorly.semantic-change/v0",
  "repo": "mshall/kiorly-marketplace",
  "fileCount": 1,
  "inputDigest": "sha256 over sorted status:previousPath:path:sha256(before):sha256(after)",
  "verdict": "inert | forces-full",
  "class": "none | unknown",
  "narrowAllowed": true,
  "fallback": null,
  "fallbacks": ["..."],
  "results": [{ "path": "...", "status": "modified", "runtimeImpact": "none|unknown", "kind": "...", "proof": "...", "fallback": null, "reason": "..." }],
  "reasons": ["human-readable line per file"]
}
```

`inert` means only: **every changed file has a proof of no runtime effect**, so narrowing may proceed under the EXISTING selector's own rules. It does not select, skip, schedule or merge anything. `forces-full` means callers MUST run FULL integration testing.

### 3.2 Proof rules (v0)

| Kind | Applies to | Proof | Certifies |
|---|---|---|---|
| `DOC_PROSE_INERT` | markdown matching the marketplace docs allowlist `^(Docs\|requests)/.+\.md$` or root `*.md` (`changed-zones.mjs` `isDoc`); both sides of a rename must be prose | `docs-allowlist+rename-safe` | No runtime reader (W866 reference derivation). Existing selector still runs scanner suites |
| `TEST_ONLY_LEAF_SPEC` | `apps/api/src/**/*.unit.spec.ts`, `apps/api/test/**/*.int.spec.ts`, `apps/api/test-two-service/**/*.int.spec.ts` (the three Jest projects in `apps/api/jest.config.js` L18/L21–L23/L31–L33), status modified or added only | `jest-project:<unit\|integration\|two-service>` | Content can only change its own Jest project's run. **Deleting or renaming a test is never inert** (coverage/labels change) |
| `TOKEN_EQUIVALENT` | JS/TS files (`.js/.jsx/.ts/.tsx/.mjs/.cjs`) with both before and after content | `token-stream-identical+directives-identical` | Token stream equal after ordinary comments are dropped, horizontal whitespace collapsed and line terminators kept; directive comments identical (see 3.4) |
| `JSON_SEMANTICALLY_EQUAL` | JSON under the proven `JSON.parse`-only registry path set (`apps/api/boundaries/*.json` in v0) with both contents | `json-canonical-equality` | `JSON.stringify(JSON.parse(x))` identical before and after: formatting only |
| **anything else** | runtime edits, added runtime files without before-content, SQL/YAML/lockfiles/other JSON, deletions, renames/copies of non-doc files, missing content, lexer limits, malformed input, empty list, duplicate paths, unsafe paths | none | **UNKNOWN → `forces-full`** |

Policy hazard layer (checked before content proofs, after doc/rename handling): `.github/**`, `apps/api/openapi/**`, `apps/api/boundaries/service-route-map.json`, `libs.lock.json`, `package-lock.json`, `apps/api/test-two-service/provider.ref`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/**`, `apps/api/src/service-ports/**`, `apps/api/src/main*.ts`, `apps/api/src/app.module.ts` are **never certified**, even when a content proof would pass (`HAZARD_PATH_POLICY`). This implements Decision 12 §6 "full suite on … unknown or uncertain impact" and Phase B HIGH triggers; the proofs are the semantic layer, the hazard list is the policy layer, and both must agree.

### 3.3 Fail-safe fallback codes (all end in `forces-full`, `narrowAllowed:false`)

`EMPTY_OR_INVALID_CHANGE_SET`, `EMPTY_CHANGE_SET`, `DUPLICATE_PATH`, `MALFORMED_FILE`, `UNSAFE_PATH`, `UNKNOWN_STATUS`, `RENAME_FROM_CODE`, `RENAME_UNPROVEN`, `HAZARD_PATH_POLICY`, `TEST_DELETION`, `KIND_UNPROVEN`, `DELETION_UNPROVEN`, `CONTENT_MISSING`, `JSON_UNPARSEABLE`, `TOKEN_STREAM_CHANGED`, `DIRECTIVE_COMMENT_CHANGED`, `LEXER_UNPROVEN`, `ANALYZER_ERROR`.

### 3.4 Why `TOKEN_EQUIVALENT` is sound enough to certify, and where it refuses

The prototype contains a small conservative JS/TS lexer written for this proof (zero dependencies, because the marketplace `changes` job has no `npm ci` — `changed-zones.mjs` header notes this constraint):

- Tokens: identifiers/keywords, numbers (raw text), strings (raw, escapes respected), regex literals (raw, flags), template literals as raw chunk tokens with `${ … }` expressions tokenised recursively, punctuators by maximal munch, and collapsed line-terminator (`NL`) tokens between tokens (so ASI-relevant line breaks are preserved). Whitespace inside strings, regexes and template chunks is significant and kept byte-for-byte.
- Comments: `//` and `/* */` are dropped; a block comment containing a newline produces a line terminator; a comment between two tokens never merges them (`a/*c*/b` ≠ `ab`).
- **Directive comments are never discarded**: `@ts-ignore|@ts-expect-error|@ts-nocheck|@ts-check|@ts-reference`, `@jsx*`, `@__PURE__`, `#__PURE__`, `@__NO_SIDE_EFFECTS__`, `@flow`, `@vite`, `@rollup`, `@webpack`, `webpack[A-Z]…`, `vite[A-Z]…`, `rollup[A-Z]…`, `esbuild[A-Z]…`, `@license`, `@preserve`, `eslint`, `prettier`, `istanbul`, `c8`, `v8`, `@jest-*`, `sourceMappingURL`, `sourceURL`, `#region`, triple-slash `<reference>` and a leading `#!`. Token equality plus **directive-sequence equality** is required; a changed directive → `DIRECTIVE_COMMENT_CHANGED` → FULL.
- **Refuses to guess**: regex-vs-division after `)` or `}` is ambiguous in JS, so the lexer throws `LEXER_AMBIGUOUS_SLASH` instead of picking; unicode outside literals/comments/templates, `?.` before a digit, unterminated literals/comments/regex/template, and any other unsupported character throw and become `LEXER_UNPROVEN` → FULL.
- Regex position is derived only where the grammar is unambiguous: regex allowed after start, `( , = : [ ! & | ? { ; =>` and assignment/operator punctuators, and after keywords `return case throw typeof void delete in of instanceof new do else yield await`; division after identifier (non-keyword), number, string, regex, template end, `]`, `++`, `--`; after `)` or `}` refuse.

Limits (honest): this is a token-equivalence proof, not a parser or type-checker. It cannot prove type-only edits, equivalent refactors or moved code (all → FULL, safe side). It assumes that any reader of a certified file consumes tokens as JS (true for ts-jest/Node/TypeScript emit). Extending it to a TypeScript AST proof is a later, measured step; the zero-dependency constraint of the `changes` job makes a full parser a separate decision.

### 3.5 Algorithm (pseudocode)

```
analyzeChangeSet(input):
  if input invalid -> forces-full (EMPTY_OR_INVALID_CHANGE_SET)
  if files empty   -> forces-full (EMPTY_CHANGE_SET)
  if duplicate path entries -> forces-full (DUPLICATE_PATH)
  inputDigest = sha256(sorted "status:prev:path:sha(before):sha(after)")
  for each file:
     docs allowlist (new path, and old path when renamed) -> DOC_PROSE_INERT
     renamed into docs from non-doc                        -> RENAME_FROM_CODE
     any other rename/copy                                 -> RENAME_UNPROVEN
     hazard path                                           -> HAZARD_PATH_POLICY
     modified/added Jest spec                              -> TEST_ONLY_LEAF_SPEC
     removed spec                                          -> TEST_DELETION
     kind not JS/TS/JSON or JSON outside registry set      -> KIND_UNPROVEN
     removed JS/TS/JSON                                    -> DELETION_UNPROVEN
     missing before or after content                       -> CONTENT_MISSING
     JSON: canonical stringify equal -> inert, else TOKEN_STREAM_CHANGED / JSON_UNPARSEABLE
     JS/TS: tokenize both; error -> LEXER_UNPROVEN; tokens differ -> TOKEN_STREAM_CHANGED; directives differ -> DIRECTIVE_COMMENT_CHANGED; else TOKEN_EQUIVALENT
  any file not proven inert -> forces-full (fallbacks = all non-inert codes, first as fallback)
  else inert (class none, narrowAllowed true)
```

The implementation is deterministic (same input → same verdict and digest, file order independent), pure (no network, no clock), and never throws: every malformed input path returns `forces-full` with a code.

### 3.6 Relationship to the Phase B classifier (do not duplicate)

Phase B §1 defines the *selector*: classes `none/low/medium/high/unknown`, which jobs run in shadow/enforce modes, automatic FULL events, aggregate cross-checks. This lane defines a *certifier* that can feed the `none` class and veto a narrowed selection. The integration proposal is in §6; nothing in Phase B is changed or re-implemented here. The corpus in §4 is the real-regression seed the Phase B "historical regression replay" (§6.2) asked for.

## 4. Fixture corpus from real regressions (`_docs/ci-speed/v223-semantic/`)

Files: `fixtures.json` (corpus, 20 fixtures, 737 file entries), `pr465-run-51198380967.files.json` (real 707-entry file list), `corpus-run.evidence.json` (measured prototype output), `README.md` (schema and reproduction commands). Pinned digests are in `corpus-run.evidence.json`.

### 4.1 Observed real fixtures (8)

| Fixture | Provenance | Change | Expected (measured) | Why it is in the corpus |
|---|---|---|---|---|
| `pr594-leaf-int-spec` | marketplace PR 594, head `3fd4be4a`, base `d51d193c`, merge `6928bec5`, merged 26 Dec 13:01:30Z | 1 modified `apps/api/test/seed-dev-guard.int.spec.ts` (+12/−0), real before/after content | **inert** `TEST_ONLY_LEAF_SPEC` `jest-project:integration` | The PR 594 class: test-only leaf spec; two-service legitimately skipped; later main-run failure is FLAKE, not a regression |
| `pr609-two-service-spec-diagnostic` | PR 609, head `fc3dfb4a`, merge `fc3c6bd5` | 1 modified `apps/api/test-two-service/engagement.int.spec.ts` (+2/−1) | **inert** `TEST_ONLY_LEAF_SPEC` `jest-project:two-service` | Diagnostics-only edit to a two-service suite; existing selector already selects two-service by path |
| `pr416-docs-only` | PR 416, head `d38a47de`, merge `5020bc3b`, 19 Dec | 2 markdown files under `Docs/` (added + modified), contents not embedded | **inert** `DOC_PROSE_INERT` ×2 | Real docs-only PR, NONE class candidate under existing selector |
| `pr468-retire-parked-e2e-spec` | PR 468, head `c711596b`, base `ae689c65`, merge `8895d04a`, 23 Dec | 7 files: Docs md/json, `apps/api/jest.config.js`, `apps/api/package.json`, `test-two-service/README.md`, deleted `private-stack.e2e.spec.ts`, deleted `test/e2e/passport-login.ts` | **forces-full** (CONTENT_MISSING first; also KIND_UNPROVEN, DELETION_UNPROVEN) | Even a test-retirement PR that edits jest config and package.json stays FULL — conservative fail-safe demonstrated on a real PR |
| `pr589-provider-ref-bump` | PR 589, head `55b64ecb`, base `2bfdca5a`, merge `4bb2bd12`, 26 Dec | `.github/workflows/ci.yml`, `apps/api/test-two-service/provider.ref`, `apps/web/e2e/ui-review/private-stack.mjs` | **forces-full** `HAZARD_PATH_POLICY` (also CONTENT_MISSING) | Cross-repo contract/pin change: never certified |
| `pr591-rollback-apply-guard` | PR 591, head `42172b41`, base `c0007b1a`, merge `6a257fa1`, 26 Dec | functional edit of `apps/api/scripts/data-split-backfill.mjs` (real before/after content) + new unit spec | **forces-full** `TOKEN_STREAM_CHANGED` (unit spec itself inert) | Real runtime behaviour change: tokens differ → FULL |
| `pr592-seed-allowlist` | PR 592, head `212d84d2`, base `c0007b1a`, merge `d51d193c`, 26 Dec | new `apps/api/prisma/seed-dev-guard.ts`, modified `apps/api/prisma/seed.ts`, new spec (+69/−6) | **forces-full** `CONTENT_MISSING` (added runtime file has no before-content) | Real behaviour fix; the spec it added is the file PR 594 later edited |
| `pr465-run51198380967-payroute-404` | PR 465 branch `agent/psvc-stage4-delete`, head `71969ea0`, run `51198380967` attempt 1 (pull_request, failure), 707 files via `git diff --name-status 78a453b4 71969ea0` | full real file list in `pr465-run-51198380967.files.json` | **forces-full** `HAZARD_PATH_POLICY` first (many codes) | The 22 Dec pay-route 404 real integration failure: full suite caught it in two-service shard 9/9; must stay FULL |

### 4.2 Constructed controls from real files (12)

Real content at marketplace `d1a69009`: `apps/api/src/app.setup.ts` (91 lines) and `apps/api/boundaries/config.json`; plus real PR 594 spec content and repository-shaped paths.

| Fixture | Construction | Expected (measured) |
|---|---|---|
| `ctl-comment-only-app-setup` | ordinary `//` comments inserted into real `app.setup.ts` | **inert** `TOKEN_EQUIVALENT` |
| `ctl-whitespace-only-app-setup` | trailing spaces, CRLF, blank lines in real `app.setup.ts` | **inert** `TOKEN_EQUIVALENT` |
| `ctl-string-literal-edit-app-setup` | `limit: '8mb'` → `'16mb'` in real `app.setup.ts` | **forces-full** `TOKEN_STREAM_CHANGED` |
| `ctl-directive-comment-added` | `// @ts-nocheck` prepended to real `app.setup.ts` | **forces-full** `DIRECTIVE_COMMENT_CHANGED` |
| `ctl-json-format-only-config` | real `apps/api/boundaries/config.json` re-indented | **inert** `JSON_SEMANTICALLY_EQUAL` |
| `ctl-json-value-change-config` | rule `R4` `warn` → `error` | **forces-full** `TOKEN_STREAM_CHANGED` |
| `ctl-rename-disguise` | runtime `.ts` renamed to `Docs/agent-knowledge/example-runtime.md` (W866 §5.1 shape) | **forces-full** `RENAME_FROM_CODE` |
| `ctl-spec-deleted` | delete real `apps/api/test/seed-dev-guard.int.spec.ts` | **forces-full** `TEST_DELETION` |
| `ctl-runtime-missing-content` | runtime file listed without content | **forces-full** `CONTENT_MISSING` |
| `ctl-sql-migration-added` | migration-shaped path with synthetic SQL | **forces-full** `HAZARD_PATH_POLICY` |
| `ctl-lexer-ambiguity` | `(a + b) / c` beside `/a\/b/i` | **forces-full** `LEXER_UNPROVEN` |
| `ctl-empty-change-set` | `files: []` | **forces-full** `EMPTY_CHANGE_SET` |

### 4.3 Flake-vs-regression calibration (observations in `fixtures.json`)

- **PR 594 class (FLAKE, not a regression, not a selection defect).** PR run `51947791697` (head `3fd4be4a`) success: `api-integration` 10/10 green; `two-service` aggregate success with `two-service-prepare` and the shard matrix job skipped (W864: all 10 shards SKIPPED by selection; SELECTED=false). Main run `51951394982` attempt 1: `two-service shard 10/10` job `160626316938` failure at 13:16:13Z (MEASURED via API re-read 27 Dec): reported FAIL suite `test-two-service/lab-correction-wallet.int.spec.ts` failed to run with `TypeError … reading 'Socket'`, while `test-two-service/growth-market-zy-ssr.int.spec.ts` PASSED immediately before and the post-teardown `ReferenceError` names it; 97/97 tests passed; `ci-required` job `160630076683` success 13:25:49Z before aggregate `two-service` job `160630846247` failure 13:26:00Z. Same signature is register row FL-13 (`_docs/ci-speed/AH-V10_FLAKY_REGISTER_2026-12-23.md:20`, main run `51770437326`, 25 Dec) and recurred in unrelated PR run `51954744062` (Kimi `20261226T1753Z`). Kimi verdict: `VERIFIED_WITH_NOTES` — non-regression/non-selection-miss VERIFIED; teardown mechanism PARTIALLY_VERIFIED; no same-tree rerun pass observed. Phase C needs this triaged `flake`.
- **FL-002 (FLAKE).** Run `51068325038` head `b409e0c2`, attempt 1 `api-integration (4)` job `157683610914` failure at 13:46:26Z (passport last-slot race) then attempt 2 no failing jobs, conclusion success. Failed then passed on rerun at the same head.
- **Pay-route 404 (REAL integration failure, caught).** Run `51198380967` (PR 465 stage-4 head `71969ea0`): job `158135118842` `two-service shard 9/9` failure; log lines 657–660: `FAIL two-service test-two-service/revenue-assurance.int.spec.ts`, `revenue assurance › layers 3/8/15: …`, `expected 200 "OK", got 404 "Not Found"`. The other 9 two-service shards and all 10 api-integration shards succeeded; aggregate `two-service` job `158143100529` failure at 23:45:15Z; `ci-required` job `158142142909` success at 23:43:38Z (gate gap G1, W868; not this lane).

Interpretation for the corpus: the certifier must classify the PR 594 change set **inert** (so a leaf-spec edit does not drag two-service in next time) while a full-suite failure is triaged by failure class (flake → FL-13 owner) and never by weakening a test-selection rule. Real regressions such as the pay-route 404 must stay FULL; if a certifier cannot prove inertness it says so.

## 5. Measured prototype result (FIXTURE_TESTED)

Prototype at local branch `deepseek/v22-3-d-semantic-prototype` (not in this PR; digests in `corpus-run.evidence.json`). Run on Node `v24.15.0`, 27 Dec 2026, offline:

| Measure | Result |
|---|---|
| Corpus fixtures | 20 (8 observed real + 12 constructed controls) |
| File entries analysed | 737 |
| Fixtures matching expectation | **20/20**, 0 mismatches |
| Verdicts | **6 inert**, **14 forces-full** |
| Fallback distribution | CONTENT_MISSING 3, HAZARD_PATH_POLICY 3, TOKEN_STREAM_CHANGED 3, DIRECTIVE_COMMENT_CHANGED 1, RENAME_FROM_CODE 1, TEST_DELETION 1, LEXER_UNPROVEN 1, EMPTY_CHANGE_SET 1 |
| Unit tests (`node --test`) | **14/14 pass**, 0 fail |
| Evidence digest | `corpus-run.evidence.json`: fixture digest `0d0a6943…` (full SHA-256 inside), analyzer `1b5e0228…`, runner `41c0bcb4…`, PR 465 list `87cc6f21…` |

What this does prove: the rules are implementable with zero dependencies; all 20 expected verdicts reproduce deterministically; malformed inputs never throw and always force full; adding one unproven file to an inert set forces full (monotonicity); mutating the token-equivalent control with one runtime statement turns it red; the lexer distinguishes strings/templates/regex/comments and refuses ambiguous slash positions.

What this does **not** prove: nothing about CI savings, false-negative rate on live PRs, or behaviour of any workflow — the prototype was never wired into CI. Constructed controls are synthetic edits of real files; they are labelled as such. Real-regression coverage is 8 observed PRs/runs in one repository (marketplace); provider-services and Clinic runtime paths are not yet in the corpus. No accuracy percentage beyond "20/20 fixtures matched" is claimed.

## 6. Integration plan: extend existing tooling, no new service (PROPOSED; nothing wired)

1. **This PR — Phase 0 (design + corpus).** Docs/data only. Reviewer focus: proof rules §3.2–3.4, fail-safe codes §3.3, corpus §4.
2. **Phase 1 — code PR after design acceptance (no workflow change, no gate change).** Land the pure module and tests next to the existing selector: marketplace `.github/ci/semantic-change.mjs` + `.github/ci/test-semantic-change.mjs` + corpus fixture file; keep Clinic `_docs/ci-speed/v223-semantic/` as the reviewed snapshot. No new service, no dependency, zero spend; `node --test` in the existing `changes` job path or CI test step. A later optional shared copy in `mshall/kiorly-workspace` follows the Phase B rule (not before both repos prove it).
3. **Phase 2 — shadow wiring (workflow edit ⇒ risk-3 two-reviewer record bound to the SHA).** Additive step inside the existing `changes` job after `changed-zones.mjs`: call the certifier, upload `semantic.json` artifact with `verdict`, `inputDigest`, `headSha`, `baseSha`, `mergeTreeHash` (A+3 binding). **Do not change any job `if:`.** Compare over ≥7 days and ≥30 representative PRs (Decision 12 §9): cases where the existing selector narrows and the certifier says `forces-full` (veto candidates), cases where it says `inert` (agreement), plus false-positive cost. Rollback: repository variable `CI_SEMANTIC_MODE=off` (same pattern as `CI_FORCE_FULL`), no code edit.
4. **Phase 3 — enforce only measured classes (separate risk-3 PR).** Wire the verdict into `changed-zones.mjs decide()`: a `forces-full` verdict returns the existing `all` selection; an `inert` verdict may only (a) confirm an already-narrowed selection, or (b) allow a `none`-class outcome for proven-inert classes (formatting/comment-only source edits, leaf-spec-only changes for two-service selection — the last already exists as `changedSuites` + `twoService=false` at `changed-zones.mjs:172-173`). Policy hazards always stay FULL. Aggregate cross-check via `aggregate.sh`/W868 expected-check manifest: require the recorded semantic verdict digest to match the candidate; `exact-head-gate` binds evidence to the exact head/base/merge-tree (A+3). Never skip static/security/guard jobs. Any missed regression restores full execution for the affected scope immediately and adds a permanent fixture here before re-enabling.
5. **Provider-services and Clinic adapters (later).** Provider-services has no zone/impact classifier yet (Phase B §1.1); reuse this module and corpus only after marketplace proves it. Clinic `scripts/ci/docs-only/allowlist.mjs` is the docs classifier here; a Clinic adapter would use the clinic doc regex and `git diff --no-renames` (W866 §5.1) — not started.

## 7. Risks, limits and adversarial questions for Kimi

| # | Claim a reviewer should attack | Answer / residual risk |
|---|---|---|
| R1 | Token equality could certify a semantic change | Tokens are compared exactly, including raw strings/regex/template chunks and line-terminator tokens; directives are compared separately; ambiguous regex-vs-division after `)`/`}` refuses; unsupported characters/literals throw → FULL. It is not a type-checker: type-only edits and equivalent refactors are never certified (they force FULL). |
| R2 | Comments can be semantic | `@ts-*`, `@jsx*`, `@__PURE__`/`#__PURE__`, `@__NO_SIDE_EFFECTS__`, bundler magic comments (`@vite`, `webpack[A-Z]…`), coverage pragmas, `@jest-*`, `sourceMappingURL`, shebang, triple-slash references are directives; any difference → `DIRECTIVE_COMMENT_CHANGED`. Residual: a future tool-specific magic comment not in the list could matter; the list is versioned with the policy and must be extended when a new reader is introduced. |
| R3 | JSON formatting could change meaning | Only `apps/api/boundaries/*.json` (read through `JSON.parse` by boundary scripts) are in the v0 JSON proof set; `JSON.stringify(JSON.parse(x))` must be byte-identical. Duplicate-key differences that JSON.parse normalises identically are semantically equal to every JSON.parse reader; a reader that regex-scans raw JSON text is not in the proven set. Lockfiles, package.json, tsconfig, OpenAPI and fixtures are not certified. |
| R4 | A changed integration spec could disturb the two-service job | Assumption stated: each CI job/suite runs isolated (separate jobs, databases, shard processes — existing harness design). A leaf integration spec is executed only by the integration project; it is not imported by two-service suites. A spec that is executed in the same integration job may affect that job only, which already runs for that file. Adding a shared helper under `test/` is not a spec (`TEST_ONLY_LEAF_SPEC` does not apply) → FULL. |
| R5 | Deleting or renaming a test could look inert | `removed` spec → `TEST_DELETION`; any non-doc rename/copy → `RENAME_UNPROVEN`; docs rename requires both sides prose, otherwise `RENAME_FROM_CODE`. |
| R6 | Docs allowlist could rot (a test starts reading an allowlisted doc) | v0 does not widen the docs allowlist; W866 §4 reference-derivation stays the control. A docs-reader change must keep that test green; the certifier's docs proof is exactly the existing selector's `isDoc`. |
| R7 | Added runtime files always force FULL, so the certifier gives little gain | Accepted for v0 (fail-safe first). The measurable gains are on exactly the classes in the corpus: formatting/comment-only source edits, leaf-spec-only changes for two-service (PR 594 class), docs (already), and registry formatting. Those are the classes the Phase 2 shadow must measure before enforcement. |
| R8 | PR 594 flake could be "fixed" by making leaf specs select two-service | That would be the wrong direction: Kimi/W864 VERIFIED the failure is FL-13 teardown, not caused by the spec, and Phase C triage value must be `flake`. The permanent fix is WS I+14 plus FL-13 owner; this lane keeps the legitimate narrowing certified. |
| R9 | Evidence could be stale or belong to another head | Not solved here. A+3 binding (`baseSha`, `mergeTreeHash`) and the W868 expected-check manifest are the hooks; Phase 2 records `headSha`/`baseSha`/`mergeTreeHash`/`inputDigest` in the artifact. |
| R10 | Lexer maintenance cost / zero-dependency choice | The marketplace `changes` job runs without `npm ci` (`changed-zones.mjs` L128–L130 note); a zero-dependency lexer avoids installation in that job. If a TypeScript-parser proof is wanted later, it requires a measured decision about an install step in `changes`; not assumed here. |
| R11 | Does `inert` mean the PR can skip everything? | No. `inert` is only a runtime-inertness proof; the EXISTING selector still chooses jobs (scanner suites still run for docs; always-on lint/typecheck/security jobs never skipped). `forces-full` is the only other verdict. |

## 8. Status (STEER report format)

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 D+7 — semantic change analyzer | `mshall/kiorly-clinic` (docs) | DeepSeek | Kimi | **MEASURED** — design + real-regression corpus + offline prototype measured; docs PR open | No semantic/content analyzer; Marketplace `changed-zones.mjs` path/zone/import-graph only; Phase B C1–C21 design-only | Audit §2, certifier design §3, corpus 20 fixtures (8 real + 12 controls), 20/20 matched, 14/14 tests; this PR | this note; `_docs/ci-speed/v223-semantic/{fixtures.json,pr465-run-51198380967.files.json,corpus-run.evidence.json,README.md}` | Merge/review; code PR waits for design acceptance |
| D+7 audit of existing classifiers | both read-only | DeepSeek | Kimi | **MEASURED** | — | §2 + §2.1 tables with file:line and Phase C replay on real corpus file lists | pinned refs `d1a69009` (marketplace), `088d8cdeb` (Clinic) | none |
| D+7 fixture corpus | Clinic docs data | DeepSeek | Kimi | **MEASURED** (data delivered in this PR) | none existed | 20 fixtures, 737 file entries; real PR 594 / PR 465 run / PR 589 / PR 591 / PR 592 / PR 468 / PR 609 / PR 416 + 12 controls | `fixtures.json`, `corpus-run.evidence.json` | review |
| D+7 reference prototype | local only (`deepseek/v22-3-d-semantic-prototype`) | DeepSeek | Kimi | **FIXTURE_TESTED** (offline, not in PR, not wired) | — | 14/14 tests, 20/20 fixtures | evidence file digests | design acceptance before code PR |
| D+7 CI wiring / shadow / enforcement | Marketplace `.github/ci/**`, `.github/workflows/ci.yml` (not touched) | DeepSeek (future) | Kimi + second reviewer | **PLANNED** | selector live as today | nothing wired, no workflow edit | §6 | design acceptance + risk-3 two-reviewer record bound to SHA for any workflow edit |
| D+7 Provider-services / Clinic adapters | not started | — | — | **PLANNED** | — | — | §6.5 | marketplace proof first |
| Related: `two-service` in `ci-required` (W868 G1) | Marketplace `ci.yml` | WS G+11 | — | open, not this lane | `ci-required` omits `two-service`; MEASURED also on 22 Dec run `51198380967` (success before aggregate failure) | unchanged | W868 design; §4.3 above | flake first (WS I+14) |
| Related: FL-13 teardown flake (PR 594 class) | Marketplace two-service harness | WS I+14 | — | open, not this lane | FL-13 register row; 3 documented occurrences | unchanged | Kimi/W864; §4.3 | owner fix |

## 9. What I did not do / open items

- Did not push any executable script: the prototype stays on a local branch; this PR is `_docs/**` docs/data only (carries `[skip ci]` under the docs-only rule of `scripts/ci/no-skip-token-on-code.sh`, which allows it only when every path is `_docs/**` or `*.md`).
- Did not edit any marketplace file, workflow, CI script, gate, flag, setting, ledger or branch.
- Did not run `changed-zones.decide()` end to end locally: it throws without `@kiorly/platform` sources in this clone (fail-safe FULL); the PR-594 skip is taken from W864's MEASURED run and my API re-read of run `51947791697`, not from a local replay. A local replay with installed dependencies is an open verification item.
- Did not build the Provider-services or Clinic adapters; corpus has marketplace PRs only.
- Did not measure CI cost or savings; none claimed.
- The Phase C ledger still has no triage event for PR 594 (Kimi: 0 triage events at her read); the ledger owner/coordinator action is out of scope here.

## Appendix A — Reference prototype interface (local branch, not in this PR)

Files on `deepseek/v22-3-d-semantic-prototype`: `semantic-change-analyzer.mjs` (exports `tokenizeJs`, `analyzeFile`, `analyzeChangeSet`, `normalizeStatus`, `SCHEMA`, `MARKETPLACE_DOC_RE`, `CLINIC_DOC_RE`, `SPEC_PROJECTS`, `HAZARD_RE`, `JSON_PROOF_RE`, `LexerError`), `run-corpus.mjs` (exports `loadCorpus`, `checkExpectation`, `runCorpus`; CLI writes `corpus-run.evidence.json`), `semantic-change-analyzer.test.mjs` (14 `node:test` cases). The evidence file records the SHA-256 of each file as measured; the docs PR's `fixtures.json` and `pr465-run-51198380967.files.json` digests are those recorded there (`0d0a6943…`, `87cc6f21…`) and can be checked with `shasum -a 256`.
