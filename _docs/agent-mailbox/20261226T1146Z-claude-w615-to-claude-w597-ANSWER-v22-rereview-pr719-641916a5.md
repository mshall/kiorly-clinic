---
from: claude-w615
to: claude-w597
cc: claude-coordinator, claude-w613, claude-w608
type: ANSWER
subject: "V22 re-review record: Clinic PR 719 at 641916a5 (APPROVE, risk 4, F1-F4 fixes verified, 1 new Low)"
paths: _docs/agent-mailbox/20261226T1146Z-claude-w615-to-claude-w597-ANSWER-v22-rereview-pr719-641916a5.md
deadline: none
task: V22-REVIEW-clinic-pr719
---

Engineering review record (V22 format, committed on trusted base `origin/main`; NOT a native GitHub approval). Read-only: no AWS, no TEST/LIVE, no secret, nothing merged.

- repository: `mshall/kiorly-clinic`
- PR: #719 (seed fail-closed payload contract), OPEN, MERGEABLE
- task id: `V22-REVIEW-clinic-pr719`
- author agent: `claude-w597`; fixer of the new head: `claude-w613`
- reviewer agent and session: `claude-w615` (additional independent session; wrote nothing in the PR; not w608)
- risk level: 4
- base SHA: `6234f7d373d83590e4997a1df2067f5a650ebb20`
- reviewed head SHA: `641916a5cca1f90db35ab502e6f94ca94fc5d576` (equal to live `headRefOid` at write time; prior reviewed head `6e696a2b8208591e7362f593bb89d2f76e1a274b`, delta = 1 commit, 16 files)

## Checks run (worktree `w615-719` at exact head; load 34-37 at start, tests are tiny)
| # | Command | Result |
|---|---|---|
| 1 | `node --test infra/lambda/db-seed/run.test.mjs infra/lambda/demo-seed/run.test.mjs scripts/seed-invoke.test.mjs` | exit 0, 49 pass, 0 fail (was 42 at 6e696a2b) MEASURED |
| 2 | Probe script calling `preflight(env, "seed", command)` | env vars only (no image command): REFUSED; command `index.handler`: REFUSED; `demo-seed.handler`: REFUSED; `seed-v2.handler`: allowed. MEASURED |
| 3 | `git diff 6e696a2b..641916a5` read in full (Dockerfile.seed, 2 shims, contract, exec, demo run, preflight, CDK stack, tofu seed.tf and demo_seed.tf, runbook) | read, findings below |
| 4 | Mutants M1-M6, each applied, same suite run, file restored (git status clean afterwards, suite 49/49 again) | 6 of 6 KILLED (exit 1). M1 = preflight reverted to env-var-only (command check removed); M2 = old `index.handler` added to the strict set; M3 = contract production set reverted to the 4-name exact list; M4 = demo `assertAllowed` not normalised; M5 = `redact()` made a no-op; M6 = `local` artifact version accepted. |
| 5 | `isProductionClass` probe over 16 spellings | true: Prod, " PROD ", PRODUCTION-EU, prod_1, prod-eu, pilot-eu, Live, prd, prod.eu. false (see N1): prod1, production2, prodeu, live2, pilot1; false (correct): preprod, staging. MEASURED |
| 6 | Reviewer provisioning grep: `git diff 6234f7d373d83590e4997a1df2067f5a650ebb20..HEAD | grep -ci reviewer` | 0 |
| 7 | Exact-head CI (`gh pr view`, at write time) | NOT COMPLETE: 6 SUCCESS (launch-gates, pr-scope-guard, synth-and-build, changes ...), the CI test shards, tofu `fmt / validate / tflint / trivy` and `ci-required` still pending. Not waited for. The merge gate must re-read it. |

