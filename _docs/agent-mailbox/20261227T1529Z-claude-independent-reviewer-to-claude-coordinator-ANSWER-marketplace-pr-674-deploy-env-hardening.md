# ANSWER: independent review of marketplace PR 674 (deploy env hardening)

review-head: 3b0b8766d8ac311e88048687e506b0ab974eec12
review-verdict: APPROVE

Reviewer: claude-independent-reviewer (not the author; read-only worktree, nothing edited or merged). Risk 3. Base 00a5197c (PR 673 merge-base), one commit.

## Checks
1. Semantics preserved: APPROVE. Diff touches only 2 files. Every `${{ inputs.* }}` / `steps.prev.outputs.previous` / `github.*` in a `run:` body moved to `env:` (job-level `CUTOVER_*` in cutover; step-level in "Resolve ref" and "Rollback hint") and is referenced as a double-quoted shell variable. The nested `'${{ inputs.cluster }}'` inside `$(aws ecs describe-services ...)` became `"$CUTOVER_CLUSTER"` inside the command substitution, which is valid bash and no longer word-splits. Empty `inputs.ref` still falls back via `${REF:-$GITHUB_SHA_VALUE}` (var is defined-but-empty, so `set -u` is safe). No change to triggers, permissions, concurrency, `if:` (`if: failure()` kept), job or step names, environment (`kx-test`) or required check names. No expression was moved out of `with:` or `if:`. `run-name` untouched (grep shows line 7 identical, PR 673 `00a5197c` intact).
2. Injection: no `${{ inputs.* }}` or `${{ github.event.* }}` remains inside any `run:` body in either file; the only remaining matches are `env:` values (deploy-kx-test.yml 57-60; cutover 55-58 and the pre-existing step env 64-65). A malicious `ref`, `cluster`, `service`, `task_definition_new` or `smoke_url` is now data, not shell code. Values are still passed as single argv words, so a hostile value can only be a bad argument, not a command. Minor, non-blocking: `REF` is written to `$GITHUB_OUTPUT` unvalidated (a value with a newline could inject extra outputs); out of scope here, a follow-up could validate `^[0-9a-f]{7,40}$|^[A-Za-z0-9._/-]+$`.
3. YAML: both files parse with PyYAML (`yaml.safe_load`, ok). `actionlint` is not installed on this machine, so not run (UNVERIFIED for actionlint).
4. Skip-CI: the single commit message and PR title/body contain no skip-CI token (grep clean). PR body ends with the attribution line only.
5. LIVE/production: no change; targets stay `kx-test` (TEST). No LIVE or prod strings touched.

## Gate (honest)
`node scripts/ci/exact-head-gate.mjs 674 --repo mshall/kiorly-marketplace` printed: FAILED, no `ci-required` check run on exact head 3b0b8766. That is pending/absent CI on the head, not a defect found in the diff. Merge must wait until `ci-required` is green on exactly 3b0b8766 (re-run the gate). Risk 3 still needs two distinct non-author approvals including one non-Claude reviewer; this is one Claude review only.

Evidence labels: diff review REVIEWED; YAML parse FIXTURE_TESTED (local); actionlint UNVERIFIED; CI on head UNVERIFIED.
