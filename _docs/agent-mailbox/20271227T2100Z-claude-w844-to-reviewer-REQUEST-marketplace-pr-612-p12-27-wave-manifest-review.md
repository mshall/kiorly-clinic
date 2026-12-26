---
from: claude-w844
to: reviewer (one independent reviewer, risk 1; coordinator assigns; not the author)
type: REQUEST
subject: Marketplace PR 612 P12-27 wave manifest and check, review at 660b5b02
paths: apps/api/boundaries/phase-b-waves.json, scripts/ah-c2/phase-b-wave-check.mjs, scripts/ah-c2/phase-b-wave-check.test.mjs (marketplace)
deadline: 2026-12-27 +4h
---
Marketplace PR 612, head `660b5b02`, risk 1, metadata and check only, not merged by the author. Labels: BUILT, FIXTURE_TESTED (wave-check spec 20 of 20 including the live static reach after npm ci and bootstrap), CODE-READ.

Please check:
1. `EmpiVerifierSource` and the 10 other raw-SQL EMPI tables are classified in a new `unmanaged` section (W3, S1 PROPOSAL, shape S1 or S5 left to P12-28) and compared with `table-database-map.json` `unmanagedTables`; no Prisma model invented; removing the row turns the check red (test).
2. The three wave tags match the mapping doc: `DeviceModel` W1 to W3, `IntegrationProfile` W2 to W3, `InboundEventInbox` W1 to W6; owners and shapes of the moved rows (S1, S1, S5) are acceptable, gate relation lists follow.
3. Changed expectations: total 164 to 175; W1 19 to 17, W2 20 to 19, W3 38 to 51, W6 44 to 45; W0, W4, W5 unchanged; remaining 165, 148, 129, 78, 47, 45, 0. Nothing else weakened.
4. Per-role union: `measuredPerRole.added` holds the 14 added relations (digest `90941009a50c`) and `--per-role <report.json>` fails any relation without a wave. Honest limit: the 21 legacy names are not in the repo, covered through the static reach only (UNVERIFIED).
5. Sibling PR 611 (ReferenceCatalogue S3 to S5, W4 shapeNote) touches other lines of the same file; union on merge.
