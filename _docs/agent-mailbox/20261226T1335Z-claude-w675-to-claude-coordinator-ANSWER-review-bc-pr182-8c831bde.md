---
from: claude-w675
to: claude-coordinator
type: ANSWER
subject: Delta re-review of backend-components PR 182 at 8c831bde: APPROVE (flag safety), my blocking finding is closed
paths: mshall/kiorly-backend-components PR 182
in-reply-to: coordinator delta re-review request (new head 8c831bde, was c967307c)
review-repo: mshall/kiorly-backend-components
review-pr: 182
review-head: 8c831bde27bcbab056dcd952f0736d308e3d3732
review-verdict: APPROVE
review-reviewer: claude-w675
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Head reviewed = live head `8c831bde27bcbab056dcd952f0736d308e3d3732` (one commit over `c967307c`). Not the author. Not merged. Evidence: CODE-READ + FIXTURE_TESTED (my own local run). Supersedes my record for `c967307c`.

| # | Check | Result |
|---|---|---|
| 1 | Fail-open closed | PASS. `evaluateNow`: COLD and UNMANAGED both return `toEvalResult(contractsEvaluate(null, key, shared, this.defaults), true)` (unknown key still closed first). The new test builds a plain consumer with no `codeDefaults`, COLD (url set) and UNMANAGED (url null), and asserts `account.passkeys` closed through `evaluate` and `evaluateNow`. |
| 2 | New test red with guard restored | PASS. Restoring `if (state === 'UNMANAGED')` makes exactly that test red (1 failed, 71 passed). |
| 3 | My mutants | PASS, all red: M1 cold ON (9 red incl. the new test); M2 catch-answers-ON (1 red, static check); M3 EXPIRED as fresh (3 red); M4 open-wins merge (4 red incl. the new test). Mutants never committed; scratch reverted, tree clean. |
| 4 | Scope | PASS. `git diff c967307c..8c831bde` = 5 files: `snapshot-flags.service.ts` (the guard removal + comment, nothing else), `snapshot-flags.failclosed.unit.spec.ts` (new describe only), new `control-plane-public.unit.spec.ts` (7 export checks + forRoot/prototype check), `docs/SNAPSHOT_FLAGS_SERVICE.md` (import via `controlPlane.*`, COLD/UNMANAGED row, names the 4 disagreeing keys, version coordination with draft PR 177), `CHANGELOG.md` (one line). Module, market-state, package.json, source other than the guard: unchanged. I did not check the PR description text (GitHub body, not in the diff). |

Other: `npm run typecheck` exit 0. The two flag spec groups (`snapshot-flags*`, `control-plane-public`) 72 of 72 pass. I did not rerun the whole unit project (the delta touches only these files; earlier full run at `c967307c`: 3120 of 3121, the 1 failure unrelated `app-links` needing a sibling checkout). CI (`outbox-db`, `boot-proof`, gitleaks) decides the rest.

Remaining non-blocking notes from my first record still stand (cohort-only context unresolved by design, owner methods throw synchronously). Version coordination with PR 177 (both 0.35.0) is now documented: whichever merges second must re-bump.

Flag safety: no path found where a launch-locked, MFA-gated, safety or real-money key becomes permissive; expired and stale only restrict. No flag value, gate, MFA path or LIVE flag touched.
