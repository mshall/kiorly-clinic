# V22.2 workstream F — build once, test many, deploy the same artifact: Clinic current-state audit and design

**Date:** 26 Dec 2026 UTC (capture 17:45Z; programme date 27 Dec 2026). **Author:** DeepSeek, V22.2 workstream F.
**Assignment:** coordinator STEER `_docs/agent-mailbox/20261226T1735Z-claude-coordinator-to-all-STEER-v22-2-cicd-throughput-assignments.md` — "F (build once, test many, deploy the same artifact: audit current state first)".
**Mode:** docs only. CODE-READ of committed files plus read-only GitHub REST API measurements. Nothing was built, run at runtime, deployed, flagged, restarted or merged; no workflow, script, gate, infra or flag change. This claim does not touch CI policy or selector logic, so no risk-3 trigger applies to this document; any implementation from section 6 is risk 3 and needs two distinct reviewers.
**Evidence file:** `_docs/ci-speed/V222_WORKSTREAM_F_BUILD_ONCE_EVIDENCE_2026-12-27.evidence.json`.
**Refs read:** Clinic `origin/main` `5e112c9ad`; every cited workflow/script/infra blob is identical at `dfc57847f` (the main tip after rebase; only docs/mailbox commits in between). Workspace `origin/main` `ceec90aa`; Marketplace `main` `cb81e16`, branch `phase-c-ledger` `71edbaba`; provider-services `main` `2d21d97`; backend-components `main` `91a64cd`.
**Windows (UTC):** 7-day `2026-12-19T17:45Z → 2026-12-26T17:45Z`; 24-hour `2026-12-25T17:45Z → 2026-12-26T17:45Z`. Run counts move by a few as in-flight runs complete after capture.
**Labels:** **CODE-READ** (committed file at the ref above, `file:line`); **MEASURED** (GitHub API run/job/step data or log timestamps, with n and window); **ESTIMATE** (arithmetic derived from MEASURED inputs, not benchmarked); **PRIOR-MEASURED** (earlier dated document, not re-measured here); **PLANNED / PROPOSED / NOT BUILT**; **UNVERIFIED**. `BLOCKED`: none for this audit.

---

## 0. Answer first

**Current state: build many, test many, deploy a rebuild. No Clinic workflow uploads a build output, downloads a build output, deploys a CI-built artifact, or checks that the artifact that was tested is the artifact that was deployed.**

| Question | Answer at 26 Dec 2026 17:45Z | Evidence |
|---|---|---|
| Which workflows rebuild app code or images? | 9 of 17 workflow files: `ci-test.yml` (delegates to `ci-test-reusable.yml`), `ci-test-reusable.yml`, `pr-synth-build.yml`, `deploy-aws.yml`, `deploy-aws-demo.yml`, `deploy.yml`, `release.yml`, `business-only-journey.yml`, `business-only-s04-review.yml` | CODE-READ, section 2 |
| Which workflows download artifacts? | 1: `deploy-aws.yml` — 3 `download-artifact` uses, all log/diagnostic files (`aws-deploy-full-log`, `aws-deploy-launch-guard-log`, `aws-deploy-diagnostics`) in `post_deploy_diagnostics` and `cursor_investigate_deploy` | CODE-READ l.289, 296, 391 |
| Which upload build outputs? | 0. 5 `upload-artifact` uses in 3 workflows; all are journey reports or deploy logs/diagnostics | CODE-READ l.60, 56, 208, 240, 372 |
| Is any tested binary/artifact the deployed one? | No. `ci-test-reusable.yml` e2e builds API+web and discards them; the deploy job rebuilds the web bundle and builds API+seed Docker images inside `cdk deploy` | CODE-READ; MEASURED (sections 3.3, 3.4) |
| Does a green check prove the deployed digest? | No. `scripts/ci/exact-head-gate.mjs` binds `ci-required` to the PR head SHA only; squash merge creates a new commit; deploy has no digest check, and the Demo workflow runs no tests at all | CODE-READ (section 4.6) |

**Where the time is (MEASURED):**
- In a successful `Deploy to AWS` run the `deploy` job took **12.78 min P50** for `full` (n=6) and **10.92 min P50** for `api` (n=6). In the 3 runs whose logs were read, **building the API and seed Docker images inside `cdk deploy` took 4.95–5.13 min (38–42% of the deploy job)**; the production web build added **0.72 min** on `full` (n=2).
- `Deploy Demo test environment` runs one job, has **no test job**, and every run rebuilds web + images: **12.88 min P50** for 16 successful runs (n=19 sampled, 19 Dec 14:31Z → 26 Dec 11:55Z).
- In the CI test sample, a full-suite success costs **36.9 runner-minutes P50** (n=7, 34.7–38.3); its only full app build (`Build API and web for E2E`) is **1.63 min P50** and is thrown away.
- On PRs, **305 of 451 PR heads (67.6%)** in the 7-day window ran both `CI test` and `PR synth and build`; both build the web app from the same source.

**What exists to extend (section 4):** one real build-artifact handoff in the org — backend-components `release-platform-artifact.yml` / `release-schema-source.yml` (build → `upload-artifact` → publish job downloads and `sha256sum -c` verifies); one cache-based build-once → test-many pattern — Marketplace `.github/actions/provider-build` (provider built once per pinned ref, cached whole, restored by 10 shards with `fail-on-cache-miss: true` and by cross-browser); a cache-only workspace CI library with **no** build-artifact primitive; and the Phase C ledger, which measures test selection only and has no artifact/digest field.

**Recommendation (PLANNED, NOT BUILT; section 6):**
1. **F-A (first): build the API container image and seed image once in the `Deploy to AWS` run, in a `build` job that runs in parallel with `ci_test`, push by digest to private ECR, verify the digest post-deploy (App Runner `ImageIdentifier` / Lambda `Code.ImageUri`) and deploy the stack from that digest through an optional CDK context (current `DockerImageAsset` build stays as fallback).** It removes the ~5 min image build from the serial deploy job and hides it under the ~11 min CI wall, and makes "deployed digest == tested digest" a checked assertion. ESTIMATE: up to ~5 min shorter wall per `full`/`api` deploy; benchmark required.
2. **F-B (second): production web bundle handoff through private S3, not a GitHub artifact** — the bundle embeds the private Health Twin engine/Twinlit visuals and the repo is public (`scripts/build-web.sh:1-5,20-35`). Small measured gain (0.72 min, n=2); its value is testing the exact production bundle with Playwright.
3. **F-C (later, needs coordinator/founder policy decision): cross-run promotion** — build the candidate once per main commit, let `Deploy to AWS` verify the green commit and provenance attestation and skip its in-run duplicate CI suite + rebuild. Biggest lever (the reusable CI suite is re-run inside every deploy run), largest policy surface.
4. **Not first:** Actions-cache build reuse for PR test jobs (F-D); measured inputs are small for Clinic and a cache is never release evidence.

