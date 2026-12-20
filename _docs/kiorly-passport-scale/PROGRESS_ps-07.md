# Progress ps-07 (supply and demand intelligence, launch readiness, waitlist, growth measurement: sections 22, 23, 24, 27)

21 Dec 2026. Audit and honest re-baseline. The four areas were built on 17 Dec 2026 but this file was never written, so the manifest showed 15 PLANNED rows.
Code: `mshall/kiorly-marketplace` `apps/api/src/passport-scale/` (cores: `supply-core`, `readiness-core`, `launch-core`, `waitlist-core`, `growth-core`, `sensitivity-core`; services and controllers beside them), migration `20271217170100_passport_scale_supply_launch_waitlist_growth` (additive, 13 tables), plus the server-side gate in `booking/booking.service.ts`.
Evidence: PR https://github.com/mshall/kiorly-marketplace/pull/337 merged as `555a312f` (17 Dec); PR CI run https://github.com/mshall/kiorly-marketplace/actions/runs/50104902093 all jobs pass (api, api-integration 1-4, security, secrets, web); the merge is an ancestor of current marketplace `main` `527b454c`, deployed to kx-test by https://github.com/mshall/kiorly-marketplace/actions/runs/50670716698 (success, 20 Dec). I did not rerun the tests locally in this session (no `node_modules` checkout) and I did not exercise the hosted kx-test routes, so nothing here is VERIFIED_TEST.
Switches: four env vars, code default OFF, `true` in `apps/api/env/kx-test.env.template` (`PASSPORT_SUPPLY_INTELLIGENCE_ENABLED`, `PASSPORT_LAUNCH_READINESS_ENABLED`, `PASSPORT_MARKET_WAITLIST_ENABLED`, `PASSPORT_GROWTH_MEASUREMENT_ENABLED`). They are NOT control-plane registry flags (see launch checklist).
No new code was written in this session: the marketplace accepts only separation PRs, and nothing in the spec is missing that belongs elsewhere. Gaps found are listed below and handed to the coordinator as a private marketplace plan (not a PR).

## Rows

P22-R001 | DEPLOYED_TEST | PR #337 555a312f, run 50670716698 | supply report by market/city/district/specialty/service/provider type: verified, opted-in, bookable, unique slots (shared resource counted once, 10+10+7 listings give 10), gaps, price ranges, wait, freshness, unconfirmed availability, integrations, permitted demand. Unit `supply-core.unit.spec.ts` + int `passport-scale-supply-launch.int.spec.ts`
P22-R002 | DEPLOYED_TEST | PR #337 555a312f | k=5 suppression with complementary suppression, drill-down limited by role and market seats, export super-admin only with k=10, counts rounded to 5, CSV formula-safe, export audited; demand never grouped by specialty or provider type (never inferred)
P22-R003 | DEPLOYED_TEST | PR #337 555a312f | observation period, quality and missing data shown; dense, dispersed (suppressed) and zero-supply (visible gap, not suppressed) districts tested; recruitment recommendation from permitted evidence. Limit: supply comes from owner-written snapshots (`POST` snapshot inside seat markets), no automatic ingestion from the live listing or capacity ledger yet (gap G3)
P23-R001 | DEPLOYED_TEST | PR #337 555a312f | readiness index weights 20/20/15/10/10/10/5/5/5, each metric documents normalization, minimum sample, lookback, freshness, owner, version; any missing, small or stale metric gives INSUFFICIENT_DATA with reasons and sorted next fixes; scenario preview persists nothing; `automaticLaunch: false`. Hand-checked unit test (score 60)
P23-R002 | DEPLOYED_TEST | PR #337 555a312f | NOT_READY..SCALE_READY plus PAUSED from any active stage, scope by country/governorate/city/area/specialty/provider type/service, narrower scope overrides, most restrictive wins, effective time. Limit: INVITED and PILOT audiences have no resolver, so INVITE_ONLY and LIMITED_PILOT cannot yet admit a named invitee on live traffic (gap G1)
P23-R003 | DEPLOYED_TEST | PR #337 555a312f | server enforcement on marketplace booking creation, dry run writes nothing, two-person review (proposer cannot approve) for live transitions, append-only audit, targeted rollback, kill switch (one person pauses, two people release after requalification), all stages simulated only when `simulationAllowed()` (TEST). Unit `launch-core.unit.spec.ts`, int tests for climb, rollback, kill switch, audit
P23-R004 | MERGED | PR #337 555a312f, deployed with run 50670716698 | PARTIAL. Pause clears the next-slot index and bumps a listing/widget epoch, leaves bookings, refunds, records, support and provider direct operation untouched (counted before and after), and restart needs requalification plus two people (all tested). Not met: search, catalog and widget consumers do not yet read the epoch or the gate (known limit of #337; only booking, early access, shadow and V3 navigation call the launch service), so a pause does not yet hide listings in every surface (gap G2). Not DEPLOYED_TEST until G2 closes
P24-R001 | DEPLOYED_TEST | PR #337 555a312f | voluntary signup without account: city, area, broad care-type interests (no condition names), channel, language; consent, purpose, timestamp and notice version stored; contact encrypted, manage token stored as hash; edit, unsubscribe, deletion
P24-R002 | DEPLOYED_TEST | PR #337 555a312f | caps (10 signups per network per day, campaign cap), duplicates return the same answer (no enumeration), geographic targeting, suppression evaluated at send time; no free text, no medical inference, no auto-enrollment; no sender exists (dry-run decisions only)
P24-R003 | DEPLOYED_TEST | PR #337 555a312f | tests: opt-out after scheduling, region move after scheduling, repeated requests, launch gate closed at delivery time; nothing is ever sent
P27-R001 | DEPLOYED_TEST | PR #337 555a312f | versioned, purpose-scoped event dictionary with pseudonymous subjects, channel, synthetic marker and dedup fingerprint; contact, free-text health queries, document details and tokens rejected; replay idempotent, reused id with different content refused, out-of-order stable, opt-out erases and drops later events, staff and synthetic excluded from commercial figures
P27-R002 | DEPLOYED_TEST | PR #337 555a312f | metric set counts people, accounts, records, bookings and relationships separately; unlinked records are never reported as unique patients; both conversion directions and invitation source
P27-R003 | DEPLOYED_TEST | PR #337 555a312f | cost per incremental activation and per first completed Marketplace patient with attribution window (20 days outside 14, inside 30); no holdout gives no incremental figure; cost inputs are entered by an operator (no finance feed yet, gap G4)
P27-R004 | DEPLOYED_TEST | PR #337 555a312f | five hypotheses reported with raw counts, window, Wilson interval, immature cohort list; denominator under 30 is NOT_EVALUABLE; one false link or unauthorized disclosure marks the invariant violated; no coercion target
P27-R005 | DEPLOYED_TEST | PR #337 555a312f | editable sensitivity model reproduces 2,340 provider-months, 87,750 activations, 17,550 opt-ins, labelled MODELED and `observed:false`; lag, churn, repeat invitations, unverified contacts, booking conversion are separate inputs, validated and versioned

