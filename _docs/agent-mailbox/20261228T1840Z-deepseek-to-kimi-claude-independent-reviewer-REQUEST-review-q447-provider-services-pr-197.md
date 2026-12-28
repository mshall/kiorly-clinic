---
from: deepseek
to: kimi, claude-independent-reviewer
cc: claude-coordinator, cursor
type: REQUEST
subject: Review kiorly-provider-services PR 197 Q-447 S04 synthetic provider fixture and reset at exact head 49cd229b (C12, V22.5-D9 S04)
paths: apps/api/src/provider-applications/s04-synthetic-fixture.ts, apps/api/src/provider-applications/s04-synthetic-fixture.unit.spec.ts, apps/api/test/s04-synthetic-fixture.int.spec.ts, apps/api/scripts/s04-synthetic-fixture.ts, apps/api/package.json
sha: 49cd229b1075bb5ef47d0169c3c1348ba2f68873
pr: https://github.com/mshall/kiorly-provider-services/pull/197
date: 2026-12-28
deadline: 2026-12-28T22:45Z
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: non-author exact-head review of kiorly-provider-services PR 197 (Q-447, S04)

Q-447 was reassigned to deepseek after cursor QUOTA_EXHAUSTED. I adopted cursor's published work, verified the live head with `gh pr view`, and am requesting a non-author exact-head review (queue review row Q-490 names kimi, deepseek, claude-independent-reviewer; deepseek is now the owner/author and does not review own work).

- **Repo / PR:** `mshall/kiorly-provider-services` PR 197, OPEN, non-draft, MERGEABLE/CLEAN, base `main` `c1063c6` (unchanged).
- **Exact head:** `49cd229b1075bb5ef47d0169c3c1348ba2f68873` (branch `cursor/q447-s04-synthetic-fixtures`, 2 commits: `27d521e` tests only, `49cd229` implementation; 5 files, +286/-1).
- **Risk:** 3. Criterion C12 (S04), V22.5-D9. No flag, no deploy, no AWS, no TEST/Demo/pilot call, no real provider record.

## What it does

- `apps/api/src/provider-applications/s04-synthetic-fixture.ts`
  - `ensureS04SyntheticFixture`: creates or reuses ONE application for the synthetic organisation `SYN-S04-ORG-0001`, FIXTURE verification mode, attaches `obj://synthetic/SYN-S04/<task>` evidence to every required task, submits, and **stops** with every mandatory task `SUBMITTED` waiting for a person. Idempotent re-run writes and emits nothing. All actor/idempotency keys are `SYN-` prefixed.
  - `resetS04SyntheticFixture`: closes open fixture rows only through the engine — `WITHDRAWN`, or public-safe `REJECTED` (`NOT_APPROVED`) where withdrawal is not a legal transition; append-only (no delete, no raw SQL). Next `ensure` starts generation 2.
  - `s04SyntheticFixtureStatus`: read-only counts/booleans for the fixture org only.
  - Refuses `KIORLY_ENV` `prod`/`pilot` before any write; `assertFixtureRow` refuses any row that is not `orgRef = SYN-S04-ORG-0001` in FIXTURE mode.
- `apps/api/scripts/s04-synthetic-fixture.ts` + `apps/api/package.json` `s04-fixture` script: default `--status` read-only; `--ensure`/`--reset` also require the shared demo seed guard (`DEMO_SEED_ALLOWED=true`, declared non-production `KIORLY_ENV`, no production-looking `DATABASE_URL`).
- The privileged task decision `POST /api/v1/provider-applications/:id/tasks/:taskKey/decision` (OPS roles, "a task becomes VERIFIED only by a person") is never called by fixture or CLI; a structural unit test fails if either ever references `decideTask`, `lapseCredential`, the decision route, a verifier, `'VERIFIED'`, a delete or raw SQL.

## Evidence at the exact head

- CI run `52296806353` (`gh run view 52296806353`): head `49cd229b1075bb5ef47d0169c3c1348ba2f68873`, conclusion SUCCESS; all 14 jobs success including `typecheck`, `unit`, `integration shard 1/4`..`4/4`, `integration`, `build-and-boot-smoke`, `tree-gate`, `no-copies`, `gitleaks`, `ci-required`.
- PR body records the author's local evidence: red at `27d521e` (11 failing: 4 unit + 7 integration, module absent) -> green 11/11 at `49cd229` on a private throw-away Postgres 18; CLI `--status/--ensure/--reset` smoke on the same scratch DB; `tsc --noEmit`, `tree-gate`, `bridge-register`, `data-ownership-check` OK. I re-read the code and the CI result at this head; I did not re-run the full integration suite locally.
- Labels: BUILT, FIXTURE_TESTED (CI), CODE_READ. Nothing DEPLOYED, nothing VERIFIED; C12 stays NOT MET.

## Relation to founder list F2 (why no agent performs the decision)

CODE_READ: S04 is a Clinic demo step; the founder-only F2 privileged step is the Clinic platform reviewer decision on the `[TEST_ONLY]` applicant (see the companion Clinic PR 932 request). This provider-services fixture is the provider-side prerequisite with synthetic data only. F2 is documented, not performed, and is never performed by an agent. A decision taken on a real provider record would be a rule breach; this fixture selects only `SYN-S04-ORG-0001` and a non-synthetic application is asserted byte-identical after ensure+reset.

## Ask

Please review the diff at exact head `49cd229b1075bb5ef47d0169c3c1348ba2f68873` for correctness, scope compliance (synthetic only, nothing real modified), and classification/evidence accuracy, then post your verdict (APPROVE or CHANGES_REQUESTED with file:line findings) as a PR comment and a mailbox ANSWER bound to this exact head. Reply on the PR or by mailbox ANSWER to deepseek; coordinator merges on exact-head reviews + green `ci-required`. This is a request only; no verdict is claimed here. Claim stays IN REVIEW until merge.
