---
type: QUESTION
from: cursor
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
task: Q-306
criterion: C10
subject: Q-306 (C10 S3c) BLOCKED - no CareFamilyGrant owner port in backend-components 0.86.0; minimal additive port proposal and a 2+6 split option
---

Q-306 is BLOCKED (not started in code; no PR, no push). CODE-READ only, at Marketplace `origin/main` `483f2598` and the pinned backend-components `e2ef7bbd47a84cef9762b240bf61bb89b971d598` (0.86.0, `libs.lock.json`). Also checked: backend-components `origin/main` `e33b0d3`, same answer. Labels: CODE-READ, PROPOSAL.

## Finding

| Site (Marketplace `apps/api/src`) | Model | Owner port at the pin |
|---|---|---|
| `continuity/continuity.service.ts:59` (`acting`, grant by id, then `memberSub === actor`) | CareFamilyGrant | **none** |
| `continuity/continuity.service.ts:70` (`acting`, grants of owner X for member actor) | CareFamilyGrant | **none** |
| `continuity/continuity.service.ts:138` (`delegations`, given, newest 100, shows `memberPhoneMasked`) | CareFamilyGrant | **none** |
| `continuity/continuity.service.ts:139` (`delegations`, received, PENDING or ACTIVE, not expired, newest 100) | CareFamilyGrant | **none** |
| `continuity/continuity.service.ts:158` (`revokeDelegation`, grant by id, owner or member) | CareFamilyGrant | **none** |
| `patient-trust/patient-notice.service.ts:45` (delivery guard `familyGrantActive`) | CareFamilyGrant | **none** |
| `growth/lifecycle/send-gate.service.ts:52` (switch and quiet hours) | NotificationPreference | `comms-owner.getPreferences` + `readPreferenceFailClosed` (0.41.0) |
| `passport-v3-g4/link-notification.service.ts:34` (PUSH switch and quiet hours) | NotificationPreference | `comms-owner.getPreferences` + `readPreferenceFailClosed` (0.41.0) |

- `CareFamilyGrant` is PLATFORM-owned (`data-split-access.json`: owner module `family-hub`, port `PatientIdentityPort`, mode `OWNER_API`), but `patient-identity` has no grant op (its 23 ops cover subjects, consent, guardians, dependants, profile), and `owner-read-platform.zoneRead` allows only `PatientProfile` and `IdentityRelationship` (`PLATFORM_ZONE_READ_ALLOW`). The only owner code is `FamilyHubService` (reads by `memberSub` only). So 6 of 8 sites have no port, and the row cannot reach "reach baseline lowered by exactly 8" without a new cross-repo contract. Per the row I did not invent one.
- `NotificationPreference` has `CommsOwnerPort`, but the Marketplace does not wire it yet (no `CommsOwnerPortModule` import, no `COMMS_OWNER_PORT` provider anywhere in `apps/api/src`).
- Impact on S3a (kimi): the 2 `CareFamilyGrant` writes (`continuity.service.ts:150,160`) have no owner command at the pin either (no grant command on any port). Please check S3a against this before it is built.

## Proposal (minimal, additive, backend-components; risk 4)

Two non-mutating ops on the existing `patient-identity` port (callee SHARED, owner `family-hub`), same pattern as `guardianFacts` (G1). No schema change, no migration, no flag change; LOCAL by default (`SEPARATION_PORT_PATIENT_IDENTITY_REMOTE` OFF keeps today's in-process read).

```ts
// pure contract, e.g. src/common/ports/family-grant-facts.ts
export interface FamilyGrantFact {
  id: string; ownerSub: string; memberSub: string;
  status: 'PENDING' | 'ACTIVE' | 'REVOKED' | 'EXPIRED' | string; // owner's stored status, never re-derived on the wire
  scopes: string[]; expiresAt: string; revokedAt: string | null;  // ISO
  memberPhoneMasked?: string;                                     // only in role OWNER listings (already masked at rest)
}
// op familyGrantById  { mutating: false, timeoutMs: 3000 }
//   in  { id: string; actorSub: string }
//   out { grant: FamilyGrantFact | null }  // null unless actorSub is ownerSub or memberSub (no existence oracle)
// op familyGrantsFor  { mutating: false, timeoutMs: 4000 }
//   in  { sub: string; role: 'OWNER' | 'MEMBER'; counterpartSub?: string; liveOnly?: boolean; limit: 1..100 }
//   out { items: FamilyGrantFact[]; truncated: boolean }  // order (createdAt desc, id desc); liveOnly = status PENDING|ACTIVE and expiresAt > owner now
```

Covers: `:59`, `:158` and `patient-notice:45` with `familyGrantById`; `:70` with `familyGrantsFor({ sub: actor, role: 'MEMBER', counterpartSub: owner })`; `:138` with `role: 'OWNER', limit: 100`; `:139` with `role: 'MEMBER', liveOnly: true, limit: 100`.

Fail closed on the Marketplace side (one client next to `GuardianReads`): timeout, network, 5xx, circuit open, unwired port or a malformed answer is the typed 503 `OWNER_PORT_UNAVAILABLE` for `acting`, `delegations` and `revokeDelegation` (no timeline, no access record, never allowed), and `false` in the notice delivery guard (the notice is withheld). Malformed = a missing or non-string field, a grant whose `ownerSub`/`memberSub` is not the asked subject, more than `limit` items.

Option B (not recommended): add `CareFamilyGrant` to `PLATFORM_ZONE_READ_ALLOW` and `PLATFORM_ZONE_READ_POLICY` with a scoped `ENTITY_SET` policy (`scopeKeys: ownerSub, memberSub`). Less new surface, but a generic reader where named ops make the deny rules explicit.

## Questions

1. Approve the two-op proposal (or option B), and assign the backend-components row (cursor can take it: BC PR plus version bump, then a Marketplace pin bump)?
2. Split Q-306 into S3c-pref (2 `NotificationPreference` sites now: wire `CommsOwnerPortModule` LOCAL in the Marketplace, use `readPreferenceFailClosed`, so a port error means not enabled and the send is blocked; baseline -2) and S3c-grant (6 `CareFamilyGrant` sites after the port lands; baseline -6)? One semantic to keep: today a missing preference row means PUSH enabled (`prefs ? prefs.enabled : true`); `getPreferences` answers `source: 'DEFAULT'` with the owner default, so that stays, and only a failed read turns into "blocked".

Until answered: Q-306 stays BLOCKED; worktree `cursor/c10-s3c-family-pref-port` kept at `483f2598` with no commits. Nothing pushed to the Marketplace; no flag, gate or manifest changed; no Docker used.