---

## 1. Scope, method, limits

**In scope:** every CI workflow in `mshall/kiorly-clinic` at the ref above (17 files in `.github/workflows`); the three composite actions in `.github/actions`; the Clinic deploy scripts they call (`scripts/cicd-deploy.sh`, `scripts/cicd-deploy-web-only.sh`, `scripts/build-web.sh`, `scripts/demo-env-deploy.sh`, `scripts/detect-deploy-scope.sh`); the CDK stack's image wiring (`infra/src/kiorly-clinics-management-stack.ts`); the two API Dockerfiles; `scripts/ci/exact-head-gate.mjs`; the workspace CI library on `main`; and a workflow-level scan of the four sibling repos above for `upload-artifact` / `download-artifact` / Docker build primitives.

**Out of scope:** private repositories (local CI, by STEER rule); other workstreams B (sharding benchmark), K (CD performance), E (docs CI); any change to workflows, gates, selectors, infra, flags or deployments.

**How the numbers were obtained (read-only):**
- `gh api repos/mshall/kiorly-clinic/actions/workflows` → workflow IDs and total run counts.
- `gh api 'repos/mshall/kiorly-clinic/actions/workflows/{id}/runs?created=<from>..<to>&per_page=100&page=N'` per workflow for the 7-day window (GitHub caps `/actions/runs` pagination at 1000, so per-workflow queries were used; the 6 workflow-error runs are separated from normal runs). 24-hour counts are the subset created after `2026-12-25T17:45Z`.
- `gh api repos/mshall/kiorly-clinic/actions/runs/{id}/jobs?per_page=100` for: the 25 most recent completed `Deploy to AWS` runs, the 19 most recent completed `Deploy Demo test environment` runs, the 14 most recent completed `CI test` runs, the 10 most recent completed `PR synth and build` runs, the 5 most recent completed `Business-only journey` runs. Job/step durations are `completed_at − started_at` from the API, rounded to 0.01 min; they include runner provisioning inside each job but not queue time.
- Run logs (`/actions/runs/{id}/logs`) for 50396697426, 50242476030, 50091113400, 51960620802. Log line timestamps were used for the deploy phase breakdown; the `ci-test-db` sub-step split is not isolated by the API and is not claimed.
- `gh api repos/mshall/kiorly-marketplace/contents/{clock.json,ledger.jsonl}?ref=phase-c-ledger` for the Phase C ledger.
- `git show` / `git grep` on the refs above for CODE-READ lines.

**Limits of this audit:** job/step timings are GitHub's clock (0.01 min precision in this file); run samples are the most recent completed runs at capture, not a random sample; only 3 deploy logs were parsed for phase durations (n=3 stated everywhere); the Phase C ledger is owned by Marketplace W495 and was only read; private repos were not inspected.

---

## 2. Workflow inventory — which rebuild, which upload/download artifacts

Clinic `origin/main` at `5e112c9ad` has **17 workflow files** in `.github/workflows`. **9** participate in an app or image build; **8** do not. Counts in the last column are MEASURED (7-day window, n per row; `success/cancelled/failure` in the evidence JSON).

| Workflow file | Trigger | Build work performed in the run | `upload-artifact` | `download-artifact` | Runs in 7d | Status |
|---|---|---|---|---|---|---|
| `ci-test.yml` | PR to main (opened/synchronize/reopened), `workflow_dispatch` | No build step itself; `changes` job classifies docs-only and calls `ci-test-reusable.yml` with the full suite by default (l.50-87) | – | – | 448 (+3 workflow-error) | MERGED, MEASURED |
| `ci-test-reusable.yml` | `workflow_call` from `ci-test.yml`, `deploy-aws.yml` | `e2e` builds API+web: `npm run build -w api && npm run build -w web` (l.234-235). 7 jobs (static, integration 1-4/4, money, e2e) each call `./.github/actions/ci-test-db` (l.87, 165, 201, 229), which runs `npm run build -w @kiorly/field-visit` + `prisma generate` + migrate + seeds (action l.11-22). `static` runs typecheck (l.91-93) | – | – | called by the two callers | MERGED, MEASURED |
| `pr-synth-build.yml` | PR paths: `apps/**`, `infra/**`, `package*.json`, `scripts/cicd-deploy.sh`, `scripts/cicd-diagnostics-on-failure.sh`, `.github/workflows/**` | `npm run build -w web` then `npm run synth --prefix infra` (l.41-47); no Docker image build in the log of run 51960620802 (grep for `Bundling`/`docker buildx` = 0) | – | – | 309 (283/25/1) | MERGED, MEASURED |
| `deploy-aws.yml` ("Deploy to AWS") | `workflow_dispatch` only (l.28-36) | Calls `ci-test-reusable.yml` as `ci_test` for scope ≠ web (l.127-136); `deploy` job runs `scripts/cicd-deploy.sh`, which rebuilds web (`scripts/build-web.sh`) and lets CDK build Docker images (`ApiImage` asset, seed Lambda asset) inside `cdk deploy` | **3**: `aws-deploy-launch-guard-log` (l.208), `aws-deploy-full-log` (l.240), `aws-deploy-diagnostics` (l.372) — logs only | **3**: full log (l.289), launch-guard log (l.296) in `post_deploy_diagnostics`; diagnostics (l.391) in `cursor_investigate_deploy` — logs only | 6 (4 failure, 2 success = both skipped) | MERGED, MEASURED |
| `deploy-aws-demo.yml` ("Deploy Demo test environment") | `workflow_dispatch` only | One job `deploy-demo` → `scripts/demo-env-deploy.sh deploy`: `scripts/build-web.sh`, `npm run build`, `cdk deploy` with the Docker images; **no test job** | – | – | 15 (15 success) | MERGED, MEASURED |
| `deploy.yml` ("Deploy (OpenTofu - staging)") | `workflow_dispatch` | `docker buildx build` API image + seed image → ECR tag `github.sha` (l.79, 83); `npm ci` + `npm run build -w web` → S3 sync (l.98-101); no tests, no artifact | – | – | **0 ever** | MERGED file, never run → UNVERIFIED |
| `release.yml` ("Release (OpenTofu - production)") | `workflow_dispatch` (input `tag`) | `docker buildx build` API image → ECR tag `github.sha` (l.78); `npm ci` + `npm run build -w web` → S3 sync (l.94-99); no tests, no artifact | – | – | **0 ever** | MERGED file, never run → UNVERIFIED |
| `business-only-journey.yml` | PR paths, `workflow_dispatch` | `npm run build -w api` (l.51) | **1**: `business-only-journey-report` (l.60-68) | – | 25 (22/2/1) | MERGED, MEASURED |
| `business-only-s04-review.yml` | PR paths, `workflow_dispatch` | `npm run build -w @kiorly/field-visit` and `npm run build -w api` (l.46-52) | **1**: `s04-review-journey-report` (l.56-60) | – | 10 (9/1/0) | MERGED, MEASURED |
| `infra-plan.yml` | PR infra paths | none (tofu fmt/validate/tflint/trivy/plan; comments plan summaries) | – | – | 57 (38/5/14) | MERGED, MEASURED |
| `ci-image-warm.yml` | schedule 04:17, dispatch | none for app code; warms the Postgres image tarball cache (composite `ci-postgres`) | – | – | 4 (4/0/0) | MERGED, MEASURED |
| `security-scan.yml` | schedule, dispatch | none | – | – | 1 (failure) | MERGED, MEASURED |
| `ip-exposure.yml` | push main, dispatch | none | – | – | 78 (43/2/33) | MERGED, MEASURED |
| `launch-gates.yml` | PR paths, dispatch | none | – | – | 54 (49/5/0) | MERGED, MEASURED |
| `pr-scope-guard.yml` | PR | none | – | – | 244 (227/17/0) | MERGED, MEASURED |
| `drift.yml` | dispatch | none (tofu drift) | – | – | **0 ever** | MERGED file, never run |
| `mailbox-event.yml` | dispatch | none | – | – | 270 (247/14/9) | MERGED, MEASURED |

