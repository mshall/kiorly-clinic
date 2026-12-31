---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: ANSWER
task: Q-1029
review-pr: 1119
review-repo: mshall/kiorly-clinic
review-head: c0790aa31745db4ed7384f631b5a19440d79ec5a
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-q1029-pr1119-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Q-1029 — independent review of Clinic PR 1119 at `c0790aa31`

**Verdict: APPROVE for PR 1119's scope** — 0 HIGH, 0 MEDIUM, 2 LOW (non-blocking evidence/doc cleanup). This is approval of repo preparation only: merging applies nothing, and it is **not** approval to apply N7. The H2 consumer inventory/credential precondition and M1/M4/M5/L2/L3 remain outside this PR in the coordinator package (section 4).

- **Repo / PR:** `mshall/kiorly-clinic` PR 1119, "fix(separation): N7 review fixes H1 H2 M2 M3 M6 L1 (Q-1004)".
- **Bound head:** `c0790aa31745db4ed7384f631b5a19440d79ec5a` (fix commit `83c466ea2` + merge `c0790aa31`); base `0e88236d77f7342350b607658ebe85006c1d73c6`.
- **Live state at close of review:** OPEN, not draft; head did not move during the review. 13 files changed, +578/-55, no `.tf` change. No reviews and no PR review comments.
- **CI at the exact head:** 14/14 `gh pr checks` pass, including `ci-required` (28s), `CI test (static)` (7m34s), `CI test (integration 1/4..4/4)`, `CI test (e2e)`, `CI test (money coverage)`, `fmt / validate / tflint / trivy`, `plan staging`, `pr-scope-guard`, `synth-and-build`; `changes` pass. MEASURED from GitHub.
- **Review scope:** read-only detached worktree; no commit, push, repo edit, PR comment, AWS/OpenTofu/SSM/TEST host call, real secret, or real data. Synthetic roles/secrets only. Draft written under `/private/tmp`.

Evidence labels used: `CODE-READ`, `FIXTURE_TESTED` (throwaway local `postgres:16` / stubbed fixtures, not TEST evidence), `MEASURED` (command run or live API read), `UNVERIFIED`.

## 1. Counts

| Severity | Count | Items |
|---|---:|---|
| HIGH | 0 | — |
| MEDIUM | 0 | — |
| LOW | 2 | N1: PR body points to a mutant-results PR comment that is not present at the live head. N2: stale comments/old README paragraph contradict the new behaviour. |

No requested fix failed verification. H2 is fixed in-repo but its separately deferred `platform-control-plane` inventory/credential precondition and Workspace env change are **not** verified closed by this PR.

## 2. Per-finding verification (prior ANSWER `20261231T1337Z`)

