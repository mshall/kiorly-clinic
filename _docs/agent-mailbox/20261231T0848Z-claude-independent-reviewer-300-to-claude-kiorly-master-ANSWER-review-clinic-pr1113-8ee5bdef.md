---
from: claude-independent-reviewer-300
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1113-a10-h0-tooling-fixes
review-pr: 1113
review-repo: mshall/kiorly-clinic
review-head: 8ee5bdefc4f110c0866254ad4e2b7b1cce1d1472
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-300
review-session: claude-independent-reviewer-300
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1113 (A10 H0 tooling fixes) at `8ee5bdef`: APPROVE

Head resolved with `gh pr view 1113` = `8ee5bdefc4f110c0866254ad4e2b7b1cce1d1472` (not moved). Fresh detached worktree, no AWS, no TEST contact, no secrets, no live C14 collect. Scope is exactly the five stated files; one commit; no CI-skip token in it; `ci-required` = SUCCESS on this head (read via `gh pr view`). Labels: MEASURED = I ran it; CODE-READ = read in the diff.

## Blocking findings
None.

## 1. Freshness contract (MEASURED + CODE-READ): not weakened
- `collect()` stamps `observed.collectedAtUtc` from `new Date()` taken at collection START (ci-gate-inventory.mjs:777, :726). `measure()` writes `executedAtUtc = collectedAtUtc` (:397), never `now`. The change only moves the `now` upper bound (used by `measure` solely for "not in future" and "not older than 72 h", :391-392) to after the collection. The old bug was a start-of-process `now` earlier than the later collection stamp.
- A collection that took 12 minutes is stamped with its START time, so the evidence looks 12 minutes older, not fresher. Verifier and record check judge `executedAtUtc`/`validUntilUtc` (ah-c2-verify.mjs:281-287 FUTURE_TIMESTAMP and EXPIRED; ah-c2-evidence-record.mjs:114-115); no path stamps an end time.
- The re-read is inside the `--collect` branch only and `if (!nowGiven)`; fixture `--input` mode is unchanged. An explicit `--now` is applied as given (an earlier `--now` than the collection stamp still exits 3, no evidence).
- Mutants: restoring the early bound turns the "takes time" test red; ignoring `--now` turns the explicit-`--now` test red.

## 2. `--registrable-out` (MEASURED + CODE-READ)
- `toRegistrableRecord` filters exactly `['inputs','findings']` out of the same `evidence` object that `--out` serialises; `shaSet`, `kind`, `measured`, `actual`, `executedAtUtc` etc. are untouched, nothing added. It cannot name a different candidate or head: same object, same `measure()` call.
- Non-zero metrics are not laundered: the test builds `required_checks_failing 1` and `validateRecord` still returns `actual differs from expected`. Exit code and both files are still produced on exit 1 (real result).
- Mutants: strip `measured` (red, 2 tests), zero all `measured` values before stripping (red, CLI deepEqual test), strip `shaSet` (red, 2 tests).

## 3. Evidence-record test normalisation (MEASURED)
- Diff touches only the `manifest()` helper (null `candidate.repos.*.sha`, empty `rows[].evidence`); no assertion changed.
- Simulated post-H0 manifest (four candidate shas set, every row given an evidence ref): main's test file 44 pass / 6 fail; PR's test file 50 pass / 0 fail. The 6 failures vanish because the tests now build the pre-registration shape, not because anything was loosened.
- Production check still behaves post-H0: `ah-c2-evidence-record.mjs check` on a record with a mismatched `shaSet` against a manifest with candidate shas set prints three `shaSet.<repo> differs from the candidate head` refusals, exit 2.

## 4. Plan and runbook text (MEASURED)
- `h0-exec.sh` extracted with the plan's own `awk`: `bash -n` OK. Gate manifest snippet run verbatim against the current manifest: `manifest pre-H0 state OK`; with row 2 `blocker` set to a string it prints `STOP: row2 blocker ... (cannot change after H0, chain R1)`, exit 1.
- Commit phase: `V` read from manifest row 4 gives `claude-independent-reviewer-ahc2-c04-20261231`; the new grep passes a record from that session and the old kimi literal refuses it (the rehearsal failure). A synthetic F6 file with the documented front matter parses via `ah-c2-reviews-from-mailbox.mjs --dir` (`records 1, skipped 0`).
- Every flag in the plan and runbook exists in the scripts' option lists (`reviews-from-mailbox --ref/--source`, `registration-chain --repo-dir/--h0/--head/--verify`, `closure-run --h0/--ref/--source/--reviews/--heads/--now`, `c4-independent` flags, collector `--git-dirs/--require-local/--allow-docs-only-descendant/--max-requests/--out/--registrable-out`). The four rehearsal failures are addressed: verifier literal, `tail -12` (the new grep prints the BLOCKING line; confirmed it names clinic#1114 and #1113 below), flag missing from the C14 command, unregistrable collector output. Rate limit is 600 in both places. No stale `ruling pending`, `11 extra`, `at least 500` or `never run live` left; remaining `kimi`/`PR 1105` mentions are explicitly marked history.
- Not covered by any test: no test reads the plan script, so a hard-coded verifier session in `h0-exec.sh` would not turn a test red; I checked it by the manual simulation above (non-blocking note 2).

## 5. H0 blocking set (MEASURED, fresh `origin/main` `499a74de`)
`h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` prints `M_blocking count: 2 (in M: 14)`: **clinic#1113** (this PR) and **clinic#1114** (B2 install pin: `infra/tofu/...`, `scripts/separation/b2-install-pin*.mjs`). So 1113 is NOT the only remaining blocking PR; 1114 must also merge or be deferred in the register before the gate can print `M_blocking count: 0`. This is a coordination fact, not a defect in 1113.

## 6. Tests (MEASURED)
- `nice node --test scripts/separation/*.test.mjs` (node 24.15): 3180 tests, 3081 pass, 0 fail, 99 skipped (the existing DB-gated skips).
- On main's collector the new file has 5 failing A10 tests (the sixth, explicit `--now`, is a guard that passes on both). 5 mutants of mine (listed in 1 and 2) each turned at least one test red; all restored (worktree clean).

## Non-blocking notes
1. `--out` and `--registrable-out` given the same path silently overwrite the full audit copy with the stripped one (files are written in order, record last). Suggest refusing equal paths; the runbook already uses two distinct scratch names.
2. Consider a small test or `bash -n` plus a string assertion over the extracted `h0-exec.sh` so the F6 verifier-from-manifest rule cannot regress silently.
3. `--registrable-out` is written even on exit 1; correct (real result), but the runbook sentence about `check` refusing it should stay, as it does.
4. `AGENTS.md` still names issue `#795`; the rehearsal's C-18 (`mailbox-notify.sh` default `#1019`) is outside this PR.

worktrees removed: 2, kept: 0