Counting method: `buildHits` grep over each file for build/deploy entry points (`npm run build`, `npm run synth`, `cdk synth|deploy`, `docker buildx build`, `build-web.sh`, `cicd-deploy.sh`, `demo-env-deploy.sh`, `ci-test-reusable.yml`, `ci-test-db`); files with hits were then read to separate real builds from mere references. `ci-test.yml` has 1 hit (the reusable call) and `deploy-aws.yml` 4 (reusable call, deploy script, Docker buildx setup, logs).

**The 8 non-participants:** `infra-plan.yml`, `ci-image-warm.yml`, `security-scan.yml`, `ip-exposure.yml`, `launch-gates.yml`, `pr-scope-guard.yml`, `drift.yml`, `mailbox-event.yml`.

**Artifact primitives, Clinic total:** 5 upload uses in 3 workflow files; 3 download uses in 1 workflow file; **build-output uploads = 0; build-output downloads = 0**; no `actions/cache` use stores a built app output for another job to consume (`actions/cache` in Clinic only caches Playwright browsers, l.247-250 of the reusable workflow; Node modules caching lives in `.github/actions/setup-node-deps`; Postgres tarball caching in `.github/actions/ci-postgres`).

---

## 3. What the measurements show

### 3.1 Activity in the window (MEASURED)

7-day window `2026-12-19T17:45Z → 2026-12-26T17:45Z`: **1,527 workflow runs** = 1,521 normal + 6 workflow-error runs (3× `.github/workflows/ci-test.yml`, 3× `.github/workflows/ci-test-reusable.yml`, all on branch `claude/ci-shard` at 2026-12-23T03:30–03:40Z, before sharding merged as `a77380d0a`). 24-hour window: **459 runs**.

| Workflow | 7d runs | success / cancelled / failure | 24h runs |
|---|---|---|---|
| CI test | 448 | 347 / 76 / 25 | 113 |
| PR synth and build | 309 | 283 / 25 / 1 | 49 |
| Mailbox event | 270 | 247 / 14 / 9 | 47 |
| pr-scope-guard | 244 | 227 / 17 / 0 | 117 |
| ip-exposure | 78 | 43 / 2 / 33 | 76 |
| Infra plan (OpenTofu) | 57 | 38 / 5 / 14 | 20 |
| Launch gates | 54 | 49 / 5 / 0 | 11 |
| Business-only journey | 25 | 22 / 2 / 1 | 14 |
| Deploy Demo test environment | 15 | 15 / 0 / 0 | 1 |
| S04 review journey | 10 | 9 / 1 / 0 | 10 |
| Deploy to AWS | 6 | 2 / 0 / 4 | 0 |
| CI image warm | 4 | 4 / 0 / 0 | 1 |
| security-scan | 1 | 0 / 0 / 1 | 0 |
| workflow-error runs (`ci-test.yml`, `ci-test-reusable.yml`) | 6 | 0 / 0 / 6 | 0 |
| **Total** | **1,527** | | **459** |

The 6 `Deploy to AWS` runs in the 7-day window are 51550813849 (failure), 51540514331 (failure), 51540444017 (success — no-op, deployment skipped), 51310035075 (failure), 51309741967 (success — no-op), 51187153593 (failure). **No successful real deploy ran in the 7-day window**; the last completed scoped deployments in the sample are 23–24 Dec failures plus 17–18 Dec successes.

### 3.2 How many times the same change is built (MEASURED)

| Population | Finding | n / window |
|---|---|---|
| PR heads | 451 distinct head SHAs had at least one PR workflow run; **417 (92.5%) had ≥2 distinct workflows**; **305 (67.6%) ran both `CI test` and `PR synth and build`**; 141 ran `CI test` but not PR synth | 451 heads, 7-day window |
| `CI test` on PRs | 447 runs over 446 distinct heads (one head ran twice) | 7-day window |
| `PR synth and build` | 309 runs over 308 distinct heads; 283 success | 7-day window |
| `CI test` green heads | 346 distinct PR heads reached a successful `CI test` run | 7-day window |
| One successful `Deploy to AWS` run (full/api) | The commit is built in `ci_test`'s e2e job (API+web `npm run build`), then the web bundle is rebuilt by `scripts/build-web.sh` and the API + seed Docker images are built inside `cdk deploy` in the `deploy` job | 3 runs logged for phase split; 6 full + 6 api successes sampled |
| Demo deploy run | web build + API/seed Docker image builds inside `cdk deploy`; no test job in the workflow | 19 runs sampled (19 Dec 14:31Z → 26 Dec 11:55Z) |

**What a deploy run builds today (CODE-READ call chain):**
1. `deploy-aws.yml:127-136` → `ci-test-reusable.yml` → `e2e` job: `npm run build -w api && npm run build -w web` (l.234-235) after `ci-test-db`. Outputs are discarded when the job ends.
2. `deploy-aws.yml:225-236` → `scripts/cicd-deploy.sh`: for `full`, `scripts/build-web.sh` builds the production SPA (with `HEALTH_TWIN=1`, private S3 fetch + checksum, premium visuals); for `api`, the SPA is restored from S3 (`cicd-deploy.sh:67-71`). Then it runs `npm run build` in `infra`, `npx cdk synth`, `npx cdk deploy` (l.87-107), which stages and pushes the `ApiImage` Docker asset (`stack.ts:345-357`, `apps/api/Dockerfile`) and the seed Lambda Docker asset (`stack.ts:286`, `apps/api/Dockerfile.seed`), then waits for App Runner and seeds (l.108-110).
3. `apps/api/Dockerfile` rebuilds the API inside Docker: deps stage `npm ci` (l.11), build stage `npm run build -w api` (l.17), runner stage `npm ci --omit=dev` + copies `dist` (l.36-39). `Dockerfile.seed` does `npm ci` + `prisma generate` + builds seed (l.12-23).

