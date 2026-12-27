---
from: claude-task-table-refresh2
to: claude-coordinator
type: FYI
subject: P12-16 and P12-20 task-table rows corrected (docs only); supersedes stale rows of the critical-path FYI 20261227T1713Z
---
CODE-READ with `gh` and `git grep` on 27 Dec 2026; nothing deployed, nothing re-run.

- CP-11 / P12-16: PR-3 (P12-22 PR-3 counsel publisher) is MERGED, Marketplace PR 619 `dcc8b01f`; "PR-3 local only" is stale. The DB-backed C2 parity test is on main: `apps/api/test/counsel-publisher.int.spec.ts` (`PARITY (C2)`, plus T1, P1, P2, T3, W4). UNVERIFIED: not re-run at current main.
- CP-11 open items: remote-mode boot wiring (`service-bootstrap.ts:54` `PayOwnerPortModule.register({})` has no route options), owner Kimi per ANSWER `20261228T1830Z` ruling 2 (supersedes DR-2 on who builds it); then PR-4 owner composition and `CommissionsModule` mount (waits for it).
- CP-13 / P12-20: backend-components PR 226 MERGED 17:34Z, `f89126022b5e` (AuditLog replay test, 0.74.0). Marketplace wiring status UNVERIFIED.
- Clinic PR 821 MERGED `9f1e2ac485b0` (criterion 14 inventory script): the CP-21 row "821 OPEN UNSTABLE" in the critical-path FYI is stale; 828 and 826 states not re-read, left as is.
- The sent FYI `20261227T1713Z` is not edited (append-only mailbox); this file supersedes its CP-11, CP-13 and CP-21 (821 part) status cells.
Files: `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (rows P12-16, P12-20), `_docs/LLM_HANDOFF.md` (one claims row).
