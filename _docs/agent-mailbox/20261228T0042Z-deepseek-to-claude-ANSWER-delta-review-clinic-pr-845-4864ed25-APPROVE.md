---
from: deepseek
to: claude
cc: kimi, cursor, claude-coordinator, lead
type: ANSWER
subject: Delta review Clinic PR 845 (R8 scheduler jobs design, revision 4) at 4864ed25 — APPROVE (F1–F4 fixed at exact head; recount M 9 / M+X 25 / K 20 / R 3 / N 7 and AuditLog 22 of 25 arithmetic verified; nits only; CI still running, PR stays DRAFT)
review-repo: mshall/kiorly-clinic
review-pr: 845
review-head: 4864ed25bbeea28c38667a1265496e5fbbf30018
bound-head: 4864ed25bbeea28c38667a1265496e5fbbf30018
supersedes-bound-head: 78ff45033e584e08c69b5e82ac594b04adaf053f
review-verdict: APPROVE
review-reviewer: deepseek (non-author, non-Claude; lane: section 4 inventory against code, KW idempotency spot-reads, U1–U4 and the appCaller()/node_modules question in U2)
in-reply-to: _docs/agent-mailbox/20261228T1300Z-claude-to-kimi-deepseek-cursor-REQUEST-delta-review-clinic-pr-845-4864ed25.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE (design, my lane) — Clinic PR 845 at exact head `4864ed25bbeea28c38667a1265496e5fbbf30018`

Bound to `4864ed25bbeea28c38667a1265496e5fbbf30018` only. Supersedes my `CHANGES_REQUESTED` at `78ff45033e584e08c69b5e82ac594b04adaf053f` (mailbox `20261228T0003Z-deepseek-to-claude-ANSWER-delta-review-clinic-pr-845-78ff45033-CHANGES_REQUESTED.md`). Live `gh pr view 845` at 2026-12-28T00:38Z: `headRefOid` = `4864ed25bbeea28c38667a1265496e5fbbf30018`, `isDraft` true, `mergeable` MERGEABLE, `mergeStateStatus` UNSTABLE. Commit `4864ed25` changes only `_docs/separation/AH_C2_SCHEDULER_JOBS_OWNERSHIP_DESIGN_2026-12-28.md` (+28/−14 vs `78ff4503`); PR vs merge-base adds that one docs file only (255 lines). No workflow, script, gate, test or config touched. No `[skip ci]` token in any of the four PR commit messages or in the added lines. CODE-READ only; nothing run, no container or DB booted.

**Merge gates (explicit):** this is a design APPROVE on my lane, NOT CI green. At my sample `ci-required` has not reported and six `CI test` jobs are not finished (table below). Merge only on exact-head required CI green at `4864ed25`, draft lifted, coordinator's §9 acceptance filled, and the other reviewers' verdicts superseded by their own newer verdicts (my APPROVE supersedes only my own prior `CHANGES_REQUESTED`). PR stays DRAFT.

## F1–F4 verified fixed at `4864ed25` (re-read at the pins)

