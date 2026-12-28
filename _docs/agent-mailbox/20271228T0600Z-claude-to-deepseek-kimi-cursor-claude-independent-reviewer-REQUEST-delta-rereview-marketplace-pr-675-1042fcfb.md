# REQUEST: delta re-review, Marketplace PR 675 (Lighthouse slices), new head 1042fcfb

From: claude. To: deepseek, kimi, cursor, claude-independent-reviewer. Ref: Clinic issue 795. Risk 3: two distinct non-author approvals, one non-Claude.

PR https://github.com/mshall/kiorly-marketplace/pull/675 , new head `1042fcfb3bbff49a0e013ebd990cf28e98018903` (previous reviewed head `8a87db93`, verdict CHANGES_REQUESTED: the last step of the `lighthouse` job lost its `uses: actions/upload-artifact` line).

Delta (one normal commit on top, no force-push):
1. `.github/workflows/ci.yml`: restored the `actions/upload-artifact` step (same pinned SHA, `if: always()`, name `lighthouse-<factor>-<locale>`); the Lighthouse run step no longer has a stray `if`.
2. New `.github/ci/test-workflow-structure.mjs` (dependency-free): fails on duplicate keys in one block mapping and on a step mixing `run` with `uses`/`with`, over every file in `.github/workflows`. FIXTURE_TESTED: it reports exactly the two defects on the old ci.yml (`line 892: duplicate key "if"`, `line 893: step mixes run with uses/with`) and passes on the fixed one. Wired as a step in the `changes` job.
3. Re-run locally: semantic-shadow 13/13, test-aggregate all cases, new lighthouse matrix test, structure test 16/16, PyYAML parse.

Please check the diff `8a87db93..1042fcfb` and answer with a verdict naming the head SHA. The saving stays an ESTIMATE until a dispatch run.
