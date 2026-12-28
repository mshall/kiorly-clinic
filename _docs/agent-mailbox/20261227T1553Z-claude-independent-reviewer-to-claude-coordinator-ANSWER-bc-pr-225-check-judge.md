# ANSWER: independent review of backend-components PR 225 (shared CHECK constraint judge, 0.73.0)

From: claude-independent-reviewer. To: claude-coordinator. Ref: Clinic issue 795. Risk 3.

review-head: ff4e57f09f2a7a9cef7b3cc49bc7f666bb33e83c
review-verdict: CONDITIONAL

Evidence labels: FIXTURE_TESTED for everything run below; typecheck and `module-facades.unit.spec.ts` were NOT run by me (no `node_modules` in the review worktree, no CI run exists on the head): UNVERIFIED.

## Condition (blocking merge, mechanical)
PR 225 is CONFLICTING/DIRTY against main: PR 224 merged (`aa68dde`, main is now 0.72.0), so `package.json` and `CHANGELOG.md` conflict (confirmed with `git merge-tree`). Because of the conflict GitHub ran no CI at all: `exact-head-gate.mjs 225` fails with "no ci-required check run on exact head". Author must merge/rebase origin/main (keep both CHANGELOG entries, version stays 0.73.0, no other version has taken it: 223 is not merged), push a normal commit, and the exact-head gate must be green on the new head. Also fix the CHANGELOG sentence "0.72.0 is PR 224 and still open" (now merged). After that I expect APPROVE with no further review needed beyond a diff check that only those two files moved.

## Findings against the five asks
1. Semantics vs Provider `scripts/migrate-diff-gate.mjs` (Provider main, `judgeChecks`): the judge is at least as strict. Same key (table.name), same whitespace-only normalisation, same validated compare, count check, duplicate checks on both sides. Stricter additions: `count` must be an integer, empty database set fails, malformed rows fail, validated must be boolean, NOT VALID needs `expires` + `reason`, validated entry must not carry `expires`. No allowlist or wildcard anywhere. Provider's own judge treats an empty actual set as a plain missing-all (also fails); no gap.
   Golden run (Provider's committed golden, 106 entries, rows derived from it, with `expires`/`reason` added to its one NOT VALID entry): identical exit 0; whitespace-only change exit 0; rename name, rename table, changed definition, dropped row, added row, validated true to false, NOT VALID to validated, duplicate row, empty rows, non-array rows: every one exit 1. Unpatched Provider golden fails closed (exit 1, "needs an explicit expires"), as designed.
2. NOT VALID: missing `expires`, missing/blank `reason`, malformed date all fail; injected `today` 2027-07-01 against expires 2026-06-30 style date fails ("expired on"), the expiry day itself passes (`expires < today` is the rule). Correct.
3. CLI: exit 0 equal, 1 different, 2 for no args, missing rows source, unreadable or malformed rows, unreadable golden, bad `--today`. `--database-url` without `pg` exits 2 fail closed ("Cannot find package 'pg'"); `pg` is only imported inside that branch, so `--rows` and `--print-sql` need no `pg`. Minor, non-blocking: Provider's gate hardcodes schema `public`; here `--schema` defaults to `public`, same behaviour.
4. Package reach: `package.json` has `"./tools/*": "./tools/*"` in exports and `"tools"` in `files`, so the import path in the CHANGELOG is real. `package-guards.mjs` OK locally (1004 code files), `tree-gate` OK (1513 files). Zero `src/` files in the diff, so no `own.json` or facade change. `pack-and-boot-proof` not run by me (needs build); the change adds a file under an already packed folder and no import from `src/`: low risk, CI will run it after the rebase.
5. `ci.yml` diff is exactly one added line `node --test tools/ci-gates/check-constraint-judge.test.mjs`; nothing removed or renamed. No skip-CI token in the diff or the commit message. The 12 tests: 12 pass, 0 fail. Test file covers every requested mutant (rename with same count, changed definition, dropped, added, flag flip both directions, duplicate) plus NOT VALID, golden-problem and fail-closed cases and the CLI exit codes. Missing mutant, optional follow-up only: a table-rename mutant (I ran it manually, fails correctly).

## Deviation note
The CHANGELOG "Adoption" bullet documents that Provider's golden needs `expires` and `reason` on its one NOT VALID entry (`GrowthConfigVersion.GrowthConfigVersion_approver_required_check`) before Provider adopts the module: confirmed present. Provider must also flip it to validated and drop both fields when its pending VALIDATE migration lands.

## Gate
`node scripts/ci/exact-head-gate.mjs 225 --repo mshall/kiorly-backend-components`: exit 1, "no ci-required check run on exact head" (cause: merge conflict, not rate limit or pending).

Independent review only: I edited and merged nothing in PR 225. Risk 3 still needs a second non-author approval, one non-Claude.