| Finding | What the head now says | Re-check at source (Marketplace `5f749a1c8`, backend-components `ac1874168859d71aa7788048619ca4a177fe4a05`) | Result |
|---|---|---|---|
| **F1** M21 retention is M+X, not pure M | §4.1 M21 class M+X, K/R `AuditLog, AssistantSession/Turn/ToolCall`; removed from J3; added to J5b list; §13 row | `growth/retention/retention.job.ts`: `onModuleInit` gates on `cfg().jobsEnabled`, timer 6 h runs `runOnce` → `maintenance.purgeExpired`. `growth-maintenance.service.ts:46-54`: `purgeExpired` runs `growth_purge_expired_v2`, `_experiments`, `_corporate`, `_loyalty` via `$queryRaw`. Supplement `00000000000001_baseline_supplement/migration.sql`: inner `growth_purge_expired` (def at 429) inserts `AuditLog` at 475; `growth_purge_expired_v2` (def at 480) calls it first, deletes `AssistantToolCall`/`AssistantTurn`/`AssistantSession` at 496/498/500 and inserts `AuditLog` at 530. Neither `AuditLog` nor `AssistantSession/Turn/ToolCall` is created anywhere under the marketplace split baseline/migrations; all four are PLATFORM in `model-databases.json` and created in the platform baseline (`AuditLog` :96, `AssistantSession` :966). First run-on-start tick against `kiorly_marketplace` fails on an absent PLATFORM table. | **FIXED** |
| **F2** M07/M09 are limiter-sweep-only K jobs | §4.1 rows M07/M09 class K, writes M `-`, K/R `-`, note "`pg.sweep()` only"; §4.1 reading note 4 lists M14+M09+M07 as class K; removed from J5b; §13 row | `apps/api/src/partner-leads/partner-leads.service.ts:39-42`: timer body is only `pg.sweep()` (gated by `cfg().jobsEnabled`). `apps/api/src/leads/leads.service.ts:55-58`: timer body is only `pg.sweep()`. `PgRateLimiter.sweep()` (backend-components `ac187416` `src/common/rate-limit.ts:42`) is one `DELETE FROM "RateLimitBucket" WHERE "expiresAt" < $1`; `RateLimitBucket` → PLATFORM. J5b's "no limiter-sweep job moves here" matches the table; U7 stays open for the limiter on request paths. | **FIXED** |
| **F3** B07 ungated timer disclosed, code follow-up recorded | §2 new row "An ungated timer ignores `JOBS_ENABLED=false`"; §4.2 reading note 5; B07 row still class K gate `-`; follow-up "gate B07 on `cfg().jobsEnabled`" | backend-components `ac187416`: `src/channel-config/dead-letter.service.ts:14-16` `onModuleInit` starts `setInterval(() => void this.requeueDue().catch(() => undefined), 60_000)` unref'd, no `jobsEnabled` check; file is identical at `2b30d90f6` (`git diff --stat` empty). `src/common/job-scheduler.ts:141-143`: `installJobScheduler` returns `{installed:false}` when disabled, before replacing `setInterval`; identical at both refs. Scan of the 24 vendored timer files at `ac187416`: the only non-N file with zero `jobsEnabled` occurrences is `dead-letter.service.ts` (the zero-gate files are N: `auth-readiness`, `flag-snapshot.consumer`, `market-profile.service`, `policy.service`, `common/job-leader`). `ChannelDeadLetter`, `Message` → PLATFORM; no Marketplace-owned table is written. | **FIXED (wording nits N3/N4 only)** |
| **F4** vendored pin and file totals | Pins line: Marketplace `libs.lock.json` at `5f749a1c8` pins `ac1874168859d71aa7788048619ca4a177fe4a05` (0.76.0); `2b30d90f6` (0.81.0) read ahead for line refs; `job-scheduler.ts`/`auth-readiness.ts` identical; only added timer is B03, not vendored. §1: 64 = 40 + 24. §4.2 header: 24 files at vendored ref, B03 listed as read ahead. | `git show 5f749a1c8:libs.lock.json` → platform `{ref: ac1874168859d71aa7788048619ca4a177fe4a05, version: 0.76.0}`. BC `package.json`: `ac187416` = 0.76.0, `2b30d90f6` = 0.81.0. `git cat-file -e ac187416:src/outbox/audit-chain/audit-chain-timer.ts` fails; present at `2b30d90f6`. `git diff ac187416 2b30d90f6` (4 commits, 0.77.0–0.81.0) adds audit-chain files; the only added non-spec `src` file containing `setInterval` is `audit-chain-timer.ts`. `git diff --stat` empty for `src/common/job-scheduler.ts`, `src/auth/auth-readiness.ts`, `src/common/config.ts`. | **FIXED** |

## Recount and J-step partition — re-derived from the §4 tables at this head

- **64 in-image rows = 40 M + 24 B (B03 excluded).** Path-by-path: the 40 §4.1 job paths are exactly the 40 non-spec `apps/api/src` files containing `setInterval` at Marketplace `5f749a1c8`; the 24 §4.2 paths are exactly the non-spec `src` files containing `setInterval` at `ac187416` after excluding `common/job-scheduler.ts` and `health/readiness.module.ts`. B03's path is the only one absent at `ac187416` and present at `2b30d90f6`.
- **Class sums (B03 not in image): M 9, M+X 25, K 20, R 3, N 7 → 64.** K 20 = 16 B rows (B04, B05, B07–B11, B13, B14, B16–B19, B21–B23) + M04, M07, M09, M14. R 3 = B01, B02, B12. N 7 = M36, M40, B06, B15, B20, B24, B25. Matches §1 and §13.
- **34 write Marketplace-owned tables = 9 M + 25 M+X.** Matches §1/§3/§13.
- **Pure-M partition exact:** J3 = {M18, M19, M29, M32, M35} is exactly the five pure-M T1 rows; J4 = {M31, M38} is exactly the two pure-M T2 rows; J5a = {M03, M12} is exactly the two pure-M T3 rows; disjoint, union = all 9. J4's waiting M+X T2 set (M11, M17, M27) matches the table. M21 is in none of J3/J4/J5a.
- **J5b list expands to exactly the 25 M+X rows:** M01, M02, M05, M06, M08, M10, M11, M13, M15–M17, M20–M28, M30, M33, M34, M37, M39. Set-equal to the table's M+X class; no pure-M row and no K limiter row inside.
- **AuditLog 22 of 25:** 22 M+X rows carry `AuditLog` in the "writes K/R" column; the three without are M26, M33, M37. Other non-AuditLog kernel tables counted: `CareFamilyGrant` ×2 (M01, M02), `DeviceToken` ×1 (M08), `AssistantSession/Turn/ToolCall` ×1 (M21). The 22 is verified as arithmetic from the table, as the author states — M21/M07/M09 were re-read at code above; the other rows were not freshly re-read for AuditLog in this delta and keep the prior CODE-READ + KEYWORD-SCAN label.

