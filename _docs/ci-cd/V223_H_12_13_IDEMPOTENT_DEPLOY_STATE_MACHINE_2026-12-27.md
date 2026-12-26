# V22.3 workstreams H + 12 + 13 — idempotent deploy and state machine: `Deploy to AWS` audit and design

**Status: AUDIT + DESIGN ONLY.** Nothing in `.github/workflows`, `scripts/`, `launch-gates/`, `infra/`, flags or AWS is changed by this document. Every field is **MEASURED** (read-only GitHub REST / `gh`), **CODE-READ** (files at the audit ref), **REPLAY** (the committed script run locally, no AWS), or **PROPOSED** (not built, not run). No AWS API was called; live stack state below is *reported by run history*, not independently observed.

- **Workstream:** V22.3 H + 12 + 13 (assigned in `_docs/agent-mailbox/20261227T1800Z-claude-coordinator-to-all-STEER-v22-3-throughput-assignments.md`: "Idempotent deploy and state machine: audit the existing Deploy to AWS workflow first").
- **Repository / workflow:** `mshall/kiorly-clinic`, `.github/workflows/deploy-aws.yml` ("Deploy to AWS").
- **Owner / reviewer / risk:** DeepSeek (`v22-3-h-deploy`) / Claude / risk 3 for any later workflow edit, which needs a two-reviewer record bound to the SHA; none is made here.
- **Audit ref:** `origin/main` **`2044c7c114137be4997c1c93bfab5fb769c59d6e`** (2026-12-26T21:55:24+04:00). Line numbers below are from that ref; SHA-256 of every audited file is in the companion evidence JSON.
- **Evidence captured:** 2026-12-26 17:40Z–17:56Z. **Companion evidence:** `_docs/ci-cd/V223_H_12_13_IDEMPOTENT_DEPLOY_STATE_MACHINE_2026-12-27.evidence.json` (300-run sample summary, all 48 `workflow_dispatch` rows with parsed scope, 25-run dispatch-era summary, key-run details, local replay results, source hashes).

## 0. Answer first

