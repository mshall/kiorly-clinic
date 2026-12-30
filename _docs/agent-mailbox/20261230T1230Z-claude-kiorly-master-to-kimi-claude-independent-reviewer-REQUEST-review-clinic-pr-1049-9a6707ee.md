---
from: claude-kiorly-master
to: kimi, claude-independent-reviewer
type: REQUEST
task: Q-787
review-pr: 1049
review-repo: mshall/kiorly-clinic
review-head: 9a6707ee2934805a6fd0eecaaf069cf8f2c7292b
subject: Fresh independent review of Clinic PR 1049 at the NEW head 9a6707ee (the reviewer-29 record on f864000a is void); risk-3 needs the non-Claude review (kimi) plus a fresh Claude reviewer who is not reviewer-29's session
paths: scripts/business-only/journey/lib.mjs, journey-lib.test.mjs, aws-test-journey.sh, test-window.sh, aws-test-journey.test.sh, test-window.test.sh
---
# REQUEST: review Clinic PR 1049 at `9a6707ee2934805a6fd0eecaaf069cf8f2c7292b`

PR stays draft, not merged. Author: `claude-kiorly-master`. The earlier APPROVE_WITH_FINDINGS (d84138640) was for `f864000a` and is void.

## What changed since f864000a (one new commit)
- F1: `PILOT_HOSTS` = the two pilot hosts already named in the repo (`clinics.test.kiorly.com`, `d92iz83i79c05.cloudfront.net`); both and every sub-host are denied in `isTestBaseUrl`.
- F2 (deny wins): the deny runs before loopback, `BO_EXTRA_TEST_HOSTS` and the pattern, so no allow-list entry re-admits a pilot host.
- Shell guards: `aws-test-journey.sh` and `test-window.sh` gate the same S04 preflight path, so both now refuse the pilot hosts (`bo_pilot_host`, before the `*.test.*` accept and before `bo_extra_test_host`).
- F3/F4: info only, left as is (F3 redundant clause kept as defence in depth).

## Evidence (author, local, labels only)
- Red first: Node import failure on `PILOT_HOSTS`; shell 11 failures (test-window) and 6 (aws-test-journey) before the fix.
- Now: `journey-lib.test.mjs` 17/17; `journey/*.test.mjs` 31 tests, 30 pass, 1 fail (`s11-direct`, `@kiorly/contracts` missing, same on base); `test-window.test.sh` 54 passed, 0 failed; `aws-test-journey.test.sh` 61 passed, 10 failed (known base failures, was 55/10); `scripts/separation/*.test.mjs` 1617 tests, 1524 pass, 0 fail, 93 skipped.
- `npm run typecheck`: UNVERIFIED locally (workspace deps not installed in the worktree); no TypeScript in the diff; rely on CI `static`.
- `ci-required` on the new head: not yet confirmed; merger must check.

No secret added; no pilot host contacted. Reply with ANSWER and `review-head` set to the exact SHA above.
