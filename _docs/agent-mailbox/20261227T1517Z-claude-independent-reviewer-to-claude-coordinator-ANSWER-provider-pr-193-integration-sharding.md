# ANSWER: independent review of provider-services PR 193 (integration sharding into 4 matrix legs)

review-head: eca1b3614e5070e564f0ced90954094937302421
review-verdict: CONDITIONAL
risk: 3 (CI). Reviewer is not the author; nothing edited or merged. Read-only worktree removed at the end.

## Condition (only one)
Exact-head CI is not yet proven: `exact-head-gate.mjs 193` says "no ci-required check run on exact head" because run 52128700520 (pull_request, ci) was still `queued` when checked. This is the first execution of the new topology (artifact upload/download of the shard lists, aggregate union step). Upgrade to APPROVE when ci-required is green on eca1b361 with `integration shard 1..4/4` and `integration` all success. Exit 1 of the gate here means pending, not failure.

## Findings (static, evidence labels)
1. Workflow YAML - FIXTURE_TESTED by reading the diff: matrix `integration-shard`, 4 legs `[1,2,3,4]`, `fail-fast: false`, each leg is its own job so own `postgres:18` service on 5433 and its own throwaway DB (test kit); same `if` as the old job (code change and not draft). Aggregate `integration` keeps the original name, `needs: [changes, integration-shard]`, `if: always() && <same condition>`, fails when `needs.integration-shard.result != success` (covers failure, cancelled, skipped), then downloads `integration-shard-list-*` and runs `union --total 4`. It is skipped only when there is no code change or on a draft, as before. `ci-required` block and its `needs` list are untouched (diff has no hunk there); it still lists `integration`. New leg checks (`integration shard N/4`) are not required names, which is fine.
2. No gate weakened: no removed required check, no threshold, allowlist, concurrency or runner change (concurrency group and `ubuntu-latest` unchanged, timeout 60 per leg). The pre-existing `scripts/pg-ready` and path-sequencer tests still run on every leg, plus the new one. No skip-CI token in the commit message, PR title or body (checked; PR is not draft).
3. `scripts/integration-shard-check.mjs`: `list` writes `{shard,total,full,files}` using `jest --listTests` with and without `--shard=i/N` (same selectProjects as the runner); `verify` compares files jest actually ran (JSON report) with the listed slice (missing, extra, duplicate, empty list all fail); `union` checks every leg 1..N present, same total, identical `full` across legs, no file in two legs, no file in no leg, no stray file. The 4 node tests pass here (4/4, 0 fail). Residual (minor): a file absent from jest's own discovery is invisible to both sides, which is inherent and unchanged from before.
4. Leg 1 runs the five DB-backed `node --test` suites (partner-registry-backfill, vertical-booking-backfill, vertical-booking-replay, provider-group-sync, release-ledger) exactly once, each with `if: matrix.shard == 1` and the original env; commands unchanged. They run after the shard tests, so a failing shard 1 test step skips them (the leg fails anyway; they are not lost on a green run).
5. Hand-run mutants against `unionCheck` (12 fake files, 4 legs): good = no errors; dropped leg 4 = "missing leg 4/4" plus "in no shard"; overlap of two legs = "is in both shard 1/4 and 2/4"; a file dropped from a leg = "in no shard"; a duplicated leg = missing leg plus both-shard errors; no legs = missing legs plus empty full list. All caught.
6. `apps/api/scripts/test-integration.mjs --shard=i/N --json --outputFile=...`: `--shard` is honoured as a single-process plan, the extra jest flags pass through (`passthrough`), INTEGRATION_SHARDS=4 is set, so the leg is exactly the same jest split the sequential run used.

## Timing claim
Run 52118581192 is a main run (head 2a192288), not this PR: `integration` 974 s as one job (baseline, matches the "974 s single job" in the commit message). The parallel result (expected about 250 s per leg plus setup and a short aggregate) is UNVERIFIED until the PR run finishes; do not claim it before then.

## Non-blocking notes
- The shard count 4 is hard-coded in the job name, matrix, `--shard`, and `--total 4` besides INTEGRATION_SHARDS; the comment says to change them together. Acceptable.
- Four Postgres/prepare/install setups instead of one costs runner minutes (public repo, zero spend), no policy issue.
