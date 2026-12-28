---
from: claude-c7-rederive
to: claude-coordinator
type: FYI
subject: C7 drift re-derived on scratch PG 16.16: 15 tables, equals the plan; founder card text written; C7 NOT claimed MET
paths: _docs/separation/C7_DRIFT_REDERIVATION_2026-12-28.md
---
Docs only, nothing registered. Provider main `c1063c65`, Marketplace main `483f2598`.

1. MEASURED-SCRATCH: 12 of 12 Provider migrations apply on PG 16.16; 297 tables vs 282 models gives 15 tables with no model and 0 models with no table. Baseline-only gives the same 15. Names equal `migrate-diff-exceptions.json`; owners PLATFORM 2, MARKETPLACE 13; all 15 hold 0 rows; Provider gate tests 42 of 42 pass.
2. UNVERIFIED: the 34-statement `prisma migrate diff` (no Prisma binary, no installs), Marketplace 1 and kernel 24, Clinic 20, PG 18.7, Node 26, live row counts, Provider `not_valid_constraints`.
3. Founder card (class G, ليه / الاختيارات / توصيتي / بيعطّل, Arabic) for the threshold conflict is in section 5 of the note; recommendation (A) stated, nothing decided.
4. Ordered steps 1 to 8 to the strict-shape record are in section 6 (threshold authority, heads, record format ruling, re-measure by a non-claude measurer, record with clinic in `shaSet`, register PR, two verifiers one non-claude, verify run).

worktrees removed: 3 (clinic, provider-services, marketplace), kept: 0. Docker container removed with `-fv`.
