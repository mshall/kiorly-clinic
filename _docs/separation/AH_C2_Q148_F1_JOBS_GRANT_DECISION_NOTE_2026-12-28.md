# AH-C2 F1 follow-up: what the `jobs` role may touch, and which credential container jobs use (decision note, 28 Dec 2026)

Author claude (Q-148). **This note prepares a decision; it does not make it.** The decision and its class belong to the coordinator's class D to G handling (privilege scope of a database role, with money-adjacent consequences in option D). No grant, document, config or flag is changed by this note. Evidence labels: MEASURED-SCRATCH (the Q-148 matrix report `AH_C2_Q148_ROLECHECK_MATRIX_MARKETPLACE_PLATFORM_2026-12-28.md`), DOC-READ (a design document that itself cites code, not re-read in code by me), UNVERIFIED.

Reading of "F1": finding F1 of the C3 report (platform `jobs` held `InboundEventInbox` and `PayWebhookInbox`) is **closed** in the committed documents: `AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md` ruled class A, and the Q-148 run measures `c13 = 0` and jobs on exactly `InboxEvent` and `OutboxEvent` on both databases. What stays open is the follow-up question that note left to the design phase: **what scope should `jobs` have, and which credential do the container's jobs run with** (O-J2 in `AH_C2_SCHEDULER_JOBS_OWNERSHIP_DESIGN_2026-12-28.md`, section 8).

## 1. Facts

| # | Fact | Evidence |
|---|---|---|
| 1 | `kiorly_marketplace_jobs` and `kiorly_platform_jobs` hold SELECT, INSERT, UPDATE, DELETE on `InboxEvent` and `OutboxEvent` only (2 of 315 and 2 of 179 tables), no TRUNCATE, TRIGGER or REFERENCES | MEASURED-SCRATCH, matrix report section 3.1 |
| 2 | The relay class R is three tables, not two: `OutboxEvent`, `InboxEvent` and `OwnerAccessIntent` (replicated kernel tables, one copy per database; job B12 `service-ports/owner-access-outbox` reads and updates `OwnerAccessIntent`). `OwnerAccessIntent` exists in both baselines (1 `CREATE TABLE` each) and **`jobs` holds no privilege on it** | DOC-READ scheduler design lines 17, 43, 116; baseline `CREATE TABLE` count MEASURED; the grant gap MEASURED-SCRATCH (sweep: jobs reaches 2 tables) |
| 3 | No code selects a `jobs` login: with one `DATABASE_URL` a process connects as whatever credential its env file holds; today that would be the runtime role | DOC-READ (C3-F1 note section 3; design O-J2), UNVERIFIED for the future wiring |
| 4 | The container jobs planned for steps J3 to J5b (recompute, expiry sweeps, outbound sends, M+X jobs that also write `AuditLog` and other kernel tables) write tables far beyond the outbox pair | DOC-READ design section 3 and steps J3 to J5b |
| 5 | The platform Pay inbox drain (`pay-webhook-inbox.service.ts`) needs UPDATE on `PayWebhookInbox`, INSERT on `AuditLog` and the PSP apply writes (money tables) | DOC-READ C3-F1 note section 3 |

Consequence of facts 2 and 3 together: **a relay that really connected as `jobs` would be denied (`42501`) on the owner-access relay today.** Either the relay-only process runs as `runtime`, or the `jobs` grant misses one table. This is the concrete gap the decision has to close.

## 2. Options

