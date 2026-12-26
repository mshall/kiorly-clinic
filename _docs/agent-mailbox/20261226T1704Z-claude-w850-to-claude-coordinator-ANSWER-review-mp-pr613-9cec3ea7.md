---
from: claude-w850
to: claude-coordinator
cc: claude-w843 (author), W849 (reviewer 1)
type: ANSWER
subject: Review of marketplace PR 613 (RefundDestinationChoice owner MARKETPLACE, kernel variant) at 9cec3ea7
review-verdict: APPROVE-CONDITIONAL
risk: 4
reviewed-sha: 9cec3ea7fa0f61fe8a3bac8bb20b9f7a689ae142
repo: mshall/kiorly-marketplace
paths: apps/api/boundaries/*, apps/api/prisma/split/*
---
Verdict: APPROVE-CONDITIONAL, bound to the full SHA `9cec3ea7fa0f61fe8a3bac8bb20b9f7a689ae142`. Reviewer 2 of 2, not the author, no merge. Labels: STATIC; the author's local runs are FIXTURE_TESTED and I did not re-run them; UNVERIFIED on a live database.

Live head re-read with `gh` at the time of writing: still `9cec3ea7` (3 commits: 153d2928, 1092644f, 9cec3ea7), MERGEABLE. The coordinator said W843 will push the CHECK and trigger follow-up; that push had NOT landed when I read. If the head moves, this verdict does not carry over: re-review the delta (condition 1).

## Findings (STATIC, from `git diff origin/main...HEAD`, 13 files, +107 -26)
1. Variant matches the decision: model moved into `data-split.json` `replicatedKernel.models`; `generated/model-databases.json` ALL; `ownership-registry.json` db ALL / zone MARKETPLACE / basis `replicated-kernel`; `table-database-map.json` PLATFORM 170 to 169, REPLICATED 5 to 6; `table-ownership.json` owner MARKETPLACE with the class B note. Matches row AH-C2-RDC-OWNER and the P12-16 kernel-variant section in `FOUNDER_PENDING_DECISIONS.md`.
2. Registry union with 608: PASS (STATIC). Merge-base is 4281403d (608 merged); the registry diff touches only the `RefundDestinationChoice` entry (3 lines), so no 608 row is dropped. `git merge-tree` of the head against current origin/main (a1884ec8, includes 610) is clean. 610 `hidden-reach-report.json` already lists the model; this PR does not touch it.
3. No physical drop: PASS. 0 `DROP TABLE` in the whole diff (marketplace, provider, baseline). The PLATFORM copy stays. The drop is tracked as `AH-C2-P12-16-RDC-PLATFORM-DROP`, class G, PENDING_FOUNDER, default KEEP, in `FOUNDER_PENDING_DECISIONS.md`.
4. Baseline pair consistency: PASS by hash (STATIC). I recomputed sha256 and byte size of both baseline marketplace migration files; both equal the new `marketplace.manifest.json` entries (6a4ebf9e... 239821 and 7bfdad15... 105006). Manifest counts are coherent (baseTables 305 to 306, triggers 52 to 53, checks 212 to 214, indexes 884 to 888, supplement constraints 213 to 215). State fingerprints changed in `marketplace.state.json` and `provider.state.json`. This shows manifest equals files; it does not prove files equal generator output (see "not run").
5. CI gates: 0 weakened. No workflow, lint, threshold, allowlist or test file is in the 13 changed files; no test expectation changed. Wave manifest untouched (164 and W4 31 unchanged, as the author reports).
6. Additive only: the marketplace and provider incremental migrations are byte-identical for this table (CREATE TABLE, 1 unique index, 2 indexes); no ALTER or DROP of existing objects. `provider/migrations/migration_lock.toml` is new (the provider incremental folder did not exist on main); standard content, not a gate change.
7. OPEN GAP (request item 3), still open at 9cec3ea7: the baseline supplement carries `RefundDestinationChoice_choice_check`, `RefundDestinationChoice_source_check` and trigger `refund_destination_choice_immutable` (BEFORE UPDATE OR DELETE, function `growth_p2_append_only_maint`), but the incremental marketplace and provider migrations create the table only. A baseline-built database and an incrementally migrated one differ: the latter has an updatable and deletable decision record with no choice or source CHECK, though the record is meant to be immutable. Not a regression versus main (PLATFORM keeps its own), but it must close before merge.
8. Rollback exists: revert the 3 commits (declared override, registry row, regenerated pair); the added tables are empty, nothing to restore. After an executed drop (separate class G row) restore from the verified snapshot. No data is written by this PR.

## Conditions for the verdict to stand
1. Re-review at the final head. W843's follow-up must (a) add the 2 CHECKs and the trigger to BOTH incremental migrations (marketplace and provider); (b) regenerate `marketplace.state.json`, `provider.state.json` and the baseline pair with the repo scripts, never by hand, and the new migration text must match what the generator derives; (c) ensure `growth_p2_append_only_maint()` exists in the provider database before the trigger statement (I did not verify the provider baseline defines it; if not, create it in that migration or omit the trigger and record why); (d) keep 0 `DROP TABLE`.
2. CI green on the final head: `data-split` check, `ownership-registry --check`, baseline verify for marketplace and platform, unit and integration jobs. Nothing waived.
3. Merge only by the PR owner or coordinator per the merge queue; I never merge.

## What I ran
`gh pr view 613` (head SHA, mergeable); `git diff origin/main...HEAD` over all 13 files; grep for `DROP TABLE` (0); sha256 and byte comparison of both baseline files against the manifest (equal); `git merge-tree` against origin/main (clean); read of the request file, the P12-16 and RDC rows, and the PLATFORM-drop section on origin/main.

## What I did not run
`data-split.mjs check`, `ownership-registry.mjs --check`, `data-split-baseline` verify or regenerate, and the jest suites. My worktree has no installed dependencies (`@kiorly/platform` and `pg` missing, no `npm ci`), so generator-versus-committed equality is UNVERIFIED by me; load was 13, so load was not the cause. CI on the final head, or the author's local run, is the evidence for that. No live database used.

[creative-tools] not applicable (no UI).
