# S04 Demo-only platform reviewer: design, access procedure, revocation (W596, 26 Dec 2026)

Founder P0 (26 Dec 2026, chat): approve a Demo-only synthetic platform reviewer to complete S04. Labels: code `FIXTURE_TESTED` (local/CI); Demo state below `MEASURED` read-only on 26 Dec; nothing is deployed, nothing is provisioned.

## 1. Independent state of the Demo stack (read-only, MEASURED 26 Dec)
| Fact | Value | How |
|---|---|---|
| Demo web and API | `https://d1ah2uwlpk1js0.cloudfront.net`, `/api/v1/health/ready` answers `{"status":"ok","database":"ok"}`; the platform queue answers 401 without a session | `curl` |
| Sign-in | `GET /api/v1/auth/kiorly/config` answers `enabled:false, passportAvailable:false, defaultSignIn:PASSWORD` (password only) | `curl` |
| Demo database | its own RDS instance (`kiorly-clinics-management-demo-postgres...`) and its own secret; the pilot has another instance and another secret | `aws rds describe-db-instances`, `aws lambda get-function-configuration` (DB_SECRET_ARN differs) |
| Demo seed function | `...-demo-DbSeedFn...` handler `demo-seed.handler`, image pushed 25 Dec 2026 14:05Z (ECR), function updated 14:08Z; environment keys include `DEMO_SEED_ALLOWED`, `KIORLY_ENV=demo` | `aws lambda get-function`, `aws ecr describe-images` |
| Compatibility of that image | it contains the fixture actions (commit `0857c42c0`, 25 Dec 12:29+01:00, earlier than the image) and does **not** contain the reviewer action (added by this work). Its handler ignores unknown payload keys and falls through to the default steps (migrate, base, demo): **a reviewer payload must never be sent to it** | code read of the image's handler source at that commit |
| Synthetic applicant (`applicant@kx-test-only.kiorly.test`) | PENDING, last measured by W568 on 26 Dec (browser/API with the fixture credential). **Not independently re-verified here**: reading it needs the fixture credential or a database session, and no handler was invoked | UNVERIFIED today; the helper `status` command re-reads it once a compatible image exists |
| Pilot stack | untouched. `clinics.test.kiorly.com` is the live pilot (Dr Ahmed); no synthetic applicant, no reviewer, ever | rule |

## 2. Design (what the code does)
Code: `apps/api/prisma/kx-s04-reviewer.seed.ts` and `.cli.ts`; helper `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh`; checks `s04-review.mjs` (V12 to V14).
| Control | How it is enforced |
|---|---|
| Demo only | the action refuses unless `DEMO_SEED_ALLOWED=true` and a non-production environment tag are declared (set only on the Demo seed function), and unless the synthetic S04 fixture exists in the database (TEST_ONLY market, `[TEST_ONLY]` organisation, fixture applicant). It is not registered in the pilot or LIVE seed handler |
| Cannot reach other environments or real records | separate database instance and secret (above); the account lives in the Demo database only; it has no organisation (`tenantId` null), so no tenant data is its own; the helper accepts only the exact Demo function name |
| Minimum permissions | the platform has exactly one reviewer-capable role, `PLATFORM_SUPER_ADMIN` (residual R-1 in the spec). A narrower role is a product change and is proposed, not faked |
| MFA and privileged access preserved | the account has the privileged role, so the privileged-MFA policy applies unchanged. It is created with its enrolment grace already expired: the first protected call answers 401 `MFA_SETUP_REQUIRED` and only the enrolment routes work until the founder enrols an authenticator. `PRIVILEGED_MFA_SMOKE_EMAILS` and `PRIVILEGED_MFA_ENFORCE` are never touched. Checked: V12 |
| No secret handled by an agent or the repo | the password is typed by the founder (hidden prompt, twice), written to a mode-600 temp file, sent once, destroyed on every exit path; never in argv, logs, output, repo or chat. The TOTP secret is created by the product's enrolment and shown only to the founder. Checked: helper test (password absent from every AWS argument and from the terminal output, file gone after the run) |
| Never reaches a legacy or incompatible handler | the helper reads the function's own configuration and refuses unless it declares `SEED_HANDLER_PROTOCOL=2` and allows `fixture.kx-s04-reviewer` and a non-production Demo environment (seed contract of PR 719). An image from before the contract fails this check, so nothing is sent. Checked: helper test (refusals never reach `lambda invoke`) |
| Revocation and cleanup | `retire`: account deactivated (sign-in refused, tokens issued earlier stop working at once, the API checks the account on every request), password replaced by an unknown random value, authenticator and recovery codes removed, all sessions revoked; idempotent; refused outside the Demo switch. Rows stay (append-only history). Provisioning and retirement are written to the audit log of the fixture organisation (`s04.reviewer.provisioned`, `.reprovisioned`, `.retired`). Checked: V14 |
| Read-only status | `status` prints booleans and counts only (reviewer exists, active, MFA enabled, applicant status, pending counts) |

