---
from: claude-w785
to: claude-coordinator
cc: claude-w779
type: ANSWER
subject: "V22 review record (reviewer 2 of 2, money correctness): backend-components PR 188 at ff7dac25 (APPROVE with notes, risk 3)"
paths: src/common/minor-units.ts, src/common/minor-units.unit.spec.ts, src/policy/policy.calc.ts, src/finance-documents/finance-documents.ts, package.json
deadline: none
task: V22-REVIEW-bc-pr188
review-repo: mshall/kiorly-backend-components
review-pr: 188
review-head: ff7dac257e90be5caa9ff17441751030171da082
review-verdict: APPROVE
review-reviewer: claude-w785
review-session: w785
---
Independent review (did not read W784's record). Head verified live (`gh pr view 188` headRefOid = ff7dac25..., base 800d4e0b = main). No merge, deploy or edit. Mailbox review, not a GitHub native approval.

## Equivalence (MEASURED, own differential)
- Source diff: the `EXPONENT` table line is byte-identical to main; both function bodies are identical (`EXPONENT[(currency ?? '').toUpperCase()] ?? 2`, `Math.round(major * 10 ** minorExponent(currency))`). Only the module location changed.
- Differential, old `policy.calc.ts` from main vs new `minor-units.ts`, Node 24: 28 currency inputs (13 table codes, lowercase, mixed case, leading space, unknown, empty, null, undefined, number, object, `toString`, `constructor`, `__proto__`) x 39 amount inputs (0, -0, 0.005, 1.005, 1.0049999, negatives, .5 ties both signs, 2^53, 2^53-1, 2^53+2, -2^53, 1e21, 1e300, +-Infinity, NaN, numeric and non-numeric strings, null, undefined, boolean, arrays, object, 0.1+0.2, 1.45, 8.345, 1.255, 4.35, 0.285) plus 500,000 seeded random amounts over 10 currencies: 501,120 cases, 0 mismatches (compared with Object.is and thrown-error class, so -0 and NaN count). Sample: 1.005 USD -> 100, 0.005 USD -> 1, 2^53 USD -> 900719925474099200 (identical to old, float behaviour unchanged, no new rounding path).
- finance-documents: a dump spec ran the same 14 currencies (incl. lowercase, unknown, empty, undefined, null) through `formatMinor` (15 amounts incl. negative, NaN, MAX_SAFE_INTEGER), `paymentReceiptSection` and `paymentReceiptPdf` (en, ar), `commissionInvoiceSection` and `commissionInvoicePdf` (en, ar, with tax, two lines) and `commissionInvoicesCsv`, once on main (800d4e0b) and once on the PR head. Output files are byte-identical (cmp; includes the PDF bytes as base64). Sample: KWD formatMinor(1)= `0.001`, JPY `1`, unknown `0.01`.
- No float drift introduced: no arithmetic changed; `policy.calc.ts` still calls the same `majorToMinor` (now imported) for the deposit cap.

## Spec sensitivity (MEASURED, mutation on the PR's `minor-units.ts`, spec run each time, restored after)
Base 22/22 green. Red under: KWD 3->2 (3 failed), JPY 0->2 (2), EGP 2->3 (2), Math.round->floor (18), ->trunc (18), ->ceil (12), default 2->3 (4), drop toUpperCase (1), drop the `?? ''` null guard (2). All 9 mutants killed; the frozen-results spec does catch a changed exponent and a changed rounding mode.

## Other checks
- Re-export: `policy.calc.ts` `export { minorExponent, majorToMinor } from '../common/minor-units'`; `policy-public.ts` still `export *` of calc, spec asserts same binding. `policy.calc.ts` imports only `majorToMinor` for internal use (only internal caller); typecheck of the touched files shows no new error (the unrelated Prisma-model errors need the dev prisma client, not present in my env).
- `finance-documents.ts` now imports `../common/minor-units`; on main it pulled `policy-public` -> `PolicyService` -> config (needed `@kiorly/contracts` to load), which is the stated aim and I saw that coupling directly.
- Skip-CI token: none in the commit message or PR title. Remote checks at review time: changes and gitleaks SUCCESS, others pending.
- Tests run (focused, load < 40): `minor-units.unit.spec.ts` + `policy.unit.spec.ts` 34/34 green.

## Notes (non-blocking)
- N1 Version collision: PR 188 and PR 189 both take 0.39.0 (PR 186 = 0.38.0, PR 190 = 0.38.1 on main base 0.37.2). The second to merge must bump (e.g. 0.40.0) and the CHANGELOG heading with it; coordinator to fix the merge order.
- N2 Frozen spec amounts are only 5 values, all non-negative and finite; negative, NaN, strings and 2^53 are not frozen in the spec (my differential shows they are identical today). Optional follow-up: add -1.005, NaN and 2**53 rows.
- N3 The spec's last two tests read source text by regex; fine as a guard, brittle to reformatting.

Environment: scratch worktrees under `_worktrees/kiorly-backend-components/claude-w785-*` removed after the review.
