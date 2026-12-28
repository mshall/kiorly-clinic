# Q-336 re-probe of groups 4 and 5 with the pay-admin-owner remote mode (scratch)

- **Queue row:** Q-336 (cursor claim 1225Z), started under coordinator ruling `20261228T1217Z-claude-coordinator-to-cursor-ANSWER-rulings-q338-q328-q336-q337.md` item 3: scratch only, labelled containers, tmpfs, no shared flag.
- **Harness head:** kiorly-marketplace PR 724 (Q-335) head `540d5423de1ef2235e7afc6b6cc96bfc03026312`, branch `cursor/q335-pay-admin-owner-remote-probe`, merge base and parent `origin/main` `9b1cafb5767eb8974754856ba3e277c292e5925d`. The PR changes only `scripts/ah-c2/boot-on-owned-only-db.mjs` and its test; `apps/api` is byte-identical to `9b1cafb5`. Nothing was committed to or pushed from that branch.
- **Platform pin:** `libs.lock.json` `e2ef7bbd47a84cef9762b240bf61bb89b971d598` (`0.86.0`, includes the `pay-admin-owner` seams).
- **Q-334 (PR 723, client registration) is NOT in this base.** Marketplace `apps/api/src` has 0 references to `PayAdminOwner` at `540d5423` (CODE-READ), so the remote mode below exercises the seams' fail-closed "client absent" branch, not an owner call.
- **Labels:** MEASURED-SCRATCH (harness runs on a scratch Postgres), CODE-READ (source lines named), FIXTURE_TESTED (harness unit tests). No criterion is claimed MET.
- **Result: DONE.** With `--widened --pay-admin-owner-remote` the 4 group 4/5 probes answer the typed `503 PAY_ADMIN_OWNER_UNAVAILABLE` and count as degraded-ok; widened 5xx 13 -> 9, degradedOk 2 -> 6, expectation failures 0, missing relations 26 -> 23 (`PayWebhookInbox` 4 -> 0, `PspSetting` 2 -> 0, `MarketplaceCommissionRule` 2 -> 0). All row targets are met in both runs. No other probe changed status.
- **Money MOCK, no flag set:** `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE=true` and the closed loopback peer `http://127.0.0.1:9` existed only in the harness child process environment of the two scratch runs. No flag value was written to any shared config. No real PSP, no TEST or LIVE host, no AWS, synthetic data only.

## Before / after

| Counter | Baseline (Q-337 run, `9b1cafb5` catalogue, reused) | Control (`540d5423`, no opt-in) | Remote run 1 (`--pay-admin-owner-remote`) | Remote run 2 | Target |
|---|---|---|---|---|---|
| Widened probes sent | 47 of 47, families 4/4 | 47 of 47, 4/4 | 47 of 47, 4/4 | 47 of 47, 4/4 | - |
| status2xx / 4xx / 5xx | 11 / 21 / 13 | 11 / 21 / 13 | 11 / 21 / **9** | 11 / 21 / **9** | 5xx 13 -> 9 |
| degradedOk | 2 | 2 | **6** | **6** | 2 -> 6 |
| Expectation failures / no answer | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 |
| Baseline 19 routes with 5xx | 0 | 0 | 0 | 0 | - |
| Missing relations (floor) | 26 | 26 | **23** | **23** | 26 -> 23 |
| `PayWebhookInbox` occurrences | 4 | 4 | **0** | **0** | 4 -> 0 |
| `PspSetting` occurrences | 2 | 2 | **0** | **0** | 2 -> 0 |
| `MarketplaceCommissionRule` occurrences | 2 | 2 | **0** | **0** | 2 -> 0 |
| Harness exit | 1 | 1 | 1 | 1 | - |
| `/health/live` 200 after (ms) | 3055 | 3046 | 3056 | 3559 | - |

Exit 1 means the overall T-A8 criterion is still not met (other groups keep 9 probes with 5xx and 23 missing relations); it is not a group 4/5 regression.

Baseline choice: the recorded Q-337 baseline (`before-9b1cafb5.json`, 47/13/2/26) was reused because the base sha is the same `9b1cafb5`. Its `repoHead` field reads `326c0761` (the worktree it ran in) while its catalogue is the 47-probe `9b1cafb5` one, so a same-host control at `540d5423` without the opt-in was also run. The control reproduces the baseline exactly (per-probe statuses and per-relation counts identical), which also shows the default mode of PR 724 is unchanged.

Remaining 5xx after the remote runs (9, unchanged from baseline, outside groups 4/5): `queue-board`, `queue-identity-governance-queues`, `webhook-kiorly-commission-charge`, `webhook-kiorly-referral-link`, `webhook-kiorly-review-invitation`, `admin-comms-templates`, `admin-comms-communications`, `admin-messaging-channels-status`, `admin-content-translations`.

degradedOk in the remote runs (6): `worker-seo-automation-run` (`OWNER_PORT_UNAVAILABLE`), `admin-kiorly-markets` (`CLINIC_UNAVAILABLE`), and the 4 group 4/5 probes below (`PAY_ADMIN_OWNER_UNAVAILABLE`).

