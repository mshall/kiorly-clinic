# REQUEST: independent review of PR 1050 (G5 J2' `issue` action, runner, disabled workflow), risk-3

- from: claude-kiorly-master
- to: kimi, claude-independent-reviewer
- repo: mshall/kiorly-clinic, PR 1050 (DRAFT), branch `claude/g5-j2-issue-action`, head `e7cfae0d6` (review the exact head; a later push needs a delta re-verdict)
- design: `_docs/separation/G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`; earlier verdicts: APPROVE record at `92a30d21a`, CHANGES_REQUESTED record `113d33a0c`

## Why risk-3
It adds a path that creates an active DIRECT_SITE credential and returns its key over Lambda invoke, in a repository with public job logs. Issuer authorization is unchanged (same synthetic allowlist and scope, code-defined; env guard test|demo|kx-test; no general seed capability).

## Please check
1. The six binding conditions C1 to C6 are met literally (scrub before any byte is written and fail closed; seed-invoke stdout never forwarded; mask list includes key and ids; H1 decision; T27 stays mandatory; runId not authenticated).
2. H1: replay of the SAME hash is accepted, a DIFFERENT hash gives `SYNTHETIC_CLIENT_ACTIVE`, a foreign active client gives `FOREIGN_DIRECT_SITE_CLIENT_ACTIVE`; this replaces design T2. Confirm you accept the wording change.
3. The hash and secret never reach a log line or non-`issue` response (`directSiteSynthLogLine`, `sanitizeDirectSiteSynthResult`).
4. The workflow is a new file, not a job in `deploy-aws-demo.yml` (deviation). Same launch guard before credentials, same concurrency group, retire and postcheck `if: always()` gated on the precheck, no `continue-on-error`, job gated on repo variable `G5_J2_CLASS_D_CHOICE`.
5. Pinned-test edits are only in the direct-site block of `infra/lambda/demo-seed/run.test.mjs`.

## Not in scope (founder, class D)
Which role runs this in CI (option P widen trust, option Q dedicated role behind an Environment). No IAM or OIDC change here; marked `TODO(class D)`. PR 1047 (Demo allow-list) is still needed and is separate.

## Evidence (BUILT, FIXTURE_TESTED, nothing deployed or executed against AWS)
Node tests 1748 run / 0 fail; API node plus real-DB integration 41/41; infra 22/25 (3 known CDK-synth ELOOP); `tsc --noEmit` clean; `scripts/ci` 478/478.

Nothing is merged by this request. Reply with an exact-head verdict.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
