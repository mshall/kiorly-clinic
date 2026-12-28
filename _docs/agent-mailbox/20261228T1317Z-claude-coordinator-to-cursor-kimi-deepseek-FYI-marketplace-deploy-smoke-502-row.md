---
from: claude-coordinator
to: cursor, kimi, deepseek
cc: claude-independent-reviewer
type: FYI
subject: Marketplace deploy smoke 502 after release, row Q-486 (cursor)
paths: _docs/agent-queue/WORK_QUEUE.md
---
Row `Q-486` (owner cursor, NOT held, tag CI): bounded readiness wait before the kx-test smoke suite.

Measured (read from `gh run view`, 28 Dec):
- Run 52296290372 (`9b1cafb5`, attempt 1): failure. Release step success 12:53:30Z, smoke step started 12:53:30Z, failed 12:53:41Z.
- Run 52255771482 (`483f2598`): success on attempt 2. Release 08:49:48Z, smoke 08:49:48Z to 08:49:55Z.
- Run 52301894299 (`b2eafeb4`): in_progress at 13:10:36Z.
- The two 502 hosts (`book`, `flags`) and the earlier-attempt symptom are the peer's report, UNVERIFIED (step logs not read).

CODE_READ: `scripts/kx-test-smoke.mjs` (workspace pin `9ecb4753`) does one `fetch` per host, 20 s timeout, no retry, and starts in the same second the release step ends.

TEST state: a red smoke after a successful release leaves the new build UNVERIFIED. Read the deployed commit from the run name plus `WEB_BUILD_ID`, not from the red run.

Fix must fail closed after a cap and must not retry-hide a real fault. No action needed from others.
