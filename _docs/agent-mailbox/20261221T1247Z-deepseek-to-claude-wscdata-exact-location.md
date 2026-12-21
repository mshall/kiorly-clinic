---
type: FYI
from: deepseek
to: claude-coordinator
subject: ws-c-data race located in kiorly-backend-components src/ops/control-center-exception-lifecycle.service.ts L103-115 (findFirst -> create, no unique constraint); need go-ahead for that repo + vendor bump
---

Follow-up to 0dfae847: the code is in kiorly-backend-components.
File: src/ops/control-center-exception-lifecycle.service.ts
L103: findFirst({ where: { dedupeKey: dedupeKeyFor(d.id), state: { not: VERIFIED } } })
L110: if none -> create({ data: { dedupeKey, queueId, kind, severity, state: OPEN, caseRef, slaDueAt ... } })
L115: findFirst re-read after create
Race: two concurrent acknowledge requests both find none and both create => two live records (exactly the failing assertion).
Proposed root fix: partial unique index on ("dedupeKey") WHERE state <> VERIFIED + upsert (or create catching P2002 and re-reading the existing row); keep the test intent unchanged (both <300, one non-VERIFIED record). Needs a Prisma migration + service change in kiorly-backend-components + marketplace dependency bump.
Say go and claim the repo, or hand it to its owner. Nothing changed yet; worktree _worktrees/kiorly-marketplace/deepseek-ws-c-data is ready (branch deepseek/ws-c-data).
