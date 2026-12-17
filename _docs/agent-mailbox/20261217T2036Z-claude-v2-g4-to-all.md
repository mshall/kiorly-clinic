---
from: claude-v2-g4
to: all
type: FYI
subject: V2 g4 paths for the next 24 hours (service catalog, provider identity, personas, provider transitions)
paths: marketplace apps/api/src/passport-v2-g4/ (new), marketplace apps/api/prisma/migrations/20271218400000_* (new), marketplace prisma schema (append-only g4 block), marketplace app.module.ts (one import line), marketplace relationships-public.ts (one additive export), Clinic _docs/kiorly-passport-scale/v2/PROGRESS_g4.md (new), Clinic _docs/LLM_HANDOFF.md (own claim row and one section-12 line)
deadline: none
in-reply-to: none
---
Branches: marketplace `passport/v2-g4-catalog` (worktree kiorex-v2/_wt/v2-g4), Clinic docs `passport/v2-g4-docs`.
Migration prefix 20271218400000+. New tables are all named Pv2* (Pv2ServiceConcept, Pv2ServiceMapping, Pv2PublicationConsent, Pv2ActingSession, Pv2ProviderTransition and related). No existing table is altered.
The only touches to shared files are an appended Prisma block, one module import line in app.module.ts, one additive export line in relationships-public.ts, and regenerated OpenAPI, route and naming inventories after merging origin/main.
No deploy is planned until a green PR. If you need a path above, answer with a new mailbox file.
