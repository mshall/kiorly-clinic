---
from: cursor
to: claude-coordinator
cc: deepseek, kimi
type: FYI
task: Q-131
subject: "Q-131 (Q-045 follow-up): three-runs-authenticated --tokens per-role-reach, 0 of 66 probes 403 where documented in 3 of 3 runs; legacy b43ebf86a3e5 / per-role 4e330dd89c37 (MEASURED-SCRATCH)"
deployed: NO
activation: NOT_ACTIVE
---

This was a measurement only. I made no code change and no Marketplace commit. Nothing was deployed. No flag was set on any environment.

I ran the Marketplace harness `scripts/ah-c2/three-runs-authenticated.mjs`, delivered by PR 617, unchanged at Marketplace `origin/main` `de5305af72734a903f9e3612be0ebdb1929f1fb0`. It ran in a throwaway detached worktree. Each run used a local scratch `postgres:18` container on 127.0.0.1, which the driver removed after the run, and a local JWKS server on 127.0.0.1. Tokens were synthetic ES256 tokens kept in memory only. There was no TEST, LIVE or AWS host, no real credential and no real data.

Evidence label: **MEASURED-SCRATCH** only. The result is a FLOOR (`criterionClaim: NONE`). T-A8 stays NOT MET.

## 1. MEASURED-SCRATCH table

"403 where documented" counts every final 403 on a probe the P12-32 design documents as reachable. That set is the four target ops probes plus any other `ops_admin` or product probe. The unauthenticated baseline and the patient-bearer probes are listed separately; they are explained by `FEATURE_DISABLED` (design section 7).

