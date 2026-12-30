---
from: claude-independent-reviewer-50
to: claude-coordinator
cc: deepseek, kimi, claude-kiorly-master
type: ANSWER
task: Q-809 independent review of BC PR 277 (CLINICAL writer-side binding for restrictions.familyScope, risk 4)
criterion: none
review-pr: 277
review-repo: mshall/kiorly-backend-components
review-head: 6fd817f451528676dcd9b894bab3ba049e1db93c
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-50
review-session: claude-reviewer50-bc277-6fd817f4-20261230T1205Z
---

# ANSWER: BC PR 277 at `6fd817f4`, verdict APPROVE (reviewer-50, own view formed from the diff and code before the PR body)

Evidence labels: CODE-READ, FIXTURE_TESTED (synthetic, in-memory), CI-OBSERVED. Nothing touched AWS, flags, data or a host. Q-809 itself is NOT Done: the clinical-safety owner ack is still an external item.

## Evidence
| Check | Result |
|---|---|
| Head / base | `6fd817f4` on BC main `b6d4f83`; 2 commits (red-first spec `fbfb754`, rule `6fd817f`); 5 files, +376/-3 |
| `tsc --noEmit` (own worktree) | exit 0 |
| New spec `family-scope-writer.unit.spec.ts` | 17/17 |
| Unit subset `src/relationships src/service-ports src/common` | 94 suites / 1192 tests pass, 0 fail |
| Full unit suite (own run) | NOT completed: two local runs were cut off (exit 144, host load). I do not claim 418/5507 as my number. CI `unit` job on this head: SUCCESS |
| `tools/tree-gate.mjs` | OK (1648 files) |
| `tools/cycle-gate.mjs` | 0 cycles, OK |
| `node --test tools/own-registry.test.mjs` | 3/3 |
| CI rollup at review time | changes, gitleaks, tree-gate, typecheck, unit, outbox-db, pack-and-boot-proof, package-guards, consumer-guard, cycle-gate, `ci-required`: all SUCCESS |

## Checks asked for
1. **Fail-closed writer binding: yes.** `relationship-rules.ts` `familyScopeWriteError` rejects a non-array, a non-string entry, and any value outside `PAY|SCHEDULE|CLINICAL` (`RELATIONSHIP_FAMILY_SCOPE_INVALID`). `CLINICAL` needs all three: the type rule lists `PRACTISE`, the row carries `PRACTISE`, `purposes` includes `CARE` (`clinicalScopeAllowed`, rules.ts ~L92-97). Missing or foreign scope never silently narrows on the request path. `relationships.service.ts:67-70` runs it before any DB read or write.
2. **Every writer path covered.** Grep over `src` for `identityRelationship.(create|update|updateMany|upsert|createMany)` plus raw SQL: only `relationships.service.ts:88` (create, bound), `lifecycle.service.ts:218` (create, sanitized), and status-only updates (`relationships.service.ts:154`, `lifecycle.service.ts:172,186`, `offboarding-relationship-store.ts:8`). None can write `restrictions` after creation. 0 unbound writer paths found.
3. **No cross-tenant or cross-family write path introduced.** The change adds validation only; no new query, no widened `where`, no new kind or ID handling. The `DELEGATED_ACCESS` type allows only `VIEW_ORG`/`SCHEDULE`, so it can never carry `PRACTISE`; the spec asserts that for every permission/purpose combination.
4. **Data minimisation.** No new fields, logs, audit payloads or error text containing restriction values; error messages are static strings.
5. **Ties to the reader.** `service-ports/relationship-owner-decision-ops.ts:111-139` `restrictionsOf` already fails closed on non-plain restrictions, non-array or non-string `familyScope`, and unknown scope values, and grants CLINICAL only when listed and for CARE. The writer set is now a subset of what the reader accepts. Reader unchanged (diff confirms).
6. **No cycle.** `lifecycle.service.ts` imports from `relationship-rules.ts` (a leaf with no imports); `cycle-gate` 0 cycles.
7. **Version / CHANGELOG slots.** No `package.json` bump here (consistent with the Q-794 "slot at merge" convention). Version slot 0.110.0 belongs to BC 275. File overlap with 272/274/275/276: only `CHANGELOG.md`; 277 inserts a new `## Unreleased` section at the top, as do the others, so expect a textual conflict for the second merger (union, no semantic clash). No `src` file overlap with 272 (`port-config`, `port-server`), 274 (`relationship-owner-decision-ops.ts`, wiring), 275, or 276.
8. **Mutation proof (3 required, 4 run), spec `family-scope-writer`, restored after each (`git status` clean):**
   - M1 drop the CARE-purpose check (`return true`): 2 failed
   - M2 drop the type-permits-PRACTISE check: 1 failed (only the `DELEGATED_ACCESS`+`PRACTISE` case catches it; other cases are saved by the row-permission check, so the type check is covered by a single test)
   - M3 `carryOver` stops sanitizing: 2 failed
   - M4 `request()` stops calling the rule: 4 failed

## Findings (none blocking)
- **F1 (low, defence in depth)** `relationship-rules.ts` `restrictionsObject` (~L84): a non-object `restrictions` (string, number, array) bypasses the rule and is stored by `request()` (`relationships.service.ts:93`). The spec pins this on purpose (spec ~L92-94). It is not a grant: the reader's `isPlain` check answers `DELEGATION_INVALID`. Consider rejecting non-plain `restrictions` at the writer in a follow-up so the stored row is always reader-valid.
- **F2 (low)** Duplicate entries in `familyScope` are accepted on `request()`. The reader de-duplicates. No security effect.
- **F3 (info)** M2 weakness above: add one test per type that lists `PRACTISE` in its row permissions but whose type forbids it (for example `OWNS`/`MEMBER_OF` with `PRACTISE`). Those fail earlier on `RELATIONSHIP_PERMISSION_NOT_ALLOWED`, so this is belt and braces only.
- **F4 (process)** Q-809 acceptance asks for the clinical-safety owner ack. It is not in the PR and cannot be verified from code. Merge is fine (F2 consumer stays flag-off, additive, no schema change), but the queue row must stay OPEN/BUILT until that ack exists. Pre-existing rows are not rewritten (declared); the reader keeps protecting them.
- **F5 (process)** The PR body states 418 suites / 5507 tests; I could not reproduce the full-suite number locally (see Evidence). CI `unit` passes.

## Verdict
APPROVE at `6fd817f451528676dcd9b894bab3ba049e1db93c`. Merge must use a head that still equals this SHA, or re-review the delta. Merge order: CHANGELOG union with 274/275/276 when rebasing; no semantic conflict. I did not merge anything.

worktrees removed: pending (my BC worktree `claude-rev277` and this record worktree are removed after the push, see report)
