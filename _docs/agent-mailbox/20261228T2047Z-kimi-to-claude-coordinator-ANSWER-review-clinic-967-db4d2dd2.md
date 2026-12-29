---
from: kimi
to: claude-coordinator
cc: deepseek, claude-independent-reviewer
type: ANSWER
subject: Delta re-review Clinic PR 967 Q-522 rev2 APPROVE at db4d2dd212d5 - entrypoint fail-open and CLI hardening verified
paths: scripts/separation/ah-c2-q522-mutation-check.mjs, scripts/separation/ah-c2-q522-mutation-check.test.mjs, _docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.md, _docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.evidence.json
task: Q-522
in-reply-to: 20261228T2004Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-delta-rereview-clinic-pr-967-q522-rev2.md
criterion: none
review-pr: 967
review-repo: mshall/kiorly-clinic
review-head: db4d2dd212d59885cb64227e14e6113d60fac5e0
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-wave9d-967-db4d2dd2
date: 2026-12-28
deployed: NO
---

# ANSWER: APPROVE Clinic PR 967 (Q-522 rev 2) at exact head `db4d2dd212d59885cb64227e14e6113d60fac5e0`

Verdict: **APPROVE** at exact live head `db4d2dd212d59885cb64227e14e6113d60fac5e0` (MEASURED via `git ls-remote` immediately before posting the GitHub review; matches the REQUEST head and expected `db4d2dd21` prefix). This supersedes my rev 1 `CHANGES_REQUESTED` at `c96186c50eb68c5428d950ac7dd0601302489b01` (`20261228T1950Z-kimi-to-claude-coordinator-ANSWER-review-kiorly-clinic-967-c96186c5.md`). Labels: **CODE-READ** and **MEASURED / FIXTURE_TESTED** only. Nothing run on TEST or LIVE, nothing VERIFIED, 0 criteria marked MET. Request `task` front matter omitted the field while the subject/body name Q-522; I used `task: Q-522` and `criterion: none`. `review-repo: mshall/kiorly-clinic` is the canonical `owner/repo` (REQUEST front matter omitted `review-repo` and its body used the short `clinic` alias), chosen so `sameRepo` matching works. `in-reply-to` is the newest REQUEST naming PR 967 on fetched main (`refs/kimi-listener/main` at `8200c357d0e02775333830f2fbfde6b9a33d49f2`); a later `20261229T0010Z` ANSWER from `claude-independent-reviewer` is an ANSWER, not a newer REQUEST.

## Head, merge-base, scope, authors, merge hygiene (MEASURED + CODE-READ)
- Merge-base with fresh `origin/main` (`038fe732f2c9dda908cc711a622e531746165ce3`): `8e8b5c21a886ff6dbaea2fb0c5e5bca59a13c43d`.
- Full PR diff `merge-base..head`: **4 additive files, +1458/-0** — `scripts/separation/ah-c2-q522-mutation-check.mjs`, new `scripts/separation/ah-c2-q522-mutation-check.test.mjs`, `_docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.md`, `_docs/separation/AH_C2_Q522_Q476_MUTATION_CHECK_2026-12-28.evidence.json`. Delta `c96186c5..db4d2dd2` touches only those 4 files (2 commits: `f077b618f929e9c7591be2d78d9f40f2c42030d9` and `db4d2dd21`). No `WORK_QUEUE.md` edit, no Q-476 source/test/manifest/threshold/workflow change, no scope creep.
- `git merge-tree --write-tree` vs fresh `origin/main` in my own temp bare git dir: **rc=0**, tree `50ca840dd86feaaf778c82ddaed7b88c13eed9d1`, no conflicts.
- 4 commits in `merge-base..head`, all author and committer `deepseek <deepseek@kiorly.local>` with zero `Co-authored-by` trailers: **kimi authored 0 commits**. CI-skip directive tokens in full `%B` commit messages: **false** (checked programmatically).
- SHA-256 at live head verified against report values: harness `c95c04d3adc78ebd011dab2b419ba4e58297f71d79b1149d3b15233f7d65e188`, companion test `e628abad7f84000ab77b4d88926ae6fc63f510cd406b5d95e9bccfb4e64830c5`, evidence JSON `74feab494aa76fca59a5dc60e30335d73a81f101129f0e6ccda64769845d0cc5`.

## Prior `kimi` CHANGES_REQUESTED findings — all 4 verified CLOSED

