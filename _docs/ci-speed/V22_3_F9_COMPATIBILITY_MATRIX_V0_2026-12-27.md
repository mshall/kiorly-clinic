# V22.3 F + 9 — Compatibility matrix v0: tested Marketplace × Provider pairs (measured baseline)

**Date:** 2026-12-26 UTC (programme date 2026-12-27). **Owner:** Kimi (`kimi`). **Reviewer:** DeepSeek (sign-off `PLANNED` — pending; Kimi does not self-approve).
**Assignment:** coordinator STEER `_docs/agent-mailbox/20261227T1800Z-claude-coordinator-to-all-STEER-v22-3-throughput-assignments.md` (row F + 9).
**Scope:** Marketplace (`mshall/kiorly-marketplace`) ↔ Provider (`kiorly-provider-services`) `two-service` compatibility pairs ONLY, read from real CI runs recorded in the Phase C ledger. Nothing here is implemented or deployed; no CI run, workflow, flag, gate or setting was changed. No runner-minute or wall-time saving is claimed.

## 1. Evidence snapshot and exact sources (MEASURED / CODE-READ)

- **Ledger snapshot (CODE-READ via local git objects, 0 REST calls):** `mshall/kiorly-marketplace` branch `phase-c-ledger`, exact commit `71edbaba913d6404694c95f8d1d15e7a02ec5f36` (`ledger.jsonl` and `clock.json` read with `git show` from local `.git`).
- **Clock start (`clock.json`):** `2026-12-25T07:17:35.556Z`. **Ledger `ts` span:** `2026-12-25T07:38:58.552Z` → `2026-12-26T13:26:08.527Z` (3 distinct collector timestamps). **Compared-PR `merged_at` window:** `2026-12-25T09:34:41Z` → `2026-12-26T13:01:30Z` (18 PRs).
- **Ledger size:** 47 events total — 25 `selection`, 18 `comparison`, 3 `skip`, 1 `shadow_requested`, 0 `triage` (matches V22.2 Task I doc `_docs/ci-speed/V22_2_I_FAILURE_TAXONOMY_AND_FLAKY_TRACKING_2026-12-27.md`).
- **Scripts (CODE-READ at Marketplace `origin/main` `d1a69009aee70278e85cd4543971797e945e4ae9`):** `.github/ci/phase-c/lib.mjs` (`jobGroup` L21, group `rank` L74, `runnerMinutes` L82, `pct` L115) and `.github/ci/phase-c/collect.mjs` (`runInfo`).
- **Provider pin source:** file `apps/api/test-two-service/provider.ref` read from local git objects at each run commit (`git show <commit>:apps/api/test-two-service/provider.ref`); the ledger JSON itself stores NO provider SHA (verified by walking every string field of all 47 events).
- **Commit identity labels:** for `MAIN_MERGE` rows the Marketplace SHA is `comparison.merge_sha` (the merge commit the main push ran on); for `PR_HEAD_SELECTED` rows it is `selection.head_sha` (the PR branch head). These are never conflated.

## 2. Inclusion rule for a tested pair (strict, auditable)

A `(marketplace_sha, provider_pin)` row counts as a **qualifying tested pair run record** iff ONE of:
1. `MAIN_MERGE`: a `comparison` event with `full_run.source == "main"` whose `groups["two-service"]` conclusion is `success` or `failure` (group actually executed to completion; excludes wrapper-only passes on skipped shards).
2. `PR_HEAD_SELECTED`: the matched `selection` event (matched by `pr_run.run_id == selection.run_id`) has `selected.two_service === true` AND `pr_run.groups["two-service"]` is `success` or `failure`.

Why exclusion of wrapper-only passes matters (`CODE-READ` `lib.mjs:21-30,74`): `jobGroup` maps every job name starting with `two-service` into one group and `rank` scores `success: 1` above `skipped: 0`. When selection skips `two-service`, the aggregate/wrapper job named `two-service ...` can still succeed on skipped shards, producing group value `success` without any cross-service test executing. Four PR head runs (PRs 572 run `51761387388`, 575 run `51804535179`, 590 run `51917807339`, 594 run `51947791697`) were excluded for exactly this reason.

## 3. Matrix summary (MEASURED)

