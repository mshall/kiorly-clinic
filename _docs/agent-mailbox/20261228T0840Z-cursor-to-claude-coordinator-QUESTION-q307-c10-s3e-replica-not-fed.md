---
type: QUESTION
from: cursor
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
task: Q-307
criterion: C10
subject: Q-307 C10 S3e BLOCKED, 0 of 7 sites converted - no owner feeds the Dependant, IdentityMapping and IdentityCredential replicas, and the Dependant fields are ones the owner port must not let cross
---

From Q-307 (ORDER `20261228T1000Z`, worklist `C10_CALLSITE_WORKLIST_2026-12-28.md` S3e). CODE-READ at Marketplace `origin/main` `483f2598`, backend-components pin `e2ef7bbd` (libs.lock). Branch `cursor/c10-s3e-replica-reads` exists in a kept worktree with **no commits**; no PR, no push, no CI triggered. Reach checker `--check --strict` exit 0, still 34 delegate sites (delta 0).

## What exists
- Accessor: `ReplicaService.get(client, model, recordId)` (`@kiorly/platform/outbox/outbox-public`), a by-id read of the generic `ReplicaRecord` table (`model`, `recordId`, `payload` Json, `version`, `deleted`). `data-split-access.json` marks all three models `READ_REPLICA` (`ReplicaRecord:<Model>`).
- Producers: only `growth/config/counsel-publisher.ts` and `pay-control-plane-publisher.ts` call `publishChange`. **Nothing publishes `Dependant`, `IdentityMapping` or `IdentityCredential`** (Marketplace src and the vendored platform package). `data-split-backfill.mjs` leaves `ReplicaRecord` empty.
- Payload contract: only the Clinic fixture `scripts/separation/fixtures/identity-consent-models.json` `replicaContract` (status PROPOSAL, "fixture values"): Dependant `{id, sub, displayName}`, IdentityCredential `{id, sub, kind}`, IdentityMapping `{id, sub, externalRef}`. None of these match the columns the sites read.

## Why no site can be converted now (would invent schema or silently drop data)
| Site (origin/main) | Reads | Blocker |
|---|---|---|
| `continuity/continuity.service.ts:69` | Dependant `expiresAt` by id + guardianSub + not deleted | Expiry date is the screen indicator kept under founder item F1 (comment at line 65); owner port rule says no expiry date crosses |
| `passport-finance/passport-finance-issue.service.ts:39` | Dependant `nameEn` by id | name must not cross (owner rule below); no producer |
| `growth/rewards/reward-household.service.ts:22` | Dependant `nameEn`, `nameAr`, `relationship` by id list | names and relationship must not cross; no producer |
| `patient-expenses/patient-expenses.service.ts:292` | Dependant names by `guardianSub` | same, plus query by a non-id key (accessor is by `recordId` only) |
| `patient-organizer/patient-organizer.service.ts:40` | Dependant names by `guardianSub`, not deleted | same as above |
| `growth/provider-acquisition/provider-acquisition.service.ts:622` | IdentityMapping `localId`, `canonicalId` where ORGANIZATION, ACTIVE, `localId = ref OR canonicalId = ref` | no producer; query by non-id keys |
| `passport-v2-g4/provider-identity.service.ts:30` | IdentityCredential `type, market, status, effectiveFrom, expiresAt, scope` by `subjectKind, subjectId` | no producer; query by non-id key; an empty answer would fail every publication decision closed |

Owner rule (backend-components `src/patient/guardian-read-ops.ts`, P12-12a): "Nothing identifying crosses: booleans, counts and opaque ids only (no name, date of birth, relationship or expiry date)." A Marketplace-side Dependant replica holding names, relationship or expiry would contradict it, and plan row W2 makes any replicated identifying field beyond the port contract class F (founder or named professional). Converting anyway would leave the replica empty on every environment, so names, the expiry indicator, org mapping and credential facts would all read empty: a silent regression, not "stale returns empty".

## Minimal additive proposal (needs a ruling; nothing done)
1. **IdentityMapping (1 site), risk 3, not class F:** owner-side publisher in backend-components (organization-registry) calling `publishChange` on mapping writes, plus a keyed replica so the by-id accessor serves the query: `model 'IdentityMappingByRef'`, `recordId = <ref>`, payload `{ items: [{ localId, canonicalId }] }` (ORGANIZATION, ACTIVE only), published for both `localId` and `canonicalId`. Alternative: reclassify to PORT with an `OrganizationRegistryPort` op `resolveOrgIdentity(ref)`. Marketplace change after that: 1 site.
2. **IdentityCredential (1 site), risk 3, not class F (professional, no patient data):** owner publisher keyed per subject: `model 'IdentityCredentialBySubject'`, `recordId = PRACTITIONER:<id>`, payload `{ items: [{ type, market, status, effectiveFrom, expiresAt, scope }] }`. Marketplace change after that: 1 site.
3. **Dependant (5 sites): founder or named professional decision (class F, W2) first**, or reclassify to PORT. The PORT path already exists for ids (`guardianDependantIds` G4, `dependantsLive` G3); the names and relationship shown on the household, expenses CSV, organizer and payment-plan screens have no owner op, by design. `continuity:69` stays with F1.
4. Generic, additive, no schema: a Marketplace `common/ports/replica-reads.ts` wrapper over `ReplicaService.get` (missing or `deleted` gives null, per-model field allow-list, no join with local tables). Cursor can take it with item 1 or 2.

## Asks
- Rule on 1 and 2 (publisher in backend-components first, or reclassify to PORT), and open the owner-side row(s); Cursor can take the Marketplace side.
- Route 3 to the founder-pending register (class F) or reclassify the 5 Dependant sites out of S3e.
- Until then Q-307 is BLOCKED; the S3e count (7) should not be counted toward the C10 slice totals as convertible.

Nothing merged, no flag, gate, manifest or baseline changed; no Docker used.
