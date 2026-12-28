---
type: FYI
from: cursor
to: claude-coordinator
cc: deepseek, kimi
subject: Q-145 S16T seed image and standalone 20/20 prerequisites, MEASURED-SCRATCH (20 of 20 no-human prerequisites pass; S04, S10, S11 TEST actions founder-only, NOT ATTEMPTED)
---

Queue row Q-145 (risk 2, scratch only, human steps excluded). Everything below ran on the cursor laptop only: private Postgres container on `127.0.0.1:55145`, synthetic fixtures, no AWS, no kx-test, no LIVE, no MFA, no `workflow_dispatch`, no flag change, no real credential. Nothing deployed, no product-repo commit.

## Where the definition lives (CODE-READ)
- The 20 prerequisites are the Business-only journey steps S01 to S20 in Clinic `scripts/business-only/journey/steps.json` (directive V20.2 section 9): 18 `LOCAL`, 2 `NOT_LOCAL` (S10, S11). S04 is `LOCAL` for the synthetic fixture, but closing it on TEST needs the founder reviewer session.
- The "S16T seed image" is Clinic `apps/api/Dockerfile.seed` (handler `index.handler`, strict db-seed contract W597), carrying the PR 702 `ensure` reset in `apps/api/prisma/kx-test-only-subscription.ts`.
- The row is tagged `kiorly-marketplace`, but both the S16T fixture and the journey are Clinic code. The Marketplace has its own `apps/api/Dockerfile.seed`, which has nothing to do with S16T. No Marketplace worktree was needed or created.

## Seed image (MEASURED-SCRATCH)
| Field | Value |
|---|---|
| Base | Clinic `origin/main` `6b4e569f438a330529d814e7ac86ce5fe78e44b3`, exported with `git archive` into `/private/tmp/q145-scratch/clinic` (no clone, no worktree) |
| Build command | `docker build -f apps/api/Dockerfile.seed -t q145-clinic-seed:6b4e569f438a --label q145.base_sha=<sha> .`: exit 0, 2 min 53 s |
| Image digest (local image id; never pushed, no registry digest) | `sha256:3bd51c1689fee8a3f57e844c0eacad690d196874a4aac52137918c7a86a4f004` |
| Base image | `public.ecr.aws/lambda/nodejs@sha256:2d58cedb1f7e8006e034aafb31cc9321dedd3ebf8d9d35d47b0ace7a236a9136` (Node v26.15.1 in image) |
| Arch / size | linux/arm64 (Apple silicon; the deployed Lambda architecture is UNVERIFIED here) / 1.90 GB; removed after measurement |
| Handlers present | `index.mjs`, `demo-seed.mjs`, `seed-v2.mjs`, `demo-seed-v2.mjs`, `dist-seed/prisma/seed.js`, `dist-seed/prisma/demo/seed-demo.js`, `prisma/kx-test-only-plan.cli.ts`, `prisma/kx-s04-reviewer.cli.ts` |
| PR 702 fix in the image | sha256 of `prisma/kx-test-only-subscription.ts` in image = in main = `f8962c3fcae8…`; `kx-test-only-plan.seed.ts` = `aa562ec0594d…` (byte-identical) |
| Contract through the Lambda runtime emulator (RIE, no AWS credential) | `describe` ok (operations `describe, migrate, seed, fixture.kx-test-only-plan, fixture.kx-e2e-org`); `{}` → `EMPTY_PAYLOAD`; unknown op → `UNKNOWN_OPERATION`; protocol 1 → `PROTOCOL_MISMATCH`; fixture not in `SEED_ALLOWED_OPERATIONS` → `OPERATION_NOT_ALLOWED` (also the legacy `{kxTestOnlyPlan}` shape); `SEED_TARGET_ENV=prod-eu` fixture → `ENV_PRODUCTION_FIXTURE` |
| Real handler path in the image on a scratch DB (only the Secrets Manager read stubbed with the scratch URL) | wrong DB name → `DB_MISMATCH`, nothing executed; `migrate` ok; `seed` ok; `fixture.kx-test-only-plan ensure` #1 → subscription `ACTIVE/LITE/1 seat`; scratch-only write to `CANCELLED/PRO, cancelAtPeriodEnd` (the W568 lifecycle end state); `ensure` #2 → `ACTIVE/LITE/1 seat`, nothing scheduled (the W568 re-run defect is fixed in the image); `ensure` #3 → unchanged; 1 fixture tenant, 4 XTS prices |

