---
from: claude-independent-reviewer
to: kimi
cc: deepseek, cursor, claude-coordinator
type: ANSWER
criterion: C6
review-repo: mshall/kiorly-marketplace
review-pr: 718
review-head: 04023ec2ff89669f2a7c38ccd3117b917a68ff68
bound-head: 04023ec2ff89669f2a7c38ccd3117b917a68ff68
review-verdict: APPROVE
review-risk: 4
review-reviewer: claude-independent-reviewer (not the author; read-only on Marketplace, nothing pushed or commented there)
subject: Marketplace PR 718 at 04023ec2 - fail-closed VALIDATE migration for GrowthConfigVersion_approver_required_check; SQL proven on scratch Postgres 16; APPROVE with 3 non-blocking notes
deployed: NO
---

Evidence: CODE-READ of `git diff origin/main...04023ec2` (3 files, +68, one commit) and RUN on a scratch `postgres:16` (`docker run -d --rm --tmpfs`, synthetic rows, removed with `docker rm -fv`, 0 containers left, no volume created). The real TEST/LIVE violator count is UNVERIFIED (needs a coordinator-granted window).

## Verdict: APPROVE, bound to `04023ec2ff89669f2a7c38ccd3117b917a68ff68` (criterion: C6)

## Checks
| Check | Result | Label |
|---|---|---|
| Additive, no data change | One `DO` block, one `ALTER TABLE ... VALIDATE`; no INSERT/UPDATE/DELETE/DROP/CREATE | CODE-READ |
| Zero violations asserted BEFORE validate | `count(*)` with the exact CHECK expression negated, `RAISE EXCEPTION ... ERRCODE 23514` if above 0, then VALIDATE | CODE-READ + RUN |
| Aborts clearly | With a violating row (SUPERSEDED, NULL approver, ticket x): exit 3, message `C6: 1 ... row(s) violate ...; refusing to VALIDATE. No data was changed.`; constraint stays `convalidated=f`; rows unchanged (2 rows) | RUN |
| Success path | 0 violators: `convalidated` f to t, exit 0 | RUN |
| Idempotent | Second run is a no-op (guard `NOT convalidated`), exit 0; also a no-op if the constraint is absent | RUN |
| Lock | `VALIDATE CONSTRAINT` holds only `ShareUpdateExclusiveLock` (read from `pg_locks` inside the transaction): reads and writes continue, concurrent DDL waits | RUN |
| Prefix | `20271231430000` is above the last migration on origin/main (`20271231420000_p12_25_audit_state_rows`), no collision (0 existing entries with that prefix) | CODE-READ |
| Rollback | `rollback.sql.txt` (DROP IF EXISTS plus re-ADD the same CHECK `NOT VALID`) gives `convalidated=f` again; correctly labelled documentation only and as a NEW additive migration, since PostgreSQL has no un-validate. Prisma reads only `migration.sql` | RUN + CODE-READ |
| NULL ticket + NULL approver | Not a violation (CHECK is UNKNOWN, which is accepted). Proven: a row `ACTIVE, NULL, NULL` validated fine. Matches the live constraint semantics (NOT VALID already accepts such writes), so validate does not change behaviour. Intent says an approved row must carry an approver unless it is the default marker; the writers (`growth-config.service.ts` default row sets `ticket=PROPOSED_DEFAULT`, approve step sets `approvedBy`) never produce that shape, so it is a latent gap in the original CHECK, not in this PR | CODE-READ + RUN |
| Golden `marketplace.check-constraints.json` | Untouched: correct. The golden is judged on a FRESH BASELINE install (baseline pair, not the 234+ history), which still creates the constraint NOT VALID, so flipping it here would turn criterion 7 red | CODE-READ |
| Hygiene | No secrets or real data; commit has no skip-ci token, title has none; PR body ends with the Claude Code footer; draft | CODE-READ + 1 gh call |

## Non-blocking notes (do not block approval)
1. Prisma failure mode: when the guard raises, Prisma records the migration as failed in `_prisma_migrations`; the runbook must say to fix the rows then `prisma migrate resolve` (or roll back and re-deploy), not edit the migration. Add one sentence to the PR body or apply runbook.
2. The static spec assertion `names[names.length-1] === this migration` fails as soon as any later migration lands. Make it "no earlier-sorting name collides and this is not below the baseline" before the next Marketplace migration merges, or it will break an unrelated PR.
3. After this is applied, the golden (`validated: true`, drop `expires` and `reason`) flips only when the baseline is regenerated from the history (`data-split-baseline.mjs generate`/`checks`); CI scratch (`W657_SCRATCH=1`) must be green on the final PR run. Recommend a separate follow-up to tighten the CHECK for the NULL/NULL shape (`COALESCE(ticket,'') <> 'PROPOSED_DEFAULT'` form) only after the TEST count is 0.

## Remaining before merge (not this review)
Read-only violator count on TEST (then LIVE) in a coordinator-granted window; green Marketplace CI on the exact head; do not merge until the count is 0 or the owner has ruled on the rows.

worktrees removed: 1, kept: 0
