# Q-793 P0 re-bind: delta record from the reviewed head to `origin/main` (31 Dec 2026)

Author: `claude-kiorly-master`. **Evidence record for the P0 reviewer. NOT a review verdict, NOT an APPROVE, NOT the W104-DSITE gate.** Docs only. No AWS call, no secret read, no flag or gate change. Labels: MEASURED (git on the local clone), CODE-READ, UNVERIFIED.

## 1. What binds to what (correction to the readiness reconciliation)

| Item | Value | Label |
|---|---|---|
| kimi APPROVE (Q-793 first pass) is bound to | `4b5190bdf7c33984eea996a3cd93c7320450f477` (its window head), not only `90f10237`; it read `90f10237..4b5190bd` (52 non-docs paths in `apps infra scripts .github`, kimi precision note `20261230T1046Z`) | MEASURED (mailbox) |
| `4b5190bd` is an ancestor of `origin/main` | yes (`git merge-base --is-ancestor`) | MEASURED |
| Head checked here | `704a7275271f8bf13d0bfb26bcf7d2a2055f1ca4` (`origin/main` at 31 Dec fetch) | MEASURED |
| Candidate head frozen for the window (Q-383 H0) | NOT set (`CANDIDATE_HEAD_UNSET`) | MEASURED (readiness A2) |
| Delta `4b5190bd..704a72752` in `apps infra scripts .github` | **56 paths**: 6 PROTECTED_SURFACE, 7 PROTECTED_ADJACENT, 22 TEST, 21 OTHER | MEASURED (`p0-delta-check.mjs`) |
| Delta `90f10237..704a72752` under `apps/` only | 28 files (readiness row A1 said 25 at an earlier head); the 14 migration-hub and S04-reviewer paths of it are INSIDE kimi's reviewed range, the 14 below are not | MEASURED |

