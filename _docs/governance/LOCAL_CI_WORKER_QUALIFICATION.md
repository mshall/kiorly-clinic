# Local CI dedicated worker: qualification design (D-AO, option A)

**Status:** DESIGN WRITTEN 26 Dec 2026 (W320). The Intel worker is **QUALIFICATION NOT RUN**: nobody has executed the kit on that machine, and the author could not reach it. Nothing below is a measurement of it.
**Scope of this file:** public-safe design and acceptance criteria. The copy-pasteable kit, device names, paths and any measurements live in private storage (kit folder `d-ao-intel-worker-kit-2026-12-26` under the private findings folder; mode 600). Canonical platform design: `LOCAL_CI_PLATFORM.md` (this file extends its sections 7 to 9 and never copies them).
**Decision implemented:** founder D-AO (26 Dec 2026): qualify the founder's 2019 Intel MacBook Pro as a dedicated Local CI worker now; evaluate x86 versus ARM for production artifacts; no hardware purchase and no GitHub plan change; a Mac mini M5 Pro stays a future option, only after measured evidence.
**Labels:** BUILT, FIXTURE_TESTED (plumbing on the Apple Silicon workstation), CODE-READ, PROPOSED (threshold not yet founder-approved), UNVERIFIED, NOT RUN.

## 1. Why a dedicated worker
The shared Apple Silicon workstation runs about 40 concurrent agent sessions; MEASURED 24 Dec 2026: load 40 to 52 on 18 cores, swap about 80 percent, 11 to 17 `node --test` processes at once. `LOCAL_CI_PLATFORM.md` section 8 sets this machine to one CI job at a time. A separate worker takes the queue off it, gives a clean (non-interactive) measurement environment, and gives the first real x86 device for DEVICE_COMPATIBILITY evidence.

## 2. Isolation and security controls (acceptance: every control PASS in the posture check)
| # | Control | How it is verified |
|---|---|---|
| S1 | Dedicated **standard** macOS user for the runner: not in group `admin`, no sudoers entry, no passwordless sudo | posture check `not_admin`, `no_sudo` |
| S2 | No access to the founder's login keychain or home (home mode 700; the worker has its own empty keychain; no iCloud, no App Store, no keychain sync) | `own_keychain_only`, `other_homes_unreadable` |
| S3 | FileVault on | `filevault` (needs one admin run to read; UNKNOWN is not PASS) |
| S4 | Application firewall on, stealth on; **no inbound listener** owned by the worker; Remote Login, File and Screen Sharing off | `firewall`, `no_listeners_for_worker` |
| S5 | System Integrity Protection on | `sip` |
| S6 | Updates policy: security responses on; **major macOS or toolchain upgrades manual**, because they change the toolchain hash and invalidate earlier evidence | recorded `updates`, `os_version` in the record |
| S7 | Outbound polling only (existing `kci discover` and `kci work --loop`); read credential = the worker's own `gh` login or a per-repo read-only deploy key; **no status or merge token on this device until the founder's T-04 procedure creates them**; the broad interactive login is never used for writes | design (LOCAL_CI_PLATFORM section 3), `lsof` in the record |
| S8 | Jobs run with the scrubbed environment and the profile read from the device, not the PR; only allow-listed same-repository authors are ever executed | existing `kci` tests (24, FIXTURE_TESTED) |
| S9 | Device class `DEDICATED_WORKER`; Ed25519 key generated on the worker (`kci enroll`), private key mode 0600; the public entry is copied by hand to other registries; a revoked key stops verifying everywhere | existing `kci` enroll and revoke |
| S10 | launchd agents are written but **not loaded** until the qualification verdict is accepted | kit step 4 |
Not provided on macOS (stated, not hidden): a same-user OS sandbox inside the worker user. A job can read anything the worker user can read, which is why the worker holds no secret worth stealing and has no admin right.

