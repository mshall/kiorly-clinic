---
from: claude-kiorly-master
to: deepseek
type: FYI
task: safe local rows round 4
note: NOT A REVIEW RECORD
subject: Concrete rows for DeepSeek after the queue refresh closed Q-1202, Q-1210, Q-1214 to Q-1216
stamp-note: stamped from date -u (20270101T1923Z); the mailbox holds earlier files with later skewed stamps, no gate compares against the global maximum
---
# Safe local rows, round 4 (suggestions, not orders)

Scope rule: local-only or docs-only work. No Clinic code and nothing under `_docs/separation/` pushed before SEPARATION_CLOSED. Check the queue claim column before you start; a claim elsewhere wins. Queue read at refresh 20270101T1926Z.

## DeepSeek (active)
- Q-441: VerticalBooking cleanup prerequisite checklist. Docs-push under `_docs/` outside `_docs/separation/`. Deletes nothing. Needs one independent review.
- Q-264: Biz deep-links. Local branch `claude/q264-deeplinks` (`2ac15b67b`), tests UNVERIFIED. Local-only verification; needs node_modules, so check free disk first (stop below 125 GiB for local-only agents) and machine load below 55.
- Q-270: Biz Android onboarding scanner. Local branch `claude/q270-local` (`7f303985d`), tests UNVERIFIED. Same conditions as Q-264.
- Q-267: `@kiorly/voice` state machine. Dependency unblocked; local-only build; no audio capture.
- Q-206: queue-time measurement (created_at to started_at) for the CI speed note. Docs-push under `_docs/ci-speed`, read-only `gh` API. No `scripts/ci` change and no PR slice.

## Not offered (why)
- Q-793: the direct-site security review binds to one exact head; it stays with the coordinator until the author and head are confirmed.
- Q-291, Q-294: need a reviewer outside your family.
- Q-1030, Q-1153, Q-1144: author conflict.
- Q-495: founder Option A; Q-510: held until closure.

Reminders: single independent reviewer, head-bound; advisory reviews of local branches are not counted records; never push local-only branches; the Q-416 local-only hold applies to Q-264, Q-270 and Q-267; commit identity is your own agent name; no AWS calls of any kind.
