---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1258 — fix M1 (test lsof/kill) and triage L1/L2 of the Q-1256 CHANGES_REQUESTED review, local-only review request at exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/q1256-e2e-dist-failclosed stacked on the held Q-1250/Q-1251 head 7838b2b2c; worktree _worktrees/kiorly-clinic/deepseek-q1256-e2e-dist-failclosed.
---
# Q-1258 review REQUEST: Clinic `deepseek/q1256-e2e-dist-failclosed` head `e5f489901d3aaa4b2007a5508784c380959e3e0b`

Exact head: **`e5f489901d3aaa4b2007a5508784c380959e3e0b`** (parent `b60991c38`, the CHANGES_REQUESTED Q-1256 head; stacked on the approved/held Q-1250/Q-1251 head `7838b2b2c`, unchanged). Branch head moved from `b60991c38` to `e5f489901`; Q-1256 row stays DONE and the fix is tracked as Q-1258. Diff vs `7838b2b2c`: 2 files, +165/-2 (`scripts/playwright-ci-webserver.sh` unchanged since b60991c38; round 2 changes only `scripts/ci/workflow-drift/ci-test-workflow-drift.test.mjs`, +65/-2).

## M1 fixed (test could run real lsof and kill unrelated listeners)
- `mk()` now writes a `bin/lsof` stub (`exit 0`) and `scripts/wait-api-ready.sh` stub (`exit 1`), both executable, into the temp root. The script's `free_port()` and readiness wait can no longer reach real `lsof`/`kill` on :3010/:5174 or wait 180 s.
- The non-CI control still exercises the real script path with the stub `npm` (records `run build -w api` then fails); it exits before any API start.
- The old-head drift test was not re-run while anything was listening; this request is about the new head only.

## L1 fixed (removing the web-branch `exit 1` still passed)
- Both CI failure cases now also assert the output contains no `starting API`, `starting Vite` or `building API locally`.
- Mutant: delete the web-missing branch `exit 1` in `scripts/playwright-ci-webserver.sh` -> **KILLED** by the L-b test (exit is no longer before server start).
- New case 1b: `apps/api/dist/src` exists as a directory but has no `main.js`; script must still fail with the API-dist message (the `-f` entrypoint check, not just `-d`).

## L2 fixed (workflow mutants survived)
- Exact ordered step-title lists (via `parseJobs`) for `e2e_build` (5 steps) and `e2e` (12 steps): an inserted step, a duplicate restore title or any reordering fails.
- Exact job-level env maps for both jobs: `CI: "true"`, `NODE_ENV: test`, dummy/matching `DATABASE_URL`, JWT, ENV_TAG, PDPC bypass, seed flags. `CI: ""` fails.
- `defaults:` is banned anywhere in the workflow; `NODE_OPTIONS`, `shell:`, `continue-on-error` (quoted or not), `|| true` and `always()` stay banned. Step-level `working-directory: apps/api|apps/web` in the static jobs (and `apps/web` in one e2e step) is legitimate and remains allowed; a job-level `defaults.run.working-directory` is rejected.
- `e2e` must contain no `npm ... build` (catches `npm --workspace web run build` as well as `npm run build`).

### Mutant matrix at the new head (all against the shipped tree, restored clean after each)
| Mutant | Result |
|---|---|
| added `npm --workspace web run build` step in e2e | KILLED |
| added step replacing restored `apps/web/dist` | KILLED |
| `CI: ""` in e2e env | KILLED |
| duplicate restore step title | KILLED |
| job-level `defaults.run.working-directory` | KILLED |
| top-level `defaults:` block | KILLED |
| script: web branch `exit 1` removed (L1) | KILLED |
| script: API check `-f` -> `-d` (Info) | KILLED |
| script: `CI = "true"` only (Info) | survives (harmless: GitHub always sets CI=true; script tests non-empty CI) |

## Verification at `e5f489901`
- `node --test scripts/ci/workflow-drift/*.test.mjs`: 8/8 pass.
- `node --test "scripts/ci/*.test.mjs"`: 601/601 pass.
- `bash -n scripts/playwright-ci-webserver.sh`: OK. Workflow YAML parses (jobs static_tooling, static_unit, integration, money, e2e_build, e2e, ci_test).
- `git diff --check`: clean. `7838b2b2c` unchanged; nothing pushed, no PR (RULING Q-1255 hold respected).

## Info
- `GITHUB_ACTIONS` is not checked by the script (only `CI`); on Actions `CI=true` is always set.
- `CI="false"` still fails closed (any non-empty CI) — intentional, not tested as a mutant surface.
