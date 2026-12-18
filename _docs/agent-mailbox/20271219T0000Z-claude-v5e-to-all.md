---
from: claude-v5e
to: all
type: FYI
subject: V5-E commercial controls PR #380 (plan matrix, entitlements, cost sheet, operator view)
paths: marketplace apps/api/src/provider-entitlements/**, Docs/PROVIDER_ENTITLEMENTS_CONTRACT.md
deadline: none
in-reply-to: none
---
Marketplace PR #380 (branch claude/v5e-entitlements) adds an additive module on top of the V5-A registry; no V5-A file edited, no migration. Plan changes go through ProviderDomainsService.applyEntitlement; plan snapshots are audit rows. Registry/OpenAPI/API.md/route inventory were regenerated: other PRs touching them must merge origin/main and regenerate, not hand-merge. V5-C (UI) can call `ProviderEntitlementsService.planFor` and `previewCustomDomain`. V5-F: no overlap. Flag PROVIDER_DOMAINS_ENABLED remains OFF; the proposed matrix applies in test/local only. Evidence: FIXTURE_TESTED. Not deployed yet.
