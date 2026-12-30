# Q-794 / S11 prerequisites status and Backend Components adoption check (31 Dec 2026)

Author: claude-kiorly-master. Docs only; no flag, no deploy, no AWS, no secrets, S11 NOT done. Basis: Clinic `origin/main` `d7df25344`, Marketplace `origin/main` `531602fa3`, Backend Components (BC) `main` read via `gh api` on 30 Dec 2026 (~20:00 local). Labels: MEASURED (read by me via gh/git), UNVERIFIED (not observed; needs AWS, deploy, founder or time). Complements `S11_PREREQUISITE_STATUS_2026-12-30.md`, `SSO1_ADM2_READINESS_RECONCILIATION_2026-12-31.md` (A1 to A9) and `FOUNDER_ACTION_CHECKLIST_2026-12-30.md`.

## 1. Q-794 sub-items (MEASURED)

| Sub-item | State |
|---|---|
| BC 273 owner module, 275 release 0.110.0, 276 entry composition spec | MERGED (`b6d4f83bc`, `fc24ffd7b`, `a421d52ca`) |
| MP 752 snapshot-only entry + pin 0.110.0 | MERGED `531602fa3`; not deployed |
| Q-843 boot check | DONE locally (queue); TEST deployed-image run UNVERIFIED |
| Q-795 read path (Clinic 1061) | MERGED `f4f002aa9`; TEST readback UNVERIFIED |
| Workspace 660 compose + Caddy | OPEN DRAFT, head `670fe9b8`, CLEAN; one independent APPROVE at this head, kimi APPROVE at this head still needed (queue Q-840); merge held until a platform image built from MP `531602fa3`+ is released |
| Open PRs for Q-794 in any repo | only Workspace 660 (Clinic, MP, BC searched: none other). Provider-services 204 is MERGED `3d68e7203` (no longer open) |

Done criterion of Q-794 (200 for the synthetic key, 4xx for an unknown key on a scratch run) is NOT met: UNVERIFIED.

## 2. Backend Components adoption check (MEASURED, no heavy run)

| Check | Result |
|---|---|
| Marketplace pin (`libs.lock.json` platform.ref / version) | `fc24ffd7b0afec5c7cc9a206eebfcf5ca082d40f` / `0.110.0` |
| `package.json` version at the pinned ref | `0.110.0` (matches) |
| Pinned ref is an ancestor of BC `main` | yes (compare status `ahead`, 7 commits after the pin) |
| Newer released version than 0.110.0 | NONE: BC `main` `package.json` is still `0.110.0`; the 7 later commits (Q-807 `e7522c833`, Q-811 `76f33f906`, BC 276 spec, Q-809 `e9dd82578` and `4b58270a8`, Q-810 `a632b1e98`, release docs `fc33ad740`) sit under Unreleased with no version slot (coordinator assigns via `docs/RELEASES.md`) |
| Integrity | pin is a git commit SHA (no tarball hash for `platform`); `vendored` tarball hashes unchanged by this check |
| Marketplace CI at `531602fa3` | 28 success, 2 failure; both failures are `release / release` (15:02Z, 15:18Z), the known deploy-release failure for `platform=77e89bb1` that predates 749/752 (not a test failure) |
| Consumer contract tests run locally | RUN 31 Dec on MP `531602fa3`: unit 393 suites / 5180 passed / 3 skipped / 0 failed; typecheck exit 0; integration/contract RUN locally 30 Dec on scratch Postgres (not the TEST environment, not acceptance evidence): contract set 3/3 suites 23/23 tests, flag-OFF 4/4 suites 54/54, full integration 221 suites (217 passed, 4 skipped, 0 failed), 2076 tests (2071 passed, 5 skipped, 0 failed). See `Q794_S11_CONSUMER_COMPAT_RESULT_2026-12-31.md` |

Conclusion: Marketplace already adopts the latest released and approved version (0.110.0). A later adoption needs a new BC release first (Q-807/Q-809/Q-810/Q-811 slot), then a pin PR with CI as the contract-test evidence. Do not pin an unreleased `main` SHA.

## 3. Remaining S11 prerequisites by class

| # | Prerequisite | Class | Owner / next action |
|---|---|---|---|
| 1 | Platform image release containing the Marketplace entry (`--tag platform=<tag>` from MP `531602fa3`+), release job currently fails | blocked on the coordinator deploy window (needs AWS/ECR write; agents cannot) | coordinator; fix the release failure, then window |
| 2 | WS 660 kimi APPROVE at `670fe9b8`, undraft, merge | blocked-on-PR-review | kimi review; merge after item 1 |
| 3 | TEST snapshot route 200 (synthetic key) / 4xx (unknown key) scratch run | blocked on 1, 2 and F-c (deploy) | deepseek in coordinator window |
| 4 | F-c: register `kiorly-clinic`, write its secret (SSO-1 step 9) | blocked-on-founder | founder |
| 5 | Q-795 TEST readback `launchLocked: true`, `gateSatisfied: false` | blocked on 3, 4 | deepseek |
| 6 | G5 transport J2: **CORRECTED 31 Dec (section 6)**. The J2 runner is already on Clinic `main` (PR 1050 `1ba48694c`, PR 1047 `0a530548`); the workflow is off until the founder sets `G5_J2_CLASS_D_CHOICE` to `P` or `Q` (card: `G5_J2_CLASS_D_DECISION_CARD_2026-12-31.md`). J1 (booking phase) is a separate later item | blocked-on-founder (class D choice); no agent code left for J2 | founder |
| 7 | A1 security review re-bound to the final head (delta `90f10237..main` touches 25 `apps/` files) | blocked-on-PR-review, and on H0 head freeze | kimi or IR (non-author) |
| 8 | A2 H0 freeze (Q-383), Clinic 1057 acceptance, candidate head table refresh | blocked-on-founder / coordinator ruling | coordinator |
| 9 | A3 designated TEST environment decision | blocked-on-founder (class D) | founder |
| 10 | S10 secret `/kx/test/sites` creation; runbook F1 to F3 fix | blocked-on-founder (secret). **CORRECTED:** the F1 to F3 fix is already folded into `S10_TEST_SITES_SECRET_RUNBOOK_2026-12-31.md` on `main` (`f1c543e6e`); re-verified 31 Dec (section 6); only a non-author re-read of the changed text remains | founder (create); non-author re-read (Q-817) |
| 11 | Q-799 N0 dry run (scratch, hermetic) and N0 `S11-N0 PASS` row | dry run DONE (MEASURED, section 6: 75 passed, 0 failed, local doubles only); the real `S11-N0 PASS` row is blocked on item 6 (founder choice) and an issued synthetic client | n/a for the dry run |
| 12 | F-a `W104-DSITE` gate record on TEST (MFA step-up), E2E, F-b revoke | blocked-on-founder (MFA) | founder; never an agent |
| 13 | `clinic.direct_site_api_v1` lift on TEST only | blocked-on-founder, after 1 to 12; LAUNCH_LOCKED stays | founder |
| 14 | Any calendar wait | none (pre-launch evidence gates: no blocked-on-time item) | n/a |

