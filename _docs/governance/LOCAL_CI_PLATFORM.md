# Kiorly Local CI Platform: architecture decision (ADR-style)

**Status:** DECIDED 25 Dec 2026 (W281, Phase B). MVP BUILT and FIXTURE_TESTED on one pilot private repository. Everything else below is labelled.
**Owner:** the Local CI workstream. **Canonical code:** `scripts/local-ci/` in this repo. **This file is the one canonical design; other docs link here and never copy it.**
**Founder directive it implements (25 Dec 2026):** private repositories run NO GitHub Actions of any kind; CI is local; merge is fail-closed on commit-bound evidence; GitHub is only source control, PRs, review and sanitized commit status; no paid CI, no new hardware or tooling spend, no cloud GPU. Public repos keep their hosted Actions CI unchanged. Same canonical check scripts for both (write once).
**Labels used:** BUILT, FIXTURE_TESTED (real git repositories in a temp dir), MEASURED (run on the real pilot), CODE-READ, DOC-READ, UNVERIFIED, BLOCKED, PLANNED.

## 1. Decision in one paragraph
A small, zero-dependency Node program (`kci`) running on an enrolled device discovers PR heads and branch tips by **outbound polling** of the GitHub API with the existing `gh` login (read only), puts one job per exact `(repo, head SHA, base SHA)` in a durable **SQLite queue**, checks the exact SHA out in an **isolated worktree**, selects the **affected** execution classes from the diff (full run on any doubt), runs each repo's **own canonical entry points** cheap-first with a scrubbed environment and timeouts, and writes one **Ed25519-signed evidence record per class** bound to head, base, merge tree, configuration version, toolchain, worker and artifact checksums. A **fail-closed gate** re-derives the live state and allows a merge only if signed evidence matches it exactly. A **sanitized commit status** reports the outcome to GitHub when a dedicated least-privilege token exists. Nothing is installed, hosted or paid. Nothing here depends on Shall Control Center; an optional integration contract is in `LOCAL_CI_CONTROL_CENTER_CONTRACT.md`.

## 2. What GitHub can and cannot enforce (this account, private repositories)
MEASURED with read-only API calls on a private repository of this account (Free plan behaviour):
| Capability | Private repo | Consequence |
|---|---|---|
| Branch protection, rulesets, required status checks, merge queue | **Not available** (HTTP 403 "Upgrade to GitHub Pro or make this repository public") | **Local governance is not equivalent to server-side branch protection.** The login that can push can also merge without evidence |
| Commit status API (read) | works | the reporter writes the same `state/context/description` shape |
| Webhooks | possible but need an inbound endpoint | rejected: outbound polling only |
| Deploy keys (per-repo SSH key, read-only or read-write) | possible | the right READ credential for the worker's clone and fetch |
| Fine-grained tokens, GitHub Apps | possible on Free (DOC-READ) | the right STATUS and MERGE credentials. **None created by this work; creating them is a founder action** |
| Actions | enabled by default per repo | must be switched off by the owner on every private repo, and Dependabot version updates (which run as Actions workflows) removed or accepted (BLOCKED on the owner) |

Therefore the design is **cooperative and detective, with a fail-closed merge command**: every agent and the merge command verify evidence; a post-merge audit (`kci gate --branch main`) detects any tip that was merged without it. What it cannot do is physically stop the single admin login from pushing. This is stated in every report; no document may claim otherwise.
Bypass list (exact): (1) anyone holding the one shared account login; (2) any process of the same OS user on a device, which can read that device's signing key; (3) git clients without the hook; (4) Dependabot/Actions until the repo setting is changed; (5) a PR author can change the code a qualification command runs, which is why only same-repository heads from allow-listed authors are ever executed.

