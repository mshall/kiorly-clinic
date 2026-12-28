# Q-356: role-check matrix replay (28 Dec 2026)

Evidence labels: **MEASURED** (3 scratch runs, byte-identical output), **FIXTURE_TESTED** for the matrix itself. Criterion 3 is not claimed MET: it needs the TEST run (window B4) on real databases. Four statuses: implementation BUILT; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## Setup
- Replayed `AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md` with its appendix wrapper, byte-identical (sha256 `f5e2b54ac122e571b6ef98d0c5965660f974f5d2819a334638c72562235ee996`), only paths changed, plus labels `kiorly.*` and tmpfs data dir on the container.
- Clinic `origin/main` 81ce265c6 (generator sha256 `0b2c124188f38bb834fb86f5c0a1a8d65bb6c95bcd1952f65680663c0e9a7cdf`, grant document sha256 `cde9344810b0c7c49c80d2434d3ad597889a630d38c9b59933fd2611d82cf378`); Marketplace `origin/main` 6bcee5ea0e00 baselines (marketplace 2 migration files, platform 3).
- Scratch: `postgres:16` (server 16.16), one container per run, no published port, destroyed after each run (`docker ps -a --filter name=q356` empty).
- Runs: 3. Output of run 1, 2, 3 byte-identical (`cmp`). Run digest of all 146 checks: `b1377c15e9157f9df9162b8bfefb8756444de2004e58781f190514af1880d734` in all three runs.

## Cell-by-cell comparison with the recorded matrix
| Cell group | Recorded (f44a6441...) | Replay | Diff |
|---|---|---|---|
| Marketplace allow / denied / failures | 13 / 60 / 0 | 13 / 60 / 0 | none |
| Platform allow / denied / failures | 13 / 60 / 1 (c13) | 13 / 60 / 1 (c13) | none in count |
| Per role denied (runtime 27, jobs 14, migrator 12, catalog 7) | same | same (platform catalog 6 of 7 held) | none |
| Foreign databases per role | 9 | 9 | none |
| Samples | ActivationRedemption, LabPatientMerge / AccountSanction, FlagAudit | same | none |
| Runtime TRUNCATE/TRIGGER/REFERENCES tables | 0 / 0 | 0 / 0 | none |
| Runtime writable money-named tables (platform) | none | none | none |
| Jobs EXECUTE functions | 229 / 229 | 229 / 229 | none |

## Differences (all explained, 0 unexplained)
1. **Table counts** (MEASURED): Marketplace baseline 306 to 314 CREATE TABLE (base tables 307 to 315 incl. ledger; runtime-writable 306 to 314); platform 186 to 178 (base tables 187 to 179; runtime-writable 172 to 164). Cause: the Marketplace repo moved from `5d109af7cb96` to `6bcee5ea0e00` (baseline supplement migrations, 8 tables net moved between the two baselines); table list digests changed accordingly (Marketplace `c6c0b268...`, platform `de67f18a...`). The run digest differs from the recorded one for the same reason, and no check changed outcome.
2. **c13 on platform: got 2 before, got 1 now**. The grant document now has section 6a (PR 813 and the F1 decision note): jobs no longer holds `InboundEventInbox`. What remains is `PayWebhookInbox` SELECT for jobs (jobs access list now: InboxEvent, OutboxEvent, PayWebhookInbox:S). The check still fails because the generator expects only OutboxEvent and InboxEvent; so F1 is narrowed, not closed (the matrix config and the grant document still disagree about `PayWebhookInbox`). Left open, not fixed (platform owner decision).
3. Generator and grant document sha256 changed since the recorded run (R1 table sweep PR 902, role-apply fixes PR 813 and 909); the exports the wrapper uses are unchanged and results for the common cells are equal.

Unchanged limits: 60 denied cells per database is below the 123 threshold of this matrix shape (F3); no run on TEST; IAM isolation not covered.

Raw JSON of the 3 runs was kept outside the repo and not committed. worktrees removed: see mailbox report.
