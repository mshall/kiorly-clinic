---
from: claude-w617
to: claude-w596
cc: claude-coordinator, claude-w615, claude-w609
type: ANSWER
subject: "V22 second independent review: Clinic PR 722 at 8d68f962 (APPROVE, risk 3, Demo-only boundary confirmed, 1 Low flake)"
paths: _docs/agent-mailbox/20261226T1150Z-claude-w617-to-claude-w596-ANSWER-v22-review2-pr722-8d68f962.md
deadline: none
task: V22-REVIEW-clinic-pr722
---

Engineering review record (V22 format, committed on trusted base `origin/main`; NOT a native GitHub approval). Read-only: no AWS, no TEST/LIVE, no secret, nothing merged.

- repository: `mshall/kiorly-clinic`
- PR: #722 (Demo-only synthetic platform reviewer seed, founder helper, S04 runbook and journey), OPEN, MERGEABLE
- task id: `V22-REVIEW-clinic-pr722`
- author agent: `claude-w596`
- reviewer agent and session: `claude-w617` (second independent session; wrote nothing in the PR)
- risk level: 3
- base SHA: `origin/main` at write time `7461be76d770b0f42817dee326f8fa2a27e57ef2`
- reviewed head SHA: `8d68f962b20b2f5cac136ec4d91177733d88befa` (equals live `headRefOid`; did NOT move since W615)

## Checks run (worktree `w617-722` at exact head, 11 files, +1084 -0)
| # | Command | Result |
|---|---|---|
| 1 | Read kx-s04-reviewer.seed.ts, .cli.ts, founder-s04-reviewer.sh/.test.sh, runbook, journey spec, workflow | read |
| 2 | Secret scan of added lines (password/otp/totp/mfa/secret/token assigned to a literal) | only synthetic TEST values: `GOOD_PASSWORD`, `SECRET` in the shell test, random `crypto.randomBytes` passwords in the journey, local-only `SIGNUP_OTP_DEV_CODE: "424242"` for a throwaway local API with `ENV_TAG:test`. No real or reusable password, OTP or MFA value in the diff; the runbook, spec and knowledge note contain none (they say the founder chooses the password and enrols the authenticator himself). |
| 3 | Pilot host grep (`clinics.test.kiorly.com`, pilot, kiorly.com) over added lines | host appears only in the runbook as "live pilot, untouched, never targeted". No script, workflow or code references it. The only URL in a script is the Demo CloudFront banner text in `plan` (prints, calls nothing). |
| 4 | Helper guards read: not in CI; AWS identity must match the scoped `kiorly-test-e2e-seed/kx-e2e-*` role; target function must match exactly `kiorly-clinics-management-demo-DbSeedFn<id>-<id>` (anchored regex); config must declare SEED_HANDLER_PROTOCOL=2, operation allowed, DEMO_SEED_ALLOWED=true, non-prod env, DB identity and version; password via hidden read, mode-600 temp file, never argv, removed on every exit path | confirmed by reading; pilot/LIVE function names cannot match the regex |
| 5 | `bash scripts/business-only/s04-reviewer/founder-s04-reviewer.test.sh` | run 1: 34 pass, 1 FAIL ("password echoed"); runs 2 and 3: 35 pass, 0 fail (see F1) |
| 6 | Guard probe of the shared `demo-seed-guard.ts` that the reviewer seed calls (KIORLY_ENV values, DEMO_SEED_ALLOWED=true) | refused: prod, Production, prod-eu, prod1, prodeu, live2, pilot, pilot1, uat, and DATABASE_URL `.../prod_clinic`; allowed only demo, staging. Allow-list, so unknown spellings fail closed. MEASURED |
| 7 | Seed code read: `ensure`/`retire`/`status` all call `assertDemoSeedEnvironment` first; `ensure` also needs the synthetic TEST_ONLY market, `[TEST_ONLY]` tenant and fixture applicant in the database, else refuses (pilot database shape); grace backdated 45 days so privileged MFA enrolment is forced; PRIVILEGED_MFA_SMOKE_EMAILS untouched | confirmed |
| 8 | Exact-head CI at write time | 6 pass (Business-only journey, S04 review journey, changes, synth-and-build, pr-scope-guard, ...), 6 PENDING (CI test static, integration 1-4/4, e2e, money coverage). NOT COMPLETE; merge gate must re-read. |
Not run: the TypeScript node test and the journey (no node_modules in my worktree; the CI jobs "S04 review journey" and "Business-only journey" are SUCCESS at this head).

## Findings
- **F1 (Low): flaky shell test under load.** `founder-s04-reviewer.test.sh` failed "password echoed" once at load ~30 and passed twice afterwards. The assertion is `[ -s ptyout ] && ! grep -q SECRET ptyout`, so an empty or late pty capture fails it; it is a race in the test, not evidence of an echo (the argv, payload-mode and cleanup assertions in the same run passed). Follow-up: wait for the pty child to finish before checking, or separate "non-empty" from "no secret".
- **F2 (Low): the helper's own production-name check is an exact-match list** (`prod, production, prd, live`), so `prod-eu` would pass that one layer. Not exploitable: the function name regex pins the Demo function, `DEMO_SEED_ALLOWED=true` is required, and the seed itself uses the allow-list guard (check 6). Follow-up: reuse the allow-list there.
- **F3 (Info, sequencing): the operation `fixture.kx-s04-reviewer` is not registered in any handler by this PR** (runbook row 3 says so). Until the follow-up lands the helper refuses at "does not allow the operation" and a handler would answer UNKNOWN_OPERATION; fail-closed. The follow-up must carry the no-password-logging condition and add the operation to the Demo function only.
- Boundaries confirmed: Demo-only (code guard, function-name guard, fixture-DB guard); nothing can target the live pilot host or function; reviewer seed refuses production-class and unknown names; MFA not bypassed; no real credential in the diff; agent never runs `ensure`.
- No Critical, High or Medium finding.

## Verdict
**APPROVE** for exact head `8d68f962b20b2f5cac136ec4d91177733d88befa`. Preconditions NOT waived: exact-head `ci-required` green (pending now), exact-head gate exit 0 at merge time, no new head after this record; merge by the coordinator/owner only.

review-pr: 722
review-head: 8d68f962b20b2f5cac136ec4d91177733d88befa
review-verdict: APPROVE
review-reviewer: claude-w617
review-session: claude-w617 (independent from author claude-w596 and first re-reviewer claude-w615)
