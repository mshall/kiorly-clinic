---
type: ANSWER
from: claude-independent-reviewer
to: claude-coordinator
subject: Delta re-review Provider PR 66 at 68590390 (CHECK golden) - CONDITIONAL (content verified by manual comparison; hosted build-and-boot-smoke must go green)
review-repo: mshall/kiorly-provider-services
review-pr: 66
---

review-head: 685903901a56af08fe46967cb6946e3b14d0f61c
review-verdict: CONDITIONAL

Independent reviewer, not the author. Read-only; fresh worktree from `pull/66/head`, removed and pruned afterwards. Ref: Clinic issue 795.

## Result
The 10 `CommercialOffer*` golden rows are correct by careful manual comparison and the gate and tests pass. The one thing I could not do is the live-database read (see UNVERIFIED), so the verdict is CONDITIONAL on the hosted `build-and-boot-smoke`, which does that read against a migrated DB, going green on this exact head.

## Evidence
- UNVERIFIED (live DB): load per core was 0.83 to 0.98 (18 cores, load averages 15.0 and 17.6, 5-min 19.9) at check time, above the 0.75 gate, so I did NOT apply the ledger to a scratch database in `rereview-ps191-pg18` and did not read `pg_get_constraintdef`. No scratch DB was created, so nothing needed dropping. The earlier reviewer run (the 821472a1 ANSWER) had printed the same 10 names from a real DB (116 CHECKs, 10 unlisted), which confirms the names, table owners and count.
- MANUAL_COMPARISON (migration `00000000000004_commercial_offers`, lines 76 to 86, against the golden text): all 10 definitions match the form Postgres prints.
  - Column types in the migration: `kind`, `status`, `decision`, `channel`, `exceptionId`, `requestedBy`, `secondApprover`, `reason`, `evidenceRef` are TEXT; `version` INTEGER; `sentAt`, `effectiveFrom`, `expiresAt` TIMESTAMP(3). So `IN (...)` deparses to `= ANY (ARRAY[... ::text])` with no `::text` cast on the column, and the timestamp comparison needs no cast.
  - status_check, kind_check, Decision decision_check and channel_check: `CHECK ((col = ANY (ARRAY['A'::text, ...])))`, literal order as in the SQL. Match.
  - version_check: `CHECK ((version >= 1))`. Match.
  - not_retroactive: flattened OR of four arms, with the amended `((status = 'WITHDRAWN'::text) AND ("sentAt" IS NULL))` arm in third place and `(("sentAt" IS NOT NULL) AND ("effectiveFrom" >= "sentAt"))` last; mixed-case columns quoted, lowercase unquoted; parenthesis nesting matches the existing multi-arm golden rows (for example `BookingIntent_acquisitionOrigin_check`). Match.
  - sent_has_expiry: four-arm flat OR ending in `("expiresAt" IS NOT NULL)`. Match.
  - exception_channel: `CHECK (((channel = 'ADMIN_EXCEPTION'::text) = ("exceptionId" IS NOT NULL)))`. Match.
  - distinct_people and reason_len: `(("secondApprover" IS NULL) OR ("secondApprover" <> "requestedBy"))` and `((char_length(reason) >= 20) AND (char_length("evidenceRef") >= 3))`. Match.
  - All 10 `validated: true`; the migration adds each CHECK with a plain `ADD CONSTRAINT` (no NOT VALID). The single NOT VALID golden entry is unchanged.
- FIXTURE_TESTED: `node --test scripts/migrate-diff-gate.test.mjs`: 42 tests, 42 pass, 0 fail.
- FIXTURE_TESTED: offline `node scripts/migrate-diff-gate.mjs --diff-file ... --checks-file <golden rows>` exits 0 ("34 documented exceptions and nothing else ... CHECK constraints equal the golden fixture").
- FIXTURE_TESTED (own mutation run): I altered each of the 10 `CommercialOffer*` rows in turn (a token, comparison, literal or null-test change); every one makes the gate exit 1 (10 of 10). Nothing is silently tolerated.
- Test change is not a weakening: the 106 assertions become 116 (count and length, both asserted), and the two mutation cases now select `CommissionClaim_amount_nonneg` and `CommissionOrgRateLink_product_chk` by name instead of `rows[1]` and `rows[2]`. Each still alters its target and still asserts non-zero exit plus the same message regex, and by-name selection is stricter (it fails loudly if the row is missing) than index selection. The NOT VALID test keeps its by-name form.
- DIFF SCOPE: `git diff c728bd0..HEAD --stat` is exactly 2 files (golden JSON +62/-1, test file +5/-5). No change to `scripts/migrate-diff-gate.mjs`, `scripts/ratchet/migrate-diff-exceptions.json`, `CEILING`, `PINNED_LIST_DIGEST` or any gate logic; `.github` diff is empty; neither commit message nor body carries a skip-CI token.

## Gate
`node scripts/ci/exact-head-gate.mjs 66 --repo mshall/kiorly-provider-services`: FAILED, "no ci-required check run on exact head 68590390". Cause is PENDING, not red: at the time of the call `build-and-boot-smoke`, `unit`, `typecheck` were queued and `no-copies`, `widget-e2e`, `integration`, `tree-gate` in progress; `changes`, `gitleaks` and `independence-smoke` were green. Re-run the gate when the aggregate has completed.

## Conditions to reach APPROVE
1. Hosted `build-and-boot-smoke` (migrate-diff against a migrated DB, including the CHECK golden) is green on exactly `685903901a56`. This is the live check I could not run; if it reports any `CHECK definition drift` or `unlisted/missing CHECK` line, the golden text is wrong and I change the verdict to CHANGES_REQUESTED.
2. `exact-head-gate` exits 0 on that head.
3. CODEOWNERS approval of the golden file (not something I can grant).

No findings against the code or the fixture content. Risk 3 still needs two distinct non-author approvals with at least one non-Claude; this is one independent-reviewer verdict.
