# AH-C2 15-criteria re-check on Marketplace `origin/main` with PRs 648 and 637 merged (Kimi, Wave 11 item 4, 27 Dec 2026)

Status: **SHORT MEASUREMENT DELTA REPORT (docs only)**. Companion to `_docs/separation/AH_C2_15_CRITERIA_REMEASURE_2026-12-27.md` (full ordered remaining-work table unchanged — see that file for class F INACTIVE and founder-only columns; nothing in this re-check changes its ordering or classifications).
Labels: **MEASURED** (run by me today), **MEASURED-SCRATCH** (T-A8 local 3-run authenticated scratch floor, never a criterion claim), **CODE-READ**, **UNVERIFIED**. TEST not contacted by me today; LIVE untouched; no flag changed.

## Verdict and flips

- **AH-C2 criteria MET: 0 of 15 — criteria that flipped since the previous report: 0 (none).** Criteria 1–14 remain `NOT MET` (most with historical 26 Dec TEST PARTIAL evidence not re-run on TEST today, live TEST state `UNVERIFIED`), criterion 15 remains `PENDING`. T-A8 remains `NOT MET` (`criterionClaim: NONE`, `scope: FLOOR`).
- Offline criterion-15 evaluator `scripts/separation/ah-c2-verify.mjs` re-run on Clinic `origin/main` `47e757adb5eb4ca41d4d13cb3529f3a137b26701` with committed `ah-c2-manifest.json`: exit 1, verdict `NO_GO`, `metOf14: 0`, all 14 criteria `NOT_RUN` (MEASURED; unchanged).
- Criterion 4 foreign-family verifier re-run on BC `origin/main` `5d2df9c495b41a3902461b71faa45b286cbf2222` (`5d2df9c4`, version `0.64.0`) and PS `2d21d973`: `nonOwned 152`, `unmapped 0`, digest `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a` == V3.1 claimed digest; with my Moonshot-family record returns **`ELIGIBLE_FOR_COORDINATOR`** (`record.accepted: true`) — script never outputs MET; official C4 state still `NOT MET` until coordinator accepts the record (full record JSON already in companion note §3.3, sha inputs identical).

## T-A8 measured directly on exact MP `origin/main` `8a84e903` (includes PRs 648, 637, 642, 652)

- Commit measured: **`8a84e903e6472d8b1cd630f1c12a95f9cf671652`** (`test(marketplace): P12 test-only follow-up (#648)` — MP `origin/main` after PR 648 merged `08:52:51Z`; `git rev-parse origin/main` before and after run matched `8a84e903`). Platform pin at this ref: `1d9c2d53aea4944f55ccd078f2997d62affb1e8a` version `0.61.0` (real `scripts/bootstrap.mjs` + `--prisma-client` + `--check` all rc=0 `libs: OK`, `nest build` rc=0; worktree clean `git status` 0 bytes after runs).

| Profile | Per-run missing counts (runs 1,2,3) | Union | Present in every run | Union digest | Prior (`54f36c5a` / `21742911`) comparison |
|---|---|---|---|---|---|
| `legacy` | `[16, 16, 16]` | **16** | 16 | `b43ebf86a3e5` | Unchanged (`16`, `b43ebf86a3e5`) |
| `per-role` | `[31, 31, 31]` | **31** | 31 | `4091de410072` | Unchanged (`31`, `4091de410072`) |
| `per-role-reach` | `[29, 29, 29]` | **29** | 29 | `6f253259ec56` | Unchanged (`29`, `6f253259ec56`) |

- Harness checks all `ok: true` for all three profiles (`runCount=3`, `allBooted=3`, `bearerProbesEveryRun=42`, `keysNotReused=3`); `jwtFragmentCount = 0` and `bearerStringCount = 0` in all three JSON reports; `leftoverScratchContainersNewSinceStart = []` (MEASURED). `per-role-reach` again reached all 4 extra target admin routes (`targetsStill403: []`, `allTargetsReached: true`).
- **Why PR 637 (F-RT) and PR 648 did not change the floor:** PR 648 (`1d0417a3`) is test-only (`help-sources.unit.spec.ts`); PR 637 F-RT adds run-time fail-closed checks on declared exclusion slots whose flags are default OFF (`SERVICE_EXCLUSIONS_*` unset in T-A8 profiles), so default `AppModule` composition mounts the same local modules. Classifications and class F / founder-only assignments are unchanged from the companion ordered table.
- Four statuses: implementation `BUILT` (docs report on `main`); TEST `NOT_RUN` on TEST (local `MEASURED-SCRATCH` and offline checks only); LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: measurement report, no design work.
