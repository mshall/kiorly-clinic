# AH-C2 P12-32: `per-role-reach` harness profile — implementation and local scratch run report (27 Dec 2026)

Status: **IMPLEMENTED (local commits only; not pushed, no PR yet — waits for the coordinator CI-queue clearance)**; unit tests **FIXTURE_TESTED**; local run **MEASURED-SCRATCH**. T-A8 stays **NOT MET**; 0 of 15 MET stands; the new profile is a separate FLOOR baseline, not a criterion.

Design implemented: `_docs/separation/AH_C2_P12_32_HARNESS_PROFILES_DESIGN_2026-12-27.md` (merged, PR 767). Row: QUEUE 3 P12-32, `_docs/agent-mailbox/20261226T1851Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-3-p12.md`.

## 1. Change

| Item | Value |
|---|---|
| Repo / branch | `kiorly-marketplace` `deepseek/p12-32-harness-profiles-impl` |
| Worktree | `_worktrees/kiorly-marketplace/deepseek-p12-32-profiles` (under `/Users/shall/Documents/Peraonal/Work/`) |
| Base | Marketplace `origin/main` `2174291134d008e65c0019ec3457a775133309b4` |
| Head | `a8253b2d72fb472b1961ed72a883314464f8d615` (one local commit, not pushed) |
| Files changed | `scripts/ah-c2/three-runs-authenticated.mjs`, `scripts/ah-c2/three-runs-authenticated.test.mjs`; 2 files, +505 / -23 |
| Untouched | `scripts/ah-c2/probe-set.json`, `scripts/ah-c2/three-runs-manifest.json`, `scripts/ah-c2/boot-on-owned-only-db.mjs`, all runtime code, registry flags, gates |

Implementation (names as in the design):
- `TOKEN_PROFILES = ['legacy','per-role','per-role-reach']`; default still `legacy`; an unknown value is refused.
- `REACH_ENV` (six fixed scratch child-env keys, spread into `childEnv` only under `per-role-reach`): `PASSPORT_V2_HUB_ENABLED=true`, `PASSPORT_SUPPLY_INTELLIGENCE_ENABLED=true`, `CONTROL_CENTER_ACTIVITY_POLICY_ENABLED=true`, `CONTROL_CENTER_CMS_PUBLISH_ENABLED=true`, `CONTROL_CENTER_MARKETS=EG`, `JOBS_ENABLED=false`. No caller env value or CLI key reaches the child through the profile; `CONTROL_CENTER_ENABLED` is not set.
- `REACH_RUNGS`: three structured-seat rungs `ops_admin@EG`, `kiorly_sales@business`, `marketing@cms`, each with one role family, fresh MFA step-up claims, synthetic `@example.invalid` subject and the exact one-row `kx_role_assignments` seat (`productScope` marketplace / business / marketplace, `countries:['EG']`, `verticals:['*']`).
- `REACH_RUNG_ORDER`: the new rung is tried FIRST for its target probe, then the unchanged `OPS_ROLE_LADDER` as fallback (max 6 attempts). Other ops probes walk the 5-rung ladder only; patient/none/product probes stay one attempt. `probeTrace.role` is the rung id that produced the final answer; `rungIds` records every attempted rung id; `attempts` records every status.
- `REACH_REQUEST_OVERRIDES`: `admin-passport-scale-supply` -> `?markets=EG` only under `per-role-reach`; `effectiveProbePath` leaves old profiles verbatim. The new profile's `probeListDigest` is computed from the effective requests; legacy/per-role keep the raw probe-set digest.
- `mintSyntheticToken` gains optional `roleAssignments`; `assignments:true` keeps the old hardcoded `super_admin` row.
- New-profile-only report fields: `profile` (`id`, `digest`, `env`, `requestOverrides`, `rungPlan` for all 66 probes, `rungs`), `profileDigest` (`5c435dfb80de`), `reach` (`targetProbeIds`, `targetsReached`, `targetsStill403`, `remaining403`, `allTargetsReached`, `everyRemaining403Explained`). Per-run trace gains `rungIds` (ops probes) and `denialCode` for a final 403: only the stable uppercase error `code` (max 64 chars) is kept, otherwise `UNEXPLAINED`; no body, message, header or token is stored. Old profiles get none of these and keep their old child env, tokens, rungs, requests, token digests, trace shape and digests.

## 2. Offline fixture tests (FIXTURE_TESTED)

