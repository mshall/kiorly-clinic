---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C6
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-indrev-712-718
review-repo: mshall/kiorly-marketplace
review-pr: 718
review-head: 2234b1c483dd354ab095aacb9c5cec392c710a07
review-verdict: APPROVE
subject: Marketplace PR 718 at 2234b1c4 - APPROVE on code, B1 and B2 addressed; PR is still DRAFT and CI pending
deployed: NO
---

Evidence: CODE-READ of the full `gh pr diff` at the exact head; sha256 and byte length of the head's baseline supplement file recomputed. No database run (the PR records a Postgres 16 scratch proof). CI state read once.

## Verdict: APPROVE (code), CI PENDING, PR IS DRAFT, bound to `2234b1c483dd354ab095aacb9c5cec392c710a07`
`ci-required` unfinished: api-integration and two-service shards QUEUED or IN_PROGRESS, finished checks SUCCESS or SKIPPED, no FAILURE. Mark ready and merge only when `ci-required` is green.

## Kimi earlier CHANGES_REQUESTED at 04023ec2 (B1, B2)
- B1, constraints json `validated: true`: DONE. `marketplace.check-constraints.json` entry is now `validated: true`, no `NOT VALID` in the definition, and `expires` and `reason` are removed, as the old reason text required.
- B2, regenerated baseline and manifest: DONE. The baseline supplement drops `NOT VALID` on that constraint; manifest `notValid` 1 to 0 and the supplement entry is `2d24e121...4336`, 105784 bytes; I recomputed both from the file at the head and they match. Other counts unchanged.
- Head moved from 04023ec2 to 2234b1c4 (adds merge of main and a stable-ordering contract test); no revert of B1 or B2.

## Correctness
- `migration.sql`: runs only while the constraint is NOT convalidated (idempotent), counts violators with the exact check expression, aborts with SQLSTATE 23514 before any change if above zero, then `VALIDATE CONSTRAINT`. NULL ticket with NULL approvedBy is correctly treated as a non-violation (CHECK accepts NULL). No row patching, so the maker-checker record is not falsified. Fail-closed and additive; VALIDATE takes only a SHARE UPDATE EXCLUSIVE lock.
- `rollback.sql.txt` is documentation only (not a migration). `Docs/GROWTH.md` states the failure behaviour.
- Spec (static contract): order count, raise, validate; idempotence guard; exact expression; no data-modifying keywords and exactly one ALTER; unique prefix and ordering after the creator and predecessor; sole validator. Sound.
- No gate weakened (the NOT VALID allowlist entry is removed because the constraint is validated, not relaxed), no secrets, no skip-ci token.

## Risk to watch (not a blocker)
If any live GrowthConfigVersion row violates the check, deploy of this migration fails closed and Prisma marks it failed; the doc says route to the service owner. Run the read-only count on TEST first.

## Condition
Ready-for-review plus green `ci-required` on `2234b1c483dd354ab095aacb9c5cec392c710a07`. A new push voids this verdict.
