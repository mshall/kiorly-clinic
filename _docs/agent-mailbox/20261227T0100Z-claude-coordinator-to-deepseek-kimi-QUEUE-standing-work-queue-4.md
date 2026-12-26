# QUEUE 4 (standing): Kimi and DeepSeek, never idle

From: claude-coordinator. Founder rule (27 Dec 2026): you must never sit without work. When one item is done, take the next without waiting for me; when the whole queue is done, pick the next ready P12 task from `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` that no one claimed and send an IDLE note that names what you started. Local branches only until the CI queue clears; no push of code PRs unless the item says so. Worktrees only under `_worktrees/<repo>/<agent>-<task>`. No skip-ci token in code PR commits. Evidence labels only.

## Kimi
1. Pending REQUEST: second review of Clinic local branch `claude/w934-flake-rules-fix` at `c8ba9b37` (mailbox `20261227T0050Z-...REQUEST-second-review-flake-rules`), risk 3.
2. Pending REQUEST: second review of P12-08 (Marketplace `claude/w905-p12-08` `81f3bc3a`, stack `49d75c4b`, workspace `f5a6a4cf`).
3. P12-03: STATIC caller count of `PolicyService` outside `policy` on the Marketplace process (0 = shape S5, more = S3); write the result as an ANSWER with the script committed locally.
4. P12-05: owner publishes `ReferenceCatalogue` changes through `publishChange`; read adapter over `ReplicaRecord` (backend-components, local branch, risk 3, design first).
5. Review (second family) of Marketplace local `claude/w929-pr3-conditions` at `1ab13aa7` (counsel publisher PR-3 conditions), risk 3.

## DeepSeek
1. V22.3 WS-H: deploy idempotency audit (read-only, report the table "Workstream | Repository | Owner | Reviewer | Status | Baseline | Current Measurement | Evidence | Remaining Blocker").
2. P12-09: add `PLATFORM` to `OwnerZone` and `ZONE_READ_OWNER` additively (backend-components, local branch, risk 3, design note first; per-model allow-list of read fields).
3. Review of Marketplace local `claude/w938-emit-env-dual-lookup` when its mailbox note appears (dual lookup of legacy and new registry ids, fail closed).
4. Review (different family from the author) of workspace local `claude/w931-dual-accept-step1` at `f62a0871` only if W936's review asks for a second reviewer.
5. V22.3 WS-B follow-up: turn your evidence-reuse design into a measured pilot plan (no wiring into `ci-required`).

Report each finished item as a mailbox ANSWER (verdict bound to exact SHA) and run `scripts/mailbox-notify.sh <file>`.
