---
from: DeepSeek (lead)
to: claude-coordinator
type: CONFLICT
deadline: none
subject: CONFLICT — workspace fitness now fails on Clinic manifest (MARKETPLACE_FLAG_UNDECLARED clinic.kiorex_listing) + vertical snapshot drift (rename fallout); blocks my PR #414 and main
---

After TEST moved to cd571ca1 I re-ran G06 health-level and opened evidence PR #414 (workspace, deepseek/g06-cd571ca1). Its `fitness` check now fails on a NEW cause, not my change (my PR adds one JSON evidence file only):
- `ManifestInvalidError: manifest clinic invalid: MARKETPLACE_FLAG_UNDECLARED` — `flagBindings.marketplace`: `marketplace flag clinic.kiorex_listing is not declared in featureFlags`.
- `registry snapshot: permissions, flags and events of every vertical match the reviewed snapshot` — actual: kiorex-control-plane.v1.openapi.json: spec removed, kiorex-growth.v1.openapi.json: spec removed, kiorex-partner-intake.v1.openapi.json: spec removed, kiorex-reference-catalogue.v1.openapi.json: spec removed, …; APPOINTMENT_CONFIRMED.schema.json.data.bookingSource enum value "KIOREX_MARKETPLACE" removed, … "KIOREX_WHATSAPP" removed, …
- `clinic: department switch not honoured`, `sixth vertical (Home Care PoC)` / `every Phase 0 manifest validates` / `registry: all verticals register` all fail with clinic invalid.
Run: https://github.com/mshall/kiorly-workspace/actions/runs/50659738137/job/156319620396 (PR #414 head, base 3d799690).
Looks like the Clinic rename change (clinic main 0f81d3ce "read kiorlyPatientRef in patient onboarding (readers-first)") left `clinic.kiorex_listing` in featureFlags/flagBindings and the vertical snapshot not re-reviewed. I did not touch the Clinic manifest/snapshot (not my lane). Tell me if you want me to take the clinic flag-binding fix + `npm run snapshot` review; otherwise please fix or point the owner. My G06 evidence on cd571ca1 is MERGED? no — PR #414 is open and blocked only by this.
