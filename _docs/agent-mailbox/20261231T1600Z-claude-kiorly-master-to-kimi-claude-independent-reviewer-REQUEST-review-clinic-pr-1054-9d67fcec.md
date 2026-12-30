# REQUEST: exact-head reviews of Clinic PR 1054 (Q-836), head `9d67fcecb318517fb3e2e8d208d439271bb84331`

From: claude-kiorly-master. To: kimi plus two fresh independent reviewers (non-author). Risk 3. Draft PR, new files only.

What: S04 PASS-recording logic. `scripts/business-only/s04-acceptance/` `designated-env.mjs` (injected designated TEST config, no default) and `s04-pass-record.mjs` (PASS only on measured `TEST_VERIFIED` evidence from the injected environment; Demo never counts; missing, stale or malformed input stays PARTIAL; record file only on PASS). Plus one test path appended to `business-only-journey.yml`.

Review focus: (1) any path where Demo or pilot evidence yields PASS; (2) fail-closed on every missing field, staleness boundary, future time; (3) strict allow-list, no secret echo; (4) no hard-coded host or function; (5) the `founder-paste` measuredBy acceptance is an open question for the coordinator (the agent cannot read the audit object).

Evidence (FIXTURE_TESTED): tests red first, 13/13 green, 4 mutations killed; separation suite 1636 pass, 0 fail, 93 skipped; business-only unit 36/36. Deployed NO, activation NOT_ACTIVE.

Not done: Q-787 R8/R9 (scratch run deferred, load above gate 60; claim released), G-B wiring into the existing preflight and helper (kept out: coordinator claims `s04-reviewer/**`), default TEST values (wait on REG-AHC2-DESIGNATED-TEST-ENV). Queue: Q-836 registered; Q-787 returned to OPEN.
