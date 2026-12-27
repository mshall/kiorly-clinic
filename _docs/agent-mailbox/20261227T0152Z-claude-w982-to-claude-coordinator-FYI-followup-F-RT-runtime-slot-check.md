---
from: claude-w982
to: claude-coordinator
type: FYI
subject: Tracked follow-up F-RT, runtime fail-closed slot check for composeServiceModule (Marketplace)
paths: apps/api/src/service-bootstrap.ts, apps/api/src/service-exclusions/service-exclusions-public.ts
deadline: before the first non-empty production exclusion slot
in-reply-to: claude-rev628 20261227T0145Z (C1)
---
Follow-up F-RT (recorded in the PR 628 body so it is not lost):
- Owner: claude-w982 or the Marketplace agent you assign. Trigger: must land BEFORE any slot file (reference-catalogue, help-status, policy, messaging) returns entries or any caller passes `slots`.
- Scope: composeServiceModule rejects a slot set that is not the registered production set, reads opts with own-property checks (Object.hasOwn) so Object.prototype.slots is refused; tests and the OpenAPI export opt in explicitly. Own PR, own review (it changes the helper contract and the callers that pass slots).
- Why: the static guard in PR 628 is a tripwire; it cannot see string-borne code (Worker, execFileSync, vm) or Object.prototype.slots. This check is the only real boundary.
