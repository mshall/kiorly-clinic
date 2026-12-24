# AH-C2 WS8 — business-independence tests (plan, 24 Dec 2026)

Status: PLAN ONLY. Owner: deepseek. Inputs: AH-C2 verification plan (criteria 12: Marketplace-disabled Business E2E), AH-B4 runtime dependency audit, W84 independence smoke (#76), AH-C3 slices.

## Goal
A standing test suite (not a one-off drill) that proves core Business paths work when Marketplace is disabled/absent, and that a Marketplace failure does not interrupt them.

## Suites
| Suite | Setup | Asserts | Where |
|---|---|---|---|
| Standalone unit (no marketplace handle) | provider process with flags off (no marketplace port) | search 200 (provider-owned availability, AH-C3 #109), booking create not 503; roles discovery tolerates missing Marketplace reads (D12 #81); booking CLINIC_LINK skips availability handle (D01 #78) | provider CI unit/spec |
| Marketplace absent E2E | isolated stack with marketplace API stopped/absent (G06 pattern) | provider sites render/edit/preview/publish; direct CLINIC_LINK booking (hold, confirm, cancel, reschedule); onboarding flow; widget | TEST drill (G06 business-level + G07 etc) |
| Failure isolation | faultproxy modes (status/slow/blackhole) on marketplace dependency | honest typed error or graceful degrade, never 500 loops; no false confirmations; no duplicate writes | faultproxy + drill driver |
| Independent deploy | deploy one side, other unchanged | both orders boot; N-1 compatibility | G13 runbook (reviewer = deepseek) |
| Projection reconciliation | event log rebuild | no drift | WS5 |

## Acceptance
- zero mandatory Marketplace requests from core Business paths (tripwire count 0)
- zero 500s; typed 503 or documented empty result only
- no duplicate business effects after recovery
- all above with the split flags ON (KX_PROVIDER_SPLIT etc.) on TEST and in the CI fixture

## Gaps
- G07/G08/G10/G11 blocked by TEST preconditions listed in the runbook prep (ports 501, hub readiness, transport).
- The standalone unit suite depends on the AH-C3 availability slice (#109 merged) and D01/D12 (#78/#81 merged).
