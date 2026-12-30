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

## 7. V22.5 F2: the exact founder-only interaction, prerequisites and reset (Q-447, cursor, 28 Dec 2026)
Source: `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`, table 1.1 S04 and part 3 F2. Agents prepared this section and the fixtures. No agent ran any step of 7.3, and no agent ever will. Nothing here was run against AWS, the Demo stack, TEST or the pilot. No flag was touched. Labels: CODE_READ, BUILT, FIXTURE_TESTED, MEASURED (read-only), UNVERIFIED.

Rev 2 (deepseek, 28 Dec 2026, delta after kimi CHANGES_REQUESTED at `2e9904ba`): F2-4 now quotes the English checklist labels the dialog actually renders from `en.json` `verification.checklistItem.*` (not the API fallback labels); the applicant's clinician and organisation names are distinguished; the post-F2 readback and F2-1 recovery now carry the required `BO_EXTRA_TEST_HOSTS` and full `remote-journey.mjs` command and state the actual step status `PARTIAL`, exit code 0, unfinalised evidence (`verdict` stays `null`) and detail text; P6 points to step F2-1. No new runtime step was executed.

### 7.1 Which step is the privileged one (CODE_READ)
| Repo | Verification flow | Steps an agent may run (synthetic only) | Privileged step (person only) | Part of F2? |
|---|---|---|---|---|
| Kiorly Clinic | Clinician verification (ON-03, PA-03). Demo step S04 is defined in `scripts/business-only/journey/steps.json` and run by `remote-journey.mjs` phase `S04` | Provider half: the synthetic `[TEST_ONLY]` applicant uploads documents and submits (`runDocumentSubmission`), giving verification status `PENDING` | `POST /api/v1/admin/platform/verifications/<id>/decision` with `{"decision":"approve","checklist":[...4 keys]}`. The service refuses anyone except `PLATFORM_SUPER_ADMIN` (`isPlatformSuperAdmin`). The privileged MFA guard answers `401 MFA_SETUP_REQUIRED` until the account has enrolled an authenticator. On approval the service writes audit `clinician.verification.approved` | **Yes, this is F2** |
| Kiorly provider services | OB-09 provider applications (`apps/api/src/provider-applications`) | `SYN-S04-ORG-0001` fixture (provider-services PR 197): create, attach synthetic evidence, submit, stop with every mandatory task `SUBMITTED` | `POST /api/v1/provider-applications/<id>/tasks/<taskKey>/decision` (OPS roles only; a task becomes VERIFIED only by a person; FIXTURE mode keeps every activation gate closed) | **No.** S04 reads only the Clinic. No founder action is asked for the provider-services fixture |