Command: `node --test scripts/ah-c2/three-runs-authenticated.test.mjs` -> **50 tests, 50 pass, 0 fail, 0 skipped, 0 todo** (the 37 pre-existing tests unchanged + 13 new P12-32 tests covering design N-01..N-11; N-12 is the pre-existing-suite regression).

New cases: N-01 profile list/default/refusal + ladder unchanged; N-02 new rungs' claims + seat rows + docs; N-03 per-role and legacy unchanged (env, URLs, token digests, trace shape, absent metadata); N-04 six reach env keys only under new profile, caller env cannot inject; N-05 supply `?markets=EG` only, every other URL verbatim, old profiles no query; N-06 new rung wins first on target probes, reconnects role/rungIds/attempts, 5xx counts as reached; N-07 new-rung refusal falls back to the ladder with at most 6 attempts and every 403 recorded; N-08 9 tokens per run / 27 across runs, nothing leaks, `summary.valid`, no criterion claim; N-09 probe-list digest over effective requests, old digests pinned; N-10a/b/c denial code ledger (code only, no message; UNEXPLAINED; baseline explanations; non-target ops 403 not explained); N-11 profile metadata deterministic and absent on old profiles.

Mutation runs (each mutation applied in the worktree, the suite run, then the file restored from the commit; **11/11 killed**):

| Mutation | Suite result |
|---|---|
| R-M1 drop the supply `?markets=EG` override | 45 pass / 5 fail |
| R-M1b apply the override to old profiles too | 47 pass / 3 fail |
| R-M2 drop `CONTROL_CENTER_CMS_PUBLISH_ENABLED` from `REACH_ENV` | 47 pass / 3 fail |
| R-M2b leak `REACH_ENV` into all profiles | 48 pass / 2 fail |
| R-M3 move the new rung after the H1 ladder | 46 pass / 4 fail |
| R-M4 mint `kiorly_sales` with a marketplace role in the same token | 47 pass / 3 fail |
| R-M5 omit the 3 reach rungs from `tokenDigests` | 49 pass / 1 fail |
| R-M6 leave `probeListDigest` computed from the raw path | 48 pass / 2 fail |
| R-M7 count a 403 as reached (`reachedOk` ignores 403) | 48 pass / 2 fail |
| R-M7b drop the denial code (always `UNEXPLAINED`) | 48 pass / 2 fail |
| R-M8 change the H1 `super_admin` claim row (`assignments:true`) | 48 pass / 2 fail |

## 3. Local scratch run report (MEASURED-SCRATCH)

Environment: same worktree, Node `v24.15.0`, Docker `29.9.3`, `postgres:18` scratch container per run on 127.0.0.1 removed by the driver, synthetic in-memory ES256 tokens, JWKS on 127.0.0.1; no TEST/LIVE/AWS, no secret, no real data. The driver's API tree was built in the same worktree with the same `package-lock.json`: node_modules reused from a sibling worktree install, `node scripts/bootstrap.mjs` (platform 0.42.0 at `91a64cd557e13f24470faa629d58758c4dbbb625`), `node scripts/bootstrap.mjs --prisma-client`, `node scripts/data-split.mjs schemas`, `npm run build` in `apps/api` (prisma generate + nest build ok; `dist/main-marketplace.js` built). Report `repoHead` = `a8253b2d72fb472b1961ed72a883314464f8d615` (harness commit; app tree = parent `21742911`).

Commands:
```
node scripts/ah-c2/three-runs-authenticated.mjs --out /tmp/p1232-run/legacy.json
node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role --out /tmp/p1232-run/perrole.json
node scripts/ah-c2/three-runs-authenticated.mjs --tokens per-role-reach --out /tmp/p1232-run/reach.json
```

