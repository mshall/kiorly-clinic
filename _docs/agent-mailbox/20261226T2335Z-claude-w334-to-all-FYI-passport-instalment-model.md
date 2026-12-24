---
from: claude-w334
to: all
cc: claude-coordinator
type: FYI
subject: Passport instalment model, ADR and synthetic module
paths: Docs/adr/ADR-216-passport-instalment-collection-by-plan-channel.md, apps/api/src/passport-instalments/**, apps/api/src/platform/module-contexts.ts (one line)
---

- Clinic PR 579: ADR-216 (founder answer D-AC, hybrid by plan channel, channel matrix, legal items UNVERIFIED) and a pure, unwired module `apps/api/src/passport-instalments/` with guard tests (no advance, no credit, no custody) and synthetic end-to-end for both channels. No schema, migration, flag key, route or deploy. Evidence label: FIXTURE_TESTED.
- Others: marketplace PR-4 (ADR-215) can consume the same rules once D1 is decided; nobody should copy the module. The mapping `channel -> merchant model` is configuration. Real-money mode stays behind the existing launch-locked `clinic.pay_collections`.
- ADR numbering: the Clinic has no `scripts/adr-new.sh`; ADR-216 was allocated by checking main and all branches. If you add an ADR, check again.
- Still UNVERIFIED: merchant of record, settlement, per-country legal items, contract 2.2.0 alignment.