### 7.2 Prerequisites checklist (status on 28 Dec 2026)
| # | Prerequisite | Where | Evidence status |
|---|---|---|---|
| P1 | Clinician verification schema (`20261118120000_on03_clinician_verification`, `20261118143000_pa03_verification_review_queue`) | Clinic `apps/api/prisma/migrations` on main | CODE_READ |
| P2 | Platform review routes and the super-admin check | `platform-verifications.controller.ts`, `clinician-verification.service.ts` (`platformDecision`) | CODE_READ |
| P3 | Privileged MFA forced enrolment (`MFA_SETUP_REQUIRED`) | `apps/api/src/auth/privileged-mfa.guard.ts` with its integration tests on main | CODE_READ (tests not re-run here) |
| P4 | No feature flag is needed for F2. The physician review path calls no `requireFeature`; only a change to the physiotherapy profession does. Nothing is switched ON | `clinician-verification.service.ts` | CODE_READ |
| P5 | Synthetic Clinic applicant fixture `fixture.kx-test-only-plan`: `[TEST_ONLY]` organisation, `applicant@kx-test-only.kiorly.test`, clinic licence `KXTESTONLY-01` | `apps/api/prisma/kx-test-only-plan.seed.ts` (PR 668) | BUILT, FIXTURE_TESTED (PR 668). Finding: the fixture clinic phone `201000000198` is well formed and not marked synthetic. A follow-up could move it to a reserved range; it is not changed by this docs PR |
| P6 | Demo applicant is `PENDING` (provider half run on the Demo API) | Demo database | UNVERIFIED today. W568 last measured it as `PENDING` on 26 Dec. `founder-s04-reviewer.sh status` re-reads it as `applicantStatus` (step F2-1; F2-6 after the decision) |
| P7 | Demo-only reviewer seed `kx-s04-reviewer` (ensure, retire, status; audit `s04.reviewer.provisioned`, `.retired`) | PR 722 | BUILT, FIXTURE_TESTED |
| P8 | Demo handler operation `fixture.kx-s04-reviewer` and Demo allow-list entry (gate 3) | PR 742 `ca53d6519`; `infra/src/kiorly-clinics-management-stack.ts:317` | BUILT (CODE_READ on main) |
| P9 | Demo deploy of a source head that contains P8 (gate 4) | Demo deploy run `52103516577`, 27 Dec, success, head `8033eedb` (contains `ca53d6519`) | MEASURED (run list and `git merge-base --is-ancestor`, read-only). Whether the deployed function carries the operation is UNVERIFIED: only the founder's preflight can tell (P11) |
| P10 | The founder's e2e-seed role may call `lambda:GetFunctionConfiguration` on the Demo seed function (gate 6) | private policy | UNVERIFIED |
| P11 | Offline preflight `s04-founder-session-preflight.mjs` and run sheet lint | `scripts/business-only/s04-reviewer/` | FIXTURE_TESTED: re-run on 28 Dec, 18 of 18 pass (`node --test` of both files, offline) |
| P12 | Provider-services synthetic fixture and reset (`SYN-S04-ORG-0001`; `npm run s04-fixture -w apps/api`, status by default) | provider-services PR 197 | BUILT, FIXTURE_TESTED: 11 of 11 tests on a private Postgres 18, red first (11 failing before the code). The CLI was smoke-tested on the same scratch database. Not deployed, not run on any environment. Not needed by F2 |
| P13 | Real provider records and pilot data untouched | rule; P12 selects only `orgRef = SYN-S04-ORG-0001`; the Clinic fixture lives in the Demo database only | FIXTURE_TESTED (P12: a non-synthetic application stays byte-identical); the Clinic side is a rule |

F2 is ready to schedule when P9 to P11 hold in the founder's own session, meaning the preflight prints `PREFLIGHT OK (offline)`. Until then the helper refuses safely and nothing is sent.

### 7.3 F2: the exact founder interaction (one session, Demo stack only)
Who: the founder only, with his own identity and MFA. Never an agent, never in chat. Never on the pilot host `clinics.test.kiorly.com`; never on any real (non-`[TEST_ONLY]`) applicant.

Preconditions (all must hold before step F2-4):
- The run sheet sections 2 and 3 steps 1 and 2 pass: scoped e2e-seed session, `export KX_DEMO_SEED_FN=...`, offline preflight `PREFLIGHT OK (offline)` exit 0, then `founder-s04-reviewer.sh dry` shows `result: OK`.
- Demo readiness answers `{"status":"ok","database":"ok"}`.

