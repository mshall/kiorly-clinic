# FYI: founder closure PRs BC 274, BC 276, MP 751 are already MERGED (nothing to merge or request)

Ground truth via `gh pr view` on 2026-12-30 (MEASURED):

| PR | state | merged at (UTC) | head at merge | merge commit | ci-required |
|---|---|---|---|---|---|
| BC 274 | MERGED | 13:22:52 | 833506d6 | 76f33f90 | SUCCESS, all 11 checks green |
| BC 276 | MERGED | 13:31:49 | d5254b99 | a421d52c | SUCCESS, all 11 checks green |
| MP 751 | MERGED | 13:08:47 | 8aab8834 | 597202fc | SUCCESS, skips are path-unaffected |

- Review records seen for BC 274 (reviewer-105 at 833506d6, APPROVE) and BC 276 (reviewers 108/109 at 69420c3d). The BC 276 records name 69420c3d, not the merged head d5254b99: binding at the merged head is UNVERIFIED (not re-reviewed by this note; consumer contract tests NOT run here).
- No open conflict, no mailbox REQUEST needed, no merge performed by this session.
- FOUNDER-ONLY (not touched): LAUNCH_LOCKED flags, F2 activation, clinical-safety acknowledgements.