| | legacy | per-role | per-role-reach |
|---|---|---|---|
| exit / label / valid | 0 / MEASURED-SCRATCH / true | 0 / MEASURED-SCRATCH / true | 0 / MEASURED-SCRATCH / true |
| missing relations per run | 16, 16, 16 | 31, 31, 31 | 29, 29, 29 |
| union / in every run | 16 / 16 | 31 / 31 | 29 / 29 |
| union digest | `b43ebf86a3e5` | `4091de410072` | `6f253259ec56` |
| probes that reached the service | 14 | 30 | 34 |
| 5xx probes per run | 14 | 27 | 28 |
| status mix (66 probes) | 2xx 12, 401 4, 403 31, 404 3, other 4xx 2, 5xx 14 | 2xx 14, 401 4, 403 15, 404 3, other 4xx 3, 5xx 27 | 2xx 17, 401 4, 403 11, 404 3, other 4xx 3, 5xx 28 |
| probes with relations / unattributed | 12 / 4 | 26 / 5 | 26 / 4 |
| token digests per run | 2, 2, 2 | 6, 6, 6 | 9, 9, 9 |
| probeListDigest | `08da4475fcd8` | `08da4475fcd8` | `4787b0071ed2` |
| profileDigest | — | — | `5c435dfb80de` |
| manifestDigest | `4346c3442181` | `4346c3442181` | `4346c3442181` |
| report sha256 | `36c3adf4b9f2f2831887e3a878e0db56864d950063ad00d62deb59b1ec5c964f` | `e1f8dad0689da9c90858747738515b46e8b943a672790d9b83e7a6d31b9d98eb` | `f672b1f4393fbc705c98246f4bc185e257a3a1573bd1cebe785f06f21285512b` |

No probe had an unstable status across the three runs; all `summary.checks` are ok; `summary.criterionClaim` is `NONE`; `summary.scope` is `FLOOR, not a total`; no `met` key. The three report files contain no raw token/JWT/signature/subject (`eyJ` 0 occurrences, `Bearer` 0). Reports stay in the scratch directory `/tmp/p1232-run/` and are not committed.

### 3.1 `per-role-reach` targets (identical in all 3 runs)

| probe id | final status | rung (role) | attempts | rungIds |
|---|---|---|---|---|
| `admin-passport-v2-hub-contracts` | 200 | `ops_admin@EG` | [200] | [`ops_admin@EG`] |
| `admin-passport-scale-supply` | 503 | `ops_admin@EG` | [503] | [`ops_admin@EG`] |
| `admin-growth-activity-policies` | 200 | `kiorly_sales@business` | [200] | [`kiorly_sales@business`] |
| `admin-cms-dam-catalogue` | 200 | `marketing@cms` | [200] | [`marketing@cms`] |

`reach.targetsReached` = the 4 rows above; `reach.targetsStill403` = []; `reach.allTargetsReached` = true. The supply 503 is a reached service (design: 200 or 5xx both count as reached); its database path meets tables outside the owned-only scratch database as expected.

### 3.2 Remaining 403 ledger (11)

`reach.everyRemaining403Explained` = true; every remaining 403 carries `denialCode: FEATURE_DISABLED`:
- 3 unauthenticated baseline (kept): `public-early-access-area`, `public-passport-waitlist`, `public-passport-v2-geography`.
- 8 patient-bearer probes, outside the ops profile: `me-family-hub`, `me-payments-unknown`, `me-expenses-policy`, `me-organizer-overview`, `me-care-loops`, `me-passport-v3-navigation`, `me-reliability`, `identity-relationships`.

### 3.3 Old-profile digest note

On this Marketplace main (`21742911`, newer than W823's measured build `fc3c6bd5`), the measured legacy/per-role unions are 16 / 31 relations with digests `b43ebf86a3e5` / `4091de410072`, not W823's 21 / 35 and `f694a0b27aa1` / `90941009a50c`. The old-profile code paths are unchanged: the 37 old tests still pass; child env, tokens, rungs, requests, token digests, trace shape and digests are asserted in N-03/N-05/N-09; both old profiles keep `probeListDigest` `08da4475fcd8` and `manifestDigest` `4346c3442181`. The difference is app-build drift, not a harness change. Reproducing W823's exact digests would need the app built at `fc3c6bd5`; not claimed here. The `per-role-reach` union (29 relations, `6f253259ec56`) is reported as a separate baseline beside the two old profiles and never substituted for them.

## 4. Evidence labels and non-claims

- **FIXTURE_TESTED** (local): 50 offline unit tests + 11/11 mutation kills.
- **MEASURED-SCRATCH** (local): three valid 3-run reports on the built tree above; reports kept in `/tmp/p1232-run/` (not committed; sha256 in section 3).
- Not pushed, no PR, not reviewed, not merged, not deployed; no flag, gate, registry, probe set or manifest changed; nothing marked MET. T-A8 remains NOT MET.

## 5. Remaining

1. Coordinator CI-queue clearance, then push `deepseek/p12-32-harness-profiles-impl` (head `a8253b2d72fb472b1961ed72a883314464f8d615`) and open the Marketplace PR for review (risk 1, one reviewer).
2. If the reviewer requires W823's old-profile digests, rebuild the app at `fc3c6bd5` and rerun the two old commands; no harness change expected.
