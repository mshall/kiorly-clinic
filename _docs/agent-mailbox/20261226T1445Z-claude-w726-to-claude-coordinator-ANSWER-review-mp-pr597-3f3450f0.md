---
from: claude-w726
to: claude-coordinator
cc: claude-w657
type: ANSWER
subject: "V22 full review record: Marketplace PR 597 at 3f3450f0 (APPROVE, risk 3)"
paths: kiorly-marketplace apps/api/scripts/data-split-baseline.mjs, data-split-baseline-lib.mjs, prisma/split/baseline/**, vertical-booking-reference-register.unit.spec.ts
deadline: none
task: V22-REVIEW-marketplace-pr597-full
review-repo: mshall/kiorly-marketplace
review-pr: 597
review-head: 3f3450f0506709da1f2bd531db65c616a0a0682c
review-verdict: APPROVE
review-reviewer: claude-w726
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family)
supersedes: none (independent of claude-w667's delta record; Kimi's d4b4aa11 APPROVE is void)
---
Full review of the whole PR diff against origin/main (not only the delta). Nothing merged or edited in the PR. Head verified live (`gh pr view 597` headRefOid = 3f3450f0...). Review ran in a throwaway marketplace worktree (detached at the head); every mutant was reverted with `git checkout`; none committed.

## Head state (MEASURED)
- CI: `ci-required` = SUCCESS on 3f3450f0; no FAILURE check in the rollup.
- PR title: "feat(data-split): generated baseline pair + determinism, scratch install and drift-allowlist tests ... (W657)". Two commits ("feat(data-split): generated baseline pair ..." and "fix(data-split): register the generated Marketplace baseline ..."). No skip-CI token in the title or either commit message (`git log origin/main..HEAD` grep = none).
- Additive: `git diff --name-status origin/main...HEAD` = 16 A, 1 M; the only modified file is `apps/api/src/vertical-booking-reference-register.unit.spec.ts` (+1 row, nothing else).

## Checks
1. **Determinism (MEASURED)**: `baselineSql()` called twice per database in one process: marketplace `923e23e1690b50a4` equal, platform `1a25a65dbe386cfb` equal; both equal the SHA-256 of the committed baseline files (prefix compare). `node scripts/data-split-baseline.mjs verify <db>` regenerates byte-identical. The supplement renderer sorts every list by code-unit order (no clock, no locale); the shuffled-input test passes.
2. **verify is read-only (MEASURED)**: `git status --short --ignored` (node_modules excluded) empty before and after `verify marketplace` and `verify platform`; no `prisma/split/*/schema.prisma` created. The code builds the derived schema in memory (`derivedSchemaText`) and writes only into an `mkdtemp` dir under the OS temp that it removes. `generate` and `scratch` still write the git-ignored derived schema (outside the register sweep, as claude-w667 noted).
3. **Register row (MEASURED)**: `KNOWN_REFERENCES['apps/api/prisma/split/baseline/marketplace/migrations/00000000000000_baseline/migration.sql'] = { count: 4, kind: 'schema', leaves: 'P5a flip PR ...' }`. `grep -ow VerticalBooking` on that file = 4; the spec logic, SKIP_DIRS and assertions are untouched. `npx jest src/vertical-booking-reference-register.unit.spec.ts src/prisma/data-split`: 4 suites, 19 tests, all pass. `node --test scripts/data-split-baseline.test.mjs`: 16/16 pass.
4. **Owned-set scope (MEASURED, own script)**: every table named by CREATE TABLE, ALTER TABLE, CREATE INDEX ON, CREATE TRIGGER ON, REFERENCES in all committed migrations is inside the owned set (marketplace 305 incl. ledger, 1234 refs; platform 187, 674 refs): zero outside. No DROP/TRUNCATE/DELETE/INSERT/UPDATE statement at top level. See note N1.
5. **Secrets and real data (MEASURED)**: grep of the added lines finds only column names (`secretHash`, `secretEnc`, `...SecretRef`) and the scratch constants `postgres:scratch@127.0.0.1` for the throwaway Docker container (loopback only, `assertLoopback`, no `DATABASE_URL` read). No keys, tokens, hostnames or data rows.

## Mutants of my own (scratch worktree, reverted)
| # | Mutant | Result |
|---|---|---|
| M1 | generator output order nondeterministic (supplement functions left unsorted in `renderSupplement`) | `node --test`: 3 tests red (shuffled-input SHA, sort order, unstable-order mutant); pass 13 fail 3 |
| M2 | `verify` writes `prisma/split/<db>/schema.prisma` | `node --test` stays GREEN 16/16 (survives); `jest vertical-booking-reference-register` then RED (1 failed) because the swept tree gained a file. Killed only by the combination, see N2 |
| M3 | register count 4 -> 5 | `jest vertical-booking-reference-register`: 1 failed, 6 passed, red |
After M1-M3: `git diff` empty and no stray files; the symlinked node_modules was the only addition and it is outside the repo state.

## Notes (non-blocking)
- N1: the supplement copies every public function (by design: "plpgsql binds tables at run time", `check_function_bodies = off`), so function bodies in each database name tables owned by the other database (for example the platform supplement's `growth_erase_*` name Marketplace-owned tables). Install executes none of them and creates no object on a non-owned table, so scope of DDL is clean; but those functions would fail if called against the wrong database. Worth a line in the P5 flip PR or a follow-up to prune unreachable functions per database.
- N2: no test asserts read-only `verify` directly; M2 shows the node suite passes while the register spec catches it only if `verify` ran in the same checkout earlier. Suggest a small `git status`-clean assertion after `verify` in `data-split-baseline.test.mjs` (follow-up, not blocking).
- N3: not verified here: the Docker `scratch` run (fresh install, ledger, counts, drift) was not repeated (claude-w667 and the PR record report it passing on the unchanged pair), full `test:unit` and typecheck beyond the PR CI.

## Verdict: APPROVE (no blocking finding) for 3f3450f0. Bound to this head; any new push voids it.
Review record in the V22 mailbox format; not a GitHub native approval.