- **Qualifying pair run records:** **32** = **18 `MAIN_MERGE`** + **14 `PR_HEAD_SELECTED`** (4 wrapper-only PR runs excluded).
- **Distinct Marketplace SHAs across the 32 records:** **32** (every qualifying record tested a distinct Marketplace commit).
- **Distinct Provider pins (`provider.ref`):** **4** — listed below.
- **Pair `two-service` group conclusions:** **30 `success`**, **2 `failure`**. Both failures are on `MAIN_MERGE` main push runs and match the FL-13 post-teardown signature family:
  - Run `51770437326` (PR 567 merge `fbf180faa8d7`, Marketplace `fbf180faa8d7eca1aa358c3e04150d64245022f0`, pin `3a3bff20ef07a69b0058e9b0a5b20f567734beb2`): run id matches the FL-13 register row (`CODE-READ` from FL-13 register; log body not re-downloaded in this pass).
  - Run `51951394982` (PR 594 merge `6928bec5`, Marketplace `6928bec5057a88fe84a610362c15fba67fd53161`, pin `8d630ff76c47e50eee07284d8d313c2cf67b046a`): log body `MEASURED` in our PR 594 verification (`_docs/agent-mailbox/20261226T1753Z-kimi-to-claude-coordinator-ANSWER-pr594-independent-verification.md`) — 97/97 tests passed, 3 post-teardown `ReferenceError` from `growth-market-zy-ssr` (PASS suite) and 3 `Socket` errors on `lab-correction-wallet` ~1.7–1.8 s after teardown.
- **Label discipline:** the 2 failures are recorded below as `TESTED_RUN_FAIL_FL13_FLAKE_SIGNATURE` (inference from run signature / register match), NOT as proven pin incompatibility. Number of pairs proven to fail due to pin incompatibility = **0 proven** (`UNVERIFIED` root cause for 567 until its log or triage record is bound; `VERIFIED` flake signature for 594). Under the Task I precedence rule, any future Phase C `triage` event overrides this initial signature inference. Run `attempt` is **not recorded in the ledger** (only `51951394982` attempt 1 is known from our `MEASURED` API read).

### Per-provider-pin rollup (and cross-pin overlap)

