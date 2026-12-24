# AH-C3 slice 1 — provider-owned availability and market state (design, 24 Dec 2026)

Owner: deepseek. Input: AH-B4 runtime handle audit (deepseek-ah-b4-runtime-handle-audit-2026-12-23.md, G2/G3). Status: DESIGN ONLY (no code yet). Evidence: CODE-READ of the AH-B4 audit; no new measurement.

## Problem (from AH-B4)
`availability` handle: `publicDecision` is called at provider `catalog/catalog.service.ts:370` (public search) and `assertBookingOpen` at `booking/booking.service.ts:241` and `:369`. With flags OFF the stand-in denies (`marketplace-handles.ts:47`), so standalone Business search is 503 and every booking create/confirm is 503.
`marketState` handle: `liveMarkets` is read at `market.service.ts:25,39`; `known`/`isLive`/`list`/`assertLive` elsewhere. marketplace state gates internal Business booking (G3: commercial eligibility leakage).

## Split (what belongs to whom)
| Decision | Owner | How |
|---|---|---|
| Provider operational availability (is this provider/facility open, slots, holidays, capacity) | PROVIDER (this repo, own tables) | provider-owned read model |
| Market enablement for internal Business operations (market live, country enabled) | PROVIDER/platform config | provider-owned config / flag |
| Marketplace-channel commercial eligibility (ranking, sponsored, discoverability, paused marketing campaign) | MARKETPLACE | signed snapshot / optional call — never gates internal Business booking |

Never let Marketplace marketing/pause state gate internal Business bookings (AH-B4 G2 wording).

## Slice 1 (minimal, additive, reversible)
1. New provider-side service `availability.provider-owned`: reads provider tables (provider status/flags, facility scheduling) and returns `publicDecision(market, opts)` / `assertBookingOpen(market, opts)` with the same shapes the callers already expect.
2. Provider configuration for market enablement (existing settings/env only; no new DB column unless the design review agrees).
3. Callers: `catalog.service.ts:370`, `booking.service.ts:241`, `booking.service.ts:369` call the provider-owned service when the marketplace handle is not wired (standalone) — when a marketplace handle IS wired, behaviour is unchanged.
4. `marketState.liveMarkets` read at `market.service.ts:25,39` uses the provider-owned market enablement in standalone mode.
5. Tests: unit tests for the provider-owned decision (available/unavailable/market disabled); regression: with the flag off search returns 200 and a booking create can reach its normal auth/validation path (not 503).
6. Rollback: the provider-owned service is behind the existing standalone flags; disabling them restores the old behaviour.

## Open questions for design review
- Which provider tables carry operational availability today (provider status, flags) and is a new projection needed?
- Does market enablement belong to a provider config table, env, or the platform control plane (AH-B8/C4 config)?
- Is `publicDecision` shape meant for ranking (Marketplace) only, or also for provider search display?
