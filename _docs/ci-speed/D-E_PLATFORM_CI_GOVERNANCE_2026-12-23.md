# D-E platform CI governance, queue policy and self-hosted runner evaluation (23 Dec 2026)

**Status:** DESIGN + MEASURED baseline. Docs only. No workflow, required check, runner, secret, billing setting or production access was changed or requested. Founder directive: `FOUNDER_DIRECTIVE_2026-12-23_D-B_to_D-H.md` section D-E.
**Extends, does not duplicate:** `D-E_BASELINE_PRE_W46_2026-12-23.md` (numbers, commit `4cf96b69`), `AH-V9_CI_BUDGETS` (report-only budgets), `AH-V5` (capacity model), `DECISION_12_OPTION_E` (selective execution phases A to D), `CI_SPEED_LOG`, `tools/ci-metrics`, `tools/impact`. W46 owns shall-control-center and health-twin workflow fixes (separate trust boundary).
**Evidence labels:** MEASURED, ESTIMATE, MODEL, CODE-READ (workflow files read at `main` on 23 Dec), UNVERIFIED (GitHub docs recalled, not testable here).

## 0. Summary

| # | Finding | Evidence |
|---|---|---|
| 1 | Marketplace alone is about 88% of runner minutes (about 13,600 of about 15,400 min/day) and one marketplace PR run can fill the account's 20 concurrent job cap. | ESTIMATE + AH-V5 MEASURED peak 19 to 20 |
| 2 | Queue, not execution, is the tail: marketplace job queue P95 2164 s, backend-components 777 s, Clinic 702 s, ui-components 503 s (target 60 to 120 s). | MEASURED (baseline) |
| 3 | 40% of marketplace runs in 7 days were superseded and cancelled (264 of 667). Cancel-in-progress works, but runs are cancelled after burning minutes. | MEASURED |
| 4 | Provider-services failed 84% of runs, Control Center `ci` 89% of main runs: red runs are the largest avoidable load. | MEASURED |
| 5 | Native FIFO or priority semaphores do not exist on GitHub Free; a repo-wide `concurrency` group on shards would drop pending runs and break required checks. Demand shaping is the only safe lever. | CODE-READ + UNVERIFIED docs |
| 6 | Self-hosted runners: **do not** on the founder's MacBook, **do not** on any machine that can see secrets, infra or personal data, **do not** attach to `pull_request` events of public repos. A personal account has no shared runner pool, so a pool would be per repo. Defer; revisit only after demand reduction and with a founder decision. | design |
| 7 | Nine `deploy-kx-test*.yml` files call `kx-test-release.yml@main` (mutable), against the independently pinnable rule. | CODE-READ |
| 8 | Seven repos run their weekly security scan at the same minute (Monday 03:23 UTC), plus workspace. Staggering costs nothing and removes a self-inflicted burst. | CODE-READ |

## 1. Measurement baseline and targets

Baseline numbers live in `D-E_BASELINE_PRE_W46_2026-12-23.md` and its `.evidence.jsonl` (window 2026-12-16T13:29Z to 2026-12-23T13:29Z). Not repeated here. What the baseline cannot yet provide (collector gaps, all report-only fixes in `tools/ci-metrics`):

| Measure | Status | Fix (follow-up PR 1) |
|---|---|---|
| Runner minutes per run and per day | ESTIMATE only | sum `completed_at - started_at` of jobs already fetched for the queue sample |
| Cost per validated PR | not computable | count merged PRs per window (already used by `merge_flow` for one day) and divide minutes by merged PRs; report minutes, never money (public repos) |
| Cache hit rate | NOT MEASURED | classify the `Restore cache`/`setup-node` step of each job by duration and conclusion from the jobs API steps array (no logs read); calibrate on one hit and one miss |
| Redundant runs | MEASURED (`superseded_cancel`) | add duplicate-trigger count (same SHA, same workflow, two events) and wasted minutes of cancelled runs |
| Deploy lead time | ESTIMATE | pair each `workflow_run` deploy with its triggering main SHA: merge time to deploy completion |
| Flake rate | proxy only | keep `flaky_suspect`; rate stays proxy until rerun evidence (AH-V10 rule) |

