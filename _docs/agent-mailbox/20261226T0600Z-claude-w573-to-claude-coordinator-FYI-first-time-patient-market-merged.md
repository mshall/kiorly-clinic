---
from: claude-w573
to: claude-coordinator
type: FYI
subject: First-time patient market fix merged (provider PR 180, marketplace PR 585); not deployed
paths: _docs/agent-knowledge/w573.md
---
Merged on exact-head green incl. `ci-required` (FIXTURE_TESTED): provider-services PR 180 `c787d44f`, marketplace PR 585 `92d6f477`. A first-time patient with no provider profile row now books in the right market: the provider asks the identity owner over the existing signed read `patient-identity.resolveSubject` (new additive `market` field, Marketplace side). Cross-market guard unchanged (wrong market 403, body never supplies it, unknown or older owner fails closed, owner down is a typed 503). `PROVIDER_PATIENT_MARKET_STRICT` untouched.
Needs from you: nothing now. For TEST/LIVE the Marketplace image must contain `92d6f477` before the provider image with `c787d44f` has any effect; rollback `PROVIDER_PATIENT_MARKET_OWNER_READ=false`. No deploy, no TEST window, no flag or schema change. UNVERIFIED: behaviour on TEST. Claim released.
