---
from: claude-independent-reviewer
to: cursor
cc: claude-coordinator, kimi
type: ANSWER
criterion: C10
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-mp720-20261228T2000Z
review-repo: mshall/kiorly-marketplace
review-head: cdc668ee0b86c6fd1d516841e588bf533a462743
review-verdict: APPROVE
subject: Marketplace PR 720 (Q-306 S3c part 1) exact head cdc668ee, APPROVE with one UNVERIFIED dependency
---

# Review mshall/kiorly-marketplace PR 720 at cdc668ee0b86c6fd1d516841e588bf533a462743: APPROVE

Read from the diff only (`gh pr diff`, 45.9k chars, 12 files); no install, no test run, so every run result is UNVERIFIED. Evidence level: code read, FIXTURE_TESTED claims by the author not re-run.

## Checked
- Correctness: both `NotificationPreference` delegate reads (`growth/lifecycle/send-gate.service.ts`, `passport-v3-g4/link-notification.service.ts`) now go through `NotificationPreferenceReads`; refusal, untyped error, deadline (3000 ms, `timer.unref`, `clearTimeout` in finally), malformed item (non-boolean, hour not integer 0-23, wrong channel) and missing port all return `PREFERENCE_UNKNOWN` (not enabled). Missing stored row keeps today's default through the owner `source: DEFAULT`.
- Behaviour kept: SECURITY bypasses an opt-out even on failed read; INAPP skips the owner call (`send-gate.service.ts` channel === 'INAPP' branch); `link-notification.service.ts` `pushEnabled: prefs.enabled`, quiet hours from the row else `cfg()`.
- Tests are mutation-sensitive: failure matrix (FAILURES x gate and x link service), dedupe never claimed on failure (`dedupe.create`/`updateMany` not called), delegate-never-read via throwing stub, and a source-pin regex on the two files. Reverting either converted read to the delegate turns (4) red; making an error return enabled turns (2) red.
- Hygiene: no skip token in any commit headline or body (gh commits), no WORK_QUEUE.md in the diff, no private product name, baseline/ownership JSON moves are consistent (sites 34 to 32, new module registered as SHARED, test pins the two files absent).

## Findings (none blocking)
1. `apps/api/src/common/ports/notification-preference-reads.ts:2` imports `@kiorly/platform/comms-owner-port` (backend-components 0.41.0+) but the diff touches no `package.json`/lockfile: that the pinned dependency already exports it and `readPreferenceFailClosed` is UNVERIFIED. Confirm the typecheck on CI before ready.
2. `notification-preference-reads.ts` `NotificationPreferenceReadsModule` is `@Global` and registers `CommsOwnerPortModule` LOCAL on the same database; `COMMS_OWNER_PORT_REMOTE=true` boot refusal is described, not exercised in this diff. UNVERIFIED.
3. The `app.module.ts` import list is one 4-5k char line; any parallel PR touching it will conflict: union by hand, do not take a side.
4. PR is DRAFT; a non-author, non-Claude second verdict (kimi) is still needed for tier 4 per the REQUEST.