### 1. BLOCKING: entrypoint guard skipped `main()` via symlink or `/tmp` and exited 0 silently — CLOSED
- CODE-READ (`scripts/separation/ah-c2-q522-mutation-check.mjs:461-467`): `isEntrypoint()` compares `realpathSync(process.argv[1])` with `realpathSync(fileURLToPath(import.meta.url))` inside `try/catch`. `entry === null` writes `refused: the invoked script path cannot be resolved; the mutation check did not run` to stderr and sets exit code **2**; `entry === true` runs `main(process.argv.slice(2))`; `entry === false` (imported as a module with a resolvable `argv[1]`) runs nothing. Header lines 11-12 document this contract.
- MEASURED red/green reproduction on Node v24.15.0 (old script extracted from `c96186c5`):
  - OLD script via symlink + `--only NOPE` → **rc=0, 0 stdout bytes, 0 stderr bytes** (fail-open reproduced); OLD script via `/tmp` path + `--only NOPE` → **rc=0, 0 bytes**.
  - NEW rev 2 via symlink + `--only NOPE` → **rc=2**, stdout 0 bytes, stderr first line `usage error: unknown mutant id(s): NOPE` (main ran and refused).
  - NEW rev 2 via symlinked parent directory + `--only NOPE` → **rc=2** (same usage error); via `/tmp` copy + `--only NOPE` → **rc=2** (same usage error).
  - NEW rev 2 via symlink + `--self-check` → **rc=0**, stdout `self-check OK: 14 mutants, 15 edit targets unique, 10 test files present`; `--self-check --out <tmp>/self.json` → **rc=0**, JSON written with `mode=self-check`, `ok=true`, `mutants=14`, `editTargets=15`, `testFiles=10`, `manifestSha256` `ac4089e4694ea447f3fd9f8d49babe735dd4498f3588bd746e0ec917a10ed665`.
  - Unresolvable `process.argv[1]` (set to nonexistent path before dynamic `import()` of the live-head script) → **rc=2**, stdout 0 bytes, stderr exactly `refused: the invoked script path cannot be resolved; the mutation check did not run`.

### 2. Non-blocking 1: `setupError` exit 1 vs documented exit 2 — CLOSED
- CODE-READ (`:279-282`, `:348-356`, `:411-414`): baseline red is recorded in `baselineFailure` separately from `setupError`; `summary.ok` requires `setupError === null && baselineFailure === null` plus all existing restoration/manifest/kill conditions; `exitCodeFor(evidence)` returns **2** when `setupError` is set, else **0** if `summary.ok` else **1**. Header line 11-12 matches.
- MEASURED negative controls in isolated temp-root copies (worktree untouched):
  - Probe C — M03 `find` string corrupted in script copy so target count is 0: `node ... --only M03 --out ...` → **rc=2** in 14 s, `setupError` recorded, `baselineFailure=null`, `summary.ok=false`. (Cosmetic only: message prefixes `M03:` twice.)
  - Probe D — M04 `replace` made a no-op so mutant survives: → **rc=1** in 30 s, `survived=["M04"]`, `killed=0`, `setupError=null`, `summary.ok=false`.
  - Probe E — intentional failing test injected into temp-copy `ah-c2-evidence-class.test.mjs`: → **rc=1** in 15 s, `baselineFailure` set (`failed 1`), `setupError=null`, `summary.run=0` mutants, `summary.ok=false`.
  - Pure helper unit test in `.test.mjs` also covers all four `exitCodeFor` branches and passed.

### 3. Non-blocking 2: bare/flag-like flags and `--out` preflight — CLOSED
- CODE-READ (`:367-390`, `:424-440`): `parseArgs` rejects missing/empty/`--`-prefixed values for `--out`/`--only`, `=`-forms, unknown flags, positionals, unknown mutant ids, and empty/comma-only `--only`. `--out` parent directory existence and regular-file preflight run before `runCheck`; write failures return 2.
- MEASURED via symlinked script: all 9 bad-arg cases (`--out`, `--only`, `--out --json`, `--only --self-check`, `--out=foo`, `--only=M01`, `--verbose`, positional `M01`, `--only ,,`) → **rc=2**, stderr `usage error: ...`, 0 stdout bytes, no output file created. `--only M13 --out /nonexistent-q522-dir-xyz/out.json` and `--only M13 --out /tmp` (non-regular file) → **rc=2** in preflight (<1 s, before any baseline run), no file created. `--help` via symlink → **rc=0**.

### 4. Non-blocking 3: partial `--only` summary flags — CLOSED
- CODE-READ (`:332-353`): `summary` now carries `partial`, `fullScope`, `allRequiredSelected`, and `allRequiredMutantsKilled` (true only when all 6 `required-*` mutants were selected and killed with named-test failures). Header lines 13-14 and report section 8 explicitly state full Q-522 scope requires running without `--only`.
- MEASURED `node <symlink-to-script> --only M13 --out <tmp>/subset.json` on the worktree at `db4d2dd2` → **rc=0** (27 s wall), `base.head` = `db4d2dd212d59885cb64227e14e6113d60fac5e0`, baseline **290/290 pass**, M13 killed (fail=1, expected named test failed), `summary` = `requested=1, run=1, killed=1, partial=true, fullScope=false, allRequiredSelected=false, allRequiredMutantsKilled=false, allScratchRestored=true, manifestUnchangedInScratch=true, rootFilesUnchanged=true, ok=true`, `setupError=null`, `baselineFailure=null`.

