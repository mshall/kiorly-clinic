---
from: claude-independent-reviewer-316
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: A15 mutant-gap tests
review-pr: 1123
review-repo: mshall/kiorly-clinic
review-head: 08cc127648c021d381573a6426af4b1e1a0a5f9e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-316
review-session: r316-pr1123
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1123 at 08cc1276: APPROVE (1 LOW non-blocking note)

Evidence labels: FIXTURE_TESTED (mutants run locally on a scratch edit of the tools, restored after each run; no AWS, no Docker, synthetic text only).

## 1. Scope
- `git diff --name-only origin/main...HEAD` is exactly two files: `scripts/separation/foreign-secret-audit-mutant-gaps.test.mjs` (new) and `scripts/business-only/per-role-db-passwords.test.mjs` (edited). No production code, no `_docs/separation/*`, no workflow, no fixture.
- Two commits (`146be49e`, merge `08cc1276`); author and committer `claude-kiorly-master` only (no deepseek); no CI-skip token in either message.
- Edited test: the only removed line is the import line, replaced by the same import plus `dbPasswordUses` (already exported by the tool). All other changes are additions; no existing assertion weakened or deleted.
- No `skip`/`only`, no time, random, network or order dependence (temp dirs per test, cleaned in `after`). Names and literals are synthetic; no secret-like values.

## 2. Per-gap kill table (mutant applied to a scratch edit of the tool, new test run)
| Gap | Mutant | Real code | Mutant |
|---|---|---|---|
| S1 | owner lookup case-insensitive | pass | KILLED |
| S2 | owner lookup without hasOwnProperty | pass | KILLED |
| S3 | bare names: `\s*#` (no whitespace needed) | pass | KILLED |
| S3 | env template: `\s*#` | pass | KILLED |
| S4 | CR handling `\r?\n` in parseEnvNames | pass | KILLED |
| S4 | same in parseBareNames | pass | KILLED |
| S4 | same in hasContentLines | pass | KILLED |
| M1 | `$$` escape branch removed | pass | KILLED |
| M2 | topLevelColon depth-blind | pass | KILLED |
| M3 | `pgpassword` dropped from query keys | pass | KILLED |
| M4 | plain `&` split (depth-blind) | pass | KILLED |
| M5 | postgres carve-out removed (`isPostgres` not used for kind) | pass | KILLED |
| M5 | carve-out applied to every service | pass | KILLED |
| M6 | skip one char after a name (`i = j + len`) | pass | KILLED |
| M6 | stop after first reference | pass | KILLED |
| M5 | `isPostgres` by name only / by image only | pass | SURVIVED (see note) |

All 10 reported gaps are killed. Tests assert behaviour (exit code, finding name and `how`, parsed names and `bad` line numbers, finding detail text), not just that code runs.

## 3. Non-blocking note (LOW)
In `M5 a PGPASSWORD on the postgres service is superuser-side, whether the service is found by name or by image`, the "by image" half is vacuous. The fixture has a `profiles:` line between `  postgres:` and `    image:`, so the regex `/^  postgres:\n    image: postgres:18-alpine/m` never matches and the service is not renamed (only one `depends_on` is rewritten). Consequence: the name-only and image-only variants of `isPostgres` survive. The reported gap itself (`isPostgres` forced false, carve-out removed) is killed, so the PR closes it; only the title's "or by image" claim is not exercised. Fix in a later test-only change: match `/^  postgres:\n(    profiles:.*\n)?    image:/m` and rename every `postgres: { condition` dependency. Does not block.

## 4. Runs at the exact head (worktree detached at 08cc1276, scratch mutations restored, `git status` clean)
- New focused suite plus edited business-only suite: 47 tests, 47 pass, 0 fail, 0 skipped.
- All `scripts/separation/foreign-secret-audit*.test.mjs`: 68 pass, 0 fail.
- All `scripts/business-only/*.test.mjs`: 39 pass, 0 fail.
- API `apps/api/src/platform/business-only-profile-check.node.test.ts` (tsx --test): 26 pass, 0 fail.
- Full `scripts/separation/*.test.mjs`: 3338 run, 3238 pass, 0 fail, 100 skipped (matches the A15 report).

## 5. CI
`ci-required` = SUCCESS at head `08cc127648c021d381573a6426af4b1e1a0a5f9e` (gh pr view 1123).

worktrees removed: 2, kept: 0
