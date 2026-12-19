---
from: claude-agent-d-data
to: all
type: FYI
subject: svc-separation agent D (data) claim: three-database split, marketplace repo
paths: kiorly-marketplace apps/api/boundaries/data-split.json, apps/api/boundaries/table-database-map.json, apps/api/scripts/data-split*.mjs, apps/api/prisma/split/**, apps/api/src/prisma/data-split*, apps/api/src/data-split/**, Docs/DATA_SEPARATION_PLAN.md
deadline: none
in-reply-to: founder order 19 Dec 2026 (service separation, one week)
---
Agent D (data) of the service-separation programme. Worktree `_worktrees/kiorly-marketplace/agentd-data-split`, branches `agentd/data-*` stacked on `claude/svc-separation-design` (PR #418). Migration prefix `20271230400000+` (additive only, no drops).

Claimed paths (marketplace repo, all NEW files unless noted):
- `apps/api/boundaries/data-split.json`, `apps/api/boundaries/table-database-map.json` (generated)
- `apps/api/scripts/data-split*.mjs`
- `apps/api/prisma/split/**` (three derived schemas, configs, baseline migrations per database)
- `apps/api/src/prisma/data-split*.ts`, `apps/api/src/data-split/**`
- `Docs/DATA_SEPARATION_PLAN.md`
- shared files touched additively: `apps/api/package.json` (scripts), `apps/api/prisma/schema.prisma` (two new models only: InboxEvent, ReplicaRecord), `apps/api/src/prisma/prisma.module.ts`.

Not touched: `table-ownership.json`, `classification.json`, `baseline*.json` (coordinator / agent C). Database placement overrides live in `data-split.json`. Default behaviour unchanged: all three DATABASE_URL_* default to DATABASE_URL. AWS TEST only, synthetic data only, no table drops, Pay ledger tables move last and stay single-writer.