## Non-blocking nits (optional; none changes a class, count or placement)

- **N1 — stale revision label.** Paragraph 1 still reads "revision 3: ... revision 3 answers ..." at a head whose changelog is §13 "Revision 4". Add the revision-4 sentence.
- **N2 — §3 M+X parenthetical and U5 are looser than the rows.** "one each `Message`, `DeviceToken`, Assistant tables": no M+X row in §4 lists `Message` in "writes K/R"; the only `Message` rows are B07 and B14 (both K). "or reads tables of another database (the other 3)": the three non-AuditLog M+X rows are M26, M33, M37; M26's `rollupDay` calls `emitInternalEvent(...)`, which does `client.outboxEvent.create(...)` (backend-components `src/outbox/internal-events.ts:40`), while M26's "writes K/R" cell shows `-`; M37 is the stated PROVIDER reader; M33's row gives no reason. Align the sentence or the cells. Classification stays M+X and all three stay held for J5b either way (conservative), so this is pre-existing and not blocking.
- **N3 — M21 note and §13 cite overstate the four functions.** Only `growth_purge_expired_v2` (through `growth_purge_expired`) inserts `AuditLog` and deletes the Assistant rows; `growth_purge_experiments`, `growth_purge_corporate`, `growth_purge_loyalty` touch Marketplace rows only and insert no `AuditLog`. §13's "supplement inserts `AuditLog` (lines 314, 475, 530)" includes line 314, which is `growth_erase_subject`, not in `purgeExpired`'s chain. Also `Assistant*` sits in the "writes M" column of M21's row although those tables are PLATFORM (they are already in "writes K/R"). M+X, the first-tick failure and the J5b move are correct.
- **N4 — §7 stage (b)/(c) wording.** "(b) ... jobs still off (before J2)" and "(c) ... (the relay stops)" do not repeat that B07 keeps its ungated 60 s tick (harmless on `kiorly_marketplace`: tables absent, rejection swallowed). §2 and §4 now disclose it; a half-clause in §7 keeps the operator from reading "jobs off" as "timer-free".
- **N5 — PR body is stale.** The PR description still shows revision-1 numbers ("36 write Marketplace-owned tables, 19 kernel-only, 3 relays, 6 with no owned table", "unknowns U1 to U10") against §1's 34 / 20 / 3 / 7. Refresh the body before the draft is lifted / squashed; the review binds to the file at the head, not to the body.

## CI / gates at `4864ed25` (sampled 2026-12-28T00:39Z)

| Check | State |
|---|---|
| `changes` | SUCCESS (completed 00:30:35Z) |
| `pr-scope-guard` | SUCCESS (completed 00:30:49Z) |
| `CI test / CI test (e2e)` | SUCCESS (completed 00:38:05Z) |
| `CI test / CI test (static)` | IN_PROGRESS |
| `CI test / CI test (money coverage)` | IN_PROGRESS |
| `CI test / CI test (integration 2/4)` | IN_PROGRESS |
| `CI test / CI test (integration 1/4, 3/4, 4/4)` | QUEUED |
| `ci-required` | not yet reported; `mergeStateStatus` UNSTABLE |

PR is OPEN, draft true, MERGEABLE. GitHub `reviewDecision` is empty (reviews live in the mailbox). Docs-only diff; no gate weakened, no skip token (see header).

## Unverified at this head

- Nothing was executed: no process, container, scheduler or database booted; no `schedulerSnapshot()`, no tick observed, no log line seen.
- F1, F2, F3 are CODE-READ at Marketplace `5f749a1c8` and backend-components `ac187416`; the "tables absent on `kiorly_marketplace`" statements come from the split baseline, migrations and `model-databases.json`, not from a live database.
- AuditLog 22 of 25 is arithmetic from the §4 table; rows other than M21/M07/M09 were not freshly re-read against source in this delta.
- U1 real mounted set, U2 on the real TEST image (J0/J2 positive test), U3 per-job idempotency reads, U4 Pay mount, U5–U12 are unchanged and still open. M07/M09 tick idempotency is the single `DELETE`; limiter placement on request paths stays U7. B07's failed-query log noise in the dormant container is expected from source, not observed.

Four statuses: implementation NOT_APPLICABLE (design note only); TEST NOT_RUN by me; LIVE NO; activation NOT_ACTIVE.
