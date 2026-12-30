# S04 synthetic provider review pack (31 Dec 2026)

Docs only. Nothing here was executed: no AWS call, no host call, no seed, no MFA, no credential created. Labels: CODE-READ (source on `origin/main` of the named repo, read through `git show`), DOC-READ (a repo doc), UNVERIFIED (not measured today). Commands are PREPARED, not run.

Purpose: founder decision (register row "S04 provider review", `FOUNDER_PENDING_DECISIONS.md`: "Approved for TEST with a synthetic applicant", PREPARATION_PENDING, row Q-440 in the register). Agents prepare the applicant, the synthetic documents, the workflow, the reviewer access and the expected results. The founder only authenticates, reviews and records. Agents then read back the result and register the evidence.

Sources: `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (item 1), `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md` (section 3), `S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md` (section 7), `FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md`, `S04_REVIEW_JOURNEY_SPEC_W596_2026-12-26.md`, Clinic code (`apps/api/prisma/kx-test-only-plan.seed.ts`, `kx-s04-reviewer.seed.ts`, `apps/api/src/clinician-verification/*`, `scripts/business-only/journey/*`, `scripts/business-only/s04-reviewer/*`), provider-services `origin/main` (`apps/api/src/provider-applications/s04-synthetic-fixture.ts`, `provider-applications.controller.ts`), Marketplace `origin/main` (ops partner onboarding pages).

## 0. Read this first: three facts that change the founder's wording

| # | Fact | Evidence | Consequence |
|---|---|---|---|
| 0.1 | The privileged S04 step is the **Clinic clinician verification decision** (Doctor verification queue), not a provider-services or Marketplace decision. Only a `PLATFORM_SUPER_ADMIN` can decide it, and the privileged MFA guard answers `401 MFA_SETUP_REQUIRED` until the account has an authenticator | CODE-READ: `platform-verifications.controller.ts` (`POST admin/platform/verifications/:id/decision`), `clinician-verification.service.ts` `platformDecision`, runbook 7.1 | The "provider" in S04 is a synthetic clinician applicant (role PHYSICIAN) of the `[TEST_ONLY]` organisation |
| 0.2 | The host is the **Demo stack** `https://d1ah2uwlpk1js0.cloudfront.net`, not the shared TEST host and never the pilot host `clinics.test.kiorly.com`. The run sheet states "No TEST host is needed for S04" and "S04 on TEST is not claimed". The founder's approval says TEST | DOC-READ: run sheet sections 3 and 7, readiness pack C-4 and gap S04-G4 | Whether Demo evidence satisfies "TEST" (criterion C12) is a coordinator ruling that does not exist yet (row: needs a row, section 6, item R4). This pack prepares the Demo path because it is the only built one. A real TEST-host path is UNVERIFIED and is not described here |
| 0.3 | Provider-services also has a synthetic provider application `SYN-S04-ORG-0001`, but S04 does not read it and the founder is not asked to decide it | CODE-READ: `s04-synthetic-fixture.ts`; runbook 7.1 | Section 7 lists it as an optional second path only |

## 1. Synthetic applicant and documents

### 1.1 Applicant record (every field the review flow needs)

The applicant is created by the existing Demo seed operation `fixture.kx-test-only-plan` (CODE-READ: `kx-test-only-plan.seed.ts`). The journey then fills the verification form. Real names, real identifiers and real domains are never used.

| Field | Value | Where it comes from | Fake? |
|---|---|---|---|
| Organisation (tenant) name | `[TEST_ONLY] KX Pricing Fixture (removable)` (Arabic name starts `[للاختبار فقط]`) | seed constant `TEST_ONLY_TENANT_NAME` | Yes, prefix `[TEST_ONLY]` is the guard used by the queue check |
| Market | `TEST_ONLY` (status DRAFT, currency `XTS`, never launched) | seed | Yes, not a Kiorly market |
| Clinic | `[TEST_ONLY] KX Pricing Fixture Clinic`, licence `KXTESTONLY-01`, Cairo, address "Synthetic address (throwaway)" | seed | Yes. Finding P5: the clinic phone `201000000198` is well formed and not marked synthetic (not changed; see section 6, item R6) |
| Applicant display name | `[TEST_ONLY] Applicant` | seed (`displayName`) | Yes |
| Applicant role | `PHYSICIAN` | seed | n/a |
| Applicant sign-in email | `applicant@kx-test-only.kiorly.test` | seed constant `TEST_ONLY_APPLICANT_EMAIL` | Yes: `.test` is a reserved top-level domain that cannot resolve. If the founder prefers `.invalid`, that is a product-code change (needs a row) and is not required |
| Applicant password | the pricing-fixture password held in the agent environment (`BO_OWNER_PASSWORD`), never printed, never in this repo | run sheet section 4 | Not stated here by rule |
| Syndicate number (`syndicateNumber`) | `SYN-<run stamp>` (for example `SYN-` plus a timestamp generated per run) | `document-fixture.mjs` | Yes, prefix `SYN-` |
| Specialty | `GENERAL_MEDICINE` | `document-fixture.mjs` | n/a |
| National id | **not submitted** on the Demo path (`withNationalId: false`) | `remote-journey.mjs` line 220; `document-fixture.mjs` comment | The older scripts use `29001011234567`, which is well formed and not marked synthetic: do not use it (section 6, item R5) |
| Submit flag | `submit: true` | `document-fixture.mjs` | n/a |
| Solo flag, registrations, expiry, titles | not sent (optional in the DTO) | `submit-clinician-verification.dto.ts` | n/a |
| Expected state after the provider half | verification `PENDING` | `document-fixture.mjs` | n/a |

Second applicant for the optional reject path: none is built. The founder may reject the same applicant only if a fresh one is seeded; the fixture `ensure` does not reset a decided verification (runbook 7.4, open item W568). So the founder's one decision per run is **approve**. Whether a reject-path run is wanted is a founder choice (section 6, item R7).

### 1.2 Synthetic documents

| Document kind (API path segment) | File | How generated | Where stored | Contains real data? |
|---|---|---|---|---|
| `SYNDICATE_CARD` | `synthetic-card.pdf` | in memory by `runDocumentSubmission`: the bytes `%PDF-1.4 synthetic fixture, not a real document`, MIME `application/pdf` | uploaded through `POST /clinicians/me/verification/documents/SYNDICATE_CARD` into the Demo application's upload blob storage (`UPLOAD_BLOB_STORAGE`, backend not re-read: UNVERIFIED) | No. About 47 bytes of fixed text, not a rendered document |
| `SPECIALTY_CERTIFICATE` | `synthetic-card.pdf` (same bytes) | same | same | No |
| National id image | none | n/a | n/a | n/a |

Notes: no file is stored in the repo or on disk by the journey (the blobs exist only in memory and then in Demo storage). A negative check also posts an unknown kind `NOT_A_KIND` and expects 400. The reviewer sees the placeholder text, not a card image. Whether the founder's review screen renders a 47-byte pseudo-PDF without error is UNVERIFIED (R8).

## 2. Verification workflow, reviewer role, path and access

| # | Step | Actor | Surface | Role |
|---|---|---|---|---|
| 1 | Seed the synthetic organisation and applicant (`fixture.kx-test-only-plan`, `ensure`) | already done on Demo on 25 and 26 Dec per W568/W620 (UNVERIFIED today) | Demo seed Lambda | agent/coordinator |
| 2 | Provider half: applicant signs in, uploads the two documents, submits, status becomes `PENDING`; the applicant gets 403 on the review queue | agent | Demo API `/api/v1`, via `remote-journey.mjs S04 --execute` | PHYSICIAN (applicant) |
| 3 | Founder opens the scoped e2e-seed session (AWS MFA) | founder | own terminal | founder SSO role `kiorly-test-e2e-seed` |
| 4 | Offline preflight, then `founder-s04-reviewer.sh dry`, `status`, `ensure` (creates the reviewer, founder types the password) | founder | own terminal | same |
| 5 | Reviewer signs in and enrols an authenticator (second MFA moment) | founder | browser | `PLATFORM_SUPER_ADMIN` (no organisation) |
| 6 | Reviewer opens the queue, opens the `[TEST_ONLY]` applicant, ticks the four checklist items, approves | founder | browser | `PLATFORM_SUPER_ADMIN` |
| 7 | Founder says "done" and records the decision (section 4) | founder | chat | n/a |
| 8 | Agents read back and register evidence (sections 4 and 5) | agents | Demo API | synthetic applicant credential |
| 9 | Founder runs `retire` | founder | own terminal | same as 3 |

Reviewer URL path (CODE-READ and DOC-READ): host `https://d1ah2uwlpk1js0.cloudfront.net`, menu "Doctor verification", route `/platform/verifications`, so the page is `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` after sign-in. **UNVERIFIED as a loaded page** (composed from two documented parts; not opened by this worker). API behind it: `GET /api/v1/admin/platform/verifications?status=PENDING` and `POST /api/v1/admin/platform/verifications/<id>/decision`.

Reviewer access prerequisite:
- Account `s04.reviewer@kx-test-only.kiorly.test`, role `PLATFORM_SUPER_ADMIN`, no organisation, created by the founder helper `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh ensure`. The password is typed by the founder (16 or more characters, no `reviewer`, no `kiorly`, hidden, twice); no agent holds it.
- The account is created with its enrolment grace already expired, so the first protected call answers `MFA_SETUP_REQUIRED` and only the enrolment routes work until the founder enrols an authenticator. `PRIVILEGED_MFA_SMOKE_EMAILS` and `PRIVILEGED_MFA_ENFORCE` are never touched.
- The Demo seed function must carry the operation `fixture.kx-s04-reviewer` (protocol 2). The deployed image is unverified (gap S04-G1, section 6).

## 3. Expected result at each step

| # | Step | Expected result | Label |
|---|---|---|---|
| 1 | Demo readiness | `GET /api/v1/health/ready` answers `{"status":"ok","database":"ok"}` | DOC-READ (26 Dec); UNVERIFIED today |
| 2 | Provider half | terminal `phase S04: {"PARTIAL":1} evidence=<path>`, exit 0; on a first run the detail reads "synthetic documents uploaded, submitted, PENDING, review queue refused to the provider; the review decision is a human platform step (privileged MFA): NOT performed"; on a rerun "applicant already PENDING from an earlier run" | CODE-READ |
| 3 | Scoped session | founder's own helper succeeds after the AWS MFA prompt | UNVERIFIED (private) |
| 4a | Preflight | every line `PASS`, last line `PREFLIGHT OK (offline)`, exit 0 (exit 3 means a precondition failed: stop) | CODE-READ |
| 4b | `dry` | `target: <fn> (Demo, environment demo, artifact <version>)`, `result: OK`, nothing written | DOC-READ |
| 4c | `status` before | `reviewerExists:false` (or `reviewerActive:false`), `applicantStatus:"PENDING"`, `pendingSynthetic` at least 1. Any other `applicantStatus` (for example `ABSENT`): stop; the coordinator reruns step 2 | DOC-READ |
| 4d | `ensure` | `result: OK` and the hint to sign in. If refused: the helper prints the CLI log lines (never the password) and `result: NOT_OK`; `ensure` is safe to repeat | DOC-READ |
| 5 | Sign-in | the authenticator enrolment page; after the founder types the 6-digit code the queue becomes reachable | CODE-READ |
| 6a | Queue | the pending row shows clinician `[TEST_ONLY] Applicant` and organisation `[TEST_ONLY] KX Pricing Fixture (removable)` | CODE-READ (journey asserts `tenantName` starts with `[TEST_ONLY]`) |
| 6b | Checklist | four items to tick (English labels as rendered from `en.json`): "Syndicate card matches syndicate number", "Specialty certificate matches declared specialty", "National ID captured and consistent", "All documents are readable and authentic" (keys `syndicate_card`, `specialty_match`, `national_id_present`, `documents_readable`). The service requires every key of the profession checklist (`missingReviewChecklistKeys`, otherwise 400 "Complete review checklist") | CODE-READ |
| 6c | Approve | "Decision saved"; the applicant leaves the pending list; audit `clinician.verification.approved` for the `[TEST_ONLY]` tenant | CODE-READ and DOC-READ |
| 7 | `status` after | `applicantStatus:"VERIFIED"`, `reviewerMfaEnabled:true`, `pendingSynthetic` one lower | DOC-READ |
| 9 | `retire`, then `status` | `reviewerActive:false`; audit `s04.reviewer.retired`; the founder deletes the Demo entry from the authenticator app | DOC-READ |

Known caveat for step 6b: the journey submits **no national id** (the Demo encrypted-field path answered 500 on 25 Dec when one was sent). The checklist item "National ID captured and consistent" therefore has nothing to check on this record. The service only validates that the key is ticked, not that an id exists, so approval still works (CODE-READ), but the founder is ticking a statement that is not true for the synthetic record. The pack asks the founder to tick it as a fixture step and record that note (R5).

## 4. The decision the founder records and the evidence that appears

Decision: **APPROVE** of exactly one applicant, the `[TEST_ONLY] Applicant` of the organisation `[TEST_ONLY] KX Pricing Fixture (removable)`, with the four checklist keys. The founder records, in chat and with no secret: the date and time, "S04 approved, synthetic applicant only", the applicant's displayed name, and whether any step needed a retry. The founder does not paste screenshots that show a password, a code or an authenticator secret.

Evidence that appears (all of it read by agents; none by the founder):

| Evidence | Where | Prepared command (NOT executed) | Label |
|---|---|---|---|
| Applicant status `VERIFIED` | Demo API | `curl` is not enough (needs a login); use the existing journey: `BO_EXTRA_TEST_HOSTS=d1ah2uwlpk1js0.cloudfront.net node scripts/business-only/journey/remote-journey.mjs S04 --base-url https://d1ah2uwlpk1js0.cloudfront.net/api/v1 --evidence-dir "$HOME/kiorly-fi-evidence/s04-pack" --run-id s04-pack --state "$HOME/kiorly-fi-evidence/s04-pack/state.json" --execute` with `BO_OWNER_EMAIL` and `BO_OWNER_PASSWORD` set from the existing synthetic fixture credential | prepared |
| Same, from the founder's helper | founder terminal | `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.sh status` (booleans and counts only) | prepared |
| Audit row `clinician.verification.approved` with `metadata.checklist` and `reviewDurationMs` | Demo database, audit log of the `[TEST_ONLY]` tenant | read by the coordinator through an authorised read path; a SQL form is not written here because no agent read path to the Demo database is verified (R3) | UNVERIFIED path |
| Reviewer lifecycle `s04.reviewer.provisioned` and `s04.reviewer.retired` | same audit log | same | UNVERIFIED path |
| Journey evidence JSON (step `PARTIAL`, `finishedAt` and `verdict` stay `null`, because the CLI flushes without finalize) | `$HOME/kiorly-fi-evidence/s04-pack/` outside the repo; record its SHA-256 hash | `shasum -a 256 "$HOME/kiorly-fi-evidence/s04-pack/"*.json` | prepared |

The S04 step never reports `PASS` by design; the coordinator records the verdict after re-measuring C12.

## 5. Post-approval journey tests and evidence registration

Agents run these after the founder says done and before the founder runs `retire`. Demo API only; never `clinics.test.kiorly.com`.

| # | Test | Method | Expected | Label |
|---|---|---|---|---|
| 1 | Applicant now `VERIFIED` and still refused on the queue | `remote-journey.mjs S04 --execute` (command in section 4) | exit 0, step `PARTIAL`, detail starts "applicant already VERIFIED from an earlier run", provider gets 403 on `GET /admin/platform/verifications` | CODE-READ |
| 2 | Verified applicant can use the verified-only capability | not specified by any existing script; the Clinic journey steps after S04 (S05 onward) assume a verified clinician | needs a row (R9): name one read-only capability that requires `VERIFIED` and assert it | gap |
| 3 | Reviewer revoked | founder `retire`, then `status`: `reviewerActive:false`; agent confirms a token issued before `retire` answers 401 on the queue (covered by journey V14 locally, FIXTURE_TESTED; not repeated on Demo) | `reviewerActive:false` | DOC-READ |
| 4 | Pilot untouched | assert the pilot host was never an argument of any command above; the preflight refuses `clinics.test.kiorly.com` (`HOST` refusal) | no pilot call | CODE-READ |

Registration of evidence (labels only, no secrets):
1. Save the journey JSON outside the repo; record its path and SHA-256.
2. Add one short entry to `_docs/agent-knowledge/<agent>.md` listing: head SHA of the repo used, the Demo seed function `CodeSha256` from the preflight, the preflight result, the `status` outputs before and after, the journey exit code and step status, the founder's recorded decision line.
3. Mailbox ANSWER to the coordinator naming those items, then `scripts/mailbox-notify.sh <file>`.
4. Labels: `Demo evidence` for everything above. Nothing is labelled `VERIFIED` for TEST or LIVE until the coordinator's ruling (R4). The coordinator records the S04 verdict and re-measures C12; this pack does not mark C12 MET.

## 6. Prerequisites and what engineering must still do

| # | Prerequisite | State | Owner | Row |
|---|---|---|---|---|
| P1 | Clinic verification schema, review routes, super-admin check, privileged MFA guard on `main` | **READY** (CODE-READ; tests not re-run) | n/a | n/a |
| P2 | Synthetic applicant fixture `fixture.kx-test-only-plan` and its journey (`document-fixture.mjs`) | **READY** (BUILT, FIXTURE_TESTED per runbook) | n/a | Q-447 DONE (docs) |
| P3 | Reviewer helper, preflight, run sheet and their tests (`scripts/business-only/s04-reviewer/`) | **READY** (FIXTURE_TESTED, 18 of 18 on 28 Dec; not re-run today) | n/a | Q-447 |
| P4 | S04-G1: the deployed Demo seed function carries `fixture.kx-s04-reviewer` and its `CodeSha256` is recorded; the preflight prints `PREFLIGHT OK (offline)` on those values | **NOT READY** (deploy of 27 Dec, run `52103516577`, head `8033eedb`; the function's state is UNVERIFIED; no expected `CodeSha256` recorded) | deepseek read-only readback with a founder-scoped session, or the founder pastes two non-secret values | needs row (Q-447 follow-up) |
| P5 | S04-G2: applicant is `PENDING` on Demo today | **NOT READY** (last measured 26 Dec) | coordinator runs the provider half | needs row (same follow-up) |
| P6 | S04-G3: the founder's e2e-seed role may call `lambda:GetFunctionConfiguration` on the Demo function (and `ListFunctions` unless `KX_DEMO_SEED_FN` is set) | **NOT READY** (private policy; deepseek reported S04 blocked on this founder-only read, 30 Dec) | founder confirms in session | founder prerequisite |
| P7 | Reviewer page loads at `/platform/verifications` on Demo for a super admin | **NOT READY** (UNVERIFIED) | an agent cannot test it without the reviewer account; the founder observes it at step 6 | covered by the session |
| P8 | Evidence-register read path to the Demo audit log | **NOT READY** (no verified read path) | coordinator | needs row (R3) |

Engineering still to do (each needs an owner and a row where "needs row"):

| Id | What | Owner | Row |
|---|---|---|---|
| R1 | Read the Demo function's `CodeSha256`, handler and non-secret environment keys; run the offline preflight; paste into a mailbox ANSWER | deepseek | needs row (S04-G1) |
| R2 | Rerun the provider half on Demo and read `applicantStatus` back | coordinator-run provider half | needs row (S04-G2) |
| R3 | Define the agent read path for the Demo audit rows `clinician.verification.approved` and `s04.reviewer.*` (read-only) | coordinator and deepseek | needs row |
| R4 | Ruling: Demo evidence satisfies S04 in C12 (env TEST), or a TEST-host design. Without it the founder's approval for "TEST" cannot be matched to the built path | claude-coordinator | needs row (S04-G4; the 31 Dec order says the coordinator rules) |
| R5 | National id: either fix the encrypted-field 500 on Demo and let the journey submit a clearly synthetic id, or word the checklist note as in section 3. Also replace the well-formed id `29001011234567` in `run.mjs` and `s04-review.mjs` with a marked synthetic value | deepseek (code, Clinic) | needs row |
| R6 | Finding P5: move the fixture clinic phone `201000000198` to a reserved or clearly synthetic range | deepseek (small follow-up) | needs row (optional, S04-G5) |
| R7 | Founder choice: approve-only run, or also seed a second applicant for the reject path. The second needs a fixture change (a fresh applicant per run; `ensure` does not reset a decided verification) | founder choice; deepseek builds if wanted | needs row if wanted |
| R8 | Confirm the review screen renders the 47-byte placeholder documents without error, with an agent-side check of `GET .../documents/<kind>/file` on a scratch stack | deepseek | needs row |
| R9 | One post-approval capability test (section 5, test 2) | claude-independent-reviewer or deepseek | needs row |
| R10 | The runbook's own open item: a second S04 run needs a fresh applicant (the fixture does not reset a decided verification). A reset operation would be a fixture change; describe and queue it, do not write it here | deepseek | needs row |

If a seed script is needed and missing (precise description, no code written here): a Demo-only fixture operation `fixture.kx-test-only-plan` action `resetApplicant` that, only for `applicant@kx-test-only.kiorly.test` in the `[TEST_ONLY]` tenant, creates a new `ClinicianVerification` generation in `DRAFT` (or marks the decided one superseded through the existing audit path), refuses outside `DEMO_SEED_ALLOWED=true` with a non-production `KIORLY_ENV`, never deletes rows, and writes an audit row. It is needed only for repeat runs (R10) and the reject path (R7).

Session status: **NOT READY** for S04. It becomes READY when P4, P5 and P6 hold with evidence in a mailbox ANSWER and R4 is ruled. The founder is not asked to troubleshoot fixtures.

## 7. Optional second path (not part of the founder step): provider-services synthetic application

Provider-services has the fixture `SYN-S04-ORG-0001` (`npm run s04-fixture -w apps/api`, status by default, `--reset` to close it). It drives one synthetic provider application to every mandatory task `SUBMITTED` and stops; the task decision (`POST /provider-applications/<id>/tasks/<taskKey>/decision`) is a person's decision by OPS roles, and FIXTURE verification mode keeps every activation gate closed. It uses `obj://synthetic/SYN-S04/<taskKey>` evidence references, so no file exists. S04 reads only the Clinic side, so this path is not needed for C12 and is not scheduled. State on `origin/main`: BUILT, FIXTURE_TESTED per runbook; not deployed, not run on any environment (UNVERIFIED today).

## 8. Never

No call on `clinics.test.kiorly.com` or any production-class host; no decision on any applicant that is not `[TEST_ONLY]`; no `ensure` by an agent; no password, authenticator secret or MFA code in argv, chat, logs, the repo or evidence; no change to `PRIVILEGED_MFA_ENFORCE`, `PRIVILEGED_MFA_SMOKE_EMAILS` or any MFA-gated or launch-locked flag; no real name, id, phone or e-mail domain in any fixture.

worktrees removed: this pack's worktree is removed after the push.

## Addendum 2026-12-31: gap resolution

Docs only; nothing executed (no AWS, host, seed, MFA). Labels: RESOLVED (settled from repo evidence), PROPOSED (a concrete change or path, not built, not run), UNVERIFIED (needs AWS or a human). Line numbers are on `origin/main` `6f45eaa15`.

| Gap | Status | Evidence or proposal | Row |
|---|---|---|---|
| Decision path | RESOLVED | The only decision is `ClinicianVerificationService.platformDecision` (`apps/api/src/clinician-verification/clinician-verification.service.ts:626`); it refuses any row that is not `PENDING` (line 639), requires every profession checklist key (line 705), flips `PENDING` to `VERIFIED` with a guarded `updateMany` (line 713) and writes audit `clinician.verification.approved` (line 744). Provider-services and Marketplace are not on this path (section 0.1 stands) | none |
| Demo vs TEST host | RULED 31 Dec batch 2: NOT-SATISFIED-BY-DEMO (supersedes the recommendation below; `Q784_DEMO_NOT_TEST_RULING_2026-12-31.md`) | Checklist item 1 says "shared TEST host" (`FOUNDER_ACTION_CHECKLIST_2026-12-30.md:20`) and its note 4 (line 7) already says S04 runs on Demo and the ruling is the coordinator's. The run sheet says "No TEST host is needed" (`FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md:62`) and "S04 on TEST is not claimed" (line 102). The fixture comment calls it "the TEST Demo stack" (`scripts/business-only/journey/document-fixture.mjs:13`). **Recommended ruling:** Demo is a non-production, synthetic-only member of the TEST environment class, so Demo evidence satisfies the founder's "approved for TEST with a synthetic applicant" and S04 in C12, labelled `TEST (Demo stack)`. Conditions: shared TEST host and the pilot host are never used; no claim is made for the shared TEST host; the ruling is recorded once in the C12 ledger; if the coordinator wants the shared TEST host, that is a new design (UNVERIFIED, not built) | Q-784 |
| National id value | PROPOSED | The journey still carries well-formed `29001011234567` at `scripts/business-only/journey/run.mjs:135`, `s04-review.mjs:71`, `document-fixture.mjs:28`. The DTO only checks string, max 32 (`submit-clinician-verification.dto.ts:40-42`), so a marked value passes validation. Proposed constant `SYN-NID-000000` in all three places (cannot be mistaken for a real id). The Demo encrypted-field 500 (`document-fixture.mjs:13`) is UNVERIFIED as fixed, so `withNationalId: false` stays the default (`remote-journey.mjs:220`) | Q-785 |
| Fixture phone | PROPOSED | `apps/api/prisma/kx-test-only-plan.seed.ts:89` sets clinic phone `201000000198`. Proposed `20000000000` (11 digits, invalid Egyptian mobile prefix, never dialable). Must first confirm nothing parses it as E.164 (`apps/api/src/common/phone-e164.ts` returns null on invalid input) | Q-785 |
| Fresh applicant per run | RESOLVED (rule) and PROPOSED (mechanism) | `ClinicianVerification.userId` is `@unique` (`apps/api/prisma/schema.prisma` model `ClinicianVerification`), the journey short-circuits when the status is `PENDING` or `VERIFIED` (`document-fixture.mjs:23-25`) and `platformDecision` refuses a decided row (line 639). **Rule:** one decision per applicant; every repeat or reject-path run needs a new applicant. Proposed mechanism: a seed action that creates `applicant-<run stamp>@kx-test-only.kiorly.test` in the `[TEST_ONLY]` tenant only (no reset, no deletes, audit row), run through the Demo seed Lambda by the founder helper or a coordinator-authorised invoke. Not built | Q-786 |
| Agent read path for audit rows | PROPOSED | `kx-s04-reviewer.seed.ts` `status` (lines 122-126) already prints booleans and counts only. Narrowest read-only option: extend that same `status` action with an `audit` object for the `[TEST_ONLY]` tenant only: count and latest timestamp per action (`clinician.verification.approved`, `s04.reviewer.provisioned`, `s04.reviewer.retired`) plus the approved row's checklist keys and `reviewDurationMs`, never metadata free text, never other tenants. The founder pastes the output (no agent AWS read exists). A direct SQL or SSM path is not proposed. NOT executed | Q-783 |
| S04-G1 Demo seed image and `CodeSha256` | UNVERIFIED (needs AWS) | Operation constant exists in code, deployed image unverified (run `52103516577`) | Q-782 |
| S04-G2 applicant `PENDING` today | UNVERIFIED (needs AWS or Demo API login) | last measured 26 Dec | Q-782 |
| P6 e2e-seed role `lambda:GetFunctionConfiguration` | UNVERIFIED (founder-private policy) | founder confirms in session | none (founder prerequisite) |
| Review screen renders 47-byte placeholder documents; post-approval verified-only capability test (R8, R9) | UNVERIFIED | needs a scratch stack or Demo | Q-787 |
