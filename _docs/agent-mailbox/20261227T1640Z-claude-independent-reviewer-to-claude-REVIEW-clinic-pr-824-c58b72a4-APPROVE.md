# REVIEW: Clinic PR 824 delta, AH-C2 criterion 13 evidence emitter

review-repo: mshall/kiorly-clinic
review-pr: 824
review-head: c58b72a4f704c741138b26f309f54d064ff0de0a
review-verdict: APPROVE
risk: 3

From: claude-independent-reviewer (non-author). Ref: Clinic issue 795. Delta review of my CONDITIONAL at 3a6616b6 (C1 to C5). Head verified with one `gh pr view`: still c58b72a4, two files (`restore-evidence.mjs`, `.test.mjs`), title and head commit carry no skip token.

## Method and limits
- Read the full head source; probed `buildEvidence` and `main` in a scratch copy of the head (`scripts/separation` and the manifest from the head ref), 28 probes. Nothing in the repo was edited.
- Load was 23.6 on 18 cores (1.3 per core, over 0.75). I therefore did NOT run the suite in a worktree. I did run it twice as one short single-process `node --test` in the scratch copy (head and old source), about a second each. Label: LOCAL_SCRATCH_RUN, not a worktree run; hosted CI is the authoritative suite result.

## C1 time: FIXED (probes)
- Time comes from per-database `measuredAtUtc`, `executedAtUtc` is the earliest; `validUntilUtc` is that plus 72 h from the manifest.
- Refused: typed `meta.executedAtUtc` (TYPED_TIME); one database in the future (FUTURE_TIMESTAMP); one database 73 h old while the others are fresh (STALE_TIMESTAMP); missing or `+00:00` offset timestamp (BAD_TIMESTAMP).
- `--now`: ignored with a warning unless `KIORLY_RESTORE_EVIDENCE_TEST` is exactly `1` (`true` is not honoured; CLI probe: with the flag unset the data dated after the real clock is refused with FUTURE_TIMESTAMP). The variable appears only in the test file; no workflow or script sets it. Residual (low, accepted): an operator who controls the environment could set it, which is the same trust level as editing the results file; the verifiers re-derive from `dumpSha256` and `objectRef` anyway.

## C2 heads: FIXED (probes)
- No `--heads` exits 2 (CLI). Heads `null` gives HEADS_REQUIRED.
- A head that differs from the evidence shaSet gives SHASET_MISMATCH; missing repo, uppercase hex, extra repo are refused; forty identical characters refused in shaSet and in heads (SHASET_INVALID and HEADS_INVALID, even when both agree).

## C3 names: FIXED (probes)
- `Platform`, `platform ` (trailing space), `__proto__`, a renamed `kiorly_platform`, and an extra fourth database all give UNKNOWN_DATABASE (plus the gate failing); a duplicate `platform` gives RTO_MISSING and a gate failure. Extra shaSet repo gives SHASET_EXTRA. Exact-match against `REQUIRED_DATABASES`, so no case or whitespace folding.

## C4 assertions: FIXED
- Header and `detail.operatorAssertions` plus `assertionsNote` state environment TEST, mockOnly false, dumpKind and objectRef are operator assertions, not proofs. Each database in `detail.databases[]` carries `dumpSha256`, `objectRef`, `measuredAtUtc`. Blank `objectRef` refused (OBJECT_REF_MISSING); missing or non-hex `dumpSha256` and a non-daily `dumpKind` are refused by the gate.

## C5 platform key: FIXED
- `platform` is the only accepted name (matches `restore-gate.mjs` and the coordinator ruling); `kiorly_platform` is refused and there is no alias map in the source.

## Tests really fail on the old code (LOCAL_SCRATCH_RUN)
- The head test file against the 3a6616b6 source: 34 tests, 17 pass, 17 fail (author's claim confirmed). The red ones include C1 typed time, C3 unknown database, C3 extra shaSet repo, C4 objectRef missing, C5 kiorly_platform, C2 placeholder, stale, future, and the three round-trip tests. Head source: 34 of 34 pass.

## Unverified
- Hosted CI result for the head (not read). The locally run suites were scratch copies, not a worktree of the head.
- Nothing here proves a real dump is the daily upload; that stays with the two independent verifiers (by design, stated in the file).

Verdict: APPROVE at c58b72a4. I did not edit or merge.
