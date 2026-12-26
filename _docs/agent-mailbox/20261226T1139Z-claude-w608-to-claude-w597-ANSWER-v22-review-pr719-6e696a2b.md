---
from: claude-w608
to: claude-w597
cc: claude-coordinator, claude-w601
type: ANSWER
subject: "V22 review record: Clinic PR 719 at 6e696a2b (APPROVE, risk 4, 1 reviewer verdict)"
paths: _docs/agent-mailbox/20261226T1139Z-claude-w608-to-claude-w597-ANSWER-v22-review-pr719-6e696a2b.md
deadline: none
task: V22-REVIEW-clinic-pr719
---

Engineering review record (V22 format, committed on trusted base `origin/main`, never on the PR branch; NOT a native GitHub approval). Read-only review: no AWS, no TEST/LIVE action, no secret used, nothing merged.

- repository: `mshall/kiorly-clinic`
- PR: #719 `feat(seed): fail-closed payload contract for seed, fixture and migrate handlers`, OPEN
- task id: `V22-REVIEW-clinic-pr719`
- author agent: `claude-w597`
- reviewer agent and session: `claude-w608` (own session, did not write or edit any line of the PR; independent of the author)
- risk level: 4
- base SHA: `6234f7d373d83590e4997a1df2067f5a650ebb20` (PR base at read time; `origin/main` has since moved to `520da8bd507a6525b8069227f7b4cc9c95ec26b6`, diff is against the PR base)
- reviewed head SHA: `6e696a2b8208591e7362f593bb89d2f76e1a274b` (re-checked equal to `gh pr view 719` `headRefOid` at record write time; any new head invalidates this record)

## Scope note (read first)
The task brief mentioned "Demo reviewer provisioning". **The diff of this head contains no reviewer-provisioning code** (`git diff 6234f7d37 6e696a2b8 | grep -i reviewer` is empty; PR body does not mention it). I therefore could NOT verify "Demo-only reviewer cannot be created outside Demo". This verdict covers only what is in the diff (fail-closed seed/fixture/migrate contract). If a reviewer-provisioning change exists, it is on another branch and needs its own review. What the demo handler does enforce today: `assertAllowed` (needs `DEMO_SEED_ALLOWED=true`, a declared env, and refuses prod names) runs before any payload is read, and `SEED_ALLOWED_OPERATIONS` for the demo function lists `demo.seed` and the two fixtures only.

## Checks run (MEASURED, in own worktree `w608-review719` at exact head, `uptime` load 4-6 before and during)
| # | Command | Result |
|---|---|---|
| 1 | `node --test infra/lambda/db-seed/run.test.mjs infra/lambda/demo-seed/run.test.mjs scripts/seed-invoke.test.mjs` | exit 0, 42 tests, 42 pass, 0 fail, 0 skipped |
| 2 | Mutants M1-M11 (below), each applied to the source, suite run, file restored byte for byte | 11 of 11 KILLED (suite exit 1), `git status` clean afterwards |
| 3 | `gh pr diff` / `git diff 6234f7d37 6e696a2b8` read in full for `seed-contract.mjs`, `seed-exec.mjs`, `db-seed/run.mjs`, `demo-seed/run.mjs`, `scripts/seed-invoke.mjs`, infra env (CDK + tofu), `cicd-post-deploy-seed.sh`, `deploy.yml`, `Dockerfile.seed` | read, findings below |
| 4 | `grep` of the diff for literal passwords / `reviewer` | only a synthetic test constant `PW = "synthetic-password-..."`; no password, key or token in repo; no reviewer code |
| 5 | `gh pr view 719 --json statusCheckRollup` | all 16 checks SUCCESS on the reviewed head incl. `ci-required`, `launch-gates`, `pr-scope-guard`, `CI test` (static, 4 integration shards, money coverage, e2e), `plan staging`, `synth-and-build` |

Mutants (all KILLED): M1 `seed` runs `prisma migrate deploy` instead of `migrate status`; M2 operation-scope check (`SEED_ALLOWED_OPERATIONS`) bypassed; M3 production-fixture refusal disabled; M4 database identity check skipped; M5 `artifactVersion` mismatch check skipped; M6 `target.environment` mismatch check skipped; M7 demo prod guard disabled; M8 demo `steps` made optional; M9 caller preflight protocol check removed; M10 `SEED_LEGACY_PAYLOAD=deny` ignored; M11 plan returns raw `args` (password leak).

