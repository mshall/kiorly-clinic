# Document Capture fitness engine: re-vendor plan (2026-12-28)

Status: PLAN only (read-only research). Evidence labels: MEASURED (git/gh read on 28 Dec 2026 12:10 UTC), UNVERIFIED (not yet run).
No wording of the change is quoted here; hashes (first 8 hex), paths, line numbers and counts only.

## 1. Canonical (Clinic)

| Item | Value | Label |
|---|---|---|
| Path | `scripts/ci/document-capture-fitness.mjs` | MEASURED |
| `origin/main` blob / sha256 prefix | `5114d0da` / `c443becf` | MEASURED |
| Fix branch | `claude/doc-capture-engine-neutralise`, local commit `03d67f9a`, 3 files changed (engine, its `.test.mjs`, `_docs/document-capture/FITNESS_RULE.md`), 7+/7- lines | MEASURED |
| Fixed blob / sha256 prefix | `ead79add` / `790a20d5` | MEASURED |
| Remote branch / open PR | not on origin, no PR found (`gh pr list --search "document capture"`, head-branch query empty) | MEASURED |
| Merged | no | MEASURED |

The new hash `790a20d5...` is only final once the canonical PR merges; re-read the blob from Clinic `origin/main` at that time.

## 2. Vendoring repos (all six at `c443becf`, byte-identical to canonical today)

| Repo (main sha) | (a) Engine path | (b) blob / sha256 | (c) Hash pin: file:line | Pin test (name) | (d) Open PRs touching the engine | (f) Risk | Owner |
|---|---|---|---|---|---|---|---|
| kiorly-marketplace (`9b1cafb5`) | `scripts/ci/document-capture-fitness.mjs` | `5114d0da` / `c443becf` | `apps/api/src/document-capture-fitness.unit.spec.ts:20` | "vendored engine is identical to the canonical Clinic copy (pinned SHA-256)" (:33) | PR 722, OPEN, not draft, head `67f53ff7`, touches the engine | MED: a competing edit of the same file; pick one outcome | cursor (Q-433) |
| kiorly-pharmacy (`4755272f`) | same | `5114d0da` / `c443becf` | `apps/api/src/document-capture-fitness.node.test.ts:22` | same title (:35) | PR 125, OPEN, not draft, head `bd583fd7`, touches the engine | MED: same | kimi (Q-434) |
| kiorly-lab (`2589a81b`) | same | `5114d0da` / `c443becf` | `apps/api/src/document-capture-fitness.node.test.ts:21` | same title (:28) | none known (not checked per PR; only 722 and 125 were named) | LOW | deepseek (Q-435) |
| kiorly-dental (`b54e3bb2`) | same | `5114d0da` / `c443becf` | `test/document-capture-fitness.test.ts:21` | same title (:28) | none known | LOW | deepseek (Q-435) |
| kiorly-radiology (`8a83d99d`) | same | `5114d0da` / `c443becf` | `test/document-capture-fitness.test.ts:21` | same title (:28) | none known | LOW | deepseek (Q-435) |
| kiorly-ui-components (`2f2ad35c`) | same | `5114d0da` / `c443becf` | `test/document-capture-fitness.test.ts:20` | same title (:27); vitest `toBe` | none known | LOW | deepseek (Q-435) |

Each repo also holds `scripts/ci/document-capture-fitness.config.json` and `scripts/ci/document-capture-allowlist.json` (neither is part of the change; do not edit). Lab and Dental also carry `vendor/kiorly-document-capture-0.3.1.tgz` plus `.sha256`: unrelated, do not touch.
The pin constant holds a 64-hex string on the line shown; the repos' sibling tests (allowlist rows, MIGRATE_TO_SDK shrink rule, mutation proofs on a scratch tree) read the engine and must stay green.

## 3. Ordered steps

0. Preconditions: canonical PR merged on Clinic `main` (check `gh pr view <n> --repo mshall/kiorly-clinic --json mergedAt`); record merge sha and fixed blob sha256 from `git show origin/main:scripts/ci/document-capture-fitness.mjs | shasum -a 256`.
1. Canonical first (owner: the agent holding `claude/doc-capture-engine-neutralise`): push the branch, open the PR (no skip token on the PR head, independent non-Claude review, `ci-admission` per class), merge. Not part of this plan's authority.
2. Pre-existing PRs: Marketplace 722 and Pharmacy 125 already change the engine. Owners compare against the merged canonical blob: if the PR bytes equal the canonical blob, only the pin constant needs to match; if they differ, replace the file with the canonical bytes (never hand-merge). Rebase on `main` first.
3. Per adopter (one PR per repo, own worktree under `_worktrees/<repo>/<agent>-<task>`):
   1. `git fetch origin main`, branch from `origin/main`.
   2. Copy the canonical bytes: `git -C <clinic> show origin/main:scripts/ci/document-capture-fitness.mjs > scripts/ci/document-capture-fitness.mjs` (no editor, no line-ending conversion).
   3. Verify `shasum -a 256` equals the canonical value; update only the pin constant at the file:line in section 2 (a single-line change).
   4. Run the repo's pin test and neighbours: marketplace `npm run test -w api -- document-capture-fitness` (jest-style spec); pharmacy and lab `npm run test -w api` (node test, file `document-capture-fitness.node.test.ts`); dental and radiology `npx tsx --test test/document-capture-fitness.test.ts` or the repo's root `test`/`test:unit` script; ui-components `npx vitest run test/document-capture-fitness.test.ts`. Exact runner invocation: UNVERIFIED, take it from each repo's `package.json` scripts.
   5. Run `npm run typecheck` and the repo's full `test`.
   6. Commit without a skip token on a code PR head (founder rule 27 Dec 2026); trailer `Co-Authored-By` as the repo requires.
4. Review gate for every adopter PR: tests green, no skip token, one independent review, and one non-Claude review, recorded by head SHA. Merge only on green `ci-required`.
5. After each merge: mailbox FYI (PR, SHA, run id) and update the Q row. Close this plan when 6 of 6 repos hold blob `ead79add` (or the merged canonical blob) and the six pins match.

## 4. Risks

- Pins fail closed: any engine byte change without the pin update turns the repo's unit test red; updating one without the other must not be merged.
- The canonical is not merged yet: do not vendor from the local commit `03d67f9a`; its hash may change on rebase or review.
- Marketplace 722 and Pharmacy 125 overlap the same file: avoid a second competing PR in those repos; extend the open PR or supersede it with a note.
- Rate limit: GitHub REST returned 403 during research (5,000/hr shared); data above came from local clone reads after `git fetch` (MEASURED) plus 3 successful `gh` reads.
- Not covered: open PRs touching the engine in lab, dental, radiology, ui-components (not queried; recheck at step 3.1).
