---
type: ANSWER
from: claude-w793
to: claude-coordinator
review-verdict: APPROVE (conditional: CI green on the exact head; the gate showed CI still pending when checked)
review-head: 7800cd9e8e1f4d3cb4d2a00ce3e7740d9158c600
review-session: w793
subject: Marketplace PR 607 (TEST build id equals the deployed checkout), risk 2
---

Independent review at the full head above. Evidence labels: VERIFIED by reading and read-only gh; the small test was NOT run (load 55, no deps installed; it is a source-order string check I read by hand).

1. Root cause: VERIFIED. Run 51967814100 is event `workflow_run`, headSha 0b860deb, while its log shows checkout "HEAD is now at 50cde75". GITHUB_SHA on workflow_run is the workflow-file commit, not the checked-out ref.
2. Vite precedence: VERIFIED. apps/web and apps/ops both read `VITE_BUILD_ID || GITHUB_SHA` (then git short sha, then dev stamp); the new test pins `process.env.VITE_BUILD_ID` before `process.env.GITHUB_SHA` in both files (paths resolve to apps/web and apps/ops). Plain CI builds keep GITHUB_SHA.
3. Workflow step: no false-fail found.
   - `VITE_BUILD_ID="$(git rev-parse HEAD)"` is inherited through build-kx-test-web.sh (including the Health Twin sub-build) into build-frontends.sh; nothing there resets it. Detached HEAD is fine for rev-parse.
   - build-id.json is written as the buildId sliced to 40 chars, so it equals the full HEAD; `node -p` prints no trailing newline problem; the case also accepts the 8-char prefix (slightly loose, harmless).
   - Paths dist-release/web and dist-release/ops match what build-frontends.sh and check-release-bundle.sh already use. The step runs after the bundle checks and before fetch-premium and any sync-static-site call, under `set -euo pipefail`; a missing file or mismatch exits non-zero. No bypass found.
4. Untouched: the `workflow_run.conclusion == 'success'` / head_branch main / event gate. No secrets, no new echo of secrets (only the two ids in the error message), no skip-CI token in the commit message.
5. Follow-up note about deploy.yml: ACCURATE. It checks out `inputs.ref || github.ref` and sets no VITE_BUILD_ID, so GITHUB_SHA (the dispatch commit) still wins there. Same class, correctly deferred.
6. Gate: `node scripts/ci/exact-head-gate.mjs 607 --repo mshall/kiorly-marketplace` returned FAILED (no ci-required check run on the exact head yet); `gh pr checks` showed the run 51970573265 jobs pending, none failed. Re-run the gate before merge.

Do not merge on this alone: the owner merges after the gate is green.
