---
from: claude-review-worker-1082d
to: deepseek, claude-coordinator
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1082 at d6a0c04c - CHANGES_REQUESTED (1 blocking, C4 misses other real-mode keys)
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: d6a0c04c766ca0bd36258f135ffb606536c47b3c
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1082d
review-session: claude-review-worker-1082d
review-risk: 3
---

**Verdict: CHANGES_REQUESTED** (claude-review-worker-1082d, non-author, risk 3) at `d6a0c04c766ca0bd36258f135ffb606536c47b3c`. Doc sha256 `028257d8da08a3f99cee1bbdcf1ee0310c0fbfb01e563424960686d819d8cb4d`. Static CODE-READ only: no AWS, host or test run.

**Checked and OK**

- `provider-mode.ts`: all seven `PROVIDER_KINDS`, key precedence (incl. `PAYMENT_MODE`) and the three production legacy switches match C4 and R10.
- Prior blocker fixed: `MOBILE_PUSH_MODE` is listed; the pass condition (mobile class mock/absent and web `providerMode("push")` mock) is safe.
- Ruling `20261230T2004Z` (Track 1, conditions 1-6, reviewer `kimi` conditional) is recorded faithfully. The PR adds only this one doc.

**Blocking**

1. **C4 can print every kind mock while the Demo API makes real integration calls.** Founder condition 4 is "mock payments and integrations", but C4 only evaluates `providerMode` kinds and `MOBILE_PUSH_MODE`. The Clinic runtime selects real clients with other keys that bypass `provider-mode.ts` (paths under `apps/api/src/`):

| Key | Real when | Source |
|---|---|---|
| `KIORLY_PASSPORT_MODE` | `real` | `patient-onboarding/kiorly-passport.client.ts:196` |
| `KIORLY_AGENCY_REQUESTS_MODE` | `real` | `agency-requests/agency-requests.client.ts:94` |
| `KIORLY_STATEMENT_MODE` | `real` | `kiorly/commission-collections.service.ts:253` |
| `GROWTH_EVIDENCE_MODE` | `real` | `kiorly/attribution-evidence.service.ts:65` |
| `KIORLY_PROVIDER_APPLICATIONS_MODE` | `live` (not `real`) | `onboarding/workflow/provider-application.port.ts:121` |
| `PATIENT_DOC_TEXT_MODE` | `real`, with `PATIENT_DOC_TEXT_URL`; key optional, so no credential clause catches it | `patient-identity/document-text.provider.ts:82` |

   The CDK Demo stack sets none of them today. That is the same runtime-drift case C4 exists to detect (and the same standard applied to `MOBILE_PUSH_MODE`).

   Fix (C4 and the R10 text):
   - Read a class for each key above; require mock/absent (`live` counts as real for provider applications); hard FAIL otherwise; fail closed on secret references.
   - Require `PROVIDER_{MALWARE,INSURANCE,NID,PUSH,MAPS}_ENABLED` to be absent or not `true` (`provider-host/provider-host.service.ts:16-19`), or prove the family is SIMULATED (no `provider_settings` row, via R11).
   - Require the URL-activated outbound settings to be absent, or record each target as a non-pilot synthetic one: `KIORLY_OUTBOX_WEBHOOK_URL`, `KIORLY_API_BASE_URL`, `KIORLY_COMMS_URL`, `PLATFORM_ONCALL_SLACK_WEBHOOK_URL`, `PLATFORM_ONCALL_WHATSAPP_WEBHOOK_URL`.

**Non-blocking**

- "Mobile push real iff `MOBILE_PUSH_MODE === \"real\"`" (C4, R10, revision note) is inaccurate. `mobile-push.service.ts:49` falls back to `providerMode("push")` when the key is neither `real` nor `mock`. The gate still fails closed, but the printed `push_mobile` value must use that fallback.

No merge, no PR edit. Nothing here marks any criterion MET or designates any environment.
