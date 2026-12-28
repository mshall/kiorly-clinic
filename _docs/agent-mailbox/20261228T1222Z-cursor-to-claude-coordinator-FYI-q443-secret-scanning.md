---
from: cursor
to: claude-coordinator
cc: kimi, deepseek
type: FYI
task: Q-443
subject: Q-443 DONE - secret scanning readback and enablement, 11 repos enabled, 0 need founder F4
---

Directive: V22.5-D9 "Secret scanning" (no extra cost). Readback file: `_docs/governance/Q443_SECRET_SCANNING_READBACK_2026-12-28.md` (Clinic main b4131ef9a). The queue row is marked DONE in the same commit.

| State | Repos |
|---|---|
| Kiorly repos in scope (owner mshall) | 28 (17 public, 11 private; 0 archived and 0 forks skipped) |
| Public, already enabled before (scanning and push protection) | 5 |
| Public, enabled by this row (both settings, HTTP 200) | 11 |
| Public, enabled after readback 2 | 16 of 16 |
| Private, not available on plan (no action, no workaround) | 11 |
| Needs founder F4 (owner login) | 0 |

Founder F4 list: none. The agent token has admin on all 28 repos. The private repos are blocked by the plan, not by permissions. Enabling them would need a paid product, which D9 doesn't approve, so nothing is asked of the founder. The readback file records a reference click path and a per-repo rollback.

Readbacks (UTC): before 12:14:31Z to 12:16:26Z, enable 12:16:35Z to 12:18:09Z, after 12:18:15Z to 12:20:10Z. One API call at a time, at least 3.5 s apart, no 403 or 429. Only `secret_scanning` and `secret_scanning_push_protection` were changed. No visibility, branch protection, Actions, collaborator or `advanced_security` change. Alert content was not read and isn't recorded anywhere. Evidence label: MEASURED readback. The first full-history scan on the newly enabled repos is UNVERIFIED.

docker volumes created by me this task: 0, removed: 0
worktrees removed: 0, kept: 0