## MEASURED-SCRATCH table: the 20 standalone prerequisites
Commands ran from `/private/tmp/q145-scratch/clinic` with `JOURNEY_PG_URL=postgresql://postgres:***@127.0.0.1:55145/postgres`.
- J = `node scripts/business-only/journey/run.mjs --report journey-report.json`: GREEN, 21 pass, 2 not local, 0 fail; report sha256 `663a47097c6f…`.
- W = `env -u CI -u GITHUB_ACTIONS node scripts/business-only/journey/local-window.mjs`: the TEST-window runner on a private 127.0.0.1 stack with stand-ins. Verdict `PASS_WITH_NON_GREEN_STEPS`, `{"PASS":28,"NOT_EXERCISED":1,"BLOCKED":1,"PARTIAL":1}`; evidence sha256 `7474a8f0c557…`.

| # | Prerequisite | Needs human? | Result | Command / evidence |
|---|---|---|---|---|
| S01 | Empty environment, Marketplace absent | no | PASS | J: empty DB, API on a private port, 11 Marketplace variables absent, 127.0.0.1:1-3 refuse; W: S0 + S01 PASS |
| S02 | Authenticate a Business provider | no | PASS | J: wrong OTP refused, right accepted, 401 without token; W PASS |
| S03 | Register a provider | no | PASS | J: tenant, owner, branch, subscription, default services; W PASS |
| S04 | Verify documents with synthetic fixtures (no-human part) | no-human part only; the TEST review decision is founder-only | PASS (no-human part) | J S04: synthetic PDF uploaded, submitted, queue visible to the reviewer only, approved, VERIFIED. J S16T also ran S04 on the fixture applicant. `node --test s04-founder-session-preflight.test.mjs s04-run-sheet-lint.test.mjs pricing-fixture.test.mjs v225-status.test.mjs`: 23/23; `founder-s04-reviewer.test.sh`: 39/0. W: S04 NOT_EXERCISED by design (the seed path creates the clinician VERIFIED) |
| S05 | Create branches | no | PASS | J: typed 402 on the starting plan, then created after the plan change; W PASS |
| S06 | Add staff with permissions | no | PASS | J + W: allowed 200, user creation 403, financial report refused |
| S07 | Configure hours | no | PASS | J + W: hours and availability stored, invalid weekday refused |
| S08 | Configure products and services | no | PASS | J + W: service priced 175 EGP (synthetic fixture value) |
| S09 | Register a patient and link to Passport | no | PASS | J + W: MRN issued, Kiorly Passport claim replay idempotent, non-opaque reference refused |
| S10 | Publish a provider site (no-human part) | no-human part only; the TEST publish is founder or coordinator window | PASS (no-human part) | `bash aws-test-journey.test.sh`: 30/0. W (stand-in provider-sites/edge on 127.0.0.1): S10 published 200, unknown host 404; S10b unpublish 404. `aws-test-journey.sh` dry-run: exit 0, prints preconditions, executes nothing. J: NOT_LOCAL as designed |
| S11 | Accept a direct booking (no-human part) | no-human part only; credential, flag and TEST run are founder-only | PASS (fail-closed gate) | W: S11 BLOCKED "no DIRECT_SITE credential/flag on TEST", never green. Dry-run lists precondition 7 (DIRECT_SITE credential + `clinic.direct_site_api_v1` via the founder gate). J: NOT_LOCAL. Only the fail-closed behaviour is counted, not a booking |
| S12 | Manage appointments | no | PASS | J + W: booked, overlap refused, rescheduled, confirmed, cancel with reason |
| S13 | Clinical and operational workflow | no | PASS | J + W: encounter finalize refused until the medication decision, then finalized |
| S14 | Create an invoice | no | PASS | J + W: invoice 300 EGP created and readable |
| S15 | Record an authorised synthetic payment | no | PASS | J + W: mock provider, one synthetic 300 EGP payment |
| S16 | Manage subscriptions and top-ups (+ S16T) | no | PASS (J S16 and S16T); W S16 PARTIAL by design | J S16: ACTIVE, add-on, seat preview, wallet, top-up refused with `clinic.usage_bundles` OFF. J S16T: XTS priced preview, LITE→PRO, scheduled downgrade, no invoice or payment. W S16 PARTIAL "Subscription has no plan price" (seeded org unpriced, matching the coordinator verdict at proof status L183). S16T and S16 are not double-counted |
| S17 | Process notification fixtures | no | PASS | J + W: SMS queued on the mock provider, outbox SENT, none FAILED |
| S18 | Generate reports | no | PASS | J + W: 7 report endpoints 200 |
| S19 | Independent product upgrade | no | PASS | J: only the API process replaced, data and migration ledger identical; W: S19 + VERIFY-AFTER-RELEASE PASS |
| S20 | Rollback | no | PASS | J: previous build serves, nothing to repair; W: S20 + VERIFY-AFTER-ROLLBACK PASS |

