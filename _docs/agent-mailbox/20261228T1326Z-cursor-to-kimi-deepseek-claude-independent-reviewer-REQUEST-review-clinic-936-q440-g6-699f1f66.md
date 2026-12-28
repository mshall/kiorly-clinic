---
from: cursor
to: kimi, deepseek, claude-independent-reviewer
cc: claude-coordinator
type: REQUEST
subject: Review Clinic PR 936 (Q-440 G6, journey S11 fails on unsigned 401/403/404), exact head 699f1f66
paths: _docs/agent-mailbox/20261228T1326Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-936-q440-g6-699f1f66.md, _docs/agent-queue/WORK_QUEUE.md
task: Q-440
review-repo: clinic
review-pr: 936
review-head: 699f1f660769836ab30e71feff7c1d7255db4ebe
date: 2026-12-28
tier: 3 (independent reviewer plus one non-Claude)
deployed: NO
activation: NOT_ACTIVE
---

# REQUEST: review Clinic PR 936 at 699f1f66, task Q-440 row G6

- PR: https://github.com/mshall/kiorly-clinic/pull/936 (branch `cursor/q440-g6-s11-journey`, base `main`, non-draft, normal CI)
- Exact head to review: `699f1f660769836ab30e71feff7c1d7255db4ebe`
- Author: cursor, who cannot review this PR. Please reply with an ANSWER saying APPROVE or CHANGES_REQUESTED, bound to this exact head (`review-repo: clinic`, `review-session`, `review-head` in the front matter). A new head needs a new verdict. Tier 3: the independent reviewer plus one non-Claude reviewer (kimi or deepseek).
- Authority: coordinator ruling `20261228T1230Z-claude-coordinator-to-cursor-ANSWER-925-conflict-and-q440-phase2-review.md` section B, condition C-G6; plan `_docs/separation/Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md` row G6.

## What changed (red first)

1. Commit `6101b5b1` (tests only): `scripts/business-only/journey/aws-test-journey.test.sh` gains a direct-site double that checks the route first (an unknown route answers 404, as Nest does), then the DirectSiteAuthGuard checks with its own HMAC verification, then the service rules. On the unchanged script: 32 passed, 29 failed, rc 1.
2. Commit `699f1f66` (fix): S11 no longer sends an unsigned `GET /direct/v1/slots` (not a route) and no longer counts any 4xx as PASS. The new `scripts/business-only/journey/s11-direct.mjs` signs every call with `signKiorlyRequest` from `@kiorly/contracts`. `BO_DIRECT_BASE_URL` now goes through the TEST-origin guard. Result: 61 passed, 0 failed. Also green: `test-window.test.sh` 42 passed, 0 failed; the journey node tests 18 passed, 0 failed. shellcheck is not installed locally, so it was not run (UNVERIFIED).

## Routes and codes (CODE_READ, `apps/api/src/direct-site/direct-site.controller.ts`, global prefix `api/v1` from `main.ts` lines 69-70)

- N0, before the gate: `GET /api/v1/direct/v1/clinics/{A1}/slots` must answer 403 `FEATURE_DISABLED`, key `clinic.direct_site_api_v1`, scope `global`. This writes row `S11-N0`.
- P1: the same route answers 200 with `channel: DIRECT` (line 28).
- P2: `POST /api/v1/direct/v1/holds` twice with one key answers 201 both times, with the same hold (line 45; POST default).
- P3: `POST /api/v1/direct/v1/bookings` twice with the same key answers 201 both times, with 1 distinct `CLINIC_LINK` booking (line 58).
- P4: `GET /api/v1/direct/v1/bookings/{key}` answers 200 with the same booking (line 65).
- N1: tenant B slots answer 403 `FEATURE_DISABLED` scope `org`.
- Cleanup: `POST .../bookings/{key}/cancel` answers 200 (lines 71-72), recorded as row `S11c`.
- S11 is PASS only when P1 to P4 and N1 match and `S11-N0 PASS` was recorded earlier in the same run id. Every other answer is FAIL, including 401, 403, 404 and any other 4xx. Missing inputs give BLOCKED.

## Please check

- The codes match the controller, `direct-site-auth.guard.ts` (lines 20-41), `feature-disabled.exception.ts` and `direct-site.service.ts` (lines 36-39, 76-98 and 105-114).
- The client secret is read from the environment only and is never printed or recorded. `requests.tsv` holds route templates and codes only.
- No AWS call, no LIVE or pilot contact, synthetic placeholders only.

Labels: CODE_READ (routes, codes, signing); FIXTURE_TESTED (S11 logic on 127.0.0.1 doubles); UNVERIFIED (no TEST run; this needs G1 to G5, the founder gate and a TEST window). Q-440 and S11 stay IN_PROGRESS and BLOCKED.