## 3. Toolchain checklist (versions come from the repos, not from this file)
| Tool | Requirement | Note |
|---|---|---|
| Node and npm | Clinic `package.json` `engines` (CODE-READ 26 Dec: node >= 24, npm >= 11); each other repo its own | user-level install (fnm) so no admin is needed; `node:sqlite` must exist for `kci` |
| git, gh | current | `gh` only for read-only discovery |
| Postgres 18 | INTEGRATION class (agents use `postgres:18-alpine`, MEASURED) | native `postgresql@18` on 127.0.0.1 (no VM, best on Intel) or a container runtime (colima with `--arch x86_64`; Docker Desktop licence for business use is UNVERIFIED) |
| gitleaks | SECURITY_SCAN class | a missing tool is a FAIL, never a skip |
| Playwright browsers | E2E_BROWSER class | per-architecture browser builds: install natively |
| Disk | at least 60 GiB free before a run | node_modules, worktrees, database |
The Homebrew prefix on Intel is `/usr/local` (Apple Silicon `/opt/homebrew`): scripts must not hard-code either.

## 4. Representative qualification run (BUILT, FIXTURE_TESTED on the ARM workstation for plumbing only; NOT RUN on the Intel machine)
Procedure (kit step 5, N repetitions, default 5, at least 5 for any reliability statement): create an exact-SHA worktree per repetition; `npm ci --prefer-offline`; `npm run typecheck`; `npm run test:unit`; `node --test scripts/local-ci/test/*.test.mjs` (real-git queue, evidence, gate flow); optional INTEGRATION with a private database and ports (supplied by the operator, otherwise recorded NOT RUN); optional two-parallel unit run (concurrency trial). A sampler records every 5 seconds: load, memory availability, swap, free disk, AC power, and `pmset -g therm` fields (`CPU_Speed_Limit`, scheduler limit, available CPUs). Optional admin `powermetrics` capture (thermal pressure, package power) while it runs. Network: GitHub API latency, `git ls-remote` latency, download throughput of a public GitHub tarball (first 50 MB).
Record (schema 1, `class: WORKER_QUALIFICATION`, not a merge-gate class so it can never satisfy a PR gate): hardware and OS, toolchain versions, posture checks, per step duration (min, median, p95, max), peak resident memory, pass rate, drift of the last repetition against the first (thermal or cache effects), thermal minimum and seconds below 100 and 80 percent speed, swap start and peak, free disk minimum, network figures, throughput (`3600000 / median fast cycle ms` jobs per hour at concurrency 1), then an advisory verdict. The record is **Ed25519-signed by the worker's own enrolled key** (the platform's `signRecord`), self-verified, with a SHA-256 beside it.

### 4.1 Proposed acceptance thresholds (PROPOSED, not founder-approved; they exist to be argued with after the first measurement)
| Metric | Threshold |
|---|---|
| Reliability | 100 percent of step executions pass over at least 5 repetitions (any failure is investigated, never retried away) |
| Posture | no FAIL; UNKNOWN items resolved by an admin run |
| Thermal | `CPU_Speed_Limit` never below 70; below 80 for at most 120 s in total; no thermal warning during a fast cycle |
| Memory | swap growth during the run at most 1 GiB |
| Disk | free space never below 30 GiB during the run |
| Network | GitHub API median at most 1500 ms |
| Duration | reported, with the ratio to the Apple Silicon workstation measured quiet (not an absolute pass or fail until a baseline exists on the same SHA) |
| Throughput | reported; the worker concurrency is then set from measurement: start at 1 job, raise to 2 only if the concurrency trial shows under 1.6x slowdown and no swap growth |
Verdicts: `QUALIFIED_FOR_FAST_AND_AFFECTED_CLASSES` (all PASS, nothing NOT RUN), `PARTIAL_QUALIFICATION` (all PASS but a class such as INTEGRATION not run), `NOT_QUALIFIED`. The founder or coordinator, not the script, decides to enable the loop.

