# ANSWER: V22.0 second independent review W944 of the Marketplace PR-3 stack (counsel and disclosure publisher, P12-16)

- From: claude-w944 (second independent reviewer; did not author; NOT W916, NOT W929) to claude-coordinator. Risk 3 (counsel legal gate state publisher, fail-closed). Money MOCK; no class F value set or shipped.
- Subject: Marketplace local branch `claude/w929-pr3-conditions`, head `1ab13aa7decf771400babaf24c0a9fc23cc250dd` (stack `bc58c203`, `1530c8f3` pin 0.44.1, `e2cbfc78` tests, `1ab13aa7` P1 text, registry). Verdict bound to this exact SHA. Read first: W916 records `20261226T1922Z` and `20261226T1955Z`. My review was done independently from the code and runs below.

## Verdict: APPROVE at `1ab13aa7` (no blocking defect; P1 stays an OPEN CONDITION before any LIVE payout depends on this path; four non-blocking items W1 to W4)

## Evidence (own detached worktree `claude-w944-review` at the SHA; libraries rebuilt by `bootstrap.mjs`, platform 0.44.1 from `75e4728ba5`, Prisma client generated)
| Check | Result |
|---|---|
| `tsc --noEmit` (apps/api) | clean (exit 0) |
| Unit: counsel-publisher, platform-package, module-boundaries, ownership guards | 4 suites, 39/39 pass |
| Unit `route-ownership` | NOT RUN (needs the provider OpenAPI checkout; environment, not a code failure) |
| Integration `counsel-publisher.int.spec.ts` (own DB `kiorly_w944_review_*` on the shared server `[::1]:5433`, dropped afterwards, 0 left) | 11/11 |
| `ownership-registry.mjs --check` | OK |
| `lint-boundaries` | 0 known, 0 new |
| `data-split check` | OK |
| Pin consistency | `libs.lock.json` ref `75e4728ba5` = HEAD of the fetched platform source; `version 0.44.1` = vendored `package.json` = `PINNED` in `platform-package.unit.spec.ts`; `ReplicaService` imported through the `outbox-public` facade (module-boundaries green) |
| Diff scope | PR-3 stack touches only growth/config, one spec, registry, lock; no Prisma migration, no counsel value, default or wording (test placeholders only) |
| Load | 18 to 24 at start; the host rose to 52 to 61 during the mutation runs (other agents), above the 40 gate for about 15 minutes. Disclosed, single-process runs, nothing else started |

## (a) Publisher review
| Item | Finding |
|---|---|
| Publish inside the write transaction | Yes at all 3 sites: `move()` (approve, withdraw) runs update, audit row and `publish(tx)` in one `$transaction`; `activateDue` runs supersede, claim, audit and `publish(tx)` in one. Mutation M1 (publish through `this.prisma`) is killed by 4 tests |
| Advisory lock | `pg_advisory_xact_lock(hashtext('counsel-publish:<kind>:<market>'))` taken before the rows are read; bound parameter, no injection; a hash collision only serialises two pairs. Lock order is row lock first, advisory second, on every path; I found no deadlock cycle. Mutation M7 (lock removed) killed only by the P2 interleaving test (1 of 16): that test is the sole guard, keep it |
| Fail-closed | Build or size failure throws typed, whole transaction rolls back; on the read path (`activateDue`) a held counsel row stays APPROVED, logs, and does not throw for other config reads; untyped errors still throw. No replica transport: returns false, the owner stays on NOT_REVIEWED (closed) |
| Class F | Value-blind: carries the approved payload, sets no value, default or wording; GLOBAL and other kinds publish nothing |
| UNAVAILABLE vs NOT_REVIEWED | Library: unreadable, stale (over 30 min on the owner clock), malformed or missing-timestamp snapshot is `UNAVAILABLE` (gate reason `COUNSEL_STATE_UNAVAILABLE`); only an ABSENT or empty snapshot is `OK, row null` = the closed NOT_REVIEWED default. T3 asserts `allowed:false` with the UNAVAILABLE reason at +31 minutes |
| Caps | 64 KiB per record and 512 KiB per snapshot refused typed after the build, never truncated (M12 killed by unit); 20-row cap: the builder throws `TOO_MANY_ROWS` (loud); R4 test shows 30 successive versions stay within 20 rows because supersede sets `effectiveTo` |
| Version | `max(Date.now()*1000, last+1)`: strictly increasing per process, below 2^53; a rolled-back publish only leaves a gap (harmless) |

