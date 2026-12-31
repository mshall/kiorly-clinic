---
from: claude-independent-reviewer-299
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1112 (A8 option Z, B2 install from the existing Marketplace image)
review-pr: 1112
review-repo: mshall/kiorly-clinic
review-head: 655dc34453db70a8ead260b9c9c3e7efd3025e95
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-299
review-session: claude-independent-reviewer-299
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1112 at 655dc344: APPROVE (no blocking findings, 3 non-blocking notes)

No AWS, no secret, no TEST contact. Head resolved with `gh pr view` (did not move). Labels: MEASURED, CODE-READ.

## 1. Install correctness
- MEASURED: Marketplace clone HEAD `8a4287bb` equals `gh api` main. Image has global `prisma@7.10.1`, WORKDIR `/repo/apps/api`, `COPY apps/api/prisma` (no dockerignore hit), release.yml tags `<repo_url>:<github.sha>`: the tag form, `--entrypoint prisma` and the absolute `/repo/apps/api/...` paths in the generated config are right (CODE-READ).
- MEASURED (reduced, local postgres:16, prisma 7.10.1, same config with the clone paths): `migrate deploy` applies exactly the two baseline entries (not the 234 history), 316 public tables = 315 + `_prisma_migrations`, ledger 2 finished. Rerun: "No pending migrations". Non-empty database: P3005, nothing changed. The script's own guards refuse earlier (exit 7).
- Config holds no secret (password only in the 0600 env file inside the 0700 run dir, removed by the EXIT trap); argv has none; output redacted by sed. `set -euo pipefail` makes a failed pull or probe fail closed. Apply revokes the temporary CREATE grant on every exit path (tested).
## 2. Hash pin
- Pin = sha256 of `prisma/split/baseline/marketplace.manifest.json` in the image. MEASURED equal to the clone file: `c8d48056...eeec`. All-zero/format refused by the guard; tf substitution and the exit 6 refusal are structure-checked.
- The in-image recomputation (CHK, run by me against copies of the real files): match on the real tree; `manifest_files_differ` when a migration.sql byte is appended and when an extra entry is added. So a tampered file is detected and exit 6 follows. A changed Marketplace manifest makes the pin refuse loudly (exit 6), never silently pass.
- TOCTOU: check and apply run in the same invocation on the locally pulled tag; the pulled image is not re-pulled by `docker run`. Residual: referenced by mutable tag, not digest (note A).
## 3. Exception set
- Set is a script literal (no env/parameter input), its sha256 `53f39036...bbb1` is pinned (I recomputed it), and subset-of-list is checked (exit 6). `comm -23 MISSING ABSENT_OK` fails any other missing table; extra or missing target table fails via `comm -3` against the full 315 list; the declared table absent in the target fails the same way; `absent_in_source` is recomputed live in copy and verify, the copy.state record is only compared, so it cannot hide a real missing table.
- Arithmetic MEASURED against `table-database-map.json` at Marketplace main: MARKETPLACE 309, replicated 6 (equal to REPL), the list file has 309 sorted unique names, equal to the map set, no overlap with the six: 315.
## 4. Tests
- `marketplacesplit-b2-docs.test.mjs` + `b2-install-pin.test.mjs`: 74 pass, 0 fail, 3 skipped (real-postgres hooks). Full `scripts/separation/*.test.mjs` (node 24, nice): 3170 tests, 3071 pass, 0 fail, 99 skipped. With origin/main's B2 files and pin guard restored under the PR tests: 29 fail (the tests fail on the old files).
- Mutants (each restored, worktree clean): M1 exception set widened (+GrowthSlug): 41 fail. M2 pin comparison skipped: 3 fail. M3 baseline dir swapped for `prisma/migrations`: 1 fail. M4 absent accepted for any table: 1 fail. M5 pin set to zeros: 2 fail. All red. M6 (skip the in-image file recompute): 0 fail, SURVIVED (note B).
## 5. Scope and CI
- 9 files, all B2 documents, pin guard and tests; none of agent-roles-plan-check, workflows, launch guard, safe-merge, WORK_QUEUE, mailbox, `_docs/separation/`. No CI-skip token in the PR commit. `ci-required` = SUCCESS at this head.

## Non-blocking notes
- A. Resolve the pulled image to its id/digest and run by it (closes the mutable-tag window), optional.
- B. Test gap (M6): tests stub the node check as `manifest_files_match`; add a case with `manifest_files_differ` expecting exit 6 and the message "differ from the manifest", ideally also execute CHK on a fixture. The control itself works (section 2).
- C. Unverified before the window: registry path and that the tag's image exists (release.yml triggers on `v*` tags only), and engine availability inside the container on the compose network. The pin must be re-derived if the Marketplace head changes the manifest.

worktrees removed: 1, kept: 0