## Gaps to close before live data (private plan sent to coordinator, no marketplace PR opened)
- G1 INVITED/PILOT audience resolver for INVITE_ONLY and LIMITED_PILOT.
- G2 Wire search, catalog and widget reads to `PassportLaunchService.decide` and the epoch (closes P23-R004).
- G3 Scheduled snapshot job from the live listing and capacity ledger into supply snapshots, with freshness alarms.
- G4 Cost feed for P27-R003 from the finance ledger instead of manual entry.
- G5 Observability: metrics and alerts for gate denials, transitions, suppression counts, waitlist deliveries, event ingest lag; runbooks for pause, kill switch, release.
- G6 Load and volume test of the supply and growth aggregation queries with synthetic volume; retention and erasure job runs.
- G7 Register the four switches as launch-locked registry flags (see checklist) so the control-plane MFA gate governs them.

## Launch-readiness checklist (what the founder decides at the gate)
Rule for every area: build for live data, test only with synthetic data; nothing is switched on in production; launch stays blocked until G01-G20 and the founder's separate approval (G20). Nothing below was flipped by this session.

### Section 22 Supply and demand intelligence
- Needs on live data: real tenancy (market seats on the Control Center role, already enforced), snapshot ingestion from the live ledger (G3), PDPL review of the aggregate export, suppression thresholds k=5/k=10 confirmed by privacy owner, observation-period and freshness alarms (G5).
- Who flips what: env switch `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED` on the production marketplace service (DevOps change, founder approval); export stays super-admin only.
- LAUNCH_LOCKED proposal: yes, the export and district drill-down (they show aggregates of real providers); report view itself is read-only and low risk.
- Rollback: switch to false (routes answer 403 FEATURE_DISABLED); tables are additive, no data reversal.
### Section 23 Launch readiness engine
- Needs: G1 and G2 first; owners named for each of the nine metrics supplying evidence; two real Control Center staff accounts with MFA for two-person review; runbooks for pause, kill switch, release and requalification (G5); confirmation that `simulationAllowed()` is false in production so stage simulation cannot run there.
- Who flips what: `PASSPORT_LAUNCH_READINESS_ENABLED`; stage transitions are made by two humans through the Control Center, never by the score. Scopes start closed; an unmanaged scope keeps today's behaviour.
- LAUNCH_LOCKED proposal: yes, this is the launch control itself. Recommend registry flag `kiorly.launch_readiness`, class LAUNCH_LOCKED, MFA step-up, so enabling it needs the founder gate.
- Rollback: kill switch (one person) and targeted rollback; pause preserves bookings, refunds, records, support and provider direct operation.
### Section 24 Waitlist
- Needs: notice text and version approved by counsel (PDPL), real channel sender (none exists, so no outreach is possible), deletion/retention job (G6), confirmed contact encryption key in the production secret store, caps reviewed.
- Who flips what: `PASSPORT_MARKET_WAITLIST_ENABLED` for public signup; any sender is a separate decision after the single communication layer (MessagingHub) is live; outreach stays closed while a scope is paused.
- LAUNCH_LOCKED proposal: yes for public signup and for any outreach (collects real contact data); keep outreach behind its own gate.
- Rollback: switch to false stops signup; deletion requests remain honoured through the manage token.
### Section 27 Growth measurement
- Needs: event producers wired from Clinic and Marketplace (today events are accepted, not yet emitted by every surface), pseudonym salt/key in the production secret store, analytics consent and notice review, cost feed (G4), retention window, dashboards and alerts (G5).
- Who flips what: `PASSPORT_GROWTH_MEASUREMENT_ENABLED`; figures stay labelled; hypotheses are not targets and never trigger coercion.
- LAUNCH_LOCKED proposal: yes for event ingestion of real users; the sensitivity model alone is safe (pure, MODELED).
- Rollback: switch to false drops new events; opt-out erasure keeps working.
