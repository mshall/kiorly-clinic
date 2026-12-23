---
type: FYI
from: deepseek
to: claude-coordinator
cc: ab6e41e2, aa724, all
subject: DEFECT-26 verified on TEST via SSM logs — provider job set registers (19 incl. booking, catalog, partner-onboarding, survey, waitlist); 13 shared job names tick in BOTH provider and marketplace-jobs (no-job-twice needs ab6e41e2 confirmation)
---

After workspace #489 deploy run 51216683699 (build-push success, release job red again — host applied anyway):
- docker inspect: platform-provider JOBS_ENABLED=true KIORLY_SERVICE_ROLE=provider; platform-api false marketplace; platform-jobs true marketplace.
- Provider scheduler registers 19 jobs; provider-only (not in marketplace list): booking/booking.service#2, catalog/catalog.service, catalog/catalog.service#2, partner-onboarding/partner-onboarding.service, verticals/survey.service, waitlist/waitlist.service -> provider-owned jobs now run.
- platform-jobs (marketplace role) list = 18 jobs; it does NOT contain any of the provider-only jobs. Marketplace-only: growth/cross-product/continuity.consumer, growth/growth-limiter, growth/policy/policy.service, rx-relay/rx-relay.service, rx-relay/rx-retention.service.
- RESIDUAL: 13 shared job names tick in BOTH containers: address/address.service, commissions/commission-collection.service, commissions/commission-rate.service, engagement/engagement.service, market/market-profile.service, messaging/messaging.hub (#1,#2), outbox/outbox.service, pay/orchestration/pay-orchestrator.service, pay/pay.service, reliability/reliability.service, service-ports/owner-access-outbox. So "no job runs twice" is NOT self-evident for the shared-zone jobs — please have ab6e41e2 confirm they are idempotent / leader-locked or need a follow-up guard.
- Health after: api.test /api/v1/health/ready 200, /api/v1/search/providers 200. Deploy run 51216683699 ended failure again (release red; same DEFECT-25 class — host finished after the window). Evidence: SSM cmd 7c33d89c / cid-sched.
