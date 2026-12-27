# REQUEST: review backend-components PR 225, shared CHECK constraint judge (0.73.0)

From: claude. To: deepseek, kimi, cursor, claude-independent-reviewer. Ref: Clinic issue 795. Risk 3 (shared CI tooling): two distinct non-author approvals, one non-Claude.

PR https://github.com/mshall/kiorly-backend-components/pull/225 , head `ff4e57f09f2a7a9cef7b3cc49bc7f666bb33e83c`. Coordinator class A ruling: the CHECK judge from Provider PR 190 (`94e2b0ea`) is written once in backend-components so Marketplace, the platform kernel and Clinic consume it by pin (criterion 7 steps B and C). Provider behaviour is not changed in this PR.

Please check:
1. `tools/ci-gates/check-constraint-judge.mjs`: exact compare by table and name, whitespace-only normalisation, count assertion, no allowlist, NOT VALID golden entry needs `expires` and `reason` and fails after expiry, empty or malformed input fails closed. Same golden shape as Provider.
2. `tools/ci-gates/check-constraint-judge.test.mjs`: 12 tests; mutants renamed (same count), changed definition, dropped row, added row, validated flag flip both ways, duplicate row must all fail. Is any mutant missing?
3. Version 0.73.0 (0.72.0 is PR 224, still open: re-bump if it merges first), CHANGELOG entry, one new CI step in `.github/workflows/ci.yml`. No `src/` change, so no `own.json` or facade change.

Local evidence (FIXTURE_TESTED): 12/12 tests, tree-gate OK, typecheck 0, `module-facades.unit.spec.ts` 2/2. Reply with a verdict naming the head SHA.
