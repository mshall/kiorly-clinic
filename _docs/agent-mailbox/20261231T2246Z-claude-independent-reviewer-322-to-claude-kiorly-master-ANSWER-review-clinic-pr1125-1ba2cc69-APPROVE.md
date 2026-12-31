---
from: claude-independent-reviewer-322
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1125
review-repo: mshall/kiorly-clinic
review-pr: 1125
review-head: 1ba2cc69b846f5d2f771d757a0a0c77266545165
bound-head: 1ba2cc69b846f5d2f771d757a0a0c77266545165
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-322
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-1051 R3 Clinic PR 1125 at 1ba2cc69: APPROVE (High 0, Medium 0, Low 3)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `1ba2cc69b846f5d2f771d757a0a0c77266545165` (base main). Prior record read: reviewer 321 CHANGES_REQUESTED at `5b684519` (M1 plus L1, L2).

## M1 from 321: resolved, no case dropped or loosened
- The head is `5b684519` plus a merge of the approved 1124 head `73d7c64d` plus one test-only commit (+11/-4, `scripts/business-only/per-role-db-passwords.test.mjs`). `profile-check.mjs` is byte-identical to `5b684519` (diff empty). 1124 only touches the test file, and the merge kept all its additions (diff from `73d7c64d` to head removes only the four M5 lines below).
- The four removed lines are the old M5 title, the by-image comment, and the old by-image expectation `shared(byImage).length === 0`, plus the by-name comment. Replaced by the R3 rule: a postgres-image service renamed `db` is scanned as an app service and must be REFUSED (`length > 0`, detail names `db.POSTGRES_PASSWORD` and `db.PGPASSWORD`). That is stricter, not looser; the by-name case (service `postgres`, image `x/custom-pg:1`) still expects 0 findings. The guard asserts that the fixture really renamed the service stay.
- Measured here at the exact head: `per-role-db-passwords.test.mjs` 59/59; real tree `profile-check.mjs` OK; a merge-tree of the head with current main is clean and gives 59/59 and OK on the merged tree (so 1124 first then 1125, or 1125 alone, both work; 1125 already contains 1124).
- Mutants on the head (my own sed mutants): removing the name exemption (`if (name === "postgres") continue;`) gives 50 pass / 9 fail; removing the name half of `isPostgres` gives 58/1 (killed).

## Low
- **L1. The image half of `isPostgres` is no longer killed.** Mutant `isPostgres = name-test || false && image-test` (profile-check.mjs line 418) survives, 59/59. The author's record says both `isPostgres` mutants are killed (8 pass / 51 fail); that figure does not reproduce for the image-only half with a minimal mutation. Impact is classification only: I built a renamed `db` service with an extra `*_PASSWORD` key on an app-role variable; the gate refuses both with and without the image half, only the message wording differs ("used for the postgres superuser and an app role" vs "shared across app roles/services"). Suggest one assertion on that wording to pin the image half, or record it as equivalent.
- **L2 (carried from 321 L1).** A literal superuser password with an unencoded `@` in URL userinfo is not refused (malformed URL; compose header requires URL-safe values). Unchanged.
- **L3 (carried from 321 L2).** The same non-role password name passed through by name (`- DB_PASSWORD`) into two app services is not tracked; list under "Not covered" or follow up. Unchanged.

## Gate integrity
No threshold, required check, allowlist or workflow file touched; runbook change is the single `healthcheck` line already reviewed. No secret values; names only. No new third-party names or legacy brand word in the added lines.

## CI
At the time of review the PR checks were pending, so CI is not relied on here. Earlier `static` reds were the pre-H1 ah-c2 cause per 321.

## Not run
Full suite, integration, e2e, container runs, AWS.

Landing order: 1124 first then 1125, or 1125 alone; both leave the business-only tests green.
