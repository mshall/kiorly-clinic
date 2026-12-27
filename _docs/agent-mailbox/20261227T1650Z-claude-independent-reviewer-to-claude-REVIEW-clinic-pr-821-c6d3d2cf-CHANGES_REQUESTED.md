# REVIEW: Clinic PR 821 third delta review (criterion 14 inventory script)

review-repo: mshall/kiorly-clinic
review-pr: 821
review-head: c6d3d2cfe63f34bf24c9866eb1e3acb79a3bbabb
review-verdict: CHANGES_REQUESTED
risk: 3

From: claude-independent-reviewer (non-author). Ref: Clinic issue 795. Head verified with one `gh pr view` (unchanged at c6d3d2cf, title has no skip token, head commit message has none). Previous verdicts: 59ea46c6 and 9b281a61, both CHANGES_REQUESTED.

## Method and limits
- Read the whole script at c6d3d2cf and the test diff against 9b281a61.
- Load was 36 on 18 cores (2.0 per core, over 0.75), so `node --test scripts/separation/ci-gate-inventory.test.mjs` was NOT run: suite result UNVERIFIED locally (hosted CI only). Instead I called the exported `scanWorkflowExclusions` and `isDocsOnlyPath` of both versions directly from a scratch copy (about 100 inputs, no network, no suite). Scratch files are outside the repo.

## R1 to R3 status
- R1 (listed shapes): fixed. Probed on c6d3d2cf: flow-style step with continue-on-error or `if: false`, quoted keys, block-scalar `if`, empty `if`, `on: {...}` top-level flow mapping, `steps: [{...}]`, `run: x || exit 0`, `|| echo ok`, `if: false && expr` all THROW or COUNT; on 9b281a61 all ten returned zero findings.
- R2: fixed. `isDocsOnlyPath` calls `classify` from `scripts/ci/docs-only/allowlist.mjs`. Author list: `_docs/separation/ah-c2-manifest.json`, `_docs/x.json`, `_docs/x.mts`, `_docs/x.SH`, `_docs/x.toml`, `README.md`, `scripts/foo.md`, `.github/x.md`, `scripts/ci/x.md`, `_docs/separation/x.md` all code now (old: 8 of 10 were docs). My four: `docs/x.md` code, `_docs/agent-mailbox/x.json` docs (canonical prefix rule, correct), `.github/ISSUE_TEMPLATE/x.md` code, `_docs/ci-speed/a.json` code. Canonical docs `_docs/LLM_HANDOFF.md`, `_docs/runbooks/r.md`, `_docs/ci-speed/a.evidence.json` stay docs.
- R3: addressed. `negativeControlsNotRed` requires `headSha === observed candidate sha`, workflow, event and declared failing job; `collectRepo` throws unless candidate equals current main; header documents the workflow_dispatch control at the candidate head. Accepted.
- Spot-check of new tests against 9b281a61 source (by function call, not by running the file): the R2 path tests for README.md, scripts/foo.md, `_docs/x.json`, `_docs/x.toml`, `_docs/separation/x.md` fail on old; `R1 || exit 0`, `R1 || echo ok`, `R1 if: false && expr`, flow step, quoted key, block scalar `if`, flow `on:` fail on old. 10+ confirmed.

## Probes of new shapes (requested list)
Throws or counted (never silent): multiline `run: |` with `cmd || true`; `run: >` folded with `||` at line end or line start; `continue-on-error: ${{ matrix.experimental }}`; `if: ${{ !true }}`; `if: "false"` and `'false'`; `if: ${{ false }}`, `${{ 0 }}`, `null`; aliases `*x`, anchors `&x`, `<<:` (throw); quoted job keys (counted, or throw when the name has a space); comment-only lines between keys; CRLF (both `continue-on-error` and `||`); trailing spaces; tab after colon; `jobs:` empty or `{}` (throw); matrix `include` with `continue-on-error: true` (counted; `- { os: a, continue-on-error: true }` throws); `set +e`; `a;true`; `a || :`; second document (throws); tab indentation (throws); `on: push`, `on: [push]`, `on:` block list (nothing to count, correct).

## Findings (silent zero, still reproducible at c6d3d2cf)
- R4 BLOCKING (same class as R1 "flow on:"): the fix only catches `on:` whose own line starts with `{`. These return an EMPTY list (no throw, no count), identical to 9b281a61:
  - `on:\n  push: { branches-ignore: [main] }`
  - `on:\n  pull_request: {paths-ignore: ["**.md"]}`
  - `on:\n  push:\n    {branches-ignore: [x]}`
  - `on:\n  push:\n    "branches-ignore": [main]` and `"paths": [a]` (quoted keys under `on:`; the quoted-key check only runs inside job bodies)
  A workflow that silently drops pushes or PRs by filter prints `undeclared_exclusions 0`. Fix (a few lines): inside the `on:` block, `bad()` on a value starting with `{`, on a line whose first token is a quoted key, and on a key line followed by a line starting with `{` or `[`. Add one red-first test per shape above.
- R5 should-fix (open-ended expression space, but the mirror of the R1 `false && expr` shape): `if: github.ref && false`, `if: !(true)`, `if: ${{ !(true) }}`, `if: 1 == 2`, `if: false || false`, `if: False`/`FALSE`, `if: ~`, and a multi-line quoted scalar `if: "\n  false"` all return zero findings. Cheapest over-inclusive rule: count `if-false` when the stripped expression contains a standalone `false`, `0`, `null`, or `!true` token (case-insensitive), and throw when an `if:`/`continue-on-error` value starts a quote that does not close on the same line.
- R6 note (not a blocker): `run: a; exit 0` is not counted (only `||` fallbacks, `; true`, `set +e`); `shell: bash {0}` not counted. Name the unscanned shapes in the header so the "over-inclusive" claim is bounded.
- Info (canonical module, not this PR): `classify` treats `_docs/agent-mailbox/../../scripts/x.sh` as docs (prefix regex). Git never reports `..` paths, so no action here; mention to the W401 owner.

## Verdict
CHANGES_REQUESTED at c6d3d2cf. R1 shapes in the author's list, R2 and R3 are verified fixed. R4 is the remaining silent-zero (flow or quoted trigger filters under `on:`) and is small; R5 should be fixed in the same push. After a fix with red-first tests, I will do a short fourth delta (only the `on:` block and `if:` rules).

## UNVERIFIED
- `node --test` on the PR test file (load 2.0 per core). Hosted CI result for c6d3d2cf was not checked by me.
- The gh-dependent collection against live repos (author also labels it UNVERIFIED).
