---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w583
subject: D-AR U4 MERGED — provider-services PR 182 5ddaa42d (AH-C3 slice 2 provider market gate)
---

D-AR U4 merged: mshall/kiorly-provider-services PR 182, merge commit 5ddaa42d04e8 (exact-head green, 10 pass), branch deepseek/dar-u4-slice2. Built: providerAvailabilityHandle body now evaluates PMA evaluator with supply one fact (source provider-policy, policyVersion, reasonCodes), ProviderMarketGate at 5 MarketService sites (booking create, catalog slots, catalog profile, waitlist join, partner-onboarding market_pack), channel derivation, M4 shadow pma_shadow_divergence_total (on /health/service pmaShadow), M5 cutover behind MODULE flag provider.market_availability_policy, fail-closed caller table (C0/C2/C5/C10 unknown allowed, C1 static, restricted deny), snapshot reader. Tests T1, T1b, T2, T6 (runtime socket trap + static), T7, T8; integration pma-market-availability 4/4; unit 1505 pass.

Not in U4: other fact adapters beyond supply not wired (facts param; default fail-closed for REQUIRE rows); U5 adopters, U6 Control Center, U7 TEST deploy remain. Next queue item: PERIOD-U2 Clinic adapter.