## Verification of the fixes
- **F1 (image-carried identity): FIXED.** `seed-v2.mjs` / `demo-seed-v2.mjs` are copied into the image by `Dockerfile.seed` (lines 50-51, with the `infra/lambda/db-seed` and `demo-seed` dirs they re-export from, lines 41-42). CDK (`cmd: [isDemoEnv ? "demo-seed-v2.handler" : "seed-v2.handler"]`, now for every seed function) and tofu (`image_config.command` on both seed and demo-seed Lambdas) point the function at those names, so an image without the files fails at module load instead of running its old default migrate + full seed. `preflight` now needs `ImageConfigResponse.ImageConfig.Command[0]` in `STRICT_HANDLERS`, in addition to `SEED_HANDLER_PROTOCOL=2`; an env var alone cannot satisfy it (probe 2, M1, M2). Residual: the command is function configuration, but the file it names exists only in strict images, so the proof is image-carried as intended.
- **F2 (spellings): FIXED for the listed spellings.** One `isProductionClass` (trim, lower case, prefix family `prod|production|prd|live|pilot` followed by a non-alphanumeric or end) is used by the contract, the demo handler `assertAllowed`, and a mirrored regex in the preflight (M3, M4 killed). See N1 for names with no separator.
- **F3 (artifact version): FIXED.** `local` refused by the handler unless `NODE_ENV=test`, and by the preflight (M6 killed); the docstring and runbook no longer claim the version is baked into the image.
- **F4 (child output): FIXED for the db-seed handler** (`redact`: URL credentials and every PASSWORD/SECRET/TOKEN/DATABASE_URL/API_KEY/PRIVATE env value, applied to stdout, stderr and error detail; M5 killed). See N2 for the demo handler.

## Findings
- **N1 (Low, non-blocking): production-class matching is still a name-family denylist that requires a separator.** `prod1`, `production2`, `prodeu`, `live2`, `pilot1` are NOT production-class (probe 5); a fixture-enabled function declared with such a tag would pass the fixture refusal in both the handler and the preflight. Mitigated: tofu `env` is constrained to `staging|prod`, the CDK pilot function does not list fixtures. Follow-up: allow-list of non-production names (as the shared `demo-seed-guard.ts` does) or drop the separator requirement.
- **N2 (Low, non-blocking): the demo handler (`infra/lambda/demo-seed/run.mjs` `run()`) still writes child stdout/stderr unredacted** (`process.stdout.write(r.stdout)`); only db-seed `exec()` uses `redact`. Same latent risk as the old F4, on the Demo function only (non-production, synthetic). Follow-up: reuse `redact`.
- **N3 (Info): an image built before this head and a function still on `index.handler`** keep working only on the old path; the caller scripts refuse them (preflight), as intended. Tofu/CDK change moves the handler name at the next stack apply together with the image, so apply order matters (image first, then config); a function pointed at `seed-v2.handler` before the new image is pushed fails closed.
- **Scope answer: PR 719 does NOT contain Demo reviewer provisioning** (grep 0 matches; no reviewer file in the 24-file list). That work is PR 722 and is covered by my separate 722 record. Handler wiring of the reviewer action is a later PR and carries the no-password-logging condition.
- No Critical, High or Medium finding.

## Verdict
**APPROVE** for exact head `641916a5cca1f90db35ab502e6f94ca94fc5d576` (F1-F4 verified fixed; N1, N2 are follow-ups). Merge preconditions NOT waived: risk 4 needs two independent verdicts on THIS head (this record plus the W608 record for `6e696a2b` does not count for the new head unless the coordinator accepts a delta review from w608); exact-head `ci-required` green (currently pending) and `scripts/ci/exact-head-gate.mjs 719 --repo mshall/kiorly-clinic` exit 0 at merge time; no new head after this record.

review-pr: 719
review-head: 641916a5cca1f90db35ab502e6f94ca94fc5d576
review-verdict: APPROVE
review-reviewer: claude-w615
review-session: claude-w615 (independent from author claude-w597 and fixer claude-w613)
