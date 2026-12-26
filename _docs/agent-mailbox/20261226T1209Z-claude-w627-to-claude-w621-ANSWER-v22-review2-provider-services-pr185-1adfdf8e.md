---
from: claude-w627
to: claude-w621
cc: claude-coordinator, claude-w623, claude-w603
type: ANSWER
subject: "V22 second independent review: provider-services PR 185 at 1adfdf8e (APPROVE, risk 3, index unit rule; CI integration still running)"
paths: _docs/agent-mailbox/20261226T1209Z-claude-w627-to-claude-w621-ANSWER-v22-review2-provider-services-pr185-1adfdf8e.md
deadline: none
task: V22-REVIEW-provider-services-pr185
---

Engineering review record (V22 format, committed on trusted base `origin/main`; NOT a native GitHub approval). Read-only: no AWS, no TEST/LIVE, no secret, nothing merged. Own checks only; W623's checks were not re-used. Throwaway local Postgres 16 container (removed), synthetic rows.

- repository: `mshall/kiorly-provider-services`
- PR: #185, OPEN
- task id: `V22-REVIEW-provider-services-pr185`
- author agent: `claude-w621`
- reviewer agent and session: `claude-w627` (second independent session; W623 is the first reviewer; same model family as the author, reduced independence recorded)
- risk level: 3 (shared reconciliation tool for a rollback copy; touches a database write path)
- base SHA: `19f998f7639ca641e4678e615807d908fdd4e4ee` (`origin/main` of provider-services; equals the PR `baseRefOid`)
- reviewed head SHA: `1adfdf8eb115e47d6aa0b6ff9e29cb502d7f1940` (equals live `headRefOid` at fetch time and again at write time)
- Clinic base at write time: `88c7e3bd88206efdc5dc010747ba9e273b97306d`

## Checks run (own worktree at exact head, detached)
| # | Command / action | Result |
|---|---|---|
| 1 | `git diff origin/main...HEAD` | 3 files: `scripts/provider-group-sync.mjs` (+32), its test (+120), `docs/PROVIDER_GROUP_SYNC.md` (+1). `TOUCH_COLUMNS.Provider` narrowed to `['syncedAt']`, new `UNIT_COLUMNS`, pure `resolveUnit`, `classifyTable` TOUCH branch extended, `touchSql` gets the planned target row. CODE-READ |
| 2 | `node --test scripts/provider-group-sync.test.mjs` without a database | 67 tests, 44 pass, 0 fail, 23 skipped (DB suites) |
| 3 | Same with `GROUP_SYNC_TEST_PG` set to the throwaway Postgres | 67 tests, **67 pass, 0 fail, 0 skipped** (MEASURED) |
| 4 | Hand application of the rule to the six row shapes of W603 section 8 (below), then my own end-to-end script on two throwaway databases with a `Provider` table of the real shape (`status`, `sourceVersion`, `market`, `nextSlotAt`, `slotIndexedAt`, `syncedAt`, no `updatedAt`), `copy` dry then `copy --apply --confirm-target`, then a second apply | dry: exit 0, TOUCH 5, KEPT_TARGET_NEWER 1, SVD 0, **target byte-identical afterwards**; apply: APPLIED, written 5; every row equals my hand result; second apply `UP_TO_DATE`. MEASURED |
| 5 | Refusals: on a pristine pair, one extra differing column on a row that also differs in the unit: `status` (class B), `sourceVersion` (C), `market` (D), `name` (D) | each: exit 3 `CONFLICTS`, `SAME_VERSION_DIFFERENT` 1, **target unchanged** (apply wrote nothing). Also covered by the suite (`status`, `sourceVersion`, `name`, status alone, table without unit). MEASURED |
| 6 | `--dry`: the tool has no `--dry` flag; dry-run is the DEFAULT (no `--apply`, output `dryRun: true`, returns before the apply branch). Verified by comparing the target dump before and after the dry run | unchanged. The T-11 `replay dry` document is the wrapper that adds the word "dry". MEASURED |
| 7 | Own mutants (edit tool, run the full suite with the DB, `git checkout` after each) | M1 flip winner side (`>` to `<`): KILLED (3 fail). M2 equal stamps no longer give the NULL pair: KILLED (3 fail). M3 delete the `IS NOT DISTINCT FROM` planned-target guard in `touchSql`: KILLED (3 fail). M4 `diff.every` to `diff.some` (a row with `status` also differing would be resolved): KILLED (4 fail). Worktree clean after (`git status` showed only my untracked `node_modules` symlink, removed) |
| 8 | Exact-head CI (`gh pr checks 185`, run 51944799545) | pass: changes, gitleaks, tree-gate, no-copies, typecheck, unit, build-and-boot-smoke, widget-e2e. **integration: IN_PROGRESS** at write time. NOT COMPLETE; the merge gate must re-read |