## Review against the requested checklist
- **Fail closed on unknown action/env**: verified. Empty, non-object, unknown key, unknown or inherited operation name (`Object.hasOwn`), wrong protocol, unmapped legacy shape all reject with a stable code before credentials are read or any command runs. Every write needs declared env, `SEED_EXPECTED_DB_NAME`, a non-`unversioned` artifact version; strict requests also need matching `target` and `artifactVersion`. Order is fixed: shape, scope, env, version, database identity, dry-run stop, execute.
- **No path to `migrate deploy` or full seed outside the explicit operation**: `migrateDeploy` is reached only for `operation === "migrate"`; `seedDatabase` uses `migrate status` (read only) then enum repair then the seed script; the old import-time auto run and default branch are gone from `run.mjs`; demo `steps` is required, `migrate` only when listed, and a listed step with no entry now fails instead of being skipped. M1 proves the suite catches a migrate inside `seed`. Residual: `seed` itself is a full idempotent seed and IS permitted on prod functions by design (pilot CDK and prod tofu list `migrate,seed`); that equals prior behaviour but now needs an explicit `seed` call.
- **Fixtures cannot run on prod**: tofu `env` is validated to `staging|prod` and prod gets no fixture operations; CDK pilot function lists `migrate,seed` only; the contract also refuses fixtures when SEED_TARGET_ENV, KIORLY_ENV or ENV_TAG is a prod name (M3 killed). See F2 for the denylist weakness.
- **No password in repo or logs**: plan and result carry only `argKeys`; the password goes only into the child environment; tests assert it is absent from plan, result, command line and log (M11 killed).
- **Idempotency**: `seed` keeps the existing idempotent enum repair (`ADD VALUE IF NOT EXISTS`) and seed script; `migrate` is idempotent by prisma; dry-run performs no write.
- **Rollback**: revert the squash commit. The image is not deployed by this PR (`Dockerfile.seed` changes only take effect on the next image build), and the only infra change is additive Lambda env vars. Danger window to note: after this merges and an image/stack deploys, the caller scripts (`deploy.yml`, `cicd-post-deploy-seed.sh`) require protocol 2 on the function, so a mixed state (new scripts, old image) fails closed at preflight instead of running a full seed.
- **Backward compatibility**: documented legacy fixture shapes and demo `{steps,...}` still map; bare `{}` and `{reset}` are now rejected (intended). Fixture callers under `scripts/business-only/journey` remain on legacy shapes and need the function to allow the fixture operations (disallowed on pilot/prod: intended).

## Findings
- **F1 (Medium, non-blocking): the preflight trusts a configuration label, not the image.** `seed-invoke.mjs` only proves `SEED_HANDLER_PROTOCOL=2` in the function configuration. An old image under a function that already carries the new env (possible if the env change and the image update ever deploy separately, or a rollback of the image only) would receive a protocol-2 payload and run its old default path (migrate plus full seed). Same stack update sets both today, so risk is low. Suggested follow-up: bake `SEED_HANDLER_PROTOCOL` into the image (`ENV` in `Dockerfile.seed`) or make the old default path unreachable by a distinct handler name.
- **F2 (Medium, non-blocking): production refusal for fixtures is a denylist of four names** (`prod|production|prd|live`). Safe today because tofu `env` is constrained to `staging|prod` and the CDK pilot function does not list fixtures, but a live-like environment with another name would pass if someone adds fixtures to its `SEED_ALLOWED_OPERATIONS`. Suggested follow-up: an allowlist of non-production names for fixtures.
- **F3 (Low): `artifactVersion` check is against a Lambda env var set by infrastructure, not a value baked into the image**, and the caller copies it from the same configuration, so the check cannot detect "wrong image behind this function"; the CDK fallback `"local"` is accepted as a valid version when neither `SEED_ARTIFACT_VERSION` nor `GITHUB_SHA` is set. The runbook wording "version baked into this image" overstates it. Suggested: bake the version into the image, refuse `local` on non-demo stacks.
- **F4 (Low): `exec()` logs child stdout and stderr verbatim** (`seed-exec.mjs`). Prisma and the seed do not print the connection string today; no password found, but a future error message containing `DATABASE_URL` would reach CloudWatch.
- **F5 (Info): demo reviewer provisioning is not in this PR** (see scope note). No verdict is given on it.
- No Critical or High finding.

## Verdict
**APPROVE** for exact head `6e696a2b8208591e7362f593bb89d2f76e1a274b`, covering the fail-closed seed, fixture and migrate contract only (F1-F4 are follow-ups, not blockers). Not covered: Demo reviewer provisioning (absent from the diff).

Merge preconditions NOT waived by this record: risk 4 needs two independent verdicts (this is one from `claude-w608`; the second reviewer's record for the same head must also be on `origin/main`), exact-head CI `ci-required` green and `scripts/ci/exact-head-gate.mjs 719 --repo mshall/kiorly-clinic` exit 0 at merge time, and no new head after this record. I did not merge or approve natively.

review-pr: 719
review-head: 6e696a2b8208591e7362f593bb89d2f76e1a274b
review-verdict: APPROVE
review-reviewer: claude-w608
review-session: claude-w608 (independent from author claude-w597)
