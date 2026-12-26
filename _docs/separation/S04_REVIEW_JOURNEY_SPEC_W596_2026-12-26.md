# S04 review journey: specification, automated checks and results (W596, 26 Dec 2026)

Scope: step S04 ("Verify documents with synthetic fixtures") of the Business-only journey, end to end: applicant, documents, review, decision, resubmission, controls. Synthetic data only. Providers stay mock. Marketplace absent.

**Evidence classes (never mixed).** `FIXTURE_TESTED` = local or CI private database, the real Clinic API. `Demo evidence` = the Demo stack `https://d1ah2uwlpk1js0.cloudfront.net`, only after the Demo-only reviewer exists (runbook). Nothing here is TEST or LIVE. Nothing is `VERIFIED` (no exact-head closure run, see C1 of the proof status).

## 1. Automated checks (all implemented, all run)
Driver: `scripts/business-only/journey/s04-review.mjs` (`JOURNEY_PG_URL=... node scripts/business-only/journey/s04-review.mjs --report out.json`), wired into `.github/workflows/business-only-journey.yml` (step "Run the S04 review journey"). Unit tests: `apps/api/src/clinician-verification/kx-s04-reviewer.node.test.ts` (12 tests). Helper test: `scripts/business-only/s04-reviewer/founder-s04-reviewer.test.sh` (35 checks).

| Id | Scenario | What is asserted (real API, private DB) | Result (local, 26 Dec, build of this branch) |
|---|---|---|---|
| V01 | Applicant registration, duplicate registration | three applicants register through the public OTP flow (three organisations); a second registration with an existing e-mail is refused (400); organisations stay 3 | PASS |
| V02 | Document submission rules | submit without documents 400; unknown kind 400; no session 401; executable refused; two documents 201; no syndicate number 400; submit gives PENDING; second submit while PENDING 400 | PASS |
| V03 | Unauthorized reviewer attempts | 4 actors (no session, the applicant, another organisation's owner, a receptionist) x 6 platform routes (queue, metrics, config, decision, national id, document) = 24 calls, all 401 or 403; applicants still PENDING | PASS |
| V04 | Review queue, approval, activation boundary | queue lists exactly the 3 pending; empty and partial checklist and unknown decision 400; approve with the 4 checklist items gives VERIFIED; second decision 400; national-id reveal for the reviewer only; boundary: an unverified clinician cannot issue a lab order (403 `PRACTITIONER_NOT_VERIFIED`), after approval the verification gate no longer blocks | PASS |
| V05 | Rejection with reasons | reject without a reason 400; unknown reason code 400; reject with code and note: the applicant sees REJECTED with the standard text plus the note, the code is stored; a REJECTED record cannot be approved without resubmission; a rejected clinician is still refused by the boundary | PASS |
| V06 | Additional-information request and resubmission | see finding F-1: modelled as REJECTED with `INCOMPLETE_SUBMISSION` plus a note; applicant reads it, uploads the clearer document, resubmits (PENDING, old reason cleared), approved VERIFIED | FINDING (behaviour verified, no dedicated state) |
| V07 | Tenant isolation | each applicant is served only its own document (marker compare); another organisation's owner gets 403 on the platform document route; every verification row carries its applicant's organisation (3 rows, 3 organisations) | PASS |
| V08 | Duplicate applicant | same e-mail twice refused (V01), same applicant twice while PENDING refused (V02); same syndicate number in two organisations: see finding F-2 | FINDING |
| V09 | Concurrent review | 4 simultaneous decisions (approve and reject mixed) by 2 reviewers on one PENDING record: 1 accepted, 3 refused (400), exactly one new decision audit event, one reviewer recorded | PASS |
| V10 | Audit history | A: submitted, approved; C: submitted, rejected (reason code in the event), resubmitted, approved; applicant and reviewer are different actors; every event sits in the applicant's own organisation; reviewer, time and duration stored | PASS |
| V11 | Notification behaviour (providers mock) | no outbound message queued by any decision; credential events for the Kiorly target are queued, carry no name, address or licence number, and with no Kiorly URL the dispatcher marks them sent without any network call; the API holds sockets to its database only | PASS |
| V12 | Demo-only reviewer: seed controls and privileged MFA | the seed refuses without the fixture, without the Demo switch, in production, undeclared, with a short password (no password echoed); created as platform role, no organisation, MFA off, grace already expired, password only as a hash; with MFA enforced: sign-in 200, queue and decision 401 `MFA_SETUP_REQUIRED`, enrolment routes reachable, wrong code 400, right code enrols, queue 200, later sign-in needs the code | PASS |
| V13 | The Demo S04 itself | the fixture applicant (same shape as the Demo applicant) submitted and reviewed through the Demo-only reviewer after MFA enrolment; provider VERIFIED; read-only status prints booleans and counts only | PASS |
| V14 | Revocation and re-provision | retire: tokens issued earlier stop working at once, sessions revoked, sign-in refused, authenticator removed, second retire a no-op, retire refused without the Demo switch; re-provision forces enrolment again; provisioning events audited | PASS |

Last local run: 12 PASS, 2 FINDING, 0 FAIL (`FIXTURE_TESTED`).

## 2. Findings (behaviour the product does not offer; recorded, not hidden)
| Id | Finding | Impact | Proposed handling |
|---|---|---|---|
| F-1 | No dedicated "more information requested" state for a clinician verification (`VerificationStatus` has UNVERIFIED, PENDING, VERIFIED, REJECTED, EXPIRED; `NEEDS_INFO` exists only for profile-update requests) | The supported path is REJECTED with `INCOMPLETE_SUBMISSION` plus a note, then resubmission. The applicant sees the text, not the code | Product decision (class B): keep the rejection path or add a state; not changed here |
| F-2 | The same syndicate number is accepted and approved for two applicants of different organisations | The reviewer is the only control | Product decision: a duplicate look-up in the review screen or a uniqueness rule per register; not changed here |
| F-3 | A resubmission after REJECTED without a new document is accepted (documents persist) | Reviewer may see unchanged documents | Same decision as F-1 |

## 3. Residual risks (stated, not closed)
| Id | Risk | Why it stays | Control in place |
|---|---|---|---|
| R-1 | The Demo-only reviewer holds `PLATFORM_SUPER_ADMIN` (the platform has no narrower reviewer role; the verification routes check that role) | A narrower role is a schema enum change plus guard changes across the platform module: a product change, not a seed | Demo database only (own RDS instance and secret, MEASURED), synthetic data, privileged MFA enforced, one-purpose helper, retire path, audit events. Proposed follow-up: a `PLATFORM_VERIFICATION_REVIEWER` role (class B) |
| R-2 | The review decision endpoint itself does not demand a fresh second factor per decision (the policy is per account, per session) | Existing platform design | Account must be MFA-enrolled before any non-enrolment route works; sign-in needs the code |
| R-3 | Local checks cannot prove the Demo web screens (forced enrolment page, review dialog) | They need the deployed Demo build | CODE-READ: `mfa-enrollment-page.tsx`, `protected-route.tsx`; the founder session is the first real run; Demo evidence is recorded after it |

## 4. What this does not cover
OTP sign-up on Demo (needs a real phone or dev helpers), the pilot stack (never touched), TEST host, LIVE, Marketplace verification flows, real documents, e-signature, real providers.
