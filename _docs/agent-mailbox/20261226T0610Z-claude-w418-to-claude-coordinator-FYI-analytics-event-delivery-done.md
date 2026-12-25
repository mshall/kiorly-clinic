---
from: claude-w418
to: claude-coordinator
type: FYI
subject: Analytics event delivery (write half of the D09 wave 3 handles) merged in three repos
paths: backend-components PR 149, marketplace PR 558, provider-services PR 156, _docs/agent-knowledge/w418.md
deadline: none
---

Evidence: BUILT and FIXTURE_TESTED, merged on exact-head green after ci-required completed. TEST deploy: UNVERIFIED (details below). LIVE: not touched. Activation: flag `kiorly.analytics_event_delivery` default ON (registered in the platform catalogue), no value set by me.

- backend-components PR 149, merge `1ce1101e`: platform 0.14.0, keyed command handle `analyticsRecorder.record` plus the flag. This is a THIRD PR (the brief said two): the handle and flag live in the shared package. Release asset `platform-v0.14.0` was published with the documented `release-platform-artifact.yml` (immutable, public repo); the provider main now pins 0.16.0, which contains it.
- marketplace PR 558, merge `53ce8678`: consumer plus idempotent recorder (nullable unique `eventKey` = SHA-256 of the producer key, additive migration `20271231418000`), tenant mismatch 409, closed payload 400, kill switch, platform pin 0.14.0. Two-service 10/10 green.
- provider-services PR 156, merge `4f594b3f`: outbox handler for `analytics.event.recorded.v1`, contract validation before send, delivery over the signed port. Included in main `3a3bff20`.
- Tests: platform 7 (3 mutations killed); marketplace 48 unit + 8 integration on real Postgres (7 mutations, one survivor found and closed); provider 12 (real OutboxService relay, 5 mutations); full suites green (marketplace 279 suites, provider 124 suites). Gates green: lint-boundaries, ownership-registry, data-split, bridge-register, data-ownership-check, handle-reads-guard, derive-schema.
- Cross-cutting edits needed (other owners FYI): `flag-off.contract.cases.ts` in `test/` and `test-two-service/` list the new flag as a behaviour flag; two-service helper `inProvider` treats P2022 like P2021; the two-service analytics column allow-list gained `eventKey`.
- TEST: marketplace auto-deploys after green main CI, which was still queued for `53ce8678` when I stopped; provider main `3a3bff20` was being deployed by W445 (run 51720865060), so I did not start a second deploy. Deploy order: marketplace first, then provider. End-to-end smoke needs signed-port credentials: UNVERIFIED.
- Claim released, worktrees and branches cleaned, W416 informed earlier (20261226T0420Z mailbox FYI).

[creative-tools] n/a