### 1.1 Categories, targets and regression thresholds

Targets are the stricter of Decision 12 and `ADDENDUM_01` where it applies; the committed floor is the Decision 12 number. Regression thresholds extend the AH-V9 rule (report-only, never a merge block, budgets never auto-loosen) and are checked by the same daily review (no second scheduler).

| Category | Repos | Baseline PR P50 / P95 (min) | Target PR P95 | Regression alert (all report-only) |
|---|---|---|---|---|
| A heavy two-service | marketplace, provider-services | 35.0 / 143.6, 16.0 / 31.5 | high-risk 15, medium 10, normal 8 (after classifier Phase D); interim 20 | P50 > baseline x 1.10 and +1 min, or P95 > baseline x 1.25, 3 of last 5 runs |
| B sharded monolith | clinic | 21.7 / 31.4 | 15 | same |
| C vertical products | account, pharmacy, lab, radiology, dental, migration-hub, patient-identity, business-mobile | 1.5 to 10.2 / 7.8 to 18.8 | 12 (existing 5 to 10 min P50 stays) | same |
| D libraries and contracts | ui-components, backend-components, contracts, pay-contract, health-twin | 0.9 to 5.3 / 8.2 to 17.6 | 5 | same, floor 1 min |
| E workspace and tooling | workspace (`architecture`) | 1.4 / 8.4 | 5 | same |

Cross-category (daily review fails the report, not the PR):
- Job queue P95 over 120 s on main or merge-ready PRs for 3 consecutive days (the AH-V5 capacity-extension trigger); target runner queue 60 s.
- Superseded-run share over 25% of runs in 7 days; failure rate of a primary workflow over 25% in 7 days.
- Cache hit rate under 90% for eligible jobs (Addendum), cold and warm reported separately.
- Flake proxy over 0.5% of primary runs; unnecessary workflow execution over 5%.
- Deploy lead time (merge to TEST deploy done) per repo, tracked, target set after the first measured week.

## 2. Queue problem: demand versus the Free limit

**Limit.** GitHub Free: 20 concurrent jobs per account, no larger runners, merge queue not offered to user-owned repos (UNVERIFIED, docs recalled; the observed peak of 19 to 20 running jobs in AH-V5 matches). All repos are under the one personal account `mshall`, so the cap is shared across all of them (MEASURED visibility).

