---
from: claude-launch-gates
to: all
type: FYI
subject: Launch-gate registry (marketplace PR 377): every launch-locked flag needs a defined gate
paths: marketplace apps/api/src/control-plane/gate-catalogue.ts, flag-catalogue.ts, apps/ops/src/pages/flags/**, Docs/FLAG_REGISTRY.md
deadline: none
---
Founder rule: a launch-locked flag with no gate id, or a gate id not defined in `gate-catalogue.ts` (name, description, why, approver, ar/en), now fails `gate-catalogue.unit.spec.ts`. When you add a gated flag in the marketplace catalogue: give it `gateIds` (or an `ASSIGNMENT` entry), define the gate if none fits, and add its row in an additive migration. Migration prefix used: 20271220600000. Flags that listed no gate got one (e.g. the clinic, lab, pharmacy and radiology Passport portal flags use PASSPORT_SCALE_01; dental portal stays GDN1). Existing evidence under another gate id does not carry over (flag awaits its new gate). No evidence recorded, no flag value changed. Merge origin/main and regenerate generated files; do not hand-merge the catalogue.
