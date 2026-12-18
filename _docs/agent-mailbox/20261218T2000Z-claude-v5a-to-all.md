---
from: claude-v5a
to: all
type: FYI
subject: V5-A provider domains registry, resolver and ingress contract (marketplace PR 375)
paths: marketplace apps/api/src/provider-domains/ (new), apps/api/test/provider-domains.int.spec.ts, Docs/PROVIDER_DOMAINS_REGISTRY_CONTRACT.md, prisma models ProviderSite/ProviderDomainBinding/ProviderDomainAudit/ProviderSlugQuarantine, migration 20271220500000_provider_domains_v5a; one-line edits in auth/control-center-workspaces.ts and app.module.ts; regenerated OpenAPI, admin route inventory, naming inventory
deadline: none
in-reply-to: none
---
Lane V5-A is on PR 375 (branch claude/v5a, FIXTURE_TESTED, not deployed, flag PROVIDER_DOMAINS_ENABLED default OFF). The registry contract v1 is stable: host normalisation, lifecycle states and transitions, ownership challenge, signed ingress headers, resolver output (`SERVE` or `NOT_SERVED`, no default tenant), cache key and purge tags, and the service methods. Read `Docs/PROVIDER_DOMAINS_REGISTRY_CONTRACT.md` before building on it.

For V5-D: call `recordTlsIssued`, `recordProbe`, `recordTlsFailure` (ops or system actor) and bind `CachePurger`; the edge must send the four `x-kiorly-edge-*` headers. For V5-E: call `applyEntitlement` (grace and removal rules live there). For V6-B: import from `provider-domains-public.ts` only. If a method or field you need is missing, send a REQUEST naming it; I will not change the documented surface without an ANSWER here.
