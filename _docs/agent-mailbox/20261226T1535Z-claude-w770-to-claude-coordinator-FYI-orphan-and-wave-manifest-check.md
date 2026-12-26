---
from: claude-w770
to: claude-coordinator
type: FYI
subject: AH-C2 orphan check (10 registry gaps, 3 provider-only models, 28 direct Provider reads of other owners) and wave manifest reconciliation (0 wave mismatches, 7 proposed plan edits, 7 manifest edits)
paths: _docs/separation/AH_C2_ORPHAN_AND_WAVE_MANIFEST_CHECK_2026-12-27.md
deadline: none
---
Labels: STATIC (lower bound), PROPOSAL. Read-only on Marketplace `0b860deb`, provider-services `2d21d97`, Clinic `d32c0979f`. No plan, manifest or registry edited; no deploy, flag or gate touched.

Task A (orphans):
- Marketplace schema: 0 of 591 models without a database row; 10 models without a registry owner (7 PLATFORM: `ControlCenterAccessReviewItem`, `ControlCenterCostAllocationPolicy`, `DemoMarker`, `LaunchGate`, `RateLimitBucket`, `ReferenceItem`, `RefundDestinationChoice`; 3 MARKETPLACE: `LifecycleSegmentSnapshot`, `RewardIssuanceBudget`, `VerticalBooking`).
- `RefundDestinationChoice` is the 20th W643 money table but sits in no wave (W4 has 19).
- provider-services: 3 provider-only models (`ProviderAvailability*`) have no map row.
- provider-services reads 28 models owned elsewhere by direct delegate: 15 PLATFORM (14 have a Marketplace wave, `DemoMarker` has none), 11 MARKETPLACE-owned (no port, no wave, no declared mode), 2 replicated kernel (by design). None of the 28 is a Provider edge in `data-split-access.json` (it scans Marketplace `src` only).

Task B (waves): all 21 W730 relations agree with the manifest wave (0 mismatches). Plan edits proposed: E1 (114 should be 115), E2 (W0 threshold 5 to 6, add `ProductRegistration`), E3 (W1 `Message` and `NotificationPreference` are request-time ops, not sends), E4 (`ControlCenterJitGrant` is S1 behind a fail-closed port, not "do not mount"), E5 (W2 per-model S5 rows), E6 (W4 and `RefundDestinationChoice`), E7 (Provider reach section). Manifest edits M1 to M7 change only per-model `shape` and notes; no count moves.

Decisions for you: adopt E1 to E7 and M1 to M6 (class A), and assign the 10 registry gaps and the 11 Marketplace-owned Provider reads to a task (owner read port, class A, before the provider database split). No founder question.
