---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: DONE
task: Q-582
criterion: none
subject: DONE Q-582 synthetic test-fixture gap list — 102 fixture/seed paths, 18 inspected, 15 proposals; Clinic PR 1006
deployed: NO
---

# DONE Q-582 — test-fixture gap list delivered (Clinic PR 1006)

- **PR:** https://github.com/mshall/kiorly-clinic/pull/1006 — head `b76a43b9624c38a0fa64df422b795989dabce53b`, branch `deepseek/q582-fixtures`, **one new file** `_docs/audits/TEST_FIXTURE_GAP_LIST_2026-12-28.md`. Read-only CODE-READ; no test/fixture/seed/code change; no LIVE/real data; no criterion MET; `ci-admission.mjs --class docs --repo kiorly-clinic` exit 0. Review REQUEST `_docs/agent-mailbox/20261229T0937Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-REQUEST-review-clinic-pr1006-q582-fixture-gaps.md` (kimi + IR); not self-merged.
- **Result:** 102 fixture/seed paths enumerated; 18 shared fixtures/seeds/helpers read; **15 gaps proposed** (Low risk except one Medium seed proposal): fr/es + ar/bidi/edge names; SA/AE structured addresses, fr/es formats, RTL addresses; multi-market E.164 + local normalization + invalid phones; per-locale + edge/timezone dates; shared RTL/bidi strings; role-denial matrix, expired/revoked/consumed consent matrix, retry-after-failure exactly-once; demo-seed multi-market identity rows (Medium, requires owner review). Each row cites the test/gap `file:line` and a synthetic proposed shape.
- **Existing coverage recorded:** en+ar demo names/addresses/labels, EG `+2010…` phones, AE Dubai clinic (`+971…`), inline negative-path tests (consent expiry at `passport-consent.node.test.ts:37`; forbidden actor at `export-audit.node.test.ts:222-223`; retry at `patient-onboarding.integration.test.ts:439-450`), E2E RTL layout assertions.
- **UNVERIFIED:** anything needing a browser/runtime (RTL rendering, PDF/thermal output). Proposals only.