## 3. Components
| # | Component | Implementation | Label |
|---|---|---|---|
| 1 | Event detection | `lib/discover.mjs`: `gh api` reads (open PRs, base tip) per repo per interval; skips drafts, other bases, **forks and non-allow-listed authors (their code never runs)**; a new PR head cancels the older jobs of that PR | FIXTURE_TESTED, MEASURED (branch tip) |
| 2 | Exact-SHA checkout | `lib/runner.mjs prepareWorktree`: refuses anything that is not a 40-hex SHA, fetches it if missing, `git worktree add --detach`, verifies `HEAD == sha`, removes the worktree after the job. Location follows the workspace rule: `_worktrees/<repo>/localci-<sha12>` | FIXTURE_TESTED, MEASURED |
| 3 | Durable queue | `lib/queue.mjs`: SQLite (`node:sqlite`, built in), WAL. States QUEUED, LEASED, PASSED, FAILED, CANCELLED, ERROR. Idempotent per (repo, head, base) | FIXTURE_TESTED |
| 4 | Leases, heartbeats, retry, cancel, recovery | lease TTL 120 s with a heartbeat at TTL/4; expired lease returns to QUEUED (attempt counted, 3 attempts then ERROR); a lost lease or cancel aborts the running step and kills the process group; only the lease holder may finish a job | FIXTURE_TESTED (crash recovery, cancel, timeout) |
| 5 | Affected-only scheduler | `lib/affected.mjs`: per-repo profile of ordered path areas with `classes`, `dependsOn` (reverse closure), `inert` areas (docs-only still qualifies the cheapest class), `fullTriggers` (lockfile, workflows). **Unknown path, empty or missing diff, no areas: full required set.** Class order is cheap-first from the profile | FIXTURE_TESTED |
| 6 | Per-device budgets | `lib/budget.mjs`: max concurrent jobs, job peak memory plus reserve against **available** memory (macOS `kern.memorystatus_level`, because `os.freemem()` is wrong there), optional load-per-core gate; jobs run under `nice -n 10`. Sizing in section 8 | FIXTURE_TESTED |
| 7 | Evidence store | `lib/evidence.mjs`: one JSON per (repo, head, class) under `~/.kiorly-local-ci/evidence/`, outside every repo, plus the step logs and the repo's own evidence file, each with a SHA-256 in the record | FIXTURE_TESTED, MEASURED |
| 8 | Signing | Ed25519, key generated on the device by `kci enroll`, private key mode 0600 under `~/.kiorly-local-ci/keys/`, public key in the device registry; revocation flag in the registry | FIXTURE_TESTED |
| 9 | Status reporter | `lib/reporter.mjs`: payload is only `state`, `context = kiorly-local-ci/<class>`, a fixed description. No step names, logs, paths, findings or URLs. Needs `KCI_STATUS_TOKEN` (a fine-grained token scoped to commit statuses on that one repo); without it the result is `BLOCKED`, exit 3, and the broad interactive login is never used for writes | FIXTURE_TESTED; real POST BLOCKED (no token) |
| 10 | Merge authority, fail closed | `lib/gate.mjs` + `kci gate`: ALLOW only if live state is readable and open, head is same-repo from an allow-listed author, **and for every required class** a signed record exists whose head, base, merge tree and configuration version equal the live ones, result PASSED, tree clean, every step PASS, age at most 24 h, checksums intact, device enrolled and not revoked. Anything else, including GitHub unreachable or the worker offline (no evidence), is DENY | FIXTURE_TESTED, MEASURED |
| 11 | Merge execution | `kci merge` (gate, plan, dry run; real merge needs the MERGE credential, a founder policy switch and a human at a terminal; no unattended mode). Design and bypass risks: `LOCAL_CI_CREDENTIALS_AND_MERGE.md` | BUILT and FIXTURE_TESTED (plan, dry run); real execution **BLOCKED** on the merge credential (founder). Until then agents run `kci gate` and merge by hand only on ALLOW |

