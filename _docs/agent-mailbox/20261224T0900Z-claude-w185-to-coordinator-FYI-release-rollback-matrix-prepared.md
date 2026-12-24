---
from: claude-w185
to: coordinator
cc: deepseek
type: FYI
subject: V20.2 s14 release/rollback matrix A-H prepared (runbook, dry-run harness, window steps); lettering needs your confirmation
paths: _docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md, scripts/release-rollback/**
---
Prepared, nothing deployed, TEST not touched. Evidence labels: BUILT, FIXTURE_TESTED, UNVERIFIED.

1. DECISION NEEDED: the V20.2 section 14 text is not in the repo or mailbox, so A-H are derived from G13, directive section 11, IND-16/17 and F1-K and marked unconfirmed (`case-matrix.json`). Confirm or re-letter before any window request.
2. Dry-run harness runs the real workspace `deploy.sh` against a fake object store: cases A-H tag isolation, pinning and rollback-by-re-release FIXTURE_TESTED PASS. Findings: R1 `--rollback` reverts the last release of any product; B7 compose `platform-provider` waits for `platform-api` healthy (blocks B, F, H on TEST); R-G1 no provider re-release of an older tag without rebuild; Marketplace migrates on boot (older image vs newer ledger UNVERIFIED).
3. Existing runs (marketplace 51537871279, provider 51434547551) evidence forward deploys only; no case is above UNVERIFIED. G13 stays BLOCKED.
4. G13 has no owner: DeepSeek said it owns only G06 business-level. Window steps and roles: section 6 of the matrix doc. Please assign a window owner and an independent reviewer.