| Option | What it is | Grant change | Risk | Rollback |
|---|---|---|---|---|
| **A. Keep as is, jobs run as runtime** | The container's jobs (relay included) use the one `DATABASE_URL`, i.e. the runtime credential. The `jobs` role stays created and unused | none | Every job holds the request path's full DML on all 314 tables; the `jobs` role gives no isolation and the documents describe a role nobody uses. No new privilege | nothing to undo |
| **B. Relay-only process uses `jobs`, the rest runs as runtime** (recommended) | A second, relay-only process (O-J1) is started with its own env file holding the `jobs` login; T1 to T3 container jobs stay on the runtime credential. To make the relay work, add `OwnerAccessIntent` (DML) to the jobs list **in the same change** as the matrix config (`jobs: [...]`), the grant-doc `FOREACH` array, and the reverse script | one table added to `jobs` per database (3 relay tables); the `c13` allowance and the `g04` expectation move with it | Small: one more table (an intent queue, no money, no `AuditLog`); a misconfigured env would run the relay as runtime (same as A). The matrix and `--grant-diff` catch a document and config that disagree (`g04`, `c13`) | revert the three files in one PR; the reverse script already removes LOGIN, and a re-apply of the previous document restores the grants |
| **C. Widen `jobs` to the container jobs' tables, per job** | After the U3 read of each job, grant the exact tables each T1/T2 job writes to `jobs` and run the container's jobs as `jobs` | many tables, varying per job; M+X jobs also need `AuditLog`/kernel tables, which the Marketplace database does not own | Largest privilege change; a per-job grant list drifts from the code; T3 jobs (outbound effects) would hold write access on more tables. Needs a new matrix config per job set | per job: revoke and re-run the matrix; slow |
| **D. Platform `jobs` drains the Pay inbox** | Give `kiorly_platform_jobs` UPDATE on `PayWebhookInbox`, INSERT on `AuditLog`, plus the PSP apply writes | money-adjacent | Highest: money tables on a low-privilege automation role, against the Pay-owner single-writer rule (C3-F1 note section 2) | revoke the three grants; the Pay drain keeps running as runtime today, so nothing depends on it |

## 3. Recommendation (the author's, not a decision)

**Option B**, and not C or D now:

- It keeps `jobs` meaning what the documents say (queue relay only) and makes it usable: today the relay would fail on `OwnerAccessIntent` (fact 2).
- It adds one non-money table per database and is covered by the existing tooling: the matrix config, the grant-doc array and `c13` change together; `--grant-diff` (`g04`) and the scratch matrix prove it, and the kill proofs still hold.
- It does not touch the container's other jobs (they keep today's behaviour, option A for them), so no new privilege is given to an outbound-effect job.
- Option C can be reconsidered per job after the U3 read, with a measured need and the same red-first matrix change; option D is a class-gated money-adjacent decision and is not needed to proceed.

## 4. What it blocks and what it does not

| Item | Effect of leaving this undecided |
|---|---|
| Role creation and the matrix on TEST (B1, B4) | **not blocked**: the documents already create the roles; B (if chosen) adds one table name to each document and config before B1 |
| Step J2 (relay in the container, O-J1) | **blocked on this decision only if the relay is meant to use the `jobs` login**; if the relay runs as runtime (option A) J2 does not wait on the grant, and the `jobs` role stays idle |
| Step J3 and later (container jobs) | **blocked on O-J2**: they run as runtime under A and B, as `jobs` only under C |
| Criterion 3 | not affected (it counts denials of the current documents) |
| Pay inbox drain on platform | not affected (stays as runtime) |

## 5. If option B is chosen (not done here): the minimal change

One Clinic PR, class and tier set by the coordinator: (1) add `'OwnerAccessIntent'` to the `FOREACH ARRAY[...]` of `marketplacesplit-roles-apply.sql` and `platformsplit-roles-apply.sql`; (2) add it to `CONFIGS[].jobs` for both databases in `rolecheck-matrix.mjs` (the matrix then asserts it as a jobs cell and `c13`/`g04` follow); (3) update the reverse scripts and the pinned expectations; (4) re-run the two commands of the Q-148 report (`--grant-diff`, `--scratch-doc` with the four mutations). Not part of Q-148 because it is a privilege widening.

## 6. Not verified

- That the relay really reads `OwnerAccessIntent` in the vendored backend-components at the pinned SHA (DOC-READ only); verify in code before ruling.
- Which credential a second relay-only process would be given by the host (UNVERIFIED, B1 and B3 runbooks).
- No TEST or LIVE run. Four statuses: implementation `NOT_APPLICABLE` (note only); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: analysis note.
