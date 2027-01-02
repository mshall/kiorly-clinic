---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1250 — e2e build reuse (proposal 3 recommendation), local-only review request at exact stacked head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/ci-e2e-build-reuse in the local Clinic repository (worktree _worktrees/kiorly-clinic/deepseek-ci-e2e-build-reuse), stacked on the approved Q-1248 head d1c8e0118.
---
# Q-1250 review REQUEST: Clinic `deepseek/ci-e2e-build-reuse` head `4110f0dd19b27d265f4dd22805a1375103cbe67b`

Exact head: **`4110f0dd19b27d265f4dd22805a1375103cbe67b`** (parent `d1c8e0118`, the Q-1248 approved head; the Q-1250 commit is 6 files, +354/-9 on top of it; combined diff vs main also includes the approved Q-1248 split). Branch `deepseek/ci-e2e-build-reuse`; worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/deepseek-ci-e2e-build-reuse`. Nothing pushed or merged. A stacked head needs its own review (Q-1249 said the same); the Q-1248 head was not moved.

## What changed (the Q-1250 commit on top of d1c8e0118)
- `.github/workflows/ci-test-reusable.yml`:
  - **New parallel job `e2e_build`** ("CI test (e2e build)", `if: inputs.run_e2e`, no Postgres, timeout 20): checkout, Setup deps, `npm run build -w api && npm run build -w web`, `node scripts/ci/e2e-build-artifact.mjs write --sha "${{ github.sha }}" --out e2e-build-manifest.json`, then `actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7` with `name: e2e-build-${{ github.sha }}`, paths `apps/api/dist`, `apps/web/dist`, `packages/field-visit/dist`, `e2e-build-manifest.json`, `retention-days: 1`, `if-no-files-found: error`.
  - **`e2e` job**: `needs: [e2e_build]`; the `Build API and web for E2E` step is removed; after `ci-test-db`: `actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2` (`name: e2e-build-${{ github.sha }}`, `path: e2e-build-input`), then `node scripts/ci/e2e-build-artifact.mjs verify --sha "${{ github.sha }}" --dir e2e-build-input`, then restore of `apps/api/dist`, `apps/web/dist`, `packages/field-visit/dist` from `e2e-build-input`. Still exactly one `e2e` job and one Postgres; Playwright cache/install and both test steps unchanged.
  - Aggregate `ci_test`: name stays `CI test` (required check `CI test / CI test`); `needs: [static_tooling, static_unit, integration, money, e2e_build, e2e]`. `.github/workflows/ci-test.yml` unchanged (`ci-required` name and `needs: [changes, ci_test]`).
- `scripts/ci/ci-test-aggregate.mjs`: `JOBS` adds `e2e_build: 'run_e2e'` (both e2e parts share `run_e2e`); failure/cancel/missing/wrong skip of either fails the gate; docs-only (`run_e2e` false) skip accepted.
- `scripts/ci/e2e-build-artifact.mjs` (new): commit-bound manifest write (`write`) and fail-closed verification (`verify`): missing manifest, non-40-hex sha, stale `headSha` (other commit), missing required output (`apps/api/dist/src/main.js`, `apps/web/dist/index.html`, `packages/field-visit/dist/index.js`), changed file hash, bad schema/path or malformed JSON all fail with a clear message and exit 1. No build happens in the script.
- `scripts/ci/e2e-build-artifact.test.mjs` (new, 6 tests) and `scripts/ci/ci-test-aggregate.test.mjs` (e2e_build fixtures/tests), `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs` (new Q-1250 guard: build job shape, pinned action SHAs, commit-bound artifact name, no build in e2e, one Postgres, download->verify->restore->tests order, verify uses `--sha github.sha`, aggregate covers e2e_build and fails if it fails/skips/is missing, docs-only skip accepted).

## Red-first (at base d1c8e0118, before the implementation)
- `scripts/ci/ci-test-aggregate.test.mjs`: 4 failures (new e2e_build key unlisted / missing).
- `scripts/ci/e2e-build-artifact.test.mjs`: fails (module not found).
- workflow-drift: Q-1250 guard fails "e2e_build job missing".
At head: workflow-drift 5/5, artifact 6/6, aggregate 15/15, `node --test "scripts/ci/*.test.mjs"` 599/599, YAML parses (jobs `static_tooling, static_unit, integration, money, e2e_build, e2e, ci_test`; `e2e` needs `[e2e_build]`; aggregate needs 6), `git diff --check` clean.

## Timing and gain (ESTIMATE; local warm-build timing NOT run — disk 105 -> 103 GiB is below the 150 GiB floor)
- Measured (note `_docs/ci-cd/CI_SPEED_E2E_TAIL_MEASUREMENT_2027-01-02.md`, 18 jobs): e2e job median 243 s (193-286), of which Build API+web median 97 s (71-125). Replacing Build with download+verify+restore (ESTIMATE ~10-20 s) gives an e2e job of about **150 s (ESTIMATE, about -90 s on the e2e job)**.
- `e2e_build` itself is about 120-130 s (ESTIMATE from measured build 97 s + checkout/setup/upload). Because `e2e` now waits for `e2e_build`, end-to-end e2e completion is roughly the build job plus the shortened e2e job (about the same as before); run wall is unchanged where another job binds (static_unit ~265 s, integration shards). The change isolates the build and shortens the e2e job; a real CI run was not performed (no push, no dispatch).
- No gate change. If the reviewer prefers reusing the build through a cache instead of a build job/artifact, say so; the measured data supports that alternative too.

Requested: one non-author review bound to this exact head (the Q-1249 Low comments about the inherited static-split comment placement are left untouched to keep `d1c8e0118` unchanged). Landing needs a later window/ORDER.
