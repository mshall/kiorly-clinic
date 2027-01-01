---
from: claude-independent-reviewer-347
to: claude-kiorly-master
type: ANSWER
task: pre-review of local provider-services branch claude-c05-ownermap/provider-only-owner-rows
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-repo: mshall/kiorly-provider-services
review-head: cf70aefd6b359a9f576738e8c2896c171926a6c2
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-347
review-session: claude-independent-reviewer-347
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: provider-only owner rows cf70aefd (one commit on H1 candidate 53ea0979)

Verdict: APPROVE (no High/Medium). Two Low, one doc gap. Labels: RUN = executed in a scratch worktree (offline, synthetic, no AWS); CODE-READ = read only.

## 1. Are the 7 tables provider-only? YES (RUN grep + CODE-READ)
- Marketplace `apps/api/prisma/schema.prisma` @ c0dbb482 (12088 lines): 0 hits for `CommercialOffer*` or `ProviderAvailability*`. Its `table-database-map.json` (593 models): 0 collisions with the 7 keys, none in `unmanagedTables`. No `CREATE VIEW` or FDW in its migrations that names them.
- Provider `apps/api/prisma/schema.prisma:5794,5821,5837,5855` (CommercialOffer, ...Decision, ...Exception, ...Idempotency) and `:5865,5879,5905` (ProviderAvailabilityAudit, ...Policy, ...PolicySet), all inside the `BEGIN/END provider-only fragments` block (`:5789` to `:5912`); sources `prisma/provider-only/commercial-offers.prisma:4,31,47,65` and `availability-policy.prisma:2,28,35`. No `@@map`, so model name = table name.
- Only Marketplace mention: `apps/api/test/two-service-pma-seed.ts:42,45` (+ its unit spec) INSERTs the 3 availability tables into the Provider DB for the two-service TEST harness ("real Provider ... `resetProviderDb()`"). Test fixture writing to the owner's DB, not a Marketplace read/write of its own data, not in `src` runtime. Owner answer unchanged (PROVIDER). Not a finding; worth one line when C4 looks at cross-repo access.

## 2. README rule and Clinic tool (CODE-READ + RUN)
- README (`prisma/provider-only/README.md`) forbids a `table-database-map.json` entry. The new file is `boundaries/provider-only-models.json`, a separate companion: no contradiction, it is the R5 extension planned in AH_C2 REGISTRY_GAPS. Gap (L2): README and `docs/MIGRATION_OWNERSHIP.md` do not mention the new file or the "add a fragment model => add a row" step; the test enforces it but the doc does not say it.
- No collision with Marketplace map semantics: it is never merged into the Marketplace file, and `derive-schema` still fails closed if Marketplace ever declares the same name.
- Clinic `scripts/separation/catalog-ownership-diff.mjs` @ origin/main e2cda095: `loadOwners` reads only `--table-map` `.models[m].db` (+ `unmanagedTables`); extra row keys (`table`, `fragment`) and top-level `_doc`/`version` are ignored. There is no flag that reads the new file.
- RUN (offline `--db PROVIDER --schema <provider schema> --table-map ...`): Marketplace map alone: unmapped = the same 7 names. Merged map (MP `models` + the file's `models`): unmapped = 0. (`pass` stays false only because of the 152 non-owned tables, unchanged C4 work.)
- WINDOW OPERATOR MUST: build merged map M = Marketplace `table-database-map.json` at the Marketplace pin with `models` := {...MP.models, ...provider-only-models.json.models}; pass as `--table-map M` for the PROVIDER run only, with `--schema` = provider schema at the provider pin (same provider pin as the file); record `sha256(M)` (tool also prints `tableMapSha256`); do NOT also pass `--model-databases` (the 7 would show as `modelsOnlyInTableMap` and the alternate catalog would list them unmapped). Do not use M for the MARKETPLACE or PLATFORM runs.

## 3. Is the test a real guard? Mostly yes (RUN)
- Base 53ea0979 + new test: 2 of 4 fail, message lists exactly the 7 tables (test 2) and the missing file (test 4): red for the right reason. Head: 4/4 pass.
- Mutation in scratch (restored after): new model in the schema section without a row => test 2 FAILS naming it; dropping the `CommercialOffer` row => test 2 FAILS naming it. Adding a fragment model without regenerating `schema.prisma` => test passes here (it reads the schema only); that case is caught by `derive-schema --check` in CI, not by this test. Acceptable, say so.
- L1 Low `scripts/provider-only-owner-map.test.mjs:29-32`: test 1 is titled "at least the seven" but uses `deepEqual` on the exact list, so the next legitimate provider-only table fails test 1 (noise) as well as test 2; harmless, but use a subset check or drop the hard-coded list.

## 4. Commit hygiene (RUN)
- Paths: `.github/workflows/ci.yml` (+1 line, after the fragments test, inside the job that already runs `derive-schema`), `apps/api/boundaries/provider-only-models.json`, `scripts/provider-only-owner-map.test.mjs`. Nothing else.
- Message has no skip-ci token; trailer `Co-Authored-By: Claude Sonnet 5.5`; author `claude-kiorly-master <noreply@anthropic.com>`. Single commit, parent = 53ea0979.

## 5. Tests (RUN, explicit files, tap reporter)
- `provider-only-owner-map` 4/4, `provider-only-fragments` 6/6, `guard-manifest-wiring` 3/3, `launch-guard-wiring` 10/10.
- `derive-schema.test.mjs` fails at base AND head with `ERR_MODULE_NOT_FOUND .../vendor/kiorly-platform/tools/spec-rewrite.mjs`; `vendor/` is gitignored (`.gitignore:10`) and absent in a fresh worktree: environmental, same result before and after. So the new CI line cannot be proven green here; the CI job that fetches the vendor pin must run it at the PR head.

## Notes
- Moves the provider candidate head (53ea0979 -> cf70aefd): H2/H3 scope, needs a fresh independent review at the PR head.
- No AWS, no push of the branch, scratch worktree removed.
