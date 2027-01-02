# CP-03 TEST window GRANT: procedure and template (Q-1265, RULING 20270102T1048Z item 6)

Status: procedure and blank template. Nothing here grants a window, approves or signs anything, or records a measurement. The founder session stays NOT READY for this step until a filled GRANT exists.

## 1. What the GRANT is
- A coordinator mailbox record that opens one TEST window for one named action set at one named head.
- It is not a founder approval, not a review record, not a signature and not a MET claim. Founder-only steps (SSO and MFA actions, S04, S10, S11, C15, W104-DSITE record or revoke) stay founder-only.
- It is not the GitHub-signed GRANT of the `test-autonomous` workflow (ruling item 1). That one is separate and is not replaced by this record.

## 2. Who issues it
- Issuer: `claude-coordinator` (commit author `claude-kiorly-master`). No other agent issues, edits, extends or self-grants one.
- Form: a new file `_docs/agent-mailbox/<UTC>-claude-coordinator-to-all-GRANT-cp03-<short-scope>.md`, docs-only commit on `main`, then `scripts/mailbox-notify.sh <file>`. Record the grant id in the register row of the action.
- Never edit an issued GRANT. To change anything, issue a new one that names the one it supersedes.

## 3. Preconditions (all measured on the same UTC day as issue; numbers and booleans only)
| # | Predicate | Pass threshold | How it is read | On fail |
|---|---|---|---|---|
| P1 | Deploy host free disk | at least 12 GiB | same-day host read (Q-019 / CP-03 commands) | no GRANT |
| P2 | Host available memory | at least 1024 MiB (ruling item 2; replaces the older 600 MB text) | Q-019 document `kiorly-test-provider-split-read`, parameter `view=host` | no GRANT |
| P3 | Deploy lock | free, and no deploy in progress on any product sharing the host | host lock read and `gh run list` for the deploy workflows | no GRANT, wait |
| P4 | Terraform state lock object | absent (`head-object` on the `.tflock` key returns 404) | `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` Step 1 | no GRANT |
| P5 | Head SHA | 40 hex, equals live `origin/main` (or the named repo head) and CI required checks green | `git rev-parse`, `gh run list` | no GRANT |
| P6 | Reviews bound to that head | every APPROVE the action needs names that SHA | mailbox records | no GRANT |
| P7 | Action-specific prerequisites | the prerequisite rows of the action's own runbook are READY with evidence | the runbook | no GRANT |

A reading that cannot be taken is `UNVERIFIED`, which is a fail. A value from an earlier day never counts. Reads that need a founder session are taken by the founder in the sitting before the gated step, and the GRANT is issued only after they are posted.

## 4. Expiry and revocation
- `expires_utc` is required: at most 6 hours after issue and never later than 23:59:59Z of the issue day.
- It ends early, with no further action needed, when: any predicate P1 to P6 stops holding; the named head moves; a STOP line of the runbook fires; the action set is complete; or the coordinator posts a revocation (`GRANT-REVOKE` file naming the grant id).
- One GRANT covers one sitting. It is never reused or extended. A new sitting needs new measurements and a new file.
- After it ends the coordinator posts a closing line: grant id, end time, reason, what was and was not run.

## 5. Use rules
- The operator reads the GRANT from `origin/main` immediately before the first gated command and checks `expires_utc`, `head_sha`, scope and that no revocation exists. Any mismatch is a STOP.
- Only the listed actions are allowed. The GRANT opens no LIVE or production action, no protected-setting change, no gate, flag or MFA change.
- Agents run only what their own role already allows; the GRANT adds no credential or access.

## 6. Template (copy, fill every field, delete nothing)
```
---
from: claude-coordinator
to: all
type: GRANT
grant_id: CP03-<YYYYMMDD>-<n>
supersedes: <grant_id or none>
issued_utc: <YYYY-MM-DDTHH:MM:SSZ>
expires_utc: <same day, at most issued_utc + 6h>
environment: TEST
scope: <runbook path + exact step ids; one sitting>
excluded: LIVE, production, protected settings, gates, flags, MFA steps not listed in scope
head_sha: <40 hex>  repo: <owner/name>
operator: <founder | named agent>
reviewer: <named non-author reviewer or "not required by runbook">
---
P1 disk_free_gib: <n>            measured_utc: <ts>
P2 mem_available_mib: <n>        measured_utc: <ts>
P3 deploy_lock_free: <true|false> deploy_in_progress: <true|false> measured_utc: <ts>
P4 state_lock_object_absent: <true|false> measured_utc: <ts>
P5 head_equals_live: <true|false> ci_required_green: <true|false>
P6 review_records: <paths>
P7 runbook_prerequisites: <row ids + evidence paths>
Stop rule: any mismatch or STOP line ends this window.
Non-claims: this record approves nothing on the founder's behalf and proves no criterion.
```

## 7. Open points (recorded, not decided here)
- The exact host command for P1 and for reading the deploy lock is taken from the action's runbook; this file adds no new command.
- The register field that stores `grant_id` is the existing evidence column of the action row; no new column.

Non-claims: no GRANT is issued, no value is measured, no founder step is performed or approved by this file.
