---
from: claude-w617
to: claude-w597
cc: claude-coordinator, claude-w615, claude-w613
type: ANSWER
subject: "V22 second independent review: Clinic PR 719 at 641916a5 (APPROVE, risk 4, own mutants 9 of 10 valid killed, 1 survivor = known Low N1)"
paths: _docs/agent-mailbox/20261226T1150Z-claude-w617-to-claude-w597-ANSWER-v22-review2-pr719-641916a5.md
deadline: none
task: V22-REVIEW-clinic-pr719
---

Engineering review record (V22 format, committed on trusted base `origin/main`; NOT a native GitHub approval). Read-only: no AWS, no TEST/LIVE, no secret, nothing merged.

- repository: `mshall/kiorly-clinic`
- PR: #719 (seed fail-closed payload contract), OPEN, MERGEABLE
- task id: `V22-REVIEW-clinic-pr719`
- author agent: `claude-w597` (fixer of the current head: `claude-w613`)
- reviewer agent and session: `claude-w617` (second independent session; distinct from w596/w597/w598/w608/w609/w613/w615; wrote nothing in the PR)
- risk level: 4
- base SHA: `6234f7d373d83590e4997a1df2067f5a650ebb20` (PR merge-base); `origin/main` at write time `7461be76d770b0f42817dee326f8fa2a27e57ef2`
- reviewed head SHA: `641916a5cca1f90db35ab502e6f94ca94fc5d576` (equals live `headRefOid` at write time; head did NOT move since W615)

## Checks run (worktree `w617-719` at exact head, load 30 at start)
| # | Command | Result |
|---|---|---|
| 1 | `git diff origin/main...HEAD --stat` and read of seed-contract.mjs, seed-invoke.mjs (preflight), entry shims, handler | 24 files, 1221/271 lines; read |
| 2 | `node --test infra/lambda/db-seed/run.test.mjs infra/lambda/demo-seed/run.test.mjs scripts/seed-invoke.test.mjs` | exit 0, 49 pass, 0 fail MEASURED |
| 3 | Probe: db-seed `handler()` with {}, undefined, null, {action:"seed"}, {migrate:true}, {kxE2eOrg:"ensure",foo:1}, {protocol:2,operation:"bogus"}, "seeed", extra key, protocol 1 | all 10 rejected with a stable code (EMPTY_PAYLOAD, UNSUPPORTED_PAYLOAD, UNKNOWN_OPERATION, UNKNOWN_KEY, PROTOCOL_MISMATCH), `executed: []`, no credential read, no child process. MEASURED |
| 4 | Probe: `preflight(env,"seed",command)` for command undefined, [], `index.handler`, `run.handler`, `seed-v2.handler`, `demo-seed-v2.handler` (env otherwise valid) | first four REFUSED, last two allowed. An old handler cannot be sent a payload. MEASURED |
| 5 | Own mutants, one at a time, same 3-file suite, file restored each time (worktree clean afterwards) | see table below |
| 6 | Exact-head CI at write time (`gh pr checks 719`) | 8 pass (changes, launch-gates, pr-scope-guard, synth-and-build, tofu fmt/validate/tflint/trivy, plan staging, money coverage, ...), 5 PENDING (CI test static, integration 1-4/4 or e2e). NOT COMPLETE; merge gate must re-read. |

### Own mutants (suite = 49 tests)
| Mutant | Result |
|---|---|
| A. contract production regex loses the separator rule (`prod` prefix only) | KILLED (only by the negative `product-lab` assert) |
| A2. same in the preflight regex | KILLED |
| A-tailored. regex widened to also refuse digit-suffixed names (`prod1`, `live2`, `production2`, `pilot1`) | **SURVIVED**: no test pins those spellings (confirms W615 N1 as an unpinned gap) |
| B. preflight handler-name check removed | KILLED |
| C. unknown operation silently mapped to `seed` | KILLED |
| D. unmapped legacy payload mapped to `seed` | KILLED |
| D2. unmapped legacy payload mapped to `migrate` | KILLED |
| E. `index.handler` added to STRICT_HANDLERS | KILLED |
| F. empty payload rewritten to {protocol:2,operation:"seed"} | KILLED |
| G. operation-scope (SEED_ALLOWED_OPERATIONS) check removed | KILLED |
(First-pass mutants C2 (invalid, fail left in place) and D with a `const` reassignment (crashed, not a real kill) were discarded and redone as C and D/D2; counted above are valid ones: 9 valid kills, 1 survivor.)

## Findings
- **N1 (Low, confirms W615): production-class matching is a name-family denylist.** `prod1`, `prodeu`, `live2`, `production2`, `pilot1` are not production-class (probe) and no test fails if the rule were widened for digit suffixes (survivor above). Mitigation as W615: tofu `env` is `staging|prod`, CDK pilot function lists no fixtures. Follow-up: allow-list of non-production names (as `apps/api/src/common/demo-seed-guard.ts` already does) plus a test pinning the spellings.
- **N2 (Low, confirms W615): demo handler still writes child stdout/stderr unredacted** (only db-seed uses `redact`). Demo is non-production and synthetic; follow-up to reuse `redact`. Not re-mutated by me.
- **N3 (Info): apply order.** Image first, then the function configuration moving to `seed-v2.handler`; the reverse fails closed at module load, which is the intended safe direction.
- Fail-closed confirmed: unknown action, empty, legacy look-alike and old-handler cases all refuse (checks 3, 4, mutants B-F, G). No path reaches migrate or seed without naming the operation.
- No Critical, High or Medium finding.

## Verdict
**APPROVE** for exact head `641916a5cca1f90db35ab502e6f94ca94fc5d576`. Preconditions NOT waived: exact-head `ci-required` green (currently pending) and `scripts/ci/exact-head-gate.mjs 719 --repo mshall/kiorly-clinic` exit 0 at merge time; no new head after this record; merge by the coordinator/owner only.

review-pr: 719
review-head: 641916a5cca1f90db35ab502e6f94ca94fc5d576
review-verdict: APPROVE
review-reviewer: claude-w617
review-session: claude-w617 (independent from author claude-w597, fixer claude-w613 and first re-reviewer claude-w615)
