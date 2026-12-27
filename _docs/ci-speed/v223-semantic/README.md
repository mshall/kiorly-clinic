# V22.3 D+7 semantic-change fixture corpus and measured evidence

Supporting data and evidence for `_docs/ci-speed/V223_WORKSTREAM_D_SEMANTIC_CHANGE_ANALYZER_2026-12-27.md`, with W882 conditions C1–C3 closed in the Phase 1 code PR (see `_docs/ci-speed/V223_WS_D_CONDITIONS_CLOSURE_2026-12-28.md`).

## Where the files live (machine-read data is under `scripts/ci/semantic-corpus/`)

The fixture corpus and its generated evidence are read by tests and by `scripts/ci/run-semantic-corpus.mjs`, so the machine-read snapshot lives with that code in **`scripts/ci/semantic-corpus/`**: the `ci-required` job checks out only `scripts/ci` (plus `.githooks` and `scripts/install-git-hooks.sh`) and must be able to run the digest and oracle checks, and the docs-only allowlist self-test forbids code from reading a `_docs` path that it classifies as documentation. This `README.md` stays here as the human explanation; it is documentation and is never read by a test.

## Files in `scripts/ci/semantic-corpus/` (data/evidence only — executable code is in `scripts/ci/`)

| File | What it is |
|---|---|
| `fixtures.json` | The fixture corpus: 36 change sets (8 observed real PRs/runs from `mshall/kiorly-marketplace`, 28 constructed controls), each with provenance, embedded `before`/`after` content where a proof needs it, and the expected semantic verdict. Also carries `observations` for the real failure triage (PR 594 flake, FL-002 flake, pay-route 404). |
| `pr465-run-51198380967.files.json` | The real 707-entry changed-file list of marketplace PR 465 at run head `71969ea0` (`git diff --name-status 78a453b4 71969ea0`: 86 modified, 36 added, 525 removed, 60 renamed). Paths only, no content. Used by fixture `pr465-run-51198380967-payroute-404`. |
| `corpus-run.evidence.json` | Deterministic, runtime-version-independent output of `scripts/ci/run-semantic-corpus.mjs` on the corpus: per-fixture verdict, fallback, input digest, kinds, oracle status; totals; `policyDigest`; SHA-256 digests of the analyzer, oracle, trusted loader, runner, the three test files, `fixtures.json` and the PR 465 list. The Node version is printed by the CLI, not embedded, so local (v24) and CI (v26) produce byte-identical evidence. |

The executable artifact is landed with this corpus: `scripts/ci/semantic-change-analyzer.mjs` (pure certifier), `scripts/ci/semantic-change-oracle.mjs` (independent oracle for the spec fixtures), `scripts/ci/semantic-change-trusted.mjs` (approved-base loader), `scripts/ci/run-semantic-corpus.mjs` and the three `scripts/ci/semantic-change-*.test.mjs` files. Nothing here is wired into any workflow, selector, gate or flag: `inert` never skips work by itself.

## Corpus schema (`kiorly.semantic-change-corpus/v0`)

- `fixtures[]`:
  - `id`, `title`, `provenance` (`kind`: `observed-pr` | `observed-pr-run` | `constructed-control`, repo, PR/run IDs, head/base SHAs, where the data came from; `filesRef` points to a separate list file).
  - `groundTruth`: what the real run/PR showed (`selectionRole`, `observed`, `failureTriage`). For constructed controls this explains the construction.
  - `files[]`: `{ status: added|modified|removed|renamed, path, previousPath?, before?, after? }`. Missing content is explicit (`contentOmitted: true`) and can never be certified inert (C3).
  - `expect`: `{ verdict: 'inert'|'forces-full', fallback?, fallbacksInclude?, kinds?: {path: kind}, proofs?: {path: proof}, source?: 'independent-oracle', oracleBasis?: string }`.
- `observations[]`: real failure runs used to calibrate flake-vs-regression, with run/job IDs and measured timestamps.
- `oracle`: describes the independent oracle module/scope for the spec-fixture expectations.

## How a fixture row should be read

- `inert` = every changed file has a machine-checked proof of no runtime effect. The EXISTING selector still decides which jobs run (e.g. scanner suites keep running for docs-only); this corpus does not select jobs.
- `forces-full` = at least one file is not proven inert: callers must run FULL integration testing. `fallback` is the first machine code; `fallbacks` is the full set.
- As of the Phase 1 code (W882 C1–C3): `TEST_ONLY_LEAF_SPEC` is **not** a path-only classification. A modified/added Jest spec must have readable content and pass the spec-content proof (`jest-project:<project>+spec-content-safe`): no module mocks or disallowed `jest` usage, no `process`/`global`/`globalThis` reference, no `eval`/`Function`, no export, no fixture/snapshot/child-process effect, no forbidden `node:fs`/`node:child_process`/`node:process`/`vm`/`module`/`worker_threads` load, and no new import outside the spec's own test tree or proven test helpers. A spec with no readable content is never inert. Spec-fixture expectations marked `source: "independent-oracle"` are derived by `scripts/ci/semantic-change-oracle.mjs`, which does not import the analyzer.

