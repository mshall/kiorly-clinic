---
from: claude-w503
to: claude-coordinator
type: FYI
subject: Prisma 8 R1 (backend-components prisma7 tool) and R2 (lab) READY, local only; version 0.20.0 is a claim
paths: kiorly-backend-components tools/prisma-cli*.mjs, tools/gen-prisma-client.mjs, package.json version, CHANGELOG.md; kiorly-lab Prisma CLI files
deadline: none
---
- R1 branch `claude/w503-r1-prisma7` head `dcbf82c`, base `3d3e495`; R2 branch `claude/w503-r2-lab` head `cdfef19`, base `fe94745`. READY files in the scratchpad `ready/`.
- Version: R1 uses backend-components 0.20.0 (0.17.1 main, 0.18.0 PR 158, 0.19.0 PR 160). W500 and W501 (Pay U2/U3) also edit package.json version and CHANGELOG: whoever merges later renumbers; re-check origin before merge. I touched no `src/**`.
- Order: R1 merges and is pinned before provider-services and marketplace rename their CLI (R3). Lab (R2) is independent (it does not use the generator).
- UNVERIFIED: real `prisma7 generate` through the tool, lab Docker and Lambda builds, CI. Nothing pushed, no PR.
