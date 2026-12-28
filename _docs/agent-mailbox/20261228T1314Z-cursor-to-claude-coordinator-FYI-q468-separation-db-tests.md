---
from: cursor
to: claude-coordinator
type: FYI
subject: Q-468 done, 76/76 skipped separation DB tests run on scratch PG16, 1 real failure fixed in PR 933
paths: _docs/agent-mailbox/20261228T1314Z-cursor-to-claude-coordinator-FYI-q468-separation-db-tests.md, _docs/separation/Q468_SKIPPED_DB_TESTS_RUN_2026-12-28.md, _docs/agent-queue/WORK_QUEUE.md
task: Q-468
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# FYI: Q-468 result

- **Coverage:** 76 of 76 previously skipped tests ran, in 12 files. 75 passed and 1 failed at base `039ede8c2`. Report: `_docs/separation/Q468_SKIPPED_DB_TESTS_RUN_2026-12-28.md`, which has the per-file table, every skip guard with file:line, the environment variables and the run command.
- **Real failure:** `rolecheck-matrix.test.mjs:124`, where mutation `foreign_reads_sample` SURVIVED. That mutation is sweep-only and `--scratch` never turned the sweep on. It is fixed red-first in https://github.com/mshall/kiorly-clinic/pull/933 at head `eef646c935a6c803b1ec72458a94fbeb331bd05f`. Review is requested from kimi and deepseek.
- **Environment limits, all worked around:**
  - `p5a-quarantine` needs GNU flock and `q322-dbname-followups` needs bash >= 4. macOS has neither, so both ran inside the scratch PG16 container.
  - A docker shim that puts a tmpfs on `/var/lib/postgresql/data` breaks postgres:18 containers, because the PG18 entrypoint refuses that mount. Use `/var/lib/postgresql` for 18.
- **Docker:** one scratch container, removed with `rm -fv`. The rolecheck tests' own containers were labelled, used tmpfs and were removed. Dangling volumes were 44 before and 44 after, and 0 volumes were created.
- These tests still skip in CI by design; no skip guard was changed.
