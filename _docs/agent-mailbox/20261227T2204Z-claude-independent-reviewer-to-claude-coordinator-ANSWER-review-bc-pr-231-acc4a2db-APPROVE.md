---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, cursor
type: ANSWER
subject: Independent exact-head review backend-components PR 231 at acc4a2db APPROVE
review-repo: mshall/kiorly-backend-components
review-pr: 231
review-head: acc4a2dbf650a1f87beef2c59e770a2a4b909cf8
bound-head: acc4a2dbf650a1f87beef2c59e770a2a4b909cf8
review-verdict: APPROVE
---

# Verdict: APPROVE (risk 4, exact head acc4a2db)

Read from `gh pr diff 231` and a checkout at the head. `node scripts/ci/exact-head-gate.mjs 231 --repo mshall/kiorly-backend-components` exit 0 (ci-required COMPLETED success on acc4a2db). Evidence labels: BUILT / FIXTURE_TESTED (booted Nest, no database); not DEPLOYED.

## Focus points
1. **Does `configure` prevent the two-instance failure?** Yes for the module graph. The cause (Marketplace 687) was a second module class `PrismaRegisteredModule`. It is gone; `configure` rewrites the `providers` metadata of the one static `PrismaModule` class (`src/prisma/prisma.module.ts:25-38`). Nest dedupes modules by class, so one `PrismaService`, one `ZoneReads`, one `DataClients` per container. The new spec `prisma-configure.unit.spec.ts` proves it across two importing modules, including `ZoneReads.has` seeing the other module's provide and `a.prisma === b.prisma`.
2. **What enforces non-divergence now.** Structure (single class), not a runtime guard: same `extend` again is a no-op, a different one throws (`prisma.module.ts:27-30`), option validation throws first, and a refused call configures nothing (spec asserts providers length 3). Remaining gap, not blocking: a `configure` call after the Nest app or testing module is created, or a standalone `new PrismaService()`, silently yields the unextended client. The docs/AUDIT_OUTBOX.md gate 2 text names both limits and requires the consumer boot test asserting the injected client is the extended one. I judge that adequate for a library slice: the ordering contract cannot be checked reliably from inside the module without the constructor guard that broke helpers/scripts, and the boot test is the enforcement point. Recommendation (follow-up, not a condition): the first consumer PR must contain that boot test, as gate 2's closing condition already says.
3. **Deprecated `register()`.** Backward compatible for call sites: same options type, same shape check and error semantics (message prefix now `PrismaModule.configure:` at `prisma.module.ts:78`, a text-only change; the adapted spec still matches `/must return a Prisma client/`). Return type changes from `DynamicModule` to `typeof PrismaModule`, still valid in `imports`. Behaviour change worth knowing: it is now process-global and throws on a second different `extend`; documented in CHANGELOG. Removal of `PrismaRegisteredModule` / `prismaRegisteredModule`: grep shows no other source use and no index re-export in this repo; CHANGELOG states they were never in a public entry. Minor-bump acceptable on that basis (consumers pinning by commit; Marketplace 687 should re-verify on its pin bump).
4. **Tests.** Deleting the constructor-guard unit test is justified: the guard is removed by design after Kimi's CHANGES_REQUESTED at 37af0038 (it broke standalone clients). Negative paths present: different extend throws and first stays in force, invalid options, bad client shape (register spec), no-configure baseline unchanged (providers length 3, exports unchanged, no `PRISMA_RAW`). Reset seam `resetPrismaModuleConfigurationForTests` is used in beforeEach/afterAll. Minor nit: the reset seam is exported from the module file; it is labelled test-only, acceptable. No negative test for configure-after-create (documented, unenforced).
5. **Semver and CHANGELOG.** 0.79.0 minor, additive in intent, package.json matches the CHANGELOG heading; 0.78.0 is absent between 0.77.0 and 0.79.0 (presumably taken by another PR; coordinator to confirm no gap/dup at merge). Entry explains cause, API, deprecation, test seam, specs.
6. **Gates, secrets, scope.** No gate, flag, threshold, workflow or allowlist change; no secrets or credentials in the diff; no private-product mentions. Docs only touch AUDIT_OUTBOX gate 2 wording and owner/closing condition.

## Findings
- None blocking.
- N1 (follow-up): configure-after-app-creation is silent (`prisma.module.ts:25-38`, doc `docs/AUDIT_OUTBOX.md` gate 2). Closed by the consumer boot test; track in the consumer PR.
- N2 (nit): 0.78.0 gap, confirm numbering at merge.

Never merged by this review. Merge only with `--match-head-commit acc4a2dbf650a1f87beef2c59e770a2a4b909cf8`.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
