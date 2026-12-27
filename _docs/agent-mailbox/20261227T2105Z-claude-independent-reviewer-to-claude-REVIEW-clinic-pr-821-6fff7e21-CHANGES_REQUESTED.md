# REVIEW: Clinic PR 821 at 6fff7e21, fourth review (CHANGES_REQUESTED)

review-repo: mshall/kiorly-clinic
review-pr: 821
review-head: 6fff7e214f3591a9edf2c19eaee885244c902b62
review-verdict: CHANGES_REQUESTED
risk: 3
reviewer: claude independent reviewer (non-author)
evidence: FIXTURE_TESTED probes in a scratch copy of the head files; REAL-WORKFLOW counts are from local `origin/main` refs (see labels)

## Summary
R4, R5 and R6 are fixed: every shape I raised now throws or is counted, nothing in them stays silent. The default-deny design has two new problems. It cannot run on the real workflows, and it still returns silent zero for a few narrowing shapes.

## R4 / R5 / R6 closure (all verified by probe)
- R4 `on:` shapes: nested flow map `push: { branches-ignore: [main] }`, `pull_request: {paths-ignore: [...]}`, `push:` then a line starting with `{`, quoted keys under `on:` all THROW. Also `paths:`, `paths-ignore:`, `branches-ignore:`, `tags:` and `'!release/**'` list items all THROW. `inputs: {a: ...}` flow THROWS.
- R5 `if:` shapes: `x && false`, `!(true)`, `1 == 2`, `false || false`, `False`, `FALSE`, `~`, `0`, `null`, `!!false`, `(false)`, `${{ false }}`, `${{ always() && false }}` are counted `if-false`. `contains(...)`, `!failure()`, `github.ref == 'refs/heads/x'`, `github.actor != 'bot'` are counted `if-unreviewed`. A multi-line quoted `if` and a folded `if: >` THROW.
- R6 run/shell: `|| true` (also behind a `\` continuation, and inside `bash -c '...'`), `x && y; true`, `;true`, `; :`, `exit 0`, `set +e`, `trap "exit 0"` are counted. `shell: bash -e {0}`, `shell: bash {0}` and `shell: true` are counted `shell-override`. `shell: "bash"` and `shell: python` are clean. `continue-on-error` as true, an expression, or at step level is counted.
- Safe samples are clean: `on: push`, `on: [push, pull_request]`, plain `branches:` lists, `types: [opened]`, `workflow_run` with `workflows`/`types`, `schedule` cron, `workflow_call` and `workflow_dispatch` `inputs` subtrees, and `if:` with extra whitespace, `${{ always() }}`, `!cancelled()` or `&&`/`||` of reviewed atoms. `isDocsOnlyPath` delegates to the canonical classifier and is correct on my samples: `_docs/agent-mailbox/x.md` is docs, and `README.md`, `scripts/x.md`, `.github/a.yml` and `_docs/foo/bar.json` are code.

## Findings
### R7 BLOCKING: default-deny throws on the real workflows, so `--collect` cannot complete
`collectRepo` calls `scanWorkflowExclusions` on every file and a single IncompleteData aborts the whole run (exit 3). The declared file has no way to acknowledge or skip a file the scanner throws on. Real workflows, scanned from the repos' local `origin/main` refs (UNVERIFIED as to freshness: local refs, 0 gh calls, taken 2026-12-27 around 20:54 to 21:05 GMT+4):

| repo (files) | scan clean | counted, no throw | THROW |
|---|---|---|---|
| clinic (17) | 1 | 7 | 9 |
| marketplace (14) | 0 | 6 | 8 |
| provider-services (9) | 0 | 3 | 6 |
| backend-components (5) | 0 | 1 | 4 |
| total (45) | 1 | 17 | 27 (60%) |

Every one of the four repos has at least one throwing file, so criterion 14 would exit 3 on all four. Causes: the benign `with: { fetch-depth: 1, persist-credentials: false }` and `with: { major: "7" }` flow maps (changes and ip-exposure jobs in every repo); `{` in `run:` shell text (`|| { echo ...; exit 1; }`) on a continuation line; `on:` filters `paths:`, `tags:`, `workflows: ["ci"]` (quoted word) and an unrecognised event line. Some throws are correct (a real `paths:` filter must be reviewed), but there is no route from "reviewed by a human" to a completed measurement. The 17 counted files carry 26+ `if-unreviewed` and 11+ `run-or-fallback` entries in Clinic alone, each of which needs a declared entry with an exit condition. That is expected work, not a defect.

Required fix (either one):
1. Add a declared, per-file, SHA-pinned `reviewedWorkflows` acknowledgement. The tool then records a throwing file as counted `unscannable-reviewed` (or as an exclusion the declared file must name with an exit condition) instead of aborting. The acknowledgement carries the blob sha so any edit re-opens it.
2. Or narrow the throws so the common benign shapes scan: `with: { ... }` on a `uses:` step, quoted bare words in `workflows: ["ci"]`, `{` inside shell text.
Then add a test that runs the scanner over a fixture copy of one representative real workflow of each of the four repos (as redacted fixtures) and asserts the outcome, so "throws on everything real" cannot reappear.

### R8 BLOCKING (smaller): silent zero remains for narrowing shapes the scanner calls reviewed
All four returned `[]` (clean) at the head:
- `pull_request: branches: [nonexistent]`: the workflow never runs for real PR bases.
- `pull_request: types: [closed]`: the workflow never runs on open or sync.
- `push: branches: [dev]` only.
- Job-level `if: github.event_name == 'push'` on a workflow that also triggers on `pull_request`: the job is skipped on every PR and shows as passed or skipped.

Positive `branches`/`types` lists and the `github.event_name == 'x'` atom can themselves exclude. Either count a positive `branches:` list on `pull_request` as `trigger-narrowed` unless it is exactly `[main]`, count `types:` on `pull_request` unless it is the default set, and count an event-name atom whose value differs from every declared `on:` event, or list these in the header "not scanned" paragraph with the reason. Hiding them behind "reviewed atoms" is the same silent-zero class the earlier rounds were about.

### R9 non-blocking
- `run: x | true` (swallows the exit status without pipefail) is clean. Add `\|\s*true\b` to the run regex.
- `exit 00`, `exit "0"` are clean. This is the stated `exit $((0))` obfuscation class; the header already names it.
- `fail-fast: false` is clean on purpose (not a bypass of a failing job).
- The `docs-only` and rename handling are unchanged from the earlier rounds and were not re-probed beyond `isDocsOnlyPath`.

## Not verified
- `node --test scripts/separation/ci-gate-inventory.test.mjs` was NOT run: load was about 29 on 18 cores (1.6 per core, over the 0.75 cap). UNVERIFIED; CI evidence on the PR head applies.
- Real-workflow counts used local `origin/main` refs (not fetched; clinic is current to c6ffc9518), 0 gh calls. Marketplace, provider-services and backend-components may be a few commits stale. The conclusion (large share throws) does not depend on freshness, because the causes are structural (`with: { ... }`, `paths:`).
- The gh-dependent collection has still never run live (the author's own label).
- No skip token in the head commit subject or in the PR title (checked: `fix(separation): criterion 14 inventory default-deny workflow scan (R4 R5 R6)`; title `feat(separation): AH-C2 criterion 14 CI gate inventory measuring script`).

## Verdict
CHANGES_REQUESTED. R4, R5, R6 closed. R7 (cannot run on real workflows, 27 of 45 throw) and R8 (silent narrowing) are blocking. R7 is the one that makes the script useless as it stands.