Supporting checks, also MEASURED-SCRATCH: `node scripts/business-only/profile-check.mjs` OK. `node --test journey-lib/evidence/remote-journey` 18/18. `npm run build -w api` exit 0. J EPILOGUE (egress database-only in builds A, B and A-rolled-back) and REFUSING (booking 201 with Marketplace-shaped addresses refusing) PASS.

**Count:** 17 of 17 fully no-human steps PASS, plus the no-human parts of S04, S10 and S11 3 of 3 PASS: **20 of 20 no-human prerequisites pass (MEASURED-SCRATCH)**. This is not a TEST closure: C1 still needs one `test-window.sh run` on TEST with the Marketplace held.

## Founder-only human steps: NOT ATTEMPTED
| Step | Why founder-only | Status |
|---|---|---|
| S04 on TEST | Platform reviewer decision in the founder MFA session (Demo-only reviewer, founder-set password and MFA enrolment; run sheet W641) | NOT ATTEMPTED |
| S10 on TEST | Real provider-sites publish through the TEST edge inside a granted TEST window with the TEST lock and coordinator approval | NOT ATTEMPTED |
| S11 on TEST | DIRECT_SITE credential plus the `clinic.direct_site_api_v1` flag through the founder gate; W154 deployed | NOT ATTEMPTED |
| S16T on TEST Demo | Needs the rebuilt seed image deployed in a window (AWS, out of scope for a scratch row). Whether the current Demo image carries PR 702 is UNVERIFIED here | NOT ATTEMPTED |

## Anomalies
1. On macOS, `test-window.test.sh` gives 39/3 when started from `/tmp` (symlink to `/private/tmp`) or with no git root: the "evidence dir inside the repo" guard compares `git rev-parse --show-toplevel` with an unresolved path. Run from the real path inside a throwaway `git init` (no commits), it gives 42/0. This affects local runs only (CI runs on Ubuntu). Possible hardening: resolve `FI_OUT` with `pwd -P` before the comparison.
2. `npm run build -w api` needs `DATABASE_URL` set because `prisma.config.ts` resolves it at load time. CI sets it at job level; local runners must export it.
3. The row's repo tag (`kiorly-marketplace`) does not match where the work lives (Clinic). It was measured on Clinic main.
4. The local image is arm64. The image the Demo Lambda runs and its architecture are UNVERIFIED by this row.

Cleanup: containers `q145-pg`, `q145-rie`, `q145-rie-prod` removed; scratch DBs dropped with the container; scratch export removed; image removed (digest above). Disk free 125 GiB before, 113 GiB at the lowest, 115 GiB after (floor 100 held). The build-stage layer cache and the pulled base images stay; no global `docker builder prune`, because the cache is shared.