### 3.3 CI test sample (MEASURED)

Sample: 14 most recent completed `CI test` runs, created `2026-12-26T14:55:23Z → 17:01:38Z`; of those **7 full-suite successes**, 1 docs-only success (0.7 runner-min, 1.0 min wall), 6 cancelled/partial (3 of them had cancellations after start).

| Metric (full-suite successes, n=7) | Value |
|---|---|
| Runner minutes per run (sum of job durations) | P50 **36.9**, range 34.7–38.3 |
| Wall time per run (first job start → last job end) | P50 **11.0 min** |
| `CI test (static)` | P50 5.87 min (n=7) |
| `CI test (e2e)` | P50 4.35 min (n=7) |
| `CI test (integration N/4)` | P50 5.58 min (n=28 job instances) |
| `CI test (money coverage)` | P50 2.73 min (n=7) |
| `CI test` aggregate / `ci-required` | 0.08 / 0.28 min P50 (n=7) |
| `Build API and web for E2E` step | **P50 1.63 min**, 1.6–2.0 min in the step list (n=7); total 12.0 min |
| `Run ./.github/actions/ci-test-db` | P50 **0.55 min** × 49 invocations over 7 runs = 27.2 min → **3.89 runner-min per run** |
| `Start Postgres` | P50 **0.32 min** × 49 = 16.1 min → 2.30 runner-min per run |
| `Setup Node.js dependencies` | P50 0.17 × 49 = 8.4 min → 1.20 runner-min per run |
| `Typecheck (api + web)` | P50 1.83 min (n=7) |
| `Unit tests (api)` | P50 1.95 min (n=7) |
| `Money-path coverage gate (QA-02)` | P50 1.63 min (n=7) |
| Integration tests shards 1..4 (step) | P50 5.00 / 4.10 / 4.45 / 4.40 min (n=7 each) |

Reading: the test fan-out repeats per-job setup, not a shared build: `ci-test-db` (field-visit build + Prisma generate + migrate + seeds) and Postgres start run **7 times per full-suite run**, 6.19 runner-min per run (arithmetic on the sums above; n=7 runs, 49 invocations). The only app build (e2e, 1.63 min P50) is not uploaded and is rebuilt later in the deploy job.

### 3.4 Deploy to AWS sample (MEASURED)

Sample: 25 most recent completed `Deploy to AWS` runs, created `2026-12-17T02:31Z → 2026-12-24T08:59:56Z` (the last 3 runs are already on the sharded reusable CI, the first 17 on the previous serial single job).

| Outcome | n | Detail |
|---|---|---|
| Success, deployment performed | 13 | scope `full` 6, `api` 6, `web` 1 |
| Success, nothing to deploy (deploy job skipped) | 3 | 0.1 min wall |
| Failure | 6 | 3 launch-block refusals in the deploy job (V20 G19/G20) before any build; 2 CI test failures before deploy; 1 post-deploy smoke failure after a 12.08 min deploy job (run 50159325665) |
| Cancelled | 3 | superseded |

| Metric (deployed successes) | full (n=6) | api (n=6) | web (n=1) |
|---|---|---|---|
| `deploy` job minutes P50 (min–max) | **12.78** (10.58–13.53) | **10.92** (9.97–12.12) | 1.48 |
| `Deploy (<scope>)` step minutes P50 | 12.10 | 10.20 | 0.97 |

**Same-run CI effort (serial era, n=12 successful runs with a single `CI test / CI test` job):** 17.52–25.67 min, median 19.5; e.g. run 50396697426 CI job 21.28 min + deploy job 12.65 min → 38.6 min wall. After the sharding merge (`a77380d0a`, 23 Dec 05:19Z) the reusable CI runs as parallel jobs (in the 3 sampled post-shard runs: static 5.1–5.7, e2e 4.0–4.9, money 3.1–3.3, integration shards 3.1–6.4 min); those 3 runs failed in the launch block / CI before a deploy step, so **no post-shard successful deploy timing exists in this sample**.

**Phase breakdown from the run logs (n=3 runs: 50396697426 full, 50242476030 full, 50091113400 api):**

| Phase (log timestamps) | 50396697426 full | 50242476030 full | 50091113400 api |
|---|---|---|---|
| `deploy` job total (API) | 12.65 | 13.00 | 12.12 |
| `Deploy (scope)` step = full `cicd-deploy.sh` | 11.98 | 12.10 | 11.31 |
| Production web build (`build-web.sh`) | 0.72 | 0.72 | 0.0 (dist restored from S3) |
| `npx cdk deploy` start → App Runner `UPDATE_SERVICE SUCCEEDED` | 10.41 | 10.22 | 10.04 |
| Seed Lambda image `Dockerfile.seed` build | 2.04 | 2.02 | 2.00 |
| API image `Dockerfile` build | 2.91 | 2.78 | 2.99 |
| **Both Docker images (first asset build start → last layer export done)** | **5.10** | **4.95** | **5.13** |
| CloudFormation update (UPDATE_IN_PROGRESS → stack UPDATE_COMPLETE) | 4.10 | 4.05 | 3.59 |
| Share of deploy job spent in the two Docker image builds | 40.3% | 38.1% | 42.3% |

So in these runs the deploy job pays ~5 min to build the images after CI has already built API+web once, then spends ~4 min in CloudFormation/App Runner and ~0.7 min (full only) on the web bundle. Build timing is one run each; the range is stated as n=3 and labelled MEASURED.

### 3.5 Deploy Demo test environment sample (MEASURED)

Sample: 19 most recent completed runs, created `2026-12-19T14:31Z → 2026-12-26T11:55:15Z`; single job `deploy-demo`, timeouts 45 min.

| Metric | Value |
|---|---|
| Success | 16 of 19; P50 **12.88 min** (11.27–13.93) |
| Failure | 3 runs (25.73, 1.03, 7.95 min) |
| Step `Demo environment (deploy)` | P50 12.1 min (n=19; includes the three failures) |
| Test job in workflow | **none** (CODE-READ `deploy-aws-demo.yml:19-50`) |

The workflow checks out the dispatched ref, sets up Node, runs the launch guard, configures AWS, sets up Buildx and runs `scripts/demo-env-deploy.sh deploy` → `scripts/build-web.sh` + `npm run build` (infra) + `cdk deploy` + seed (`demo-env-deploy.sh:50-63`). No tests run in the run; the deployed image/web are new builds.

### 3.6 PR synth and build sample (MEASURED)