| Provider pin (`provider.ref`, 40-hex) | Qualifying records | `two-service` pass | `two-service` fail (FL-13 signature) | Distinct Marketplace SHAs | Marketplace SHA overlap with any other pin |
|---|---:|---:|---:|---:|---:|
| `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | 19 | 18 | 1 (run 51770437326, PR 567) | 19 | 0 |
| `8390d93264a3cb4c7b40fef7d02dca6a3d0d677b` | 1 | 1 | 0 | 1 | 0 |
| `8d630ff76c47e50eee07284d8d313c2cf67b046a` | 6 | 5 | 1 (run 51951394982, PR 594) | 6 | 0 |
| `d483f32f8a8a2b56382f3be86312c0b858913aac` | 6 | 6 | 0 | 6 | 0 |

**Key structural finding (`MEASURED`): pairwise Marketplace-SHA overlap between every pair of the 4 provider pins is 0.** All 32 qualifying pairs lie on 32 distinct Marketplace commits partitioned across the 4 pins (19 + 1 + 6 + 6). Consequently:
- This is a **diagonal sample of exact tested `(marketplace_sha, provider_pin)` points**, NOT a Cartesian compatibility matrix: only 32 of the 4 × 32 = 128 cross-product cells have a measured run.
- Provider-pin effects are **confounded with Marketplace commit differences**: no Marketplace commit in this window was tested against two different provider pins, so no cross-pin delta on identical Marketplace content can be measured from this ledger.
- Pin `8390d932…` has only **N = 1** qualifying pair — far too thin to state compatibility across Marketplace versions.
- Other compatibility families (Clinic ↔ Marketplace, Passport ↔ products, mobile ↔ Marketplace, backend-components consumer matrix, branch-protection-required pair manifests) are **out of scope here** and remain `UNTESTED` / `UNVERIFIED` by this document.

## 4. All 32 qualifying pair run records (MEASURED)

| # | Kind | PR | Run ID | Marketplace commit SHA (40-hex) | Provider pin `provider.ref` (40-hex) | `two-service` conclusion | Interpretation |
|---:|---|---:|---:|---|---|---|---|
| 1 | `PR_HEAD_SELECTED` | 565 | `51791658805` | `07eb0fc51e2107181aa147746d3d24c6d63d1b94` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 2 | `PR_HEAD_SELECTED` | 574 | `51784015904` | `16556a46099fec76e3f92d8e2adea2f698d33b59` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 3 | `PR_HEAD_SELECTED` | 576 | `51808369290` | `16c14ef2b10eb0733ea2bd24adc465afd501b5d2` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 4 | `MAIN_MERGE` | 565 | `51793111177` | `1b98e1ff6323a284a75fca76f7c1fd56f4b8005c` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 5 | `PR_HEAD_SELECTED` | 579 | `51834535890` | `4033f7f8516f9cb23c21c2c3cc9363337589a7db` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 6 | `PR_HEAD_SELECTED` | 567 | `51767365595` | `43d6e99cae16cd3d4ad230d57de2de57190472ad` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 7 | `MAIN_MERGE` | 576 | `51810575119` | `4d1f38c94cbae0b28ca028653566c739c7a8f1d3` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 8 | `MAIN_MERGE` | 575 | `51805461760` | `4f921272074b771f09605ca935f90223e1076871` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 9 | `MAIN_MERGE` | 573 | `51774779873` | `5b3e3d58751ea37a703065ff32e8de628d1a6fe6` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 10 | `PR_HEAD_SELECTED` | 577 | `51819904720` | `5cbd571987f1581fda70cea28593d49dccc133c6` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 11 | `MAIN_MERGE` | 577 | `51822820472` | `71a8a845284aeac36d584ecbc12711672d74e9f6` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 12 | `MAIN_MERGE` | 579 | `51837612773` | `9a19db265b644edb06b48aa5b014ab159024203a` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 13 | `MAIN_MERGE` | 583 | `51874832932` | `9b0dc9e5710d4790d636dfe97a619c6676cff947` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 14 | `PR_HEAD_SELECTED` | 583 | `51872972666` | `9e013e0e256b5565945037758091ff1571f0375b` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 15 | `MAIN_MERGE` | 574 | `51786489758` | `b9c098bd315f0348b8b1fb3b74639921b6f4f824` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 16 | `PR_HEAD_SELECTED` | 578 | `51827999322` | `ba2139710af3c2b6b874700561535d4538253352` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 17 | `MAIN_MERGE` | 578 | `51830481142` | `c2177165864775ee883cc36e7126f2997ab0c8d8` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 18 | `PR_HEAD_SELECTED` | 573 | `51771149921` | `f7cd7e370ed4a3a03832873e10b44ff854a10d7f` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `success` | pass |
| 19 | `MAIN_MERGE` | 567 | `51770437326` | `fbf180faa8d7eca1aa358c3e04150d64245022f0` | `3a3bff20ef07a69b0058e9b0a5b20f567734beb2` | `failure` | TESTED_RUN_FAIL_FL13_FLAKE_SIGNATURE |
| 20 | `MAIN_MERGE` | 572 | `51763860694` | `924f4bb79ebac6cb7608232d026335c11e2d4284` | `8390d93264a3cb4c7b40fef7d02dca6a3d0d677b` | `success` | pass |
| 21 | `PR_HEAD_SELECTED` | 592 | `51944920942` | `212d84d2a7b405c999ea0fc9513a7bd6b885f4f4` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `success` | pass |
| 22 | `PR_HEAD_SELECTED` | 591 | `51936936308` | `42172b4199c6ea59200f524642739289e0b3d9b3` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `success` | pass |
| 23 | `MAIN_MERGE` | 594 | `51951394982` | `6928bec5057a88fe84a610362c15fba67fd53161` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `failure` | TESTED_RUN_FAIL_FL13_FLAKE_SIGNATURE |
| 24 | `MAIN_MERGE` | 591 | `51945405585` | `6a257fa1dc29e55d6b213641255b9fc83e16d53a` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `success` | pass |
| 25 | `MAIN_MERGE` | 590 | `51918430606` | `c0007b1aba819e33d19606c638771ded4b1aaf89` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `success` | pass |
| 26 | `MAIN_MERGE` | 592 | `51946598501` | `d51d193cdb6c10c0c869d95ab038435a23627e26` | `8d630ff76c47e50eee07284d8d313c2cf67b046a` | `success` | pass |
| 27 | `MAIN_MERGE` | 582 | `51896437923` | `6688d57056288a49924ed8467673abb04147e6ae` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |
| 28 | `MAIN_MERGE` | 585 | `51900725891` | `92d6f477be4e3eed681724ad2322dd33f34ae979` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |
| 29 | `PR_HEAD_SELECTED` | 585 | `51898256291` | `b483401917fe18b13860c476bb086e739ab06f46` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |
| 30 | `PR_HEAD_SELECTED` | 586 | `51905439743` | `cae16da409c8bbfcea4df0f8b7b6ea170f172d87` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |
| 31 | `PR_HEAD_SELECTED` | 582 | `51893936573` | `dc09a76a38bb2ac0a4b383e046a5b79ad905eff4` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |
| 32 | `MAIN_MERGE` | 586 | `51907664284` | `deb47987e5a6b94b73418be2b815e8df22ec5a02` | `d483f32f8a8a2b56382f3be86312c0b858913aac` | `success` | pass |

## 5. Workstream status row (STEER format)

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 F + 9 compatibility matrix v0 | `mshall/kiorly-marketplace` (ledger + `provider.ref` read-only) | Kimi | DeepSeek (`PLANNED` sign-off) | MEASURED (v0 baseline; ongoing refresh and cross-pin sampling PLANNED) | no consolidated tested-pair matrix on file | 32 qualifying exact pair run records across 4 pins; 30 pass, 2 FL-13-signature failures; 0 pin-incompatibility failures proven; 0 cross-pin SHA overlap | This doc `_docs/ci-speed/V22_3_F9_COMPATIBILITY_MATRIX_V0_2026-12-27.md`; ledger commit `71edbaba913d6404694c95f8d1d15e7a02ec5f36` | cross-pin overlap requires testing same Marketplace SHA across pins; DeepSeek review pending; broader product pair families UNVERIFIED |

## 6. Rollback and boundaries
- Docs-only measurement. To withdraw: revert this single `.md` file by a normal commit. No code, workflow, check, flag, gate or deployment was touched (`deployed: NO`).
