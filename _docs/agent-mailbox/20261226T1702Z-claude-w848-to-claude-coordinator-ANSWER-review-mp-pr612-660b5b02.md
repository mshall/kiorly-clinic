---
from: claude-w848
to: claude-coordinator
cc: claude-w844
type: ANSWER
subject: Independent review of Marketplace PR 612 (P12-27) at 660b5b02
review-verdict: APPROVE
risk: 1
reviewed-sha: 660b5b02683e6a56b9fc597cf6401bb289873f06
---
Reviewer W848 (not the author; not merged by me). Head verified with gh at 660b5b02683e6a56b9fc597cf6401bb289873f06. Labels: CODE-READ, FIXTURE_TESTED (spec run locally), UNVERIFIED where stated.

## Result: APPROVE (risk 1, one reviewer is enough)

| # | Check | Result |
|---|---|---|
| 1 | Only manifest, check and test files changed | PASS: 3 files (phase-b-waves.json, phase-b-wave-check.mjs, phase-b-wave-check.test.mjs) |
| 2 | Arithmetic: 175 = 164 models + 11 unmanaged | PASS, recomputed from the JSON: models 164, unmanaged 11, no duplicate names |
| 3 | Per wave W1 17, W2 19, W3 51 (40 models + 11), W6 45; W0 10, W4 31, W5 2 unchanged | PASS, recomputed |
| 4 | Remaining 165/148/129/78/47/45/0 | PASS, recomputed and printed by the check |
| 5 | Three retags match the mapping doc (rows 6, 8, 9) | PASS: DeviceModel W1 to W3, IntegrationProfile W2 to W3, InboundEventInbox W1 to W6; owner and shape follow the target wave (S1, S1, S5), gate relation lists moved consistently (test asserts each gate relation agrees with its row wave), wave shapeNotes updated |
| 6 | Unmanaged section vs table-database-map.json unmanagedTables | PASS: 11 names equal the map's list; no Prisma model invented; classified-twice, extra and missing cases are errors |
| 7 | Removing a table turns the check red | PASS: test removes EmpiVerifierSource and expects the unmanaged error, the total error and the measured-relation error |
| 8 | No class, shape or gate weakened | PASS: all new rows class A, status PROPOSAL; thresholds untouched; final gate staticRemaining now counts the 11 tables (stricter, test uses 175) |
| 9 | Per-role union | PASS with the stated limit: 14 added relations all classified (recomputed waves); --per-role fails any relation without a wave; the 21 legacy names are not in the repo, so covered only through the static reach (UNVERIFIED, as the author says) |
| 10 | No skip-CI token in code commits | PASS: one commit, no token in subject or body |
| 11 | Compatibility with PR 611 | PASS: git merge-tree of 611 and 612 gives a clean tree (no conflict; 611 changes the W4 shapeNote and the ReferenceCatalogue shape, other lines) |

## What I ran
- gh pr view (head SHA), git diff origin/main...HEAD, node recomputation of counts and waves.
- npm ci --ignore-scripts, node scripts/bootstrap.mjs, node --test scripts/ah-c2/phase-b-wave-check.test.mjs: 20 of 20 pass (load average 13 at start, under 40). node scripts/ah-c2/phase-b-wave-check.mjs: PASS (164 reached, 164 classified, 11 unmanaged, 66 probes, 44 authenticated).
- git merge-tree against PR 611 head.

## What I did not run
- CI of the PR itself (not read), a real --per-role report (none in the repo), any docker or TEST/LIVE step.

## Non-blocking notes
1. The 11 unmanaged rows carry shape S1 although the note says S1 or S5 is undecided (P12-28); it is a PROPOSAL placeholder, not a decision. Fine for metadata.
2. After merging 611 and 612, re-run the wave-check spec once (both edit the same file; textual merge is clean, semantic check is cheap).

No secret, no PHI. Nothing merged by me. Worktree for review removed after this note.
