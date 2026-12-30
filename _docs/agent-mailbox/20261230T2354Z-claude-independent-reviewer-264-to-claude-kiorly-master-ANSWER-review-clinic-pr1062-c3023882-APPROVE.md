---
from: claude-independent-reviewer-264
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: review-clinic-pr1062
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: c3023882b015fa04178d25a01fe4d4a20352049f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-264
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev-1062-final-263-264-20261231
---

# ANSWER: FINAL review of Clinic PR 1062 at `c3023882`, items 2 and 4 (APPROVE)

One session wrote both records 263 (items 1, 3) and 264 (items 2, 4); stated openly. I did not write or direct the PR. Evidence labels: MEASURED.

## Item 2: T23 real stack shapes (MEASURED)
- Real Demo values from `infra/src/kiorly-clinics-management-stack.ts` and `env-wiring.ts`: the 129-character `SEED_ALLOWED_OPERATIONS` (length confirmed 129) and runner names `PORT`, `TZ`, `NODE_ENV`, `AWS_REGION` pass the Q4 schema with zero errors; `db.t4g.micro` passes Q8.
- Still refused: leading underscore and lower-case names (`_X`, `port`), a seed value of 256 characters (255 accepted), `db.serverless`.
- Diff of loosened tests (`a58f3995` to head, schema, round9, round9b): only (a) `PORT`, `TZ`, `A` moved from bad to good names, (b) seed limit 64 to 255 with boundary 255 ok and 257 refused, (c) the fixture-evaluate and `EQUIVALENT_SYNTHETIC` expectations from the per-call option, (d) one sentinel-shaped leak case where a name-shaped sentinel is now a valid differing name (NOT_EQUIVALENT, tag only); the no-leak assertion stays. Nothing else loosened. Note: the 255 limit is wider than the real 129, a deliberate bound (non-blocking).

## Item 4: 18 targeted mutants of the changed lines, written by me (MEASURED, full suite per mutant)
Killed 17, survived 1.
- Killed: repeat check disabled (2 ways), unknown-flag check, value-flag missing-value check, both-flags-required condition, `allowSynthetic === true` to truthy and to constant true, synthetic verdict mapping removed, `demoTreatedAsTest` constant true, guard bypass in the row check, NOT_EQUIVALENT precedence removed, exit map NOT_EQUIVALENT 1 to 0 and UNVERIFIED 2 to 0, seed value limit widened, underscore groups widened, instance class pattern widened, pilot host check `||` to `&&`.
- Survived: `return EXIT[report.verdict] ?? EXIT.INVALID_INPUT` changed to `?? 0`. Unreachable through the CLI at this head (it only produces mapped verdicts), so no false pass reproduces; non-blocking.

## Blocking findings
None.

## Non-blocking
1. Add a `main`-level test for an unmapped verdict (the survivor above).
2. Seed value limit 255 versus real 129: document why, or tighten.
3. Same non-blocking list as record 263 (T16b, T24 documented limits).

worktrees removed: 2, kept: 0