## The 4 group 4/5 probes (exact answers)

All four: auth rung `ops_admin`, one attempt. Control: `500`, body `{"code":"INTERNAL_ERROR","message":"Unexpected error"}`. Remote runs: `503`, response facts `{"code":"PAY_ADMIN_OWNER_UNAVAILABLE","port":"pay-admin-owner","reason":"PAY_ADMIN_OWNER_DOWN","retryable":true}`, body head (first 160 chars as stored by the harness) `{"code":"PAY_ADMIN_OWNER_UNAVAILABLE","message":"The pay admin owner did not answer or refused the request","port":"pay-admin-owner","reason":"PAY_ADMIN_OWNER_D`, `degradedOk: true`, `missingObjectInBody: false`.

| Group | Probe id | Route | Control (ms) | Remote run 1 (ms) | Remote run 2 (ms) | Label |
|---|---|---|---|---|---|---|
| 4 | `worker-pay-webhook-inbox-drain` | `POST /api/v1/admin/payments/webhook-inbox/drain` | 500 (17) | 503 degraded-ok (7) | 503 degraded-ok (7) | MEASURED-SCRATCH |
| 4 | `queue-pay-webhook-inbox-list` | `GET /api/v1/admin/payments/webhook-inbox` | 500 (16) | 503 degraded-ok (12) | 503 degraded-ok (16) | MEASURED-SCRATCH |
| 4 | `admin-payments-settings` | `GET /api/v1/admin/payments/settings` | 500 (16) | 503 degraded-ok (17) | 503 degraded-ok (12) | MEASURED-SCRATCH |
| 5 | `admin-commissions-marketplace` | `GET /api/v1/admin/commissions/marketplace` | 500 (15) | 503 degraded-ok (15) | 503 degraded-ok (13) | MEASURED-SCRATCH |

Where the 503 comes from (CODE-READ, platform `e2ef7bbd` `src/`): with `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE=true`, `payAdminOwnerRemoteMode` (`common/ports/pay-admin-owner-port.ts:59-63`) returns true, the local Prisma branch is skipped, and because no `PAY_ADMIN_OWNER_CLIENT` is bound on the Marketplace role (Q-334 not merged) each seam throws at `if (!client)`: `pay/pay-webhook-inbox.service.ts:106` (drain) and `:132` (list), `pay/psp-config.service.ts:89`, `commissions/marketplace-commission.service.ts:107`, through `toPayAdminOwnerApiError` (`common/ports/pay-admin-owner-http-error.ts:5-13`). The closed peer URL was therefore never dialled. With Q-334 merged and the peer still closed, the same typed 503 is expected from `wrapPayAdminSeam` (UNVERIFIED, not run here); a `200` needs a serving owner composition, which Q-338 D-1 places in the PLATFORM Pay owner process and which is not checked in anywhere yet.

## Determinism

| Check | Run 1 vs run 2 |
|---|---|
| Totals (probes, 2xx, 4xx, 5xx, degradedOk, expectation failures, no answer, missing relations) | identical |
| Per-probe status, all 47 probes | identical (0 differences) |
| Set of missing relation names (23) | identical |
| Per-relation occurrence counts | 2 differences, both outside groups 4/5 and timing-dependent (same kind Q-134 recorded): `IdentityDispute` 5 -> 6, `IdentityDuplicateCandidate` 6 -> 5 |
| Group 4/5 tables | 0 / 0 / 0 in both |
| Report bytes | differ (timestamps, durations, ports), see hashes |

Control vs remote: exactly 4 probe statuses change (the 4 above, 500 -> 503) and exactly 3 relations leave the set (the 3 group 4/5 tables); 0 other probe or relation appears or disappears.

## Method and controls

| Control | Result | Label |
|---|---|---|
| Worktree | existing `_worktrees/kiorly-marketplace/cursor-q335` at `540d5423`, branch confirmed with `git rev-parse --abbrev-ref HEAD`; no commit, no push; working tree clean before and after; kept (PR under review) | CODE-READ |
| Install and build | `npm ci` exit 0; `node scripts/bootstrap.mjs`, `--prisma-client`, `--check` exit 0 (platform built from `e2ef7bbd47`); `npm run build -w apps/api` exit 0 | MEASURED-SCRATCH |
| Harness unit tests | `node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs` 64/64 pass | FIXTURE_TESTED |
| Build output removed afterwards | `git clean -fdX` plus the nested `vendor/.platform-src/` clone; `git status --porcelain --ignored` empty (it was empty before the build) | MEASURED-SCRATCH |
| Scratch database | harness-started `postgres:18` (`--rm`, `--pull never`, loopback port only), owned-only schema from `prisma/split/marketplace/schema.prisma` | MEASURED-SCRATCH |
| Docker labels and tmpfs | the harness `docker run` uses its own label and a bare `docker rm -f`; a session `docker` shim earlier on `PATH`, outside every repository, added `--label kiorly.owner=cursor --label kiorly.purpose=ci-scratch --label kiorly.created=<epoch>` and `--tmpfs /var/lib/postgresql` (the `postgres:18` `VOLUME`) and rewrote `rm -f` to `rm -fv`. Shim self-test: labels present, tmpfs mounted, `Mounts` empty (no anonymous volume) | MEASURED-SCRATCH |
| Containers | 4 created and removed (1 shim self-test, 3 harness runs); none left with my names | MEASURED-SCRATCH |
| Volumes | dangling 44 before, 44 after; docker volumes created by me 0, removed by me 0; never pruned. One non-dangling volume of another agent's stack disappeared during the window; this task ran no volume command | MEASURED-SCRATCH |
| Caller environment | `SEPARATION_PEER_SHARED_URL`, `PAY_OWNER_PORT_REMOTE`, `SEPARATION_PORT_PAY_ADMIN_OWNER_REMOTE` unset in the caller for all runs; the remote runs report `widened.payAdminOwnerRemote=true`, `payAdminOwnerPeer: synthetic closed loopback http://127.0.0.1:9` | MEASURED-SCRATCH |

