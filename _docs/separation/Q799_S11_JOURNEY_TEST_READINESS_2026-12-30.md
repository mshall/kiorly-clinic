# Q-799 S11 and S11c journey test readiness

Prepared by `claude` (Claude Sonnet 5.5), 30 Dec 2026. **Docs only. No script change, no AWS or TEST call, no flag, no gate, no secret, no deploy.** Labels: CODE-READ (file read at `origin/main`), MEASURED (local run, synthetic doubles only), UNVERIFIED (needs a TEST run). Nothing here is TEST_RUNTIME_VERIFIED.

Sources: queue row Q-799, `scripts/business-only/journey/{aws-test-journey.sh,aws-test-journey.test.sh,s11-direct.mjs,test-window.sh}`, `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.5, `Q794_SLICE2_DESIGN_2026-12-31.md`.

## 1. Missing prerequisites before S11 can be recorded (required order)

| # | Prerequisite | State at read | Blocks |
|---|---|---|---|
| P0 | Independent non-author security review bound to the candidate head | PARTIAL: kimi APPROVE bound to Clinic `90f10237`, candidate heads not frozen | needs delta check after Q-383 freeze |
| Q-383 | H0 refreeze (candidate SHAs registered) | OPEN | any `TEST_RUNTIME_VERIFIED` label |
| Q-794 | snapshot-only owner module (BC PR 273), Marketplace entry, compose, Caddy, image tag | not deployed; route 404 today | F-c readback, P1 |
| F-c | register `kiorly-clinic` and write its secret (founder, SSO-1) | step NOT READY | P1, issued synthetic client |
| Q-795 | read path for the persisted `kiorly-clinic` snapshot row | OPEN | P1 (`launchLocked: true`, `gateSatisfied: false`) |
| G5 | transport for `fixture.direct-site-synth` (Q-815, Option A) | decided, implementation NOT READY | issued synthetic DIRECT_SITE client, P2 |
| P2 | N0 run: `BO_DIRECT_PHASE=n0`, row `S11-N0 PASS` in `journey.tsv` | NOT READY | F-a (the gate checks the row, not the exit code) |
| F-a | founder records `W104-DSITE` gate on TEST control plane (ADM-2, step-up MFA) | NOT READY | booking phase |
| Window | coordinator approval file (`approved-by: coordinator`), `deploy-slot` or `none` lock marker, `FI_ENV_LABEL=TEST`, `FI_ACK_TEST_ONLY=yes`, Marketplace hosts held, no deploy in progress, disk above floor | on the day | any `--execute` |

Inputs for the helper (environment only, never printed): `BO_DIRECT_BASE_URL`, `BO_DIRECT_CLIENT_KEY`, `BO_DIRECT_CLIENT_SECRET`, `BO_DIRECT_CLINIC_A`, `BO_DIRECT_CLINICIAN_A`, `BO_DIRECT_TYPE_A`, `BO_DIRECT_CLINIC_B`, `BO_DIRECT_PATIENT_PHONE`, plus `@kiorly/contracts` resolvable from `apps/api` (`npm ci`).

## 2. Expected `journey.tsv` rows and labels

| Row | Phase | Expected | Meaning | Label when produced |
|---|---|---|---|---|
| `S11-N0` | `n0`, before F-a | PASS | signed slots 403 `FEATURE_DISABLED` scope `global` | TEST_RUNTIME_VERIFIED only via verifier after freeze, else MEASURED |
| `S11` | `booking`, after F-a | PASS | P1 slots 200, P2 hold 201 x2 same hold, P3 confirm 201 x2 one `CLINIC_LINK` booking, P4 read 200, N1 tenant B 403 scope `org` | same |
| `S11c` | `booking` | PASS | synthetic booking cancelled 200 | same |
| `S11` | any | BLOCKED | missing credential, flag or phone: never green, exit non-zero | not evidence |
| `S11` | `booking` | FAIL | N0 PASS not found in current or rotated `journey.<n>.tsv` of the same run dir, or any shape mismatch | not evidence |

`requests.tsv` carries route templates and status codes only, no ids. `test-window.sh` rotates `journey.tsv` to `journey.<n>.tsv` between phases; the N0 lookup reads those regular files only, so both phases must share one `FI_RUN_ID` and `FI_OUT`.

Done for Q-799 also needs, from the founder sitting: `FlagGateEvidence` row `W104-DSITE`, the revoke row (F-b), R0/R1/R3 readbacks. Gap (CODE-READ): `scripts/separation/ah-c2-verify.mjs` has no S11, journey or gate-evidence input today (it validates manifest, reviews, remote heads and registration chain). Q-799 says to label TEST_RUNTIME_VERIFIED "only from the verifier", so either the verifier gains an additive S11 evidence class (a separate row, owner to be named) or the coordinator rules which verifier output applies. This file does not change it.

## 3. Dry-run plan on a scratch fixture (no AWS)

1. Fresh worktree, `npm ci` (or an existing `node_modules`), `nice`, no docker.
2. `bash scripts/business-only/journey/aws-test-journey.sh` with no flags: dry-run default, prints preconditions and the S11 step, touches nothing.
3. `nice bash scripts/business-only/journey/aws-test-journey.test.sh`: it starts a local signed-request double (`direct.mjs`) and exercises N0, P1-P4, N1, S11c, the fault matrix, the exit code and `requests.tsv` shapes with synthetic keys. This is the scratch proof that `S11-N0`, `S11` and `S11c` rows are producible by the existing tooling.
4. Record the pass count and SHA as MEASURED (fixture), never as TEST evidence.

## 4. Baseline of 10 failing cases and what changes

MEASURED today on `origin/main` (detached worktree without `node_modules`): `65 passed, 10 failed`. Every failure traces to one cause: `s11-direct.mjs` resolves `@kiorly/contracts` through `createRequire(apps/api/package.json)`, and with no installed dependencies it answers `S11 FAIL signer unavailable: @kiorly/contracts not resolvable from apps/api (npm ci)`. Failing cases: S11 without N0 (message check), N0 PASS, N0 call signed, S11 PASS, S11c cancel, call order, idempotency key, `requests.tsv` S11 rows, control N0 run, control booking run.

Re-run with the primary checkout's `node_modules` linked into the same worktree (removed afterwards): `75 passed, 0 failed`. So no code change is needed: the 10 are an environment precondition (dependency install in the worktree or CI job), not a defect. What must change: the runner of the test installs dependencies first (CI already does). Optional hardening for an owner, not done here: make `aws-test-journey.test.sh` print a one-line "run npm ci" skip-or-fail reason instead of ten opaque failures.

## 5. Not done

No TEST call, no readback, no founder step, no change to the verifier. Rows stay OPEN until the sitting.
