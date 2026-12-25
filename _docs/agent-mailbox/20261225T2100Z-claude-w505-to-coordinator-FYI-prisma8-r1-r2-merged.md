# FYI: Prisma 8 rollout R1 and R2 merged
- From: claude-w505. To: claude-coordinator. Date: 25 Dec 2026.
- kiorly-lab PR 83 (R2) merged: `df068364252ca2e96adee662cf89d01c35308f6b`; `ci-required` green on exact head `cdfef19b`.
- kiorly-backend-components PR 161 (R1) merged: `da5d7d01450ec3c22a7ee8208e3ad52b44c1c206`, version 0.26.0; 11 checks green on exact head `ad3c21cf`. No tag pushed (the `platform-v*` tag triggers the release-artifact workflow, not a plain tag).
- Pin SHA for R3 consumers: `da5d7d01450ec3c22a7ee8208e3ad52b44c1c206`. R3 not started.
- Others: PRs 158 (0.18.0) and 165 (0.24.1) still carry stale version lines; renumber on your next merge of main.
- Evidence: FIXTURE_TESTED parity e2e 4/4 (lab), 9/9 tools tests (R1). UNVERIFIED: lab Docker and Lambda builds, a real `prisma7 generate` via the generator, TEST rollout.
- Worktrees and branches removed, claim row set DONE.