Steps:
| # | Founder does | Expected readback |
|---|---|---|
| F2-1 | `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh status` | `reviewerExists:false` (or `reviewerActive:false`), `applicantStatus:"PENDING"`, `pendingSynthetic` at least 1. If `applicantStatus` is `ABSENT` or not `PENDING`: stop and tell the coordinator, who reruns the provider half first with the full command in the note after this table (it needs `BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0.cloudfront.net` and `--base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1`) |
| F2-2 | `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh ensure`; type a new reviewer secret of at least 16 characters, twice, hidden (rules in run sheet step 4) | `result: OK` |
| F2-3 | Browser: open the Demo site `https://d1ah2uwlpk1js0.cloudfront.net` and sign in as `s04.reviewer@kx-test-only.kiorly.test` | The authenticator enrolment page. Scan the code and type the code from your own authenticator app (the single Demo MFA interaction) |
| F2-4 | Menu **Doctor verification** (Arabic: التحقق من الأطباء), route `/platform/verifications`, opens the **Doctor verification queue** (طابور التحقق من الأطباء). Open the pending applicant whose name starts with `[TEST_ONLY]`: clinician column `[TEST_ONLY] Applicant` (`displayName`), organisation column `[TEST_ONLY] KX Pricing Fixture (removable)` (`TEST_ONLY_TENANT_NAME`). Tick the four physician checklist items using the labels the browser actually renders: the dialog calls `t("verification.checklistItem." + key, fallback)` (`en.json`), so the locale strings win over the API `REVIEW_CHECKLIST_LABELS` fallbacks: "Syndicate card matches syndicate number" (`syndicate_card`), "Specialty certificate matches declared specialty" (`specialty_match`), "National ID captured and consistent" (`national_id_present`), "All documents are readable and authentic" (`documents_readable`). Click **Approve** (اعتماد) | "Decision saved". The applicant leaves the pending list. This is the privileged step; nothing else is decided |
| F2-5 | Say "F2 done" in chat (no secret) and keep the terminal open | The agent runs run sheet section 4 |
| F2-6 | `founder-s04-reviewer.sh status` | `applicantStatus:"VERIFIED"`, `reviewerMfaEnabled:true`, `pendingSynthetic` one lower |

Expected agent readback after F2-5 (run sheet section 4, Demo API only, existing synthetic fixture credential from the environment: `BO_OWNER_EMAIL` and `BO_OWNER_PASSWORD`, never printed, never in argv). The Demo host is a CloudFront name, not a `.test.` name, so `BO_EXTRA_TEST_HOSTS` must name it exactly; without it the CLI refuses the URL with exit 3 `REFUSED: the base URL does not look like TEST or a local stack` (`isTestBaseUrl` in `lib.mjs` accepts only loopback, `*.test.*`, or an exact host listed there). The full command is:

```bash
BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0.cloudfront.net \
node scripts/business-only/journey/remote-journey.mjs S04 \
  --base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1 \
  --evidence-dir "$HOME/kiorly-fi-evidence/w641-s04" \
  --run-id w641-s04 --state "$HOME/kiorly-fi-evidence/w641-s04/state.json" \
  --execute
```

What it actually reports (CODE_READ of `remote-journey.mjs`; guards re-measured offline on 28 Dec at this head):
- On the terminal: `phase S04: {"PARTIAL":1} evidence=<path>` and exit code 0. The S04 step's status is always `PARTIAL` (set in the `phase === "S04"` branch, never `PASS`); the CLI exits 1 only when a step is `FAIL`. The shorthand `remote-journey.mjs S04 --execute` without `--base-url` is a usage error (exit 2).
- In the evidence file: `steps[0]` has `status: "PARTIAL"`; because the CLI calls `ev.flush()` without `ev.finalize()`, top-level `finishedAt` and `verdict` stay `null`. No verdict is written by the script; the coordinator records it after re-measuring C12.
- On an applicant approved in F2-4, the detail of the S04 step starts `applicant already VERIFIED from an earlier run (documents uploaded and submitted before); review queue refused to the provider; the review decision is a human platform step (privileged MFA): NOT performed`: the script signs in as `applicant@kx-test-only.kiorly.test`, reads `GET /clinicians/me/verification` with status `VERIFIED`, and asserts the applicant receives `403` on `GET /admin/platform/verifications`.
- The script does not itself emit a `VERIFIED` step result. The `applicantStatus:"VERIFIED"` readback comes from `founder-s04-reviewer.sh status` (F2-6).

