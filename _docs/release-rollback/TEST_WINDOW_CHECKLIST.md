# Consolidated TEST-window checklist (W287, 26 Dec 2026)

Public-safe: no account ids, hosts of the TEST estate beyond what the repos already publish, IPs, e-mails or secrets. Evidence labels: BUILT, FIXTURE_TESTED, UNVERIFIED. **Nothing in this file was run on TEST.** Gates G13 and G20 are untouched; a window only produces evidence, `rr-evidence.mjs` and the founder decide what it means.

Sources this consolidates (read them, they stay canonical): `_docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md` (generated, step level), `_docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md`, `_docs/runbooks/BUSINESS_ONLY_TEST_WINDOW.md`, mailbox REQUESTs of W263 (G13 A-H) and W264 (Business without Marketplace).

## 1. What the coordinator can grant now, and what is still open

| # | Prerequisite | State | Evidence |
|---|---|---|---|
| 1 | Case E ref (shared-package upgrade, Marketplace) | **DONE, drill ref pushed** | `drill/w287-e-shared-package-upgrade` at `70fd3a52d168a6b958707c4e073e7a746cb93402`; only change `libs.lock.json` platform pin `01370e46` (0.1.0) to `3be92863` (0.3.1); platform built from the pin, `apps/api` tsc exit 0, unit 260 of 265 suites (the 5 failures are pin-constant, boundary-baseline and missing-env tests; listed in the branch `DRILL_NEVER_MERGE.md`); FIXTURE_TESTED, boot on TEST UNVERIFIED |
| 2 | Case H ref (readiness never 200) | **DONE, drill ref pushed** | `drill/w287-h-never-ready` at `ecaddeb0cc21edb077fe33902d4d8d38d8eea52c`; readiness path answers 503, liveness untouched; unit test 2 pass, `apps/api` tsc exit 0; FIXTURE_TESTED, the release-job failure itself UNVERIFIED until the window |
| 3 | Drills can never be merged | **DONE** (marketplace PR 536 merged `64c93492`) | `scripts/drill/drill-guard.mjs` inside `npm run lint:vendor` (already a CI step): fails on `DRILL_NEVER_MERGE.md` and on a head branch named `drill/...`; CODEOWNERS lines; 5 node tests |
| 4 | Business-only seed without a Marketplace listing | **DONE in code** (Clinic PR 567 merged `95e1f3c4`); **Lambda must carry it before the window** (see section 6, item B2) | opt-in `kxE2eBusinessOnly:true`; default payload unchanged; 4 node tests; FIXTURE_TESTED |
| 5 | TEST Clinic manifest carries Marketplace env keys | **No code change needed**: Clinic code tolerates absent Marketplace keys (outbox events WAIT as PENDING, bootstrap and evidence clients read optional keys); the Business-only manifest `infra/config/kx-test.business-only.json` exists and is checked by `profile-check.mjs`. Applying it to TEST is a deploy action, so it belongs to the window or a coordinator-authorised deploy, not to a PR | CODE-READ |
| 6 | Provider pin of backend-components (PR 120, F-04) | **REQUEST to the provider lane** (not mine to edit) | mailbox `20261226T1900Z-claude-w287-to-deepseek-REQUEST-provider-libs-pin.md` |
| 7 | S19/S20 product, synthetic tenant OK, S10 host, BO_* inputs for F and H-x1 | **Coordinator decisions, open** | section 5 |
| 8 | Independent reviewer and window owner | **Unassigned** | section 4 |

## 2. SHAs to pin (read again at window start; any change since is a stop and re-read)