### 3.1 Configuration and trust boundaries
- Per-device config lives in `~/.kiorly-local-ci/config.json` (repo slugs, clone paths, worktree root, budgets, profiles). **It is never committed**; the repo ships `scripts/local-ci/config.example.json` with placeholders. This keeps private repository names and paths out of this public repo.
- The **profile is read from the device, not from the PR**, so a PR cannot weaken its own gate. Its hash (`configVersion`, with the runner major version) is in every record: changing a profile invalidates all earlier evidence.
- Jobs get a scrubbed environment (PATH, a private HOME and TMPDIR inside the artifact dir, `CI=1`, the profile's `env`); no `GH_TOKEN`, `*_TOKEN`, `AWS_*` or similar is inherited (tested).
- A same-user OS sandbox is not provided on macOS in the MVP. Hence the allow-list rule, and the roadmap item for a dedicated unprivileged worker user.

## 4. Command interface
`node scripts/local-ci/kci.mjs <command>` (alias to `ci` entry points is a profile concern: each class maps to the repo's existing script, nothing is rewritten).
| Command | Meaning | Status |
|---|---|---|
| `enroll [--label] [--class]` / `revoke <id>` | create or revoke this device's signing identity | BUILT |
| `discover [--repo]` | poll and enqueue | BUILT |
| `work [--max-jobs N] [--loop]` | lease, qualify, write evidence | BUILT |
| `select --repo R --pr N` | show the affected selection | BUILT |
| `gate --repo R --pr N` or `--branch B` | merge decision / post-merge audit, exit 0 ALLOW 1 DENY | BUILT |
| `report ... [--post]` | sanitized commit status, dry run by default | BUILT (post BLOCKED) |
| `status` | queue, devices, worker heartbeat | BUILT |
| aliases `validate`, `affected`, `full`, `security`, `architecture`, `integration`, `e2e`, `visual`, `scientific`, `release` | enqueue or run one class by name for a SHA (`kci run --class X`) | PLANNED (the classes exist in profiles; the named front-ends are thin) |

## 5. Execution classes
A repo profile maps each class to its own existing commands. A class with no steps in the profile is a FAIL if it is required (never silently skipped).
| Class | Purpose | Typical content (existing entry points) | Cost |
|---|---|---|---|
| FAST_PR_VALIDATION | cheap gate on every head | repo preflight: size caps, forbidden words, secret scan, lint, erasable-TS, unit tests | minutes |
| AFFECTED_TESTS | tests of the workspaces the diff touches (and dependents) | `prepush`-style selection | minutes |
| FULL_REGRESSION | everything, after a full trigger or on the branch tip | all unit + integration | tens of minutes |
| SECURITY_SCAN | secrets and dependency scans | gitleaks tree and history, audit, dup-watch | minutes |
| ARCHITECTURE | boundaries, naming, duplicates, launch guards | existing gates, never weakened | minutes |
| INTEGRATION | database and service tests | shard planner, local Postgres, private ports | long, needs ports and a database |
| E2E_BROWSER | browser flows | Playwright (cached browsers) | long |
| VISUAL | screenshot and accessibility baselines | repo visual specs | medium |
| SCIENTIFIC_VALIDATION | determinism, benchmarks, validation sets | repo bench commands | long, device-sensitive |
| RELEASE_QUALIFICATION | the release candidate gate | FULL + SECURITY + INTEGRATION + E2E on the exact release SHA | long |
| DEVICE_COMPATIBILITY | other OS, architecture or hardware | iOS simulator, real x86 device (not available today), browsers | device-bound |
Merge to the base branch requires the classes the gate recomputes from the diff (at least `FAST_PR_VALIDATION`); release and LIVE deploys require `RELEASE_QUALIFICATION` evidence for the exact release SHA and so reuse the same gate. Deploy workflows for private repos are not Actions: they are run by the operator or a local command that calls `kci gate --branch main` first.

## 6. Evidence record (schema 1)
Fields: `repo, kind (pr|branch), pr, head, base, mergeTree, class, selected[], selectMode (affected|inert|full), configVersion, kciVersion, toolchain {node, git, platform, <tool>: {version, sha256}}, worker {deviceId, deviceClass, os, arch, cpus}, steps [{name,status,ms,exit}], result, treeClean, startedAt, finishedAt, checksums {file: sha256}, signature {alg: ed25519, keyId, sig}`; the signature covers the canonical (sorted-key) JSON of everything else.
- `mergeTree` is `git merge-tree --write-tree base head`. If the base branch moves in a way that changes the merge result, the old record no longer matches and the gate denies (**stale result rejection**). Qualification runs on the head tree; qualifying the synthetic merge commit itself is PLANNED for FULL_REGRESSION and RELEASE_QUALIFICATION.
- Verification rejects: unsigned, unknown or revoked device, bad signature (any field edited), head/base/merge-tree/config mismatch, non-PASSED result, dirty tree, a step not PASS, age over the limit or in the future, any changed or missing artifact.
- Private repos keep their own governance evidence where it exists (the pilot's preflight record is embedded and checksummed, not replaced).

Sanitized, public-safe export of these records (the only form launch-gate probes and reports read): `LOCAL_CI_EVIDENCE_FORMAT.md`.

## 7. Device enrollment and revocation
- `kci enroll` runs ON the device and creates its keypair; the public key and a device class (`DEVELOPMENT_WORKSTATION`, `DEDICATED_WORKER`, `DEVICE_COMPATIBILITY_NODE`) are recorded in `devices.json`. A new device is trusted only after the operator copies its public registry entry into the other devices' registries (no automatic trust, no network enrollment).
- `kci revoke <id>` flags the device; its evidence stops verifying everywhere that registry is used. Rotating a key = enroll new, revoke old, re-qualify open heads.
- Device inventory (class, OS, arch, tools, security posture, status) is kept privately and labelled NOT_VERIFIED until measured. Known devices: this development workstation (MEASURED); a 2019 Intel MacBook Pro (NOT_VERIFIED); a Mac mini M5 Pro (PLANNED, no purchase made).

## 8. Concurrency and memory budgets (measured, not guessed)
MEASURED on the pilot workstation under heavy background load (the machine also runs many interactive agent sessions): the heaviest suite (pilot preflight, 2,681 unit tests) takes about 2 to 3.5 minutes wall, about 560 CPU seconds (about 4 cores), about 1 GiB peak RSS; the Clinic API unit suite takes about 1 minute, about 290 CPU seconds, about 450 MB; the web unit suite about 2 seconds. Integration, money coverage and E2E suites were not measured (UNVERIFIED).
- Shared development workstation: **1 concurrent job**, `nice -n 10`, admit only with at least 3.5 GiB available; load gate off (the machine's normal load average is already several times its core count). A second job is not recommended while swap is high.
- Dedicated Mac mini (PLANNED, ESTIMATE, to be re-measured there): 3 concurrent jobs, 4 GiB each, 16 GiB reserve, load gate 2 per core.
- Heavy classes (INTEGRATION, E2E_BROWSER) take a device-wide exclusive slot for the database and ports they use (profile `exclusive` tag: PLANNED).

## 9. Linux environments
- Primary: **linux/arm64 native** containers or a VM on Apple Silicon (Docker Desktop is already installed and its VM is aarch64; colima or lima would also work but nothing was installed by this work). Native arm64 results are labelled `LINUX_ARM64`.
- `linux/amd64` runs through emulation (Rosetta for Linux inside the VM where available, otherwise QEMU user emulation, which is far slower: DOC-READ, not measured here). Results are labelled `EMULATED_AMD64`.
- **What cannot be proven without real x86:** architecture-specific native modules and prebuilt binaries, SIMD and floating-point corner cases, memory-ordering bugs, performance numbers, and exact behaviour of an x86 production base image. Any claim of x86 compatibility needs a real x86 device (the 2019 Intel MacBook Pro, NOT_VERIFIED) in the DEVICE_COMPATIBILITY class. The production target architecture of each service must be recorded before an x86 claim is made.
- Docker Desktop licence terms for business use: UNVERIFIED (check before relying on it long term; colima/lima are the free alternatives).

## 10. Roadmap and what is not done
1. Founder items (BLOCKED, listed in the W281 report): disable Actions on every private repo and decide on Dependabot; create a fine-grained status token and a distinct merge credential (or GitHub App); optionally a read-only deploy key per repo; hardware decision for a dedicated worker; GitHub Pro is the only way to real server-side protection and is not authorised.
2. Next code: `kci merge` (after the credential), class front-end aliases, `exclusive` slots, merge-commit qualification for FULL/RELEASE, a `launchd` agent running `kci work --loop` and `kci discover` (not installed), per-repo profiles for the other private repos from their existing entry points, a PRIVATE_LOCAL profile for the workspace baseline checker (its owner), key storage in Keychain or the Secure Enclave, dedicated worker OS user.
3. Not claimed anywhere: server-side enforcement, protection from the account owner, x86 proof, multi-device evidence exchange (registries are copied by hand).

## 11. Acceptance tests (what runs)
`node --test "scripts/local-ci/test/*.test.mjs"` (24 tests: queue lease/recovery/cancel, affected selection and fallbacks, budgets, status sanitization, signing, tamper/forge/revoke, gate denial matrix, discovery trust rules, and a real-git flow: exact-SHA checkout, signed evidence, stale base rejection, checksum tamper, failing check, cancel mid-run, crash recovery, timeout, scrubbed environment). The pilot run and its measurements are in the private audit.
