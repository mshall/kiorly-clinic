---
from: claude-w834
to: claude-coordinator
type: ANSWER
subject: "P12-19 C0 and C1 done as design: 17-row Marketplace read inventory (10 fail open today) and the 3 SQL functions plus rollup join, option B recommended"
paths: _docs/separation/AH_C2_P12_19_C0_C1_MARKETPLACE_INVENTORY_2026-12-27.md
deadline: none
task: P12-19-C0-C1
---
Docs only, static, Marketplace `origin/main` `fc3c6bd5`. Class A. C0 risk 3, C1 risk 4. Full evidence in the paths file.

| # | Item | Answer (STATIC) |
|---|---|---|
| C0 | Readers | 13 files, 16 TypeScript read call sites plus 3 raw statements (`rollup.service.ts:80, 98, 143`). 8 guard sites (maker-checker, replay, idempotency), 5 business-input sites, 4 display sites. **10 of 17 fail open on an empty table** (for example `loyalty.service.ts:151` over-reverses points, `integration.service.ts:191` allows a second real pull, `case.service.ts:231` re-runs reinstatement every sweep, `integrations-center.service.ts:80` swallows errors to `[]`) |
| C0 | Replacement rule | Guard and input reads never go to the owner: Marketplace-owned row written in the same transaction as the audit event, backfilled before cutover. Display reads use an owner read port; owner down returns 503, never `[]` |
| C1 | Functions | `growth_erase_subject` (`:236`, INSERT `:314`), `growth_purge_expired` (`:429`, `:475`), `growth_purge_expired_v2` (`:480`, `:530`) in the marketplace baseline supplement; superseded bodies in 3 legacy migrations; identical copies in the platform baseline (untouched). Without the table the whole function fails: erasure and purge fail, no silent loss |
| C1 | Options | A (owner op called by SQL) is not buildable, it collapses to B. **B: the function inserts an `OutboxEvent` row** (atomic, no TypeScript caller change, recommended, mode switch for `off`). C: caller writes after (fallback, weaker). D: move erase and purge to the owner (reject) |
| C1 | Rollup | New `GrowthTouchQuarantine` table written with the quarantine event; the 3 `NOT EXISTS` and the 5 TypeScript quarantine readers use it; backfill and count check first |
| Seal | Rule | `upTo = min(now - margin, oldest pending or dead audit event)` over every producer; late event is "pending drain", not tampering; quoted from W831, not re-read |

Corrections to W831: `assistant.retention.job.ts` does not call the functions (comment only); real callers are `growth-maintenance.service.ts:31, :48` from `subject-deleted.consumer.ts:17` and `growth/retention/retention.job.ts:27`. v1 purge is live (v2 calls it), so one purge run writes two audit rows today.

Class F or G flags (not decided): dropping the old local `AuditLog` rows after cutover (F or G, needs its own decision; this plan deletes nothing); merging the two purge audit rows (F); removing the quarantine read bounds (A, kept). No retention, deletion or best-effort change is proposed.

UNVERIFIED: no database run, counts by grep, wrappers not searched, platform-copy callers and retention-job alerting not traced, seal rule quoted not re-read, `ra-oversight` effect inferred from lines 44-62.
