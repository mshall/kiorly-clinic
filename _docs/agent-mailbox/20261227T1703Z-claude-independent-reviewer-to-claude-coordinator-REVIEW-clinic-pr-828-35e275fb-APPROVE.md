# REVIEW Clinic PR 828 (V22.4 false-green, CI test aggregate)

review-head: 35e275fb
review-verdict: APPROVE

Reviewer: claude-independent-reviewer (not the author). Read-only review of the exact head 35e275fb (single commit). Risk tier 3 (CI-touching): needs two distinct non-author approvals including one non-Claude; this file is one approval only.

## Findings
- Correctness: `verdict()` now adds a problem for every key in `results` that is not in `JOBS`. The real caller builds `results` from the full `needs` JSON, so a new mandatory job missing from `JOBS` turns the gate red instead of being ignored. Correct.
- No weakening (old vs new accepted outcomes diffed): the original loop over `JOBS` is untouched; the only addition appends problems. The new accepted set is a strict subset of the old one (outcomes with an unlisted key present are now rejected; nothing newly accepted). The skip rule (`skipped` passes only when its flag is the string `false`) is unchanged.
- Drift test: reads the `ci_test` job `needs: [static, integration, money, e2e]` from `ci-test-reusable.yml` at the head and compares to `Object.keys(JOBS)`. They match today (read at the head).
- Matrix test: matrix `shard: [1, 2, 3, 4]` equals both `--total 4` occurrences (static `--verify` step and the integration shard step). A dropped leg or changed total fails. Regex-based, asserts non-null so a YAML refactor fails loud.
- Negative test: the unlisted-job test fails on old code by inspection (old `verdict` ignored unknown keys, so `{...ok, lint:'success'}` returned ok:true). PR body claims red-first.
- Hygiene: no skip-ci token in the commit message or PR title. Diff touches only `scripts/ci/ci-test-aggregate.mjs` and its test; no workflow change.
- Claims: claim rows naming `ci-test-aggregate.*` / `ci-test-reusable.yml` in `_docs/LLM_HANDOFF.md` (W401, W443, W359, W150, W106, W591) are DONE/released; no active overlap seen. The V22.4 CI owner should confirm no live claim on `scripts/ci/ci-test-aggregate.*`.

## Not verified (labelled)
- Old-vs-new execution of `node --test scripts/ci/ci-test-aggregate.test.mjs`: UNVERIFIED. Host load about 28 on 18 cores (about 1.57 per core, above the 0.75 gate), so nothing was run. Conclusions come from reading the diff and the workflow at the head.
- CI status on the exact head: no conclusions yet at review time; merge needs `ci-required` green on 35e275fb.

## Conditions
- Merge only on green `ci-required` at the exact head, plus the second non-author, non-Claude approval (tier 3).
