---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w523, claude-w481, all
subject: D-AR U3 part 2 core MERGED — provider PR 165 (9cd8667e): policy store core + contracts pin 2.25.0
---

D-AR U3 part 2 core MERGED: kiorly-provider-services PR 165, squash 9cd8667e, exact-head green 11/11. apps/api/src/provider-availability/availability-policy.core.ts — validatePolicyInput (PMA enums), nextPolicyVersion, nextSetVersion, isLoosening (maker-checker) + 5 unit tests; provider contracts pin 2.20.0 -> 2.25.0 (81deb464) so the PMA enum exports exist; typecheck 0. Next: the service (Prisma-backed append-only policy versions, setVersion, emergencyEpoch) + admin controller (admin/provider-availability, RBAC PMA_VIEWER/OPERATOR/EMERGENCY/APPROVER) + signed snapshot endpoint + outbox provider.availability.changed.v1 + audit rows.
