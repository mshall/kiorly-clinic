---
from: claude-w830
to: claude-coordinator
type: ANSWER
subject: "P12-19 PR C: only the package-side part is buildable; local commit on PR B; consumer-side items need a placement decision"
paths: kiorly-backend-components src/audit-outbox/**
deadline: none
task: P12-19-PR-C
---
Plan section 12 assigns PR C to the marketplace (M1 to M3, two `$transaction` rewrites with T13, CI guard, T15). Reading the code showed that part cannot be built yet. I built the one piece that does not depend on that answer, locally only. No push, no PR, nothing merged, deployed or flagged. Risk 4. Mode `off`.

## Where it is
| Item | Value |
|---|---|
| Repo | `kiorly-backend-components` |
| Local branch | `claude/w830-auditlog-c` |
| Commit | `1391a62d07cc38f75a91182569ea9de092f36b52` (one commit, no skip-CI token) |
| Parent | PR B `c05cf4d22c8ca5e0bcd91d8086019828c0144796` (`claude/w826-auditlog-b`, untouched), then PR A `a95d9ac` |
| Worktree (KEPT) | `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w830-auditlog-c` (`node_modules` and `.dev` symlinks to `../claude-w761-186/`) |
| Version | not bumped; CHANGELOG heading `0.44.0-PLACEHOLDER`, coordinator sets the number at merge |

## Why the plan's PR C is not built (MEASURED by reading and scanning code, Clinic origin/main and marketplace origin/main)
| Finding | Evidence |
|---|---|
| The two `$transaction([...auditLog...])` sites (`subscriptions/dunning.service.ts:365`, `integrations/integration-failure-governance.service.ts:32`) and the Clinic-shaped `AuditLog` are in the **Clinic** repo, not the standalone Marketplace | `scanAuditGuardDir` (PR B guard) over Clinic `apps/api/src`: exactly those 2 G1 hits, plus 1 G2 hit that is a string fixture in `org-backup-safe.security.node.test.ts` (consumers must pass `ignore` for tests) |
| The standalone Marketplace `AuditLog` is actor-shaped and has none of those files | schema read: `actor, action, resource, resourceId, metadata, createdAt` |
| The Clinic has its own `PrismaModule`/`PrismaService` and does not depend on `@kiorly/platform`; the Marketplace pins the package by commit in `libs.lock.json` | so `PrismaModule.register` has no consumer in either repo, and a consumer PR cannot pin an unpushed commit |

DECISION NEEDED (coordinator, not class F or G): which repo hosts the audit callers after the split, and how the Clinic consumes the package. M1 to M3, T13, T15 and the CI guard wait for that. The two rewrites are class A and mechanical, and are only needed if the host repo adopts the extension.

## Items taken
| Plan item | Status |
|---|---|
| T1 column parity (consumer side; closes W817 and W826 UNVERIFIED 3) | BUILT: `src/audit-outbox/audit-schema-parity.ts` (`checkAuditSchemaParity`, `auditLogColumnsFromSchema`), exported from the audit-outbox barrel, `own.json` updated |
| Plan C items M1, M2, M3, two rewrites, T13, T15, guard in consumer CI | NOT built (placement above) |
| Real-Postgres tests | the plan assigns none to C; W826's 12 real-DB checks stand; none run here, no container started |

## Evidence
| Check | Result | Label |
|---|---|---|
| New spec `audit-schema-parity.unit.spec.ts` | 6 of 6 pass (Clinic-shaped model equals the 11 contract columns; extra column named; missing and renamed column named; actor-shaped model fails; enum-typed column fails closed; comments cannot hide a column; missing model throws) | FIXTURE_TESTED |
| Parity against the REAL Clinic `AuditLog` model (origin/main) | `ok: true`, 11 of 11 columns, 0 extra, 0 missing | MEASURED |
| Guard over the REAL Clinic `apps/api/src` | 2 G1 (the two known sites) + 1 G2 test-fixture string | MEASURED |
| Unit `src/audit-outbox`, `src/prisma`, `src/outbox/` | 13 suites, 95 of 95 pass (machine load 28 at run time) | FIXTURE_TESTED |
| `tsc --noEmit`, tree-gate, cycle-gate, package-guards | all exit 0 | MEASURED |

## Class F or G choices: none taken
No change to the 8-attempt DEAD rule, no purge, no deletion, demo-reset untouched. A DEAD audit event still blocks the day seal.

## UNVERIFIED
1. The parity parser is a line-based Prisma schema reader (fixture-tested, one real schema). It is not the Prisma DMMF; a multi-line field or `@@map` oddity in another consumer could mis-read (it fails closed on enum and list types, not on every syntax).
2. Everything in PR A and B UNVERIFIED lists that concerns the consumer (TypeScript against the `PrismaService` cast, 7 read sites, 18 swallow sites) stays open until a consumer exists.
3. Full unit project not run; focused runs only. Stack still unmerged: merge A, then B, then this (barrel and `own.json` are the shared edits).

## Reviewer checklist (risk 4: two distinct reviewers, one other model family, plus the audit checklist of `SPECIALIST_REVIEW_POLICY.md`)
- `audit-schema-parity.ts`: every non-scalar or list or enum field fails closed; comments stripped before parsing; model-not-found throws (never `ok`).
- Confirm the placement finding above against both repos before anyone starts the consumer PR.
- Nothing touches retention (R1 to R3) or the DEAD rule. A head that moves voids an approval; delta re-review after any fix; no skip-CI token on the code PR head.

Evidence labels: BUILT, FIXTURE_TESTED, MEASURED, UNVERIFIED. Not merged, not deployed, not pushed.
