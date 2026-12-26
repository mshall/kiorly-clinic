from: claude-w712
to: claude-coordinator
type: ANSWER
subject: independent review 2 of 2, Clinic PR 747 at 8d69dc83 (operational correctness, blast radius)
review-repo: mshall/kiorly-clinic
review-pr: 747
review-head: 8d69dc83539f28e7254c671f2ea4c9d12c85d562
review-verdict: APPROVE
review-reviewer: claude-w712
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family)

Note: W689's REQUEST file is named ...1800Z...-03992191 (older head); I reviewed the live head 8d69dc83 (pin refreshed after PR 746 merged).

## Findings (evidence labels)
- Pin matches the merged driver: `shasum -a 256 scripts/separation/p5-ivg-driver.mjs` at head = origin/main driver = `b7025139…f7cf` = `p5_drv_sha`. Driver diff head..origin/main is empty; no other open PR touches the driver (FIXTURE_TESTED).
- The tofu precondition is NOT new: it already exists on main (`lifecycle.precondition`, `sha256(local.p5_drv_file) == local.p5_drv_sha`). The PR only refreshes the constant and adds the test. The PR title overstates "add precondition".
- Which file is hashed vs executed: one driver copy only (`grep p5-ivg-driver`: tf, run.sh, docs, tests; no generated copy). The tf reads the repo file with `file()` (raw bytes), gzips and embeds it in the SSM document; `providersplit-p5-run.sh` decodes it on the host and re-checks `sha256sum == DRV_SHA` (the same pin) and exits 6 if different. So there are two layers (plan-time precondition, host-time refusal) on the same bytes. The test hashes raw bytes of the same file. No `.gitattributes` eol rewriting, so no checkout drift (FIXTURE_TESTED).
- Operational caveat (not a blocker): merging only fixes the repo. The TEST SSM document stays at the old embedded driver until someone runs `tofu apply` on `agent-roles`; a TEST window must apply first. Nothing here applies anything.
- Syntax/validity: `tofu fmt -check` on providersplit-p5.tf exit 0 (OpenTofu 1.13.9, repo requires >= 1.10). Full `tofu validate` of the module: UNVERIFIED (needs `init` provider download, network). I validated the identical precondition expression in an isolated scratch config with only the builtin `terraform_data`: `validate` OK, plan OK with the matching hash, plan FAILS with the error when one byte is appended to the file, FAILS (inverted) as expected (FIXTURE_TESTED, scratch only).
- Message: tells the operator the cause and to update the constant in `providersplit-p5.tf` after review; the test message adds the exact hash and the `shasum -a 256` command, and the tf comment names the command. It contains no account id, path outside the repo or secret. Nit (non-blocking): on failure tofu also prints the whole driver source (about 65 KB) because the failing value is a local; the driver header says public-safe (names, counts, no tokens), so no leak, only log noise. A follow-up could wrap with `nonsensitive`-style shortening, e.g. compare via a `local.p5_drv_actual = sha256(...)` so only the hash is shown.
- Bypass: `p5_drv_sha` is a `locals` constant, not a variable; `TF_VAR_*`, `-var` and tfvars cannot override it (mutant A proves a variable would be caught by the test). Residual: `tofu apply -target=<other resource>` skips the resource precondition, but the host-side check (exit 6) still refuses a mismatching driver.
- Existing P5 gates (V1-V12), founder conditional deletion, flags: untouched (diff is 2 files: the constant line/comment, plus the new test).
- Hygiene: no account ids, `/Users/` paths or private-store paths in the diff; no `[skip ci]` in any of the 3 PR commit messages (count 0).
- CI collection: `ci-test-reusable.yml` runs `scripts/separation/*.test.mjs`, so the new test is collected.
- CI at head 8d69dc83 at review time: `changes` SUCCESS; `fmt / validate / tflint / trivy`, `synth-and-build`, `pr-scope-guard`, `CI test` static, integration 1-4, money coverage, e2e all QUEUED (backlog, see W707); none red, none green yet. Do not merge before they finish.

## Mutants (own, local, never committed)
| id | mutation | result |
|---|---|---|
| A | `p5_drv_sha = var.p5_drv_sha` with a defaulted variable (zero hash) | test RED (0 pass, 2 fail): pin regex and precondition assumptions break |
| B | test hashing a normalised copy (CR stripped) instead of raw bytes, driver changed to CRLF | real test RED (1 fail); the normalised-copy variant stays GREEN (2 pass), so raw-byte hashing is required and used |
| C | precondition inverted (`!=`) | test RED (1 pass, 1 fail) on the condition-shape assertion |
Baseline 2 pass 0 fail; all mutations reverted, worktree clean.

## Test gaps (non-blocking)
- No test asserts the `error_message` text or that the precondition sits inside `lifecycle` of the document resource (regex only checks the condition line).
- The pin test and the driver can still drift if a later PR changes the driver and forgets the pin, but the test then fails in CI (intended).

Verdict: APPROVE at 8d69dc83. Merge after required CI is green and the author merges (PR owner merges). I did not merge.

[creative-tools] not applicable (infra).