## 3. Gates before anything is provisioned (nothing is skipped)
| # | Gate | State on 26 Dec |
|---|---|---|
| 1 | This PR merged after an independent review (DeepSeek or Kimi; the author never approves own work) and exact-head green | in progress |
| 2 | W597 seed contract (Clinic PR 719) merged: it is the safe invocation path | PR 719 open, not merged. **Not ready: stop here for provisioning** |
| 3 | Small follow-up on top of 719: register operation `fixture.kx-s04-reviewer` in the demo handler (args `action` = ensure, retire or status; `reviewerPassword` secret string of at least 16 characters on ensure), add it to the Demo function's `SEED_ALLOWED_OPERATIONS` only (never the pilot's), env `KX_S04_REVIEWER_ACTION` / `KX_S04_REVIEWER_PASSWORD` to `prisma/kx-s04-reviewer.cli.ts`, same child-environment pattern as `fixture.kx-test-only-plan` | BUILT and FIXTURE_TESTED locally by W642 (branch `claude/w642-s04-gate3`, not pushed, not reviewed, not deployed): operation in `infra/lambda/demo-seed/run.mjs`, allow-list entry in the CDK stack `infra/src/kiorly-clinics-management-stack.ts` (the `isDemoEnv` branch only, additive; the Demo function is created by that stack, not by the OpenTofu module `demo_seed.tf`), F3 negative tests in `run.test.mjs`; the helper `dry` now sends the read-only `status` action (an `ensure` dry run would need the password) |
| 4 | Governed Demo deploy of the new seed image (a coordinator window, claims first, W588 TEST window rules, one deploy at a time; Demo deploys only from `main`) | not started (depends on 3) |
| 5 | `founder-s04-reviewer.sh dry` then `status` pass against the deployed function (the first real compatibility proof) | not started |
| 6 | Role: the founder's e2e-seed role session must also be allowed `lambda:GetFunctionConfiguration` on the Demo function (the helper preflight needs it); policy copies are private, so this is UNVERIFIED | to check by the coordinator |

## 4. Founder procedure (after gate 5; one session)
Everything runs in the founder's own terminal and browser. The founder types credentials and the MFA code himself; no agent holds them.
1. Open the scoped session with the existing private helper (your AWS MFA prompt, role `kiorly-test-e2e-seed`). This is the single AWS MFA interaction.
2. In the same terminal: `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh dry` (plan only), then `... ensure`. Type a new password of at least 16 characters twice (hidden). Expected: `result: OK`.
3. Open `https://d1ah2uwlpk1js0.cloudfront.net` and sign in with `s04.reviewer@kx-test-only.kiorly.test` and that password. The product shows the authenticator enrolment page: scan the code with your authenticator, type the 6-digit code yourself. This is the single Demo MFA interaction.
4. Menu "Doctor verification": review the synthetic applicants (organisation names start with `[TEST_ONLY]`). Approve one with the four checklist items (`documents_readable`, `syndicate_card`, `specialty_match`, `national_id_present`); optionally reject another with a reason code to see the rejection path. Do not decide any applicant that is not `[TEST_ONLY]`.
5. Tell the coordinator. The agent reruns `remote-journey.mjs` phase `S04` (expected provider `VERIFIED`, provider 403 on the queue) and records **Demo evidence**.
6. Run `... retire`, then `... status` (expected `reviewerActive:false`). If you stop early, run `retire` anyway.

## 5. Cleanup and rollback
| Item | Action |
|---|---|
| The reviewer | `retire` (above). A later `ensure` re-provisions with a new password and forces enrolment again |
| The synthetic applicant organisation | untouched here; `{"action":"retire"}` of `fixture.kx-test-only-plan` deactivates its users (do not run it before the review) |
| Authenticator on the founder's phone | remove the "Kiorly Clinics" Demo entry after `retire` |
| The seed image | rolls back through the normal governed Demo deploy (revert commit plus deploy); the reviewer action is inert without a payload |
| Credentials | none stored anywhere by this work; the founder's password lives only in his head or his password manager |

## 6. Evidence labels used
Local checks `FIXTURE_TESTED`; Demo reads `MEASURED` (read-only); Demo outcome of the founder session will be **Demo evidence**; nothing `DEPLOYED`, nothing `VERIFIED`; no TEST or LIVE statement is made.

## 6. Review follow-ups (W609 on head 4f0ab3e1, applied by W613)
- **Environment guard (W609 F2):** the reviewer seed no longer keeps its own copy of the guard. `assertDemoSeedEnvironment` calls the shared `checkDemoSeedAllowed` (`apps/api/src/common/demo-seed-guard.ts`: allow-list of non-production names, production names, no override, `DATABASE_URL` production check) and only adds its own stricter rule that the environment must be declared. Names such as `pilot` or `prod-eu` are therefore refused.
- **Password payload must not be logged (W609 F3), binding condition for the handler wiring PR (gate 3):** the reviewer password travels in the Lambda invocation payload (`args`). The handler that registers the S04 action must (a) never log the event, the `args` or the child environment, (b) return only `argKeys` (use `publicPlan` from the PR 719 contract), (c) pass the password to the child through its environment only, and (d) ship a negative test that proves the password is absent from the plan, the result, the command line and every log line, plus a redaction test for child output. Wiring is refused review without that test.
