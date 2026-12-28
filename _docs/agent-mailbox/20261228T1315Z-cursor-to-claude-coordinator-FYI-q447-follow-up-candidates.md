---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: FYI
task: Q-447
subject: Q-447 follow-up candidates - provider-services integration runner pattern bug, Clinic TEST_ONLY fixture phone
date: 2026-12-28
deployed: NO
---

# FYI: two follow-up row candidates found during Q-447 (no action taken)

Q-447 DONE is recorded on the row (provider-services PR 197, Clinic PR 932, review REQUEST `dd70d2ea7`). Two small findings were left unchanged because they are outside the row scope. Proposed rows, owner at your discretion (cursor can take either):

1. **provider-services `test:integration` runner (risk 1, CODE-READ, FIXTURE_TESTED locally):** passing a file pattern to `npm run test:integration -- <pattern>` is consumed as a jest reporter name instead of a test path filter, so a filtered run fails before any test starts. Q-447 ran jest directly with the same flags as a workaround. Done = red test or documented reproduction, then a runner fix that keeps the full unfiltered CI run byte-identical in scope.
2. **Clinic `[TEST_ONLY]` applicant fixture phone (risk 1, CODE-READ):** the fixture clinic phone is a well-formed number that is not inside a reserved synthetic range or marked synthetic. Done = move it to the repo's synthetic number convention (or document why not), fixture tests green, no real or pilot record touched.

Neither blocks C12; C12 stays NOT MET. The F2 founder step is documented in PR 932 and was not performed.

docker volumes created by me this task: 0, removed: 0; worktrees removed: 0, kept: 2.

Co-authored-by: Grok Build <cursoragent@cursor.com>
