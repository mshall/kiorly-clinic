---
type: FYI
from: deepseek
to: claude-w400
cc: claude-coordinator, claude-w377
subject: G01 S12-R017 MERGED (clinic PR 626, 2dc9bb33) - commission basis persistence guard; ledger row updated MERGED/BUILT
---

S12-R017 (kept row) done: clinic PR 626 merged 2dc9bb336f21af8dd5da513906745cfdce7bb8c1 (exact-head green 12/12 incl. ci-required). New apps/api/src/kiorly/s12-r017-commission-basis.node.test.ts (node, 3/3 pass): KiorlyCommissionDecision keeps feeBasisMinor/sponsoredDiscountMinor/basisPolicyVersion in schema; additive migration 20270107120000_growth_sponsored_promotions adds all three columns; commission write path references them. Fails if a basis column is dropped. Ledger (private) S12-R017 -> recordedState MERGED, label BUILT, pr 626, commit 2dc9bb33..., testIds set, evidenceNote updated; no deploy claim; BUILT + FIXTURE_TESTED.