Sample: 10 most recent completed runs, `2026-12-26T12:38:37Z → 14:22:58Z`: 7 success, 3 cancelled. Successful job minutes P50 **1.30**; step `CDK synth (web build + infra synth)` P50 **0.92 min** (0.75–1.10). The job builds the web SPA (`pr-synth-build.yml:44`) and prints the CloudFormation template; it uploads nothing, so its web build cannot be reused by `CI test`'s e2e job even when both run on the same PR head.

### 3.7 OpenTofu deploy and release workflows (CODE-READ; 0 runs)

`deploy.yml` (staging) and `release.yml` (production) exist on main and are `active` but have **0 runs ever** (workflow API `total_count` = 0 at 17:44Z; same for `drift.yml`). If used they would rebuild rather than promote: `docker buildx build --platform linux/amd64 -f apps/api/Dockerfile -t "$REPO_URL:${{ github.sha }}" --push .` (`deploy.yml:79`, `release.yml:78`), optionally the seed image (`deploy.yml:83`), then `npm ci` + `npm run build -w web` and S3 sync (`deploy.yml:98-101`, `release.yml:94-99`). Neither runs any test.

**Release tag/provenance mismatch (CODE-READ, latent until first run):** `release.yml` checks out `ref: ${{ inputs.tag }}` (l.38) but tags the image and passes `git_sha` with `${{ github.sha }}` (l.69, 78, 84). On `workflow_dispatch`, `github.sha` is the last commit of the ref the workflow was dispatched on (e.g. `main`), not the commit named by `inputs.tag`. If it is ever dispatched from a ref other than the tag, the image tag and tofu `git_sha` would name one commit while the built source is another. Not exercised: 0 runs → UNVERIFIED at runtime.

### 3.8 Lineage today (CODE-READ)

- `scripts/ci/exact-head-gate.mjs:1-5,21-43,64` accepts a PR only when the `ci-required` check run on the exact PR head SHA is COMPLETED success; it checks commit messages for skip tokens and never reads an artifact, image, digest or run output.
- A squash merge produces a new commit on main whose tree is merged onto a newer base; the PR-head check run does not describe that commit.
- `Deploy to AWS` re-runs the reusable CI suite on the dispatch ref (`deploy-aws.yml:127-136`), so the dispatched commit gets a test gate in that run; then the deploy job rebuilds. Nothing records that the tested build and the deployed build are the same bytes.
- `Deploy Demo test environment` has no test gate in the run.
- No workflow compares a deployed image digest, S3 object version/hash or `build-id.json` to a tested build; the only post-deploy checks are the smoke script (`scripts/cicd-post-deploy-smoke.sh`) and the App Runner wait.

---

## 4. What exists to extend (org-wide)

### 4.1 Workspace CI library (`mshall/kiorly-workspace`)

- The STEER names branch `ci/reusable-library`. At 17:45Z the branch is **not on the remote** (`git ls-remote` shows no `refs/heads/ci/reusable-library`; GitHub branches API = 404). It was merged by PR 410 (`ci(library): reusable actions, gitleaks workflow and repo template for the fast pipeline`, head `ci/reusable-library`, MERGED 2026-12-20T19:26:13Z) and the library now lives on `main` (`ceec90aa`, 26 Dec 2026 17:21Z).
- Library inventory (`origin/main`, `.github/CI_LIBRARY.md` + `.github/actions/*`): `setup-node-cached`, `playwright-cache`, `changes`, `aggregate`, `flags-default-enabled`, `naming-gate`, `prisma-pin`, `dup-watch`, `libs-skew`, `docker-image-cache`, `ci-baseline`; reusable workflows include `kiorly-gitleaks.yml`, `kiorly-security-scan.yml`, `kx-test-release.yml`, `live-release.yml`, `commerce-kernel-release.yml`.
- **No build-artifact primitive exists.** `setup-node-cached` caches npm and optionally `node_modules` keyed by lockfile digest (no build output); `docker-image-cache` caches the Postgres service image tarball; the repo template says "one cached setup, build once" but means a single test job (`_templates/kiorly-repo-template/.github/workflows/ci.yml:31-49`), with no artifact handoff. Uploads in workspace workflows (6 uses) are e2e logs/perf and SARIF reports; downloads = 0.
- `kx-test-release.yml` and `live-release.yml` are deployment/release wrappers around images built and pushed by the calling repo; they take image tags as inputs (`--tag`, `previous_artifact`) — a promotion seam already exists at the release layer, but nothing in the library ties a tag to a tested build or a digest.

### 4.2 Marketplace `provider-build` — the one build-once → test-many pattern

Marketplace `main` `cb81e16`, `.github/actions/provider-build/action.yml` + `.github/workflows/ci.yml`:
- The pinned provider-services commit (`apps/api/test-two-service/provider.ref`) is cloned and built **once** per ref by `two-service-prepare` (`ci.yml:330-341`), then the whole directory (sources, node_modules, built libs, dist) is saved to the Actions cache under key `two-service-provider-built-${runner.os}-${sha}`.
- The 10 `two-service-shard` jobs restore it with `actions/cache/restore` and **`fail-on-cache-miss: true`** (`ci.yml:375-383`); `cross-browser.yml:41` uses the same action. Only the prepare job builds.
- Caveat: it is an Actions cache (immutable key includes the provider commit; a race can still build twice on the first use). A cache is never release evidence (the 23 Dec baseline says the same: `deepseek-ah-v-velocity-baseline-2026-12-23.md` §5.1).
- PRIOR-MEASURED hit rate for this cache: 90.5% on PRs (prepare 3/9 hit, shard restores 55/55; hit 0.10–0.15 min vs miss 2.42–3.48 min), `deepseek-ah-v-velocity-baseline-2026-12-23.md` §5.1 (23 Dec 2026). Not re-measured here.

### 4.3 Backend-components release — the one real artifact handoff

`mshall/kiorly-backend-components` `main` `91a64cd`: `release-platform-artifact.yml` and `release-schema-source.yml` (both only in this repo):
- `build` job builds and packs the tarball, writes `sha256` + provenance + file list, then `actions/upload-artifact` `platform-artifact` (path `assets/`, retention 30 days, l.106-107).
- `publish` job `needs: build`, `actions/download-artifact` `platform-artifact` (l.118-119), then step **"Digest still matches"**: `cd assets && sha256sum -c "$TGZ.sha256"` (l.120-122) before publishing.
- This is the only build-output upload→download chain found in the five repos scanned, and the only existing template for "handoff with checksum verification". It publishes a library artifact (GitHub Release), not an app deployment.

### 4.4 Sibling artifact / build scan (grep over `.github/**` at each HEAD)

