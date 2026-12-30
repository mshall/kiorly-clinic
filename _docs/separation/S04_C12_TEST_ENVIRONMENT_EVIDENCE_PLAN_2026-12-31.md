# S04 / C12 TEST-environment evidence plan (31 Dec 2026)

Docs only. Nothing here was executed: no AWS call, no host call, no seed, no deploy, no workflow dispatch, no MFA, no credential created or read. Queue row: Q-819 (S04/C12 TEST-environment evidence, dep Q-449). Register: `REG-DEMO-NOT-TEST` (APPROVED ruling, IN_EFFECT) in `FOUNDER_PENDING_DECISIONS.md` section "2026-12-31 founder decisions (batch 2)".

Ruling being applied: **Demo is NOT TEST for formal AH-C2 acceptance.** S04 and C12 acceptance needs evidence from the designated TEST environment. Demo evidence is supplementary only and never auto-counts. An equivalent environment needs independently established equivalence (code, config, schema, identities, flags, infrastructure). This file marks no criterion MET: `scripts/separation/ah-c2-verify.mjs` is the only source of MET.

Labels: CODE-READ (blob on `origin/main` `3fe956a41`, read with `git show`/`git grep`), MEASURED (`gh pr view` on 31 Dec), DOC-READ, UNVERIFIED (needs AWS, a host, or a human), PROPOSED (not built). Four statuses of this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NO; activation = NOT_ACTIVE.

Sources read: `S04_SYNTHETIC_PROVIDER_REVIEW_PACK_2026-12-31.md` (pack and addendum), `AH_C2_MATRIX_2026-12-31.md` row 12, `ah-c2-manifest.json` row 12, `WORK_QUEUE.md` rows Q-782 to Q-787 and Q-815 to Q-819, `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` section 4.3 and E8/E9, `Q796_G5_TRANSPORT_DECISION_CARD_2026-12-31.md`, and the code cited inline.

