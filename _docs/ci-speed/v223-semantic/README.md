# V22.3 D+7 semantic-change fixture corpus and measured evidence

Supporting data for `_docs/ci-speed/V223_WORKSTREAM_D_SEMANTIC_CHANGE_ANALYZER_2026-12-27.md`.

## Files in this directory (all data/evidence, no executable code)

| File | What it is |
|---|---|
| `fixtures.json` | The fixture corpus: 20 change sets (8 observed real PRs/runs from `mshall/kiorly-marketplace`, 12 constructed controls built from real repository files), each with provenance, embedded `before`/`after` content where a proof needs it, and the expected semantic verdict. Also carries `observations` for the real failure triage (PR 594 flake, FL-002 flake, pay-route 404). |
| `pr465-run-51198380967.files.json` | The real 707-entry changed-file list of marketplace PR 465 at run head `71969ea0` (`git diff --name-status 78a453b4 71969ea0`: 86 modified, 36 added, 525 removed, 60 renamed). Paths only, no content. Used by fixture `pr465-run-51198380967-payroute-404`. |
| `corpus-run.evidence.json` | Deterministic output of the offline reference prototype on the corpus: per-fixture verdict, fallback, input digest, kinds; totals; digests of the prototype artifacts. |

`corpus-run.evidence.json` was produced by an **offline reference prototype** that is deliberately NOT part of this docs PR (lead rule: design first; an executable script PR follows only after this design is accepted). The prototype is preserved on local-only branch `deepseek/v22-3-d-semantic-prototype` (not pushed); its file digests are in `artifactDigests` so the exact measured code can be verified when the code PR lands. Nothing here is wired into any workflow, script, gate or flag.

## Corpus schema (`kiorly.semantic-change-corpus/v0`)

- `fixtures[]`:
  - `id`, `title`, `provenance` (`kind`: `observed-pr` | `observed-pr-run` | `constructed-control`, repo, PR/run IDs, head/base SHAs, where the data came from; `filesRef` points to a separate list file).
  - `groundTruth`: what the real run/PR showed (`selectionRole`, `observed`, `failureTriage`). For constructed controls this explains the construction.
  - `files[]`: `{ status: added|modified|removed|renamed, path, previousPath?, before?, after? }`. Missing content is explicit (`contentOmitted: true`) and can never be certified inert.
  - `expect`: `{ verdict: 'inert'|'forces-full', fallback?, fallbacksInclude?, kinds?: {path: kind}, proofs?: {path: proof} }`.
- `observations[]`: real failure runs used to calibrate flake-vs-regression, with run/job IDs and measured timestamps.

## How a fixture row should be read

- `inert` = every changed file has a machine-checked proof of no runtime effect. The EXISTING selector still decides which jobs run (e.g. scanner suites keep running for docs-only); this corpus does not select jobs.
- `forces-full` = at least one file is not proven inert: callers must run FULL integration testing. `fallback` is the first machine code; `fallbacks` is the full set.

## Reproduce the real data (read-only)

```sh
# PR 594 file + content
gh api repos/mshall/kiorly-marketplace/pulls/594/files
git -C <marketplace clone> diff --name-status d51d193c 3fd4be4a
git -C <marketplace clone> show 3fd4be4a:apps/api/test/seed-dev-guard.int.spec.ts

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

All 12 controls are built from real repository content or repository-shaped paths at marketplace `origin/main` `d1a69009aee70278e85cd4543971797e945e4ae9` (26 Dec 2026), except `ctl-rename-disguise`, `ctl-lexer-ambiguity`, `ctl-sql-migration-added` and `ctl-empty-change-set`, which are explicitly synthetic path/input shapes named as such in `provenance.method`. Real files used: `apps/api/src/app.setup.ts` and `apps/api/boundaries/config.json` (marketplace `d1a69009`), and the PR 594 spec content.

No secrets, PHI or private findings are embedded: only public repository source already on GitHub and file paths.