| Repo @ ref | `upload-artifact` uses | `download-artifact` uses | Build-output handoffs | Notes |
|---|---|---|---|---|
| clinic `5e112c9ad` | 5 | 3 | 0 | reports + deploy logs only |
| marketplace `cb81e16` | 10 | 1 | 0 | phase-c selection, two-service logs, playwright traces, lighthouse, contract report, SARIF; download = `two-service-fallback-*` logs |
| provider-services `2d21d97` | 3 | 0 | 0 | reports/traces/SARIF |
| backend-components `91a64cd` | 2 | 2 | 2 | `platform-artifact`, `schema-source-artifact` (build → publish, checksum verified) |
| workspace `ceec90aa` | 6 | 0 | 0 | e2e logs/perf, SARIF |
| marketplace `provider-build` | – | – | cache-only build-once for tests | §4.2 |

Marketplace and provider-services deploy workflows also rebuild images in the deploy run (`deploy-kx-test*.yml` build-push-action; `deploy.yml`/`release.yml` docker buildx by `github.sha`), same pattern as Clinic; their details belong to workstreams K/B, not audited here.

### 4.5 Phase C shadow-comparison ledger — measures selection, not artifacts

Marketplace branch `phase-c-ledger` at `71edbaba` (26 Dec 13:26:51Z): **47 JSONL events** = 25 `selection`, 18 `comparison`, 3 `skip`, 1 `shadow_requested`; 25 selections, 20 narrowed, 20 sampled; first event `2026-12-25T18:49:57Z`, last `2026-12-26T13:26:08Z`. Event keys: `selected`, `selected_groups`, `skipped_groups`, `full_run`, `head_sha`, `merge_sha`, `narrowed`, `sampled`, `classes`, `missed_candidates`, `false_positive_candidates`, … — **no artifact, build, image or digest field**; `full_run` is a full CI run, not a deployment record. Phase C is therefore an input for test-selection decisions only and cannot answer "was the deployed artifact the tested one". If artifact lineage is to be measured over time, add a separate deploy record (section 6.6) rather than overloading this ledger; W495 owns that schema.

### 4.6 `exact-head-gate.mjs` — what it proves

It is a local pre-merge gate: reads the PR, its head SHA, the head's check-runs and commit messages; OK only when `ci-required` on the exact head SHA is COMPLETED success and no commit carries a skip token; prints the `--match-head-commit` to use. It proves the PR head tree passed on GitHub's CI at that SHA; it does not bind the later squash-merge commit, the later deploy dispatch or any artifact digest.

---

## 5. Gap register

| ID | Gap | Evidence | Impact / status |
|---|---|---|---|
| WSF-1 | No build output is uploaded or downloaded in Clinic; all 5 uploads are reports/logs, all 3 downloads are logs | §2, evidence JSON | **IMPLEMENTED = no**; deploy-same-artifact absent |
| WSF-2 | Full/api `Deploy to AWS` rebuilds API + seed Docker images (~5.0 min, n=3) and web (~0.72 min, n=2 full) after CI already built API+web | §3.4 | Reliability: tested bytes ≠ deployed bytes; throughput: 38–42% of deploy job |
| WSF-3 | `Deploy Demo test environment` has no test job and rebuilds every run | §3.5 | Reliability gap; 12.88 min P50 × 16 success in sample |
| WSF-4 | PR web app is built in both `PR synth and build` and `CI test` e2e on the same head for 305/451 heads | §3.2 | Duplicate build work on PRs; nothing shared |
| WSF-5 | `deploy.yml` / `release.yml` never ran; both rebuild, no tests; `release.yml` tag vs `github.sha` mismatch | §3.7 | Dormant/UNVERIFIED path; latent provenance bug |
| WSF-6 | Green check bound to PR head SHA; squash merge → new commit; Demo deploys without tests; no digest verification anywhere | §3.8, §4.6 | Deploy-same-artifact cannot be asserted today |
| WSF-7 | Workspace CI library has no build-artifact handoff primitive; only node_modules/Postgres caches | §4.1 | Extension point: add one reusable `build-artifact` / `deploy-digest` pattern |
| WSF-8 | Per-job repeated bootstrap: `ci-test-db` + Postgres start 6.19 runner-min per full-suite run (n=7) over 7 jobs | §3.3 | "generate once, test many" candidate; small |
| WSF-9 | Production web bundle embeds private Health Twin engine + Twinlit visuals; repo is public | `scripts/build-web.sh:1-5,20-35`; CODE-READ | Production web dist must never become a GitHub artifact/cache → API image (private ECR) is the first safe artifact |
| WSF-10 | Phase C ledger has no artifact/digest field; cannot measure deployed==tested | §4.5 | Additive deploy-record proposal only |
| WSF-11 | Last 3 sampled `Deploy to AWS` runs failed in the launch block before a deploy step; 7d has no successful scoped deploy | §3.1, §3.4 | The measured deploy timings come from 17–24 Dec runs; re-measure after any change |

---

## 6. Design: build once, test many, deploy the same artifact (PROPOSED, NOT BUILT)

Everything in this section is a **proposal**. No file below was edited. Numbers tagged ESTIMATE are arithmetic on the MEASURED inputs above and need a benchmark before being promised.

### 6.1 Invariants

1. One build per commit: a single job produces each deployable artifact for a workflow run; tests and the deploy job consume that output.
2. Content-addressed identity: containers by `sha256` digest (immutable), files by SHA-256 + a build manifest. Mutable tags are never the identity.
3. Test what is deployed: e2e/contract jobs consume the artifact they can (web bundle), and a post-deploy assertion compares the running App Runner `ImageIdentifier` and Lambda `Code.ImageUri` with the manifest digest.
4. Deploy by digest, not by rebuild: the CDK stack receives the digest; the current in-deploy `DockerImageAsset` build remains the fallback path when the digest context is absent.
5. No gate weakened: `ci-required`, `exact-head-gate`, launch guard and all existing tests stay as they are; new checks are additive; any CI/deploy-policy change is risk 3 with two distinct reviewers.
6. Zero new paid service/plan/runner: only GitHub-hosted standard runners and the existing AWS account/ECR (`AWS_DEPLOY_ROLE_ARN` role family); private packages stay out of public artifacts.
7. Caches are never release evidence: Actions cache is fine for test acceleration only (as in Marketplace `provider-build`); deployable artifacts come from an explicit build job with a digest + manifest + provenance attestation.
8. Rollback is the old path: omitting the new context falls back to today's asset build; no data migration, no flag change.

### 6.2 Options

