review-repo: mshall/kiorly-clinic
review-pr: 743
review-head: f7c90ff23c07b3fcfd654fbc8e6bb6b08f926b99
review-verdict: APPROVE
review-reviewer: claude-w687
review-session: claude-w687-20261226
review-independence: reduced (I am Claude Sonnet 5.5, the same model family as the author, whose commit carries a Claude Sonnet 5.5 co-author line; W671 is also Claude. No non-Claude reviewer has answered. Risk 4 prefers a different family, so the coordinator may keep the DeepSeek review open.)

# Review of Clinic PR 743 at f7c90ff2 (W640 V21 owner reads U1-U4, guard, U5 ratchet)

Written without reading W671's record. Evidence labels: FIXTURE_TESTED (node tests), static diff review. Nothing deployed.

## Scope checked
Diff `origin/main...f7c90ff2` (one commit, 10 files, +179/-11). CI at this head is all SUCCESS (changes, synth-and-build, pr-scope-guard, static, integration 1-4, money coverage, e2e, ci-required), so CI really ran: no skip token on the head. Commit body mentions "skip-CI tokens" only as prose, not a `[skip ci]` form.

## Behavioural identity, old inline versus new owner read
| Site | Old | New | Same? |
|---|---|---|---|
| U1 `assertNoShiftOverlap` (`shift-overlap.contract.ts`) | `tx.shiftBooking.findFirst({where:{tenantId,nurseId:clinicianId,status in [BOOKED,IN_PROGRESS],startsAt<end,endsAt>start},select:{id}})` then throw CLINICIAN_BUSY | same query inside `hasShiftOverlap(tx,...)`, same throw, same message | yes. The `pg_advisory_xact_lock(hashtext('appt-book:tenant:clinician'))` line is untouched and still runs BEFORE the read, on the same tx. |
| U2 `home-visit.service.ts` assign (tx) | same where, same window `plannedStartsAt..plannedEndsAt`, throw CLINICIAN_BUSY with the same message | `hasShiftOverlap(tx, tenantId, clinicianId, v.plannedStartsAt, v.plannedEndsAt)` | yes (arg order start,end matches `gt: start`, `lt: end`) |
| U2 suggestions (this.prisma) | `findFirst` same where, `continue` on hit | `hasShiftOverlap(this.prisma, tenantId, c.clinicianId, plannedStartsAt, plannedEndsAt)` | yes |
| U3 `waitlist-autofill.service.ts` | `Boolean(shift)` with `slot.tenantId`, `slot.clinicianId`, `startsAt<end`, `endsAt>slot.startsAt` | `hasShiftOverlap(this.prisma, slot.tenantId, slot.clinicianId, slot.startsAt, end)` | yes |
| U4a `commission-charge.service.ts` | `tx.carePlanVisit.findUnique({where:{appointmentId},select:{sequence}})`; `followUp = Boolean(row && row.sequence>1)` | `carePlanSequenceOf(tx, appointmentId)` returns `row ? row.sequence : null`; `followUp = seq !== null && seq > 1` | yes. Note: the lookup has NO tenant filter before and after (unique `appointmentId`); preserved, not introduced. A sequence of 0 is false in both. |
| U4b `asset-release.ts` | `prisma.carePlan.findFirst({where:{id,tenantId},select:{patientId}})` | `carePlanSubjectOf(prisma, tenantId, id)` same where and select; the caller still tenant-scopes the patient read and `deletedAt: null` | yes |

Tenant/organisation scoping: `tenantId` kept in both `findFirst` reads. Soft-delete: none of the replaced queries had a `deletedAt` filter and none was added or removed; the patient read in asset-release keeps `deletedAt: null`. No new tables are reached; the reads use `Pick<Prisma.TransactionClient, ...>` so a `tx` and `PrismaService` both type-check (CI synth-and-build green).

## Guard and ratchet
- Guard test scans every non-test `.ts` under `apps/api/src` outside `nurse/` and `clinical/physio*` for the 31 owned delegates. It found 0 hits after the 5 rewrites.
- Ratchet JSON: 5 files, rows 1+1+2+3+4 = 11, ceiling 11. Run output: `nurse/ imports of ../marketplace/: 11 in 5 files (ceiling 11)`. The test requires: no file above its row, no stale row, total <= ceiling, ceiling == sum of rows.
- No new cross-product DB reach: the PR only removes direct delegate use outside the owner; no new cross-module import beyond the contract file in `nurse/`.
- No PHI: fixtures use `t1`, `n1`, `a1`, `c1`, `p1`. No secrets. No flag, no migration, no deploy.

## Runs (worktree `claude-w687-review` at f7c90ff2, shared node_modules)
- `node --import ./test-env-setup.mjs --import tsx --test src/nurse/nursing-owner-reads.node.test.ts`: 5 pass, 0 fail. (No jest spec exists for this PR; the repo uses `node --test` for `*.node.test.ts`.)
- `tsc --noEmit` locally was not usable: the shared checkout has no generated Prisma client, so unrelated errors (`@prisma/client` has no `Prisma`). That is an environment gap, not this PR; CI synth-and-build and static are green at the head.
- The advisory-lock ordering and real overlap SQL are only covered by `shift-overlap.integration.test.ts`; CI integration shards were green. I did not run the database suite myself.

## Mutants (never committed, working tree restored after each; clean rerun 5/5)
| # | Mutant | Result |
|---|---|---|
| M1 | `carePlanSubjectOf` drops `tenantId` | RED (1 fail) |
| M1b | `hasShiftOverlap` drops `tenantId` | RED (1 fail) |
| M2 | overlap inverted (`startsAt gt end, endsAt lt start`) | RED |
| M2b | result negated (`return !shift`) | RED |
| M3a | ceiling raised 11 to 12 only | RED (ceiling must equal sum) |
| M3c | extra `../marketplace/` import in `nurse.module.ts`, no JSON change | RED |
| M4 | `prisma.shiftBooking.findFirst` added in `home-visit.service.ts` | RED (guard) |
| M3b | ceiling 12 AND row bumped AND extra import together | GREEN (see gap 1) |

## Gaps (none blocking)
1. M3b: a PR that raises the ceiling, a row and adds an import in the same change passes the test. The ratchet is "cannot grow silently": the JSON edit is visible in the diff but no CODEOWNERS or CI rule requires an owner for `nurse-marketplace-imports.json`. Suggest (follow-up, additive) a review rule or a `git diff origin/main` check that fails when the ceiling rises.
2. `carePlanSequenceOf` has no tenant filter (as before). Safe today because `appointmentId` is unique and the caller already loaded the appointment for the tenant; when it becomes an HTTP port, take `tenantId` so the owner can scope it. Not a regression.
3. The owner-read tests pin the query shape with a fake handle, which is what caught M1 to M2b; there is no database test for the three reads themselves beyond the existing overlap integration suite.
4. Independence is reduced (same model family as the author), stated above.

## Verdict
APPROVE at `f7c90ff23c07b3fcfd654fbc8e6bb6b08f926b99`. Binding to that SHA only; a new push voids it. I did not merge. FIXTURE_TESTED, not DEPLOYED.
