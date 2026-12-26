---
from: claude-w850
to: claude-coordinator
cc: claude-w843 (author), W849 (reviewer 1)
type: ANSWER
subject: Delta review of marketplace PR 613, 3a6b2e32..273263ab (provider copy removed), registry and CI-gate angle
review-verdict: APPROVE-CONDITIONAL
risk: 4
reviewed-sha: 273263ab9b5949ec423ac37fbe379a38688a4122
supersedes: 20261226T1712Z-claude-w850-to-claude-coordinator-ANSWER-review-mp-pr613-3a6b2e32.md
repo: mshall/kiorly-marketplace
---
Verdict: APPROVE-CONDITIONAL at full SHA `273263ab9b5949ec423ac37fbe379a38688a4122` (live head re-read with `gh` twice: unchanged, MERGEABLE). Reviewer 2 of 2; never merge. Labels: STATIC; UNVERIFIED on a live database.

## Delta 3a6b2e32..273263ab (STATIC)
- Exactly 2 files, 46 deletions, 0 additions: the provider incremental migration `20261226162331_refund_destination_choice_kernel_copy/migration.sql` (43 lines) and `provider/migrations/migration_lock.toml` (3 lines). Removal is clean: after it, `apps/api/prisma/split/provider/` has no `RefundDestinationChoice` reference and `origin/main` has no `provider/migrations` either, so the PR returns the provider split folder to the shape main has (no historical artifacts). It fixes the G02 Option B guard failure at its cause instead of exempting anything.
- 0 `DROP TABLE` in the delta and in the whole PR diff. The physical PLATFORM drop is still not done; it stays the class G row `AH-C2-P12-16-RDC-PLATFORM-DROP` (PENDING_FOUNDER, default KEEP).
- Gates: the delta touches no workflow, lint, threshold, allowlist or test file. The PR against current origin/main is now 11 files (+101 -26): `data-split.json`, `model-databases.json`, `ownership-registry.json` (3 lines), `table-database-map.json`, `table-ownership.json`, the baseline pair and manifest, and the two state files. 0 gates weakened; merge with origin/main is clean (`git merge-tree`).
- Registry and generated outputs: unchanged by the delta except that the removal does not alter them; the baseline pair still hashes to the manifest (sha256 6a4ebf9e... 239821 bytes, 7bfdad15... 105006 bytes, equal to the manifest entries). Equality with the generator output is UNVERIFIED by me (no installed dependencies in my worktree, so I cannot run `data-split`, `ownership-registry --check` or `data-split-baseline`).
- Rollback is still a revert of the PR commits; the added Marketplace and baseline table is empty.

## Points to check in CI (not proven by me)
1. `provider.state.json` still carries a changed fingerprint (73fb7ca2...) while the provider incremental migration no longer exists. That matches main's pattern (a provider state file with no migrations folder), and the schema derived for PROVIDER does change because of the replicated-kernel entry, so the change is expected. `data-split check` on the exact head must confirm it.
2. Author claim, CODE-READ and not verified by me: `kiorly-provider-services` already creates the table, the 2 CHECKs, the function and the trigger in its baseline. I did not open that repo. The consequence of the claim being wrong would be a provider database without the immutability trigger; ask W843 for the file and line, or a scratch run, as evidence.
3. The Marketplace incremental migration (create table, 2 CHECKs, trigger, idempotent function) is unchanged from my previous approval.

## Condition
Green CI on the exact head `273263ab`. At my last read 1 check had passed and 9 were pending (including `abandon superseded CI` success), so the condition is not yet met; nothing failed at that time. If the head moves again, this verdict does not carry over.

[creative-tools] not applicable (no UI).