| Option | What | MEASURED inputs | ESTIMATE of gain | Cost / risk | Verdict |
|---|---|---|---|---|---|
| **F-A. Digest-built API + seed image in the deploy run** | New `build_images` job in `deploy-aws.yml` (parallel with `ci_test`), pushes API and seed images by digest to a private ECR repository, emits manifest; `deploy` job passes digests via CDK context; post-deploy verifies App Runner/Lambda image identifiers; fallback = current asset build | Docker image builds inside deploy step 4.95–5.13 min (n=3); deploy job P50 12.78 full / 10.92 api (n=6 each); CI wall P50 11.0 (n=7) | Up to ~5 min shorter wall per full/api deploy because the build leaves the serial deploy step and overlaps `ci_test`, plus no duplicate API compile; benchmark cold/warm before promising | Risk 3 (deploy path); new ECR repo/lifecycle + role check; ~50–100 lines workflow/stack plus tests; no gate change | **Recommended first** |
| **F-B. Production web bundle via private S3** | `build` job builds `scripts/build-web.sh` once with OIDC, writes `web-dist.tar.gz` + sha256 to a private S3 prefix; e2e downloads it to test the exact production bundle; deploy job downloads + verifies checksum and syncs without rebuilding | Web build 0.72 min in deploy job (n=2 full runs); e2e build step 1.63 min P50 (n=7) includes API+web | ~0.7 min per full deploy moved out of the serial deploy step; e2e tests the real bundle | Private bucket/prefix + lifecycle; public-repo artifacts never carry the bundle (`build-web.sh:1-5`) | Second |
| **F-C. Cross-run promotion** | One candidate build per main commit (trusted push/dispatch); `Deploy to AWS` verifies green commit + provenance attestation and deploys the saved digests without re-running the whole suite/build | The reusable CI suite is re-run inside every deploy run: 12 serial successes 17.52–25.67 min; CI sample P50 36.9 runner-min per full run (n=7) | ~37 runner-min and ~11 min wall per deploy run removed (composition of the two MEASURED inputs); largest lever | Needs policy decisions: main `[skip ci]` convention means no post-merge CI run today; PR head ≠ squash commit; which commits are promotable; risk 3 + founder gate | Later, design after F-A measurement |
| **F-D. Cache the test-side generated inputs** | Restore generated Prisma client + `field-visit` dist from an exact-key cache (schema/lockfile/source key) in `ci-test-db`; optionally a `clinic-build` composite like `provider-build` | `ci-test-db` 0.55 min P50 × 7 jobs = 3.89 runner-min/run (n=7 runs, 49 invocations) — the generate/build slice is not isolated by the step API, so only the total is MEASURED | < 3.9 runner-min per full-suite run, likely less (ESTIMATE, needs sub-step timing) | Caches are not release evidence; adds a key to maintain; does not address deploy lineage | Optional, not first |

### 6.3 Recommended F-A in detail

**New job `build_images` in `deploy-aws.yml`** (runs when `scope` ∈ {api, full}; same `workflow_dispatch` run, before/independent of `deploy`):
- Needs: `changes`; runs-on `ubuntu-24.04`; permissions `contents: read`, `id-token: write`; concurrency stays in the existing `deploy-aws` group; timeout ~30 min.
- Steps: checkout → configure AWS credentials (OIDC, existing `AWS_DEPLOY_ROLE_ARN`) → login to ECR → `docker/setup-buildx-action` → `docker/build-push-action` (pinned SHA) for `apps/api/Dockerfile` with `platforms: linux/amd64`, `push: true`, `push-by-digest: true`, `provenance: mode=max`, `sbom: true`, output digest; then `Dockerfile.seed` the same way; GHA layer cache scopes `kiorly-api-image` / `kiorly-seed-image` (already used by the CDK asset config, `stack.ts:353-354` and `294-295`, and visible in the synth log). Write `build-manifest-<sha>.json`, upload as a small artifact (retention 7 days) and job summary.
- ECR: a dedicated private repository with immutable tags and a lifecycle policy (same AWS account/region `eu-central-1`; no new paid plan). `AWS_DEPLOY_ROLE_ARN` role needs ECR push permission for that repo — explicit least-privilege check in the implementation PR, not assumed here. Alternative considered: push to the CDK bootstrap assets repo and reuse its repo URI — avoids a new repo but couples to bootstrap asset naming; assess in the implementation. A tag-based ECR push with `sha-<commit>` is NOT sufficient; the manifest must carry the digest returned by the registry, and deploy must reference the digest.
- The role is the same OIDC role the deploy job already assumes (`deploy-aws.yml:214-218`), not a new secret or account.

**Stack change (minimal, additive):** accept optional CDK context `apiImageDigest` / `seedImageDigest` (and repo URI/name if not fixed):
- `infra/src/kiorly-clinics-management-stack.ts` `ApiImage` block (l.345-357) and `AppRunner` `imageIdentifier: imageAsset.imageUri` (l.452): when context is present, use the ECR repository + digest instead of the `DockerImageAsset`; when absent, current code path unchanged (rollback switch).
- Seed lambda `DbSeedFn` uses `lambda.DockerImageCode.fromImageAsset(...)` at l.286; add the digest variant there when `seedImageDigest` is present.
- `scripts/cicd-deploy.sh`: accept env `API_IMAGE_DIGEST`/`SEED_IMAGE_DIGEST` and forward as `-c apiImageDigest=… -c seedImageDigest=…` on both `npx cdk synth` and `npx cdk deploy` (l.89, 103, 107), keep everything else (web build for full, S3 restore for api, seed, smoke) untouched.
- `deploy-aws.yml` `deploy` job: `needs: [changes, ci_test, ci_web, build_images]`; pass digests from the build job outputs; keep the existing `post_deploy_diagnostics` and `cursor_investigate_deploy` unchanged.
- Post-deploy verification (new step in `deploy` job after the deploy step): read the manifest artifact, call `aws apprunner describe-service --query 'Service.SourceConfiguration.ImageRepository.ImageIdentifier'` and `aws lambda get-function --query 'Configuration.Code.ImageUri'` for the seed function, and fail unless they equal the build's digest/URI. Append the result to the manifest artifact (`deployed_api_image_id`, `deployed_seed_image_id`, `matches: true`) and job summary. This is the "VERIFIED same artifact" evidence, not a log line alone.

**Manifest (proposal, JSON, public-safe — no private bundle content):**
```json
{
  "schema": "kiorly.clinic.build-manifest/v1",
  "repo": "mshall/kiorly-clinic",
  "commit": "<github.sha>",
  "ref": "<github.ref>",
  "workflow_run_id": 0,
  "workflow_run_attempt": 1,
  "built_at": "<iso-8601>",
  "builder": "github-actions",
  "api_image": { "repository": "<ecr repo uri>", "digest": "sha256:<64 hex>", "dockerfile_sha256": "<sha256>" },
  "seed_image": { "repository": "<ecr repo uri>", "digest": "sha256:<64 hex>", "dockerfile_sha256": "<sha256>" },
  "lockfile_sha256": "<sha256>",
  "web_bundle": null
}
```
Upload with `actions/upload-artifact` (small, 7-day retention). Downloaded only inside the same run; no long-term public retention.

**What tests consume in F-A:** no test today runs the container image; API integration/unit tests run TS sources via `tsx`, e2e runs `npm run build` of source. F-A therefore builds the image earlier but does not by itself make a test consume it; the additive piece is a **`deliverable_smoke` job** (or a step in `build_images` after push): pull `repo@sha256:digest`, start it against a scratch Postgres service (same image cache action) with CI-only env, wait for `/api/v1/health/live` + `/health/ready` (or at least the boot/migration path), and fail the run if the image cannot boot. Phase 2 can run a small contract test set against the container. This is PLANNED, needs its own risk review; acceptance for F-A can ship the digest check first and add the boot smoke in the same PR or a follow-up.