**Demand (ESTIMATE, Little's law on the 7 day baseline; failed runs count, cancelled partial runs do not, so it is understated):**

| Group | runs/day | runner-min/day | average concurrent jobs if spread over 24 h | heavy jobs per run |
|---|--:|--:|--:|---|
| marketplace | about 95 | about 13,600 | about 9.4 | 20 shards (10 `api-integration` + 10 `two-service`), 34 jobs total |
| provider-services | about 24 | about 780 | about 0.5 | 1 `integration` job, 11 jobs |
| clinic | about 21 | about 450 | about 0.3 | 4 integration + e2e + money shards, 7 jobs |
| five verticals | about 33 | about 370 | about 0.3 | 1 to 4 jobs |
| libraries, workspace, contracts | about 130 | about 150 | about 0.1 | under 10 jobs |
| total | about 300 | about 15,400 | about 10.7 (54% of 20) | |

Work is not spread over 24 h. If agents work about 12 hours a day the average doubles to about 21, above the cap; that matches the measured marketplace pickup waits of 4 to 32 minutes on main and the 2164 s queue P95 (MODEL, assumption stated). Two marketplace runs at once demand about 40 slots for 20. AH-V5 modeled saturation near 17 agents at 1 run per hour, or 8 to 9 agents at 2 runs per hour (MODEL).

**Why not a native semaphore.** A `concurrency` group on a job allows one running and one pending; a newer pending replaces the older pending, which is cancelled. Per repo that would cancel other PRs' shards and leave their required check missing (the aggregate would fail), so it would be a gate break, not a throttle. Priorities (Addendum section 7) are not supported natively either. Safe levers are those that shape demand without removing a check.

### 2.1 Recommended scheduling policy (none removes a gate)

| # | Policy | Effect | Gate impact |
|---|---|---|---|
| P1 | Keep per-PR cancel-in-progress; never cancel `main` or deploy/apply/migration runs (current class A/B comment in marketplace `ci.yml`). Add the missing groups (section 5). | already cancels 264 runs; fixes gaps | none |
| P2 | Cheap-first ordering: heavy shards `needs` the static/unit job (marketplace `api-integration` already waits for `static`); extend to `two-service-prepare`, Clinic shards, provider `integration`. A red static job then never launches 20 shards. | removes shard cost of reds (provider 84% red, marketplace 21%) | none: heavy jobs still run on green |
| P3 | `strategy.max-parallel` on the two 10-shard matrices (try 6 and 6, benchmark 4 to 10 on a branch). A single run then peaks near 12 jobs instead of 20, so a second run or another repo is not starved. Wall time rises only if shards were not already queued. | caps one run's footprint | none: same shards, same names; benchmark first |
| P4 | Skip heavy suites for draft PRs (`github.event.pull_request.draft == false`) and run them on `ready_for_review` or the first non-draft push. The aggregate must fail when a heavy job is skipped on a non-draft PR (skip only authorised by the classifier or the draft state). | agents' WIP pushes stop launching 20 shards | changes required check semantics: **needs coordinator OK**; implement only in the aggregate action with a self-test |
| P5 | Operational serialization (no merge queue available): the coordinator merges in a documented order and a PR is rebased and re-verified once, after the predecessor lands (the existing merge-queue-equivalent rule). Heavy-run limit stays at 2, now measured by the daily `kind:concurrency` sample (`collect.mjs --sample-concurrency`). | stops re-run storms after each merge | none |
| P6 | Impact classifier Phase B to D (`tools/impact`, shadow, `MISSED 0` on seeded replay): unaffected PRs take the cheap path, unknown means full. Enforcement only through `ci-required` after the Phase C comparison (7 days and 30 PRs). | removes unaffected shards on PRs | governed by Decision 12; no change here |
| P7 | Stagger scheduled work: the weekly `security-scan.yml` (Monday 03:23 UTC in clinic, marketplace, pharmacy, lab, radiology, dental, workspace) and `kiorly-gitleaks` move to distinct minutes 10 min apart; keep each scan and its content identical. | removes an 8 job burst | none; the schedule never shrinks |
| P8 | Fix the red tail before adding capacity: provider `no-copies` (84%), workspace nightly `e2e` (8 of 8 failed), Control Center test failures (W46 finding). | removes a large share of wasted minutes | none; fixes tests, never relaxes them |
| P9 | Collapse duplicate workflows on the same event where a measured duplicate exists (Clinic `CI test` and `PR synth and build` both run per PR: 147 and 121 runs); verify no coverage overlap first. | saves the cost of one of the two workflows per PR (`PR synth and build` P50 20.1 min wall) | **needs owner review**: the two run different checks until proven otherwise |

Never changed by any item: PR and main validation, vulnerability, secret, dependency and release scans, infra validation, tenant isolation, critical integration and E2E, migration safety, boundary enforcement, supply-chain verification. No fake green, no unconditional success.

## 3. Platform governance design (reusable, independently pinnable, no SPOF)

**Today (CODE-READ).** 15 of 18 repos use composite actions or workflows from `mshall/kiorly-workspace` (`actions/changes` 14 uses, `actions/aggregate` 12, `setup-node-cached` 6, `playwright-cache` 4, `kiorly-security-scan.yml` 6, `kiorly-gitleaks.yml` 2). Refs are full SHAs in three generations (`88d1e5c7`, `48179f42`, `5824d6a8`), so repos already adopt on their own schedule. Exception: ten refs to `kx-test-release.yml@main` (mutable).

**Rules for the platform (binding on follow-ups):**
1. **Pin by full SHA with a semver tag beside it** in a comment; `@main` or a branch is not allowed in a required or deploy path. A repo bumps the pin by its own small PR; a library change never forces a synchronized bump.
2. **No central runtime dependency beyond a pin.** A pinned SHA of a public repo keeps working while the repo exists; the residual SPOF is the repo's availability. Mitigation (design, not built): each repo may vendor the three small composites into `.github/actions/` with a checksum file and a drift check, switchable by one line, so a workspace outage or visibility change cannot stop product CI.
3. **Every reusable workflow has a self-test in its own repo** (`ci-library-selftest`, `impact-selftest`, `security-scan-selftest` exist) and a compat check that runs the new SHA against two consumer repos in shadow before the tag is published.
4. **Aggregate semantics:** `ci-required` passes when every selected mandatory job succeeded, fails when a mandatory job is missing, cancelled or failed; a skip passes only when the tested classifier or an explicit documented condition (docs-only, draft) authorises it. Names stay `ci-required`; per-repo extras only add.
5. **Independence:** no workflow triggers another repo's pipeline for a normal PR; contracts are consumed as versioned artifacts (Decision 12 section 4).
6. **Shall Control Center** keeps its own pins and its own runner or hosted choice; nothing in this document, the library or any runner is shared with it.
7. **Timeouts and stuck-job detection:** every job has `timeout-minutes` at 2x its P95 (round up); the daily review lists jobs that hit the limit and workflows with no timeouts (section 5 gaps).
8. **Reporting:** the daily review extends the existing `ci-series.jsonl` (duration, queue, reliability, minutes) and `ci-budget-check`; no new scheduler or service.

## 4. Self-hosted runner evaluation (written decision; no runner is installed)

### 4.1 Facts that drive the decision
- 15 of 18 repos are **public**; `kiorly-health-twin`, `premium-components` and `identity-ml-eval` are private (MEASURED `private` flag). On a public repo anyone can open a fork PR; GitHub's guidance is not to use self-hosted runners with public repos because PR code runs on your machine. Same-repo agent branches are also untrusted code (a prompt-injected or compromised agent can edit the workflow).
- A personal account has **no organisation runner groups**: a runner registers to one repository. A shared pool across 18 repos is not available (UNVERIFIED, docs recalled), which hurts utilization and failover and means up to 18 registrations to maintain. Creating an organisation is excluded by the standing constraint.
- Founder decision (23 Dec): the Kiorly repos stay public for now, so the public-repo rule above applies to every product repo; an Organization move is planned after launch and would change the runner-group and merge-queue facts below.
- Hosted public-repo minutes cost nothing today (ESTIMATE of load above is a concurrency problem, not a bill). Self-hosting trades zero money for money plus operations; the only benefit is more than 20 concurrent slots.
- Jobs are Linux (`ubuntu-latest`, 24.04, 15 on `ubuntu-24.04-arm`). No macOS or Windows job exists, so a Mac gives no capability advantage.

### 4.2 Options

| Option | Cost | Security | Reliability and failover | Utilization | Isolation / ephemerality | Maintenance | Verdict |
|---|---|---|---|---|---|---|---|
| A. Founder's MacBook Pro | no cash; battery, thermal, disk wear; the machine is busy while the founder works | **Worst**: runs untrusted PR code next to personal files, keychain, SSH keys, browser sessions, cloud credentials | sleeps, travels, offline; jobs queue for up to 24 h | idle most hours | none unless a VM per job; escape risk remains | high, personal | **Reject** (founder directive: never) |
| B. Future Mac mini, dedicated | hardware purchase (a financial commitment: founder approval), power, network | acceptable only if a dedicated user, no personal data, no cloud credentials, own VLAN or guest network, no access to LAN | single machine, home or office power and internet; no hot spare | bursty; low average | possible with a per-job VM (Tart or similar) re-created each job; Docker-in-VM for Postgres services | medium (OS and image updates, disk, monitoring) | **Not now**; at most trusted-event jobs (below) |
| C. Dedicated isolated Linux box or colo | monthly or hardware cost, founder approval | good if isolated like B plus hardened host, firewall egress allowlist | one machine; better uptime than B | bursty | per-job container or microVM, ephemeral | medium | **Not now**; same limits as B |
| D. Ephemeral cloud runners (JIT runners on short-lived VMs or containers) | pay per use; ESTIMATE depends on price and idle time; the order of magnitude is the 15,400 min/day above times a small per-minute rate (no quote obtained, not decided) | best: no persistence, no standing credentials, JIT registration per job, egress allowlist, no access to AWS accounts | autoscaling absorbs bursts; provider outage is a new failure mode | high (pay when running) | one VM per job, destroyed after | medium to high to build (controller, image, scale, cost guard) | **Preferred long-term option** if capacity becomes necessary; needs founder approval and a separate security review |
| E. Hybrid: hosted by default, self-hosted/ephemeral overflow with automatic fallback | as D, only for the overflow | as D, and hosted remains the trust baseline | a hosted `pick-runner` job (a few seconds) checks that a runner is online and idle and outputs the label, otherwise `ubuntu-24.04`; no job ever waits on a dead runner | only overflow minutes | as D | as D plus the probe | **Shape to use if and when D is approved** |

### 4.3 Recommendation
1. **Do now:** nothing self-hosted. Execute the demand-reduction policies P1 to P9 and the missing measures; they target the same queue.
2. **Trigger to reopen** (from AH-V5, re-measured daily): job queue P95 over 120 s on main or merge-ready PRs for 3 consecutive days after P2, P3, P4 and P8 have landed, or account peak at 20 for over 20% of working hours with at most 10 agents. By the 7 day baseline the queue part is currently exceeded for marketplace, backend-components, Clinic and ui-components, but the window includes the separation burst and the demand-reduction steps are not applied, so the trigger is **not yet a valid reason** to add capacity.
3. **If reopened:** pilot option E with option D on **one repo, non-production, non-secret jobs only**: unit and static jobs of a library repo, or `main`-only trusted shards, never `pull_request` from forks, never jobs with a deployment role. The runner holds no cloud credentials, no token beyond the job's `GITHUB_TOKEN` (read-only), egress allowlisted to GitHub, npm and the registry mirror, a per-job VM destroyed on exit. Pilot success criteria: queue P95 down, zero secrets reachable (tested with a canary), fallback exercised by killing the runner, cost per validated PR reported.
4. **Do NOT:** use the MacBook or any personal device; register a persistent runner on a public repo's `pull_request` workflows; share one runner between repos or between Shall Control Center and Kiorly; give any runner an AWS role, OIDC trust for deploys, `kx-test` or production network access, or secrets; run deploys or `tofu apply` on a self-hosted runner; make any required check depend on a self-hosted runner without the hosted fallback; create an organisation or a paid plan; buy hardware or services without founder approval.
5. **Trust boundary:** Shall Control Center and Kiorly runners, tokens and runner registrations stay separate. W46's Control Center changes are unaffected.
6. **Not implemented:** no runner, no registration token, no network or infrastructure access was created or requested by this work.

## 5. Coverage table (all applicable repos; gaps marked)

Source: workflow files at `main` on 23 Dec (CODE-READ; `.github/workflows` of each repo). `ci-required` is the check name by convention; branch protection is deferred by founder decision, so "required" means the aggregate exists, not that GitHub enforces it (UNVERIFIED). Jobs without `timeout-minutes`: `tools/ci-metrics/audit.mjs` over all workflow files at `main` (CODE-READ; supersedes an earlier text-count version of this column, corrected 23 Dec). Full list in `D-E_CI_METRICS_AND_RISK_REGISTER_2026-12-23.md` section 3.1. Cache: node/Playwright cache evident in workflow text; composites were not opened.

| Repo | Cat. | CI | `ci-required` aggregate | Change detection (`changes`) | Impact classifier | Caching | Concurrency / cancel PR | Jobs without `timeout-minutes` (audit) | Library adoption (workspace actions) | Release workflow | Scheduled security scan | Gaps |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| marketplace | A | yes (`ci.yml`, 11 workflows) | yes | yes | shadow only (workspace tool, not wired) | yes (`actions/cache`, npm) | 9 of 11 files, cancel on PR, never on main | 7 jobs of 17 in `ci.yml` | yes (changes, aggregate, security-scan, kx-test-release@main) | yes | yes Mon 03:23 | `cross-browser`, `drift` no group; `@main` pin; two-service not in `ci-required` (until green twice) |
| provider-services | A | yes | yes | yes | no | not evident | 2 of 3, cancel on PR | 0 | yes | no | gitleaks Mon 03:15 | no release workflow; 84% red (`no-copies`); `gitleaks.yml` no group; `@main` pin |
| clinic | B | yes (`ci-test.yml` sharded, `pr-synth-build.yml`) | yes (`CI test` aggregate) | yes | no | yes | 10 of 12, cancel always on `ci-test` | 1 (`deploy-aws` `changes`) | yes | yes | yes Mon 03:23 | `ci-test-reusable.yml` listed as failed run (3 of 3 runs, 0 s duration, cause not investigated); duplicate per-PR workflows (P9); main CI skipped by token |
| account | C | yes | yes | yes | no | npm cache | 5 of 6 | 0 | yes | yes | **no scheduled scan** | no scan workflow; `@main` pin |
| pharmacy | C | yes | yes | yes | no | npm cache | 6 of 7 | 0 | yes | yes | yes | `@main` pin |
| lab | C | yes | yes | yes | no | npm cache | 6 of 7 | 0 | yes | yes | yes | `@main` pin |
| radiology | C | yes (+`checkout-integrity`, `pay-compat`) | **no `ci-required`** (verify the required check name) | **no** | no | setup-node-cached | 5 of 5 | 2 (`csp`, `compat`) | yes | no | yes | no aggregate, no change detection; `@main` pin |
| dental | C | yes (same shape) | **no** | **no** | no | setup-node-cached | 5 of 5 | 2 (`csp`, `compat`) | yes | no | yes | same as radiology |
| migration-hub | C | yes | yes | yes | no | npm cache | 1 of 1 | 0 | yes | no | **no** | no scan, no release |
| patient-identity | C | yes | yes | yes | no | npm cache | 1 of 1 | 0 | yes | no | **no** | no scan, no release |
| business-mobile | C | yes | yes | yes | no | npm cache | 1 of 1 | 0 | yes | no | **no** | no scan, no mobile release workflow |
| ui-components | D | yes (+visual, release, dry-run) | yes | **no** | no | not evident | 1 of 5 | 0 | partial (local actions only) | yes | **no** | 4 workflows without group; no scan; no `changes` |
| backend-components | D | yes | yes | yes | no | not evident | 1 of 1 | 0 | yes | no | **no** | no release or scan workflow |
| contracts | D | yes (+publish) | yes | yes | no | npm cache | 1 of 2 (`publish` must never cancel) | 1 (`publish`) | yes | yes (`publish`) | **no** | no scan |
| pay-contract | D | yes | yes | yes | no | not evident | 2 of 2 | 0 | yes | no | yes | none found |
| health-twin (private) | D | yes | yes | yes | no | npm cache | 1 of 1 | 0 | yes | no | **no** | no scan (W46: no change needed) |
| workspace | E | yes (15 workflows) | no (architecture aggregate differs) | no | owns `tools/impact` | not evident | 11 of 15 | 1 (`public-sites-uptime`) | yes (self) | yes | yes + 4 more schedules | `public-sites-uptime` every 15 min (job gated off, still a run per tick); `e2e` nightly failing 8 of 8; no group on 4 workflows |
| shall-control-center | separate | yes (`ci`, `security`, `release`) | no | no | no | no | **0 of 3**, no cancel | **3** | no (own boundary) | yes | `security` workflow runs on push | 89% red on `main`; W46 PR #6 adds cancel and timeouts and groups Dependabot |
| premium-components, identity-ml-eval (private) | n/a | **no workflows found** | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | no CI; confirm intentional |

Dependabot: no `.github/dependabot.yml` found in the 17 Kiorly repos (HTTP 404, CODE-READ); Renovate config was not checked (UNVERIFIED). W46 adds grouped Dependabot to Control Center only.

## 6. Follow-up PRs (small, one owner each; none implemented here)

Touch-required-check column: **YES** means it changes a required check's name, set or skip semantics; tell the coordinator before implementing.

| # | PR | Repo | Owner | Risk | Required-check change |
|---|---|---|---|---|---|
| 1 | `ci-metrics`: minutes per run, merged PRs per window, cache step classifier, duplicate-trigger count, deploy lead-time pairing; D-E thresholds in the daily review | kiorly-workspace | CI-speed owner (DeepSeek daily review) | none (report-only) | no |
| 2 | Pin `kx-test-release.yml` to a SHA in 9 deploy workflows (account, dental, lab, marketplace x2, pharmacy, provider, radiology, workspace self-call) | each product repo, in the TEST deploy order | each repo owner; coordinator sequences (one deploy at a time) | medium: touches deploy path; TEST only | no |
| 3 | Stagger the 8 weekly scans (offsets of 10 min) | clinic, marketplace, pharmacy, lab, radiology, dental, workspace, provider gitleaks | each repo owner | low | no |
| 4 | `max-parallel` benchmark branch, then PR, for marketplace `api-integration` and `two-service` | kiorly-marketplace (HOLD: do not merge before the separation hold lifts) | marketplace CI owner | medium: changes wall time, not coverage | no (job names unchanged) |
| 5 | Draft-PR skip for heavy shards with aggregate enforcement and self-test (P4) | kiorly-workspace (`actions/aggregate`), then marketplace, clinic, provider | CI-speed owner | medium | **YES** |
| 6 | Add `concurrency` groups and `timeout-minutes` where missing: radiology, dental, ui-components, marketplace `cross-browser`/`drift`, workspace 4 workflows, provider `gitleaks`; never `cancel-in-progress` on release, publish, apply or deploy | listed repos | each repo owner | low | no |
| 7 | Add a `ci-required` aggregate and `changes` job to radiology and dental using the shared actions | kiorly-radiology, kiorly-dental | vertical owners | medium | **YES** (adds a required check) |
| 8 | Red-run reduction: provider `no-copies`, workspace nightly `e2e` | provider-services, workspace | owners named in `CI_SPEED_LOG` | low to medium | no (fixes tests, no relaxation) |
| 9 | Scheduled scan workflow for repos without one (account, ui-components, backend-components, contracts, migration-hub, patient-identity, business-mobile, health-twin) using `kiorly-security-scan.yml` | listed repos | each repo owner | low; new job on a schedule | no |
| 10 | `public-sites-uptime`: hourly instead of every 15 min until `PUBLIC_SITES_LIVE` is set | kiorly-workspace | workspace owner | low | no |
| 11 | Vendoring mirror and checksum drift check for the three shared composites (design first) | kiorly-workspace | CI-speed owner | low | no |
| 12 | `pick-runner` probe pattern prototype, hosted fallback only, no runner | kiorly-workspace | CI-speed owner | low until a runner exists | no; only after a founder decision |
| 13 | Dependabot or Renovate decision for the 17 repos (grouped, no update storms) | each repo | coordinator + W46 | low | no |
| 14 | Clinic: confirm `ci-test-reusable.yml` appears as a failed 0 s run (3 of 3 in the window) and fix or remove the trigger; measure P9 overlap | kiorly-clinic | Clinic CI owner | low | possible, check names first |

## 7. Evidence, limits and what is not claimed
- Baseline: MEASURED from the collector on 23 Dec 13:29Z to about 13:55Z. Compute minutes, deploy lead times and the demand table are ESTIMATE or MODEL, with inputs stated.
- Not measured: cache hit rate, merged PRs per window, GitHub plan and billing figures (billing needs the founder: `gh auth refresh -s user` or the billing page; W46 reported the same).
- Not claimed: any improvement. Nothing was changed, so no before and after exists yet; the baseline commit is the "before" for every later comparison.
- No secrets, logs, source or personal data were read; no workflow, runner, billing setting or production system was changed.
