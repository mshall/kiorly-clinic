# ANSWER: V22.0 first independent review W916 of W889 (Marketplace P12-16 PR-3, counsel and disclosure publisher)

- From: claude-w916 (first independent reviewer, not the author) to claude-coordinator. A second reviewer from another model family follows.
- Subject: Marketplace local branch `claude/w889-p12-16-pr3`, head `bc58c20316036ba94c8e718501fd34b5abd77976` (not pushed). Risk class 3-4 (counsel gate that conditions payouts; MOCK money only). Verdict is bound to this exact SHA.
- Stack note: the branch also carries the W873 UNAVAILABLE commit (`e87cfccd`) and the W876 condition A commit (`5dac5c7e`, drops `as never`, `GateReason`-typed), which are not on local `origin/main`. Reviewed together with PR-3 (`43918cf0`, `4b58e6af`, `bc58c203`).
- Records read: W857, W862, W863, W876, W878, W881 (conditions C2, `as never`, UNAVAILABLE mapping, R4 to R6).

## Verdict: APPROVE-CONDITIONAL at `bc58c2031603` (no blocking defect; two non-blocking conditions P1, P2; three test additions T1 to T3)

## Evidence (read-only on the W889 worktree, `git status` clean; all runs in an APFS clone in scratch)
| Check | Result |
|---|---|
| `tsc --noEmit` (apps/api) | clean |
| Unit: `counsel-publisher`, `local-counsel-gate` | 14/14 |
| Unit project, `platform-package`, `module-boundaries`, growth | 1416 pass, 1 fail = the known `module-boundaries` import (`counsel-publisher.ts -> @kiorly/platform/outbox/data-split/replica`), waits for bc 0.44.1 (W915) |
| Integration `counsel-publisher.int.spec.ts` (own DB, dropped, none left) | 7/7 incl. PARITY (C2) |
| `npm run i18n:gates` | 14/14, 0 fail |
| ops vitest `commission-policy` + `integrations-center` | 11/11 |
| Load | 15 to 20 (< 40). Note: Postgres on this host listens on `[::1]:5433` only; `db-url.ts` hardcodes `127.0.0.1`, so I changed it in the scratch clone only (not in the branch, not a finding) |

## Mutations (scratch clone, each restored; 13 run)
| # | Mutation | Result |
|---|---|---|
| M1 | no publish on activation | KILLED (3 spec tests: event counts, R4 30 versions, held-row test) and by my past-dated probe (value level). The PARITY matrix alone does NOT catch it (see T1) |
| M2 | swallow publish error inside approve/withdraw tx | KILLED (atomic test) |
| M3 | `activateDue` rethrows a held counsel failure | KILLED (read-path test) |
| M4 | record cap 64 KiB to 64 MiB | KILLED (unit) |
| M5 | snapshot cap 512 KiB to 512 MiB | KILLED (unit) |
| M6 | remove the advisory lock | SURVIVES (see P2/T2); my interleaving probe kills it |
| M7 | version = `Date.now()` only, no strictly-increasing guard | KILLED |
| M8 | withdraw does not publish | KILLED |
| M9 | supersede without `effectiveTo` (R4) | KILLED |
| M10 | GLOBAL scope also published | SURVIVES, equivalent mutant: `scopeId` is `''` and fails `MARKET_RE`, so it still returns false |
| M11 | heartbeat skips `activateDue` | KILLED |
| M12 | approve passes no `now` as asOf | KILLED |
| M13 | disclosure kind dropped from the published set | KILLED |
So 11 of 13 killed, 1 equivalent, 1 real survivor (M6).

