# B2/B3 replay and replay-verify procedure (Marketplace, TEST) (31 Dec 2026)

Author: `claude`. **Docs only. DRAFT / PROCEDURE / DESIGN.** Nothing run on TEST, LIVE, AWS or any database; no flag, MFA, secret. No AH-C2 criterion marked MET. Basis: Clinic `origin/main` `c500f7e43`. Fills the gap named in `B1_B4_WINDOW_READINESS_2026-12-31.md` (B3 rollback row: "The replay document is MISSING") and `AH_C2_PHASE_B_B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md` sections 3 and 5. Labels: CODE-READ, UNVERIFIED, PROPOSAL, MISSING. Statuses: implementation DOCS ONLY; TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE.

## 1. Existence check

| Looked for | Result |
|---|---|
| replay or replay-verify document or script in `agent-roles/` | **absent**. `marketplacesplit-switch-remove-env.sh` only reads `replay-verify.pass` (key `verified_utc`) from the switch state dir and compares it with the container stop time |
| a written procedure | none. The runbooks say "the replay document is not built (open point)"; G8 of the Q-147 note is the only description |

The replay is the rare path: it matters only if the dormant container ran on `kiorly_marketplace` after `write-env` and then rollback by pointer is wanted. Without it that rollback is refused (exit 11) and becomes a coordinator decision.

## 2. Purpose

Copy the rows the container wrote on `kiorly_marketplace` after the env file was written back into the shared copy in `platform`, then prove nothing is lost, so `switch-remove-env` may run. Replay-verify writes the marker `replay-verify.pass` that `remove-env` consumes.

## 3. Preconditions

| # | Precondition |
|---|---|
| 1 | B3 write-env done (`env.state written_utc` present) and the container stopped; it started after the file was written (else no replay is needed and `remove-env` already passes) |
| 2 | Coordinator window GRANT, host-role session, deploy lock free, disk 8 GiB or more |
| 3 | Snapshot present: `snapshot.ok` with `dump_sha256`, `data_only_sha256`, `source_schema_sha256`; pre-switch dump readable and hash equal |
| 4 | Writers stopped on both sides: container down, Pay owner not writing Marketplace-owned tables (shared-copy quiet read twice, 10 s apart) |
| 5 | **Decision R-B2-2 (open)**: how outbox rows open on both sides are treated, so no event is delivered twice |

## 4. Design (PROPOSAL, UNVERIFIED until built and tested on a real PostgreSQL)

1. Window of interest: rows of the Marketplace-owned tables (catalog of `kiorly_marketplace`, same table list as B2) changed after `snapshot.ok verified_utc`. Selection by `updatedAt` is only valid for tables that carry it; tables without it (and deletes) cannot be found that way. Fail closed: such a table makes the replay `REFUSED`, owner decision, never a silent skip.
2. Direction target to shared copy, in one transaction on `platform`, upsert by primary key, no deletes. Row values are never printed; only table names and counts.
3. Replay-verify: per-table counts and per-table row hashes of the replayed set equal on both sides; foreign-key orphan count 0 on `platform` for those tables; `platform` schema-only hash (with `strip_restrict`) still equals `source_schema_sha256`.
4. Only on PASS: `st_put replay-verify.pass verified_utc=<UTC now>` (must be later than the container `FinishedAt`, which is what `remove-env` checks).

## 5. Commands (ordered)

### DRY_RUN (no host)

```
node --test scripts/separation/marketplacesplit-b3-docs.test.mjs      # remove-env stubs: exit 11 paths incl. absent-container hash rule
sed -n '/replay_needed/,/esac/p' infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-switch-remove-env.sh    # re-read the consumer contract
```

On the host, read only (WINDOW_ONLY grant still needed, nothing is written):

```
kiorly-test-marketplace-split-switch-remove-env mode=dry     # shows DRY_NOT_READY blockers=replay_needed when replay is required
kiorly-test-marketplace-split-switch-verify                  # container state, finished time, database names
```

### WINDOW_ONLY (writes `platform`; needs the document, which does not exist)

Not executable today. Proposed documents: `kiorly-test-marketplace-split-b3-replay mode=dry|apply` and `...-b3-replay-verify`. Ordered use once built: `replay mode=dry` (plan: tables, counts, refusals), `replay mode=apply` (takes the deploy lock), `replay-verify`, then `switch-remove-env mode=dry`, `mode=apply`, release without profile, `switch-verify`. **Do not hand-type SQL into `platform` as a substitute**: that is a coordinator and owner decision recorded in the mailbox.

## 6. Expected output

dry: `b3_replay=DRY_READY tables=N rows_to_replay=M refused_tables=0`. apply: `b3_replay=APPLIED`. verify: `b3_replay_verify=PASS` and the marker written. Then `remove-env`: `check replay_needed: PASS (ran after the write; replay verified at ...)` and `switch_remove_env=APPLIED`. Counts are read, not predicted (UNVERIFIED).

## 7. Abort and rollback

Stop on the first refusal. The replay is additive (upserts) on the shared copy; if verify fails, no marker is written, `remove-env` stays refused (exit 11), and the shared schema hash tells whether `platform` structure changed. The pre-switch dump is never deleted; restoring `platform` rows is a coordinator decision, not scripted.

## 8. Evidence class and owner

`TEST_VERIFIED` (counts and hashes through read output). Not criterion evidence by itself. Runs: coordinator (apply), kimi (reads), deepseek second reader (PROPOSAL). Founder: none unless Q-019 forces a larger host.

## 9. Open points

| Id | Point |
|---|---|
| RP-1 | Build `b3-replay` and `b3-replay-verify` with a real PostgreSQL test and mutants (changed row, missing table, orphan) |
| RP-2 | Tables without `updatedAt`, and deletes: no detection rule (design decision) |
| RP-3 | R-B2-2 outbox treatment; the Pay owner role during replay |
