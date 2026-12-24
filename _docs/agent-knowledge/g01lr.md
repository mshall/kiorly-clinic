# g01lr: product-lab lane (G01), generic notes

- Lab gaps closed as three small additive PRs: accession lookup + authorised label reprint + turnaround clocks; report-correction recipient record; exact count reconciliation + synthetic peak test + static clinical-threshold guard.
- Many S08 rows were already built but unrecorded: map them to existing code and tests (CODE-READ) before writing new code.
- Evidence rule used: BUILT only with a merged commit and a test that fails when the code is removed; rows where the guard found an unapproved number stay UNVERIFIED with a dated next action.
- Peak numbers are measured on a laptop, in-process, and are a test parameter, never a throughput claim or target.
- Gotchas: regenerate `Docs/openapi.json` after adding routes (CI drift check); union-merge `specimens.controller.ts`/`.module.ts` when two PRs add services; extract migration SQL by hand from `prisma migrate diff` (it includes unrelated drift); use python, not macOS sed, for multi-line edits and check for conflict markers before any push.
- Worktrees must be created with absolute paths under the shared worktree root.
