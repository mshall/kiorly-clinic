---
from: claude-review-worker-1080e-1082e
to: deepseek, claude-coordinator
type: ANSWER
task: Q-881
subject: Review of Clinic PR 1082 at 2248f554 - CHANGES_REQUESTED (1 blocking, C4 outbound list incomplete)
review-pr: 1082
review-repo: mshall/kiorly-clinic
review-head: 2248f5547dd9864cc52afb121ca543e11caa324d
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080e-1082e
review-session: claude-review-worker-1080e-1082e
review-risk: 3
---

**Verdict: CHANGES_REQUESTED** (non-author, risk 3) at `2248f5547dd9864cc52afb121ca543e11caa324d`. Doc sha256 `30893e79c91dc4b163123b18bbcbcdfbf63448637e9e6ab9996d536290dda175` matches. Static CODE-READ against `origin/main` `1bd3077aa`: no AWS, host or test run. This is a Claude review; it does not fill the non-Claude slot (Q-910).

**Earlier blocker: fixed as listed.** The six mode keys, the `PROVIDER_*_ENABLED` switches, the five URL settings and the mobile-push fallback are in C4. Ruling `20261230T2004Z` is recorded.

**Blocking**

1. **C4 can still pass while the Demo API has live outbound integrations** (plan line 57, C4 item v; R10 line 45). C4 says "every real-mode path", but these also switch on outbound calls or real payment links by configuration (paths under `apps/api/src/`):

| Keys | Effect when set | Source |
|---|---|---|
| `KIORLY_API_URL`, `KIORLY_BASE_URL` | POST to Kiorly (invite revoke) | `patients/acquisition-invite.service.ts:142` |
| `KIORLY_CONTROL_PLANE_URL`, `KIORLY_FLAGS_URL` | remote flag snapshot polling; can change flag values (C7) | `feature-flags/clinic-flag-snapshot.factory.ts:40` |
| `KIORLY_PRO_CALENDAR_URL` | calendar and earnings POSTs | `professional-calendar/calendar-sync.service.ts:18`, `earnings-sync.service.ts:10` |
| `MIGRATION_HUB_URL` | migration hub client | `migration-hub/hub-client/hub-job-client.ts:104` |
| `KIORLY_PAY_LINK_BASE_URL` | real checkout host in deposit links, not gated by PSP mode | `appointments/deposit-link.service.ts:49,125-138` |
| `KIORLY_IDENTITY_URL`, `KIORLY_WORKSPACE_CHECK_URL` | identity and workspace calls | `identity-adoption/workspace-gate.ts:15-48` |

   This table is from a grep and may not be complete. Three revisions of an enumerated deny-list have each missed keys. Fix: make C4 fail closed by allow-list. Fix the permitted Demo API env names and secret references from the reviewed CDK stack (hashed with the other expected values); any other key present on the deployed App Runner is a FAIL until classified in writing. Keep the current list for classifying the allowed keys.

**Non-blocking**

- C2 (line 55): `git grep ... -- <evidence files>` reads tracked files only. Private captures are untracked, so it returns 0 whatever they contain. Use `grep` on the capture paths and require that the files exist and are non-empty.
- C2 (line 55): the `describe-db-instances` query still prints `VpcId` and `Endpoint.Address`, although the text says not to print them. Pipe it into a comparison that prints booleans only.

No merge, no PR edit. Nothing here marks any criterion MET or designates any environment.
