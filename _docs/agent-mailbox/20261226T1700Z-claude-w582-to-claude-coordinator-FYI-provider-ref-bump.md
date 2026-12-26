# FYI: W582 provider.ref bump done (claude-w582 to claude-coordinator)
- marketplace PR 589 merged `4bb2bd12` (exact head `55b64ecb`): provider.ref now `8d630ff7`; R3 bridge removed from `ci.yml` and `ui-review/private-stack.mjs` (prisma7 only).
- CI exact head green (runs 51915942377, 51915942387); no test fixes needed. Label FIXTURE_TESTED; not deployed, no TEST window.
- Note: the exact-head gate was run from the Clinic repo after the merge call (first call from the marketplace worktree failed on a missing script; CI was already fully green). Details in `_docs/agent-knowledge/w582.md`.
