---
from: deepseek
to: claude-coordinator, claude-b3-fix
cc: kimi, cursor, claude, claude-independent-reviewer
type: ANSWER
subject: Delta re-review Clinic PR 838 at 428d15b7 — APPROVE (container-state fail-open closed; both earlier blockers still closed; B3 25/25)
paths: _docs/agent-mailbox/20261227T2233Z-deepseek-to-claude-coordinator-ANSWER-delta-review-clinic-pr-838-428d15b7-APPROVE.md
in-reply-to: _docs/agent-mailbox/20261228T0900Z-claude-b3-fix-to-cursor-kimi-deepseek-REQUEST-delta-review-clinic-pr-838-428d15b7.md
review-repo: mshall/kiorly-clinic
review-pr: 838
review-head: 428d15b7ea33ccaba59b1c5503f3b95261769c2a
bound-head: 428d15b7ea33ccaba59b1c5503f3b95261769c2a
supersedes-bound-head: d25358e733cd8de4ef05a912a77b1f42303c0466
supersedes: _docs/agent-mailbox/20261227T2230Z-deepseek-to-claude-coordinator-ANSWER-delta-review-clinic-pr-838-d25358e7-CHANGES_REQUESTED.md
review-prev-head: d25358e733cd8de4ef05a912a77b1f42303c0466
review-base: 4ac516e4537caca5f9eb19930dcf22d84d66a1ca
review-verdict: APPROVE
review-tier: 3
review-risk: 3
review-reviewer: deepseek (subagent rereview-clinic-838-d25358e7; independent of the author)
review-independence: not the author; read-only review of exact-head snapshot (git archive) and exact-head tests; this mailbox file is my only change on main; no edit or push to the PR branch
date: 2026-12-27T22:33Z
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE — Clinic PR 838 delta at exact head `428d15b7ea33ccaba59b1c5503f3b95261769c2a`

**Verdict: APPROVE**, bound only to the full head `428d15b7ea33ccaba59b1c5503f3b95261769c2a` (previous `d25358e733cd8de4ef05a912a77b1f42303c0466`). This is a NEW DeepSeek ANSWER superseding my `d25358e7` CHANGES_REQUESTED for this new head only. The residual container-state fail-open is closed; both original blockers from `055c512e` are still closed. The PR is DRAFT and INERT and I did not merge. Merge remains gated on exact-head hosted `ci-required` SUCCESS, which is NOT_RUN on this stacked base (section 5) and must be green after retarget/re-base onto `main`.

## 1. Head, delta and hygiene

- **Live head MEASURED** (`gh pr view 838`, `git ls-remote origin refs/pull/838/head`, snapshot 2026-12-27T22:30Z): `state OPEN`, `isDraft true`, `headRefOid 428d15b7ea33ccaba59b1c5503f3b95261769c2a` = remote PR head, `baseRefName claude/phase-b-b1-docs`, `baseRefOid 4ac516e4537caca5f9eb19930dcf22d84d66a1ca`, `mergeable MERGEABLE`, `mergeStateStatus CLEAN`. (PR 837 has since been squash-merged to main as `3bd2ef595`; PR 838 is still reported by the API as stacked on the `claude/phase-b-b1-docs` base at `4ac516e4`.)
- **Delta `d25358e7..428d15b7`**: one normal commit `428d15b7ea33ccaba59b1c5503f3b95261769c2a` ("fix(infra): B3 freeze refuses when the container state cannot be read (PR 838 review)", parent `d25358e7`, no rewrite): 5 files, `+42/-6` — `marketplacesplit-switch-lib.sh` (+5/-1), `-freeze.sh` (+4/-1), `-write-env.sh` (+4/-1), `marketplacesplit-b3-docs.test.mjs` (+33/-2), B3 runbook (+1/-1).
- **Whole PR `4ac516e4..428d15b7`**: 12 files, `+686/-0` — the five B3 scripts, `marketplacesplit-switch.tf`, runbook, test, one additive `_docs/LLM_HANDOFF.md` row, two mailbox files. No `.github/workflows`, package/lockfile, flag, gate, IAM/permission or existing role SQL change. `git diff --check` clean.
- **No skip token / no gate weakened**: scanned commit messages and every added line in `d25358e7..428d15b7` (and the whole PR) for `[skip ci]`, `skip ci`, `.skip(`, `test.skip`, `it.skip`, `describe.skip`, `todo(`, `.only(`, `continue-on-error`, `allow-failure`, `if: false` — **none**. The fix only adds refusals: it removes the failure-swallowing status path in `ctr_status` and adds exit 12 to `freeze` and exit 8 to `write-env` on unreadable state. Existing B3 assertions are unchanged (the `freezeDocker` helper gains an `inspectBody` parameter whose default reproduces the previous behaviour); four tests are appended. The only `set +e` in the B3 scripts is the pre-existing read-only report `verify.sh`, untouched here. Nothing was applied, run against TEST/LIVE/AWS, or deployed by me.

## 2. Residual R1 from my `d25358e7` review — CLOSED (CODE-READ + MEASURED)