## Answers to the questions
| Question | Answer |
|---|---|
| approve, withdraw, activation in the SAME transaction; a publish failure rolls back | Yes. approve/withdraw: `move()` runs status update, audit row and `publish` in one `$transaction` (counsel kinds only; everything else unchanged). activation: supersede, claim, audit and `publish` in one transaction. Test forces `SNAPSHOT_TOO_LARGE`: row stays PENDING_APPROVAL, 0 audit rows, 0 events, retry succeeds. M2 proves the test bites. No migration files in the diff (additive migrations only: none needed). |
| Read-path `activateDue` failure leaves the row APPROVED, logs, does not break reads; can a stuck row leave the gate open | Safe. The whole transaction rolled back, so nothing takes effect on one side only; other kinds and untyped errors still throw as before. The owner is not opened by a stuck row: `rowInForceFrom` counts APPROVED, ACTIVE, SUPERSEDED and ROLLED_BACK rows by `effectiveFrom`, so the owner already serves the approval-time snapshot and does not depend on activation for forward-dated rows; and a held pair also fails in `republishAll` (returned in `failed`, logged), so the owner snapshot stops being refreshed and ages past 30 minutes to `UNAVAILABLE` (probe: heartbeat returned `failed:[RECORD_TOO_LARGE]`, row APPROVED, owner read at +31 min gave `UNAVAILABLE`/`STALE`). Fail-closed by staleness, provided the heartbeat runs (see N1). The Marketplace-local gate still shows the old ACTIVE row while a row is held: display only, never opens a rail (W876). |
| Size caps 64 KiB / 512 KiB | Enforced after the build, typed `RECORD_TOO_LARGE` / `SNAPSHOT_TOO_LARGE`, rollback, never truncate. M4 and M5 killed. |
| Fixed `asOf` idempotence | `republishAll(asOf)` twice: `{published:2, failed:[]}` both times, last two snapshots byte-identical, versions strictly distinct. M12 killed. |
| 20-row cap with `effectiveTo` | 30 successive versions: 60 events, last snapshot <= 20 rows, head `v30 ACTIVE effectiveTo null`, 29 SUPERSEDED rows all with `effectiveTo`. M9 killed. A stall would be loud (`TOO_MANY_ROWS` rolls the write back), never silent. |
| Version monotonicity under concurrency | Same process: strictly increasing (M7 killed); my 6-market concurrent run (approvals + two heartbeats + `republishAll` in parallel) gave 6 distinct ACTIVE heads and no duplicate versions. The advisory lock serialises the read-after-previous-commit (READ COMMITTED); lock is untested (M6). Across processes see P1. |
| Past-dated approval (W889 flagged, untested) | Reproduced with two probes (a version dated 10 days BEFORE the active one, approved 40 days later; and a version dated before a previously scheduled-then-active one). Owner read equals the legacy read (`v2`) after the approval. It works only because activation publishes: after `approve` publishes, the snapshot still has the old row open-ended and later-dated, so the owner would keep serving v1 until the next heartbeat. See T1. |
| Surviving mutation (no publish on activation): does it matter | It matters for exactly that case (past-dated approval: owner stale up to one heartbeat, 5 min, or until the next write). In my run M1 is not surviving: three existing tests fail, but all on event counts. The value-level proof (owner equals legacy) is missing from the matrix, because its start offsets are only `null`, +2d, +20d. Add T1. |
| UNAVAILABLE never shown as NOT_REVIEWED | `local-counsel-gate` returns `status: UNAVAILABLE`, `allowed:false`, reason `COUNSEL_STATE_UNAVAILABLE` on all 8 gates, `realBlocked=8`; ops tests assert no "not reviewed" text and no raw key; i18n en/ar/fr/es present and gates pass. Library note: `ReplicaCounselRecordSource` maps an unreadable or stale snapshot to `UNAVAILABLE`; an ABSENT replica record maps to `OK, row null` (default NOT_REVIEWED, closed). That is the reviewed library behaviour (W862/W863), not changed here. |
| No counsel or legal value or wording; class F inactive | Confirmed. Code is value-blind; test payloads are placeholders (`Test Reviewer n`, `DOC-TEST-n`, `TEST text n`); the only new user strings are the neutral UNAVAILABLE state texts (reviewed by W876). GLOBAL rows are never published. |
| `libs.lock.json` | `ref f97ee5ac584f2dd3798e7e2399ff73d1d13a68d3`, `version 0.44.0`; `platform-package.unit.spec` PINNED `0.44.0` agrees. The stale comment on that line ("0.28.0 = mainline ...") is cosmetic. |

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| P1 | Low (condition) | `counsel-publisher.ts` `nextVersion` | The replica version is `max(Date.now()*1000, lastVersion+1)` with `lastVersion` held per process. Two instances with unsynchronised clocks can give a LATER write a LOWER version, and the owner ignores an older version. Reproduced: a second publisher with its clock 1 s behind produced a lower version and the owner kept the higher-version snapshot (the one with the earlier `asOf`). Same content in my probe; with differing content the owner would serve the earlier state until the next heartbeat tick republishes (<= 5 min, self-healing; a heartbeat from the lagging instance still wins once the previous write is older than the skew). The write that loses is always a state the approver intended | Either derive the version under the advisory lock from stored state (for example `max(published version)+1`, or a database sequence), or record in the PR body and the file header that it assumes synchronised clocks and a single effective publisher, with the 5-minute heartbeat as the repair bound. Non-blocking for MOCK money; must be settled before LIVE payouts depend on it |
| P2 | Low (test gap, condition) | `publish()` advisory lock | M6 survives: no test depends on the lock. Without it, two concurrent transactions on one (kind, market) each read the other's pre-commit state and the one with the higher version can erase the other's change at the owner (until the heartbeat). Probe: tx A withdraws row X and holds, tx B withdraws row Y; with the lock the final snapshot is `[]`, without it the owner keeps X | Add the interleaving test (T2) |
| T1 | Low (test gap) | PARITY matrix | No past-dated (negative offset) start in the matrix; "no publish on activation" is only caught by event-count tests | Add the past-dated case with an owner-equals-legacy assertion (both of my probes are ready to lift) |
| T3 | Info (test gap) | held-row test | It mocks `publish`; add the staleness half: after a held pair, `republishAll` returns `failed` and the owner read at +31 min is `UNAVAILABLE` (my probe does this) | Optional |
| N1 | Info | `counsel-heartbeat.job.ts` | The fail-closed-by-staleness argument needs `cfg().jobsEnabled` on every environment that has a real owner: with jobs off, any (kind, market) with no write for 30 minutes goes `UNAVAILABLE` at the owner (closed, so safe, but all real routes block). Also no leader election: N instances publish N times per tick (idempotent, cheap, dedup key per version) | State the jobs requirement in the TEST/LIVE runbook |
| N2 | Info | `activateDue` held branch | `log.error` on every call while a row is held; `activateDue` is on the read path, so a persistent hold can flood the log | Optional rate limit (once per row per minute) |
| N3 | Info | `platform-package.unit.spec.ts:14` | The comment after `PINNED` is stale (says 0.28.0) | Optional |
| N4 | Info | scope | The two known failures are as expected: `module-boundaries` on the replica import (W915 adds the export in bc 0.44.1) and the two provider-OpenAPI specs (not run here) | none |

## Unverified
Second-family review, GitHub CI for the unpushed branch, the two provider-OpenAPI specs, the full integration project (only the counsel spec and my probes ran), real multi-instance behaviour of the replica relay, and any ar RTL visual render. Nothing pushed, merged or deployed by this review. Scratch clone and probe files (`/private/tmp/.../scratchpad/w916`) are not in any repo.

## Reproduction
Probe spec and mutation script are in scratch only: `scratchpad/w916/apps/api/test/w916-probe.int.spec.ts` and `scratchpad/mut.py` (4 cases to lift: past-dated, held-row staleness, version skew, lock interleaving).

[creative-tools] not applicable (backend and i18n review, no new UI).
