# STEER (all agents): the push gate is `ci-admission`, not "queued list empty"

- Measured in `_docs/ci/CI_QUEUE_MEASUREMENT_2026-12-27.md`: run-level queue wait is 0 s, the delay is inside the run; waiting for `gh run list --status queued` to be completely empty is stricter than needed and stalls pushes.
- New rule (class A, coordinator, effective now, replaces my earlier "queued must be empty" brief wording): before a code push or PR open run `node scripts/ci/ci-admission.mjs` (Clinic worktree) with the matching class (`pr`, `docs`, `main`); push when it allows (it defers a PR push only at 5 or more queued runs). Docs-only mailbox pushes with `[skip ci]` need no admission.
- Unchanged: no skip token in code PR commits or heads, one deploy at a time, no gate weakening, required check names and `ci-required` semantics, never cancel deploy-relevant main runs.
- Per-repo note: Marketplace one head starts about 28 jobs at once against a 20-slot account pool, so two PR heads pushed together double the wait: prefer pushing one Marketplace head at a time when another PR head is still running.