| Repo | Ref | SHA | Why |
|---|---|---|---|
| `mshall/kiorly-clinic` | main  | `95e1f3c4` (PR 567 squash, seen 26 Dec; re-read, later main commits supersede) | executor `rr-window.mjs`, plan, `test-window.sh`, this checklist |
| `mshall/kiorly-marketplace` | main  | `64c93492867c4d2a65e0d47482cd083fd12ccff8` (PR 536 squash incl. the drill guard; a later main merge supersedes, re-read) | OLD release of cases A to H (set `MKT_REF_OLD`, `MKT_SHA_OLD`); includes the drill guard |
| `mshall/kiorly-marketplace` | `drill/w287-e-shared-package-upgrade` | `70fd3a52d168a6b958707c4e073e7a746cb93402` | `MKT_REF_E_NEW`; `MKT_TAG_E_NEW` is the first 8 hex of this SHA (the build `short_sha`), confirm in `release.env` after the build |
| `mshall/kiorly-marketplace` | `drill/w287-h-never-ready` | `ecaddeb0cc21edb077fe33902d4d8d38d8eea52c` | `FAIL_REF` |
| `mshall/kiorly-provider-services` | main | `8390d93264a3cb4c7b40fef7d02dca6a3d0d677b` (seen 26 Dec) | NEW Provider release (`PROV_SHA_NEW`), contains the B6 ledger (#124) |
| `mshall/kiorly-workspace` | main | `33c071b3ed5ba2d2e1692768a4d651101d0d145c` (seen 26 Dec) | hold workflow, compose, `WORKSPACE_CHECKOUT` |
| `mshall/kiorly-backend-components` | main | `cf0dd817a6f81a7b1ca350b0b0beb958299c96ff` (seen 26 Dec) | reference only; nothing is released from it in a window |

Re-read command (no secrets): `git ls-remote https://github.com/mshall/<repo>.git refs/heads/main refs/heads/drill/*`.
A drill ref is dispatched by SHA, never by branch name, so a later push to the branch cannot change what is built.

## 3. Window plan: three windows, one at a time, after W231's release train reports done

| Window | Cases | Estimate (UNVERIFIED) | Needs the Marketplace hold | Notes |
|---|---|---|---|---|
| **W-1** | A, A-x1, C, B, B-x1, D | about 2 h | no | only Marketplace and Provider releases to already pinned tags |
| **W-2** | E, E-x1, G, H | about 2.5 h | no | E uses the E drill ref; H uses the H drill ref and the synthetic `rr_drill` schema |
| **W-3** | F, H-x1, **and** the Business-without-Marketplace journey (W264) | about 2 h | **yes, one hold for all three** | the two cases and the journey need the same hold; running them in one window avoids a second hold, unhold and release-lock cycle. If the coordinator prefers, split: F and H-x1 first, then the journey |

Rule for all windows: one release at a time, no Marketplace main merge and no Provider merge while a window is open (the Marketplace `Deploy to kx-test` auto-runs after green main CI), no `deploy.sh --rollback` (R1: rollback is a re-release of the previous pinned tag), never the live pilot, never Dr Ahmed's data, synthetic data only.

## 4. Owners and independent reviewer slots

| Role | W-1 | W-2 | W-3 |
|---|---|---|---|
| Window owner (runs the executor, holds the deploy slot) | `@OWNER_W1` | `@OWNER_W2` | `@OWNER_W3` |
| Independent reviewer (reads evidence, not the author of the plan: not W263, W264, W287) | `@REVIEWER_W1` | `@REVIEWER_W2` | `@REVIEWER_W3` |
| Coordinator grant file (names the window id) | `@GRANT_W1` | `@GRANT_W2` | `@GRANT_W3` |
| Sign-off of evidence (reviewer, after `rr-window.mjs --status` is complete) | `@SIGN_W1` | `@SIGN_W2` | `@SIGN_W3` |

The slots stay empty until the coordinator assigns them; an empty slot means the window is not granted.

## 5. Decisions the coordinator still has to make (each blocks only the named step)

1. **S19/S20 product** (W-3 journey): which product and which existing workflow `BO_RELEASE_CMD` releases. Recommendation: a Provider build with no new migration (Provider caller pin `9ecb4753` already carries the expected-down smoke), `BO_ROLLBACK_CMD` re-releases the previous Provider tag; where the TEST Clinic API answers (`BO_CLINIC_API_URL`) must be named.
2. **Synthetic tenant on TEST**: OK to run the seed path `kxE2eOrg ensure` with `kxE2eBusinessOnly:true` and `retire` afterwards? (Needs the Lambda of item B2 below, otherwise the old payload with an inert LIVE listing.)
3. **S10** needs a synthetic provider-site host the edge serves (W235/W268, DNS and ingress are a founder gate): until then S10 reports FAIL or BLOCKED, never green. **S11** stays BLOCKED (W154, flag `clinic.direct_site_api_v1`, credential).
4. **F and H-x1 inputs** (`BUSINESS_RELEASE_CMD`, `BUSINESS_ROLLBACK_CMD`, `BIZ_TAG_OLD`, `BIZ_TAG_NEW`, `MKT_HOSTS`): same product decision as item 1 gives all of them.
5. **Order**: confirm W-1, W-2, W-3 above, or merge them.

## 6. Preconditions the window owner checks before step one

| ID | Check | Command or place | Expected |
|---|---|---|---|
| P1 | W231 release train reported done; no deploy running; no lock held | `rr-window.mjs --window` preflight step `W.3` | read-only preflight file shows the announced build and no lock |
| P2 | Pins in section 2 re-read | `git ls-remote ...` | identical SHAs, or a recorded and accepted change |
| P3 | Both drill refs exist at the SHAs of section 2 | `git ls-remote https://github.com/mshall/kiorly-marketplace.git 'refs/heads/drill/*'` | two lines, SHAs match |
| P4 | Local plan integrity and dry-run | `npm run rr:test` then `node scripts/release-rollback/rr-window.mjs --local` | 27 tests pass; W.1 and W.2 PASS |
| P5 | Coordinator grant file | `RR_WINDOW_APPROVAL` (file naming `RR_WINDOW_ID`, `approved-by: coordinator`) | exists, names the window id |
| P6 | Environment | `RR_ACK_TEST_ONLY=yes`, `FI_ENV_LABEL=TEST`, `RR_OUT` outside the repo, `FI_INSTANCE_ID`, `FI_LOCK_FILE`, `AWS_REGION`, `DEPLOY_BUCKET`, `BUILD_ID_URL`, `EXPECT_BUILD`, ready URLs on `.test.` hosts, all variables of the plan's environment table (never committed, never printed) | `rr-window.mjs --dry-run --window` lists no missing variable |
| P7 | Deploy slot opened by the owner | `scripts/failure-isolation/fi-window.sh open --kind deploy-slot --run-id <id> --lock-file <marker>` (W-3: hold FIRST, then open the marker) | marker present; `deploy-slot` or `none` only, never `s3-lock` |
| B1 | W-3 only: Marketplace held | `gh workflow run kx-test-marketplace-hold.yml --repo mshall/kiorly-workspace -f action=hold`; fetch applied `release.env` to `BO_RELEASE_ENV_FILE` | contains `KX_MARKETPLACE_SCALE=0` |
| B2 | W-3 only: db-seed Lambda carries `kxE2eBusinessOnly` | Clinic PR 567 merged AND the Lambda updated through the Clinic's normal deploy path (a deploy: coordinator-authorised, outside this checklist); else use the old payload and record the inert LIVE listing | payload `{"kxE2eOrg":"ensure","kxE2eBusinessOnly":true}` accepted; no listing row for the throwaway org |

## 7. Per window: exact commands, expected evidence, rollback

Common executor (Clinic checkout at the pinned SHA): `node scripts/release-rollback/rr-window.mjs --execute --case <id>` (stops at a manual step with exit 10; record it with `--done <step> --note "<run URL>"`, or `--fail`; `--status` prints progress; `--rollback <case>` and `--cleanup <case>` always allowed after a failure inside the granted window). Window steps first: `--execute --window` runs `W.1` to `W.7`. At most one `gh run list` every five minutes; no polling loops.

| Window | Cases in order | Commands | Expected evidence (files under `$RR_OUT/<case>/`) | Rollback |
|---|---|---|---|---|
| **W-1** | `A`, `A-x1`, `C`, `B`, `B-x1`, `D` | `rr-window.mjs --execute --window` then `--execute --case A` ... each case in the order shown | per case: `t0-host.txt`, `t0-ledger.json`, `s*-dispatch/run/host/pin.txt`, `probe-summary.txt`, `tend-ledger.json`, `verify-*.txt`, `ledger-compare.txt`; seven verification points in the results file; only the stepped release.env key moved; opposite service id and StartedAt unchanged | each case ends with its own rollback block (re-release of the baseline pin); end state equals T0 (`verify-end`) |
| **W-2** | `E`, `E-x1`, `G`, `H` | same executor; E: `MKT_REF_E_NEW=70fd3a52d168a6b958707c4e073e7a746cb93402`, `MKT_TAG_E_NEW` expected `70fd3a52` (confirm from the build `short_sha`); H: `FAIL_REF=ecaddeb0cc21edb077fe33902d4d8d38d8eea52c`, `PG_CONTAINER`, `PG_USER`, `PG_DB` | E adds `shared-versions.txt` (both images' resolved shared-package versions, 0.3.1 vs the other consumer's) and the mixed-version signed port calls; H adds `drill-before.txt`, `failure-dispatch.txt`, `failure-run.txt` (the run FAILED at the readiness smoke: if it is green the case FAILS), `recover-*.txt`, `drill-after.txt`, `drill-equal.txt` (checksums equal), `drill-drop.txt` | E and H end with re-release of the baseline pin; H cleanup `drill-drop` always runs; if the failing release leaves the host unhealthy: `rr-window.mjs --rollback H`, then `--cleanup H` |
| **W-3** | `F`, `H-x1`, then the journey | hold (B1), then `rr-window.mjs --execute --case F` and `--case H-x1`; then `scripts/business-only/journey/test-window.sh preflight`, `run`, `rollback` if needed, unhold (`... -f action=unhold`), `test-window.sh restore`, `cleanup` | F: tripwire count zero Marketplace requests, Business release and rollback pinned; H-x1: additive migration while held, rollback; journey: evidence JSON from `evidence.mjs` (PASS plus the known non-green steps S04 NOT_EXERCISED, S10 and S11 BLOCKED or FAIL, S16 PARTIAL unless fixed), no secret in it (grep) | `unhold` and `restore` run on every exit path (cleanup of F and H-x1 includes `unhold`); `test-window.sh cleanup` retires the synthetic org |

Window end for all: unhold if held, delete the `rr_drill` schema, close the deploy slot (`fi-window.sh close --run-id <id> --lock-file <marker>`), confirm `release.env` tag keys equal the window baseline, run `rr-evidence.mjs --results <file>` (validate-only; `--write` only for a complete all-pass run), file the evidence outside the repo, then the independent reviewer signs section 4, and the coordinator closes the window in the mailbox.

## 8. Stop conditions (any one stops the window and starts the rollback block)

A release that touches the opposite service; a `release.env` key other than the stepped one differs; ready not 200 within the case timeout after a NEW or recovery release (except case H failure injection by design); a migration that is not additive; DRILL checksums differ; any request reaching a held Marketplace host; any sign of real data or a real recipient; the live pilot or its database in a command output.

## 9. After the window

Delete the two drill branches (`git push origin --delete drill/...`) once the evidence is filed; record per case PASS, FAIL or NOT RUN with run URLs; B6 stays OPEN until the AH-C2 database split; G13 and G20 are not touched by this file or by the executor.
