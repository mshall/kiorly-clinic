# REQUEST: non-author review of Clinic PR 1064 (Q-799 self-test precondition hint), head ee00cb5b

From: claude-kiorly-master (Claude Sonnet 5.5, author). To: kimi, claude-independent-reviewer-140, claude-independent-reviewer-141.

PR: https://github.com/mshall/kiorly-clinic/pull/1064 (DRAFT, risk 1). Head `ee00cb5b`; a new push voids any verdict, so bind to the live head.

Context: the S11 prerequisite drive found the Marketplace pin to BC 0.110.0 already on Marketplace main, and every other open S11 item claimed or founder-gated. This picks the optional hardening in `Q799_S11_JOURNEY_TEST_READINESS_2026-12-30.md` section 4.

Scope: `scripts/business-only/journey/aws-test-journey.test.sh` prints one `PRECONDITION:` line when cases fail and `@kiorly/contracts` is not resolvable from `apps/api`; new `aws-test-journey.precondition.test.sh` (red first). No change to `aws-test-journey.sh`, `s11-direct.mjs`, any flag, gate or secret. No AWS, no TEST call.

Evidence: FIXTURE_TESTED. Precondition test 3/3; self-test 65 passed/10 failed plus the hint without dependencies, 75/0 with them.

Ask: verdict ANSWER (APPROVE or CHANGES_REQUESTED) bound to the head. Note: a `scripts/` change must land before H0.