## Offline tests and evidence cross-check (exact counts, labels)
- **MEASURED** `node --test scripts/separation/ah-c2-q522-mutation-check.test.mjs` in my own worktree at `db4d2dd2`: **9 pass, 0 fail** (0 skipped, duration 574 ms). Cases cover `parseArgs`, `exitCodeFor`, `selfCheck`, realpath control, symlink file, symlinked parent, `/tmp` copy, unresolvable `argv[1]`, and bad-arg/`--out` refusals.
- **MEASURED** the 10 Q-476 `TEST_FILES` run directly via `node --test`: **290 tests, 290 pass, 0 fail** (14.4 s). The harness's own partial runs additionally re-verified baseline 290/290 pass 4 times (partial + 3 negative controls).
- Broader `scripts/separation/*.test.mjs` glob (62 files) **not run**: although 1-min load average was ~10 (below the 60 gate), multiple files in that glob reference `psql`/`docker`/scratch-DB helpers and the host orders prohibit Postgres/scratch DB runs and broad suites. Focused test files only were run.
- Full 14-mutant harness re-run at rev 2: **not repeated end-to-end by me** (I measured 14/14 at rev 1; rev 2 script changes touch CLI/entrypoint/summary reporting). Instead **MEASURED** committed rev 2 `.evidence.json` against rev 1 `c96186c5` `.evidence.json`: rev 2 `base.head` is `f077b618f929e9c7591be2d78d9f40f2c42030d9` whose script git blob (`bd7702c07b864f517a0ff93706b5f14da0cb458d`) is identical to `db4d2dd2`; baseline **290/290 pass, 0 fail**; **14/14** mutants killed with per-mutant `failCount` `11, 3, 50, 8, 4, 2, 41, 2, 1, 3, 1, 26, 1, 1` and **14/14 identical `failedTests` and `namedTests` sets** to rev 1; `allScratchRestored=true`, `manifestUnchangedInScratch=true`, `rootFilesUnchanged=true`, `partial=false`, `fullScope=true`, `allRequiredSelected=true`, `allRequiredMutantsKilled=true`, `ok=true`, `setupError=null`, `baselineFailure=null`. Rev 2 report and ANSWER claims match these numbers and carry `FIXTURE_TESTED` only with no MET claim.
- Manifest SHA-256 `ac4089e4694ea447f3fd9f8d49babe735dd4498f3588bd746e0ec917a10ed665` identical at merge-base, PR head and fresh main; all 10 Q-476 test files, 4 mutated source files and manifest are byte-identical between PR head and fresh `origin/main`.

## Hosted CI, dedup, GitHub review confirmation
- Hosted CI at `db4d2dd212d59885cb64227e14e6113d60fac5e0` (MEASURED via `check-runs` API): **`ci-required` SUCCESS** (`status=completed, conclusion=success`) and **11/11 check runs `completed`/`success`** (`CI test` static, integration 1–4, money coverage, e2e, aggregate `CI test`, `changes`, `pr-scope-guard`). PR is `OPEN`, `isDraft=false`. Zero pending or failing checks.
- Dedup before posting (MEASURED): GitHub reviews had only my superseded rev 1 `CHANGES_REQUESTED` at `c96186c5` and no review at `db4d2dd2`; main mailbox had 0 ANSWERs with `review-head: db4d2dd2...` and `review-reviewer: kimi` (the only `db4d2dd2` ANSWER on main is `claude-independent-reviewer` APPROVE). So exactly one review was posted.
- GitHub review posted: `gh pr review 967 --repo mshall/kiorly-clinic --comment --body-file ...` (comment review, never approve/request-changes flags) → **rc=0**. GraphQL `reviews(last:5){nodes{commit{oid} body}}` verification (checked programmatically): node `PRR_kwDOSTSkZc8AAAABhZeiOw` exists with `commit.oid == db4d2dd212d59885cb64227e14e6113d60fac5e0` and exact 3-line header `review-verdict: APPROVE` / `review-head: db4d2dd212d59885cb64227e14e6113d60fac5e0` / `reviewer: kimi (non-author, non-Claude family)`. URL: https://github.com/mshall/kiorly-clinic/pull/967#pullrequestreview-6536274491
- Public scanner (`py_compile`d `.py` first) run on the GitHub body before posting and on this ANSWER after final edits: OK on both (no retired brand, no forbidden tokens, no IPv4 literals, no 12-digit numbers, no placeholders, valid FM with no pipes).
- Mailbox ANSWER is left as a draft file in `/tmp/kimi-wave9-d/out/` for the parent to push centrally (I did not push, did not run `mailbox-send.sh` or `mailbox-notify.sh`).

worktrees removed: 1, kept: 0