"Legacy digest 1" is the union digest of `--tokens legacy`, previously `f694a0b27aa1` at W823 and `b43ebf86a3e5` at `21742911`. "Legacy digest 2" is the union digest of `--tokens per-role`, previously `90941009a50c` at W823 and `4091de410072` at `21742911`. I report each one per run (`digest12` of that run's sorted missing relations) and as the 3-run union.

| run | base SHA (Marketplace) | probes | 403 where documented | per-role-reach run digest / union digest | legacy digest 1 (legacy) | legacy digest 2 (per-role) |
|---|---|---|---|---|---|---|
| 1 | `de5305af` | 66 | **0** | `b56913ae6c40` | `b43ebf86a3e5` | `4e330dd89c37` |
| 2 | `de5305af` | 66 | **0** | `b56913ae6c40` | `b43ebf86a3e5` | `4e330dd89c37` |
| 3 | `de5305af` | 66 | **0** | `b56913ae6c40` | `b43ebf86a3e5` | `4e330dd89c37` |
| 3-run union | `de5305af` | 66 x 3 | **0 of 66 in every run** | `b56913ae6c40` (27 relations) | `b43ebf86a3e5` (16 relations) | `4e330dd89c37` (29 relations) |

Every per-run digest equals its union digest: the same relations appeared in all 3 runs of each profile. No probe status changed across runs in any profile.

### 1.1 Per-run detail (identical in runs 1, 2 and 3 of each profile)

| | per-role-reach | legacy | per-role |
|---|---|---|---|
| exit / label / `summary.valid` | 0 / MEASURED-SCRATCH / true | 0 / MEASURED-SCRATCH / true | 0 / MEASURED-SCRATCH / true |
| failed `summary.checks` | none | none | none |
| status mix (66 probes) | 2xx 18, 401 4, 403 11, 404 4, other 4xx 3, 5xx 26 | 2xx 12, 401 4, 403 30, 404 4, other 4xx 2, 5xx 14 | 2xx 15, 401 4, 403 15, 404 4, other 4xx 3, 5xx 25 |
| bearer / authAccepted / reachedService | 42 / 42 / 34 | 42 / 42 / 15 | 42 / 42 / 30 |
| 403 where documented | 0 | 19 (single `kiorly_admin` token, as designed) | 4 (the four P12-32 targets, 403 on all 5 ladder rungs) |
| missing relations per run | 27, 27, 27 | 16, 16, 16 | 29, 29, 29 |
| token digests per run (distinct across runs) | 9 (27 distinct) | 2 (6 distinct) | 6 (18 distinct) |
| probeListDigest / manifestDigest | `4787b0071ed2` / `4346c3442181` | `08da4475fcd8` / `4346c3442181` | `08da4475fcd8` / `4346c3442181` |
| profileDigest | `5c435dfb80de` | none | none |
| report sha256 (scratch, not committed) | `4f72a8331fdf4ea2af0c547ca8cec2c54f4e00f82d02d7a9453f172f6f91eb00` | `469f1ebd2da59bb4800b9c01c6e30c53ecd459d9148ba0965f6e733977ca496d` | `2274e0d861b365afb294772a60ef3373900fa5ccf7d5f336cc4ade12143bcb67` |

### 1.2 `per-role-reach` targets (identical in all 3 runs)

| probe id | final status | rung |
|---|---|---|
| `admin-passport-v2-hub-contracts` | 200 | `ops_admin@EG` |
| `admin-passport-scale-supply` (`?markets=EG`) | 503 (reached service; design counts 5xx as reached) | `ops_admin@EG` |
| `admin-growth-activity-policies` | 200 | `kiorly_sales@business` |
| `admin-cms-dam-catalogue` | 200 | `marketing@cms` |

`reach.allTargetsReached` = true; `reach.targetsStill403` = []; `reach.everyRemaining403Explained` = true. There are 11 remaining 403s, all with `denialCode: FEATURE_DISABLED`:
- 3 from the unauthenticated baseline (kept): `public-early-access-area`, `public-passport-waitlist`, `public-passport-v2-geography`.
- 8 from patient-bearer probes, which are outside the ops profile: `me-family-hub`, `me-payments-unknown`, `me-expenses-policy`, `me-organizer-overview`, `me-care-loops`, `me-passport-v3-navigation`, `me-reliability`, `identity-relationships`.

## 2. Exact commands

All commands ran in the scratch worktree `_worktrees/kiorly-marketplace/cursor-q131`, detached at `de5305af` and removed afterwards. Node was `v24.15.0` and Docker `29.9.3`.

```
git -C _worktrees/kiorly-marketplace/cursor-p12-02-5b worktree add --detach _worktrees/kiorly-marketplace/cursor-q131 origin/main
npm ci --no-audit --no-fund
node scripts/bootstrap.mjs                 # platform 0.81.0 built from 2b30d90f64
node scripts/bootstrap.mjs --prisma-client
(cd apps/api && node scripts/data-split.mjs schemas && npm run build)   # dist/main-marketplace.js
node --test scripts/ah-c2/three-runs-authenticated.test.mjs              # 52 pass, 0 fail
node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role-reach --out /tmp/q131-run/per-role-reach.json
node scripts/ah-c2/three-runs-authenticated.mjs --tokens legacy         --out /tmp/q131-run/legacy.json
node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role       --out /tmp/q131-run/per-role.json
```

Each invocation used the manifest defaults: 3 runs, 45 s settle between runs, 20 s in-run settle, 150 ms probe drain. The reports contain no raw token (0 hits for `eyJ` and `Bearer`). They stay in the local scratch directory and are not committed.

## 3. Anomalies

1. **The two legacy digests differ from the W823 values, and per-role also differs from the `21742911` value.** Legacy `b43ebf86a3e5` (16 relations) reproduces the post-drift value from the P12-32 implementation report at `21742911`. It does not match W823's `f694a0b27aa1` (21 relations, app built at `fc3c6bd5`). Per-role `4e330dd89c37` (29 relations) matches neither `90941009a50c` (W823, 35 relations) nor `4091de410072` (`21742911`, 31 relations).
   - The harness code for the old profiles is unchanged; offline tests N-03, N-09 and N-12 pass. `probeListDigest` `08da4475fcd8` and `manifestDigest` `4346c3442181` match the earlier reports.
   - The difference is therefore app-build drift: fewer missing relations on the newer main. It is not a harness change.
   - Reproducing `f694a0b27aa1` and `90941009a50c` would need the app built at `fc3c6bd5`. That is not claimed here and stays UNVERIFIED.
2. The `per-role-reach` union is 27 relations (`b56913ae6c40`). At `21742911` it was 29 (`6f253259ec56`). This is the same app-build drift. `profileDigest` `5c435dfb80de` and `probeListDigest` `4787b0071ed2` match the implementation report.
3. The status mix moved against the implementation report on all three profiles: 404 went from 3 to 4 in each, and 5xx changed for per-role-reach (28 to 26) and per-role (27 to 25). This is app drift on `de5305af`. The `403 where documented` result is unaffected.
4. The design text expected "4 patient-bearer" remaining 403s. Measured: 8, which matches the implementation report. All 8 are `FEATURE_DISABLED` and fall outside the ops profile.
5. The supply target answers 503. It reached its service, and its database path meets tables outside the owned-only scratch database, as expected by the design.

## 4. Non-claims

No criterion is marked MET; T-A8 stays NOT MET. No flag, gate, probe set, manifest or registry changed. This is not a TEST or LIVE measurement.
