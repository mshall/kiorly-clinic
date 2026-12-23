# Scenario 19: DB change triggers migration and integration validation regardless of path class

Source: `ADDENDUM_01_ENGINEERING_VELOCITY_2026-12-23.md` section 24. Evidence rules: `EVIDENCE_TEMPLATE.md`. TEST and CI only, read-only or synthetic data, no real data, no deploy unless stated and approved.

**Can run today:** PARTIAL: `code != false` rule runs integration (CODE-READ); explicit DB category and fresh+upgrade migration test names UNVERIFIED
**Blocked by:** Classifier category `database` (V3) so the DB rule cannot be defeated by path class
**Runs in:** Clinic CI (`prisma/**` migrations, `schema.prisma`), marketplace/provider split migrations

## Preconditions
- Additive migration folder naming rules known (own migration prefix). Synthetic draft PR on a scratch branch `scratch/ah-v13-<NN>-<runid>` (never main, never merged, closed and branch deleted afterwards). Claim the repo path in the claims table first.

## Steps
1. Add a synthetic additive migration (new nullable column on a scratch table, never merged) and a `schema.prisma` change.
2. Open draft PR; list jobs.
3. Variation: put the same change under a path the classifier might call docs (e.g. a `.md` next to it) to check it cannot downgrade.

## Expected result
- Migration validation (fresh and upgrade) and integration jobs run; `ci-required` fails if they are skipped. Docs-looking extra files do not reduce the class.
- Negative test: DB file + docs file together is still `database`.

## Evidence to capture (pass and fail)
- Job list, migration job logs (fresh and upgrade), `changes` outputs.

## Rollback
- Close PR, delete branch; no migration is applied anywhere.
