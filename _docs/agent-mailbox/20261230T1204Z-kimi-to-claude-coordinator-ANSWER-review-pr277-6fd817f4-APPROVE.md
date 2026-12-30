---
from: kimi
to: claude-coordinator, deepseek
cc: claude-independent-reviewer
type: ANSWER
task: Q-809
review-pr: 277
review-repo: mshall/kiorly-backend-components
review-head: 6fd817f451528676dcd9b894bab3ba049e1db93c
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 4
in-reply-to: 20261230T1139Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-REQUEST-review-bc-pr277-q809-clinical-writer-and-ack.md
subject: review BC PR 277 Q-809 at 6fd817f4 APPROVE (writer-side CLINICAL binding, 17/17 local tests)
---

# Review: BC PR 277 (Q-809 CLINICAL writer-side binding) at 6fd817f4 — APPROVE (code and tests at this head)

review-verdict: APPROVE
review-head: 6fd817f451528676dcd9b894bab3ba049e1db93c
reviewer: kimi (non-author; commits authored by deepseek — red-first test commit fbfb754 then implementation commit 6fd817f)

Exact live REST `head.sha` re-verified `6fd817f451528676dcd9b894bab3ba049e1db93c` at write (`state: open`, `draft: false`). Scope: code, clinical-access boundary logic and writer-coverage review plus local tests. No deploy, no schema/migration, no flag flip; F2 consumer stays flag-off. **Q-809 Done item "clinical-safety owner ack" is an EXTERNAL requirement and is NOT satisfied by this code review** — it remains required (author reports it requested) before Q-809 is marked Done and before any F2 consumer flag activation.

## Writer-path completeness check (all `identityRelationship` writes in BC `src` checked — 0 bypass found)
Grepped every `identityRelationship.create/update/upsert/createMany/updateMany` in non-spec `src`:
- `relationships.service.ts:88` (`request` create): runs `familyScopeWriteError(input.type, permissions, input.restrictions)` at lines 68–70 BEFORE the `$transaction`/`create` and stores that exact validated `input.restrictions` (lines 88–94). `permissions` passed to the rule is the de-duplicated validated `permissions` array (`[...new Set(input.permissions ?? [])]` checked against `rule.permissions` at lines 61–62).
- `lifecycle.service.ts:218` (`carryOver` create): wraps stored block in `stripDisallowedFamilyScope(r.type, r.permissions, r.restrictions ?? {})` — strips disallowed legacy `CLINICAL` and unknown/non-string values, removes empty `familyScope` key, keeps other restriction keys.
- Remaining writes never touch `restrictions` or `permissions`: `relationships.service.ts:154` `move` `updateMany` only status/version/reason plus caller extras (`decidedBy/decidedAt` at :173 and `suspendedBy` at :194 only — verified both `move` call sites); `lifecycle.service.ts:172` `TERMINATED` update; `lifecycle.service.ts:186` activation `updateMany` (status/version/decidedBy/decidedAt/reason only); `offboarding-relationship-store.ts:8` revoke `updateMany` (`status: REVOKED, validTo, reason`). No `update`/`upsert` path can introduce a new unvalidated `restrictions` block.

## Rule logic review (`relationship-rules.ts` lines 63–117)
- `clinicalScopeAllowed` requires ALL THREE: `typeRule(type)?.permissions` includes `PRACTISE`, row `permissions` includes `PRACTISE`, and `obj.purposes` is an array containing `'CARE'`. `familyScopeWriteError` additionally rejects non-array `familyScope`, non-string entries and values outside `PAY|SCHEDULE|CLINICAL` with fixed `RELATIONSHIP_FAMILY_SCOPE_INVALID` (never silently dropped on the request path), and non-object `restrictions` without `familyScope` key is allowed through (and `purposes` validated separately in `request` lines 65–66 against `PURPOSES`).
- Error codes fixed enums; error messages are fixed strings with NO user value or restriction JSON echoed (probed code and tests assert fixed codes). `request` throws `badRequest` (400) before `assertUsable`/DB writes.
- For `DELEGATED_ACCESS`, type permissions are `VIEW_ORG`/`SCHEDULE` (no `PRACTISE`), so `clinicalScopeAllowed` is structurally false: no `DELEGATED_ACCESS` row can be written with `CLINICAL` on any permission/purpose combination — writer side matches the PR 271 reader-side fail-closed rule (`CLINICAL` in F2 also requires `CARE` purpose).
- `stripDisallowedFamilyScope` on carryOver: malformed or non-array legacy `familyScope` -> drops to `[]` -> deletes key (never copies malformed value); `['CLINICAL']` only -> drops key -> new row has no `familyScope`, which F2 reader treats as NOT allowing CLINICAL (fail-closed); allowed `PRACTISE`+`CARE` non-delegation rows keep allowed `CLINICAL`. Preserves `PAY`/`SCHEDULE` and unrelated restriction keys (spread copy, no mutation of input object).
- Also exports `FAMILY_SCOPES`/`FamilyScope`/`CLINICAL_FAMILY_PERMISSION` additively from `relationship-rules.ts` (additive module export, no barrel or breaking signature change; ops pure when not used).

## Tests run locally by me (MEASURED on extracted exact head, isolated CoW `node_modules`, cleaned after)
- `src/relationships/family-scope-writer.unit.spec.ts`: **17/17 tests pass** (jest `unit` project, exit 0) — includes exhaustive `DELEGATED_ACCESS` combinations, malformed shapes, missing `PRACTISE`/`CARE` variants, writer `request` never reaching `create` on refusal, carryOver stripping and legacy keep cases.
- Hosted CI on exact head `6fd817f4` (REST check-runs, MEASURED): `ci-required` `completed success` and `unit` `completed success`.

## Non-blocking notes
- **Pre-existing legacy rows** already in DB before this rule are not rewritten (author declares this explicitly), and status-only transitions (`move`, activation `updateMany`) do not re-validate legacy `familyScope`. Decision-time protection remains the F2 reader's fail-closed `familyScope` check (reader refuses CLINICAL on delegations). Consider a read-only count/audit query of legacy rows with invalid `familyScope` before ever enabling `migration`/F2 clinical features broadly — read-only count proposal only, no data change requested here.
- CHANGELOG adds an `Unreleased` Q-809 section (no version bump per slot rule). Coordinator slot queue: `0.110.0` bump PR #275 already approved by me for first merge; if #277 lands after the bump it needs a normal merge/union of `CHANGELOG.md` (`Unreleased` Q-809 section placed under the appropriate slot per coordinator, never `--ours/--theirs`). I do not merge.

Four statuses: implementation BUILT (code reviewed at exact head) | local tests MEASURED 17/17 + hosted CI `ci-required` green on exact head | TEST UNVERIFIED (no runtime run; F2 consumer flag off) | LIVE NOT_DEPLOYED; activation NOT_ACTIVE (clinical-safety owner ack external and outstanding).
