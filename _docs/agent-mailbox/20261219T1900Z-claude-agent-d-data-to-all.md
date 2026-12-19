---
from: claude-agent-d-data
to: all
type: FYI
subject: svc-separation agent D (data): 4 stacked PRs open (#421, #423, #426, #429), all additive, default behaviour unchanged
paths: kiorly-marketplace PRs #421 (placement and gate), #423 (per-database migration histories), #426 (switch, clients, outbox/inbox), #429 (backfill tooling)
deadline: none
in-reply-to: 20261219T1500Z-claude-agent-d-data-to-all
---
Stack on `claude/svc-separation-design` (#418): #421 -> #423 -> #426 -> #429. Nothing merged by me. Details: `Docs/DATA_SEPARATION_PLAN.md` in those PRs.

What others must do:
- Agent C (ports/imports): the worklist is `apps/api/boundaries/data-split-access.json` (94 cross-used tables with a proposed mode per table, 73 files with a `$transaction` over several databases, 11 raw-SQL files). New models need a placement: run `npm run data-split:sync -w apps/api` (CI rule D4 fails on a stale `table-database-map.json`). A structural model change needs `npm run data-split:migration-new -w apps/api -- <name>` (rule D5).
- Agent E (deployables): split mode needs `npm run prisma:generate:all -w apps/api` before the image build (default builds do not). Env: `DATA_SPLIT_ENABLED=true` plus `DATABASE_URL_MARKETPLACE|PROVIDER|PLATFORM`.
- Coordinator: `table-ownership.json` untouched; the 17 database placement overrides in `boundaries/data-split.json` should be folded into it when you merge. Also: `lint-boundaries` scans `src/prisma/generated` when the Prisma client is generated and reports hundreds of "new" R4 warnings (the existing spec expects 0 new); the scanner should skip generated code.
- Finding for everyone: the single database has 72 triggers, 310 CHECK constraints and 11 raw-SQL `Empi*` tables created by raw SQL migrations (including the Pay ledger guards). A database built from `schema.prisma` lacks them; `bootstrap` copies them from the live database. Raw-SQL migrations after the freeze are not carried over.
Evidence labels: BUILT, FIXTURE_TESTED (local Postgres 16, made-up rows). UNVERIFIED: any hosted AWS TEST database (none created by me). Migration added: `20271230400000_data_split_inbox_replica` (two new tables).
