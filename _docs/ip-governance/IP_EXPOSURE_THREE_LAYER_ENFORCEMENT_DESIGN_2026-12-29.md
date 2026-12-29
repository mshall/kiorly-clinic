# V22.5-D2: three-layer IP-exposure enforcement — design (Q-430), 29 Dec 2026

Status: **DESIGN ONLY, INERT.** No workflow, script, gate, CI, secret, setting, flag, schema or deployment is changed by this note. H0 freeze respected: the note is the only new file and sits under `_docs/ip-governance/**` (R10 path class: Clinic `_docs/` outside `_docs/separation/**`, not a verifier input) — no `_docs/separation/**`, no `scripts/**`, no `.github/**`, no `apps/**`, no `package*.json`. The design file contains **no protected content** (no denylist term, no private register path or filename, no absolute local path, no private product name); a local grep over its added text confirmed zero matches for the private-store and absolute-path patterns (patterns not repeated here). Evidence labels are used honestly: **CODE-READ** (file read at a pinned commit), **MEASURED** (from existing run/report numbers, cited), **PROPOSED** (not built), **UNVERIFIED** (not checked). Nothing here is a MET claim for any separation criterion.

- **Queue row:** Q-430 (repo `kiorly-clinic`, risk 4, V22.5-D2; owner deepseek, review kimi + claude-independent-reviewer; successor implementation row Q-431).
- **Authority:** founder directive V22.5-D2, `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` row V22.5-D2; register row `V225-D2` in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`. Rows Q-430 and Q-431 in `_docs/agent-queue/WORK_QUEUE.md`.
- **Read for this design (CODE-READ at Clinic `origin/main` `2d1b36204`; ui-components `origin/main` `d67db6995`; reports at their named SHAs):**
  `.github/workflows/ip-exposure.yml`, `.github/workflows/ci-test.yml`, `.github/workflows/c14-negative-control.yml`, `.github/workflows/pr-scope-guard.yml`, `.github/workflows/mailbox-event.yml`, `.github/workflows/security-scan.yml`, `.github/ip-exposure-baseline.json`; `scripts/ci/safe-merge.sh`, `scripts/ci/exact-head-gate.mjs`, `scripts/ci/ci-required-aggregate.mjs`, `scripts/ci/semantic-change-trusted.mjs`; ui-components `scripts/ip-exposure-gate.mjs`, `.github/actions/ip-exposure-gate/action.yml`; `_docs/ip-governance/PLATFORM_ADOPTION_STATUS.md`; `_docs/agent-knowledge/w508.md`, `w524.md`, `w525.md`; `_docs/ci-cd/V223_IP_EXPOSURE_FAILURE_ANALYSIS_2026-12-27.md`; `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md`; `_docs/ci-cd/V223_EXPECTED_CHECK_MANIFEST_DESIGN_2026-12-27.md`; `_docs/ci-cd/V223_WS_A_MERGE_CANDIDATE_DESIGN_2026-12-27.md`; `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md` (R3.2, R8); `_docs/agent-queue/WORK_QUEUE.md` Q-430/Q-431 rows.
- **Current H0/S0:** this note touches no H0 trigger path and does not move any candidate head; implementation row Q-431 touches `.github/**`, `scripts/ci/**` and therefore must be scheduled by the coordinator after the H0/T registration chain, not before it.

---

## 0. Summary

The existing IP-exposure control is a **post-merge** gate: `ip-exposure.yml` runs on `push` to `main` and on `workflow_dispatch`, uses the private denylist secret, pins the shared gate action of `kiorly-ui-components` by SHA, and tolerates only a shrink-only baseline of historical findings. It has never run before merge, and it has no local pre-merge step. The measured consequences are in the 48-run failure analysis: 22 red runs from four repeated incidents, all introduced by agent-authored public docs (mailbox, knowledge, separation), 18 of them structural S2 references, and no false positives. Docs commits carrying the skip token suppress the push run entirely, so the only detection point is after landing, or not at all.

This design adds the three V22.5-D2 layers **around the existing gate and the existing trusted mechanisms**, without a second scanner, without a new secret store, without a new GitHub App and without exposing the protected list to pull-request code:

1. **Layer 1 — local preflight** (`scripts/ci/ip-preflight.mjs`, Q-431): author-side, uses the private list only from the holder's local private file through the existing `KIORLY_IP_DENYLIST_FILE` interface; evaluates the trusted impact rules from the base commit, runs the existing gate on the candidate tree when affected, exits non-zero when it cannot verify. It is early detection for PRs and the pre-push control for direct docs pushes.
2. **Layer 2 — trusted pre-merge verification** (`.github/workflows/ip-exposure-premerge.yml`, `workflow_dispatch` on `main` only, plus the trusted merge gate): the coordinator's merge path applies the base-sourced impact rules to the PR; **only affected PRs** get one trusted dispatch, which checks out the candidate as **data** (candidate code is never executed), runs the existing gate from the trusted base with the repository secret, and binds evidence to the exact candidate head/tree, PR file set and policy digests. The merge gate (`safe-merge.sh` from the trusted base) refuses the merge when the evidence is missing, stale, not green, not from a trusted `main` dispatch, or when verification cannot complete. Unaffected PRs add **zero** CI runs.
3. **Layer 3 — post-merge verification** (existing `ip-exposure.yml` plus a schedule and the merge gate's landed-state check): the existing push/main gate is retained; a scheduled trusted run covers skip-token and direct docs pushes; the merge gate requires the current `main` tip to be post-merge verified before the next merge, reuses a push-triggered run when one exists, otherwise dispatches one, and stops the line when verification is red or cannot complete.

The protected list is only ever available to: (a) the repository secret inside trusted `main` workflow runs (`push`, `workflow_dispatch`, `schedule`), and (b) the local private file on a machine that already holds it, for Layer 1. Pull-request runs, candidate code, public logs, evidence artifacts and the design itself never receive or contain protected content. A candidate cannot produce accepted evidence from its own workflow: evidence is anchored to a `workflow_dispatch` run on `main` whose `display_title` binds the candidate and base, whose workflow/policy blobs must equal the trusted base, and whose run conclusion is `success`. Honest limit: GitHub Free with no branch protection means all of this is **cooperative** on the merge path (as today); a bypass is visible and detected by the next merge or the schedule, not prevented by the server.

---

## 1. Scope, constraints and non-goals

### 1.1 Founder requirement (V22.5-D2)

Three layers: **local preflight; trusted pre-merge verification; post-merge verification**. The pre-merge gate runs for: CI workflow changes, fitness and governance scripts, shared packages, generated docs, new product references, publicly distributed artifacts and changes matching trusted impact rules. The protected list is shielded from untrusted PR code, public logs and artifacts, shell output and candidate-controlled workflow changes. Use an existing trusted execution mechanism; never expose protected secrets to untrusted PR code. Evidence bound to the exact candidate. Fail safe when verification cannot complete. Permanent standard for all eligible repos. Avoid unnecessary CI consumption.

### 1.2 In scope

- The three layers for `kiorly-clinic` (pilot repo), specified to be reusable in the other eligible public repos (section 13.4).
- Trigger/impact rules covering every named trigger class, defined as trusted base data plus a self-protecting floor in trusted code.
- Exact-candidate evidence schema and verification algorithm.
- Fail-safe behaviour when verification cannot complete.
- CI cost accounting: no new CI minutes on unaffected PRs.
- A concrete Q-431 implementation plan and red-first test list.

### 1.3 Non-goals (explicitly not in this design)

- **No history rewrite, no force-push, no visibility change, no deletion of published artifacts.** Forward-only; historical exposure and the shrink of the existing baseline remain separate founder-class work.
- **No new scanner, no copy of the gate, no second denylist, no new secret store, no new GitHub App, no `pull_request_target`, no `workflow_run`.** The existing shared gate and its pinned action are the only scanner and the only place an IP verdict comes from.
- **No branch protection or required-status setting** (founder-only, F10; GitHub Free personal account). This design states the cooperative limit rather than assuming server enforcement.
- **No change to review rules, owner-branch rule, skip-token rule, exact-head gate semantics, baselines or thresholds.** Q-431 adds a refusal path; it removes none.
- **No deploy, no TEST/LIVE call, no real data, no flag value.**
- **No protected content in any public text**: not in the design, not in logs, not in artifacts, not in evidence, not in job summaries.

### 1.4 Constraint that shapes the whole design

`pull_request` workflows run the PR's own copy of the workflow and repo scripts. A secret passed to `pull_request` can be read by candidate code, and pass/fail is an oracle for the list (already the trust model of the existing gate, w524/w525). `pull_request_target` would run the base workflow with a secret, but it is a new mechanism in this repo and any checkout/execution of candidate code in that job re-opens secret exposure; it also creates a check run on the base SHA, which is not candidate-bound. `workflow_run` is likewise not used in this repo. The only trusted events in use here that hold the secret are **`push` to `main`, `workflow_dispatch` on `main`, and `schedule`** (existing `security-scan.yml` uses `schedule`; `ip-exposure.yml`, `c14-negative-control.yml`, `mailbox-event.yml` and `ci-test.yml` use `workflow_dispatch`). The design therefore puts the secret-bearing pre-merge verification in a `workflow_dispatch` run on `main` and the enforcement in the trusted merge path.

---

## 2. What exists today (CODE-READ and MEASURED)

### 2.1 The shared gate and its trust model

`kiorly-ui-components` `scripts/ip-exposure-gate.mjs` (read at `d67db6995`), exposed as composite action `.github/actions/ip-exposure-gate@<sha>`:

| Property | Today | Source |
|---|---|---|
| Denylist source | `KIORLY_IP_DENYLIST_FILE` (private file outside the repo, local) or `KIORLY_IP_DENYLIST` (repo secret, CI). Text (one term per line, `re:` regex) or hashed JSON. Case/NFKC-insensitive. | script header + w524 |
| Required mode | `--require` / `KIORLY_IP_GATE_REQUIRE=1`: missing, unreadable, empty or zero-entry list exits **2**. | script |
| Output | Findings print path, line and an **opaque HMAC term id**; a finding in a file name prints a redacted name; parser/regex messages are never echoed; error text never quotes the list. | script + w524 |
| Structural checks | S1 private-register/denylist path tracked; S2 reference to a private register path in a tracked/text file; S3 absolute local path in a build artifact; S4 source map embeds source content. No denylist needed. | script |
| Baseline | Shrink-only ratchet: committed JSON of `(HMAC file label, opaque term id) -> count`, keyed to the list version (`check` HMAC). New or grown key fails; stale key exits 2. | script + w524 |
| Scans | `git ls-files` tracked tree (default) plus `--dir`, `--file`, `--tarball`; exit 0 clean/skip, 1 finding, 2 configuration error. | script + w524 |
| Trust rule | Secret only on trusted events (`push` default branch, tag, release, `workflow_dispatch`); **never** on `pull_request`. | action description + w524 |

### 2.2 Clinic wiring and baseline

`.github/workflows/ip-exposure.yml`: `on: push: branches: [main]` and `workflow_dispatch`; `permissions: contents: read`; one job (`timeout-minutes: 5`); `actions/checkout` (`fetch-depth: 1`, `persist-credentials: false`); shared action pinned at `2f2ad35c30f8c259bcee03c12b07e66a4bf7cb19` with `denylist: ${{ secrets.KIORLY_IP_DENYLIST }}`, `require: 'true'`, `baseline: .github/ip-exposure-baseline.json`. The baseline currently holds **310 entries** (`check` begins `fcb1efe6d22e`). The workflow is explicitly **not** a PR check and not in `ci-required.needs`.

Platform status (`_docs/ip-governance/PLATFORM_ADOPTION_STATUS.md`): 16 public repos in scope; 14 adopted at the 26 Dec snapshot (clean or baseline mode), workspace open, and the table records that docs pushed with the skip token do not trigger the push run.

### 2.3 Measured failure pattern (existing analysis, MEASURED)

`_docs/ci-cd/V223_IP_EXPOSURE_FAILURE_ANALYSIS_2026-12-27.md`, 48 `ip-exposure` runs on Clinic (push + dispatch), at 26 Dec 2026:

- 22 failed, 24 succeeded, 2 cancelled; **16 distinct failing heads**.
- Classification of the 22: **11 genuine denylist content matches**, **18 genuine structural S2**, overlap 7; **0 false positives**, **0 infra**, **0 stale baseline**.
- Four incidents explain all 22: A 5 runs (mailbox + separation docs, S2); B 6 runs (agent-knowledge release records, S2); C 7 runs (mailbox review answers, content + S2); D 4 runs (mailbox review answer, content). Every one was introduced by agent-authored public docs landed on `main`; fixed by 1–13 line redactions on `main`; the pattern repeated.
- 126 tracked files carry historical S2 references (mailbox 57, knowledge 46, architecture-hardening 13, others 10) and pass only through the 310-entry baseline.
- `[skip ci]` squash titles suppress push runs; no local hook or script runs the gate (`.githooks/pre-push` and `scripts/prepush.mjs` contain no reference). Detection is post-merge only.

That is the evidence base for the trigger list: public docs/mailbox/knowledge, CI/governance scripts and generated docs are the observed leak surfaces; workflows, shared packages, release configs and new product references are the declared D2 surfaces.

### 2.4 Existing trusted pieces the design reuses

| Piece | Trust property already in use | Reused for |
|---|---|---|
| `workflow_dispatch` on `main` | Workflow definition comes from `main`; only write-access users can dispatch; secrets available; runs are not suppressed by skip tokens (`mailbox-event.yml` note; `c14-negative-control.yml`; `ip-exposure.yml` dispatch). | L2 trusted pre-merge scan |
| `push` to `main`, `schedule` | Default-branch workflow, trusted ref (`ip-exposure.yml`; `security-scan.yml`). | L3 post-merge |
| Shared composite action `ip-exposure-gate@<pin>` + script + repo secret + baseline | Single scanner; pinned SHA; opaque output; shrink-only baseline. | All three layers |
| `safe-merge.sh` + `exact-head-gate.mjs` | Fail-closed merge wrapper: PR open/not draft/base `main`, exact verified head, own-branch author rule, skip-token rule, `ci-required` COMPLETED success on the exact head (newest run decides), review records read from `origin/main`, `--match-head-commit`. | L2/L3 enforcement point |
| Base-sourced policy pattern | `pr-scope-guard.yml` checks out the **base** ref for its script; `semantic-change-trusted.mjs` reads the analyzer and policy from the base commit's git object and refuses policy overrides; `safe-merge.sh` reads review records from `origin/main`. | Trusted impact rules and verifier |
| GitHub API reader pattern | `ci-negative-control-reader.mjs` accepts only a check run at the candidate SHA by app 15368 linked to a run of the declared workflow, event `workflow_dispatch`, same SHA. | Trusted-run reader for L2 evidence |
| Candidate binding | `exact-head-gate.mjs` `evaluateCandidateBinding` / `--write-evidence`: `headSha`, `baseSha`, `mergeTreeHash`; latest check run decides; skip token voids. | Evidence binding vocabulary |
| `ci-required-aggregate.mjs` | Fail-safe aggregate: only `success` passes; `skipped` only for an explicit docs classification. | Kept unchanged; not used as the IP trust boundary |

### 2.5 What does not exist yet

- No pre-merge IP scan of any kind (no dispatch, no PR structural job, no local hook).
- No trusted impact rules or impact evaluator.
- No evidence record for an IP verdict; no reader; no merge-gate refusal for missing/stale/failed IP verification.
- No scheduled or skip-token-proof post-merge IP run.
- No test that an untrusted PR cannot read or alter the list; no fail-safe timeout test for IP verification; no candidate-binding test for IP evidence.

---

## 3. Threat model and invariants

### 3.1 Assets

- **P1 — Protected list content** (denylist terms, private register path/name, private product name). Disclosure is irreversible; the list itself is the oracle risk.
- **P2 — Verdict integrity.** A red candidate must not be accepted as clean by the merge path or by post-merge state.
- **P3 — Candidate binding.** A verdict for one candidate/head/tree/policy must not be reused for another.
- **P4 — Main cleanliness.** Landed `main` must be verified clean under the current list and baseline, including skip-token and direct docs pushes.

### 3.2 Adversaries and capabilities

- **A1 — Candidate PR author (untrusted code).** Can add/modify any file in the PR, including `.github/workflows/**`, `scripts/**`, tests and baselines; can run PR workflows with the default read token; can add check runs and job summaries from PR workflows; cannot read repo secrets from `pull_request` runs; can attempt to make the PR classify itself unaffected, move pre-merge evidence, or make the gate skip.
- **A2 — A contributor with write access who tries to shortcut.** Can run `gh workflow run` (trusted workflow on `main`), push branches, and — because branch protection is absent — can push to `main` or merge through the web UI bypassing `safe-merge.sh`. Cannot change the trusted workflow definition on `main` without a merge or direct push, which is visible. Dispatches run the real trusted workflow and real gate; they cannot turn a red candidate green.
- **A3 — Accident (the measured reality).** A well-intentioned agent lands a review answer or generated doc that names a private product or private path; no adversarial intent. Most of the 22 historical failures are A3.
- **A4 — Infrastructure failure.** Runner outage, timeout, missing/rotated secret, stale baseline, API/rate-limit failure, workflow disabled, GitHub merge-engine difference.

### 3.3 Invariants (each maps to a mechanism and a test)

| ID | Invariant | Mechanism |
|---|---|---|
| I1 | The protected list never reaches untrusted PR code: no `pull_request` job (and no `pull_request_target`/`workflow_run`) receives the secret; trusted runs never execute candidate code; candidate code is read as data only. | L2/L3 workflow shape; job `permissions: contents: read`; no candidate script/npm execution in trusted jobs. |
| I2 | The protected list never reaches public logs, artifacts, shell output, evidence or this design: gate output is opaque ids + redacted names, and structural findings emit redacted/HMAC-labelled paths with no denylist entry counts — output hardening **P1 is required before any L2 pilot enablement** (P1 must land before P4/P6); secrets go only through env mapped to the gate step; no `set -x`; no candidate-controlled value interpolated into a `run:` shell; evidence holds counts/digests only. | Gate output rules; P1 output hardening required before pilot; evidence schema; tests T-06. |
| I3 | No candidate-controlled workflow, action, script, rule, baseline or policy is used to judge the candidate. Every verdict uses base-sourced trusted blobs: workflow from `main`, gate from its pin, impact rules/evaluator/baseline from the base commit. | Base-source pattern (`git show <base>:...` / base worktree); policy digest verification; tests T-02/T-04. |
| I4 | Evidence binds the exact candidate: head SHA, tree SHA, PR file-set hash, policy digests; a moved head/tree, changed policy or changed file set voids it. Base movement is allowed only when the policy blobs are unchanged and the candidate head/tree/file set are unchanged. | Evidence schema + merge-gate verification; tests T-05. |
| I5 | Fail safe: any missing, pending, non-success, malformed, unrecognised, timed-out or unverifiable state is **not clean**; the merge is refused or the line stops. | Fail-safe matrix (section 10); tests T-03/T-05/T-07. |
| I6 | No extra CI minutes on unaffected PRs: no new PR job, no change to `ci-required`, no scan and no dispatch when the trusted base rules classify the PR unaffected. | Merge-gate classification only; no `ci-test.yml` IP job; tests T-08. |
| I7 | Existing gates are not weakened: exact-head `ci-required`, skip-token rule, own-branch rule, review records, aggregate fail-safe, baseline shrink-only, no new permissions broader than read. | No edits to those semantics; tests T-09; review. |
| I8 | The standard is reusable across eligible repos and only uses existing trusted mechanisms: one shared gate/action, existing trusted event classes, existing merge wrapper pattern, per-repo impact rules and baseline. | Sections 6–8, 13.4; rollout rows. |

### 3.4 What this design does **not** protect against (stated now, not hidden)

- A write-access user who uses the GitHub web UI or a direct `main` push to bypass `safe-merge.sh` is not stopped by the server (no branch protection). The next merge gate check or the scheduled post-merge run detects the unverified/red state; the bypass is deliberate and visible. Closing this needs founder-class protection/least privilege (F10), out of scope here.
- A write-access user who pushes a malicious workflow directly to `main` could run it with the secret. PR review + risk-4 review + post-merge scan reduce the window; direct-push policy forbids it; branch protection is the only real control and is not assumed.
- Pixel text inside screenshots/images, encrypted/encoded content, and content inside arbitrary archive formats other than those explicitly scanned are not detectable by the existing scanner (existing residuals of the shared gate; Q-431 adds archive-member hardening and tarball scanning for tracked tarballs, not a new scanner).
- GitHub itself, the pinned action's source repo (public, same account) and Actions availability remain trusted dependencies.

---

## 4. Architecture

### 4.1 Flow

```
                 author / agent machine                                    GitHub trusted side
 ┌──────────────────────────────────────────┐          ┌─────────────────────────────────────────────────┐
 │ L1  local preflight                      │          │ L2  trusted pre-merge verification               │
 │  scripts/ci/ip-preflight.mjs             │          │  workflow_dispatch on main → .github/workflows/  │
 │  base impact rules + self-protecting floor│         │  ip-exposure-premerge.yml                        │
 │  private list only from local private    │          │   checkout PR head as DATA (no candidate exec)   │
 │  file via KIORLY_IP_DENYLIST_FILE        │          │   base worktree: rules, baseline, evaluator      │
 │  → unaffected: exit 0 (no scan)          │          │   impact recompute → affected required           │
 │  → affected: existing shared gate on     │          │   existing shared gate action, secret, base      │
 │    candidate tree, base baseline         │          │   baseline (+ candidate baseline if changed)     │
 │  → cannot verify: exit 3 NOT_VERIFIED    │          │   → run conclusion + run display_title bind      │
 └───────────────┬──────────────────────────┘          │     PR, candidate head, base                     │
                 │ early signal / direct docs push      └──────────────────────┬──────────────────────────┘
                 ▼                                                              ▼
        ┌─────────────────────────────────────────────────────────────────────────────────────┐
        │ MERGE GATE (trusted base code; current safe-merge.sh + exact-head-gate.mjs)          │
        │  1 exact-head gate, reviews, own-branch, skip-token (unchanged)                     │
        │  2 base impact rules on PR → unaffected: no IP dispatch, continue                    │
        │  3 affected: verify trusted pre-merge evidence bound to head/tree/files/policy      │
        │     missing/stale/not-green/not-trusted/timeout → REFUSE (fail closed)              │
        │  4 post-merge state of current main tip must be green (reuse push run or dispatch)  │
        │  5 merge; then verify landed main tip post-merge (dispatch if no push run);         │
        │     red / cannot complete → stop the line (no further merges until cleared)          │
        └───────────────────────────────────────┬─────────────────────────────────────────────┘
                                                ▼
                        ┌──────────────────────────────────────────────────────────────┐
                        │ L3  post-merge verification                                   │
                        │  existing ip-exposure.yml: push main + workflow_dispatch      │
                        │  + schedule (hourly backstop; skips when tip already green)   │
                        │  existing shared gate, secret, main baseline, require true    │
                        │  red / missing / config error → alarm + stop the line         │
                        └──────────────────────────────────────────────────────────────┘
```

### 4.2 Layer responsibilities

| Layer | Who runs it | Secret present? | What it can do | What it cannot do |
|---|---|---|---|---|
| **L1 local preflight** | Author/agent before push; optionally coordinator before merge; local git hook for direct docs pushes | Only from a local private file the holder already has (`KIORLY_IP_DENYLIST_FILE`) | Catch the incident pattern before it is pushed; refuse to call it clean when it cannot verify; guide the author to the affected paths/rule ids | Not authoritative for a PR merge; not server-enforced; no list on machines without the file; never prints the list |
| **L2 trusted pre-merge** | Coordinator/merge gate dispatches `workflow_dispatch` on `main`; trusted workflow runs; merge gate verifies evidence | Yes, only inside the trusted `main` workflow run | Scan the exact candidate tree with the base gate/baseline; produce candidate-bound evidence; refuse the merge when evidence is missing/stale/red | Cannot run the candidate's workflow with the secret; cannot execute candidate code; cannot be produced by the candidate |
| **L3 post-merge** | Existing `push` run, hourly `schedule`, manual dispatch, and merge-gate dispatch | Yes, trusted `main` runs only | Verify the **landed** tree including skip-token merges and direct docs pushes; provide the stop-the-line state | Cannot undo an already-landed leak; cannot prove process compliance for a direct push (only content cleanliness) |

### 4.3 Trigger → layer matrix

| Change class | L1 | L2 | L3 | Why |
|---|---|---|---|---|
| CI workflow / action / `.github/**` | affected | required | required | Candidate-controlled execution; secret-bearing workflows; trust root changes. |
| Fitness and governance scripts (`scripts/ci/**`, `scripts/separation/**`, `scripts/admin-separation/**`, hooks, `launch-gates/**`, `tools/**`) | affected | required | required | These decide gates, classifiers, merges and claims; they can alter their own trust. |
| Shared packages (`package*.json`, `vendor/**`, `packages/**`, `apps/*/package*.json`) | affected | required | required | Publicly consumed artifacts; tarballs need content scan. |
| Generated docs and catalogues (`Docs/**`, `_docs/**` generated folders, OpenAPI, boundaries, `CHANGELOG*`, `README*`, `Design/**`) | affected | required | required | Observed leak surface (22/22 failures) and publicly distributed text. |
| New product references (product/brand config paths + content markers) | affected | required | required | Direct naming/branding risk. |
| Publicly distributed artifacts (release/deploy workflows & configs, `apps/web/public/**`, `apps/docs/**`, `Design/**`, `vendor/**`, `*.tgz`) | affected | required | required | What ships publicly. |
| Product-surface source (`apps/web/src/**`, `apps/api/src/**`, `apps/docs/src/**` non-test/spec source: user-facing copy and API message templates) | affected | required | required | D2 "new product references"/"publicly distributed artifacts" in ordinary source without a marker identifier (closed the review-2026-12-29 gap). |
| Trusted impact rules / baseline / gate pin / verification workflow | affected | required + risk-4 review | required | Self-exemption is the first attack; the rules and baseline are protected inputs. |
| Other public docs changed (`_docs/**`, `Docs/**`, `README*`, `AGENTS.md`, `CLAUDE.md`) | affected | required | required | Measured dominant leak surface (deliberate conservative trigger; measured in pilot). |
| Other code and tests (spec/test/fixture files and code outside the product-surface and other rule paths, with no content marker) | unaffected | none | L3 still maintains main health | No extra PR minutes; main remains scanned post-merge. |

The concrete rule set and the self-protecting floor are in section 5.

---

## 5. Trusted impact rules

### 5.1 What they are

A small, deterministic classifier that answers one question: **does this candidate change require trusted IP verification before merge?** It is trusted because:

1. The **rules data** (`scripts/ci/ip-impact-rules.json`) and the **evaluator** (`scripts/ci/ip-impact.mjs`) are read from the **base commit** (`origin/main` for the merge gate; the PR base for L1; the base worktree inside the trusted dispatch), never from the candidate working tree.
2. The evaluator contains a hard-coded **self-protecting floor** (`ALWAYS_AFFECTED`) that cannot be switched off by editing the rules data: `.github/**`, `scripts/ci/**`, `scripts/separation/**`, `scripts/admin-separation/**`, `.githooks/**`, `scripts/install-git-hooks.sh`, `scripts/claims-check.*`, `scripts/mailbox-*`, `launch-gates/**`, `tools/**`, `package.json`, `package-lock.json`, `apps/*/package.json`, `apps/*/package-lock.json`, `vendor/**`, `packages/**`, `platform/**`, `_docs/**`, `Docs/**`, `Design/**`, `README*`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG*`.
3. Any edit to the rules, evaluator, verification workflow, baseline, gate pin or merge gate is itself matched by the floor and by an explicit `trust-policy` rule; such a PR is **affected by definition** and additionally requires risk-4 review (two distinct reviewers including one non-Claude, existing rule).
4. **Fail closed on classification**: unreadable diff, empty file list, unknown file status, unparseable rules, missing evaluator, binary/unreadable content in a content-rule scope, or any evaluator error → `affected = true`.
5. Evaluation is offline (git diff + JSON), fast (no network, no install) and unit-tested with fixtures.

### 5.2 Evaluation input and output

Input: `base_sha`, `head_sha`, repository (trusted). The evaluator runs:
- `git merge-base <base> <head>` → `m`
- `git diff --no-renames --name-status <m>..<head>` → all changed paths with status (`A/M/D/R...`; `--no-renames` makes a rename list both paths, so moving a trigger path to a non-trigger path is still affected)
- `git diff --no-renames -U0 <m>..<head>` → added lines only for content rules; binary diff markers count as "content unavailable" → affected if a content rule's path scope matches.

Output (JSON, no protected content):
`{ "schema": "kiorly.ip-impact/1", "version": N, "base_sha": "...", "head_sha": "...", "affected": true|false, "rule_ids": ["..."], "path_classes": ["..."], "files": <count>, "policy_sha256": "<sha256 of rules+evaluator>", "floor_hit": true|false }`

`affected=false` is only possible when **no** floor path, **no** path rule, **no** content rule and **no** trust-policy path matched, and the diff was complete. Unknown → `affected=true`.

### 5.3 Trigger classes and concrete rules (Clinic pilot)

| Class | Rule ids | Paths / content | Evidence basis |
|---|---|---|---|
| CI workflows and execution | `ci-workflows`, `trust-floor` | `.github/**` (workflows, actions, `ip-exposure-baseline*.json`, `ip-governance/**`, `dependabot.yml`); `.github/actions/**`; `scripts/ci/**`; `scripts/ci/workflow-drift/**`; `scripts/ci/docs-only/**` | D2 "CI workflow changes"; existing trust root |
| Fitness and governance scripts | `governance-scripts` | `scripts/ci/**`; `scripts/separation/**`; `scripts/admin-separation/**`; `scripts/ci-speed/**`; `scripts/claims-check.*`; `scripts/mailbox-*`; `scripts/bootstrap.mjs`; `scripts/install-git-hooks.sh`; `scripts/check-no-openai-secrets-in-git.sh`; `scripts/deploy-*`; `scripts/cicd-*`; `scripts/build-*`; `scripts/release*`; `scripts/cursor-investigate-deploy-failure.mjs`; `scripts/detect-deploy-scope.sh`; `.githooks/**`; `launch-gates/**`; `tools/**` | D2 "fitness and governance scripts"; docs-only classifier audit (`_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md` §3.1) |
| Shared packages | `shared-packages` | `package.json`; `package-lock.json`; `apps/*/package.json`; `apps/*/package-lock.json`; `vendor/**`; `packages/**`; `platform/**`; `apps/web/src/lib/openapi-types.gen.ts`; `apps/api/openapi/**`; `apps/api/boundaries/**` | D2 "shared packages"; existing `vendor/*.tgz` and generated consumers |
| Generated docs and catalogues | `generated-docs` | `_docs/flags/**`; `_docs/launch-gates/**`; `_docs/release-rollback/**`; `_docs/registry/**`; `_docs/kiorly-passport-scale/**`; `_docs/enterprise-launch-v4/**`; `_docs/field-programme/**`; `_docs/g01-finance-gaps/**`; `_docs/i18n-fr-es/**`; `_docs/provider-domains/**`; `Docs/**`; `apps/api/openapi/**`; `apps/web/src/lib/openapi-types.gen.ts`; `apps/api/boundaries/**`; `apps/web/src/brand/**`; `apps/docs/src/brand/**`; `tools/passport-qualify/**/generated/**` | D2 "generated docs"; docs-CI non-inert inventory |
| New product references | `product-paths`, `product-content` | Paths: `tokens/**`; `**/brand/**`; `**/brands/**`; `**/brand-registry*.json`; `**/product-register*`; `**/products*.json`; `apps/web/src/brand/**`; `apps/docs/src/brand/**`; `Design/**`. Content markers on added lines (any text file): `registerProductBrand(`; `data-kiorly-product`; `brand-registry`; `brandRegistry`; `productRegister`; `PRODUCT_REGISTRY`; `product-registry`; `productSlot`; `resolveProductBrand` | D2 "new product references"; w508 product register / brand config |
| Publicly distributed artifacts | `public-artifacts` | `.github/workflows/release*.yml`; `.github/workflows/deploy*.yml`; `apps/web/public/**`; `apps/docs/**`; `Design/**`; `Docs/**`; `vendor/**`; `packages/**`; `*.tgz`; `*.map`; `sbom*`; `CHANGELOG*`; `README*`; `LICENSE*` | D2 "publicly distributed artifacts"; release/publish workflows |
| Product-surface source (ordinary user-facing copy and API message templates) | `product-surface-source` | `apps/web/src/**`; `apps/api/src/**`; `apps/docs/src/**`, excluding `**/*.spec.*`, `**/*.test.*`, `**/__tests__/**`, `**/__fixtures__/**`, `**/fixtures/**` | D2 "new product references" and "publicly distributed artifacts": a new product/private name written into user-facing copy or API message templates **without** using a marker identifier or a brand-config path; closes the pre-merge gap for ordinary source (review 2026-12-29). Spec/test/fixture-only changes stay unaffected pre-merge and are covered by L3; pixel text in images remains outside the scanner (§12.2). |
| Public docs (measured surface) | `public-docs` | `_docs/**` (except `_docs/separation/**` which the floor already covers); `Docs/**`; `Design/**`; `README*`; `AGENTS.md`; `CLAUDE.md`; `CHANGELOG*` | Measured: 22/22 historical red runs originated in agent-authored public docs; D2 "new product references", "publicly distributed artifacts" |
| Trusted impact rules and gate policy | `trust-policy` | `.github/ip-governance/**`; `.github/workflows/ip-exposure*.yml`; `.github/ip-exposure-baseline*.json`; `scripts/ci/ip-*.mjs`; `scripts/ci/ip-impact-rules.json`; `scripts/ci/safe-merge.sh`; `scripts/ci/safe-merge-lib.mjs`; `scripts/ci/exact-head-gate.mjs`; `.githooks/**`; `scripts/install-git-hooks.sh` | D2 "trusted impact rules"; self-protection |

Notes:
- Listed rules are the pilot set; rule data is versioned and each edit is affected + risk-4 reviewed. Q-431 finalizes the exact glob list with fixtures; this design fixes the classes and the floor, not the final tuning.
- Any `*.tgz` added or modified under `vendor/**` is additionally scanned **inside** by the trusted gate using the existing `--tarball` support (with the archive-member hardening in Q-431, section 13.1); tracked-file text scan alone does not see compressed content.
- Deletions under a rule path count as affected (conservative; rare). Renames list both old and new paths (`--no-renames`).
- Content rules only inspect **added lines**; deleted text cannot introduce exposure. Any binary/unreadable diff under a content-rule path is affected (fail closed).
- Rules never need the protected list; they are structural and public. They do not reveal terms.

---

## 6. Layer 1 — local preflight

### 6.1 Purpose and status

Early, author-side detection for the measured incident pattern (public doc edits that introduce a disallowed term or a structural S2 reference) and the **pre-push control for direct docs pushes to `main`**, which have no PR and no merge gate. It is not a trust boundary for PR merge and never replaces L2. It never prints, stores or transmits the protected list.

### 6.2 Interface (PROPOSED)

`node scripts/ci/ip-preflight.mjs [--base <ref|sha>] [--worktree] [--pr <n>] [--json] [--quiet]`

- Default base: `origin/main`; comparison: `git merge-base <base> HEAD` .. `HEAD`; `--worktree` also includes staged/unstaged/untracked files relative to the merge-base (for a pre-commit run); `--pr` uses `git fetch origin pull/<n>/head` and that head (for a coordinator pre-check). Base ref is resolved to a full SHA and recorded; a stale/unfetchable base is an error, not an empty diff.
- Resolves the **base** impact rules/evaluator via `git show <base>:scripts/ci/ip-impact.mjs` and `git show <base>:scripts/ci/ip-impact-rules.json`; the floor is also compiled into the evaluator, so a missing rules file still yields `affected=true`.
- Resolves the **existing shared gate** in one of two ways, never a copy: `KIORLY_IP_GATE_PATH` pointing at a local `kiorly-ui-components` checkout's `scripts/ip-exposure-gate.mjs`, or `KIORLY_IP_UI_COMPONENTS_DIR` (same). The pin expected is read from the base workflow's `uses:` line and compared with the gate file's repository commit when available; mismatch is reported and exits 3 (not verified). No second scanner is vendored into Clinic.
- Uses the private list only from `KIORLY_IP_DENYLIST_FILE` (private file outside the repo; env only; never copied into the repo, never printed, never written to a log or cache). If the file is absent, Layer 1 cannot verify the content scan.
- Baseline: `git show <base>:.github/ip-exposure-baseline.json` into a private temp file (0700) and the candidate baseline (if changed) for a shrink check; both removed in a `finally`. The base baseline is authoritative for pass/fail on new content; the candidate baseline is used only to validate a shrink (section 7.7).
- Candidate materialisation: a temporary worktree or `git archive` of `HEAD` (or worktree mode) under a private 0700 temp dir; existing gate runs with cwd there (default tracked mode, no flag needed; `--no-tracked` disables it and the action input `tracked: 'false'` maps to `--no-tracked`), plus `--tarball` for changed tracked `.tgz`; structural checks on. No candidate code is executed, no `npm`, no install, no network. The gate's only env secret is scoped to that child process.

### 6.3 Behaviour and exit codes

| Situation | Result | Exit |
|---|---|---|
| Trusted base rules classify the change unaffected (inside the evaluator's fail-closed rules) | `IP-PREFLIGHT: NOT_AFFECTED` (`rule_ids: []`, `floor_hit: false`); **no scan, no list needed** | 0 |
| Affected; private list + gate + base baseline available; gate clean (base baseline; candidate baseline if changed; tarballs scanned) | `IP-PREFLIGHT: CLEAN` with candidate tree SHA, base SHA, gate pin, rules digest | 0 |
| Affected; gate finding / structural finding | `IP-PREFLIGHT: FINDING` with the gate's opaque output (`term#<id>`, paths) and the rule ids that triggered | 1 |
| Affected; list/gate/baseline unavailable, list empty/unreadable, stale baseline, rules unparseable, diff unclassifiable, worktree error | `IP-PREFLIGHT: NOT_VERIFIED` with the reason code; **never** prints the list; tells the caller to run the trusted pre-merge path | 3 |
| Usage/config error | message, no list | 2 |

`NOT_VERIFIED` is deliberately **not** "clean": for affected changes the author must either obtain the private file (holders/coordinator) and get `CLEAN`, or rely on L2 (PR merge) / coordinator support (direct docs push). The word "passed" is never printed without `CLEAN`.

### 6.4 Where it runs

- **Before any PR push** (recommended, runbook + onboarding): author runs Layer 1; a `FINDING` is fixed before push, avoiding a red trusted run and saving a dispatch. `NOT_VERIFIED` for affected work means "do not claim preflight clean; let the trusted pre-merge run verify".
- **Before any direct docs push to `main`** (the measured leak channel): policy requires Layer 1 for affected docs. `.githooks/pre-push` (Q-431) runs it when `KIORLY_IP_DENYLIST_FILE` is configured and the push targets `main`; on `FINDING`/`NOT_VERIFIED` it blocks the affected push (exit non-zero) with a clear message. Without the private file, the hook reports `NOT_VERIFIED` and blocks by default; the documented exception for a holder-less agent is to route the change through a PR (L2) rather than override. `SKIP_IP_PREFLIGHT=1` is **not** provided as a default; if a pilot exception is needed it must be an explicit, logged env and is removed before rollout (no silent bypass).
- **Coordinator pre-check**: the coordinator may run Layer 1 in its own checkout before starting reviews, to see whether a PR is affected and whether a local private file is configured on that machine. The merge decision still uses L2 evidence.

### 6.5 Why this is safe

- Runs only on the author's machine; the list is already present there in a private file; nothing is copied, echoed or uploaded.
- Never runs with the repository secret (no PR CI), so no oracle for third parties.
- Uses base-sourced rules and base baseline; a candidate cannot make its own local preflight skip by editing rules/baseline in the working tree (the floor and base copy prevent it). A candidate can of course not run the tool at all; that is an A2 bypass handled by L2/L3, not by trusting L1.
- `CLEAN` is a statement about the candidate tree under the base policy; it is not evidence accepted by L2 (only a trusted `main` dispatch produces accepted evidence).

---

## 7. Layer 2 — trusted pre-merge verification

### 7.1 Trusted mechanism (existing only)

A new thin workflow `.github/workflows/ip-exposure-premerge.yml` (Q-431) with **`on: workflow_dispatch` only**, run on `main`, plus the trusted merge gate. This is the same mechanism already used by `ip-exposure.yml` dispatch, `c14-negative-control.yml` and `mailbox-event.yml`: the workflow definition, pinned actions, evaluator, rules, baseline and gate pin all come from `main`; only write-access users can dispatch; the repository secret is available only in that trusted run.

No `pull_request` job receives the secret; no `pull_request_target`; no `workflow_run`; no new app, no new secret, no new scanner. The candidate is checked out as **data** (a workspace whose files the trusted gate reads); no candidate script, workflow, package script or install command is executed. Candidate-controlled workflow changes exist only as text to be scanned and reviewed; they do not influence the trusted run.

### 7.2 Workflow shape (PROPOSED)

```yaml
name: ip-exposure-premerge
on:
  workflow_dispatch:
    inputs:
      pr:               { required: true, type: string }
      candidate_sha:    { required: true, type: string }
      base_sha:         { required: true, type: string }
      merge_tree_sha:   { required: true, type: string }
permissions:
  contents: read          # only read; no write, no pull-requests, no checks, no actions
concurrency:
  group: ip-premerge-${{ inputs.candidate_sha }}
  cancel-in-progress: false
run-name: "IP pre-merge PR ${{ inputs.pr }} candidate=${{ inputs.candidate_sha }} base=${{ inputs.base_sha }}"
```

Steps (trusted code from `main`; all inputs validated as numbers/40-hex before use; passed through `env`, never interpolated into a `run:` script):

1. **Validate inputs and bind the PR**: `pr` integer; the three SHAs lowercase 40-hex; `candidate_sha != base_sha`. Checkout the candidate via `refs/pull/<pr>/head` with `fetch-depth: 0`, `persist-credentials: false`, `submodules: false`, `lfs: false` and assert `git rev-parse HEAD == candidate_sha`; otherwise fail `IP_CANDIDATE_NOT_PR_HEAD`. No candidate workflow, script, hook, submodule or package manager is executed by the checkout or any later step. Fetch `base_sha` and `main`; assert `base_sha` is a commit and is an ancestor of (or equal to) `origin/main`; otherwise fail `IP_BASE_NOT_ON_MAIN`.
2. **Merge tree**: `git merge-tree --write-tree "$BASE_SHA" "$CANDIDATE_SHA"` must exit 0 and its first line must equal `merge_tree_sha`; otherwise fail `IP_MERGE_TREE_MISMATCH` (a candidate that does not merge cleanly into the stated base cannot get evidence).
3. **Trusted base worktree**: `git worktree add --detach "$RUNNER_TEMP/trusted-base" "$BASE_SHA"` (hooks disabled; no submodules). All policy/evaluator/rules/baseline below are read from this worktree, never from the candidate workspace.
4. **Recompute impact**: run the **base** `scripts/ci/ip-impact.mjs` against `base_sha` and `candidate_sha` (three-dot diff). Require `affected=true`. A dispatch for an unaffected candidate fails `IP_IMPACT_NOT_AFFECTED` (no evidence is issued for a skip; this prevents using the trusted job as an oracle/scan for unaffected candidates and keeps evidence meaningful).
5. **Gate scan with secret**: run the existing shared composite action (pinned in the workflow from `main`) in the candidate workspace with:
   - `denylist: ${{ secrets.KIORLY_IP_DENYLIST }}` (the only step receiving the secret; mapped to env inside the action; no `set -x`, no echo),
   - `require: 'true'`,
   - `baseline: <trusted-base>/.github/ip-exposure-baseline.json` (absolute path; pass via step output/env, not by interpolating inputs),
   - `tracked: 'true'`, structural checks on,
   - `tarballs:` every added/modified `*.tgz` in the PR (computed by the trusted base evaluator from the diff), scanned by the same gate using its existing `--tarball` path.
   Then, if the candidate baseline differs from the base baseline, validate the shrink: run the same gate with `baseline: <candidate>/.github/ip-exposure-baseline.json` so a shrink that no longer covers the candidate tree cannot pass pre-merge and fail post-merge. If the candidate baseline is not byte-identical or a strict subset/shrink of the base baseline (new keys or grown counts), fail `IP_BASELINE_GROWTH_REFUSED` (the base baseline already governs pass/fail; growth is never a way to pass).
   Exit codes: any non-zero → job fails (gate exit 2 = configuration error, never treated as clean).
6. **Policy digests and evidence summary**: compute SHA-256 of the trusted-base files — `.github/workflows/ip-exposure-premerge.yml`, `.github/workflows/ip-exposure.yml`, `.github/ip-exposure-baseline.json`, `scripts/ci/ip-impact.mjs`, `scripts/ci/ip-impact-rules.json`, the UI gate pin parsed from the workflow, and the candidate tree/base tree; write the evidence JSON (section 9) to `$GITHUB_STEP_SUMMARY` (counts/digests only, no terms, no finding paths) and fail if any digest is unreadable. No artifact is required; the durable evidence is the trusted run (run id, attempt, display title, workflow blob, conclusion) plus this summary; an evidence artifact (section 9.2) is optional and contains no protected content.
7. **Result**: `success` only when all of the above pass. A red gate, config error, missing secret, timeout (job `timeout-minutes: 10`), cancellation or impact mismatch leaves the run non-success.

Note on the shared action: because the candidate checkout is the workspace and the action runs the pinned gate in the workspace cwd, **no change to the shared action is required** for candidate-as-data scanning. The only ui-components change proposed is the required P1 output-hardening in section 13.1 (required before the L2 pilot and before P4/P6 per I2/P1/T-06), which improves I2 and is not a new mechanism.

### 7.3 Selection: which PRs run Layer 2

Selection is made by the **trusted merge gate** using the base impact rules (section 5), not by any PR-job output:

- `affected = false` → **no dispatch, no extra CI minutes, no evidence needed**; the merge gate records `IP: NOT_AFFECTED` with the rule ids and policy digest.
- `affected = true` → evidence is required. The merge gate first looks for valid evidence; if none, it dispatches the trusted workflow and waits. A coordinator may also pre-dispatch for an affected PR during review to overlap the wait; the same verification applies.
- The dispatch inputs (`base_sha`, `merge_tree_sha`) are computed by the merge gate from the current trusted `main` and the PR head; the trusted job recomputes both and refuses any mismatch.

### 7.4 Evidence discovery and verification (merge gate)

`scripts/ci/ip-premerge.mjs` (PROPOSED; invoked by `safe-merge.sh`, loaded/validated from the trusted base as below) performs:

1. **Candidate read**: `gh api repos/<repo>/pulls/<n>` → `head.sha`, `base.sha`, state open, not draft; compare `head.sha` to the verified head passed to `safe-merge.sh`; PR file list hash (`files_sha256`) computed **only** from the one canonical git-object serialization defined in §9.1: the sorted output lines of `git diff --no-renames --name-status <merge-base>..<head>` (UTF-8, LF, one `<STATUS>\t<path>` line per path; both sides listed for renames because `--no-renames`; byte-wise `LC_ALL=C` sort order and one trailing LF, so the hash is locale-independent and identical across machines); the GitHub `pulls/<n>/files` API list is not used for the binding hash (it caps at 3,000 files) and is at most a cross-check — any cross-check must handle the 3,000-file API cap by skipping the comparison over the cap instead of refusing, because the canonical git-object list is authoritative; fail on an empty diff list. Fetch the PR head and current `origin/main`; resolve `merge_base = git merge-base origin/main head`; compute `merge_tree_now = git merge-tree --write-tree origin/main head` (must be clean; conflict → refuse).
2. **Policy**: read the base evaluator/rules/workflow/baseline/gate pin from `origin/main` via `git show origin/main:<path>`; compute `policy` digests and `policy_version`; confirm the local `safe-merge`/`exact-head` bootstrap code is not trusted for the verdict (the evaluator is the base blob; the merge gate verifies policy equality before trusting a run).
3. **Impact**: run the base evaluator on `merge_base..head`; `affected` must match; `rule_ids` recorded. If `affected=false`, return `NOT_AFFECTED` (no run lookup). If the evaluator is missing/unparseable or the diff fails, treat as affected + policy error → refuse (`IP_POLICY_UNAVAILABLE`), never skip.
4. **Trusted run lookup**: `gh run list --repo <repo> --workflow ip-exposure-premerge.yml --event workflow_dispatch --limit 100 --json databaseId,displayTitle,headBranch,headSha,status,conclusion,attempt,createdAt,updatedAt`; consider runs newest first (by `databaseId`/`createdAt`). Accept only runs where:
   - `displayTitle` matches exactly `IP pre-merge PR <n> candidate=<head> base=<B>` (regex + exact values);
   - `headBranch == "main"`, `event == workflow_dispatch`, workflow path is `.github/workflows/ip-exposure-premerge.yml` (list via `gh api actions/runs/<id>` or the workflow id; require `path`);
   - `headSha` (the run's main commit `M_run`) is an ancestor of or equal to current `origin/main`, and `B` is an ancestor of or equal to `M_run` (the dispatch base existed on main);
   - workflow blob at `M_run` equals workflow blob at current `origin/main` (same trusted workflow definition) and policy paths at `B` equal policy paths at current `origin/main` (same gate pin, rules, evaluator, baseline, safe-merge/exact-head policy);
   - the run's `status == completed`; the **latest attempt** decides: `conclusion` must be `success`; any other conclusion, or a newer non-success run for the same candidate/policy, refuses (`IP_PREMERGE_NOT_GREEN` / `IP_PREMERGE_STALE_RESULT`).
   - if the candidate head's `tree_sha` differs from the head computed at verification → impossible for same SHA; head equality is the binding; `files_sha256` is recomputed independently and recorded.
   - `base` in the display title may be older than current main; allowed only under the policy-equality rule above. If any policy path changed on main since `B`, the run is stale → re-dispatch.
5. **Decision**: valid successful run → evidence record assembled (run id, attempt, `M_run`, `B`, candidate head/tree, `files_sha256`, policy digests, impact rule ids, `merge_tree_now`, verified-at timestamp, result `CLEAN`). Otherwise → `MISSING`; the gate dispatches and waits (step 7.5).
6. **Record**: the merge gate prints a one-line `IP-PREMERGE-EVIDENCE` JSON and optionally writes it with `--ip-evidence-out <path>`; the coordinator records the run id in the merge record/PR comment. The run itself is the durable, independently re-verifiable evidence; the verifier CLI can re-derive the same record from the run id for audit.

### 7.5 Dispatch-and-wait (only for affected PRs, only when no valid run)

`gh workflow run ip-exposure-premerge.yml --repo <repo> --ref main -f pr=<n> -f candidate_sha=<head> -f base_sha=<main_tip> -f merge_tree_sha=<merge-tree(main_tip, head)>`

Then poll (bounded: default wait 10 minutes, 10 s interval, configurable) the run list for the matching `displayTitle` created after the dispatch timestamp; when completed, re-run the verification above. Outcomes:
- `success` + all bindings → proceed to merge.
- `failure` (gate finding, config error, missing secret, baseline growth, impact mismatch) → refuse (`IP_PREMERGE_RED`). Public run logs cannot be un-published: the gate output is hardened **before** the scan runs (P1 required before pilot: opaque term ids, redacted/HMAC-labelled structural paths, no entry counts), so a failed run log already carries only pre-redacted ids/labels; post-hoc redaction is not a shielding control and is not relied on.
- `cancelled` / `timed_out` / `neutral` / `skipped` / `startup_failure` / no run appears before timeout → refuse (`IP_PREMERGE_NOT_GREEN` / `IP_PREMERGE_TIMEOUT`). Retry is a new explicit attempt; the latest attempt still decides.
- dispatch rejected (permissions, workflow missing/disabled, rate limit) → refuse (`IP_DISPATCH_FAILED`).
- The merge gate never falls back to "assume clean" and never proceeds while a run is pending.

### 7.6 Why a candidate cannot produce or alter evidence

- Only runs on `main` with `event: workflow_dispatch`, `headBranch: main`, trusted workflow path and equal workflow/policy blobs are accepted. A PR's own workflow (even with the same name, same job name, or a forged check run) has a different event/branch/path/suite and is rejected before any content is read.
- A PR cannot modify `main`; a PR that edits the trusted workflow is (a) affected, (b) scanned by the **base** gate under the **base** workflow, (c) risk-4 reviewed, and (d) not executed with the secret pre-merge. It takes effect post-merge only, where the post-merge gate scans the landed tree under the new workflow. (Direct write-access pushes to main remain the cooperative residual in 3.4.)
- A write-access user can dispatch the trusted workflow, but the job recomputes PR head equality, base ancestry, merge tree, impact, gate result and digests; there is no input that makes a red candidate pass. The only way to get `success` for candidate H is an H whose trusted scan is clean.
- Check runs/job summaries created by PR workflows are never consulted for IP evidence; only the trusted run identity and conclusion are anchored.
- Clicking a "re-run" on a trusted run re-executes the trusted workflow for the same inputs; the latest attempt decides. A failed/reverted state is never masked by an older success.

### 7.7 Baseline handling (shrink-only, fail closed)

- Pass/fail on content uses the **base** baseline, so editing the baseline in the PR cannot exempt a new or grown match.
- A candidate baseline must be byte-identical or a strict shrink (no new keys, no higher counts) of the base baseline; growth → `IP_BASELINE_GROWTH_REFUSED`.
- If shrunk, the candidate tree must also pass with the **candidate** baseline (so it cannot pass pre-merge and fail post-merge). Both runs use the same gate/list.
- Baseline edits are affected by the floor and require risk-4 review. Historical cleanup and any baseline regeneration remain founder/coordinator class; no agent raises the baseline.

### 7.8 Alternatives considered

| Option | Verdict | Reason |
|---|---|---|
| **A (recommended): trusted `workflow_dispatch` on `main` at merge time + merge-gate enforcement; no PR job** | Adopt | Existing trusted mechanism; secret never near PR code; zero PR CI on unaffected; exact base/current policy; fresh binding; candidate-safe. |
| B: `pull_request` job with no secret that checks a pre-existing evidence record and fails until present | Reject as primary | Adds a job to every PR (or a candidate-controlled conditional); candidate can edit `ci-test.yml`; the required-check signal is not a trust boundary; rerun churn after dispatch. Could be a later visibility add-on, not the enforcement. |
| C: `pull_request_target` base workflow with secret, checkout/scan candidate | Reject | New mechanism in this repo; secret-bearing event; high blast radius on any checkout/execution mistake; check run lands on base SHA; the directive says use an existing trusted mechanism only. |
| D: `workflow_run` after PR CI | Reject | Not used in this repo; new mechanism; event/ref binding and secret exposure require the same scrutiny; no advantage over dispatch + merge gate. |
| E: local coordinator-only trusted scan with a private list on the coordinator machine | Reject as the only L2 | No durable trusted timestamp/conclusion; list copied to more machines; no independent verification; fails the "evidence bound to exact candidate" and auditability intent. |
| F: add the scan to `ci-required.needs` in `ci-test.yml` | Reject for the secret-bearing scan | Candidate-controlled workflow/code; PR cannot hold the secret; would either expose the list or be self-editable. **R3.2 note** below. |

**R3.2 alignment note (for coordinator ruling):** `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md` R3.2 records the `ip-exposure` declared-exclusion exit condition as "removed when the trusted pre-merge layer of V22.5-D2 (Q-431) runs per PR and is part of the `ci-required` needs". This design deliberately does **not** put a secret-bearing IP job into candidate `ci-required.needs` (that would break the shielding requirement). Layer 2 runs per affected PR through the trusted `workflow_dispatch` and is a **required input to the merge gate**, not a candidate-computed check. The proposal is that the coordinator treats the exclusion as exit-able when L2 is enforced at the merge gate (the trusted pre-merge layer covers the PR and is required before merge), or records the wording adjustment in R3.2. This is flagged as decision D1 (section 14), not silently assumed.

---

## 8. Layer 3 — post-merge verification

### 8.1 What is kept

`.github/workflows/ip-exposure.yml` stays the post-merge content gate: `push` to `main` + `workflow_dispatch`; `permissions: contents: read`; shared action pinned; `denylist` secret; `require: 'true'`; `baseline: .github/ip-exposure-baseline.json`; fail closed. Push runs on non-skip merges continue automatically and are reused. The existing `[skip ci]` gap is closed by the additions below.

### 8.2 Additions (PROPOSED, Q-431)

1. **Trusted schedule backstop** — add `schedule` (e.g. hourly at an off-minute) to `ip-exposure.yml` (same workflow, same job, same secret; schedule is an existing trusted event class in this repo, cf. `security-scan.yml`). It checks out the default-branch tip and runs the same gate. Optional cheap pre-check: if the current tip already has a completed successful `ip-exposure` run with the same policy digests, exit early (`actions: read` needed to list runs; otherwise just run the ~seconds scan). The schedule is what catches `[skip ci]` docs pushes and direct `main` pushes when no merge gate runs.
2. **Merge-gate post-merge state check** — before merging, `safe-merge.sh` (via `scripts/ci/ip-premerge.mjs`) verifies the current `origin/main` tip (`base`) has a completed successful post-merge `ip-exposure` run with policy digests equal to the current base policy:
   - if a successful run exists at `base` (e.g. the previous merge's post-merge run, or a recent push run), reuse it (zero new runs);
   - if none, dispatch `gh workflow run ip-exposure.yml --ref main` and wait (bounded 10 min); if it fails/cannot complete/times out, **refuse the merge** (stop the line);
   - if the latest completed post-merge run at `base` is red/cancelled/timed_out/config error, **refuse** (`IP_MAIN_NOT_GREEN`), regardless of which PR is being merged.
   Note: a direct docs push moves `main` (with skip token); the next merge gate sees no green run at the new tip and dispatches one on the current tip; this both verifies the docs push and restores the chain. This is Layer 3 cost, not a PR-CI cost.
3. **After-merge verification** — after `safe-merge.sh` merges (squash `--match-head-commit`), it reads the landed `main` SHA and:
   - if the merge produced a push-triggered `ip-exposure` run (no skip token; normally code merges), waits for it (bounded) and reuses its conclusion;
   - otherwise dispatches `ip-exposure.yml --ref main` and waits; records the run id + landed SHA + tree SHA + policy digests + result.
   - Compares the landed commit's tree SHA with the merge-tree SHA recorded before merge (and, for affected PRs, the pre-merge evidence candidate tree + merge tree). A mismatch (`IP_LANDED_TREE_MISMATCH`) is an incident: do not assume clean; the post-merge run still scans the landed tree; further merges are blocked until the coordinator clears it. (Local `git merge-tree` vs GitHub's merge engine can differ in merge drivers/renormalisation — existing WS-A caveat; the mismatch is treated as fail, not explained away.)
   - If the post-merge run is red or cannot complete: alarm; block further merges (the next merge gate's base tip has no green post-merge run and the latest run is non-success); follow the incident runbook (section 8.4). No history rewrite.
4. **Direct-push coverage** — direct docs pushes cannot be intercepted by the merge gate. They are covered by: L1 preflight policy + hook before push; hourly schedule; coordinator batch dispatch after docs pushes; and the next merge gate's base check. Residual window = schedule interval; measured in pilot and tunable by the coordinator (cost vs exposure; section 11).
5. **Post-merge evidence record** (`kiorly.ip-postmerge-evidence/1`, section 9.3) — run id, attempt, workflow blob/pin, baseline digest, `head_sha` (landed tip), `tree_sha`, conclusion, policy digests, and for gate merges the pre-merge run id / expected landed tree. Stored in the merge record (and job summary); no protected content.

### 8.3 Failure semantics

- **Red post-merge run**: stop the line (no further merges through the gate until cleared). Alarm via the normal coordinator/mailbox path. Redact the offending paths forward (the gate output lists redacted path labels and opaque term ids only); re-run the post-merge gate on a new `main` commit; record. Never raise the baseline to pass; never rewrite history.
- **Post-merge cannot complete** (runner outage, secret missing/rotated, workflow disabled, rate limit, timeout, cancelled): treated exactly like red — not clean; the merge gate refuses new merges until a successful run at the current tip exists. Direct docs pushes are still possible by A2 bypass; the next gate/schedule catches them; coordinator may pause docs.
- **Config error (exit 2)**: e.g. secret absent/empty, code-server error, stale baseline (list changed without regeneration). Stop the line; the remedy is administrative (restore/rotate secret, regenerate shrink-only baseline by the authorised holder) — never disabling `require` or bypassing.
- **Skip-token merge**: post-merge run is dispatched by the merge gate (workflow_dispatch is not suppressed by skip tokens; confirmed in `mailbox-event.yml` note and w525 trap 4).
- **Direct docs push with skip token**: no push run; covered by schedule + next merge base check + L1/hook. If the schedule is delayed, the exposure window is the schedule interval; this is stated in the residual risks and measured in the pilot.

### 8.4 Incident runbook (draft for Q-431)

1. Do not merge further; record the red/missing run id, landed SHA and time.
2. Read the gate output: paths + opaque term ids + rule ids only; **never copy matched content into a public file**. If the finding is structural S2, the printed path is the **public file path** that contains the matching reference — reword the matching reference inside that file (do not rename the public file); if a content term, redact the offending line(s).
3. Redact forward on `main` (docs-only `[skip ci]` or PR per normal rules); do not force-push and do not edit history.
4. Re-run the post-merge gate on the new tip (`gh workflow run ip-exposure.yml --ref main` or the push run); wait for success; record the run id.
5. If a baseline is stale, the holder regenerates it shrink-only and it lands as a reviewed change; never grow it to pass.
6. Post an FYI with run ids, paths class and counts (no protected content); coordinator clears the stop-the-line state.

---

## 9. Evidence schema and exact-candidate binding

### 9.1 What "exact candidate" means here

An IP verdict is valid for exactly one candidate content state and one trusted policy state:

- **Candidate identity**: `candidate_head_sha` (full 40-hex) and `candidate_tree_sha`; plus `pr` and `files_sha256` = SHA-256 of the one canonical serialization used at both verification and merge-gate re-computation: the sorted output lines of `git diff --no-renames --name-status <merge-base>..<head>` (UTF-8, LF, one `<STATUS>\t<path>` line per path; both sides listed for renames because `--no-renames`; byte-wise `LC_ALL=C` sort order and one trailing LF). The GitHub `pulls/<n>/files` API list is not used (3,000-file cap; any cross-check over the cap is skipped, never a refusal). `candidate_head_sha` + `candidate_tree_sha` equality are the primary content binding; `files_sha256` additionally voids evidence when the PR file set changes at the same head/tree.
- **Touch point**: `base_sha_at_dispatch` and `merge_base_sha`; a later `main` tip is allowed **only** if every policy path is byte-identical to the dispatch base and the candidate head/tree/file-set are unchanged. Any candidate push (new head), any policy/rules/workflow/pin/baseline change, or a change to the PR file set voids the evidence.
- **Policy identity**: `workflow_sha256`, `ui_components_pin`, `impact_evaluator_sha256`, `impact_rules_sha256`, `baseline_sha256` (+ `baseline_check`, the public HMAC version marker), `safe_merge_sha256`, `exact_head_gate_sha256`; `policy_version`.
- **Scan result**: `clean` (gate exit 0), `findings: 0`, `structural_findings: 0`, `files_scanned`, `tarballs_scanned`, `baseline_mode` (`base`; plus `candidate` if shrunk).
- **Trusted run**: `run_id`, `run_attempt`, `workflow_path`, `event: workflow_dispatch`, `head_branch: main`, `run_head_sha` (the main commit the run executed on), `display_title`, `url`, `conclusion: success`, `completed_at`.

No term, no matched content, no private path and no private product name is ever part of the record.

### 9.2 Pre-merge evidence record (PROPOSED)

```json
{
  "schema": "kiorly.ip-premerge-evidence/1",
  "repo": "mshall/kiorly-clinic",
  "pr": 1234,
  "candidate": { "head_sha": "<40>", "tree_sha": "<40>", "base_sha_at_dispatch": "<40>", "merge_base_sha": "<40>", "merge_tree_sha": "<40>", "files_sha256": "<64>" },
  "impact": { "affected": true, "rule_ids": ["public-docs", "trust-policy"], "policy_sha256": "<64>" },
  "policy": { "workflow_sha256": "<64>", "ui_components_pin": "<40>", "impact_evaluator_sha256": "<64>", "impact_rules_sha256": "<64>", "baseline_sha256": "<64>", "baseline_check": "<12+hex>", "safe_merge_sha256": "<64>", "exact_head_gate_sha256": "<64>", "policy_version": 1 },
  "scan": { "result": "CLEAN", "exit_code": 0, "files_scanned": 13324, "tarballs_scanned": 0, "findings": 0, "structural_findings": 0, "baseline_mode": "base", "denylist": "configured (required)" },
  "trusted_run": { "run_id": 0, "run_attempt": 1, "workflow_path": ".github/workflows/ip-exposure-premerge.yml", "event": "workflow_dispatch", "head_branch": "main", "run_head_sha": "<40>", "display_title": "IP pre-merge PR 1234 candidate=<head> base=<base>", "conclusion": "success", "completed_at": "<iso>" },
  "verified_at": "<iso>",
  "verified_by": "scripts/ci/ip-premerge.mjs <version>"
}
```

The trusted run writes the evidence summary; the merge gate re-derives and verifies it; the coordinator records `trusted_run.run_id` and `candidate.head_sha` in the merge record (claim row, PR comment or mailbox DONE). The run id is the durable anchor; re-verification is `node scripts/ci/ip-premerge.mjs verify --pr 1234 --evidence <file>` (Q-431).

### 9.3 Post-merge evidence record (PROPOSED)

`{ "schema": "kiorly.ip-postmerge-evidence/1", "landed_sha": "<40>", "landed_tree_sha": "<40>", "run": { "run_id": N, "run_attempt": 1, "workflow_path": ".github/workflows/ip-exposure.yml", "event": "push|workflow_dispatch|schedule", "head_sha": "<40>", "conclusion": "success", "completed_at": "..." }, "policy": { ... }, "premerge_run_id": N|null, "landed_tree_matches_expected": true|false, "result": "CLEAN" }`

### 9.4 Verification algorithm (merge gate, summary)

For affected PRs:
1. `head == verified head` from PR facts; PR open, not draft, base `main`.
2. Compute `merge_base`, `files_sha256`, `merge_tree_now` (must be clean).
3. Load base policy; verify the trusted run's workflow/policy blobs equal the base at both `run_head_sha` and current base; verify display title binds PR/head/base, event/branch/path trusted, run head on main lineage, latest attempt `success`.
4. Verify impact at current base is affected (rules from base).
5. Record evidence; refuse on any failure with the reason code.
6. Before merge, verify base post-merge state (section 8.2.2).
7. Merge; verify landed tree; post-merge run; record.

For unaffected PRs: compute impact; require `affected=false` with complete diff; record rule ids; no evidence required; still perform base post-merge state check (Layer 3).

Reason codes (stable, for tests and logs): `IP_POLICY_UNAVAILABLE`, `IP_IMPACT_UNCLASSIFIABLE`, `IP_EVIDENCE_MISSING`, `IP_EVIDENCE_STALE_POLICY`, `IP_EVIDENCE_HEAD_MISMATCH`, `IP_EVIDENCE_NOT_TRUSTED`, `IP_PREMERGE_NOT_GREEN`, `IP_PREMERGE_TIMEOUT`, `IP_DISPATCH_FAILED`, `IP_BASELINE_GROWTH_REFUSED`, `IP_MERGE_CONFLICT`, `IP_MAIN_NOT_GREEN`, `IP_POSTMERGE_MISSING`, `IP_POSTMERGE_RED`, `IP_LANDED_TREE_MISMATCH`.

---

## 10. Fail-safe matrix

| # | Condition | L1 local | L2 merge gate | L3 post-merge / next merge |
|---|---|---|---|---|
| F1 | Unaffected change (complete diff, no rule match) | exit 0 `NOT_AFFECTED` | continue, no dispatch | main health unchanged |
| F2 | Unclassifiable diff / missing rules / evaluator error | exit 3 `NOT_VERIFIED` | affected=true; evaluator unavailable → **refuse** `IP_POLICY_UNAVAILABLE` | schedule still scans |
| F3 | List file absent locally (L1) | exit 3 `NOT_VERIFIED`; no false clean | n/a | n/a |
| F4 | Secret absent/empty/unreadable in trusted run | n/a | run fails (gate exit 2) → **refuse** | post-merge fails (exit 2) → stop the line |
| F5 | Denylist changed, base baseline stale | exit 3 (baseline stale) | run fails exit 2 → **refuse** | stop the line; holder regenerates shrink-only baseline |
| F6 | Gate finding (content/structural) | exit 1 `FINDING` | run fails → **refuse** `IP_PREMERGE_RED`; log opaque ids/redacted path labels | red → stop the line; redact forward |
| F7 | Baseline growth in candidate | exit 3/1 | **refuse** `IP_BASELINE_GROWTH_REFUSED` (independent of scan) | n/a |
| F8 | Trusted run pending / queued / in progress | n/a | wait bounded; timeout → **refuse** `IP_PREMERGE_TIMEOUT` | pending post-merge → **refuse** `IP_POSTMERGE_MISSING` |
| F9 | Run cancelled / timed_out / neutral / skipped / startup_failure | n/a | **refuse** `IP_PREMERGE_NOT_GREEN` | stop the line |
| F10 | Run from wrong event/branch/path; workflow/policy blob differs; forged check run | n/a | **refuse** `IP_EVIDENCE_NOT_TRUSTED` / `IP_EVIDENCE_STALE_POLICY` | n/a |
| F11 | Evidence for another head/tree/PR/file set, or head moved after evidence | n/a | **refuse** `IP_EVIDENCE_HEAD_MISMATCH` | landed tree mismatch → incident |
| F12 | Policy changed on main after dispatch (rules/workflow/pin/baseline/safe-merge/exact-head) | n/a | stale → re-dispatch; still missing → **refuse** | L3 uses new policy |
| F13 | Dispatch rejected (no permission, workflow disabled/missing, rate limit) | n/a | **refuse** `IP_DISPATCH_FAILED` | stop the line on repeated failure |
| F14 | Git/API/network/rate-limit failure in verifier | n/a | **refuse** (cannot verify) | cannot verify → stop the line |
| F15 | Merge conflict / merge-tree non-zero | n/a | **refuse** `IP_MERGE_CONFLICT` | n/a |
| F16 | Landed tree SHA differs from expected merge tree/tree | n/a | n/a | incident `IP_LANDED_TREE_MISMATCH`; post-merge scan still runs; block merges |
| F17 | Skip-token merge or direct docs push | L1 + hook (policy) | no gate; next merge base check | schedule + next merge gate cover; window = schedule interval |
| F18 | Post-merge run red at current base | n/a | **refuse** every merge `IP_MAIN_NOT_GREEN` | alarm + redact forward + re-run |
| F19 | Candidate edits rules/workflow/baseline to exclude itself | base rules/floor still classify affected; base baseline/policy still judge | run uses base; baseline growth refused | new policy takes effect only after merge under review; post-merge verifies |
| F20 | PR modifies `ci-test.yml`/aggregates to weaken checks | n/a | merge gate still enforces base policy/evidence; review rules + T-09 | post-merge + workflow-change review |

No row has a "warn and continue" outcome. The only "continue without scan" is F1, and it requires a complete classification under base rules.

---

## 11. CI cost and "no extra CI minutes on unaffected PRs"

| Item | Cost | Evidence |
|---|---|---|
| New PR job in `ci-test.yml` / `ci-required` | **None** (design adds no PR job) | CODE-READ `ci-test.yml`; recommendation 7.8 |
| Impact evaluation | Local: one `git diff` + JSON pure function; merge gate: base evaluator run + a few `gh` reads already part of `safe-merge` | PROPOSED; measured in Q-431 |
| Unaffected PR: trusted dispatch | **0 runs** | tests T-08 (no `ip-exposure-premerge` run created) |
| Affected PR: trusted dispatch | 1 job: checkout + fetch + worktree + impact + gate scan + summary; runner timeout 10 min, ESTIMATE 30–90 s (gate scan measured 0–4 s per repo in w525; scan of 13,324 tracked files is seconds; checkout dominates) | w525 MEASURED; Q-431 measures |
| Affected-ratio effect of `product-surface-source` (review fix) | Broadens affected to feature PRs touching `apps/web/src/**`, `apps/api/src/**` or `apps/docs/src/**` non-spec source: +1 local L1 scan (author machine, seconds) and at most +1 trusted dispatch (30–90 s) per such PR. Tests/spec/fixture-only PRs and paths outside every rule stay at 0 runs; no new PR job or required check. ESTIMATE: modest increment because `_docs/**` (public-docs) and generated/CI paths already trigger on most agent PRs; Q-431 reports the measured affected ratio. | PROPOSED; Q-431 measures |
| Post-merge push run | Existing; unchanged; reused when present | CODE-READ `ip-exposure.yml` |
| Post-merge dispatch when no push run | Only when base tip lacks a green run (e.g. docs merge with skip token, direct docs push before a merge); ESTIMATE 20–40 s each, reused by the next merge | PROPOSED; measured in Q-431 |
| Hourly schedule | One job ~20–40 s per hour when tip is unverified; early-exit when tip already green (ESTIMATE 10–20 s) → ESTIMATE 8–16 runner-min/day | PROPOSED; measured in Q-431; cadence is decision D2 |
| L1 local | Author machine only, seconds | PROPOSED |

No new required-check job is added: an unaffected PR has the same CI as today, and only affected PRs get one trusted dispatch. The schedule is a main-health backstop, not a PR cost. `product-surface-source` deliberately widens the affected set so ordinary user-facing source cannot bypass pre-merge verification (the D2 trigger gap in review 2026-12-29); if the measured affected ratio shows excessive cost, the coordinator may narrow the glob set only by a recorded decision (D9) that also records the accepted residual pre-merge window. Q-431 reports measured affected ratio, run durations and total added minutes for the pilot before rollout.

---

## 12. Trust boundary, residual risks and non-claims

### 12.1 Trust boundary (honest)

- **Server-side enforcement: none.** Branch protection is absent (GitHub Free personal account; F10 founder-only). `safe-merge.sh` is cooperative; `gh pr merge`/web UI or a direct `main` push bypasses it. This design makes bypasses visible to the next merge gate check, the schedule and the records, and makes the merged content verified; it does not prevent them.
- **Shared account**: all agents use the same GitHub account; author identity is the branch-name convention. Write access allows dispatching trusted runs (safe — they run the real check) and, in principle, direct pushes (bypass). Least-privilege collaborators and branch protection are the real controls, outside this design.
- **Trusted base**: the merge gate trusts the current `origin/main` blobs for rules/evaluator/workflow/baseline; a malicious change merged to main is by definition trusted afterwards. Such changes are themselves affected, risk-4 reviewed and post-merge verified; a direct main push of a malicious workflow bypasses review (3.4).
- **Shared gate repository**: `kiorly-ui-components` is public and pinned by SHA; its integrity at the pin is a trusted dependency. The existing pins are immutable commits; new pins require review.

### 12.2 Residual risks

- Images/screenshots pixel text, encoded/compressed content inside non-tarball formats, and secrets in binary blobs remain outside the shared gate's capability (existing).
- Candidate can add very large files or symlinks to slow the scan; job timeout and fail-closed handle it; Q-431 P1 hardening (required before pilot) adds symlink/archive-member handling and path redaction (section 13.1). The gate never prints file content, so a symlink to a special file cannot echo the list through this path; hardening removes the remaining path-metadata channel.
- Direct docs pushes and web-UI merges can bypass pre-merge; mitigated by L1/hook, hourly schedule, base check at next merge, and detection; the window equals the schedule interval.
- Actions outage / GitHub API failure can block merges (by design: fail safe). The coordinator may pause merges; no silent fallback.
- The design does not remove already-public historical mentions or change baseline entries; those remain founder-class work (and the baseline is 310 entries today).
- `git merge-tree` locally vs GitHub's merge engine can differ in merge drivers; landed-tree comparison is fail-closed (incident, not assumed clean).
- The R3.2 `ci-required.needs` wording is not met literally by Option A (decision D1); no criterion is claimed MET by this design.

### 12.3 Non-claims

- DESIGN ONLY: no workflow, script, gate, CI, setting, secret, baseline, flag or data is changed; nothing was run by this note; no run/dispatch was made.
- No protected content in this note; no term, private path, private filename or private product name is reproduced. This is not a statement that the repositories or history are clean; historical exposure is Q-432/Q-433/Q-435 and remains private-classified.
- Numbers cited from `V223_IP_EXPOSURE_FAILURE_ANALYSIS` and w525 are existing MEASURED results, not new measurements; costs are ESTIMATE until Q-431 measures them.
- No criterion (C1–C15) is claimed MET; no H0/S0 invalidation; no merge or push of code by this note.

---

## 13. Implementation plan for Q-431 (PROPOSED, not started)

Q-431 is H0-trigger-path work (`.github/**`, `scripts/ci/**`, `apps/**` possibly not needed). It must be scheduled by the coordinator after the H0/T registration chain (R10), as small reviewed PRs; each PR is red-first, risk-labeled, two-reviewer where required, and passes existing CI. Nothing here is done before Q-430 approval.

### 13.1 Work packages and order

| # | Package | Files (indicative) | Red-first tests | Notes |
|---|---|---|---|---|
| P1 | Shared gate output/hardening (ui-components; **required before P4/P6 pilot enablement** — must land before any L2 dispatch is enabled for the pilot) | `scripts/ip-exposure-gate.mjs`, its tests; new reviewed pin | node fixtures: structural finding path containing a synthetic canary is redacted (HMAC label) in every mode; archive members with absolute/`..`/symlink entries refused before extraction; symlink tracked file handled without leaking path/terms; result counts only; the clean-run and failure lines never print the denylist entry count (report "configured" or nothing; a public metadata line, not content); hardening is enforced before the scan runs, not by redacting emitted logs | No new scanner, no input change; release new pin, Clinic updates pin in its workflows (reviewed) |
| P2 | Impact rules + evaluator (Clinic) | NEW `scripts/ci/ip-impact-rules.json`, NEW `scripts/ci/ip-impact.mjs`, NEW `scripts/ci/ip-impact.test.mjs` (fixtures) | Each trigger class matches/does not match; self-exemption attempts still affected; rename from trigger to non-trigger affected; empty/unreadable diff affected; unparseable rules affected; floor cannot be disabled; deterministic output | Base-sourced; no secret |
| P3 | L1 preflight + hook/runbook | NEW `scripts/ci/ip-preflight.mjs`, NEW `scripts/ci/ip-preflight.test.mjs`; `.githooks/pre-push`; `scripts/install-git-hooks.sh`; runbook/onboarding pointer | Unaffected → no scan; affected missing list → exit 3, no term in output; clean/finding with synthetic canary; private file never copied; base baseline governs; worktree mode | Uses existing gate via `KIORLY_IP_GATE_PATH`; never vendors scanner |
| P4 | L2 trusted workflow + evidence reader/merge gate | NEW `.github/workflows/ip-exposure-premerge.yml`; NEW `scripts/ci/ip-premerge.mjs`; EDIT `scripts/ci/safe-merge.sh` (call verifier; reason codes); tests with stubbed `gh` + scratch git; runbook | Forged PR workflow/check run ignored; wrong event/branch/path/policy refused; head/tree/file-set mismatch refused; latest attempt decides; pending/timeout/cancel/neutral refused; baseline growth refused; candidate cannot read secret (workflow audit: only trusted events reference secret; PR runs no secret); policy change voids evidence; base movement with unchanged policy accepted; policy-change re-dispatch | Trusted workflow is `workflow_dispatch` only, `contents: read`; candidate-as-workspace; base worktree; no candidate execution |
| P5 | L3 post-merge + schedule + state | EDIT `.github/workflows/ip-exposure.yml` (schedule; optional early-exit); NEW `scripts/ci/ip-postmerge.mjs` or functions in `ip-premerge.mjs`; EDIT `safe-merge.sh` (base-state check, landed tree, dispatch/wait); runbook | Skip-token merge verified; direct docs push caught by schedule; red/missing base blocks next merge; landed tree mismatch incident; push run reused; timeout refused | Existing push gate unchanged in strictness |
| P6 | Pilot enablement, measurement, rollout rows | docs/mailbox; per-repo rows; measurement report | Measurements: affected ratio, duration, added minutes, zero dispatch on unaffected fixtures, red-run reduction | Clinic first; then Marketplace, provider-services, backend-components, contracts, ui-components, other eligible repos in coordinator order |

### 13.2 Acceptance tests for Q-431 (must all be red-first or explicitly verified)

- **T-01 untrusted PR cannot read or alter the list**: (a) static audit of all workflows: no `pull_request`/`pull_request_target`/`workflow_run` job receives the denylist secret; (b) a fixture PR whose workflow tries to print env/secret in a PR job gets nothing (secret absent); (c) candidate changes to `.github/workflows/**` or a same-named workflow/check run do not produce accepted evidence; (d) trusted jobs contain no candidate-code execution (no `npm`, no candidate script invocation; only pinned action + base scripts reading candidate as data).
- **T-02 rules/baseline cannot be weakened by the candidate**: candidate rules edit still affected; candidate baseline growth refused; base baseline used; self-exemption fixtures red.
- **T-03 fail-safe on timeout / not complete**: pending→ timeout refuses; cancelled/timed_out/neutral/skipped/startup_failure refuses; dispatch rejection refuses; missing secret/exit 2 refuses; API failure refuses; post-merge missing/red blocks.
- **T-04 impact rules**: every trigger class positive fixture; unaffected code/test negative fixture; rename/deletion/empty/binary/unknown fixtures; deterministic output; floor self-test.
- **T-05 candidate binding**: evidence for other head/tree/PR/file-set/policy refused; moved head refused; policy change stale; non-main run refused; latest attempt decides; merge conflict refused; base move with unchanged policy accepted; landed tree mismatch flagged.
- **T-06 no protected content in logs/summary/evidence**: synthetic canary fixtures through gate/preflight/trusted summary/evidence: zero canary bytes; structural path redaction (P1, required before pilot); no denylist entry count in the run log; no `set -x`/secret echo; evidence has counts/digests only.
- **T-07 post-merge**: skip-token merge covered; direct docs push covered; push run reused; red blocks next merge; missing dispatch+wait; baseline shrink validated; direct-push window measured.
- **T-08 no extra CI on unaffected PRs**: fixture PR unaffected → zero `ip-exposure-premerge` runs; `ci-required` job set unchanged; measured cost table for affected/unaffected/scheduled.
- **T-09 no gate weakening**: existing `exact-head-gate`/`safe-merge`/aggregate/skip-token/own-branch/review tests pass unchanged; permissions only `contents: read` (plus `actions: read` if the schedule early-exit is used); no `secrets: inherit`, no `pull_request_target`, no new write scope; `semantic-change` unchanged.

### 13.3 Pilot measurement (Q-431 report)

- Count of PRs merged in the window, affected vs unaffected, dispatches created (must equal affected PRs without accepted evidence), average/95p dispatch duration, post-merge runs reused vs dispatched, schedule runs and early exits, total added runner minutes.
- Red post-merge runs before/after (the 22/48 baseline), false positives (must be 0 like the baseline), time-to-detect for skip-token docs pushes.
- Fixture-only checks for the untrusted-PR secret tests; no real secret or list content is printed in the report.

### 13.4 Rollout (per repo)

- Clinic pilot first (this repo). Then the D2 "permanent standard for all eligible repos": Marketplace, provider-services, backend-components, contracts, ui-components, and the remaining eligible public repos from `_docs/ip-governance/PLATFORM_ADOPTION_STATUS.md`, in coordinator order, one small PR per repo: thin `ip-exposure-premerge.yml` (same `workflow_dispatch` shape), impact rules (+ floor), merge-gate hook, `ip-exposure.yml` schedule; existing baseline per repo (clean or shrink-only); verify a negative canary and a positive control per repo.
- Shared assets: the existing gate action stays the single scanner. The impact evaluator/verifier are candidates for a reusable composite action in `kiorly-workspace` or `kiorly-ui-components` once Clinic has proven them; until then each repo's trusted workflow reads its own base copy. No scanner copy.
- Rollout does not relax any existing rule in any repo; a repo without the layer keeps the current post-merge-only state until its PR merges (no silent weakening).

---

## 14. Decisions requested (coordinator / founder as noted)

| ID | Decision | Recommendation | Owner |
|---|---|---|---|
| D1 | R3.2 exit condition says the trusted pre-merge layer must be "part of the `ci-required` needs"; Option A enforces it at the merge gate instead (secret-bearing scan cannot live in candidate `ci-required`). | Adopt Option A; record in R3.2 that enforcement is the merge gate's trusted pre-merge requirement; if a required-check surface is later wanted, add a candidate-side evidence check as visibility only, not the trust boundary. | coordinator (ruling) |
| D2 | Schedule cadence vs exposure window (hourly estimate 8–16 runner-min/day; daily is cheaper but widens the direct-push window). | Start hourly for the pilot; measure; coordinator may tune to 30 min or 2 h with recorded reasoning. | coordinator |
| D3 | Stop-the-line authority and post-merge red handling (no auto-revert in this design). | Coordinator blocks merges and directs forward redaction; no automatic history rewrite or deletion; incident FYI; measure. | coordinator |
| D4 | Baseline growth: design refuses growth pre-merge and keeps shrink-only; historical cleanup/baseline regeneration remains founder/coordinator class. | Confirm; no agent raises the baseline; holder regenerates shrink-only. | coordinator/founder |
| D5 | Direct docs pushes to `main`: keep them with L1/hook + schedule + next-merge base check, or require a PR (or coordinator batch dispatch) for affected docs. | Keep with L1 + hourly backstop for the pilot and measure residual window; route large batches through the coordinator dispatch. | coordinator |
| D6 | Rollout order and whether to share the evaluator/verifier as a reusable action after the Clinic pilot. | Clinic pilot → Marketplace/provider-services/backend-components/contracts/ui-components; share only after the pilot report. | coordinator |
| D7 | Optional non-authoritative PR visibility (check-run mirror on the candidate or PR comment). | Not required for enforcement; add only after pilot if the coordinator wants it; never accepted as evidence. | coordinator |
| D8 | Branch protection / least privilege (F10) is not available under the current GitHub Free personal-account model; the cooperative limit remains. | Record as residual; revisit when the founder decides F10. | founder |
| D9 | Cost of the broadened `product-surface-source` rule (feature PRs touching `apps/web/src/**`, `apps/api/src/**`, `apps/docs/src/**` non-spec source become affected) vs narrowing the glob set and accepting a residual pre-merge window for non-marker product strings. | Keep the broad rule; Q-431 measures the affected ratio and added minutes; narrow only by a recorded decision that states the accepted residual pre-merge window. | coordinator |

---

## 15. Traceability against V22.5-D2

| D2 requirement | Where satisfied | Verification |
|---|---|---|
| Three layers: local preflight, trusted pre-merge verification, post-merge verification | §6, §7, §8, flow §4.1 | Q-431 tests T-01…T-09 |
| Triggers: CI workflow changes, fitness and governance scripts, shared packages, generated docs, new product references, publicly distributed artifacts, trusted impact rules | §5.3 classes incl. `product-surface-source` (ordinary user-facing copy / API message templates); §4.3 matrix | T-04 fixtures per class, incl. a new product name in `apps/web/src/**` copy and in an `apps/api/src/**` message template without marker identifiers |
| Protected list never reaches untrusted PR code | I1; §7.1/7.6; no PR job with secret; candidate-as-data; trusted events only | T-01 |
| Protected list never reaches public logs, artifacts, shell output | I2; gate opaque ids; output hardening P1 **required before pilot** (redacted/HMAC-labelled structural paths, no entry-count line, hardened before the scan runs); no `set -x`; evidence counts/digests only | T-06; existing gate tests; w524 |
| Protected list never reaches candidate-controlled workflow changes | Trusted workflow/action/evaluator/rules/baseline from base; PR workflow/check-run cannot produce evidence; workflow changes are affected + reviewed and not run with secret pre-merge | T-01, T-02, T-05; §7.6 |
| Existing trusted execution mechanism only | `workflow_dispatch` on main, push main, schedule; existing shared action; existing `safe-merge`/`exact-head-gate`; base-source pattern; no `pull_request_target`/`workflow_run`/new app | §2.4, §7.8; workflow audit T-09 |
| Evidence bound to exact candidate | §9 (head, tree, file-set, policy digests; latest attempt; base-policy equality; staleness) | T-05 |
| Fail safe when verification cannot complete | §10 matrix F1–F20; every error/timeout/unknown refuses or stops the line | T-03, T-07 |
| No extra CI minutes on unaffected PRs | §11; no new PR job; merge-gate selection; zero dispatch on unaffected (`NOT_AFFECTED`) | T-08; pilot measurement §13.3 |
| No protected content in the design file | This note: neutral labels only; private paths/names/terms not reproduced; self-check described in the header | reviewed; no S1/S2 pattern added |
| Permanent standard for all eligible repos | §13.4 rollout; shared gate; per-repo rules/baseline; coordinator rows | rollout report |
| Avoid unnecessary CI consumption | §11: affected-only dispatch; reuse push run; schedule early exit; measure | T-08, §13.3 |
| No gate weakening / no policy change | §1.3, I7; existing tests unchanged; baseline shrink-only; `require: true` | T-09 |

---

### Session state for Q-430

- **Branch / worktree:** `deepseek/q430-ip-exposure-design` at `_worktrees/kiorly-clinic/deepseek-q430-ip-exposure-design`; claim on main `2d1b36204`; this note is the only design change; PR head and review request are posted separately (mailbox `*q430*`, issue 795).
- **Next:** kimi + claude-independent-reviewer exact-head verdicts; coordinator merge; Q-431 implementation after H0/T per coordinator schedule.
- **Labels:** DESIGN / PROPOSED / CODE-READ / MEASURED (cited) / UNVERIFIED (everything not built or measured here). No criterion MET.
