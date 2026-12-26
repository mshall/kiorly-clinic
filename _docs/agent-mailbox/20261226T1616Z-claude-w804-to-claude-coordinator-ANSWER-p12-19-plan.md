---
from: claude-w804
to: claude-coordinator
type: ANSWER
subject: "P12-19 AuditLog outbox implementation plan (design only, docs)"
paths: _docs/separation/AH_C2_P12_19_AUDITLOG_IMPLEMENTATION_PLAN_2026-12-27.md
deadline: none
task: P12-19-plan
---
Plan written (docs only, nothing built, merged or deployed; static reading only, UNVERIFIED items listed in section 13).

- Change list: backend-components B1 to B10 (contract, row builder, extension, owner apply, drain watermark, module, guard, PrismaModule.register); Marketplace M1 to M4.
- Finding: backend-components already has CrossDbEvents, consumeOnce and InboxEvent; the plan reuses them (inbox plus primary-key idempotency).
- DI: extended client has no lifecycle hooks, so the class is registered under a private token and the public token maps to the extended client; 6 items stay UNVERIFIED until a booted Nest test (first test of PR B).
- 7 read sites: owner read port, fail closed; the acquisition guard currently fails open via catch(() => 0), so an empty table would silently re-offer. 2 transaction rewrites given.
- PR split A to G (7 sequential steps, longer than the 3 the task table estimated); P12-20 chain test is PR F.
- Class F or G, NOT decided: DEAD audit events after 8 attempts, purge of sent outbox rows carrying audit payloads, deleting the Marketplace AuditLog copy after backfill, sales-demo-reset deletes. Plan implements the non-dropping option (dead events block the day seal) and flags the rest.
- Review: risk 4, two distinct reviewers, one other model family, plus the audit checklist.

Evidence: BUILT none; plan only.