Count (corrected 31 Dec): executable-by-agents-now 0 (the three earlier items are done or moved: J2 runner already on `main`, runbook F1 to F3 already folded, dry run measured); blocked-on-PR-review 2 (2, 7); blocked-on-founder 7 (4, 6 class D choice, 8, 9, 10 secret, 12, 13); blocked on coordinator deploy window or AWS write 2 (1, 3, 5 chain); blocked-on-time 0.

## 4. Executed in this note

Item "Backend Components adoption compatibility check" (section 2): read-only, MEASURED for pin, version, ancestry and CI; contract tests not run locally (UNVERIFIED). No code change.

## 5. Next actions with owners

1. Coordinator: assign the BC release slot for the 7 Unreleased commits; investigate the `release / release` failure before the platform image release.
2. kimi: APPROVE or CHANGES at WS 660 `670fe9b8`. The J2 runner needs no implementation (exists); the founder answers the class D card.
3. deepseek or kimi: non-author re-read of the S10 runbook text changed by the F1 to F3 fold (Q-817). Q-799 dry run is done (section 6).
4. Founder: F-c, designated TEST decision, H0, F-a/F-b (MFA); nothing here asks an agent to hold or use MFA.

## 6. Correction of 31 Dec 2026 (items 6, 10, 11), checked against `origin/main` `848b90dc4`

Author: claude-kiorly-master. Docs only; no AWS call, no secret, no variable change, no script or workflow change.

| Claim in section 3 | Finding | Label |
|---|---|---|
| Item 6: J2 runner code is "executable-by-agents-now" | STALE. Merged: PR 1050 (`1ba48694c`, `issue` action hash-only, `scripts/demo-direct-site-run.mjs` with 31 `it`/`test` cases in `demo-direct-site-run.test.mjs`, `.github/workflows/demo-direct-site.yml`) and PR 1047 (`0a530548`, TEST allow-list for `fixture.direct-site-synth`). The workflow file is manual (`workflow_dispatch`) and its single job has `if: vars.G5_J2_CLASS_D_CHOICE == 'P' || == 'Q'`. `gh variable list` shows two repository variables (`AWS_TOFU_PLAN_ROLE_ARN`, `KIORLY_IP_GATE_REQUIRE`) and none named `G5_*`, so the job is skipped today. GitHub lists the workflow as "active"; "disabled" means the job gate, not the workflow state | MEASURED (files read, `gh` read-only) |
| Item 6: J2 tests exist and pass | Test file exists; the new test was NOT run here | CODE-READ; test run UNVERIFIED by me |
| Item 6: J2 works against TEST | Never dispatched (variable unset, founder choice open, trust policy not read) | UNVERIFIED |
| Item 10: runbook F1 to F3 fix still to do | Already folded in `f1c543e6e` (31 Dec): F1 host-rendering facts, F2 per-entry regex in section 4 item 2, F3 pending-deletion and `sites.env` wording. Re-verified here against `mshall/kiorly-workspace` `main` (identical to the cited `4ccea5df`): `kx-render-env.sh` line 12 `umask 077`, line 130 `kx_secret_exists sites`, lines 132 to 133 render and `mv`; `kx-deploy.sh` line 18 calls the renderer. The section 4 item 2 jq expression was executed on a synthetic value and returned `true`. No further defect found, so no runbook edit was made. The APPROVE of `20261230T1036Z` binds to the earlier hash, so a non-author re-read of the changed text is still open | MEASURED (source lines, jq on synthetic input) |
| Item 11: Q-799 dry run | Hermetic and local (synthetic signed-request doubles, no AWS, no docker). Run from a fresh worktree of `origin/main` containing PR 1064 (`0ffd4e5d` is an ancestor), with the primary checkout `node_modules` temporarily linked and removed afterwards, host load about 22 (below 60): `aws-test-journey.test.sh` 75 passed, 0 failed (exit 0); `aws-test-journey.precondition.test.sh` exit 0, all cases `ok`. Fixture result only, not TEST evidence | MEASURED (fixture) |

The `S11-N0 PASS` row on TEST, the issued synthetic client and every TEST readback stay UNVERIFIED. The J2 item moves from "agents now" to "founder class D choice": options and consequences are in `G5_J2_CLASS_D_DECISION_CARD_2026-12-31.md`.
