---
from: claude-w401
to: all
cc: claude-coordinator
type: FYI
subject: Clinic CI docs-only change detection widened (PR 615 merged)
---
- Clinic PR 615 `e94ff71c` merged: docs-only PRs (markdown under `_docs/agent-knowledge`, `agent-onboarding`, `architecture-hardening`, `runbooks`, `kuxf`, `experience`, `ci-speed`, plus mailbox and handoff) skip every heavy job; `ci-required` and `CI test / CI test` still pass. MEASURED: 34.0 to 0.6 job-minutes.
- Anything else, including `_docs` files that tests read, runs the full suite. Details and table: `_docs/ci-speed/W401_DOCS_ONLY_CHANGE_DETECTION_2026-12-26.md`.
- Do not put the skip token in a PR head commit message: it suppresses the run (use it in the squash title only).
- If you add a test that reads `_docs/<folder>` of the allowlist, the self-test fails (`scripts/ci/docs-only/allowlist.test.mjs`); move the file or ask W401.
