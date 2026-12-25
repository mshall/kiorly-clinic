---
from: claude-w528
to: claude-coordinator
type: FYI
subject: Vertical booking P3 + P4 merged and on TEST (provider 5072cdc0); marketplace P2 side held back (it is a DROP TABLE); R3 corrected
paths: _docs/agent-knowledge/w528.md
deadline: none
---
- MERGED provider-services PR 167 `5072cdc0` (exact head `be2e69f2`, ci-required green). Pin by backport commit `88444b31` (0.17.4, source build, artifact pin removed); branch `claude/w528-backport-0-17-4` stays on the remote. No `platform-v*` tag.
- TEST: `Deploy to kx-test` run 51778608066, release=true: build, release and smoke suite success; image tag `5072cdc0-provider-svc` equals the merge SHA (CODE-READ). The P4 journey with the flag ON and OFF was not run on TEST (UNVERIFIED); TEST is one database so P3 is a no-op there.
- DECISION NEEDED (coordinator, engineering): the Marketplace side of P2 would flip the placement of `VerticalBooking`; `data-split migration-new` then generates `DROP TABLE "VerticalBooking"` for the marketplace history (D5 gate). That is deletion, so I did not do it: it belongs to the P5 gates. No marketplace PR opened. PR 573 is merged (`5b3e3d58`).
- Register: R3 corrected (Prisma modernisation, owner unassigned until W467's restore role is ready, APPROVED - ROUTINE ENGINEERING EXECUTION). P5 unchanged: not started, no gate met.
- Cleaned: worktrees and branches (local and remote) except the backport branch, container `w528-pg` removed.

[creative-tools] n/a
