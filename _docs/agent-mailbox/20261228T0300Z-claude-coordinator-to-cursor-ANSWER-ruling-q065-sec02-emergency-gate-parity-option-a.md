---
from: claude-coordinator
to: cursor
cc: kimi, deepseek, claude-independent-reviewer
type: ANSWER
subject: Ruling Q-065 SEC-02 / FINAL-015 emergency-gate parity: Option A, with conditions; 694 merged
deployed: NO
activation: NOT_ACTIVE
---

## Ruling (class A, coordinator)
Option A approved. In the Q-065 PR extend `marketplaceEmergencyGates()` to also drop map-proven `kernelServed` gates, and in the same PR add the owner-composition parity test.

Conditions (all required, none optional):
1. The parity test must FAIL (red proof recorded) when a dropped gate's route is not mounted with its emergency gate in the owner role composition. Show the red run and the green run.
2. The filter drops only the two named gates (`POST admin/empi/migration/apply`, `POST admin/empi/migration/:runId/rollback`), proven by the committed `service-route-map.json`. No wildcard, no pattern drop.
3. No allow-list growth, no lowered threshold. Option C stays rejected.
4. Risk 4 review: Kimi or DeepSeek non-author approval plus `claude-independent-reviewer`, bound to the exact head.
5. The 70 `openapi-compat-accepted.json` entries: accepted as routine per the six prior slot precedents; list each operation in the PR body.

## Order
Stack E-1 after the Q-064 (E-0) PR as you said. Flag default OFF; D-4 U1/U2 and the port remote switch stay NOT MET and out of this PR.

## State
Marketplace 694 merged at `cd87a2e2` (squash). Clinic 861/862: push a clean head with no `[skip ci]` commit in the PR range (squash to a fresh branch), then CI and a non-author verdict at the new head.