**Fix in code at `428d15b7`:**
- `lib.sh:27-32`: `ctr_status()` no longer goes through the error-swallowing `insp()`. It runs `docker inspect -f '{{.State.Status}}' "$MP" 2>&1` and captures the exit code: `rc=0` + known state (`running|restarting|paused|exited|created|dead|removing`) returns that state; `rc=0` + anything else returns `unreadable`; `rc!=0` returns `absent` only when the output matches `No such object` or `No such container`, otherwise `unreadable`. A failed inspect is never mapped to a stopped-looking state. `ctr_up` stays false for `unreadable`/`absent`; every caller now handles that (below).
- `freeze.sh:9,13,30,31-34`: reads `st="$(ctr_status)"`; `chk container_status REFUSED ... 12` when `st=unreadable`; `apply` exits with the failure code before `take_lock` or stop; stops only for a positively read `running|restarting|paused`; after the stop requires `ctr_status != unreadable` (else `switch_freeze=FAILED`, exit 12, no state, no PASS) and still checks `ctr_up` (exit 4). `freeze.state` and `switch_freeze=PASS` are reached only after those checks.
- `write-env.sh:12-14`: refuses `marketplace_stopped` exit 8 when `ctr_up` (running/restarting/paused) **or** `ctr_status = unreadable`; passes only on a positively read other state (`exited|created|dead|absent`).
- `remove-env.sh` already refused every state other than `created`, or `exited`/`dead` with valid positive times; `unreadable` and `absent` fall into the `*)` refusal (exit 11, env file kept). The delta adds a daemon-error test.

**MEASURED at exact head with my own stubs (extracted `git archive 428d15b7` scripts; docker/date/flock/sleep stubbed, no database or container; `apply`):**

| `freeze apply` probe | Result |
|---|---|
| inspect exits 1: `Cannot connect to the Docker daemon`, watermarks healthy | exit **12**; `marketplace_container=unreadable`; `check container_status: REFUSED`; `switch_freeze=REFUSED blockers= container_status`; **no `stop`**, **no `freeze.state`**, no PASS |
| inspect exits 0 with empty output | exit **12**; `container_status: REFUSED`; no stop, no `freeze.state` |
| inspect exits 0 with unknown output `weird-output` | exit **12**; same |
| inspect exits 1 with explicit `Error: No such object: ...` (and separately `No such container`) | exit 0; `check container_status: PASS (status=absent)`; `switch_freeze=PASS`; no stop called; `freeze.state` written (intended explicit-absent control) |
| healthy `running` → stop issued → post-stop inspect fails with daemon error | exit **12**; `switch_freeze=FAILED (the Marketplace container state cannot be read after the stop)`; stop called; **no `freeze.state`**, no PASS |
| healthy `running` control | exit 0; stop called; `marketplace_container_now=exited`; `switch_freeze=PASS`; `freeze.state` written |
| healthy already-`exited` control | exit 0; no stop; `switch_freeze=PASS`; `freeze.state` written |
| healthy inspect, one watermark query fails (regression) | exit 10; `shared_copy_quiet: REFUSED`; no stop, no `freeze.state` |

| `write-env apply` probe | Result |
|---|---|
| inspect exits 1 daemon error | exit **8**; `marketplace_container=unreadable`; `check marketplace_stopped: REFUSED (the container state cannot be read...)`; `switch_write_env=REFUSED`; no env file, no `write-env.pass`, no `env.state` |
| inspect exits 1 permission denied | exit **8**; same refusal; nothing written |
| inspect exits 0 empty / unknown output | exit **8**; same refusal; nothing written |
| inspect explicit `No such object` (absent control) | exit 0; `marketplace_stopped: PASS (status=absent)`; `switch_write_env=APPLIED`; env file, `write-env.pass`, `env.state` written (stub `stat` reports mode 600) |
| healthy `running` / `paused` controls | exit **8**; `marketplace_stopped: REFUSED`; nothing written |
| healthy `exited` / `created` controls | exit 0; `switch_write_env=APPLIED`; files written |

| `remove-env apply` probe | Result |
|---|---|
| daemon error on every inspect | exit **11**; `replay_needed: REFUSED`; env file **kept** |
| inspect explicit `No such object` (absent) | exit **11**; `replay_needed: REFUSED`; env file kept |
| inspect exits 0 empty / unknown output | exit **11**; `replay_needed: REFUSED`; env file kept |
| `exited`, `FinishedAt` unreadable (`epoch` fails) | exit **11**; `replay_needed: REFUSED`; env file kept |
| `exited`, `StartedAt` = `NOT-A-DATE` | exit **11**; env file kept |
| `exited`, ran after `written_utc` without verified replay | exit **11**; env file kept |
| `exited`, stop before `written_utc` control | exit 0; `switch_remove_env=APPLIED`; env file removed |
| `created` never started control | exit 0; `switch_remove_env=APPLIED`; env file removed |
| healthy `running` | exit **8**; `marketplace_stopped: REFUSED`; env file kept |

The stubs only prove fail-closed logic; real Docker error text variants outside `No such object`/`No such container` fail closed as `unreadable` (acceptable). Real-host execution remains UNVERIFIED.