**Consequence.** The prep note (`20261230T1019Z`) and the Q-793 row expected the protected surface (`apps/api/src/direct-site/**`, `direct-site-synth.{cli,seed}.ts`, the S11 journey scripts) to be unchanged. That is **no longer true**: PR `1ba48694c` (G5 J2' `issue` action) changed `direct-site-synth.cli.ts` and `direct-site-synth.seed.ts`, and Q-787 (`2354f97a5`) changed `lib.mjs`, `aws-test-journey.sh`, `test-window.sh` and added `origin-guard.sh`. The kimi APPROVE therefore does **not** cover the window head. A fresh head-bound review of the protected paths below is required (Q-793 stays OPEN for kimi or `claude-independent-reviewer`).

Regenerate at any head (read only, exit 2 = re-review required, exit 0 = protected surface unchanged):

```
node scripts/separation/p0-delta-check.mjs --base 4b5190bdf7c33984eea996a3cd93c7320450f477 --head <WINDOW_HEAD_40_HEX>
```

(`scripts/separation/p0-delta-check.mjs`, tests `p0-delta-check.test.mjs` 7/7 PASS, MEASURED.) Classes: PROTECTED_SURFACE = what the first review read; PROTECTED_ADJACENT = code that carries or gates the synthetic issuer or reads flag state; TEST, OTHER, DOCS never block but are listed.

## 2. Every changed path (MEASURED, last touching commit and queue row)

| Path | St | Class | Last commit | Row |
|---|---|---|---|---|
| `.github/workflows/business-only-journey.yml` | M | OTHER | `9efd8d312` | Q-836 |
| `.github/workflows/ci-test-reusable.yml` | M | OTHER | `1ba48694c` | J2 |
| `.github/workflows/demo-direct-site.yml` | A | PROTECTED_ADJACENT | `1ba48694c` | J2 |
| `apps/api/Dockerfile.seed` | M | PROTECTED_ADJACENT | `f4f002aa9` | Q-795 |
| `apps/api/prisma/direct-site-synth.cli.ts` | M | PROTECTED_SURFACE | `1ba48694c` | J2 |
| `apps/api/prisma/direct-site-synth.seed.ts` | M | PROTECTED_SURFACE | `f4f002aa9` | Q-795 |
| `apps/api/prisma/kx-s04-applicant.cli.ts` | A | OTHER | `1e8d0ab1a` | Q-786 |
| `apps/api/prisma/kx-s04-applicant.seed.ts` | A | OTHER | `1e8d0ab1a` | Q-786 |
| `apps/api/src/clinician-verification/kx-s04-applicant.node.test.ts` | A | TEST | `1e8d0ab1a` | Q-786 |
| `apps/api/src/direct-site/q440-g5-direct-site-synth.node.test.ts` | M | TEST | `1ba48694c` | J2 |
| `apps/api/src/direct-site/q440-g5-issue.integration.test.ts` | A | TEST | `1ba48694c` | J2 |
| `apps/api/src/feature-flags/ff-q205-admin-disable-persistence-parity.node.test.ts` | A | TEST | `99265affe` | Q-205 |
| `apps/api/src/feature-flags/persisted-snapshot-readback.node.test.ts` | A | TEST | `f4f002aa9` | Q-795 |
| `apps/api/src/feature-flags/persisted-snapshot-readback.ts` | A | PROTECTED_ADJACENT | `f4f002aa9` | Q-795 |
| `infra/lambda/db-seed/seed-contract.mjs` | M | PROTECTED_ADJACENT | `1ba48694c` | J2 |
| `infra/lambda/demo-seed/direct-site-issue.test.mjs` | A | TEST | `1ba48694c` | J2 |
| `infra/lambda/demo-seed/run.mjs` | M | PROTECTED_ADJACENT | `1ba48694c` | J2 |
| `infra/lambda/demo-seed/run.test.mjs` | M | TEST | `0a5305483` | Q-796 |
| `infra/src/kiorly-clinics-management-stack.ts` | M | PROTECTED_ADJACENT | `0a5305483` | Q-796 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b3-replay-verify.sh` | A | OTHER | `e76f49f93` | Q-834 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b3-replay.sh` | A | OTHER | `e76f49f93` | Q-834 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b4-verify.sh` | A | OTHER | `79fe023b3` | Q-835 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-b4-verify.tf` | A | OTHER | `79fe023b3` | Q-835 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-switch-preflight.sh` | A | OTHER | `3e20d6f2e` | Q-833 |
| `infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-switch.tf` | M | OTHER | `3e20d6f2e` | Q-833 |
| `scripts/business-only/journey/aws-test-journey.sh` | M | PROTECTED_SURFACE | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/aws-test-journey.test.sh` | M | TEST | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/journey-lib.test.mjs` | M | TEST | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/lib.mjs` | M | PROTECTED_SURFACE | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/origin-guard.sh` | A | PROTECTED_SURFACE | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/test-window.sh` | M | PROTECTED_SURFACE | `2354f97a5` | Q-787 |
| `scripts/business-only/journey/test-window.test.sh` | M | TEST | `2354f97a5` | Q-787 |
| `scripts/business-only/s04-acceptance/designated-env.mjs` | A | OTHER | `9efd8d312` | Q-836 |
| `scripts/business-only/s04-acceptance/s04-pass-record.mjs` | A | OTHER | `9efd8d312` | Q-836 |
| `scripts/business-only/s04-acceptance/s04-pass-record.test.mjs` | A | TEST | `9efd8d312` | Q-836 |
| `scripts/demo-direct-site-run.mjs` | A | PROTECTED_ADJACENT | `1ba48694c` | J2 |
| `scripts/demo-direct-site-run.test.mjs` | A | TEST | `1ba48694c` | J2 |
| `scripts/q205-scratch-restore-drill.sh` | A | OTHER | `99265affe` | Q-205 |
| `scripts/separation/agent-roles-authz-probe.fixtures.mjs` | A | OTHER | `0aeb9873e` | Q-788 |
| `scripts/separation/agent-roles-authz-probe.mjs` | A | OTHER | `0aeb9873e` | Q-788 |
| `scripts/separation/agent-roles-authz-probe.test.mjs` | A | TEST | `0aeb9873e` | Q-788 |
| `scripts/separation/agent-roles-plan-check.mjs` | A | OTHER | `083bfb19f` | - |
| `scripts/separation/agent-roles-plan-check.test.mjs` | A | TEST | `083bfb19f` | - |
| `scripts/separation/ah-c2-c13-wording.test.mjs` | A | TEST | `910535909` | Q-830 |
| `scripts/separation/ah-c2-verify-class.test.mjs` | M | TEST | `910535909` | Q-830 |
| `scripts/separation/b2-install-pin.mjs` | A | OTHER | `303cc4bc6` | Q-832 |
| `scripts/separation/b2-install-pin.test.mjs` | A | TEST | `303cc4bc6` | Q-832 |
| `scripts/separation/marketplacesplit-b3-replay.test.mjs` | A | TEST | `e76f49f93` | Q-834 |
| `scripts/separation/marketplacesplit-b4-verify.test.mjs` | A | TEST | `79fe023b3` | Q-835 |
| `scripts/separation/marketplacesplit-switch-preflight.test.mjs` | A | TEST | `3e20d6f2e` | Q-833 |
| `scripts/separation/s10-plan-check.allowlist.json` | A | OTHER | `1b3fbb018` | Q-792 |
| `scripts/separation/s10-plan-check.mjs` | A | OTHER | `1b3fbb018` | Q-792 |
| `scripts/separation/s10-plan-check.test.mjs` | A | TEST | `1b3fbb018` | Q-792 |
| `scripts/separation/s10-post-apply-check.mjs` | A | OTHER | `9f3a9f1d7` | Q-800 |
| `scripts/separation/s10-post-apply-check.test.mjs` | A | TEST | `9f3a9f1d7` | Q-800 |
| `scripts/separation/s10-post-apply-targets.example.json` | A | OTHER | `9f3a9f1d7` | Q-800 |

## 3. Reviewer pass over the 13 protected paths (CODE-READ by `claude-kiorly-master`, not a verdict)

Reviewer ownership: the author of `1ba48694c`, `f4f002aa9`, `1e8d0ab1a` is the project owner account for every agent, so non-authorship cannot be read from git; the coordinator's reviewer split (`20261230T1019Z` section 6) applies: kimi primary, `claude-independent-reviewer` second.

| # | Path | What changed (CODE-READ) | Read result | Needs the reviewer to confirm |
|---|---|---|---|---|
| 1 | `apps/api/prisma/direct-site-synth.seed.ts` | new action `issue`: stores a runner-supplied bcrypt cost-12 hash; refuses (nothing written) while any other DIRECT_SITE client is active (`FOREIGN_DIRECT_SITE_CLIENT_ACTIVE`) or the synthetic client is active with a different hash (`SYNTHETIC_CLIENT_ACTIVE`); scope, clinic allowlist (A1, B1), tenant and IP allowlist, name are fixed in code; `describe` now reads the snapshot via `persisted-snapshot-readback.ts`; same TEST-environment assertion runs before any database access | no new route, no auth or signing change, no flag write; a race fails closed (second hash wins, first runner gets 401). The check-then-write is not one transaction (stated in the code comment, serialised by the `deploy-aws-demo` concurrency group) | race note acceptable at risk 3; hash pattern `^\$2[ab]\$12\$[./A-Za-z0-9]{53}$` is the only accepted shape |
| 2 | `apps/api/prisma/direct-site-synth.cli.ts` | doc comment only plus env names (`DIRECT_SITE_SYNTH_SECRET_HASH`, `_RUN_ID`), 3 lines | env only, never argv; run id validated to 1 to 20 digits | none |
| 3 | `infra/lambda/demo-seed/run.mjs` | `fixture.kx-s04-applicant` branch (Demo-only, production-class refused, password through child env only) and the `issue` hash passed through child env; log line now `directSiteSynthLogLine` (action, exit, runId, counts) so the `issued` client key is returned but never logged | secret hash env-only; `echo:false` kept | confirm `directSiteSynthLogLine` cannot print `issued` or the hash (test `direct-site-issue.test.mjs`, see section 4) |
| 4 | `infra/lambda/db-seed/seed-contract.mjs` | contract for `issue` (hash validated first, `runId` required, `baseUrl` refused for issue), log-line builder | validation happens in the Lambda and again in the CLI | none beyond 3 |
| 5 | `infra/src/kiorly-clinics-management-stack.ts` | `SEED_ALLOWED_OPERATIONS` for the Demo function only now lists `fixture.kx-s04-applicant,fixture.direct-site-synth`; the non-Demo list stays `migrate,seed` | the live and pilot function lists are unchanged (CODE-READ line 324 to 327) | confirm no deploy of the stack to a non-Demo target changed (UNVERIFIED, needs the CDK synth of the two stacks) |
| 6 | `.github/workflows/demo-direct-site.yml` (new) | manual only, `workflow_dispatch`, job gated on repository variable `G5_J2_CLASS_D_CHOICE` being `P` or `Q` (founder class D choice, unset), launch guard call first, shares the `deploy-aws-demo` concurrency group, retire and postcheck run `if: always()` only after the precheck passed | disabled until the founder chooses; creates or changes no role, trust policy or OIDC claim | none; do not enable (founder class D) |
| 7 | `scripts/demo-direct-site-run.mjs` (new) | precheck, issue and probe, retire, postcheck against the Demo stack; hash only leaves the runner | linted by `demo-direct-site-run.test.mjs` | confirm the secret is masked and never written (test pins step order) |
| 8 | `apps/api/Dockerfile.seed` | one added `COPY` of `persisted-snapshot-readback.ts` | no behaviour | none |
| 9 | `apps/api/src/feature-flags/persisted-snapshot-readback.ts` (new) | read only reader of the `kiorly-clinic` snapshot row (key state, version) | reads, never writes; returns booleans and version | none |
| 10 | `scripts/business-only/journey/lib.mjs` | `classifyBaseUrl` and `classifyComposedUrl`: the TEST-origin guard now denies the pilot hosts first and accepts only loopback `127.0.0.1`, `<label>.test.kiorly.com` or an exact `BO_EXTRA_TEST_HOSTS` host | stricter than before (fail closed); an alias CNAME of the pilot under `*.test.kiorly.com` is not detectable by name (stated in the code) | confirm the alias limitation is accepted policy |
| 11 | `scripts/business-only/journey/origin-guard.sh` (new) | shell guard that asks `lib.mjs` so Node and shell cannot disagree about a host; fails closed on any non-`ok` | no new capability | none |
| 12 | `scripts/business-only/journey/aws-test-journey.sh` and `test-window.sh` | call the shared guard for every URL the window contacts, plus the composed URL guard | tightens, never loosens | none |

Not changed since `4b5190bd` (MEASURED, 0 paths): `apps/api/src/direct-site/**` non-test code, `scripts/business-only/journey/s11-direct.mjs`, `journey-lib.mjs`. No auth, signing, routing, tenancy or SSRF-allowlist code of the direct-site API changed. Added tests only: `q440-g5-direct-site-synth.node.test.ts`, `q440-g5-issue.integration.test.ts`.

## 4. Tests re-run here (MEASURED, no dependencies installed in this worktree)

| Run | Result | Reading |
|---|---|---|
| `node --test` on `infra/lambda/demo-seed/run.test.mjs`, `direct-site-issue.test.mjs`, `scripts/demo-direct-site-run.test.mjs`, `s04-pass-record.test.mjs`, `journey-lib.test.mjs` | 144 of 145 pass | the one failure is `Cannot find module 'bcryptjs'` (environmental, no `npm ci`); not a finding |
| `bash scripts/business-only/journey/test-window.test.sh` | 57 passed, 0 failed | clean |
| `bash scripts/business-only/journey/aws-test-journey.test.sh` | 65 passed, 10 failed | all 10 are the S11 or N0 signer cases: `@kiorly/contracts not resolvable (npm ci)`; same environmental split the prep note recorded; the reviewer must re-run on a worktree with dependencies and cite its own numbers |
| `node --test scripts/separation/p0-delta-check.test.mjs` | 7 of 7 pass | the delta tool |

Not done and UNVERIFIED: runtime behaviour of `issue` on the Demo function, the CDK synth of both stacks, TypeScript typecheck and the Prisma-backed integration tests (`q440-g5-issue.integration.test.ts` needs a database), any page load.

## 5. Closing rule for Q-793

- Done only with a reviewer ANSWER (`review-head` = the head frozen for the window, `review-verdict`) that cites this table, adds its own verdict for rows 1 to 7 and 10 (row 12 covers two paths, 13 paths in all), and lists the paths if CHANGES_REQUESTED.
- Any head after this record: re-run the command in section 1; a new protected path restarts the review for that path only.
- The `documentUrl` for the founder's gate form is the commit-pinned blob URL of the reviewer's file, supplied by the coordinator after it is on `main`. Unchanged from the Q-793 row.
- Four statuses: implementation = docs and a read only tool BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