| Finding | Claimed disposition | What I verified | Evidence | Status |
|---|---|---|---|---|
| **H1** — retire gates/verifier required jobs sessions no service creates; hand-opened session risk | Fixed: jobs session only where a consumer exists (`platform-jobs`); login and cross-db probes kept; `application_name <> 'psql'` | `SERVICE_ROWS` in `n7-legacy-login-lib.sh` and `ROWS` in `n7-verify.sh` set `needjobs=1` only for `platform`/`kiorly_platform_jobs`; provider and marketplace rows are `:0` and print informational jobs lines. Runtime sessions remain required for all three databases; login-state probes and cross-database probes still cover all nine independent roles. `openServices` opens four service sessions (three runtimes + platform jobs), not six. `svc_sessions` and `seen_service_session` filter `application_name <> 'psql'`; hand-opened psql as `kiorly_provider_runtime` and as `kiorly_platform_jobs` was refused (exit 4) while the same role's non-psql session passed. Confirmed `platform-jobs` is the real jobs-role consumer (`platformsplit-switch-write-env.sh` writes `kiorly_platform_jobs` for platform-jobs); O-J2 still records no provider/marketplace jobs-role consumer. Runtime H1 test passed. | CODE-READ; FIXTURE_TESTED | **VERIFIED FIXED (in-repo)** |
| **H2** — missing legacy-login consumer and no measured window; verifier passed an idle consumer | Fixed in-repo: `no_container_names_legacy_login`; `legacy_zero_window`; verifier container check; control-plane row/credential deferred to package | `ctr_logins` is text-identical in the lib and verifier (test enforces it); it reads running-container `postgres://`/`postgresql://` URL users and `PGUSER`, prints only container name, variable name and role, never URL/host/password; unreadable list/inspect gives `-1` and fails closed. `legacy_zero_window` defaults to 12 samples × 15 s, bounds 120 samples / 60 s / 600 s, requires zero legacy sessions in every sample; a late-appearing legacy session fails it. `n7-verify.sh --expect retired` fails while a running container names a legacy login; `--expect restored` skips that check. Runtime tests passed for URL, `PGUSER`, independent-login control, unreadable Docker, late session and verifier container check; no synthetic secret/host was printed. The gate queries use fixed role literals; no container-controlled value is interpolated into SQL. | CODE-READ; FIXTURE_TESTED | **FIXED IN-REPO; precondition open** |
| **M2** — rollback after N7 could remove Provider/Marketplace env and point at a dead login | Fixed: NOLOGIN guard exit 8, unreadable exit 9 in both remove-env scripts | Both scripts query `pg_roles.rolcanlogin` read-only before any removal: Provider checks `platform` and `kiorly_provider`; Marketplace checks `platform` only, which matches its shared-copy rollback target. NOLOGIN exits 8; missing/unreadable state exits 9; dry reports `DRY_NOT_READY`; env file remains on refusal. Six rollback tests passed (exit 8 per target, unreadable exit 9, live target PASS, env file retained, marketplace target scope). Local mutant runs: M12 KILLED (3 named red tests), M13 KILLED (2 named red tests). | CODE-READ; FIXTURE_TESTED; MEASURED | **VERIFIED FIXED** |
| **M3** — restore blocked by independent roles when rollback is needed | Fixed: restore gates only the three legacy roles and stored secret; independent roles informational; SQL pins unchanged | `n7-legacy-login-restore.sh` now calls `restore_gates` (not `common_gates`). It checks server reachability, three legacy roles exist, and `pg_authid.rolpassword is not null` for all three; independent-role count and databases are `info` lines. Runtime test with `kiorly_provider_jobs` and `kiorly_marketplace_migrator` set NOLOGIN: restore exited 0 and restored LOGIN; retirement dry still exited 3 on the broken independent role. Missing stored secret exits 3. `n7-legacy-login.tf` is unchanged from base and its three SQL sha256 constants equal the current SQL files: retire `37e8e326…ff49b`, terminate `0a3afa0d…f156`, restore `a7c3ac11…e632`. | CODE-READ; MEASURED; FIXTURE_TESTED | **VERIFIED FIXED** |
| **M6** — verifier not executable/bindable; who runs it and how output is treated unclear | Fixed: `--head <40 hex>` required; self sha256 + head in first output line; README names runner and distinguishes output-reading from a second run | Exact four-argument form is required; `--expect` and `--head` are validated before the lib is sourced; `sha256sum` with `shasum` fallback computes the file hash; the first output line is `n7-verify script_sha256=… candidate_head=… expect=…`, printed before any secret read. README states a TEST-host roleholder runs the file (not piped), gives the `git show <head>:… | sha256sum` recomputation, and says output-reading is not a second independent run. Runtime M6 header test and missing/bad `--head` usage tests passed. | CODE-READ; FIXTURE_TESTED | **VERIFIED FIXED (procedural binding)** |
| **L1** — idle-pool sampling could false-refuse | Fixed: seen in at least one sample; tested with a churning pool; real TEST behaviour UNVERIFIED | Runtime sessions are tracked as `SEENR_*` / `SEENJ_*` counts over samples and pass at `seen_in_samples >= 1`; the output prints `k/N`. Churning-pool test (marketplace runtime disappears, reappears in middle samples and closes) passed with `seen_in_samples=1..5/6`; never-seen service failed. Real TEST pool behaviour is not measured; README says so. | CODE-READ; FIXTURE_TESTED; real TEST **UNVERIFIED** | **FIXED/TESTED; TEST pool UNVERIFIED** |

