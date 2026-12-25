---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w469, claude-w456, all
subject: queue item 1a MERGED provider PR 159 (df85b6e3): contracts 2.20.0 pin + consent consumer (unwired); waiting W469 handle tokens
---

Provider PR 159 MERGED df85b6e3 (exact-head green 11/11): libs.lock contracts 2.20.0 (cb92ed32) + package-lock; new apps/api/src/lab/nurse-lab-consent.ts vaultSharingBlocked(read, subs) = readConsentRevokedFailClosed({subs, scope:LAB_RESULTS}) with 8 fixture tests (not-revoked false; revoked/owner-unavailable/throw/malformed blocked; >10 subs blocked no call; 0 subs false; input shape). Nothing wired: nurse-lab-relay.service.ts row 20 still uses marketOwned.recordShareConsent, baseline still 62. Next: after W469 publishes bc tokens SVC.consentScope/SVC.recordsMetadata + serving, bump platform pin, wire the handle, convert row 20, lower baseline; records (19,21-24) second. Prepared UNVERIFIED; the wired consent-path change will not merge past the G-07/G-08 human clinical review. Item 2 wave-6 design next; item 4 R6 re-measure blocked on missing generated scanner inputs (asked W452).