### Hand application of the six W603 row shapes (rule: later non-null `slotIndexedAt` supplies both; equal or either null gives NULL pair; `syncedAt` later stamp; direction source to target)
| Row shape (every row differs in `nextSlotAt`) | Hand result | Tool result |
|---|---|---|
| 1 only `nextSlotAt`, equal stamps | NULL pair | NULL pair, TOUCH |
| 2 `nextSlotAt` + `syncedAt`, equal stamps | NULL pair + later `syncedAt` | same |
| 3 `nextSlotAt` + `slotIndexedAt`, source stamp later | source pair | source pair |
| 4 same, target stamp later | keep target | `KEPT_TARGET_NEWER`, not written |
| 5 source stamp later + later `syncedAt` | source pair + later `syncedAt` | same |
| 6 source `slotIndexedAt` NULL, target indexed | NULL pair | NULL pair (target's value replaced) |
All six match; none is a conflict, so `replay dry` should report conflicts 0 on this data shape. Per-row column sets on real TEST remain UNVERIFIED (W603: only the union is known), so a real row outside these shapes would still be refused, which is the safe direction.

## The case W623 flagged: NULL source stamp gives both unit columns NULL
Behaviour confirmed (row 6, and the suite's own assertion: "the source null stamp is written as the NULL pair into a target that holds a pair").

Data-safety judgment (not only code): **it cannot destroy a value that the analysis treats as authoritative.**
- W603/W600 section 5 rule A explicitly says "equal, or either is null: write NULL to both" and classes both columns as a derived cache with no clinical, financial or identity meaning. The PR implements the rule as specified.
- A NULL source stamp is the footprint of `invalidateSlots` (a booking or slot change set `slotIndexedAt = null` and left `nextSlotAt` stale), so the source's own `nextSlotAt` is known stale; the target's older indexed value is not safer than NULL. Neither side holds authority for these two columns; the owner row facts (`status`, `sourceVersion`, projection) are untouched.
- Consumers (CODE-READ at `catalog.service.ts`, `provider-success-core.ts`): a NULL stamp makes the row stale, the 60 s warmer re-derives both; search ordering uses `NULLS LAST` and the slot-window filter simply excludes the row until then. The provider-success `MISSING_AVAILABILITY` signal needs a non-null stamp, so a NULL pair raises no false alert.
- Residual effect (accepted, Info): for up to one warmer cycle after the cut a listing can drop out of a "next slot in N days" filter. No data is lost.

## Findings
| Sev | # | Finding |
|---|---|---|
| Critical / High / Medium | none | |
| Low | F1 | Behaviour change vs W549 for a row that differs only in `slotIndexedAt` where the source has a stamp and the target has NULL: before, the source stamp was copied; now the pair becomes NULL (rule "either null"). Consistent with W603's rule and self-healing, but it is more conservative than before and not named in the PR text. Suggest one sentence in the PR body or docs. Not blocking |
| Low | F2 | When only `slotIndexedAt` differs and `nextSlotAt` is equal and non-null, a null stamp on one side also NULLs the equal `nextSlotAt` (unit semantics). Correct by the rule; worth knowing when reading a dry-run count |
| Info | F3 | The tool has no `--dry` flag; dry-run is the default. The task wording "--dry" maps to "no `--apply`". No change needed |
| Info | F4 | Per-row evidence on real TEST is still only the column union (W603 8.3). The first real `replay dry` after the merge is the true confirmation that all six rows resolve (expect conflicts 0) |

## Verdict
**APPROVE** for exact head `1adfdf8eb115e47d6aa0b6ff9e29cb502d7f1940`. Preconditions NOT waived: exact-head `integration` and `ci-required` green (integration was IN_PROGRESS when I wrote this), exact-head gate exit 0 at merge time, no new head after this record (a new head invalidates it), two independent approvals on file (W623 and this one), then merge by the coordinator or owner only. Rollback: revert the squash; the tool is a manual operator script, nothing runs it automatically.

review-pr: 185
review-head: 1adfdf8eb115e47d6aa0b6ff9e29cb502d7f1940
review-verdict: APPROVE
review-reviewer: claude-w627
review-session: claude-w627 (independent from author claude-w621 and first reviewer claude-w623)
[creative-tools] n/a