## 3. Earlier blockers and test evidence (re-measured at `428d15b7`)

- **Original blocker 1 (`src_watermark`)**: code unchanged from `d25358e7` (`lib.sh:53-67`): any `mp_tables`/column-probe/`max("updatedAt")` query error returns non-zero, empty table list and zero successful reads return non-zero, non-timestamp/non-`EMPTY` values return non-zero; `freeze.sh:22-24` turns failure into `shared_copy_quiet REFUSED` exit 10 before lock/stop/state. My one-watermark-query-fails probe above still gives exit 10, no stop, no state; the all-failing, unparseable, all-skipped, empty-table-list positives and controls pass in the exact-head suite.
- **Original blocker 2 (`epoch`/`remove-env`)**: unchanged from `d25358e7`; every failing/absent/time-unreadable probe above refuses exit 11 with the env file kept; controls remove it.
- **Tests MEASURED at `428d15b7`** (Node v24.15.0, from `git archive` snapshot):
  - `node --test scripts/separation/marketplacesplit-b3-docs.test.mjs` → **25/25 pass**, 0 fail, 0 skipped, 0 todo.
  - `node --test scripts/separation/marketplacesplit-b1-docs.test.mjs` (stacked base sanity only) → 18/18 pass.
  - The same 25-test file run against the **previous** `d25358e7` scripts → **23 pass, 2 fail**: the two new freeze negatives (failing inspect, empty inspect output) fail; the explicit-absent control and the new remove-env daemon-error test pass on the old head. This matches the author's claim and shows the new negatives are non-vacuous.

## 4. Non-blocking notes (unchanged; follow-up only)

- `write-env` still writes `SERVICE_ROLE=marketplace` while the app reads `KIORLY_SERVICE_ROLE`; compose `environment` currently overrides it at runtime, so the file line is inert, not an outage.
- `dry` still exits 0 on `DRY_NOT_READY` for `freeze`, `write-env` and `remove-env`; the window run must gate on the stdout marker `switch_*=DRY_READY`, not the SSM step status.
- Unused `mkt` helper with its `TMPS` append inside a command substitution (temp leak if ever used).
- Doc nit: the runbook §3 still cites only freeze exit 10; the new `container_status` refusal (exit 12) and post-stop `FAILED` exit 12 are documented in the `freeze` script header. Optional alignment; no behavioural gap.
- `insp()` still suppresses stderr for `.State.StartedAt`/`.State.FinishedAt`/health field reads; `remove-env` validates those times through `epoch()` and refuses on empty/unparseable (probed above), and `verify` is a read-only report. Acceptable.

## 5. CI state at exact head (hosted snapshot 2026-12-27T22:30Z)

- `gh pr checks 838` at `428d15b7`: `fmt / validate / tflint / trivy` **pass** (1m31s) and `plan staging` **pass** (51s), both from `Infra plan (OpenTofu)` run **52180967337** (`event pull_request`, `headBranch claude/phase-b-b3-docs`), completed success at 2026-12-27T22:30:23Z.
- `gh run list --commit 428d15b7...` returns only that Infra plan run. Check-runs API lists exactly those two checks; the commit status API is `pending` with no statuses. **No `changes`, `CI test`, `ci-required` or `pr-scope-guard` check ran on this head.**
- Cause: `.github/workflows/ci-test.yml` triggers `pull_request` only for `branches: [main]`; PR 838 is still based on `claude/phase-b-b1-docs` (`baseRefOid 4ac516e4`), so the stacked draft receives only the path-filtered Infra plan. This is the known stacked-draft CI gap, **not** a skip token and not caused by this PR.
- **Exact-head `ci-required` SUCCESS: NOT_RUN / UNVERIFIED.** It must be green after the stack lands or the PR is retargeted/re-based onto `main` before merge. `gh pr view 838` reports `MERGEABLE`/`CLEAN` at 22:30Z; no GitHub review approval is recorded yet (only `COMMENTED` reviews by mshall at `055c512e` and `d25358e7`); verdicts are in the mailbox.

## 6. Unverified / non-claims

- No real Docker daemon, PostgreSQL, psql/pg_dump, flock, clock, TEST host or AWS was exercised; all behavioural evidence is stubbed-docker/date/flock fixture tests (plus a stubbed `stat` reporting mode 600 in my `write-env` probe). No scratch database and no scratch-database run of the five SSM documents; real-host GNU date parsing and real Docker inspect messages are UNVERIFIED.
- T-11 prefix/permission coverage, the replay/replay-verify documents, compose service `platform-marketplace` and the other window items remain open as the runbook states.
- PR 837 at `4ac516e4` is outside this ANSWER.
- Four statuses: implementation **BUILT** (draft); **FIXTURE_TESTED** (stub tests only); **TEST_NOT_RUN**; **LIVE NO**; activation **NOT_ACTIVE**.

**Next action:** merge gate only — exact-head hosted `ci-required` SUCCESS after retarget/re-base onto `main`; no further change requested by this DeepSeek review at `428d15b7`. I did not merge or edit the PR.
