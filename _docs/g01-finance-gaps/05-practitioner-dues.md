# FG-05 Practitioner dues: organisation level vs statement based (design only)

Today: the owner summary figure `practitionerDues` sums `DoctorStatement` rows with status APPROVED and not paid (`totalsJson`). It is organisation scope only (a branch view is UNAVAILABLE because a statement belongs to a practitioner, not a branch). What a practitioner has earned in the period but not yet put on an approved statement is invisible, so the figure lags the real obligation by the statement cycle.

## Proposal (read model, no new money path)
- Add a second, labelled figure `practitionerDuesAccrued` (kind ESTIMATE, never added to the approved figure): for each practitioner, share of collected ledger rows of the period from the existing revenue-share rule engine, minus what already sits on APPROVED or PAID statements for the same period key.
- Reuse the revenue-share computation (the same function that builds a draft statement) in a dry-run mode that writes nothing; coverage lists practitioners without a rule and periods already on a statement.
- Branch view: a practitioner's accrued share can be attributed to the branch of each ledger row, so branch totals become possible for the accrued figure (not for statements).
- No schema change for the first slice. Optional later: `DoctorStatement.accruedAt` snapshot.

## Risks
- Two numbers for the same liability confuse owners: keep both labelled, definition names the difference (approved and unpaid vs earned and not yet on a statement).
- Rule changes mid-period change the estimate: coverage notes the rule version used.

## Open decision
Accountant: the accrual point (collected vs billed) for practitioner shares.

Estimate: 4 to 6 days. Evidence: DESIGN. BUILT by W521 (PR 662): organisation figure on the collected basis, one calendar month. Branch attribution is not built (FG-05b); a draft statement does not count as approved; the difference after an approval is counted, a locked share above the live one is counted apart, never netted.
