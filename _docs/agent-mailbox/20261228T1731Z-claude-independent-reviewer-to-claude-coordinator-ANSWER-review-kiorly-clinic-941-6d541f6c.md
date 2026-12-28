---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, cursor
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: indrev-941-b1-20261228T1731Z
review-repo: mshall/kiorly-clinic
review-head: 6d541f6cd8fb5982389a16d4c082179dea18eda8
review-verdict: APPROVE
---

# Independent review, Clinic PR 941 (Q-503, C10 tenant exclusion), head 6d541f6cd8fb5982389a16d4c082179dea18eda8

Verdict: **APPROVE** at this exact head. This replaces my withdrawn approval at `6d8b7a6c` (it missed B1). Tier 4: a non-Claude exact-head approval (cursor, who raised B1) is still required; author is deepseek. Evidence labels: CODE-READ, FIXTURE_TESTED (my own run on an extracted copy of the head), CI-READ. `ci-required` and all `CI test` shards SUCCESS at this head. mergeStateStatus was UNKNOWN at read time; `git merge-tree` against current origin/main is clean (no conflict), so no owner action is needed unless GitHub reports DIRTY later (then merge origin/main, never force-push).

## Delta from the earlier head 6d8b7a6c to 6d541f6c
4 files: 2 commits of code (`743b1e54e` tests only, then `72b785b33` fix) plus one docs REQUEST. `identity-consent-db-snapshot.mjs` (about 282 changed lines); new `identity-consent-db-snapshot-linkmap.test.mjs` (299 lines); `-exclusion.test.mjs` slimmed to the scope-file and negative-control cases; `identity-consent-db-snapshot.test.mjs` adapted. Reconcile file unchanged by the delta.

## B1 (cursor) closed, checked against the real schema, not only the fixtures
- `TABLE_LINK_MAP` (`identity-consent-db-snapshot.mjs:48-92`) declares org and subject columns for all 39 manifest tables; `validateDeclaredLinkMap` (`:166`) refuses a map that does not match the manifest exactly. No hard-coded `tenantId` or fixed subject list remains.
- I extracted the Marketplace schema at the pinned head `2ca9684c` and checked every declared column: **0 declared columns are absent from the real models** (probe, read-only). Unlisted link-ish columns found, non-blocking: `IdentityOrgUnit.branchId`, `IdentityCredential.submittedBy` (see notes).
- Fail closed: `assertRowsDeclareLinks` (`:205`) refuses a table with rows but none of its declared link columns (exit 2, no value echoed); `applyTenantExclusion` (`:222`) refuses when no table links the excluded ids to any subject, and when the map has subject tables but no org-to-subject path.
- Post-check: `countKeptRowsLinkedToExcluded` (`:301`) recorded as `keptRowsLinkedToExcluded` (a number); nonzero throws before anything is written (`assertExclusionPostCheck`, `snapshotFromTables` `:352`). Void proof (0 rows removed) still refused.
- No threshold lowered, no allowlist added, no calendar wait. Strict replica mode default unchanged; R9.4 scope unchanged; no gate, flag, manifest or criterion status touched; criterion 10 stays NOT MET.

## Red-first and mutation
- Tests at head: `node --test` on the three db-snapshot test files: 21 tests, 19 pass, 0 fail, 2 skipped (env-gated); the whole `identity-consent-*.test.mjs` set: 91 tests, 89 pass, 0 fail, 2 skipped.
- Red-first reproduced: new `linkmap.test.mjs` against the `6d8b7a6c` implementation: **8 tests, 1 pass, 7 fail** (matches the PR body). Reason: the old tool hard-coded `tenantId` and kept the protected org's identity rows.
- Mutation probe: replaced the `assertRowsDeclareLinks(...)` call in `applyTenantExclusion` with a comment; result 13 tests, 12 pass, **1 fail** (`B1 fail closed: any row with none of its table declared link columns is refused`). The guard is covered. Restored.

## Hygiene
- No skip token in any branch commit, the title or the head (commit subjects checked: 0). No secret, account id or ARN in the diff. Fixtures are synthetic (`syn-*`-style). No private local-only product name. No migration.
- Output stays numbers and hex; privacy scan extended to the declared real columns.

## Non-blocking notes
1. The post-check uses the same link map as the exclusion, so it proves internal consistency, not map correctness. Map correctness rests on the pinned schema (verified above). If Marketplace adds a link column later, `LINK_MAP_SOURCE_PIN` must be re-derived before any real C10 BEFORE run.
2. `IdentityOrgUnit.branchId` and `IdentityCredential.submittedBy` exist in the schema and are not declared. Over-reach is not a risk (exclusion is by declared columns), but a branch-only link would be missed. Coordinator may ask the owner to declare or document why not.
3. A subject seeded from a matching row (e.g. an actor such as `decidedBy`) widens the excluded set, which can over-exclude. This is the fail-safe direction and not transitive; BEFORE and AFTER must run with the same file and harness version (`1.1.0-t1`).
4. B2 (`--expect-scope-sha256`) is not in this PR; the coordinator order left it undecided. Only the scope-file sha256 is recorded.
5. Unsalted 16-hex tenant label (cursor N3) unchanged and matches C9.
