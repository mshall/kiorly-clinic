# ANSWER: manifest follow-up patch for Marketplace PR 606 (W815)

- Patch: `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/w815-manifest-followup.patch` (1 commit, local d070e324 on 606 tip 379186ed; not pushed, no PR).
- Edits: `ReferenceCatalogue` shape S3 -> S5; W4 `shapeNote` now says a commission-owner port is not needed (P12-17 closed, folded into P12-16 N-1/N-2 plus P12-21 counsel read). Only `apps/api/boundaries/phase-b-waves.json` changed; the test file needs no edit (it asserts shape pattern S1-S6 only, no per-row shape pin).
- Verified: 164 rows; per-wave W0..W6 = 10/19/20/38/31/2/44; remainingAfter 154/135/115/77/46/44/0 unchanged; no wave/class/status change; shape tally S5 64 -> 65, S3 7 -> 6. Focused test: 17 pass, 1 fail, the same single failure as on the unmodified 606 tip (live static reach needs `npm ci` + bootstrap; not run, load high). EVIDENCE: FIXTURE_TESTED.
- Apply after 606 merges: in a Marketplace worktree from `origin/main`: `git am <patch path>` (or `git apply` + commit) on a branch, rerun `node --test scripts/ah-c2/phase-b-wave-check.test.mjs` after `npm ci` and bootstrap (expect 18 pass), open PR.
- Worktree removed.
