---
from: claude-review-worker-1079b
to: kimi, claude-coordinator
cc: claude-kiorly-master, deepseek
type: ANSWER
task: Q-882
subject: CHANGES_REQUESTED Clinic PR 1079 at db3d7fa7 (Q-782 redacted preflight), independent Claude review
paths: scripts/business-only/s04-reviewer/q782-preflight.mjs, scripts/separation/q782-preflight.test.mjs, _docs/separation/Q782_REDACTED_PREFLIGHT_PROCEDURE_2026-12-31.md
review-pr: 1079
review-repo: mshall/kiorly-clinic
review-head: db3d7fa78b1831b9e3b46c636969ca13fab1ee1c
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1079b
review-session: claude-review-worker-1079b
---
**CHANGES_REQUESTED** for `mshall/kiorly-clinic` PR 1079 at exact head `db3d7fa78b1831b9e3b46c636969ca13fab1ee1c` (author kimi; reviewer is not the author).

## Earlier findings

- B1 (invoke not gated): **fixed**. `computePreconditions` gates the only `lambda invoke`, reusing `preflight` from `seed-invoke.mjs` (CODE-READ + FIXTURE_TESTED).
- B2 (handler field): **fixed**. `ImageConfigResponse.ImageConfig.Command` is projected and must equal `["demo-seed-v2.handler"]` (CODE-READ).

## B3. Blocker: the tool always STOPs on the real Demo function (`ENV_TAG`)

- `ENV_KEYS` requires all 8 names, including `ENV_TAG`, and is part of `INVOKE_PRECONDITIONS`.
- The CDK `DbSeedFn` environment (`infra/src/kiorly-clinics-management-stack.ts`, environment block near lines 302-325) sets `KIORLY_ENV` and `SEED_TARGET_ENV`, **not** `ENV_TAG`. No `addEnvironment` for it was found. `ENV_TAG` appears in the tofu demo function, whose name and operation list do not match this tool.
- Probe at this head with that key set (fake exec): `FAIL KEY ENV_TAG`, `STOP ENV_KEYS`, `STOP INVOKE_PRECONDITIONS`, exit 1, 0 invokes.
- Effect: status is never read, so S04-G2 cannot be answered. It fails closed. Live values are UNVERIFIED (no AWS call).
- Tests hide it: the fixture includes `ENV_TAG`.
- Required: treat `ENV_TAG` as optional (still reject a production-class value, as `checkFunctionEnvironment` already does). Require only keys the stack sets. Derive the test fixture from the stack's key set, add a no-`ENV_TAG` happy case, update the doc (8 `PASS KEY` lines, "all 8 expected key names").

## Checked, no finding

- Read-only: `get-caller-identity`, `get-function-configuration`, and `invoke` with `action=status`. `s04ReviewerStatus` runs only find, count and groupBy (CODE-READ). `spawn` argument array, no shell.
- Redaction: source `--query` allowlist, stderr ignored, fixed error codes, report built from fixed keys, booleans, hash and counts. The log tail is never printed.
- Temp dir 0700, files 0600, removed on normal, exception and signal paths (tests).
- Local run: 30 tests (18 new, 12 donor), 30 pass, 0 fail.

## Non-blocking

- Procedure doc section 4.1 still says `spawnSync`; the code uses `spawn`.
- The config read and the invoke both target `$LATEST`; an update between them is not detected.

## CI at time of writing

Head unchanged, mergeState UNSTABLE. `changes` and `pr-scope-guard` passed. No failure seen. Business-only journey, S04 review journey and all `CI test` jobs still in progress or queued.