To restore the provider half to `PENDING` when `applicantStatus` is `ABSENT` (or to rerun it on an already `PENDING` applicant) for F2-1 recovery, the coordinator runs the same full command (same `BO_EXTRA_TEST_HOSTS` and `--base-url`; locally, never in CI, since the CLI refuses when `CI` or `GITHUB_ACTIONS` is set): it creates/submits the synthetic applicant or reports it already `PENDING`, and never performs the F2 decision. The evidence JSON is stored outside the repo and labelled Demo evidence. The audit `clinician.verification.approved` exists for the `[TEST_ONLY]` tenant only. C12 is then re-measured by the coordinator. This section does not mark C12 MET.

### 7.4 Reset (rollback; synthetic fixture only)
| Item | Action | Expected |
|---|---|---|
| Reviewer | Founder: `founder-s04-reviewer.sh retire`, then `status` (also on early stop or any doubt) | `reviewerActive:false`; audit `s04.reviewer.retired`; delete the Demo entry from the authenticator app |
| Clinic applicant fixture | Coordinator, only after the evidence is recorded: Demo seed operation `fixture.kx-test-only-plan` with `{"action":"retire"}` (deactivates the `[TEST_ONLY]` users; rows stay) | No `[TEST_ONLY]` user can sign in. The fixture `ensure` does not reset a decided verification (W568) |
| Fresh applicant for a repeat or reject-path run (Q-786, Demo only) | Coordinator-authorised invoke of the Demo seed Lambda: operation `fixture.kx-s04-applicant` with args `{"action":"create","applicantPassword":"<chosen, >= 16 chars>"}` (or `KX_S04_APPLICANT_ACTION=create KX_S04_APPLICANT_PASSWORD=... npx tsx prisma/kx-s04-applicant.cli.ts` through the Demo seed function only; `DEMO_SEED_ALLOWED=true` + declared non-production env required) | Creates ONE new `applicant-<UTC stamp>-<random>@kx-test-only.kiorly.test` user (role `PHYSICIAN`) in the `[TEST_ONLY]` tenant and one `s04.applicant.created` audit row, in ONE transaction (a failed audit insert rolls the user back; no orphan user); **no reset, no delete**, existing users/verifications untouched; the created e-mail is printed (redacted child log), the password is never printed or returned. The existing fixed `applicant@...` remains for the first run. **Deployment scope:** the operation is allow-listed only on the CDK Demo seed function (`SEED_ALLOWED_OPERATIONS` in `infra/src/kiorly-clinics-management-stack.ts`); the tofu staging list in `infra/tofu/modules/product-stack/demo_seed.tf` is intentionally unchanged (TEST Demo uses the CDK stack, and the tofu staging function would refuse a non-test env), and neither the pilot/LIVE seed function nor `db-seed/run.mjs` / `seed-contract.mjs` knows the operation. **Journey follow-up (outside Q-786):** a fresh e-mail must be wired into the journey together with applicant login and the verification profile submit (`getOrCreateForUser` + `upsertMine`) so the new user reaches the reviewer pending queue before the reviewer decision; the seed itself creates only the user + audit row |
| Provider-services fixture (only if it was ever seeded somewhere) | Authorised operator: `DEMO_SEED_ALLOWED=true KIORLY_ENV=<non-production> npm run s04-fixture -w apps/api -- --reset`, then the default `--status` | `openApplications:0`; the application is `WITHDRAWN` (or `REJECTED` from manual review); nothing is deleted |
| Wrong decision on a `[TEST_ONLY]` applicant | None needed (synthetic Demo data); record it in the evidence note | — |

Never: no call on the pilot host `clinics.test.kiorly.com`; no reset or seed on a real or pilot record; no change to `PRIVILEGED_MFA_ENFORCE`, `PRIVILEGED_MFA_SMOKE_EMAILS` or any launch-locked flag; no secret in argv, chat, logs, the repo or evidence.
