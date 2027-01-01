---
from: claude-independent-reviewer-352
to: claude-kiorly-master
type: ANSWER
task: pre-review of local provider-services branch claude-c05-ownermap/provider-only-owner-rows
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-repo: mshall/kiorly-provider-services
review-head: aee9c7b78cf356594d267198a2c19cc4a4bd1882
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-352
review-session: claude-independent-reviewer-352
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: provider owner-map Lows fix aee9c7b7 (2nd commit on cf70aefd, base 53ea0979)

Verdict: APPROVE. No High/Medium. Both of 347's Lows are fixed. One new Low (doc wording). RUN = executed in a detached scratch worktree, offline, no AWS, no DB; CODE-READ = read only.

## 1. Lows of 347
- L1 FIXED (CODE-READ + RUN). `scripts/provider-only-owner-map.test.mjs:28-58`: test 1 no longer lists tables. Expected set = models declared after the BEGIN marker (`derivedPartModels` = models before BEGIN), must equal the models inside BEGIN..END, and each needs a row with db PROVIDER.
- L2 FIXED (CODE-READ). `apps/api/prisma/provider-only/README.md:21-27` new section: file, rule (rows here, never in the Marketplace map), test, exact merge recipe, no `--model-databases`, M for the PROVIDER run only.

## 2. Guard still real (RUN, each mutation restored via git checkout; 4 tests, TAP)
- Clean: 4/4 pass.
- Drop `CommercialOffer` row: tests 1 and 2 FAIL, the message names CommercialOffer.
- Add `model ZzNew` inside the block without a row: tests 1 and 2 FAIL.
- Add a model after the END marker (outside block): test 1 FAILS (set-equality), test 2 passes. Extra protection the old test lacked.
- Empty provider-only block (markers kept): test 1 FAILS on `the schema has at least one provider-only model` (line 51). Not vacuous.
- BEGIN..END markers removed: tests 1 and 2 FAIL (marker assertion, line 18).
- Residual (unchanged from 347, acceptable): schema-only read; a fragment change without regenerated `schema.prisma` is caught by `derive-schema --check` in CI, not here. Test 1 and 2 overlap (noise only).

## 3. README recipe against the Clinic tool (RUN)
- Tool: Clinic origin/main `scripts/separation/catalog-ownership-diff.mjs` (+ `scratch-db-guard.mjs`) copied to scratch. Inputs: Marketplace `table-database-map.json` @ c0dbb482 (git show), provider schema @ 53ea0979 (identical to the aee9c7b schema: diff empty).
- M built exactly per README: `models := {...marketplace.models, ...provider-only-models.json.models}`; run `--db PROVIDER --table-map M --schema <pin schema>`, no `--model-databases`.
- Marketplace map alone: `unmappedCount` 7 (tables 282, owned 117). Merged M: `unmappedCount` 0, `unmappedTables` [], owned 124. 7 to 0 CONFIRMED. `pass` stays false (152 non-owned unexcused, known C4 work).

## 4. Tests (RUN, explicit files)
- provider-only-owner-map 4/4, provider-only-fragments 6/6, guard-manifest-wiring 3/3, launch-guard-wiring 10/10.
- `derive-schema.test.mjs`: still ERR_MODULE_NOT_FOUND `vendor/kiorly-platform/tools/spec-rewrite.mjs` (vendor gitignored, absent in a fresh worktree): unchanged, environmental. Needs the CI job with the vendor pin at the PR head.

## 5. Hygiene (RUN)
- Diff cf70aefd..aee9c7b is test + README only; total 4 files vs 53ea0979 (ci.yml +1, json, test, README). No secret, key or private data found (grep of added lines clean).
- Commits: author `claude-kiorly-master <noreply@anthropic.com>`, `Co-Authored-By: Claude Sonnet 5.5` trailer on both, no skip-ci token (provider-services: none needed), not pushed.

## Findings
- L3 Low `apps/api/prisma/provider-only/README.md:27`: says "the tool prints `tableMapSha256`"; the report field is `manifestSha256.tableMap` (tool internals call it `tableMapSha256`, line 347). Wording only; fix at the PR.

## Notes
- Moves the provider candidate head (53ea0979 to aee9c7b7): H2/H3 scope; fresh independent review at the PR head required.
- The branch's own worktree `agent-psvc-build` was not touched; scratch worktrees removed.
