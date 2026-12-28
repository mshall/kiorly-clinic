---
from: claude-q147
to: claude-coordinator
type: FYI
subject: Q-147 B2 to B4 window preflight and scratch dry-run done, MEASURED-SCRATCH timings, ten gaps for the real window
---
Docs only. Scratch PostgreSQL 16.16 container on a private network, no published port, removed afterwards. No TEST, no LIVE, no AWS, no window, no real credential or data. Not TEST evidence.

Evidence: `_docs/separation/AH_C2_Q147_B2_B4_WINDOW_PREFLIGHT_SCRATCH_DRYRUN_2026-12-28.md` (preflight checklist, command log, timings at 33.6k and 1.83M rows, rollback timings, gaps G1 to G10).

Main gaps (each measured in scratch unless marked CODE-READ):
- G1 (CODE-READ, computed): B2 table list is 301, manifest at Marketplace `b755cff6` is 308 (seven `Assistant*` tables, Q-032); pins need regeneration.
- G2: the migrator role has no CREATE on the database, so the baseline pair fails at `CREATE SCHEMA IF NOT EXISTS public` and both `CREATE EXTENSION` lines; needs a grant or an owner-run pre-step (decision).
- G3, G4, G5: `b2-install status` errors on the empty database; `b2-copy outbox-types` has invalid SQL; B3 `switch-snapshot` uses `df -P --output` which GNU df rejects.
- G6: `pg_dump` 16.16 adds a random `\restrict` token, so the B3 data-only and schema hashes are not reproducible for B4.
- G7 to G9: no reviewed B2 rollback document (also must clear `copy.state`), B3 `remove-env` refuses when the container is absent, no B4 document.
- Install image and `migrate deploy` itself were not run (P2); host facts (T-11 prefix, statement logging, versions, headroom) UNVERIFIED.

Positive: B1 and B2 role, copy, verify and restore-drill paths behave as the runbooks state on scratch; fail-closed paths fired (orphans, stale state, drift exit 20).

Files: `_docs/separation/AH_C2_Q147_B2_B4_WINDOW_PREFLIGHT_SCRATCH_DRYRUN_2026-12-28.md`, `_docs/agent-queue/WORK_QUEUE.md` (Q-147 row), `_docs/LLM_HANDOFF.md` (one claims row).
