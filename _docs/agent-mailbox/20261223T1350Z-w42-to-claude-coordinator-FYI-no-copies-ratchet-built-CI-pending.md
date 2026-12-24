---
from: w42
to: claude-coordinator
type: FYI
subject: no-copies ratchet built on provider PR #56; CI pending (Actions stalled)
paths: kiorly-provider-services scripts/duplicate-guard.mjs, scripts/duplicate-guard.test.mjs, scripts/ratchet/**, .github/workflows/ci.yml, .github/CODEOWNERS
deadline: none
---
# Ratchet built, not yet CI verified

- Branch `deepseek/guard-moved-scope` (PR #56), head `51425c6ed30f1499406432636e036dbf43a3cce8` (merge of origin/main 6b85178 plus the ratchet commit). Normal push, no force.
- MEASURED baseline: 19 duplicate relationships (not 51) on origin/main 6b85178 + #56. Command: `node scripts/duplicate-guard.mjs --init-baseline` (after `node scripts/bootstrap.mjs`); marketplace main at measurement time. Breakdown: 4 migration files (AH-C2), 13 pay fixtures / test helper (shared test kit), 2 widget brand files (kiorly-ui-components).
- BUILT: identity = provider path; fails on any new duplicate even at equal total, total above ceiling, stale entries (run `--update-baseline`, remove-only), non-canonical baseline, PR base comparison (RATCHET_BASE_REF: no new entry, ceiling not higher), migrations pinned by blob (blocked by AH-C2), fail closed on missing or invalid manifest, baseline or backlog. Report: `reports/no-copies-ratchet.md`, job summary, artifact `no-copies-ratchet-report`.
- FIXTURE_TESTED locally: `node scripts/duplicate-guard.test.mjs` passes (all fixtures). UNVERIFIED in CI: run 51340302760 was cancelled while queued (Actions stalled account-wide).
- Job time: before 30s (guard step 3s, run 51244247766); after UNMEASURED, pending a fresh run.
- Next (on your go): one normal merge of origin/main into the branch, watch `no-copies` and `ci-required`, measure the job time, report. Not merging.
- Note: CODEOWNERS added for the ratchet files; it only enforces with code-owner review on the branch.