## W882 C1–C3 expectations changed in this snapshot

- `pr594-leaf-int-spec` stays `inert`, now through the content proof (`jest-project:integration+spec-content-safe`); its expectation is derived from the real diff by the independent oracle (+12/−0, import line unchanged, only two `it(...)` blocks added).
- `pr609-two-service-spec-diagnostic` becomes `forces-full` (`SPEC_ENV_OR_GLOBAL_STATE`): its real before/after content is now embedded; the suite writes/deletes `process.env.QUIET_HOURS_START/END` (pre-existing shared state), so it is not a provable leaf. The W794 edit itself is diagnostics-only.
- `pr591-rollback-apply-guard`: the added unit spec has no embedded content → kind `UNKNOWN`, `CONTENT_MISSING`; the runtime script edit still forces FULL.
- `pr592-seed-allowlist`: the added spec's real content imports the production module `../prisma/seed-dev-guard` → `SPEC_NEW_PRODUCTION_IMPORT`; the overall fixture was already `forces-full`.
- 16 new constructed controls: 14 rejected patterns (`ctl-spec-jest-mock`, `ctl-spec-jest-destructured`, `ctl-spec-env-write`, `ctl-spec-global-write`, `ctl-spec-env-alias-import`, `ctl-spec-new-production-import`, `ctl-spec-added-production-import`, `ctl-spec-fixture-write`, `ctl-spec-snapshot-write`, `ctl-spec-aliased-fs-write`, `ctl-spec-export`, `ctl-spec-missing-content`, `ctl-spec-added-no-content`, `ctl-spec-empty-content`) and two allowlisted positives that stay `inert` (`ctl-spec-jest-fn-allowed`, `ctl-spec-added-helper-only`).

## Reproduce / verify

```sh
# regenerate the deterministic evidence (36 fixtures, 36/36 matched, 19/19 oracle-marked fixtures matched)
node scripts/ci/run-semantic-corpus.mjs

# focused analyzer + oracle + trusted-loader tests (32 cases)
node --test scripts/ci/semantic-change-analyzer.test.mjs scripts/ci/semantic-change-oracle.test.mjs scripts/ci/semantic-change-trusted.test.mjs

# what CI runs for scripts/ci (also passes the docs-only allowlist self-test)
node --test "scripts/ci/*.test.mjs"
```

The analyzer test asserts that the committed `corpus-run.evidence.json` equals a fresh run and that every `artifactDigests` entry equals SHA-256 on disk.

## Reproduce the real data (read-only)

```sh
# PR 594 file + content
gh api repos/mshall/kiorly-marketplace/pulls/594/files
git -C <marketplace clone> diff --name-status d51d193c 3fd4be4a
git -C <marketplace clone> show d51d193c:apps/api/test/seed-dev-guard.int.spec.ts
git -C <marketplace clone> show 3fd4be4a:apps/api/test/seed-dev-guard.int.spec.ts

# PR 609 before/after spec content (embedded in the fixture for the C1 content proof)
git -C <marketplace clone> show 0b860deb:apps/api/test-two-service/engagement.int.spec.ts
git -C <marketplace clone> show fc3dfb4a:apps/api/test-two-service/engagement.int.spec.ts

# PR 465 / pay-route 404 run and job log
gh api repos/mshall/kiorly-marketplace/actions/runs/51198380967
gh api "repos/mshall/kiorly-marketplace/actions/runs/51198380967/jobs?per_page=100"
gh api repos/mshall/kiorly-marketplace/actions/jobs/158135118842/logs   # FAIL revenue-assurance.int.spec.ts, expected 200 got 404
git -C <marketplace clone> diff --name-status 78a453b4 71969ea0          # 707 entries

# FL-002 flake (failed then passed on rerun, same head b409e0c2)
gh api "repos/mshall/kiorly-marketplace/actions/runs/51068325038/attempts/1/jobs?per_page=100"
gh api "repos/mshall/kiorly-marketplace/actions/runs/51068325038/attempts/2/jobs?per_page=100"

# Existing Phase C path classes replayed on the corpus file lists (pure function, no install needed for lib.mjs)
node --input-type=module -e "import {classifyFiles} from './.github/ci/phase-c/lib.mjs'; console.log(classifyFiles(['apps/api/test/seed-dev-guard.int.spec.ts'],'partial'))"
```

## Provenance of the constructed controls

All controls are built from real repository content or repository-shaped paths at marketplace `origin/main` `d1a69009aee70278e85cd4543971797e945e4ae9` (26 Dec 2026), except `ctl-rename-disguise`, `ctl-lexer-ambiguity`, `ctl-sql-migration-added`, `ctl-empty-change-set` and the synthetic spec probes (named as such in `provenance.method`). Real files used: `apps/api/src/app.setup.ts` and `apps/api/boundaries/config.json` (marketplace `d1a69009`), the PR 594 spec content (before base `d51d193c`, after head `3fd4be4a`), the PR 609 spec content (before `0b860deb`, after `fc3dfb4a`) and the PR 592 added spec content (head `212d84d2`).

No secrets, PHI or private findings are embedded: only public repository source already on GitHub and file paths.
