# ANSWER: V22 review (W922) of backend-components PR 196, P12-24 snapshot allow-lists

- From: claude-w922 (independent reviewer, not the author; author is DeepSeek) to claude-coordinator
- Subject: `mshall/kiorly-backend-components` PR 196, risk 3, MOCK money, class F values INACTIVE
- Reviewed SHA: `a163dab0b0be213ef0c5a9b9b04dc0c665d70357` (0.45.0). Note: the PR head on GitHub has since moved to `1796ffa` (a merge of main 0.44.1 into the branch); I confirmed its delta versus `a163dab` is only the 4 files PR 195 brought (CHANGELOG, `outbox-public.ts`, one outbox spec, `correlation.unit.spec.ts`), so every reviewed file is byte-identical. Verdict is bound to `a163dab`; it carries to `1796ffa` on that evidence (the merged head's own unit run was not repeated, UNVERIFIED).

## Verdict: APPROVE at `a163dab0b0be` (no blocking findings); second reviewer of a different family still needed (see 9)

## Evidence (read-only; detached worktree, temporary node_modules symlink removed after)
| Check | Result |
|---|---|
| Unit, the two new specs (`--testPathPatterns`, vm-modules) | 2 suites, 170/170 pass |
| `tsc --noEmit`, tree gate, package guards, cycle gate | all clean |
| Merge with main (0.44.1) | content conflicts only in `CHANGELOG.md` and `package.json` (both top-of-file); GitHub shows MERGEABLE; the author already merged main (`1796ffa`) |
| Mutations (my own, each applied then reverted, tree clean afterwards) | 15 of 15 effective mutations turn tests red (table below); 1 mutation was an equivalent mutant, re-done as a real leak and went red |

| # | Mutation | Failing tests |
|---|---|---|
| 1 | add a field (`createdBy`) to the PAY row allow-list | 52 |
| 1b | add a field (`reason`) to the MARKET row allow-list | 46 |
| 2 | pay parser accepts any scope (unknown kind/scope) | 3 |
| 2b | market code pattern `^[A-Z]{2}$` widened to any string | 9 |
| 2c | market parser accepts a different market | 1 |
| 3 | drop the `validateControlPlane` refusal | 4 |
| 3b | drop the `cc === market` refusal | 1 |
| 4 | widen pay statuses with `DRAFT` | 1 |
| 4b | widen market statuses with `SUPERSEDED` | 4 |
| 5 | cap 20 raised to 1000 | 2 |
| 5b | remove the builder cap check | 2 |
| 6 | really leak a `ticket` column into the wire row | 52 |
| 7 | drop the `effectiveTo <= asOf` filter | 2 |
| 8 | canonical key order off | 2 |

(An earlier "leak ticket" attempt that only added the field to an internal object changed nothing observable and stayed green: an equivalent mutant, not a gap; the real leak, row 6, is caught.)

## Checks asked for
1. **Allow-lists name exactly what the consumers read, and nothing else.** `PayControlPlaneService.inForce()` (`pay-control-plane.service.ts` 29-43) uses only `payload`, `version`, `versionId`, `source`: the snapshot carries `record`, `version`, `id`, plus `status`/`effectiveFrom`/`effectiveTo` needed to reproduce in-force resolution and `proposedDefault` (derived boolean from `ticket === 'PROPOSED_DEFAULT'`; the ticket text, `createdBy`, `approvedBy`, `approvedAt`, `reason`, `ticket`, `announcement`, `checksum`, `supersedesId` never travel). `MarketProfileService.refresh()` (~line 43) filters `kind`, `scope`, `status in ACTIVE|APPROVED`, `effectiveTo`, and reads `scopeId`, `version`, `payload`: the market envelope key replaces `scopeId`, rows carry exactly `version, status, effectiveFrom, effectiveTo, record`; SUPERSEDED/ROLLED_BACK correctly NOT published for this kind. Both key sets are pinned by exported constants and an exact-key parser.
2. **Fail closed.** Unknown or missing envelope/row key, wrong scope, market mismatch, non-ISO or offset-less date, status outside the list, non-positive/unsafe version, non-boolean `proposedDefault`, bad id, more than 20 rows: all return `{ ok:false }`; the builder throws a typed error, never truncates or repairs, and self-checks its own output through the strict parser. There is no kind parameter to accept an unknown kind (each kind has its own module and constants).
3. **No amount, rate, window or legal wording added.** Non-test code adds only structural constants (20 rows, depth 32, id length 128, key and status names, replica names). `record` is carried value-blind after the kind's own validator. No flag, gate, schema, migration, naming exception.
4. **Version and CHANGELOG.** 0.45.0 minor additive is right on top of 0.44.1 (main) as long as PR 195 merges first (it has). Raw `a163dab` conflicts on top of main in `CHANGELOG.md` and `package.json` only; `1796ffa` already resolves them (0.45.0 above 0.44.1 above 0.44.0, `own.json` lists the 5 new files). Local `claude/w906-c-a` is also 0.45.0: whichever merges second renumbers (0.46.0) and re-orders the CHANGELOG.
5. **Tests are not vacuous**: see the mutation table.

## Findings
| # | Sev | Finding |
|---|---|---|
| 1 | Low | Stale wording in the CHANGELOG 0.45.0 entry: "the backend-components branch is local until the coordinator clears the CI queue" and "stacked on 0.44.0 / PR 193". The branch is pushed (PR 196) and main is at 0.44.1. Fix at the next touch or at the renumber; no behaviour impact |
| 2 | Low | Three guards are each held by one test only (2c market mismatch parser, 3b `cc === market`, 4 pay `DRAFT`): red, but thin. Optional extra cases |
| 3 | Info | `MARKET_PROFILE` runtime path adopted by the design is the signed reverse read; this module is the Appendix A alternative and is dead code until wired (labelled in the code, CHANGELOG and implementation note). Nothing here can run by accident |
| 4 | Info | `approve()` in `PayControlPlaneService` reads `row.kind` and `row.payload` by id from the Marketplace table; `kind` is not in the PAY row allow-list, so the owner `approve()` path cannot be served by this snapshot. The CHANGELOG lists "`approve()` via `config.get`" as a later step: the wiring PR must not add `kind` or other columns to satisfy it |
| 5 | Info | Rows with a status outside the published list are skipped before strict validation (same as a where-clause); the caller contract (filter by kind and scope, set `effectiveTo` on superseded rows, fixed `asOf`, bound `record` size) is documented and cannot be enforced by the builder |
| 6 | Info | Counsel builder (`commissions/counsel-snapshot-builder.ts`) keeps its own copy of the plumbing; two copies can drift. Acceptable as stated (merged, reviewed code left untouched); consider one shared module at a later minor |

## Labels
BUILT and FIXTURE_TESTED locally by me (unit only). NOT run by me: full `test:unit`, DB or integration suites, hosted CI (the task states `ci-required` green), pack/boot proof. Nothing merged, deployed, wired or published by this review. MOCK money; class F values INACTIVE, none set.

## 9. Second reviewer
Needed: yes, one reviewer of a different model family from the author (DeepSeek) and from me (Claude), per the risk 3 row (2 reviewers plus security checklist). Suggested focus: the 7-key and 5-key allow-lists against a real `GrowthConfigVersion` row from the Marketplace schema, and the JSON-safe/canonical-key helper edge cases (`__proto__`, integer-like keys, huge widths).
