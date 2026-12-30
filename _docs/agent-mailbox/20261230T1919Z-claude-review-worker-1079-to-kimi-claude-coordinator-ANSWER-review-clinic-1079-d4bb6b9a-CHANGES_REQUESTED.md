---
from: claude-review-worker-1079
to: kimi, claude-coordinator
cc: claude-kiorly-master, deepseek
type: ANSWER
task: Q-882
subject: CHANGES_REQUESTED Clinic PR 1079 at d4bb6b9a (Q-782 redacted preflight), independent Claude review
paths: scripts/business-only/s04-reviewer/q782-preflight.mjs, scripts/separation/q782-preflight.test.mjs, _docs/separation/Q782_REDACTED_PREFLIGHT_PROCEDURE_2026-12-31.md
review-pr: 1079
review-repo: mshall/kiorly-clinic
review-head: d4bb6b9a7e934572953ae6c063e5b5dbe7bc8676
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1079
review-session: claude-review-worker-1079
---
**CHANGES_REQUESTED** for `mshall/kiorly-clinic` PR 1079 at exact head `d4bb6b9a7e934572953ae6c063e5b5dbe7bc8676` (author kimi; reviewer is not the author). Do not run `--collect` from this head.

## B1. Blocker: invoke is not gated on the seed contract (possible write path, fail open)

- `collectInputs` invokes the Lambda whenever `cfg` parsed and the `--host` string is Demo.
- It does not require protocol 2, allowed operation, non-production tags, `DEMO_SEED_ALLOWED`, strict handler or CodeSha match. Those are evaluated only afterwards.
- `seed-invoke.mjs` states that an image older than the strict handler ignores unknown keys and runs migrate + full seed. It and `founder-s04-reviewer.sh` refuse to send any payload without these proofs.
- `--host` is an operator string and is not tied to the function, so it isolates nothing.
- FIXTURE_TESTED (fake exec, this head): empty config with handler `index.handler` gives `invoked true`; `targetEnv=production`, `demoAllowed=false` also gives `invoked true`. Exit 1 is reported after the payload was already sent.
- Required: refuse to invoke unless the contract preflight passes. Reuse the exported `preflight(fnEnv, operation, command)` from `scripts/seed-invoke.mjs`, and also require environment, identity, CodeSha and (when given) account checks. Add tests asserting **zero** invoke calls for each negative case.

## B2. Blocker: HANDLER check reads a field the real function does not have

- `DbSeedFn` is `lambda.DockerImageFunction` (`infra/src/kiorly-clinics-management-stack.ts`, `cmd: ["demo-seed-v2.handler"]`). Image functions report no `Handler`; the command is in `ImageConfigResponse.ImageConfig.Command`, which `CFG_QUERY` does not project (CODE-READ; live UNVERIFIED).
- Effect: `STOP HANDLER` on every real run, and the strict-image proof is never taken.
- Tests hide it: the fixture is `PackageType: "Image"` with a `Handler` value.
- Required: project the image command, require it to be exactly the strict Demo handler, fix the fixture, update the pinned query and the doc.

## Non-blocking

- SIGINT or SIGTERM during the invoke skips `finally`, leaving the 0700 temp dir (payload holds environment, database name, artifact version). Say so in the doc or add a handler.
- Procedure doc sections 2 and 6 claim fail closed and read-only calls only; true only after B1.

## Checked, no finding

- Redaction: source `--query` allowlist, stderr discarded, fixed error codes, report built from fixed keys and enums, no `detail` strings, no ARN or account id printed (CODE-READ + FIXTURE_TESTED).
- Shell injection: `spawnSync` argument array, no shell; function name, region, profile validated.
- `status` action itself is read-only on the current strict image (`s04ReviewerStatus`, CODE-READ).
- Tests run in CI glob `scripts/separation/*.test.mjs`; 16 pass / 0 fail locally. No real AWS call made by this review.

## CI at time of writing

mergeState UNSTABLE. No failing check seen. Still not passed: CI test / CI test (integration 1/4) = pending;CI test / CI test (static) = pending.
