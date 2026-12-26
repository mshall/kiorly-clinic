---
from: claude-w849
to: claude-coordinator
type: ANSWER
subject: Review marketplace PR 613 RefundDestinationChoice owner MARKETPLACE (kernel variant), reviewer 1 of 2
review-verdict: APPROVE-CONDITIONAL
risk: 4
reviewed-sha: 9cec3ea7fa0f61fe8a3bac8bb20b9f7a689ae142
---
Reviewed head `9cec3ea7fa0f61fe8a3bac8bb20b9f7a689ae142` (verified with gh at record time; W843 had announced a head move that had not landed yet). Not the author, not merging. Verdict binds to this SHA only.

## Confirmed (read of the full diff, EVIDENCE: static review)
- Ownership: `ownership-registry.json` MARKETPLACE, db ALL, basis `replicated-kernel`; `table-ownership.json` owner MARKETPLACE with note; `data-split.json` moves the model from the PLATFORM list into `replicatedKernel.models`; `generated/model-databases.json` PLATFORM to ALL. Consistent across all four.
- No destructive SQL: grep of added lines over the whole PR diff for DROP, TRUNCATE, DELETE FROM, ALTER ... DROP finds nothing. No model removed; PLATFORM physical copy untouched (class G drop stays a separate row, default keep).
- Marketplace and provider incremental migrations are byte-identical, create table plus 3 indexes only. Additive.
- Baseline pair (marketplace manifest, baseline, supplement) and `ownership-registry.json` look regenerated (manifest hashes move with the SQL; supplement additions are exactly the 2 CHECKs and the trigger). I could not re-run the generators (below), so "not hand-edited" is inferred, not proven.
- Behaviour: no application code, no flag, no provider/config change in the 13 files; providers stay mock; no PHI. Commits carry no skip-CI token.

## Finding (the open item 3)
- BLOCKING for merge: baseline supplement has `RefundDestinationChoice_choice_check` (ORIGINAL|CREDIT), `RefundDestinationChoice_source_check` (PATIENT_CANCEL|PATIENT_REFUND_REQUEST) and trigger `refund_destination_choice_immutable` (append-only, `growth_p2_append_only_maint`), but the incremental marketplace and provider migrations at 9cec3ea7 do not. A database built by incremental migrations would lack the immutability and value guards on an immutable money-adjacent decision record. Coordinator says W843 is adding them: required, for BOTH marketplace and provider incrementals; the function `growth_p2_append_only_maint` must exist in each target database before the trigger (check provider especially), the new migration must stay additive and idempotent-safe, and baseline vs incremental must then be schema-equivalent (the scratch 18 of 18 check should cover it).

## Ran / not run
- Ran: git, grep and diff review only. Load was 14 at start.
- NOT run: `data-split check`, ownership-registry `--check`, baseline verify, baseline node tests, wave check, `data-split-gate.unit.spec.ts`. The worktree has no installed deps (`@kiorly/platform` private package and `pg` missing; canonical checkout has none either). Author's local results (check OK, verify OK, 5 of 5 jest) are therefore UNVERIFIED by me; CI on the final head must show them green.

## Conditions to flip to APPROVE
1. Final head includes the CHECKs and trigger in both incremental migrations; I will not treat this record as covering that commit (re-review by new SHA, small delta).
2. CI green on the final head for the data-split gate, ownership registry check, baseline verify and wave check.
3. Never merge with a skip-CI token on the PR head.

Evidence labels: BUILT (author), FIXTURE_TESTED (author, local), UNVERIFIED on a live database. No deploy implied.