## 0. Findings that shape the plan

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| F1 | **No designated Clinic TEST stack is named anywhere as existing.** The handoff of 18 Dec records "there is no separate Clinic TEST; `clinics.test.kiorly.com` is the live pilot App Runner" (Dr Ahmed's tenant). The only non-production Clinic stack with a recorded deploy is Demo (CloudFront `d1ah2uwlpk1js0.cloudfront.net`). A Clinic OpenTofu **staging** stack exists in code and targets the TEST account, but no apply of it is recorded | `_docs/LLM_HANDOFF.md:1190`; `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md:196` (finding F1); `.github/workflows/deploy.yml:1-12` (manual `workflow_dispatch`, "enable ... after founder approves first deploy"); `infra/tofu/live/staging/frankfurt/kiorly-clinic/terraform.tfvars:1` (TEST account comment); no run id found | **Top blocker.** Before any S04 step: either (A) designate and deploy the staging stack as Clinic TEST, or (B) independently establish equivalence of another environment (section 5). Which one is the designated TEST is a coordinator/founder naming; agents must not assume it |
| F2 | The reviewer capability is an **operation**, not a function. `fixture.kx-s04-reviewer` (CLI `apps/api/prisma/kx-s04-reviewer.cli.ts`) is registered in the **demo-seed handler only** and is allow-listed only by the CDK Demo slug | `infra/lambda/demo-seed/run.mjs:99,113-124,201-205`; `infra/lambda/db-seed/seed-contract.mjs:228-243` (`FIXTURE_OPERATIONS` lacks it); `infra/lambda/db-seed/run.mjs:37` (db-seed SPEC = `FIXTURE_OPERATIONS` only); `infra/src/kiorly-clinics-management-stack.ts:317` (list with the op, `isDemoEnv` only); `infra/tofu/modules/product-stack/demo_seed.tf:41` and `seed.tf:89` (no `fixture.kx-s04-reviewer`) | On a TEST (OpenTofu) function the call is refused `OPERATION_NOT_ALLOWED` today. Not deployed to TEST (no evidence it is) |
| F3 | The founder helper and the preflight are **hard-pinned to Demo**: function regex `kiorly-clinics-management-demo-DbSeedFn...`, host `d1ah2uwlpk1js0.cloudfront.net`, handler `demo-seed-v2.handler`; a TEST host is only accepted with `--test-host` and reported as WARN | `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh:17,24,40-43`; `s04-founder-session-preflight.mjs:7,12,23-27,70,72` | Both need a reviewed parameterisation (PROPOSED, not built) before they can target TEST. As written they refuse a TEST function, which is the safe default |
| F4 | The S04 journey step **cannot record PASS by design** (`status: "PARTIAL"`), so `steps_pass == 20` is unreachable even after the founder approves | `scripts/business-only/journey/remote-journey.mjs:217-221`; pack section 4 last line | C12 needs a reviewed change that lets S04 record PASS only after a read-back of `VERIFIED` plus the audit evidence (PROPOSED, needs a row) |
| F5 | `isTestBaseUrl` accepts any `https://<x>.test.<domain>` host, and the existing test asserts `clinics.test.kiorly.com` (the **pilot**) passes. Only the preflight refuses the pilot host | `scripts/business-only/journey/lib.mjs:42-53`; `journey-lib.test.mjs:57`; `s04-founder-session-preflight.mjs:24,67` | A mistyped `--base-url` against the pilot would pass the journey guard. Add an explicit pilot-host denial to `lib.mjs` (PROPOSED, needs a row); until then the run sheet must name the exact TEST host |
| F6 | PR 1043 (Q-783 audit read path) is **MERGED**, not awaiting a second reviewer: MEASURED `state MERGED`, merge `0caf304ba`, 30 Dec 10:28Z. One non-author review (kimi, APPROVE at `6637d948`, 17/17 fake-Prisma tests, 13/13 hosted checks) is on the PR; a second reviewer verdict was not found by this worker | `gh pr view 1043`; `git log origin/main` (`0caf304ba`) | The code is on `main`; whether a second review is still required by the V22.3 risk rule is for the coordinator. Real-DB execution is UNVERIFIED |
| F7 | PR 1042 is Q-785 (marked-synthetic values), MERGED `dd43a5c08` on 30 Dec 10:07Z, an ancestor of `origin/main`. It changed the fixture clinic phone to `20000000000` (`kx-test-only-plan.seed.ts:89`) and the journey national id to `SYN-NID-000000`. `kx-test-only-plan.seed.ts` is the file that creates the applicant | `gh pr view 1042`; `git merge-base --is-ancestor` (true) | Seed code READY; nothing has run it on TEST |
| F8 | PR 1045 (Q-786, `fixture.kx-s04-applicant`, fresh applicant per run) is **OPEN** at `0c32d31b`. Only needed for a repeat or reject run | `gh pr view 1045` | One approve per applicant; a second S04 attempt on the same TEST data needs it |

## 1. Where the pack assumes Demo, and the TEST replacement

### 1.1 Pack and addendum

| Pack location | Demo assumption | TEST replacement (all PROPOSED until built and reviewed) |
|---|---|---|
| 0.2 | Host `https://d1ah2uwlpk1js0.cloudfront.net`; "S04 on TEST is not claimed" | Host = the designated TEST Clinic host, named exactly in the run sheet (UNVERIFIED which; F1). Never `clinics.test.kiorly.com`. The founder ruling replaces the old "recommended ruling" (addendum row "Demo vs TEST host"), which is now **superseded**: Demo is not `TEST (Demo stack)` for formal acceptance |
| 1.1 | Applicant from the Demo seed operation | Same operation `fixture.kx-test-only-plan` (`ensure`) on the TEST db-seed or demo-seed function, which both already allow it (`seed.tf:89`, `demo_seed.tf:41`; `seed-contract.mjs:228-235`). TEST database must hold the `TEST_ONLY` market first |
| 1.2 | Blobs in Demo upload storage | The TEST stack's own upload storage; backend UNVERIFIED |
| 2 steps 1, 3, 4 | Demo seed Lambda, scoped e2e-seed session, `founder-s04-reviewer.sh` against `...-demo-DbSeedFn...` | TEST seed function (name UNVERIFIED), helper parameterised (F3), IAM able to invoke it (section 4 item 14) |
| 2 step 6 and URL | `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` | `https://<designated TEST host>/platform/verifications` (route CODE-READ, page load UNVERIFIED) |
| 3 steps 1, 4b | `GET /api/v1/health/ready` on Demo; "target: <fn> (Demo, environment demo...)" | Same checks on TEST; target line must show the TEST environment name and artifact version |
| 4 | Journey command with `--base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1` and `BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0...` | `--base-url https://<TEST host>/api/v1`; `BO_EXTRA_TEST_HOSTS=<that exact host>` only if its name has no `.test.` label (`lib.mjs:48-52`) |
| 5 | "Demo API only; never clinics.test.kiorly.com"; label `Demo evidence` | "Designated TEST host only"; labels per section 3. Demo runs, if any, are labelled `SUPPLEMENTARY (Demo, not TEST)` |
| 6 P4 to P8 | Demo function `CodeSha256`, `fixture.kx-s04-reviewer` on Demo image, Demo applicant `PENDING` | Same readings on the TEST function (section 4) |
| 6 R1 to R4 | R4 "Demo evidence satisfies S04" | R4 is **closed negatively** by the ruling; Q-784 (the recommended-ruling row) is moot and should be closed by the coordinator with a pointer to `REG-DEMO-NOT-TEST` |
| 7 | Provider-services path optional | Unchanged: not needed for C12 |
| 8 Never | Pilot host forbidden | Unchanged, plus: no Demo function and no Demo host as a TEST target |

### 1.2 Code that encodes Demo (CODE-READ, `origin/main` `3fe956a41`)

| File:line | Pin |
|---|---|
| `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh:17` | `FN_RE` accepts only `kiorly-clinics-management-demo-DbSeedFn...` |
| same, `:24` | banner "The Demo stack only: https://d1ah2uwlpk1js0.cloudfront.net" |
| same, `:40-43` | function listing prefix and name check |
| `s04-founder-session-preflight.mjs:23,26,27,70,72` | `DEMO_HOST`, `DEMO_HANDLER`, `FN_RE`, Demo host kind, TEST host only via `--test-host` |
| `apps/api/prisma/kx-s04-reviewer.seed.ts:1-20,39-47` | "Demo only", requires `DEMO_SEED_ALLOWED=true` and a declared non-production environment (the guard `src/common/demo-seed-guard.ts:25` allows `test`, `staging`, `qa`... so a TEST function that sets `DEMO_SEED_ALLOWED=true` passes; `demo_seed.tf:33` sets it) |
| `infra/lambda/demo-seed/run.mjs:99,113-124,201-205` | op registered in the Demo handler only; branch refuses unless `DEMO_SEED_ALLOWED=true` and non-production class |

### 1.3 Is `kx-s04-reviewer` deployed in TEST?

**No evidence that it is (NOT_DEPLOYED, UNVERIFIED).** Detail:

| Question | Answer | Evidence |
|---|---|---|
| Is there a Lambda named `kx-s04-reviewer`? | No. It is an operation id and a CLI file | `demo-seed/run.mjs:99`; `kx-s04-reviewer.cli.ts:1` |
| Which handler can run it? | `demo-seed-v2.handler` only | `demo-seed/run.mjs:113-124`; `demo_seed.tf:120` command |
| Is it allow-listed on the OpenTofu staging functions? | No: `demo_seed.tf:41` = `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org`; `seed.tf:89` = `migrate,seed,fixture.kx-test-only-plan,fixture.kx-e2e-org` (and the db-seed handler does not register it at all) | cited lines |
| Is it allow-listed anywhere? | Yes, CDK Demo slug only | `kiorly-clinics-management-stack.ts:317` |
| Whether the image on a TEST function contains `kx-s04-reviewer.cli.ts` | UNVERIFIED (`CodeSha256` unread; same gap as S04-G1 for Demo) | Q-782 |

### 1.4 What deploys it, and the safe path (not executed by this worker)

| Path | Workflow / stack | What it deploys | Status as TEST |
|---|---|---|---|
| OpenTofu staging stack of the Clinic | `.github/workflows/deploy.yml` ("Deploy (OpenTofu - staging)"), `STACK_DIR=infra/tofu/live/staging/frankfurt/kiorly-clinic`, GitHub environment `staging`, role `tofu-apply-staging`; flow: ensure ECR, build and push image (git sha), sync web, `tofu apply`, seed (non-production), smoke (`deploy.yml:1-6`). Manual `workflow_dispatch` only | The `<name>-db-seed` Lambda (`seed.tf`) and, with `enable_demo_seed = true` (set in `terraform.tfvars:79`), the `<name>-demo-seed` Lambda running `demo-seed-v2.handler` (`demo_seed.tf:120`). To expose the reviewer op the string at `demo_seed.tf:41` must gain `fixture.kx-s04-reviewer` | **Candidate designated TEST** (the staging stack targets the TEST account). Whether it was ever applied is UNVERIFIED |
| CDK Demo stack | `.github/workflows/deploy-aws-demo.yml` ("Deploy Demo test environment", `workflow_dispatch`, actions `deploy` or `seed`) | Demo stack incl. the reviewer op (`stack.ts:317`) | **Demo. Not TEST by ruling.** Never used for formal S04 evidence |
| Pilot / LIVE | `deploy-aws.yml` behind the launch guard | out of scope | Never a target |

Safe path for the TEST change, in order (all PROPOSED; no step executed): (1) coordinator names the designated TEST Clinic environment and claims `demo_seed.tf` and the helper paths; (2) one reviewed Clinic PR: add the operation to `demo_seed.tf:41` only (not `seed.tf`, not a prod list), parameterise the helper and preflight for a TEST function/host, add positive and negative tests (production-class refusal, pilot host refusal, op absent from `prod` lists); risk 4 per Q-815's precedent for seed-authority changes; independent non-author APPROVE at the exact head SHA; no skip-ci token on the code PR head; (3) one TEST deploy through `deploy.yml` in a coordinator-granted deploy slot (one deploy at a time), run by the founder or the authorised pipeline role, never by an agent bypassing the guard; (4) read back the function `CodeSha256`, handler and allow-list (section 4 item 12); (5) LIVE and the pilot stay `NOT_TOUCHED`. The launch guard, G01-G20 and MFA-gated flags are unchanged and not touched.

## 2. Synthetic applicant seed, tenant scoping, audit read, who does what

### 2.1 Seed path on TEST (PREPARED, NOT RUN)

| Step | What | Where in code | Note |
|---|---|---|---|
| 1 | `fixture.kx-test-only-plan` `ensure` creates market `TEST_ONLY` (DRAFT, currency `XTS`), PlanPrice rows for LITE and PRO in that market only, tenant `[TEST_ONLY] KX Pricing Fixture (removable)`, clinic licence `KXTESTONLY-01` (phone `20000000000`), owner `owner@kx-test-only.kiorly.test`, applicant `applicant@kx-test-only.kiorly.test` (role PHYSICIAN, no verification yet), `doctor1`/`doctor2` | `apps/api/prisma/kx-test-only-plan.seed.ts:22-29,39-112`; CLI `kx-test-only-plan.cli.ts`; contract `seed-contract.mjs:228-235` | Needs the EG market and the plan seed first (`seed.ts:41-42,63-64`: the op throws if either is missing). Password: a synthetic value of at least 16 characters held in the agent environment, never printed or committed |
| 2 | Request shape (protocol 2) | `seed-contract.mjs:10-14` | `{protocol:2, operation:"fixture.kx-test-only-plan", target:{environment:<declared TEST env>, database:"clinic"}, artifactVersion:<read from the function>, args:{action:"ensure", ownerPassword}}`; `dryRun:true` first. Production-class names are refused (`PRODUCTION_CLASS_RE`, `seed-contract.mjs:31`) |
| 3 | Provider half | `scripts/business-only/journey/remote-journey.mjs S04 --execute` (`:217-221`); documents from `document-fixture.mjs` (47-byte placeholder PDFs, `SYN-<stamp>` syndicate number, no national id) | Result `PARTIAL`, applicant `PENDING`. Base URL must be the exact TEST host (F5) |
| 4 | Retire at the end of the whole window (not per run) | `retireTestOnlyPricingFixture` (`seed.ts:115-121`) | Deactivates fixture users, cancels the subscription; rows stay |

### 2.2 `[TEST_ONLY]` tenant scoping (CODE-READ)

- Fixture rows live only in market `TEST_ONLY` and a tenant whose name starts `[TEST_ONLY]`; the market is DRAFT and never a real organisation's market (`seed.ts:1-16`).
- The reviewer action refuses unless that market, tenant and applicant already exist (`kx-s04-reviewer.seed.ts:57-67`); the reviewer user has `tenantId: null`, role `PLATFORM_SUPER_ADMIN` (`:88-90`).
- Audit read (`s04ReadOnlyAudit`, `kx-s04-reviewer.seed.ts:153+`, merged in `0caf304ba`): the scope tenant is taken from the applicant row and must start `[TEST_ONLY]`, otherwise no audit query runs; only counts, latest timestamps, checklist key names and `reviewDurationMs` leave. `pendingTotal` is **not** tenant-scoped (pre-existing, `:123`).
- Shared-database caveat (UNVERIFIED on TEST): the platform queue lists every PENDING verification of the database. The founder must open only the row whose organisation starts `[TEST_ONLY]` and compare `pendingSynthetic` to `pendingTotal` before approving; any other pending row is never decided.

### 2.3 Audit read path

`status` (read-only) of the same operation prints one JSON line with `reviewerExists`, `reviewerActive`, `reviewerMfaEnabled`, `applicantStatus`, `pendingTotal`, `pendingSynthetic` and the `audit` object (counts and latest time for `clinician.verification.approved`, `s04.reviewer.provisioned`, `s04.reviewer.retired`; approved row checklist keys and duration). It runs inside the seed function, so on TEST it has the same allow-list and IAM gap as `ensure` (F2). **No agent AWS read exists** (addendum row "Agent read path"): the output reaches agents only as pasted text from an authenticated session.

### 2.4 Who does what on TEST

| Step | Founder (human, authenticated) | Agent |
|---|---|---|
| Name the designated TEST environment and open a deploy slot | decides/approves (coordinator names, founder approves any new deploy authority) | prepares the PR and run sheet |
| Merge the allow-list and helper PR | none | author + independent reviewer at exact head; coordinator merges |
| TEST deploy | authorises, or the pipeline role runs it | never runs it outside the safe path |
| Read `CodeSha256`, handler, env key names, allow-list (read-only) | runs the read in the scoped session, pastes non-secret values | runs the offline preflight on the pasted values |
| Seed `fixture.kx-test-only-plan` `dryRun`, then `ensure` | runs through the scoped session if the agent role cannot (UNVERIFIED) | prepares the payload |
| Provider half on the TEST host | none | runs `remote-journey.mjs S04 --execute` with the synthetic applicant credential |
| `status` before | runs, pastes the line | records it |
| `ensure` reviewer (typing the reviewer password, hidden, twice) | **only the founder** | never |
| Reviewer sign-in and authenticator enrolment (second human MFA moment) | **only the founder** | never |
| Open the queue, pick the `[TEST_ONLY]` row, tick the four physician checklist items, **approve** | **only the founder** | never |
| Say "done" and the decision line in chat | founder | records |
| `status` after (audit object) | runs, pastes | records, hashes |
| Post-approval verified-only capability check (Q-787 R9) | none | agent with applicant credential |
| `retire`, then `status` | runs | records |
| Evidence registration, verifier run, second verifier | none | agents; MET only from `ah-c2-verify.mjs` |

## 3. Evidence list that makes C12 MET on TEST

C12 text (manifest row 12): "20 of 20 steps PASS; 0 non-PASS; 0 requests to the Marketplace", `requiredEvidenceKinds: MEASURED`, `allowedEnvironments: [TEST]`, evidence source "TEST window, founder session: evidence JSON of `test-window.sh` run", verifier requirement `minVerifiers 2`, `minForeignFamily 1`, `maxEvidenceAgeHours 72`, candidate heads fixed by the coordinator (all `null` today). S04 is one of the 20 steps; S10 and S11 (F-a, F-b, F-c, G5, S10 edge) and B4 are separate dependencies listed in the matrix row.

Class target: `TEST_RUNTIME_VERIFIED`, assigned only by the verifier from registered evidence. Nothing in this file or in a chat message assigns it.

| # | Evidence item | What it proves | Held today |
|---|---|---|---|
| E1 | Environment binding record: TEST host, build-id readback equal to the deployed head (`/build-id.json`), CloudFront origin is the designated TEST service and **not** the pilot App Runner (F1), account and region of the function | The evidence is from the designated TEST, not Demo or pilot | No |
| E2 | Function readback (founder session, non-secret): `CodeSha256`, handler, env key names, `SEED_TARGET_ENV`, `SEED_ALLOWED_OPERATIONS` containing `fixture.kx-s04-reviewer` and `fixture.kx-test-only-plan`, `DEMO_SEED_ALLOWED=true`, no production-class name; offline preflight `PREFLIGHT OK (offline)` | The reviewer capability exists on TEST only as reviewed | No |
| E3 | Seed `dryRun` and `ensure` result for `fixture.kx-test-only-plan` on the TEST function: `ok true`, target environment named | Synthetic applicant exists on TEST | No |
| E4 | `status` before: `applicantStatus PENDING` (after the provider half), `pendingSynthetic >= 1`, audit counts zero | Starting state | No |
| E5 | Journey provider-half JSON on the TEST host (outside the repo, SHA-256 recorded): documents uploaded, `PENDING`, review queue 403 for the applicant | Provider half on TEST | No |
| E6 | Founder's decision line in chat (date, "S04 approved, synthetic applicant only", applicant display name, retries, no secret) | A human performed the privileged step | No |
| E7 | `status` after: `applicantStatus VERIFIED`, `reviewerMfaEnabled true`, audit `clinician.verification.approved` count 1 with the four checklist keys and a plausible `reviewDurationMs`, `s04.reviewer.provisioned` count at least 1 | The decision happened through the product path with MFA, on the `[TEST_ONLY]` tenant | No |
| E8 | Post-approval capability check: the verified applicant passes one read-only check that requires `VERIFIED` (Q-787 R9, name still to be chosen) | `VERIFIED` has the intended effect | No |
| E9 | `retire` then `status`: `reviewerActive false`, audit `s04.reviewer.retired` count 1; a pre-retire token answers 401 | Access revoked | No |
| E10 | S04 recorded **PASS** in the `test-window.sh` evidence JSON by a reviewed change to the S04 step (F4), tied to E4-E9 | The step counts in `steps_pass` | No (code change needed) |
| E11 | Full 20-step run on TEST in one run: `steps_pass 20`, `steps_non_pass 0`, `marketplace_requests 0`, after B4 | The criterion threshold | No (S10, S11, B4 pending) |
| E12 | Registration in the manifest with the frozen candidate heads, then two independent verifiers (one foreign family) and `node scripts/separation/ah-c2-verify.mjs` output with C12 `MET` | The only valid MET | No |
| E13 | Pilot untouched: no command argument or host in the evidence is the pilot; preflight refusal lines kept | Safety | No |

Demo runs are kept as supplementary labelled evidence (`SUPPLEMENTARY (Demo, not TEST)`) and are never entered in the manifest `evidence` array for C12.

## 4. Prerequisite checklist (deterministic)

Rule: READY only when the evidence column is a CODE-READ blob on `origin/main` or a MEASURED read; anything that needs AWS, a host or a human and was not read is NOT_READY. **Total 25: 8 READY, 17 NOT_READY.**

| # | Prerequisite | State | Evidence |
|---|---|---|---|
| 1 | Platform decision code path (super admin only, pending-only, full checklist, guarded flip, audit `clinician.verification.approved`) | READY | `clinician-verification.service.ts:626,639,705,713,744` (pack addendum, CODE-READ) |
| 2 | Applicant seed code with marked-synthetic values on `main` | READY | PR 1042 merged `dd43a5c08`; `kx-test-only-plan.seed.ts:89` |
| 3 | `[TEST_ONLY]` scoping and the read-only audit summary on `main` | READY (code; real-DB run UNVERIFIED) | PR 1043 merged `0caf304ba`; `kx-s04-reviewer.seed.ts:57-67,118-176` |
| 4 | Reviewer operation code (`ensure`/`retire`/`status`, Demo/non-production guard, no MFA bypass) | READY (code) | `kx-s04-reviewer.seed.ts`; `demo-seed/run.mjs:113-124,201-205` |
| 5 | Journey can target an exact named host | READY | `lib.mjs:42-53` (but see F5) |
| 6 | `fixture.kx-test-only-plan` allowed on the TEST-class functions | READY (code) | `seed.tf:89`; `demo_seed.tf:41`; `seed-contract.mjs:228-235` |
| 7 | Verifier tool exists and is the only MET source | READY | `scripts/separation/ah-c2-verify.mjs`; matrix section 0 |
| 8 | Pilot host refused by the preflight | READY | `s04-founder-session-preflight.mjs:24,67` |
| 9 | Designated Clinic TEST environment named (stack, host, function names) | NOT_READY | F1; `LLM_HANDOFF.md:1190` |
| 10 | That stack is deployed and healthy (`/health/ready`, build id = a known head) | NOT_READY (UNVERIFIED) | no run id found for `deploy.yml` |
| 11 | `fixture.kx-s04-reviewer` in the TEST function's `SEED_ALLOWED_OPERATIONS` | NOT_READY | `demo_seed.tf:41`, `seed.tf:89` lack it (F2) |
| 12 | TEST seed image carries the CLI; `CodeSha256` and handler recorded | NOT_READY (UNVERIFIED) | Q-782 covers Demo only |
| 13 | Helper and preflight accept a TEST function and host | NOT_READY | `founder-s04-reviewer.sh:17`; preflight `:23-27` (F3) |
| 14 | Founder scoped role may invoke the TEST seed function and read its configuration | NOT_READY (UNVERIFIED, private policy) | `agent-roles/README.md:8` names only "the one TEST db-seed Lambda" and `kxE2eOrg`; the demo-seed function is a different function; an IAM change is founder-only |
| 15 | TEST database holds EG market, plans, then `TEST_ONLY` fixture | NOT_READY (UNVERIFIED) | seed never run on TEST |
| 16 | Applicant `PENDING` on TEST | NOT_READY | provider half never run on TEST |
| 17 | S04 step able to record PASS (read-back of VERIFIED and audit) | NOT_READY | `remote-journey.mjs:221` (F4) |
| 18 | Reviewer page loads on the TEST host for a super admin; authenticator enrolment works | NOT_READY (UNVERIFIED) | route only CODE-READ |
| 19 | Agent-side retrieval channel for `status` output (founder pastes; no agent AWS read) | NOT_READY | addendum row "Agent read path"; no verified agent read |
| 20 | Fresh-applicant operation for repeat runs (PR 1045) | NOT_READY (optional for a single run) | PR 1045 OPEN `0c32d31b` |
| 21 | Scratch checks R8/R9 (review screen renders placeholders; verified-only capability named) | NOT_READY | Q-787 OPEN |
| 22 | Pilot-host denial in `isTestBaseUrl` (F5) | NOT_READY | `journey-lib.test.mjs:57` asserts the pilot host passes |
| 23 | TEST window granted, deploy slot, candidate heads frozen in the manifest | NOT_READY | manifest `candidate.repos.*.sha` all `null` (matrix section 0) |
| 24 | C12 siblings: S10, S11 (F-a, F-b, F-c, G5 via Q-815), and B4 with the Marketplace role revoked | NOT_READY | matrix row 12 blocker; Q-815 OPEN |
| 25 | Two independent verifiers registered, one foreign family | NOT_READY | manifest row 12 `evidence: []`, `verifiers: []` |

Proposed new queue rows (none created here): (a) TEST environment designation and any equivalence decision; (b) TEST allow-list plus helper/preflight parameterisation PR (items 11, 13); (c) S04 PASS recording (item 17); (d) pilot-host denial in `lib.mjs` (item 22); (e) close Q-784 as moot.

## 5. If equivalence of Demo were ever proposed: checklist only, no claim

Per the ruling an equivalent environment needs **independently established** equivalence. Independent means a reviewer who did not build or operate the compared environments and who records the method. Each row below needs a measured comparison against the designated TEST environment; nothing here asserts equivalence, and no row is evaluated by this file.

| Dimension | Comparison to record (MEASURED, both sides, same day) | Known differences already visible in code (CODE-READ, not a conclusion) |
|---|---|---|
| Code | Same Clinic head SHA; same web `build-id.json`; same API image digest; same seed function `CodeSha256` and handler; same lockfile and shared-library pins | Different deploy workflows (`deploy-aws-demo.yml` vs `deploy.yml`) |
| Config | Non-secret environment keys and values diff for API and seed (`KIORLY_ENV`, `ENV_TAG`, `SEED_*`, `MODE`, `DEMO_SEED_ALLOWED`, provider modes), feature-flag snapshot and managed-keys list, logging and retention | `SEED_ALLOWED_OPERATIONS` differ (`stack.ts:317` vs `demo_seed.tf:41`) |
| Schema | `prisma migrate status` clean on both; migration heads equal (the C13 head tool `c13-heads.mjs`); enum and extension parity | Demo data seeded by `demo.seed` steps; TEST data differs |
| Identities | IAM roles and trust, DB roles (4 per database), platform roles, tenants and users that the S04 steps rely on, authenticator policy (`PRIVILEGED_MFA_*` unchanged), the scoped session role | Different AWS stack identities and role names |
| Flags | Every flag value and gate evidence row identical for the flags the 20 steps touch; `LAUNCH_LOCKED` and MFA-gated flags unchanged on both | Not measured |
| Infrastructure | Account class, region, network shape (isolated subnets, VPC endpoints, no NAT), database engine and version, KMS and secrets paths, CloudFront origin, upload storage backend | CDK stack vs OpenTofu module; Demo CloudFront name vs TEST zone |
| Boundary | Not a pilot origin; no real data; providers `mock` | Demo seed Lambda has `MODE=mock` (CODE-READ); TEST UNVERIFIED |
| Governance | Equivalence record filed as a register row with the compared SHAs and the reviewer; a coordinator or founder decision that it is accepted; Demo results are never auto-counted before that row exists | none |

## 6. Honest status

- READY 8, NOT_READY 17 of 25. **Top blocker: item 9/F1, no designated Clinic TEST environment is named or recorded as deployed**; the pack and all S04 tooling are built and pinned to Demo only.
- UNVERIFIED (needs AWS, a host or a human): items 10, 12, 14, 15, 16, 18; which stack is the designated TEST.
- Nothing was run on any host; no secret, no account id and no row value is in this file.
