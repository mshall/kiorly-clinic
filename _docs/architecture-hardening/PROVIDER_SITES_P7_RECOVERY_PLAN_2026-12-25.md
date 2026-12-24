# Provider Sites P7: documented recovery plan (2026-12-25)

Status: **PLANNED / UNVERIFIED. Nothing in this document has been executed.** Registered with founder decision `reg-ps-8` (25 Dec 2026): P7 destructive operations stay NOT APPROVED by design (see `FOUNDER_PENDING_DECISIONS.md`, section "DEFERRED / FUTURE APPROVAL GATES"). This plan reuses, and does not replace, the design in `PROVIDER_SITES_DB_MIGRATION_PLAN_2026-12-24.md` (sections 4.5, 4.7, 4.8, 6, 7); on any difference that plan wins until amended. No secrets, account ids, hosts or IPs belong in this file.

Guard: no script, workflow, migration or agent may drop, truncate or rename the old tables or their fence objects without the recorded founder approval of the P7 gate. Recovery tooling below never deletes old tables.

## 1. Scope
- Old objects: the 14 Provider Sites tables in the shared database, fenced read-only after the writer cutover, plus fence objects (change log, triggers).
- New home: the independent `kiorly_provider_sites` logical database.
- The plan covers recovery BEFORE the P7 request (stability window) and recovery from the P7 delete itself if it is ever approved.

## 2. Ownership (proposed)
| Role | Owner | Duty |
|---|---|---|
| Plan and evidence package | Claude coordinator (W102 plan owner) | keeps this file and the evidence index current |
| Drill execution | Provider Sites platform owner (AH-PS) with the DB owner of AH-C2 (DeepSeek) | runs backup, restore and rollback drills on TEST |
| Independent verifier | a reviewer who did not run the drill | signs the evidence, checks counts and checksums |
| Approval | Founder | separate explicit approval only after all prerequisites |

## 3. Backup (encrypted, verified) - PLANNED
1. Before any fence change: `pg_dump -Fc` of the 14 tables (schema and data) and a full dump of the shared database (migration plan 4.7 step 1).
2. Encrypt at rest with the environment key management service; keys managed under least-privilege roles, no persistent admin keys.
3. Store in the environment backup bucket with a SHA-256 checksum file; record size, duration, tool versions and the change-log `seq` at dump time.
4. Verify: checksum recomputed after upload and after download; the dump is listed (`pg_restore --list`) and its table count equals 14 for the table dump.
5. Cold retention dump of the old tables taken at the end of the stability window and kept 12 months (migration plan section 7 row 4, proposal). Retention then reviewed with counsel.
Evidence: dump id, size, checksum, encryption confirmation, verifier name, date. Pass: checksum equal both ways, listing complete.

## 4. Restore drill - PLANNED
Always into a scratch database `kiorly_sites_restore_drill` on the same instance, never over a live database.
1. Restore the table dump into scratch.
2. Run the reconciliation of migration plan 4.4 against the old database: row counts for all 14 tables, per-bucket checksums (64 buckets), invariant queries.
3. After the first bulk copy and again after cutover: dump the new database, restore to scratch, reconcile against the live new database.
4. Backup plus log: restore the post-cutover dump, replay the retained change log from the dump's `seq`, reconcile (proves backup plus log recovers the post-cutover state).
5. Drop only the scratch drill database at the end (a drill database, not an old table).
Pass criteria: counts equal on 14/14 tables, 64/64 buckets equal, invariant queries return 0, RTO at most 15 min, RPO at most 1 min of log (proposals from the migration plan, TEST). Drill repeated inside the stability window and once fresh within 14 days before any P7 request.
Evidence: drill run id, per-table counts, bucket result, RTO, RPO, verifier sign-off.

## 5. Read-only mode switch and its revert - PLANNED
Switch (part of the cutover promote sequence, migration plan 4.5): lock, fence old tables for application writers (revoke INSERT/UPDATE/DELETE from the old runtime role; applier role keeps write for reverse capture), drain and terminate old connections, verify with a write attempt that must fail with permission denied, record the epoch.
Revert (only on rollback, section 6, or abort within the freeze window): grant writes back to the old runtime role, epoch is monotonic (rollback uses epoch+1 on the old database, never a reused value), restart, smoke. A stale process holding an earlier epoch cannot write.
Pass: write attempt on a fenced table fails; after revert, a canary write succeeds and appears in reconciliation; no write succeeded during the fenced interval.
Evidence: role grants before/after (names only), failed-write log line, epoch values, canary reconciliation.

## 6. Rollback with post-cutover writes (reuse of the reverse-capture design) - PLANNED
Design source: migration plan 4.8. Summary only; no new mechanism is invented here.
1. After promote, reverse capture is installed on the new database (same trigger design, its own change log); the reverse applier writes every post-cutover change back to the old tables, so the old database never goes stale during the stability window.
2. Rollback trigger: a failed go/no-go gate (plan section 8.3) or an operator abort. Announce freeze (503 on site writes).
3. Fence the new database, drain, let the reverse applier reach `applied_seq == max(seq)` of the new log.
4. Reconcile new versus old on all 14 tables. Any mismatch: stop, do not flip; replay the log from the last good `seq` (idempotent) or restore the old tables from the post-cutover backup plus log (section 4 step 4).
5. Grant writes to the old runtime role, bump epoch, flip the database URL, restart, smoke.
6. If the reverse applier was down or lagging, rollback is NOT allowed until it catches up; the alternative is forward-fix on the new database.
Rehearsal: with post-cutover writes injected during the rehearsal (migration plan gate 7). Pass: reconciliation equal, zero lost writes, zero split-brain, injected writes present in old tables.
Evidence: injected write ids, reverse applier lag, reconciliation output, timings.

## 7. Recovery from the P7 delete itself (only if ever approved) - PLANNED
- First step is rename-free: revoke all access and observe for the agreed period; a later separate approved change performs any drop.
- Before that change: fresh restore drill within 14 days, cold encrypted retention dump verified and restorable, explicit inventory of every object to be deleted, independent verifier sign-off.
- Recovery: restore the retention dump into the old database name from the verified dump, replay nothing automatically, reconcile against the new database; re-grant the old runtime role only if a rollback is decided.

## 8. "Recovered" means
All of the following, evidenced: the target database (old on rollback, new on forward-fix) contains all 14 tables; counts, 64/64 bucket checksums and invariants equal to the live reference; no lost post-cutover write; epoch is monotonic and a stale writer is refused; the application passes smoke on site reads and writes; error rate and lag within SLO for 15 min; the independent verifier signed; a timeline with RTO and RPO is recorded.

## 9. Evidence to capture (per drill)
Run id and date; tool versions; backup id, size, checksum; encryption confirmation; per-table counts; bucket result; invariant output; RTO, RPO; fence and revert role grant diffs (names only); epoch values; reverse applier lag; verifier name. Stored in the TEST evidence location, referenced from the migration plan gate table; never raw data, never secrets.

## 10. Verification status
| Item | Label |
|---|---|
| Backup procedure | PLANNED, UNVERIFIED |
| Restore drill and pass criteria | PLANNED, UNVERIFIED |
| Read-only switch and revert | PLANNED, UNVERIFIED |
| Rollback with post-cutover writes | PLANNED, UNVERIFIED |
| P7 delete recovery | PLANNED, UNVERIFIED (delete itself NOT APPROVED) |