**Rollback:** (1) runtime switch: do not pass the digest context → `DockerImageAsset` path as today; (2) code rollback: revert the workflow/stack commit (no migration, no flag, no data change).

**Acceptance tests for the implementation PR (PLANNED):**
1. Cold-cache and warm-cache run: same digest in manifest, App Runner `ImageIdentifier` and Lambda `Code.ImageUri`; post-deploy check passes; log shows no Docker build inside the deploy step.
2. Wrong-digest negative: mutate the digest in the manifest → post-deploy check fails; deploy job is never reached with a mismatched digest (fail closed before `cdk deploy`).
3. Fallback run without the context → old asset build path still works (rollback proof).
4. Benchmark (separate, MEASURED): wall time and runner minutes for ≥5 full and ≥5 api deploys before/after in the same queue conditions; record p50/p95, sample size and window in `_docs/ci-speed/` as the STEER requires.
5. No secrets/private content in logs or artifacts; ECR repo is private; images have provenance/SBOM; tags immutable.
6. Existing gates unchanged: CI test job names, `ci-required`, `exact-head-gate`, launch guard, seed/smoke steps. Risk-3 review recorded by two distinct reviewers.

### 6.4 F-B outline (second)

- Build the production SPA once with `scripts/build-web.sh` (needs `HEALTH_TWIN=1` + OIDC S3 read of the private package bucket; the build output prints nothing about the package; the repo is public).
- Store `web-dist.tar.gz` + `web-dist.sha256` under a private S3 prefix with short lifecycle (do not use `actions/upload-artifact` / `actions/cache`: `build-web.sh:1-5` says the private package never enters git, cache or an artifact; compiled dist embeds it).
- `ci_test` e2e and `deploy` download from the private prefix with OIDC, verify SHA-256, then run Playwright against that exact bundle / `aws s3 sync` it. `webBuildId` stays `github.sha`.
- Acceptance: SPA served from S3 has the same archive SHA-256 as the manifest; e2e run used the downloaded bundle; rollback = build in deploy job as today.

### 6.5 F-C outline (later)

- Trigger a trusted build on main/release ref (not PR) producing the same manifest + images (F-A extension), and store it under a commit-addressed prefix.
- A deploy dispatch accepts `ref`/`commit` and requires: (a) a successful complete `ci-required`/full run on that exact commit (new check, additive to `exact-head-gate`), (b) a provenance attestation whose subject digest equals the manifest digest and whose source commit equals the requested commit, (c) the same manifest schema.
- Then `Deploy to AWS` can skip its in-run duplicate CI suite and rebuild; rollback remains F-A digest deploy + old asset build.
- Policy questions for the coordinator/founder: the `[skip ci]` squash convention currently means the merge commit on main has no CI run; whether a release candidate may be built by a workflow on main; which branches may be deployed; how long candidates live. This option is the only one that removes the whole in-run CI duplication; it is bigger than F-A and should follow its measurement.

### 6.6 Measurement hook (proposal, not built)

Add a small deploy-lineage record (artifact JSON, 90-day retention, or an additive ledger in a new file — do not change the Marketplace Phase C schema without W495): `{commit, run_id, image_digest, seed_image_digest, manifest_sha256, deployed_image_identifier, matches, recorded_at}`. Then the founder table's "Status / Evidence" can state a MEASURED match rate over an explicit window instead of "artifacts reused: yes/no".

---

## 7. Evidence register and reproduction

- **File:** `_docs/ci-speed/V222_WORKSTREAM_F_BUILD_ONCE_EVIDENCE_2026-12-27.evidence.json` (all counts, samples, run IDs and phase values above).
- **Run IDs:** CI test sample — 51979388639, 51976971645, 51976845114, 51969808042, 51969717277, 51966917387, 51964829346 (full-suite successes), 51964321284 (docs-only), plus 6 cancelled/partial; Deploy to AWS sample — 25 IDs from 49959983760 (2026-12-17T02:31Z) to 51550813849 (2026-12-24T08:59Z); deploy logs parsed — 50396697426, 50242476030, 50091113400; PR synth log — 51960620802; Demo sample — 19 IDs from 50499305781 to 51944071822.
- **Commands used (read-only):**
  - `gh api repos/mshall/kiorly-clinic/actions/workflows`
  - `gh api 'repos/mshall/kiorly-clinic/actions/workflows/{id}/runs?created=2026-12-19T17:45:00Z..2026-12-26T17:45:00Z&per_page=100&page=N'`
  - `gh api repos/mshall/kiorly-clinic/actions/runs/{id}/jobs?per_page=100`
  - `gh api repos/mshall/kiorly-clinic/actions/runs/{id}/logs` (zip, grep of timestamps)
  - `gh api repos/mshall/kiorly-marketplace/contents/ledger.jsonl?ref=phase-c-ledger`
  - `gh api repos/mshall/kiorly-workspace/branches/ci%2Freusable-library` (404), `gh pr view 410 -R mshall/kiorly-workspace`
  - `git show origin/main:<file>` + `grep -n` for the CODE-READ lines cited.
- **Claims:** `scripts/claims-check.sh` reports OVERLAP only with kimi's broad `_docs` row; the two new files are additive under `_docs/ci-speed/` (docs-only allowlisted) and no kimi file is touched. Disclosed in the claim row.
- **What was not done:** no workflow, script, gate, selector, infra, flag or environment edit; no build, test run, deploy, rollback or benchmark was executed; no private repository read.

---

## 8. Next steps (all PLANNED; none started)

1. Coordinator/lead: schedule F-A implementation as a risk-3 PR with two distinct reviewers; budget a cold/warm benchmark run on `Deploy to AWS` (only at a granted deploy window; no deploy in this task).
2. Implementation PR (future): `deploy-aws.yml` `build_images` + manifest + digest verification; `stack.ts` optional digest context; `scripts/cicd-deploy.sh` context pass-through; tests from §6.3; update this doc's status labels from PROPOSED to BUILT/MEASURED/VERIFIED with the benchmark numbers and window.
3. Decide whether F-B (private S3 web handoff) or the `deliverable_smoke` boot test comes next; both are additive; F-C waits for coordinator/founder policy on post-merge builds and main `[skip ci]`.
4. WSF-8 (cache generated Prisma client/field-visit dist) can be benchmarked independently by the sharding/benchmark lane; do not treat cache as release evidence.
5. No CI policy/selector change is part of this audit; if any follow-up touches selectors or gates it inherits risk-3 review and must not weaken `ci-required`, `exact-head-gate` or the launch guard.

*End of document.*