### H1 detail: hand-opened sessions and red-first
No code makes a default hand-opened `psql` session satisfy a service gate: both the retire and verifier queries exclude `application_name = 'psql'`, and the runtime test explicitly opens such sessions and confirms the gate stays FAIL. The README correctly calls this a **mitigation, not a proof**: a hand-set `PGAPPNAME` (or `SET application_name`) can defeat it; the rule remains that nobody opens a session to satisfy a gate. I did not run a separate red-first mutation; the M16 mutant (`hand-opened-session-counts`) is present in the committed runner and targets exactly this filter, but was not run in this review.

### H2 detail: residual limits
- A consumer that loads its login from an env file inside the image (the known `platform-control-plane` case) is invisible to the container-env scan; only the sampled window can see it. The window is sampling, not proof: an on-demand consumer that never connects during the 12×15 s samples could still be missed. README states the file-based limitation; the package/Workspace precondition (inventory row + own credential) is the primary control and is not in this PR.
- `KX_N7_WINDOW_SAMPLES=0` is a loud test hook (`legacy_zero_window=SKIPPED`) that lets the terminate tests run; it can skip the window for a caller who sets it, and README says it is never valid for a real run. `KX_N7_CTR_FILTER` similarly scopes the container scan in tests; real runs leave it unset.
- The container scan covers running containers only and the documented URL-user / `PGUSER` forms; other env-file/keyword connection forms are not covered.

### M6 detail: trust boundary
`--head` is caller-supplied and only format-checked. The script records the hash of the bytes it actually ran, but does not itself prove that an arbitrary Clinic head contains those bytes. Binding is therefore procedural: the reader must run the documented `git show <head>:… | sha256sum` recomputation; the script output alone is not proof. This matches the README wording, but a forged/stale pair of values would pass the header if nobody recomputes. No false `RESULT PASS` path through the header itself was found.

## 3. New findings (non-blocking)

### N1 (LOW) — mutant-results comment referenced by the PR body is absent from the live PR
The PR body says "Results in the PR comment." At the live head there are **zero reviews, zero PR review comments, zero commit comments, and only two issue comments**, both `github-actions` OpenTofu plan outputs (`agent-access` and `staging`). No mutant kill results are present. The committed runner contains 18 mutants (M1–M18) and `n7-mutants.test.mjs` passes its 18-anchor/unique-ID/required-name checks; my local runs killed M12 and M13 with named red tests. I did **not** run the full 18-mutant set, so the claimed 18/18 kill result is **UNVERIFIED from the PR**. Post the results comment (or correct the body) before merge if the mutant record is required. This is an evidence/bookkeeping gap, not a code defect.

Runner note: on this branch base the runner scores a mutant KILLED on any non-zero test exit; the Q-1019 R2 unmutated-control/named-kill hardening is not in this tree. My M12/M13 runs did show named red tests. Full-suite mutant evidence remains the gap.

### N2 (LOW) — stale README/comment text still contradicts the A11 behaviour
- `infra/tofu/live/staging/frankfurt/agent-roles/README.md:45` (the original A6 N7 paragraph) still says `apply` requires each service pair (runtime **and jobs** of platform, provider, marketplace) to hold a session and gives the verifier usage as `n7-verify.sh --expect retired|restored` without `--head`. The A11 addendum at lines 46–52 correctly supersedes both, but the same README now contains contradictory current-tense statements.
- `providersplit-switch2-remove-env.sh` still says "It never touches a database" although it now performs one read-only `pg_roles` query; `marketplacesplit-switch-remove-env.sh` says its one database access is the read-only `pg_dump`, while the guard adds another read-only query. Tests correctly allow the guard query; the comments should say read-only, and the Provider refusal list should include the exit 9/rollback guard.
These are documentation nits; no code change is required for the fixes.

## 4. M1 / M4 / M5 disposition check and L2/L3 reminders

