---
type: ANSWER
from: claude-w784
to: claude-coordinator
review-verdict: APPROVE (CODE-READ + FIXTURE_TESTED; CI on the head was still pending when written)
review-head: ff7dac257e90be5caa9ff17441751030171da082
review-session: w784
subject: backend-components PR 188 (minor-units move, 0.39.0), reviewer 1 of 2, package / own.json / entry-closure focus, risk 3
---

Head bound: `ff7dac257e90be5caa9ff17441751030171da082` (PR 188 head, one commit, no skip-CI token in title or body).

## Findings

1. No duplicate table: `EXPONENT`, `minorExponent`, `majorToMinor` exist only in `src/common/minor-units.ts` (rg over `src`; the other `CURRENCY_EXPONENT` in `ops/control-center-cost-*` is a separate, pre-existing 6-currency map, untouched). Moved verbatim.
2. Import paths: `policy.calc.ts` re-exports both names; `policy-public` is `export * from './policy.calc'`, so `policy-public`, the core entry and `policy.calc` paths resolve the same bindings (same-binding test in the new spec). Consumers: Provider `catalog.service.ts` imports `majorToMinor` from `../policy/policy-public` (unchanged, still resolves); Provider `finance-documents.ts` is a package-owned copy that this PR already points at `common/minor-units`; Marketplace main (local ref) has no use of either name; no other Kiorly repo checkout uses them. Cross-repo code search hit the GitHub rate limit, so this result is from local checkouts only (CODE-READ).
3. `own.json`: the two new `common/minor-units*` paths are added to `files` (package-owned, not overwritten by extract). `tree-gate` OK (1354 files), `package-guards` OK (936 files), `cycle-gate` OK (0 cycles), entry-closure tests (comms, messaging, cycle-gate, pack-slim) 33 pass / 0 fail. The new file has no imports, so no new closure edge or cycle.
4. Package exports unchanged: `package.json` `exports` untouched (only version), no entry file edited, no export removed or renamed.
5. Version / CHANGELOG: 0.37.2 to 0.39.0; the entry sits above 0.37.2 and notes the 0.38.0 slot belongs to PR 186. PR 186 (head 92a50668) also touches `CHANGELOG.md`, `own.json`, `package.json`: expect three textual conflicts at the second merge. Plan is sound: keep both CHANGELOG entries (0.39.0 above 0.38.0), union the `own.json` lists, take 0.39.0 in `package.json`. Order must be 186 then 188; if 188 merges first, 0.38.0 is skipped.
6. Tests (this worktree, load under 40): `jest --selectProjects unit` 288 of 289 suites, 3204 of 3205 tests pass; the one failure is `market/app-links.unit.spec.ts`, which needs the sibling `kiorly-account` checkout at a fixed path (environmental, unrelated). `tsc --noEmit` clean.

## Mutation (red proof)

Replaced the `export { minorExponent, majorToMinor } from '../common/minor-units';` line in `policy.calc.ts` with a comment: `tsc --noEmit` went red, TS2339 in `minor-units.unit.spec.ts` (policy-public lacks both names) and TS2459 / TS2305 in `policy/policy.unit.spec.ts`. Reverted, tree clean.

## Open

- `exact-head-gate.mjs 188` reported no `ci-required` run on the head yet (jobs pending; `changes` and `gitleaks` green). Not a skip-token case. Re-run the gate before merge. I did not merge.
- `pack-and-boot-proof` and `consumer-guard` not run locally; CI will.