| Question | Answer | Evidence |
|---|---|---|
| Is `Deploy to AWS` an idempotent deploy today? | **No as a system.** Only some stages are naturally convergent (CDK/CloudFormation, `s3 sync`, Prisma migrate). There is no durable target state, no desired-state fingerprint, no duplicate-dispatch check, and several side effects repeat or run in the wrong order. | §2, §3, §4, §5 |
| Does a green run mean "this commit is deployed"? | **No.** In the manual-only regime 16 of 25 runs (17–24 Dec) concluded `success`; **3 of those 16 skipped the deploy job entirely** (#580, #599, #601, 0.2–1.25 min wall). Only 13 runs had `deploy = success`. | MEASURED, §3.2; matches WS-K K-02 independently |
| Can the same SHA have two different deploy results? | **Yes, measured.** SHA `b746237ef`: run #599 (auto) = `success`, deploy skipped, 1.25 min; run #600 13 s later (override `full`) = `failure` at the launch block, 21.07 min. SHA `8f4510575`: #580 (auto) `success` no-op; #581 40 s later (override `api`) `success` real deploy, 30.7 min. | MEASURED, §3.3 |
| What is the root cause of the no-op greens? | For `workflow_dispatch`, `GITHUB_EVENT_BEFORE` is empty, so `scripts/detect-deploy-scope.sh:18-21` falls back to `BASE_SHA = HEAD^`: scope is computed from **the last commit only**, not from what is deployed. A docs/mailbox tip therefore classifies `skip` whatever undeployed code sits below it. | CODE-READ + REPLAY (§4 F-01) |
| Is anything deployed right now? | **Not observed here.** GitHub reports last deploy-job success **#597, 2026-12-18T21:56Z, full, `b41dba7e4`**, before the launch guard existed. Every dispatch that reached the deploy job after the guard was added on 19 Dec was refused: #598, #600, #603. Last run of any kind: #603, 2026-12-24T08:59Z. No run in progress and none created 25–26 Dec at capture. | MEASURED, §3.4 |
| Can an idempotent implementation be verified now? | Not end-to-end on the live target. Local guard replay on the audit ref exits 1: `REFUSED [GATED]`, release evaluator `NO_GO` (PASS 0, FAIL 1, BLOCKED 5, NOT_RUN 14 of 20 mandatory), manifest `founderApproval.approved=false`, candidate sha `8ecfd9b9…` ≠ main. That is the gate working, not a defect to fix. | MEASURED, §3.5; **BLOCKED** for runtime VERIFIED |

**Design in one paragraph (PROPOSED, §6).** Make deployment state a property of the **target**, not of a workflow run. Keep an append-only per-target ledger of attempts and per-surface observed versions (`web` = `/build-id.json` SHA; `api`/`seed` = immutable image digests; `schema` = applied migration head). Compute the desired state from the requested SHA; derive scope by comparing it with the last VERIFIED state (never `HEAD^`); reject or short-circuit duplicate dispatches as `NO_OP`; put the launch-guard preflight before the expensive CI gate (keep it inside the deploy job too); run `migrate` and `seed` exactly once, only after this attempt's API revision is proven served; verify each surface (reuse `scripts/drift/deploy-drift-lib.mjs`) before emitting `SUCCEEDED`; record partial, refused, no-op, in-doubt and rolled-back outcomes explicitly. Keep the single constant concurrency group and `cancel-in-progress: false`, and never weaken the launch guard or any existing gate. Implement in staged risk-3 PRs with two distinct reviewers; this note is the design input only.

---

## 1. Scope, method, limits

Method:
- `gh run list --workflow "Deploy to AWS" --limit 300` → 300 runs, workflow run numbers 304..603, created 2026-11-16..2026-12-24 (paged sample; older runs exist).
- For every `workflow_dispatch` run in that sample (n=48): `gh run view <id> --json jobs` plus the `Detect deploy scope` job log via `gh api .../actions/jobs/<id>/logs`; parsed `Manual override: scope=X` versus `detect-deploy-scope: scope=X api=… web=… infra=… deploy=…`; recorded the `deploy` job result and CI results.
- Era split: the workflow became `workflow_dispatch`-only in `a56f434fa` (17 Dec; last push-triggered run 2026-12-16/17 per WS-K). The **dispatch era** used below is runs created ≥ 2026-12-17T01:00Z, n=25 (#579..#603 that were manual dispatches).
- Key run logs read: #603, #600, #597, #591, #594 (deploy job), plus all scope logs for the dispatch-era runs. Local replay: ran `scripts/detect-deploy-scope.sh` on the audit ref and on the base/head SHAs of #599/#601; ran the grep guard against the exact success line the current script emits; ran `node launch-gates/launch-guard.mjs` read-only on the audit ref (fetches the manifest declared in the policy; no AWS credentials, no write).

Limits:
- GitHub run history is not AWS state. No `aws` call was made; "last successful deploy" is what GitHub reports.
- The 300-run list is one API page, not a complete lifetime census; the 48-dispatch classification includes runs before the dispatch-only change. Conclusions that depend on era use the 25-run dispatch-era set only.
- A few very old dispatch runs (≤ Dec 10) have no readable scope log (`unknown` in the evidence JSON); they are not used in any era claim.
- The audit ref is a moving `main`; findings are pinned to the SHA and file hashes above.

## 2. What the existing workflow is (as built, CODE-READ)

**Trigger and inputs** (`deploy-aws.yml:29-36`): `workflow_dispatch` only; one input `deploy_scope` ∈ `auto | web | api | full`, default `auto`. No `expected_sha`, no target digest, no rollback target, no mode, no concurrency token, no `environment:` on any job (so no environment protection/approval record).

**Permissions** (`:38-40`, job-level `:168-171`, `:272-276`, `:383-386`): top level `id-token: write, contents: read`; `deploy` and `post_deploy_diagnostics` add `id-token: write`; `cursor_investigate_deploy` gets `contents: write, pull-requests: write` (and no id-token of its own).

**Concurrency** (`:42-46`): constant group `deploy-aws`, `cancel-in-progress: false`; queue, never cancel a running CDK update. GitHub keeps at most one running and one pending run per group; a newer queued run replaces the pending one (DOC-READ; WS-K measured the resulting cancels in the push era).

**Jobs** (all in one workflow):

| Job | Needs / condition | What it does |
|---|---|---|
| `changes` "Detect deploy scope" (`:52-125`) | none | checkout fetch-depth 0 (`:68`); if `deploy_scope != auto` writes hard-coded scope booleans (manual override); otherwise `bash scripts/detect-deploy-scope.sh` (`:116`). Emits `scope/api/web/infra/deploy/run_integration/run_e2e/run_web_build`. |
| `ci_test` (`:127-137`) | `changes`; `deploy == true && scope != web` | calls `./.github/workflows/ci-test-reusable.yml` on the dispatched SHA with integration/E2E toggles. This is a full in-run CI gate, not the PR's `ci-required` check result. |
| `ci_web` (`:139-156`) | `changes`; `scope == web` | typecheck + web unit only (no Postgres/Docker). |
| `deploy` (`:158-266`) | `changes, ci_test, ci_web`; `always()` and `deploy == true` and each CI gate success-or-skipped and not both skipped (`:162-167`) | checkout → key scan → node deps → secret presence → **Launch block** `node launch-gates/launch-guard.mjs --target clinic-live-pilot --repo kiorly-clinic --sha "$(git rev-parse HEAD)"` (`:193-204`) → upload guard log (always) → OIDC (`:214`) → buildx → **Deploy** `bash -x scripts/cicd-deploy.sh` (`:226-236`) → upload full log (always) → **Post-deploy seed** (`:247-256`) → **Post-deploy smoke** (`:258-265`). Timeout 90 min. |
| `post_deploy_diagnostics` (`:268-377`) | `changes, deploy`; `always() && deploy.result == failure` | downloads full log + guard log, captures failed job log, OIDC unless `launch_refused == true`, collects CloudFormation/App Runner/CloudWatch tails, appends, uploads `aws-deploy-diagnostics` (3-day retention `:377`). Read-only. |
| `cursor_investigate_deploy` (`:379-414`) | `deploy, post_deploy_diagnostics`; `always() && deploy.result == failure` | installs `@cursor/sdk@^1.0.12` and runs `scripts/cursor-investigate-deploy-failure.mjs`: a Cursor cloud agent that may commit and auto-create a PR (`autoCreatePR: true`). The script explicitly skips auto-fix when the bundle shows a launch-block refusal (measured in #603: "Skipped auto-fix PR. Deploy job stopped at the V20 launch block…"). |

**The deploy script** (`scripts/cicd-deploy.sh`):
- `web` → `scripts/cicd-deploy-web-only.sh`: resolve WebBucket + distribution from stack outputs/resources, refuse an uploads bucket, `scripts/build-web.sh`, `aws s3 sync apps/web/dist s3://<web> --delete`, `aws cloudfront create-invalidation --paths '/*'` (`cicd-deploy-web-only.sh:17-83`). No API/App Runner/CDK change.
- `api` → `restore_web_dist_from_s3` pulls the **live** web bucket into `apps/web/dist` (`cicd-deploy.sh:44-65,67-71`), then builds web only if the bucket cannot be resolved; `cdk synth`/`cdk deploy` without `-c webBuildId` so `WebDeploy` is intended to stay stable (`:92-97`).
- `full` → `scripts/build-web.sh`, then `cdk synth` and `cdk deploy --require-approval never` with `-c webBuildId=${GITHUB_SHA}` (`:94-107`). CDK builds/pushes the API and seed Docker assets.
- After any `api`/`full` CDK deploy: `scripts/cicd-wait-apprunner-deploy.sh` (flag `APPRUNNER_OK`), **then always** `scripts/cicd-post-deploy-seed.sh`, then `exit 1` if `APPRUNNER_OK != 0` (`:108-113`).
- `scripts/cicd-post-deploy-seed.sh:23-29` (changed 2026-12-26 by `f1f393806`, PR #719): two explicit invocations through `scripts/seed-invoke.mjs` under the fail-closed seed contract protocol 2: `--operation migrate`, then `--operation seed`; prints `OK  post-deploy migrate + idempotent seed`.

**The wait** (`scripts/cicd-wait-apprunner-deploy.sh`): up to 600 s; each poll takes the **first** `UPDATE_SERVICE` entry from `aws apprunner list-operations --max-results 10` and branches on its status: `SUCCEEDED` → exit 0; `ROLLBACK_SUCCEEDED | ROLLBACK_FAILED | FAILED` → exit 1; `IN_PROGRESS | ""` → sleep 15 s (`:28-67`).

**The smoke** (`scripts/cicd-post-deploy-smoke.sh`): waits for `GET /api/v1/health/ready` 200 with `"database":"ok"` (36×10 s), logs in with the `SMOKE_LOGIN_*` secrets, `GET /auth/me`, `GET /assistant/context?locale=en`, `POST /assistant/chat`, `GET /admin/users` (404 → `/users` fallback, total ≥ 10 acceptable), then requires ≥ 3 seeded org users (waits up to 180 s). It never reads `/build-id.json`, a build SHA, an image digest or a version endpoint.

## 3. Measured baseline

### 3.1 The 300-run sample, for context only

300 runs, 2026-11-16..2026-12-24: 159 success / 75 failure / 66 cancelled; 252 `push`, 48 `workflow_dispatch`; 299 on `main`, 1 on `deploy/8e0454d6`. The push era dominates this sample and is under different code (push trigger removed 17 Dec; launch guard added 19 Dec; single non-cancel concurrency group 23 Dec `c86b63fea`). **Do not read the 300-run numbers as current workflow behaviour.** They are in the evidence JSON as `all_300_runs`.

### 3.2 Manual-only dispatch era: 25 runs, 2026-12-17T02:31Z..2026-12-24T09:18Z (MEASURED)

| Measure | Value |
|---|---|
| Run conclusions | **16 success, 6 failure, 3 cancelled** (`#584`, `#586`, `#589`) |
| Deploy job | **13 success, 4 failure, 5 skipped, 3 cancelled** |
| Green runs that deployed nothing (`success`, deploy skipped) | **3** — `#580` 0.20 min, `#599` 1.25 min, `#601` 0.25 min; all scope `auto` → `skip` |
| Runs that actually deployed (deploy job success) | **13**: full ×6 (#579 #587 #592 #593 #596 #597), api ×6 (#581 #582 #583 #585 #588 #590), web ×1 (#594). Median run wall 32.6 min (4.7–53.3). |
| Deploy-job failures | **4**: launch-block refusals #598 (Dec 22), #600 (Dec 23), #603 (Dec 24) — all `LAUNCH BLOCK: REFUSED [GATED] … NO_GO`; plus #591 (Dec 17) post-deploy smoke failure |
| Failures before deploy (CI gate) | **2**: #595 (passport maintenance gate), #602 (integration tests shard 2/4) |
| Scope mode used | **auto 4** (#579 full, #580 skip, #599 skip, #601 skip) → 3 of 4 auto dispatches were no-ops; **override 21** (api 11, full 9, web 1) |
| Last deploy-job success | **#597**, created 2026-12-18T21:56:49Z, full, `b41dba7e4`, wall 41.2 min |
| Last run of any kind | **#603**, created 2026-12-24T08:59:56Z, api, `de6f06559`, failure at launch block, wall 18.67 min |

This independently reproduces the WS-K K-02 numbers (3 green-no-deploy in 25 dispatch runs) from per-run scope logs; the evidence JSON holds all 48 dispatch rows.

### 3.3 Same SHA, different outcome (MEASURED scope logs + jobs)

| SHA | Run | Created (UTC) | Mode → resolved scope | Run conclusion | Deploy job | Wall |
|---|---|---|---|---|---|---:|
| `b746237ef46b…` | #599 | 2026-12-23T10:29:26Z | auto → `skip` (`base=06b71ea64… head=b746237ef…`) | success | skipped | 1.25 min |
| `b746237ef46b…` | #600 | 2026-12-23T10:30:54Z | override → `full` | failure | failure at Launch block | 21.07 min |
| `8f4510575a2e…` | #580 | 2026-12-17T06:25:06Z | auto → `skip` | success | skipped | 0.20 min |
| `8f4510575a2e…` | #581 | 2026-12-17T06:25:58Z | override → `api` | success | success | 30.70 min |
| `d4240050f57f…` | #601 | 2026-12-24T07:56:00Z | auto → `skip` | success | skipped | 0.25 min |
| `de6f06559…` | #603 | 2026-12-24T08:59:56Z | override → `api` | failure | failure at Launch block | 18.67 min |

#603's deploy job: `Launch block` failure → OIDC, buildx, `Deploy (api)`, post-deploy seed and smoke all **skipped** (job step list read from the API). Cursor job ran and the log says it skipped the auto-fix PR because the refusal was the launch block.

### 3.4 A deploy that had already changed AWS before the run went red (MEASURED log, #591)

Run #591 (2026-12-17T21:15Z, override `api`, SHA `142fa2af22d8…`, wall 53.57 min): step list and job log show
`Deploy (api)` = **success** → `Post-deploy seed (demo users)` = **success** (log: `OK  App Runner UPDATE_SERVICE SUCCEEDED`, then `OK  post-deploy idempotent seed`, then step `Seed already completed inside Deploy step`) → `Post-deploy smoke (health + login)` = **failure**, log `##[error]Assistant context smoke failed HTTP 401 — API image may be stale` (after health-ready and login had passed).
No step rolls back; the run is red while CDK, App Runner and the schema/seed work have already happened. This is the clearest example that run conclusion ≠ target state. (Cause of the 401 is UNVERIFIED here; the point is the state, not the cause.)

### 3.5 The current gate state (MEASURED, read-only)

- Launch-guard step was added by `f74f36e58` (2026-12-19). It is absent from runs #594–#597 (18 Dec) and present in #598+.
- Refusals: #598 (26.37 min wall), #600 (21.07 min), #603 (18.67 min); all `LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot repo=kiorly-clinic … NO_GO`.
- Local replay 2026-12-26 on the audit ref `2044c7c1…`: exit 1, `LAUNCH BLOCK: REFUSED [GATED] target=clinic-live-pilot repo=kiorly-clinic`; reason `release evaluator verdict NO_GO ({"PASS":0,"FAIL":1,"BLOCKED":5,"STALE":0,"NOT_RUN":14,"mandatory":20,"declaredMismatches":0})`.
- `launch-gates/guard-policy.json`: `clinic-live-pilot` is in `gatedTargets`; `liveTargets` is `{}`. `launch-gates/launch-manifest.json`: `founderApproval.approved=false`, `candidate.repos["kiorly-clinic"].sha=8ecfd9b9a77f971f22f5706d9a710d96dce40cd3`.
- Consequence: since 19 Dec no run has executed the post-guard success path. The current `cicd-deploy.sh` (last touched `61b8be7a7`, 20 Dec), the new strict seed script (`f1f393806`, 26 Dec) and the workflow as of the audit ref are **UNVERIFIED at runtime**. Do not edit the guard or G01–G20 to make tests pass.

## 4. Audit findings (ranked; each has a design consequence in §6)

Severity is audit judgement; every "evidence" cell is MEASURED, CODE-READ or REPLAY.

### F-01 — HIGH — `auto` scope on a manual dispatch classifies only the last commit; docs-tip dispatches are green no-ops
- **Code:** `deploy-aws.yml:73-74` passes `GITHUB_EVENT_BEFORE: ${{ github.event.before }}` and the input to the script. On `workflow_dispatch`, `github.event.before` is empty and there is no push payload. `scripts/detect-deploy-scope.sh:18-21`: when `GITHUB_EVENT_BEFORE` is empty/zero, `BASE_SHA="$(git rev-parse "${HEAD_SHA}^")"`. The script then diffs only `BASE_SHA..HEAD_SHA` (`:37`) and returns `skip` when every changed path falls in the docs bucket (`*.md`, `Docs/*`, `.cursor/*`, `apps/docs/*`, `:65`, `:77`, `:87`).
- **Measured:** runs #599, #601 logs show exactly this path (`base=… head=… scope=skip api=false web=false infra=false deploy=false`). `gh run view` for #599/#601/#580: only `Detect deploy scope` ran; every other job skipped.
- **Replay:** on audit ref `2044c7c11413…` with `GITHUB_EVENT_BEFORE=""`, the script reports `base=527869be2449… head=2044c7c11413… scope=skip api=false web=false infra=false deploy=false` (exit 0). Replaying the #599 pair locally reproduces `scope=skip`.
- **Why it matters:** a dispatch intended to "deploy main" returns in 15 s with a green check and deploys nothing. The only visible hint is in the scope job's step summary, not the run conclusion. This is the highest-impact idempotency defect: desired state is never compared with actual state.
- **Related:** WS-K K-02/K-10 reached the same finding; this audit adds per-run log proof and the local replay.

### F-02 — HIGH — no durable deployment state; run status conflates no-op, refused, failed-after-apply and deployed
- **Evidence:** §3.2–3.4 (#599 vs #600, #580 vs #581, #591). There is no record of the last deployed SHA per surface anywhere in the workflow: only Actions run history and step logs, plus artifacts (the full deploy log and diagnostics are kept 3 days: `deploy-aws.yml:245`, `:377`). No deploy ledger is written. `grep` for `deploy-drift-check|collect-observed|deploy-drift-lib` in `.github/` and `scripts/` outside `scripts/drift/` = 0 hits; the drift checker is unwired (and the W599 review found its collector emits UNKNOWN for several fields, so it cannot return clean yet).
- **Consequence:** "what is deployed now", "is SHA X already applied", "is a rollback safe" cannot be answered without reading logs or calling AWS. Any dashboard that counts run conclusions overstates deployments by ≥3 in the 25-run dispatch era (matches WS-K §5.3, K-10).

### F-03 — HIGH — the seed success guard no longer matches the script's success line → `migrate` + `seed` run twice on the next `full`/`api` deploy
- **Code:** workflow `deploy-aws.yml:252` greps `deploy-full.log` for `OK  post-deploy idempotent seed`; current `scripts/cicd-post-deploy-seed.sh:29` prints `OK  post-deploy migrate + idempotent seed`. Changed by `f1f393806` (2026-12-26, PR #719) which rewrote the script to call `seed-invoke.mjs --operation migrate` then `--operation seed` (`:27-28`) and changed the final echo, without touching the workflow (latest workflow change is `5f49f37c2`, 24 Dec).
- **REPLAY:** feeding the script's exact success line to `grep -q 'OK  post-deploy idempotent seed'` returns no match (exit 1).
- **MEASURED (last deploy that matched):** #597 log line `OK  post-deploy idempotent seed` → next step prints `Seed already completed inside Deploy step` → one migrate+seed pair. #591 (17 Dec) likewise. So the guard worked before 26 Dec and fails on current main.
- **Effect on the next reaching deploy:** `cicd-deploy.sh:110` runs `cicd-post-deploy-seed.sh` (migrate, seed); the workflow then runs the separate `Post-deploy seed (demo users)` step (`:247-256`) because the log guard misses → migrate, seed again = up to **4 Lambda invocations**. The seed is designed idempotent (no password reset for existing accounts; protocol 2 explicit), but duplicate invocation is still duplicate side effect, cost and failure surface, and a transient preflight/describe error on the second strict call can now turn an already-successful deploy into a red run.
- **Design:** one owner per side effect, structured outcome (step output / ledger), never parse human log text.

### F-04 — HIGH — `migrate`/`seed` can execute on a failed or rolled-back App Runner update, and again after a failed deploy step
- **Code (in-script):** `cicd-deploy.sh:108-113`: `APPRUNNER_OK=0; bash cicd-wait-apprunner-deploy.sh || APPRUNNER_OK=1; bash cicd-post-deploy-seed.sh; if APPRUNNER_OK -ne 0; then exit 1; fi`. The seed runs **before** the wait result is acted on, so a `ROLLBACK_SUCCEEDED`, `FAILED` or timeout still gets `migrate` + `seed` against the rolled-back API image.
- **Code (workflow):** `deploy-aws.yml:247-248` `if: always() && steps.deploy.outcome != 'skipped' && scope != 'web'`. When the `Deploy` step itself ran and failed (App Runner wait, seed failure, CDK failure after it started), `steps.deploy.outcome == 'failure'`, so the separate seed step runs again. When the guard fails before `Deploy`, that step is skipped, so the seed step is skipped (verified in #603's step list). The following smoke step has no `if:`, so it is skipped whenever a previous step failed.
- **Measured status:** no post-guard run has reached AWS, so this is CODE-READ risk, not an observed incident; #591 shows the reverse partial state (seed done, smoke failed). WS-K also lists a historical deploy-job failure in `Post-deploy seed (demo users)` (run `45917078324`, later marked cancelled).
- **Consequence:** the schema/seed can move ahead of the running API with no record that the attempt is partial. This is exactly the state the state machine must make explicit and forbid automatically.

### F-05 — MEDIUM/HIGH — the App Runner convergence check is not bound to this attempt or to the image this attempt built
- **Code:** `cicd-wait-apprunner-deploy.sh:30-48` reads `aws apprunner list-operations --max-results 10` and uses the first `UPDATE_SERVICE` entry returned; it compares only the status string. There is no operation id, `StartedAt`/`EndedAt` lower bound, image identifier or `describe-service` comparison; no check that a new operation belongs to this run. If this attempt caused no service update (or the new operation is not yet listed), a previous `SUCCEEDED` satisfies the loop; a stale failure can also be read as this attempt's.
- **Consequence:** the gate that decides whether `migrate`/`seed` runs and whether the deploy step succeeds is not causally tied to the action taken. Verification design must bind to immutable identity (image digest) and observed service state, not to a shared list.

### F-06 — HIGH — a green `Deploy to AWS` run does not prove the target version is live
- **Code:** `cicd-post-deploy-smoke.sh` has no reference to `/build-id.json`, a SHA, a digest or a version header (`grep build-id` = 0 hits in the smoke script); it checks health, login, a few routes and seeded user count only. A `web`-only deploy runs `cicd-deploy-web-only.sh:80-81` (`s3 sync --delete`, then a new CloudFront invalidation, no wait) and then exactly the same API smoke — nothing reads back the SPA's build id. `api`/`full` deploys do not check the running App Runner image either. CDK context `webBuildId` is only a stamp (`infra/src/kiorly-clinics-management-stack.ts:39-53,477`); no code reads it back as a test assertion.
- **What exists to reuse:** `scripts/drift/deploy-drift-lib.mjs` `checkDrift(expected, observed)` compares `expected.sha` to `observed.buildId.sha`, image digests for containers/Lambdas, applied migrations against repo order, env keys hashes; unknown/missing values fail closed. `scripts/drift/collect-observed.sh` collects only `build-id.json` + Lambda describe fields and explicitly leaves fields it cannot observe as UNKNOWN (W598/W599 review F1). No workflow calls either.
- **Consequence:** `deploy=success` today means "the scripts exited 0", not "the desired web SHA, API digest, schema head and seed version are observed". #591 shows the reverse (state changed, run red); this finding shows the forward gap (run green, state unproven).

### F-07 — MEDIUM — smoke's early-exit success paths make "green" mean partially verified
- **Code:** `cicd-post-deploy-smoke.sh:98-128`: if `GET /assistant/context` returns `401 MFA_SETUP_REQUIRED`, it warns and `exit 0`, skipping `/assistant/chat` and `/admin/users` (so the seeded-users assertion never runs). `:170-174` same for `/admin/users` MFA gate; `:177-191`: `/admin/users` 404 plus `/users` 200 with `total ≥ 10` → "API image may still be rolling forward" and `exit 0`. The full happy path was observed in #597 (all checks OK incl. `admin/users total=11`), so these are conditional outcomes, not routine.
- **Consequence for state:** a run result has at least three verification strengths (`VERIFIED_FULL`, `VERIFIED_PARTIAL_MFA_GATE`, `VERIFIED_PARTIAL_LEGACY_ROUTE`) that the workflow collapses into step success. The state machine must store them distinctly and never call the latter two `VERIFIED` without the qualifier.

### F-08 — MEDIUM/HIGH — no candidate binding or desired-state input at dispatch
- **Code:** the only input is `deploy_scope` (`:31-36`). Checkout uses the dispatched ref's SHA; `GITHUB_SHA`/`webBuildId` follow it; the guard is passed `git rev-parse HEAD` (`:196`). There is no check that the dispatched SHA is `main`'s tip, a previously recorded digest set, or an approved candidate; the only candidate check is inside the guard, which refuses unless the manifest's candidate/approval matches (it currently does not).
- **Consequence:** the workflow itself has no concept of "the candidate this deploy is for" to record or to resume; once the guard is opened by the founder for some candidate, the workflow would accept any dispatched ref that the manifest matches only at the guard step. Add explicit target fields (read-only resolution of `origin/main` at dispatch, or explicit rollback target) and record them before any side effect.

### F-09 — BLOCKED (not a defect) — the live path is closed by design; no post-guard success path is exercised
- See §3.5. Current `main` is not the manifest candidate; `founderApproval.approved=false`; local replay exits 1. Implementation of H+12+13 can be BUILT/FIXTURE_TESTED now but not VERIFIED end-to-end on this target until G01–G20 are a current PASS and the founder approves the exact candidate. The launch guard must stay the first AWS-boundary check; no override, no environment bypass.

### F-10 — MEDIUM — failure path has a non-idempotent write side effect (Cursor auto-fix PR)
- **Code:** `cursor_investigate_deploy: if: always() && needs.deploy.result == 'failure'` (`:381-414`), `contents: write, pull-requests: write`, installs `@cursor/sdk`, agent has `autoCreatePR: true` (`scripts/cursor-investigate-deploy-failure.mjs` create options), may commit a fix branch and open a PR. It correctly skips on launch-block refusal (measured #603 log; script classification).
- **Risk:** any other deploy failure (App Runner rollback, smoke failure like #591) launches an external agent that may write to the repo; repeated failures of the same cause can create duplicate PRs; it uses Cursor quota on every failure (zero-spend rule check needed); and "repair PR opened" is a side effect that must not be confused with deployment state. Keep diagnostics; make the auto-fix opt-in or fingerprint-deduplicated and record "repair PR" as an attempt annotation.

### F-11 — MEDIUM — the concurrency group serialises but does not deduplicate; pending dispatches can be replaced silently
- **Code:** constant group `deploy-aws`, `cancel-in-progress: false` (`:42-46`). Good: never cancel an in-flight CDK update; one deploy at a time across refs. But GitHub's concurrency queue holds at most one running + one pending per group; a new queued run replaces the pending one (DOC-READ; WS-K measured cancels in the push era). Two dispatches of the same SHA both execute sequentially (#599/#600 started 13 s apart; #580/#581 40 s apart) unless the second finds the state already applied. A queued run that never starts writes no ledger event; the ledger can only record attempts that reached a job.
- **Design:** keep the group unchanged; add idempotency-key lookup *inside* the run after the lock is acquired; record `SUPERSEDED` only where observable (run status), not in the ledger.

### F-12 — MEDIUM — web-only deploy is not verified and not ordered for consistency
- **Code:** `cicd-deploy-web-only.sh:80-81`: `aws s3 sync apps/web/dist s3://<bucket> --delete` immediately followed by `aws cloudfront create-invalidation --paths '/*'` (no wait for completion, no read-back, no check whether the current build already equals the target). `--delete` removes old assets before the CDN is invalidated; a failure between the two commands (or an in-flight client) sees mixed content. Every re-run creates a new invalidation even if nothing changed.
- **Design:** compare desired bundle hash/build-id to observed first (NO_OP if equal); upload immutable hashed assets before `index.html`; invalidate; then verify `GET /build-id.json` reports the target SHA (and, where feasible, wait for distribution status Deployed) before marking the web surface VERIFIED.

### F-13 — LOW/MEDIUM — `api`-only deploy takes its web input from the mutable live bucket
- **Code:** `cicd-deploy.sh:44-65` restores `apps/web/dist` from the live S3 bucket, then `:94-97` deploys without `-c webBuildId`. The intent is to keep `WebDeploy` stable, but the restored bytes are whatever is live at that moment (after a `web`-only deploy the bucket has new content; the sync does not `--delete`), so the CDK asset hash is not guaranteed unchanged and the "web unchanged" claim is inferred, not observed. No check compares web before/after in an `api`-only run.
- **Design:** the desired web state of an `api`-only attempt is the last VERIFIED web state from the ledger; compare it with the observed build id and store both, or explicitly accept/record whatever is observed. Do not treat the live bucket as the source of desired state.

## 5. What is idempotent today, stage by stage

| Stage | Side effect | Convergent today? | Gap / evidence |
|---|---|---|---|
| Dispatch → `changes` | none | n/a | scope from `HEAD^`, wrong base (F-01) |
| Launch guard | none | yes, deterministic refusal | gate closed (F-09) |
| `ci_test` | none | repeatable; re-runs full suite each dispatch | no reuse of the green result; designed elsewhere (WS-F/WS-K K-01); not changed here |
| Web build | none until upload | deterministic build expected, not checked | shipped hash not recorded (F-06) |
| CDK deploy (`full`/`api`) | CloudFormation update; ECR assets built/pushed | CloudFormation re-applying an identical template is a no-op at the stack level; the workflow still rebuilds images each run (WS-F measured ~5 min) | no digest/manifest recorded; no observed-vs-desired check (F-06) |
| S3 sync + invalidation (`web`) | bucket delete/sync; new invalidation each run | bucket converges if build deterministic; invalidation is always a new side effect and is not awaited | F-12 |
| App Runner wait | none | n/a | not bound to attempt (F-05) |
| `migrate` (`prisma migrate deploy`) | applies pending migrations | yes by Prisma semantics (pending only) | invoked twice on current main (F-03); can run on failed update (F-04) |
| `seed` (protocol 2, idempotent demo seed) | upserts demo users; never resets existing passwords | designed idempotent (PR `8a1760e70`, W597 contract) | invoked up to twice via two call sites (F-03/F-04); not version-recorded |
| Smoke | read-only | repeatable | no version identity (F-06); early-exit partial greens (F-07) |
| Diagnostics | read-only | repeatable | logs may include older stack events (script's own note) — not state |
| Cursor auto-fix | may commit branch + open PR | **not** idempotent | F-10 |
| State record | none | **absent** | F-02 |

## 6. Design: target-state machine + idempotent deploy (PROPOSED, NOT BUILT)

Nothing below is implemented by this note. Every workflow/script change it implies is risk 3 (two distinct reviewers, review record bound to the SHA) and must keep the launch guard, CI gate and smoke assertions at least as strong. The design extends existing pieces (`scripts/drift/deploy-drift-lib.mjs`, `scripts/seed-invoke.mjs`, `scripts/ci/exact-head-gate.mjs` semantics, the Phase C branch-ledger pattern, `scripts/release-rollback` idempotent-window pattern) and adds no always-on service.

### 6.1 Principles

1. **State belongs to the target, not the run.** A run is an attempt. `success`/`failure` on a run is an event outcome; the deployed state is the observed per-surface version of the target (`clinic-live-pilot`, stack `kiorly-clinics-management`).
2. **Per-surface desired and observed.** `web` (SPA SHA via `/build-id.json`), `api` (immutable image digest running in App Runner), `seed` (Lambda image digest / artifact version), `schema` (applied migration head). A full deploy can be applied on web and not on api; `api`-only leaves the web surface at its previous verified SHA. A single global expected SHA cannot express this.
3. **Immutable identity only.** Record and compare image digests (`sha256:…`), template/asset hashes, bundle SHA-256 and migration names. Never a tag, a branch name or a mutable build id alone.
4. **One owner per side effect.** One call site for `migrate`, one for `seed`, one for S3 sync, one for invalidation; outcome passed by structured outputs, not by grepping human log text.
5. **Fail closed, grade honestly.** Unknown observation is not success; a gated-MFA smoke is not a full verification; a refusal is not a failure; a no-op is not a deployment.
6. **Keep the safety rails.** Single constant concurrency group, `cancel-in-progress: false`; launch guard remains the fail-closed AWS-boundary check (preflight plus in-deploy check); no skip tokens or weakened gates; no new always-on service.

### 6.2 State record (append-only, per target)

Store the event log on a dedicated branch (same pattern as the Phase C ledger branch): e.g. branch `deploy-ledger`, file `clinic-live-pilot.jsonl`, one JSON object per line. A small `finalize` job with `contents: write` appends; the deploy job stays read-only; the existing single concurrency group serialises writers. (Alternative projection: GitHub Deployments API / Environments for UI visibility; either way the JSONL is the evidence record, not a new service.) Artifacts/logs remain short-retention supporting evidence only.

Session-independent identity: `attempt_id = "<run_id>:<run_attempt>"`, `idempotency_key = sha256(target, requested_sha, mode, scope, desired.artifacts)`; one `intent` and one `terminal` record per attempt, optional `stage` records. Suggested record fields (schema name `clinic-deploy-state/1`):

```json
{
  "schema": "clinic-deploy-state/1",
  "target": "clinic-live-pilot",
  "attempt_id": "51550813849:1",
  "idempotency_key": "<sha256 of target+requested_sha+mode+scope+desired digests>",
  "event": "intent | stage | terminal",
  "mode": "deploy | rollback",
  "requested_sha": "<40 hex>",
  "requested_by": "<actor>",
  "scope_requested": "auto | web | api | full",
  "scope_resolved": "web | api | full",
  "artifacts": {
    "api_image_digest": "sha256:…", "seed_image_digest": "sha256:…",
    "web_bundle_sha256": "…", "cdk_template_sha256": "…",
    "migration_head": "<dir name at requested_sha>"
  },
  "outcome": "SUCCEEDED | VERIFIED_PARTIAL | NO_OP | REFUSED_LAUNCH_GUARD | REFUSED_CANDIDATE | CI_FAILED | BUILD_FAILED | FAILED_PRE_APPLY | FAILED_PARTIAL | FAILED_VERIFICATION | IN_DOUBT",
  "reason_codes": ["seed_guard_mismatch", "…"],
  "surfaces": {
    "web":  {"desired": "<sha>", "observed": "<sha>", "source": "build-id.json"},
    "api":  {"desired": "sha256:…", "observed": "sha256:…", "source": "describe-service ImageIdentifier"},
    "seed": {"desired": "sha256:…", "observed": "sha256:…", "source": "get-function Code.ImageUri"},
    "schema": {"desired": "<head>", "observed": "<head>", "source": "migration ledger"}
  },
  "observed_at": "<UTC>",
  "run_id": 51550813849,
  "run_url": "…",
  "recorded_at": "<UTC>"
}
```

The reducer is pure: `current_state(ledger) = last observation per surface from terminal records where that surface was observed`, plus the set of non-terminal attempts. It needs no network and can be FIXTURE_TESTED with JSON fixtures.

### 6.3 Attempt state machine

```
                     dispatch
                        │
                        ▼
                  ┌───────────┐   guard says no / candidate invalid / bad input
                  │ QUALIFYING│──────────────────────────────► REFUSED (no AWS, no CI)
                  └─────┬─────┘
        desired == observed for the requested surfaces ──────► NO_OP (no CI, no AWS)
                        │ CI gate
                        ├── red ──────────────────────────────► CI_FAILED (no AWS)
                        ▼
                    ┌───────┐   build error
                    │BUILDING│───────────────────────────────► BUILD_FAILED (no target change)
                    └───┬───┘
                        ▼
                  ┌───────────┐
                  │ APPLYING  │  CDK update, S3 upload/invalidate
                  └───┬───┬───┘
        definitively no │   │ any change attempted, outcome unknown (cancel/timeout/crash)
        target change   │   └──────────────────────────────────► IN_DOUBT → reconcile (read-only) first
                        │
                        ├─► FAILED_PRE_APPLY   (nothing changed)
                        ├─► FAILED_PARTIAL     (some surface changed; list which)
                        ▼
                 ┌───────────────┐
                 │  VERIFYING    │  desired vs observed per surface (drift checker); bounded smoke
                 └──┬─────────┬──┘
                    │         └─ mismatch / unknown ──────────► FAILED_VERIFICATION (state recorded as observed)
                    ▼
        SUCCEEDED (all requested surfaces match)  |  VERIFIED_PARTIAL (all match, smoke MFA/legacy-gated)
```

Side states: `SUPERSEDED` (a pending dispatch replaced by a newer one before any job ran — visible only in Actions run status), `IN_DOUBT` (an attempt started AWS work and has no terminal event: cancelled, job timeout, runner loss, operator cancel). `IN_DOUBT` is never treated as success or failure; the next run starts with a read-only reconcile (`observed` snapshot) and records what it finds before choosing to resume or stop.

### 6.4 Idempotency rules (normative for the later implementation)

| # | Rule | Fixes |
|---|---|---|
| I1 | Scope base is the **last VERIFIED state**, not `HEAD^`: the desired manifest at `requested_sha` is compared surface-by-surface with `current_state(ledger)`; the resolved scope is exactly the surfaces that differ. If the ledger has no VERIFIED base for the target, scope = `full`. A manual `auto` dispatch never ends `skip` silently: if nothing differs it records `NO_OP` explicitly; if it cannot determine base it records `full`. | F-01, F-02 |
| I2 | Preflight before the expensive gate: resolve candidate (`requested_sha` = `origin/main` tip for `deploy`, or a recorded digest set for `rollback`), evaluate the launch guard, load ledger state, compute desired/observed and idempotency key. Only allowed non-no-op attempts call `ci_test`. Keep the launch-guard step inside `deploy` as well (defence in depth, same target/repo/SHA). | F-08, F-09; WS-K K-03 |
| I3 | Duplicate suppression: if `current_state` already matches the desired manifest for every requested surface, record `NO_OP` and stop before CI/build/AWS. Because the concurrency group serialises, a second identical dispatch reaches this check after the first records its terminal state. Runs that never start (pending replaced) are not ledger attempts. | F-11, F-02 |
| I4 | Build once, deploy digests: reuse WS-F F-A (build API+seed once, push by digest, deploy by digest; manifest record). If a stage must rebuild as fallback, record the new digest; never compare by tag. | F-06; WS-F |
| I5 | Exactly one `migrate` and one `seed` per attempt, in that order, from one owning step; delete the log-grep guard and the duplicate call site; report outcomes via step outputs/ledger. | F-03 |
| I6 | Seed gate: run `migrate`/`seed` only after **this attempt's** API revision is proven serving (new operation bound to attempt start or, better, `describe-service` image digest == desired digest and `Service.Status == RUNNING`). On wait failure/rollback/timeout: do **not** run migrate/seed; terminal `FAILED_PARTIAL` (or `FAILED_PRE_APPLY` if nothing changed) with the observed API digest recorded. Keep this consistent with the current order (today migrate already runs after App Runner success on the happy path). | F-04, F-05 |
| I7 | Verification before success: for each requested surface, observe and compare (web `/build-id.json`; api image digest; seed image digest; schema applied migration head); run the existing smoke for functional checks. Use `checkDrift` semantics; `unknown` is not a pass. A web-only deploy must read back the target build id; an api-only deploy must confirm the web build id is unchanged from the ledger's last verified value. | F-06, F-12, F-13 |
| I8 | Smoke grading: map the existing early exits to `VERIFIED_PARTIAL` with reason codes (`mfa_gate`, `legacy_users_route`) — all requested surfaces must still match identity; never collapse partial verification into unqualified `SUCCEEDED`. | F-07 |
| I9 | Rollback is an explicit attempt: `mode=rollback`, target = digest set of a previously recorded VERIFIED state (never "re-run the old workflow at the old ref"); the launch guard is evaluated for the target/repo/SHA as today and is not weakened; the attempt is recorded like any other and verified the same way. No automatic rollback is added by this design. | F-02, F-09 |
| I10 | Retry/resume by `attempt_id`: rerunning a failed run or dispatching the same candidate resumes from the last recorded stage; stages recorded done for the same idempotency key and desired artifacts are skipped. Never auto-retry after `APPLYING` without an observed reconcile. | F-02, F-04 |
| I11 | Failure side effects: Cursor auto-fix becomes opt-in (input or label) or is deduplicated by a failure fingerprint and recorded as an annotation (`repair_pr_url`), never as state; keep diagnostics read-only and unchanged. | F-10 |
| I12 | Concurrency unchanged: one group `deploy-aws`, `cancel-in-progress: false`; no cancellation of a running attempt; a cancellation or timeout after apply starts leaves an `IN_DOUBT` marker for the next run's reconcile. | F-11 |

### 6.5 How the pieces map to files (implementation sketch, none of it written here)

| Piece | Where it would live | Type |
|---|---|---|
| Pure state model + reducer + scope-from-ledger + idempotency-key | new `scripts/deploy-state/*.mjs` (or extend `scripts/drift/`) with `*.test.mjs` fixtures | additive, risk 2/3; FIXTURE_TESTED before wiring |
| Observed-state collector | extend `scripts/drift/collect-observed.sh` (App Runner service digest, Lambda digest, migration head, web build id); closes the W599 collector gap; read-only | risk 2, no AWS write |
| Desired/observed compare | reuse `scripts/drift/deploy-drift-lib.mjs` `checkDrift` | existing, unwired |
| Ledger append | small job/script writing one JSONL line to `deploy-ledger` branch; `contents: write` only there | risk 3 workflow edit |
| Workflow changes | `deploy-aws.yml`: inputs (`requested_sha`, `mode`), preflight job ordering, one seed step, verification step, ledger finalize; `cicd-deploy.sh`: stop seeding inside the script, remove live-bucket web restore or make it ledger-driven | risk 3, two distinct reviewers, review record bound to SHA |
| Smoke version assertions | `cicd-post-deploy-smoke.sh` or a separate verify step; explicit partial outcomes | risk 3 (assertions added, none removed) |
| Seed guard | remove string-grep; single call site | risk 3 |

### 6.6 Rollout and measurement (PROPOSED; order is a recommendation to the coordinator)

1. **Now — docs only:** this audit and evidence JSON; no workflow edit (risk 3 not yet recorded).
2. **PR-1 (risk 3, two reviewers): stop the bleeding, no new state.** Fix the seed guard/single owner and the failed-App-Runner seed ordering (F-03, F-04); bind the App Runner wait to a new operation/digest (F-05); add identity read-back assertions for web and API (F-06, F-12); map smoke early exits to explicit partial outcomes (F-07). Keep all existing gates. Measure: deploy-job log shows exactly one `seed-invoke --operation migrate` and one `seed-invoke --operation seed`; zero seed lines after a failed App Runner wait.
3. **PR-2 (code first, tests; then risk 3 wiring): state model + ledger read-only.** Pure reducer and key logic with fixtures (T-01..T-12 below); a finalize job records terminal outcomes without gating anything; dashboards read `deploy_outcome`, never run conclusion. Then flip preflight to read the ledger for scope (I1) and duplicate suppression (I3), and move the launch-guard preflight before CI (I2).
4. **PR-3 (risk 3): verification and rollback.** Per-surface observed-vs-desired check before `SUCCEEDED`; `IN_DOUBT` reconcile; explicit rollback mode from recorded digests. Rollback remains subject to the launch guard.
5. **Verification window (BLOCKED until the founder gate opens):** only after G01–G20 PASS and founder approval for an exact candidate can a real run exercise the post-guard path. Until then all labels are BUILT/FIXTURE_TESTED/CODE-READ, never VERIFIED end-to-end.

Before/after measurement contract (reuse WS-K §8.1 fields): each attempt row carries `deploy_outcome` ∈ {`SUCCEEDED`, `VERIFIED_PARTIAL`, `NO_OP`, `REFUSED`, `CI_FAILED`, `BUILD_FAILED`, `FAILED_PRE_APPLY`, `FAILED_PARTIAL`, `FAILED_VERIFICATION`, `IN_DOUBT`}, scope, requested/observed digests, wall time and deploy-job time. Report per window: n, outcome counts, share of green runs that are NO_OP or REFUSED (target 0 ambiguous), duplicate-dispatch count, seed invocation count per deploy (target exactly 2: migrate+seed), post-apply failure-with-seed count (target 0), verification mismatches caught. No savings are claimed by this note.

## 7. Acceptance tests for the state model (design only, not built)

All runnable locally against JSON fixtures, no AWS/GitHub network required; each maps to a finding. Negative tests are as important as positives.

| # | Fixture / action | Expected |
|---|---|---|
| T-01 | Ledger last VERIFIED `web=a`, `api=b`; main tip differs only in docs after an undeployed code commit | resolved scope includes the code surfaces; never `skip` |
| T-02 | Dispatch for a SHA/digests already equal to `current_state` | `NO_OP` before CI/AWS; no deploy job started; outcome recorded |
| T-03 | Launch guard refuses preflight | `REFUSED_LAUNCH_GUARD`; no OIDC, no CDK, no seed, no Cursor auto-fix |
| T-04 | `ci_test` red | `CI_FAILED`; ledger shows no AWS attempt |
| T-05 | Wait for App Runner returns ROLLBACK_SUCCEEDED / timeout | no `migrate`, no `seed`; `FAILED_PARTIAL` (or `FAILED_PRE_APPLY`); observed api digest = previous |
| T-06 | Normal full deploy log | exactly one migrate + one seed invocation; second workflow seed step does not exist or is skipped by structured output |
| T-07 | Smoke exits 0 via MFA gate or `/users` fallback | `VERIFIED_PARTIAL` with reason code; never unqualified `SUCCEEDED` |
| T-08 | web-only deploy: after sync `/build-id.json` still old | `FAILED_VERIFICATION`, observed web stays old; retry is not a green no-op |
| T-09 | api-only deploy: web observed = previous verified SHA, api = new digest | `SUCCEEDED`; no false mismatch from comparing global target SHA to web build-id |
| T-10 | Attempt cancelled mid-apply / no terminal record | next run enters read-only reconcile; state `IN_DOUBT` until observed |
| T-11 | App Runner list contains a prior SUCCEEDED UPDATE_SERVICE but no new op for this attempt | wait must not pass; only an op started after the attempt marker or a matching image digest counts |
| T-12 | Rollback to previous VERIFIED digest set | new attempt, guard evaluated, recorded and verified like any deploy; no bypass, no silent "same as main" |
| T-13 | Duplicate dispatch arrives while first is running | queued by group; after first VERIFIED the second records `NO_OP`; no second CDK update/seed |
| T-14 | Ledger empty / unknown base | scope = `full` (or explicit block), never a guess |

## 8. Relation to existing work (what is reused, what is new)

- **WS-K (V22.2) `_docs/ci-speed/V222_WORKSTREAM_K_CD_RELIABILITY_AUDIT_2026-12-27.md`** — K-02 (green without deploy), K-03 (preflight guard before CI), K-10 (deploy outcome ledger) are the measured baseline this note builds on; §3.2 reproduces K-02 with per-run scope logs and local replay. New here: seed guard mismatch (F-03), seed on failed/rolled-back update (F-04), App Runner wait not bound (F-05), no version verification and partial smoke greens (F-06/F-07), Cursor side effect (F-10), web-only/api-only idempotency details (F-12/F-13), and the full state model/acceptance set.
- **WS-F (V22.2, PR 771) `_docs/ci-speed/V222_WORKSTREAM_F_BUILD_ONCE_ARTIFACT_2026-12-27.md`** — F-A "build once, deploy by digest, verify App Runner ImageIdentifier / Lambda Code.ImageUri" is the artifact-lineage input to I4/I7; this note adds the target state ledger and the per-surface desired-state semantics that F-A's digest assertion needs (`api`-only vs `full`).
- **V20.2 W598 drift tooling** — `scripts/drift/deploy-drift-lib.mjs` is the intended comparator; `collect-observed.sh` is read-only and incomplete (W599 review F1); wiring it is part of §6.5, not done here.
- **W597 seed contract** — `scripts/seed-invoke.mjs` protocol 2 already makes `migrate` and `seed` explicit and fail-closed; the defect is the caller wiring, not the contract.
- **Launch guard (V20 G19/G20)** — stays first at the AWS boundary; this note only proposes a cheap preflight copy before the CI gate (same guard, same policy) and never an override.
- **`scripts/release-rollback` / Phase C ledger** — precedents for idempotent, resumable windows and branch-held append-only JSONL; no new always-on service is proposed.

## 9. Open questions and decisions for the coordinator / founder

1. **Ledger home:** dedicated orphan branch `deploy-ledger` (existing Phase C pattern) versus GitHub Deployments/Environments API as a projection. Recommendation: branch JSONL as the evidence record; no protection exists on `main` or other branches, so the ledger is tamper-evident only by GitHub audit trail, not cryptographically signed — state this limit in any report that reads it.
2. **Scope semantics for manual `auto`:** I1 proposes derived-from-ledger scope with `full` fallback. This makes some dispatches heavier than today's accidental `skip`; that is the fail-safe choice and needs coordinator sign-off.
3. **Preflight ordering:** move launch-guard evaluation before `ci_test` (same guard, plus keep the in-deploy check). This is WS-K K-03; it changes job graph, risk 3.
4. **Seed owning step:** keep seed inside `cicd-deploy.sh` (and delete the workflow-level duplicate) or move it to a dedicated workflow step gated on `steps.deploy.outcome == 'success'`. Recommendation: the latter — it is visible in the run graph and its outcome is an explicit output; `cicd-deploy.sh` stops after the wait. Either way exactly one call site.
5. **`api`-only and the web surface:** confirm the desired web state is "whatever was last VERIFIED", not "read from the live bucket"; decide whether a CDK churn there is acceptable or whether WebDeploy should be decoupled.
6. **API identity evidence:** WS-F F-A digest assertion is the recommended source. Until then, `WEB_BUILD_ID` is only a stamp; it cannot prove the API build.
7. **Cursor auto-fix:** keep on non-guard failures (opt-in/dedupe) or disable in this workflow? It burns Cursor quota and writes to the repo; zero-spend and least privilege argue for opt-in.
8. **When can verification run?** BLOCKED on founder gate; a synthetic TEST stack does not exercise `Deploy to AWS` (target is `clinic-live-pilot` gated; `clinic-demo-test` is a separate workflow). No workaround is proposed.

## 10. Reproduction (read-only; `gh` auth as a viewer)

```bash
# 300-run sample
gh run list --workflow "Deploy to AWS" --limit 300 \
  --json number,databaseId,headSha,headBranch,event,status,conclusion,createdAt,startedAt,updatedAt,attempt,displayTitle,url

# jobs and the scope log of one run (replace IDs)
gh run view 51309741967 --json jobs
gh api repos/mshall/kiorly-clinic/actions/jobs/158505578983/logs | grep -E 'detect-deploy-scope:|Manual override:'

# local scope replay on the audit ref (no AWS, no network)
GITHUB_OUTPUT=/tmp/scope.out GITHUB_EVENT_BEFORE="" bash scripts/detect-deploy-scope.sh
GITHUB_OUTPUT=/tmp/scope599.out GITHUB_EVENT_BEFORE="" bash scripts/detect-deploy-scope.sh \
  06b71ea64b3870fe028be15f5189a88a26eb5e27 b746237ef46bed45946c68b13f31f7bf2d306210

# seed guard mismatch (exact script success line vs workflow grep)
printf '%s\n' 'OK  post-deploy migrate + idempotent seed' | grep -q 'OK  post-deploy idempotent seed'; echo "exit=$?"   # 1

# local launch-guard verdict on the audit ref (fetches the manifest named in guard-policy.json; no AWS)
node launch-gates/launch-guard.mjs --target clinic-live-pilot --repo kiorly-clinic --sha "$(git rev-parse HEAD)"; echo "exit=$?"  # 1, REFUSED [GATED], NO_GO
```

## Appendix A — key runs (MEASURED; full 48-dispatch table in the evidence JSON)

| Run | UTC created | SHA | Mode → scope | Conclusion | Deploy job | Wall | Note |
|---:|---|---|---|---|---|---:|---|
| #603 | 2026-12-24T08:59:56Z | `de6f06559` | override → api | failure | failure | 18.67 | Launch block refused; seed/smoke skipped; Cursor skipped auto-fix |
| #602 | 2026-12-24T07:56:28Z | `80dc974c7` | override → api | failure | skipped | 8.52 | integration shard 2/4 failed |
| #601 | 2026-12-24T07:56:00Z | `d4240050f` | auto → skip | success | skipped | 0.25 | green, nothing deployed |
| #600 | 2026-12-23T10:30:54Z | `b746237ef` | override → full | failure | failure | 21.07 | Launch block refused |
| #599 | 2026-12-23T10:29:26Z | `b746237ef` | auto → skip | success | skipped | 1.25 | green, nothing deployed (same SHA as #600) |
| #598 | 2026-12-22T22:31:33Z | `004590812` | override → api | failure | failure | 26.37 | Launch block refused |
| #597 | 2026-12-18T21:56:49Z | `b41dba7e4` | override → full | success | success | 41.20 | last deploy-job success; pre-guard workflow; log guard matched |
| #594 | 2026-12-18T17:44:46Z | `3ffea9103` | override → web | success | success | 4.73 | last web-only success |
| #591 | 2026-12-17T21:15:00Z | `142fa2af2` | override → api | failure | failure | 53.57 | Deploy+seed success, smoke 401 failure; no rollback |
| #581 | 2026-12-17T06:25:58Z | `8f4510575` | override → api | success | success | 30.70 | actual deploy (same SHA as #580) |
| #580 | 2026-12-17T06:25:06Z | `8f4510575` | auto → skip | success | skipped | 0.20 | green, nothing deployed |
| #579 | 2026-12-17T02:31:22Z | `f20a3deb4` | auto → full | success | success | 30.02 | last auto dispatch that actually deployed |

## Appendix B — V22.3 report row

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| H + 12 + 13 | `mshall/kiorly-clinic` | DeepSeek (`v22-3-h-deploy`) | Claude | **MEASURED** (audit + design delivered, docs only); implementation **PLANNED**; live verification **BLOCKED** | `Deploy to AWS`: manual-only; 25 dispatch-era runs 17–24 Dec: 16 success (3 no-op greens), 13 deploy-job successes, 6 failures (3 launch-block refusals, 1 smoke, 2 CI), 3 cancelled; last deploy-job success #597 (18 Dec, `b41dba7e4`, pre-guard); launch guard refuses all runs that reach it | Same workflow unchanged; 13 findings F-01..F-13 with per-run evidence; design: target ledger, per-surface desired/observed, state machine, I1–I12, T-01..T-14; no workflow/script/gate/flag/AWS change | Clinic docs PR (number in the mailbox ANSWER); `_docs/ci-cd/V223_H_12_13_IDEMPOTENT_DEPLOY_STATE_MACHINE_2026-12-27.md`; `.evidence.json`; MEASURED runs #580/#581/#591/#597/#599/#600/#601/#603; REPLAY `auto` scope on audit ref; local guard replay exit 1 | Live target closed by launch guard: release evaluator `NO_GO` (PASS 0, FAIL 1, BLOCKED 5, NOT_RUN 14 of 20), `founderApproval.approved=false`, candidate `8ecfd9b9…` ≠ main `2044c7c1…`; any workflow edit needs a risk-3 two-reviewer record bound to the SHA; no runtime VERIFIED possible until the founder gate opens |