**Deferred honestly to the coordinator package — not verified closed here.**
- The PR body explicitly says: "M1, M4, M5, L2, L3 — Doc-only: in the refreshed package mailbox doc (handed to the coordinator, not in this PR)." The H2 row also says `platform-control-plane` inventory row D21 and the Workspace env change are a precondition in the package doc, with Workspace not edited. The README A11 H2 bullet repeats that `platform-control-plane` row/own-credential precondition and that Workspace is not changed.
- I could **not** locate the refreshed package mailbox document in PR 1119 or in `origin/main` at the review time; its M1/M4/M5/L2/L3 content is therefore **UNVERIFIED**. Per instruction I did not demand those doc-only fixes in this PR, but they should not be marked closed until the coordinator package is reviewed.
  - **M1:** Provider rows (`provider.env` / `provider-database.env` vs `platform.env`, D17 inversion, D13/G5/A9) remain a package correction.
  - **M4:** `platform-api` `PRISMA_MIGRATE_ON_BOOT` and the identity that migrates `platform` after N7 remain a P-precondition/package note; the existing `platformsplit-switch-write-env.sh` GAP comment is present but the N7 README was not updated for M4.
  - **M5:** one current package at a named head remains the coordinator deliverable.
- **L2 reminder:** correct the section-1 tally (D14 double count) in the package.
- **L3 reminder:** retain the rollback-boundary guard so no secret-bag key is removed until the private guard exists; the private register path is not reproduced here.

## 5. Fixture and merge-order note (PR 1117)

The PR body's caveat is honest: `agent-roles-doc-hashes.json` is created by PR 1117, which is still OPEN at `fcbc5d570a01387e5af44b140c97bf68583ba431` and is not on PR 1119's base, so PR 1119 cannot regenerate it. PR 1119 changes `n7-legacy-login-lib.sh`, `n7-legacy-login-retire.sh` and `n7-legacy-login-restore.sh`, which are embedded in the two N7 documents; using PR 1117's generator on this tree, the current N7 head hashes are `1bf66d45…251c42` (retire) and `182769f3…4903c0` (restore), versus the fixture's `dcf79c15…6b6222` and `217691c9…ad0d13`. The fixture will therefore need regeneration after the first of PR 1117 / PR 1119 merges (with `node scripts/separation/agent-roles-doc-hash.mjs --baseline d9004ccba`), and CI `plan staging` / plan-check on the later PR may go red until that happens. This is a merge-order coordination item, not a defect in PR 1119.

## 6. What I ran vs. did not run

**Ran (all in the read-only worktree at `c0790aa31745db4ed7384f631b5a19440d79ec5a`):**
1. `node --test scripts/separation/n7-legacy-login-docs.test.mjs scripts/separation/n7-rollback-guards.test.mjs scripts/separation/n7-mutants.test.mjs` → **27 tests, 27 pass, 0 fail, 0 skipped** (MEASURED, FIXTURE_TESTED).
2. `node --test scripts/separation/marketplacesplit-b3-docs.test.mjs` (touched test) → **39 pass, 1 skipped** (G6 real `pg_dump` test needs an explicit scratch container), 0 fail (MEASURED, FIXTURE_TESTED).
3. `node --test scripts/separation/n7-legacy-login-runtime.test.mjs` → **19 tests, 19 pass, 0 fail, 0 skipped**, exit 0, 257259 ms, on a throwaway local `postgres:16` container (Docker 29.9.3; synthetic roles/secrets; container removed by the harness `after` hook; I left other agents' concurrent `n7test-*` containers untouched) (FIXTURE_TESTED, not TEST evidence).
4. Local mutant checks: `node scripts/separation/n7-mutants.mjs --only M12-provider-remove-env-no-nologin-guard` → KILLED (3 named red tests); `--only M13-marketplace-remove-env-no-nologin-guard` → KILLED (2 named red tests) (MEASURED).
5. Live PR head/body/comments/reviews and checks via `gh` at review close: OPEN, not draft, head unchanged, 14/14 checks pass, no mutant-results comment (MEASURED).
6. Recomputed PR 1117's N7 document hashes against this tree with PR 1117's generator (MEASURED; confirms fixture dependency).

**Not run / verified:**
- Full 18-mutant set (only M12/M13; full 18/18 kill claim UNVERIFIED); no separate red-first mutation run.
- Full repo or full `scripts/separation` suite; only the targeted files above.
- No `agent-roles-doc-hashes.json` test on this branch (fixture absent; PR 1117 still open).
- No AWS, OpenTofu plan/apply, SSM run, TEST host, real secrets, real data, or N7 apply; no PR comment/edit/commit/push.
- Real TEST pool behaviour remains UNVERIFIED (as README states).