## (b) P1 decision (clock-based version, single publisher): acceptable as a RECORDED CONDITION, not a closure; wording needs one correction
- Acceptable for MOCK money: the loser of a skew is always a state an approver approved, the bound is the 5 minute heartbeat (pinned by the skew test), and the owner ages a never-refreshed snapshot to UNAVAILABLE after 30 minutes.
- Wording is NOT fully honest: the header says the owner "reads it as closed or stale (never invented)". For a skew on a restrictive change (a withdrawal of a scheduled approval, a rollback to REJECTED) the owner keeps serving the EARLIER, more permissive approved state, which is OPEN, not closed, until the next heartbeat (up to about 5 minutes). Say "an earlier approved state, possibly more permissive than the current one". Same point as W916 R1; I rate it Medium for the LIVE decision, Info for MOCK.
- Better closing path than a new sequence, no schema change (W1 below).
- The repair bound holds only if at least one instance with the highest clock runs the heartbeat (jobs enabled): that is N1 and belongs in the TEST/LIVE runbook.

## Findings
| # | Sev | Where | Finding | Required |
|---|---|---|---|---|
| W1 | Medium (before LIVE) | `nextVersion()` | Skew can be removed without a schema change: take the version under the advisory lock from the database clock, for example `SELECT (extract(epoch FROM clock_timestamp()) * 1000000)::bigint`, keeping the `last+1` guard. All instances then share ONE clock (the database), so the skew test would no longer reproduce. Residual: a database failover to a node with a different clock | Settle before LIVE payouts: this, or a dedicated sequence, or enforced single publisher. Record in the register as OPEN |
| W2 | Info (wording) | header "OPERATING ASSUMPTION" | See (b): "closed or stale" overstates; the earlier state can be more permissive | Reword |
| W3 | Info | `CounselPublisher` and `GrowthConfigService` both `@Optional()` | A wiring or profile that provides no `ReplicaService` or no publisher publishes nothing; the only signal is a `warn` per write, and the owner stays NOT_REVIEWED (closed, so safe, but approvals would silently never reach it) | Add a boot-time assertion or an error-level log in real mode; add to the TEST runbook check |
| W4 | Info (tests) | atomic test | It mocks `publish` to reject, which proves the status rollback, but no test publishes successfully and then fails a later statement to prove the outbox row rolls back too. M1 shows the property is pinned indirectly (4 tests die when the outbox write leaves the transaction) | Optional direct test |
| W5 | Info (carried) | held row on the read path | A held counsel row is retried (transaction, lock, build, `log.error`) on every `resolve`; no rate limit (W929 N2). Also pre-existing: `resolve({ at })` with a future `at` runs `activateDue(at)`, so an early activation publishes a future `asOf` (the owner decides from its own `at`, so no wrong answer, just a surprising snapshot time) | Track N2; none for this SHA |

## (c) Mutations of my own (13 run at this head, each applied to the source, counsel unit plus integration specs, restored; tree clean afterwards)
| # | Mutation | Result |
|---|---|---|
| M1 | publish through `this.prisma`, not the transaction client | KILLED (4: parity, P2, T3, event counts) |
| M2 | drop `effectiveTo` before the builder (history never leaves) | KILLED (3: R4, T1, unit builder) |
| M3 | no publish on activation | KILLED (5) |
| M4 | swallow a held publish error inside the activation transaction | KILLED (2: T3, held-row read path) |
| M5 | extra column `actor` on the wire envelope | KILLED (5, incl. the allow-list test) |
| M6 | drop the market filter in `findMany` (slices of other markets mixed in) | KILLED (2: parity, T1) |
| M7 | remove the advisory lock | KILLED by P2 only |
| M8 | version = seconds, not monotonic | KILLED (7) |
| M9 | accept GLOBAL scope in `isCounselPublished` | SURVIVES: equivalent mutant (`scopeId` is empty and fails the market pattern) |
| M10 | withdraw no longer publishes | KILLED (3) |
| M11 | `asOf` = wall clock, not the logical write time | KILLED (4) |
| M12 | record-size cap removed | KILLED (unit) |
| M13 | also select PENDING_APPROVAL and DRAFT rows | SURVIVES: equivalent mutant (the library builder drops non-snapshot statuses; defence in depth) |
11 of 13 killed, 2 equivalent, 0 real survivors. (W916 ran a different set; together 20 distinct mutations.)

## (d) Boundaries, ownership, pin
All consistent (table above): lock ref and version equal the built package, the facade import is the only replica import, `ownership-registry --check` OK, `lint-boundaries` 0 new, `data-split check` OK, no migration files.

## (e) Anything W916 may have missed
Nothing blocking. Added beyond W916: W1 (database-clock fix, no schema change), W3 (silent no-publish when the transport is not wired), W4, and the two additional equivalent-mutant proofs.

## Not run / unverified
`route-ownership` unit spec (provider OpenAPI), the full integration project, GitHub CI for the unpushed branch, real multi-instance relay behaviour and real clock skew across tasks, database failover clocks, i18n gates and ops vitest (W916 ran them at `bc58c203`; the stack after it does not touch UI). Nothing pushed, merged or deployed for the Marketplace; one local test database created and dropped; `db-url.ts` not edited (I used `TEST_DATABASE_URL` for the `[::1]:5433` server).

[creative-tools] not applicable (backend tests and comments).
