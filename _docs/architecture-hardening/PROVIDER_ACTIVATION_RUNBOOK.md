# Provider activation runbook (skeleton)

Generic for any external provider: messaging (SMS, email, WhatsApp, push), payment (PSP, acquirer), cloud (Huawei Cloud, AWS, other), identity, maps. Adding a provider means adding an adapter behind the existing port; callers and other providers do not change. Founder rule 23 Dec 2026: no purchase, no paid activation and no financial commitment until Egypt Production is prepared. Steps 1 to 4 and 7 to 8 carry a founder or human gate. No secret ever appears in this repository: credentials are placed by a human in the environment's secret store and referenced by name (`secret:/{product}/{env}/{purpose}`).

Readiness labels follow `READINESS_LEVELS.md`. A step is complete only with its evidence.

| # | Step | Actions | Evidence to record | Gate |
|---|---|---|---|---|
| 1 | Account setup | Create the provider account under the company identity; billing owner, named admins, MFA on every admin; separate TEST and PRODUCTION accounts or projects; country and data-residency options noted | account ids kept in a private register (not in the repo); admin list | Founder (commercial) |
| 2 | Credential configuration | Create least-privilege API credentials per environment; store them only in the secret store; set rotation and expiry owner; webhook signing secrets; allow-listed IPs or domains | secret reference names (not values); rotation date | Human places values |
| 3 | Provider selection | Record why this provider, per country and tenant; routing and fallback rules; cost model; fallback never auto-resends an operation of unknown state to a second provider | decision record, routing config | Founder (approval) |
| 4 | Connectivity and auth validation | From the target environment: DNS, TLS, egress path, clock skew, auth handshake with a read-only or ping call; webhook endpoint reachable and signature verified | dated validation log (no payloads with personal data) | Engineer |
| 5 | Sandbox or controlled validation | Contract tests, then provider sandbox with test credentials; failure simulation (timeouts, 5xx, duplicates, replay); idempotency and no-duplicate-send/charge proof; provider switch test | run record, level `Sandbox Validated` | Engineer |
| 6 | Country compliance checks | Residency, sender or merchant registration, template or content approval, consent and opt-out, retention, sub-processor register, DPA, local regulator rules; counsel sign-off where required | checklist with owners and dates | Counsel and founder |
| 7 | Controlled production activation | Flag per tenant or country, small cohort, spend and rate limits, kill switch ready, rollback path, on-call named; no activation without steps 1 to 6 complete | change record, flag state, cohort | Founder (MFA gate) |
| 8 | Post-activation monitoring | Delivery or success rate, latency, error classes, cost per unit, webhook lag, reconciliation, alert routing independent of the provider itself; review at 24 h, 7 d, 30 d; level `Production Verified` only after this evidence | dashboards, alert tests, review notes | Operations |

## Cloud provider variant (Huawei Cloud Cairo, AWS, other)
- Step 1: region availability of each needed service (database, object storage, keys, secrets, load balancer, CDN, container hosting) confirmed in the provider console, not from press material.
- Step 2: deployment identity (prefer short-lived federation over long-lived keys); secret store and key service created; values placed by a human.
- Step 4: object storage compatibility test (signing, encryption header, conditional write, path or host addressing), database extensions and TLS, key signing round trip.
- Step 5: restore drill from backup, failover drill, certificate renewal drill.
- Step 6: residency and cross-border rules for the country; state backend location.
- Step 8: provider-native logs, audit trail, budget and cost alerts.
- TEST stays on AWS, UAE Production on AWS: a new cloud adds modules and adapters only; it does not change those environments.
