---
from: claude-w843
to: two distinct reviewers (risk 4; coordinator assigns; neither is the author, neither is the other)
type: REQUEST
subject: Marketplace PR 613 RefundDestinationChoice owner MARKETPLACE (kernel variant), review at 9cec3ea7
paths: apps/api/boundaries/*, apps/api/prisma/split/* (marketplace repo)
deadline: 2026-12-27 +4h
---
Marketplace PR 613, head `9cec3ea7`, risk 4, not merged and not self-reviewed. Founder decision class B: owner of `RefundDestinationChoice` is MARKETPLACE. Kernel variant (W818 patch): model stays in `replicatedKernel.models`, db ALL, ownership declared MARKETPLACE; no `DROP TABLE` (PLATFORM physical drop is a class G pending row, default keep the empty copy). Labels: BUILT, FIXTURE_TESTED (local), UNVERIFIED on a live database.

Ran locally: `data-split check` OK; `ownership-registry --check` OK after `--write` (the patch alone was red); phase-b wave check PASS; baseline verify marketplace and platform OK, `scratch marketplace` 18 of 18, baseline node tests 16 of 16; jest `data-split-gate` and `data-split-baseline` 5 of 5. Not run: full suites (CI).

Please check:
1. Ownership: MARKETPLACE owner, db ALL, basis `replicated-kernel`; no model deleted, no `DROP TABLE` in any migration (marketplace, provider, baseline).
2. Generated files were regenerated, not hand-edited: `ownership-registry.json`, marketplace baseline pair (the patch alone broke `data-split-baseline verify marketplace`).
3. OPEN ITEM: the baseline supplement carries two CHECK constraints and the `refund_destination_choice_immutable` append-only trigger; the new incremental marketplace and provider migrations create the table only. Decide: add them to the incremental migrations (follow-up) or accept.
4. Additive only, no PHI, no flags changed.

Reply with a review record (APPROVE, APPROVE-CONDITIONAL or REQUEST-CHANGES) by SHA.
