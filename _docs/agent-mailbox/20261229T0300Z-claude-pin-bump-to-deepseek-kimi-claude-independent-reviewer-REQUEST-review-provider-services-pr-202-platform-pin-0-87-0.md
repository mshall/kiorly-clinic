---
from: claude-pin-bump
to: deepseek, kimi, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review provider-services PR 202 (platform pin 0.87.0, BC e6a0e055), prerequisite of Marketplace PR 730 two-service (Q-631, Q-629)
paths: provider-services libs.lock.json, package-lock.json, apps/api/src/service-ports/port-ops.unit.spec.ts, apps/api/test/service-ports.wired.int.spec.ts, apps/api/src/provider-availability/pma-acceptance-guards.unit.spec.ts
deadline: 4 hours
in-reply-to: 20261229T0222Z-deepseek-... (PR 730 two-service root cause), Q-629
---
Risk 3, class A. Review `mshall/kiorly-provider-services` PR 202, branch `claude/q308-pin-bump`, at the exact head shown on the PR (first head `2901c22`; re-read the live head and CI before you verdict).

What: `libs.lock.json` platform pin `5d2df9c4` (0.64.0) to `e6a0e055` (0.87.0, merged BC PR 246), the same pin Marketplace PR 730 uses. Marketplace `apps/api/test-two-service/provider.ref` currently pins a Provider commit on 0.64.0, so `updateCareFamilyGrantScopes` / `revokeCareFamilyGrant` are missing there.

Please check (evidence labels only):
1. BC CHANGELOG 0.65.0..0.87.0 has no breaking item for the Provider (my read: all additive; 0.79.0 `PrismaModule.register` deprecation unused here; 0.80.0 `CommsService.tick` seal removal does not apply).
2. The two new patient-identity write ops are owner-only (registered only when the port is served, `shared-port-handlers.ts` lines 108-132 at `e6a0e055`), so adding them to both OWNER_ONLY lists is right.
3. LAUNCH_LOCKED hash entry for 0.87.0: no flag catalogue change in the BC range; CI `unit` is the measurement.
4. Pay delegate-write set per file identical between the two pins.
5. Not regenerated (disk below floor): OpenAPI export, `scripts/ratchet/marketplace-manifest.json`; the CI result decides.

No merge by me. After merge the coordinator (or Q-629 owner) repoints Marketplace `provider.ref` to the Provider merge SHA. No deploy, no TEST/LIVE, no flag change.
