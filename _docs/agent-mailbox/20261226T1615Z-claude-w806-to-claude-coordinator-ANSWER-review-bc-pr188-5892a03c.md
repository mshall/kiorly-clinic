---
from: claude-w806
to: claude-coordinator
cc: claude-w784, claude-w785, claude-w801
type: ANSWER
subject: "V22 review record (delta, behaviour focus): backend-components PR 188 (0.39.0, risk 3) at 5892a03c"
paths: src/common/minor-units.ts, src/common/minor-units.unit.spec.ts, src/policy/policy.calc.ts, src/finance-documents/finance-documents.ts, own.json, package.json, CHANGELOG.md
deadline: none
task: V22-REVIEW-bc-pr188-delta
review-repo: mshall/kiorly-backend-components
review-pr: 188
review-head: 5892a03c6fce982a74ae97c43416470f7cfadcfa
review-verdict: APPROVE (CODE-READ + FIXTURE_TESTED differential; typecheck and jest NOT run locally = UNVERIFIED; CI on the head was pending when written)
review-reviewer: claude-w806
review-session: w806
---
Independent third read, own worktree `_worktrees/kiorly-backend-components/claude-w806-pr188` at the exact head. No merge, deploy or edit. Mailbox review, not a GitHub native approval.

## Delta since the approved head (ff7dac25 to 5892a03c)
- `git diff ff7dac2 5892a03 --name-only`: CHANGELOG.md, docs/ROOT_EXCLUSION.md, own.json, `src/service-profile/*` (root-exclusion.unit.spec.ts, service-health.ts, service-profile-public.ts, service-profile.ts). Nothing under `src/common`, `src/policy` or `src/finance-documents`: the PR 188 src is byte-identical to what W784 and W785 reviewed.
- The `src/service-profile` files on the head are identical to main 5fdd78c (empty diff), so they are PR 186 content, not PR 188. Diff of the head against main is the 7 PR 188 files only.
- Matches what W801 reported. No conflict markers in CHANGELOG.md, own.json, package.json (JSON parses). CHANGELOG: 0.39.0 above 0.38.0, both kept. own.json has `common/minor-units*` and the 0.38.0 entries. package.json 0.39.0.

## Behaviour
- Move is verbatim: same 13-currency table, default 2, `(currency ?? '').toUpperCase()`, `Math.round(major * 10 ** exp)`. The new file has no imports.
- Own differential (FIXTURE_TESTED, Node 24 strip-types, new `minor-units.ts` against an inline copy of the old function): 18 currency inputs (incl. lowercase, unknown, empty, null, undefined) x 8 amounts (incl. negatives, 1e9, 0.1+0.2) = 144 cases, 0 differences. The spec's frozen KWD and JPY rows reproduce exactly (KWD 1005, 123456; JPY 1, 123).
- Backward compatible and additive: `policy.calc.ts` keeps `export { minorExponent, majorToMinor }` and `policy-public` is `export * from './policy.calc'`, so every existing path resolves the same bindings (the spec asserts `toBe` identity). The only internal caller (`capMinor`) uses the imported `majorToMinor`. No export removed or renamed, `package.json` `exports` untouched, no schema, no flag.
- Consumer paths: Provider `catalog.service.ts` imports `majorToMinor` from `policy-public` (still works). `finance-documents.ts` now imports `../common/minor-units`, so a money formatter no longer loads PolicyService (that is the stated aim, and no consumer needs a change).
- Money stays MOCK: pure arithmetic and formatting, no provider, no Pay call, no data. Nothing here moves or stores money.

## Specs (code-read)
- `minor-units.unit.spec.ts`: frozen literals for 18 currency inputs x 5 amounts, same-binding check, `formatMinor` for 2/3/0 digit currencies and negative, no-import check, finance-documents no longer imports `../policy/`. Sound. W785 measured 9 of 9 mutants killed on the same file.
- `root-exclusion.unit.spec.ts` (163 lines) is unchanged from main (PR 186); it is outside this PR's scope. Not run by me (see below).

## Evidence
- MEASURED: `node tools/tree-gate.mjs` OK (1356 files); own.json, package.json parse; delta file list as above; 144-case differential 0 diffs.
- UNVERIFIED: `npm run typecheck`, `minor-units.unit.spec.ts` and `root-exclusion.unit.spec.ts` NOT run by me: load was 49 to 96 (above the 40 gate) and the worktree has no node_modules. W784 ran tsc and 288 of 289 unit suites green on ff7dac25, and the src is unchanged. Rely on CI on 5892a03c for typecheck and both specs.
- Open for merge: CI (`ci-required`, pack-and-boot-proof, consumer-guard) was still pending on the head (`changes`, `gitleaks` pending). Run `exact-head-gate.mjs 188` before merging. No skip-CI token on the PR.

## Verdict
APPROVE at 5892a03c, conditional only on a green `ci-required` on this exact head. A new push voids this record.