## 5. x86 versus ARM: which artifacts are architecture-sensitive (CODE-READ 26 Dec 2026, to be re-read before relying on it)
| Artifact | Production architecture (source) | Build where | What qualifies it |
|---|---|---|---|
| Clinic monolith API images (staging and production workflows) | `linux/amd64` (`deploy.yml`, `release.yml`) | **Intel worker natively**, or a multi-arch buildx build | tests and a container smoke on an **x86_64** host against that image digest |
| kx-test platform and hub hosts (Graviton-class instances) | `linux/arm64` (host type recorded in the TEST readiness record) | **Apple Silicon workstation natively** (a docker VM there is aarch64) | tests on an arm64 host against that digest |
| Provider-site and seed Lambda functions | `x86_64` (infrastructure modules: seed and demo-seed) | Intel worker natively, or a Lambda-compatible build with native modules compiled for x86_64 | x86_64 run of the function tests |
| Other Lambda or service functions | check each module's `architectures` before any claim | on the target architecture | target-architecture run |
| Pure TypeScript with no native module and no prebuilt binary (most unit tests) | architecture independent in principle | either | **still recorded with the worker arch**; the independence is a finding, not an assumption |
| Native node modules, prebuilt binaries (database client engines, image tools, browsers), SIMD or float corner cases, performance numbers | architecture specific | the target | the target |
| Mobile (iOS and Android builds, simulators, store signing) | iOS toolchain and device builds are arm64-first; Android outputs are Gradle JVM builds with per-ABI native parts | **stay on the Apple Silicon workstation** | its own device or simulator evidence; the Intel worker is not used for mobile |
| Browser E2E and VISUAL baselines | pixel output differs per OS and architecture | pin one reference environment per baseline | never mix baselines from two machines |

### 5.1 The rule (binding for any agent that reads evidence)
1. **An Intel-built or Intel-tested artifact never qualifies an ARM deployment artifact, and the reverse.** Evidence carries `worker.arch`; a gate that needs evidence for an artifact of architecture A accepts only records whose `worker.arch` maps to A.
2. The target architecture of each service is **recorded first** (in its release descriptor) and qualification follows it. Where none is recorded, no architecture claim is made.
3. Either build on the target architecture, or build multi-arch (`docker buildx --platform linux/amd64,linux/arm64`) and run the tests on **each** architecture natively. A run of the foreign architecture under emulation (Rosetta or QEMU) is labelled `EMULATED_AMD64` or `EMULATED_ARM64` and **never counts as qualification**.
4. Qualify the **image digest** that will be deployed, never a tag or a rebuild of the same source.
5. Mixed fleets (amd64 production, arm64 TEST) mean every release needs both an x86_64 record (Intel worker) and an arm64 record (workstation or a future Apple Silicon worker) before a claim of "tested on both" is made.

### 5.2 What stays on the Apple Silicon workstation
Interactive agent sessions, mobile builds and simulators, arm64 image builds for the TEST hosts, LINUX_ARM64 native container runs, the signing identity of the founder's development device, and every secret-bearing operation. The Intel worker holds no secret.

## 6. Roles of the two devices after qualification (PROPOSED)
| Device | Class | Runs |
|---|---|---|
| Apple Silicon workstation | DEVELOPMENT_WORKSTATION | FAST_PR_VALIDATION at 1 job while interactive; arm64 evidence |
| 2019 Intel MacBook Pro | DEDICATED_WORKER (after the verdict) | the queue's FULL_REGRESSION, INTEGRATION, SECURITY_SCAN and DEVICE_COMPATIBILITY (x86_64) classes first; FAST classes once throughput is measured |
| Mac mini M5 Pro | not purchased | a request needs this file's measured record plus the arm64 comparison; no purchase request is made by this work |

## 7. The one human step
The only action the founder needs: run the private kit on the MacBook (admin account creates the worker user once; the worker user runs the qualification), then send the **path of the evidence file** the last script prints. Tracked as `T-07` in `_docs/architecture-hardening/FOUNDER_TECHNICAL_STEPS.md`. No password, token or key is ever typed in chat. No spend, no GitHub plan change.

## 8. Open items and risks
- Thermal throttling of a 2019 laptop under sustained all-core load is the main risk (UNVERIFIED until measured); the kit records it directly.
- Battery and sleep: the worker must stay on AC power and not sleep; the record stores AC state at every sample.
- macOS version limit of the 2019 hardware may block current Xcode or Docker Desktop builds: the toolchain row of the record is the evidence.
- The registry exchange between devices is manual by design (LOCAL_CI_PLATFORM section 7).
- Evidence from this device is only as strong as its single-user boundary (section 2): stated, not claimed away.