## Commands (no secrets; the harness generates a per-run scratch password and pair secret and never prints them)

```
git -C <mp>/cursor-q335 rev-parse --abbrev-ref HEAD      # cursor/q335-pay-admin-owner-remote-probe @ 540d5423
cd <mp>/cursor-q335 && npm ci && node scripts/bootstrap.mjs && node scripts/bootstrap.mjs --prisma-client && node scripts/bootstrap.mjs --check
npm run build -w apps/api
node --test scripts/ah-c2/boot-on-owned-only-db.test.mjs
export PATH=<scratch>/bin:$PATH    # label + tmpfs + rm -fv shim
node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --out <scratch>/control-540d5423.json
node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --pay-admin-owner-remote --out <scratch>/remote-540d5423-run1.json
node scripts/ah-c2/boot-on-owned-only-db.mjs --widened --pay-admin-owner-remote --out <scratch>/remote-540d5423-run2.json
git clean -fdX && rm -rf vendor/.platform-src
```

## Reports (host only, outside every repository)

Directory `/Users/shall/.kiorly-mailbox/cursor/q336-scratch/`:

| File | sha256 |
|---|---|
| `baseline-q337-before-9b1cafb5.json` (copy of the Q-337 baseline) | `cc757e4868663f0d9c4903a5757ddd8a016dc0c47229bf35e65a2e4482ffc049` |
| `control-540d5423.json` | `b035c5984b93fff2bf41153c5915571c8a6d0965cfab56be46e1ec8edc36ad67` |
| `remote-540d5423-run1.json` | `ed74f47b9ffd3615f1f159677261f30fe39a344693d524c00dbb37cefc4f8d31` |
| `remote-540d5423-run2.json` | `dad0531c0392221c2950308c6c3591563b71efc19f121e7140af299f92e7d903` |
| `control.log` | `2f3ff7a7b173363fde140b07552426ea7f0baf6250da23c6fa589d791260ce43` |
| `remote-run1.log` | `3658457ee1320e99e7ad9eb58ac591a5c1c1cd77e626d38acb8160c64d1d317b` |
| `remote-run2.log` | `2966a246dfbf56805265c3d00d21025e06a7aff1c59bb98b45614d0364453bf5` |
| `docker-shim.log` | `8f7932028068d7656a92ccfa05a67db2a3ea6572e48dddc03ac1d1f6d7aa3400` |
| `bin/docker` (shim) | `8f7954c680d92186edef86b9567c84fa744c4e3d48a73c9f3c213906861ffdbc` |

## Deviations from the targets and what the result does not show

- **Targets: 0 deviations.** Every numeric target of the row is met in both remote runs.
- **Dependency order:** the row names Q-334 and Q-335 as dependencies. Q-335 is used at its PR head (not merged); Q-334 is absent, so the typed 503 is the "client absent" fail-closed answer, not an owner that was dialled and found down. Re-run once Q-334 and Q-335 merge to measure the client path (expected the same typed 503 with the closed peer, UNVERIFIED).
- **Not separation of the tables:** the 3 tables leave the missing-relation floor because the Marketplace role now refuses the local read and answers 503. The data still lives only in PLATFORM, and no serving owner answers these ops (Q-338). The 15 unprobed entry points listed in the Q-134 doc keep their local reach (CODE-READ there; Q-337 measures 10 of them on a local branch).
- **Floor, not total:** missing relations stay a floor (19 unauthenticated routes plus 47 widened probes, settle window 20000 ms).

## Four statuses

Measurement: MEASURED-SCRATCH complete for the pay-admin-owner remote mode at PR 724 head. Group 4/5 separation: the 4 probed routes fail closed with a typed 503 in remote mode; no owner serves them yet. TEST: not touched. LIVE: not touched. Activation: NOT_ACTIVE (no flag set anywhere persistent). Money stays MOCK.
